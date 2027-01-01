/**
 * Persistent Always-On Arabic SpeechRecognition Controller
 *
 * Solves the notorious iOS Safari / Android Chrome / Desktop Edge issue where
 * browser SpeechRecognition silently stops itself after 2–3 ayahs (15–30s):
 *  - Monotonic `sessionToken` prevents stale `onend` events from colliding with restarts.
 *  - Never gives up on transient `network`, `no-speech`, `aborted`, or `audio-capture` errors;
 *    instead applies clean exponential backoff retries (resetting immediately on any speech/audio).
 *  - Cleanly detaches & aborts old instances before creating a fresh instance after a safe
 *    hardware release delay (~320ms) so `start()` does not throw `InvalidStateError`.
 *  - Tracks `onaudiostart`, `onsoundstart`, `onspeechstart`, and `onresult` for a gentle 20s
 *    silent-stall watchdog (never interrupts slow Tartil or thinking pauses!).
 *  - Requests Screen Wake Lock (`navigator.wakeLock`) while listening so the phone screen
 *    doesn't auto-lock mid-surah and kill the microphone.
 */

export interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      length?: number;
      [altIndex: number]: { transcript: string; confidence?: number };
    };
  };
}

export interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  onaudiostart?: (() => void) | null;
  onsoundstart?: (() => void) | null;
  onspeechstart?: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

export type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as SpeechRecognitionCtor | null;
}

export type MicStatusState = 'idle' | 'listening' | 'reconnecting';

export interface PersistentSpeechControllerOptions {
  lang?: string;
  ctor?: SpeechRecognitionCtor | null;
  maxConsecutiveFailures?: number;
  stallTimeoutMs?: number;
  restartDelayMs?: number;
  onStatusChange: (status: MicStatusState) => void;
  onResult: (event: BrowserSpeechRecognitionEvent) => void;
  onNewSessionStart?: () => void;
  onFatalError: (arabicMessage: string) => void;
  onTransientNotice?: (arabicMessage: string | null) => void;
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

export class PersistentSpeechController {
  private readonly lang: string;
  private readonly ctor: SpeechRecognitionCtor | null;
  private readonly maxConsecutiveFailures: number;
  private readonly stallTimeoutMs: number;
  private readonly restartDelayMs: number;
  private readonly callbacks: PersistentSpeechControllerOptions;

  private active = false;
  private sessionToken = 0;
  private recognition: BrowserSpeechRecognition | null = null;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;
  private fallbackRestartTimer: ReturnType<typeof setTimeout> | null = null;
  private watchdogTimer: ReturnType<typeof setInterval> | null = null;
  private lastActivityAt = 0;
  private consecutiveFailures = 0;
  private wakeLock: WakeLockSentinelLike | null = null;
  private visibilityHandler: (() => void) | null = null;

  constructor(options: PersistentSpeechControllerOptions) {
    this.lang = options.lang ?? 'ar-SA';
    this.ctor = options.ctor !== undefined ? options.ctor : getSpeechRecognitionCtor();
    this.maxConsecutiveFailures = options.maxConsecutiveFailures ?? 10;
    this.stallTimeoutMs = options.stallTimeoutMs ?? 20000;
    this.restartDelayMs = options.restartDelayMs ?? 320;
    this.callbacks = options;
  }

  public isSupported(): boolean {
    return Boolean(this.ctor);
  }

  public isRunning(): boolean {
    return this.active;
  }

  public start(): void {
    if (!this.ctor) {
      this.callbacks.onFatalError(
        'المتصفح الحالي لا يدعم التعرّف الصوتي المباشر. يمكنك التسميع باستخدام «تلميح كلمة» أو فتح التطبيق عبر Safari/Chrome المحدّث.'
      );
      return;
    }

    this.active = true;
    this.consecutiveFailures = 0;
    this.callbacks.onTransientNotice?.(null);
    this.callbacks.onStatusChange('listening');
    this.acquireWakeLock();
    this.attachVisibilityListener();
    this.startWatchdog();
    this.spawnSession();
  }

  public stop(): void {
    this.active = false;
    this.sessionToken += 1;
    this.clearTimers();
    this.detachVisibilityListener();
    this.releaseWakeLock();
    this.teardownCurrentInstance();
    this.callbacks.onTransientNotice?.(null);
    this.callbacks.onStatusChange('idle');
  }

  private clearTimers(): void {
    if (this.restartTimer !== null) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.fallbackRestartTimer !== null) {
      clearTimeout(this.fallbackRestartTimer);
      this.fallbackRestartTimer = null;
    }
    if (this.watchdogTimer !== null) {
      clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  private teardownCurrentInstance(): void {
    const rec = this.recognition;
    this.recognition = null;
    if (!rec) return;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    rec.onaudiostart = null;
    rec.onsoundstart = null;
    rec.onspeechstart = null;
    try {
      if (typeof rec.abort === 'function') {
        rec.abort();
      } else {
        rec.stop();
      }
    } catch {
      try {
        rec.stop();
      } catch {
        // ignore cleanup errors
      }
    }
  }

  private scheduleRestart(delayMs: number, showReconnecting = false): void {
    if (!this.active) return;
    if (this.restartTimer !== null) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.fallbackRestartTimer !== null) {
      clearTimeout(this.fallbackRestartTimer);
      this.fallbackRestartTimer = null;
    }
    if (showReconnecting) {
      this.callbacks.onStatusChange('reconnecting');
    }
    const scheduledToken = this.sessionToken;
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      if (!this.active || scheduledToken !== this.sessionToken) return;
      this.spawnSession();
    }, delayMs);
  }

  private spawnSession(): void {
    if (!this.active || !this.ctor) return;

    this.sessionToken += 1;
    const myToken = this.sessionToken;
    this.teardownCurrentInstance();
    this.lastActivityAt = Date.now();
    this.callbacks.onNewSessionStart?.();

    try {
      const rec = new this.ctor();
      rec.lang = this.lang;
      rec.continuous = true;
      rec.interimResults = true;
      try {
        rec.maxAlternatives = 5;
      } catch {
        // ignore browsers that disallow setting maxAlternatives
      }

      const touchAlive = () => {
        if (!this.active || myToken !== this.sessionToken) return;
        this.lastActivityAt = Date.now();
        if (this.consecutiveFailures > 0) {
          this.consecutiveFailures = 0;
          this.callbacks.onTransientNotice?.(null);
        }
        this.callbacks.onStatusChange('listening');
      };

      rec.onaudiostart = touchAlive;
      rec.onsoundstart = touchAlive;
      rec.onspeechstart = touchAlive;

      rec.onresult = (event) => {
        if (!this.active || myToken !== this.sessionToken) return;
        touchAlive();
        this.callbacks.onResult(event);
      };

      rec.onerror = (ev) => {
        if (!this.active || myToken !== this.sessionToken) return;
        const err = ev?.error ?? '';

        // Permission explicitly denied -> must stop and ask user
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          this.stop();
          this.callbacks.onFatalError(
            'لم يُمنح إذن الميكروفون أو توقف الإذن من النظام — اضغط «استئناف التلاوة بالمايك» لمنح الإذن ومتابعة التسميع.'
          );
          return;
        }

        // Routine silent pauses or intentional recycle -> ignore completely, let onend restart silently
        if (err === 'no-speech' || err === 'aborted') {
          return;
        }

        // Transient network / audio-capture / service hiccup -> DO NOT kill the mic! Auto-retry with gentle backoff.
        this.consecutiveFailures += 1;
        if (this.consecutiveFailures > this.maxConsecutiveFailures) {
          this.stop();
          this.callbacks.onFatalError(
            'انقطع الاتصال بخدمة التعرّف الصوتي مؤقتاً. تأكد من الإنترنت واضغط «استئناف التلاوة بالمايك» للمتابعة من حيث توقفت.'
          );
          return;
        }

        this.callbacks.onTransientNotice?.(
          err === 'network'
            ? 'جاري إعادة وصل الميكروفون تلقائياً...'
            : 'جاري تنشيط الميكروفون تلقائياً...'
        );
        const backoff = Math.min(2200, this.restartDelayMs + this.consecutiveFailures * 350);
        this.scheduleRestart(backoff, true);
      };

      rec.onend = () => {
        if (!this.active || myToken !== this.sessionToken) return;
        // Browser naturally closes SpeechRecognition after every 2–3 ayahs (~15–30s).
        // Seamlessly restart with zero user interruption!
        if (this.restartTimer === null) {
          const delay =
            this.consecutiveFailures > 0
              ? Math.min(2200, this.restartDelayMs + this.consecutiveFailures * 350)
              : this.restartDelayMs;
          this.scheduleRestart(delay, this.consecutiveFailures > 0);
        }
      };

      this.recognition = rec;
      rec.start();
      this.callbacks.onStatusChange('listening');
    } catch {
      if (!this.active || myToken !== this.sessionToken) return;
      this.consecutiveFailures += 1;
      if (this.consecutiveFailures > this.maxConsecutiveFailures) {
        this.stop();
        this.callbacks.onFatalError(
          'تعذّر استئناف الميكروفون تلقائياً (قد يتطلب المتصفح لمسة جديدة). اضغط «استئناف التلاوة بالمايك» للمتابعة من نفس الكلمة.'
        );
        return;
      }
      const backoff = Math.min(2000, 450 + this.consecutiveFailures * 300);
      this.scheduleRestart(backoff, true);
    }
  }

  private startWatchdog(): void {
    if (this.watchdogTimer !== null) {
      clearInterval(this.watchdogTimer);
    }
    this.watchdogTimer = setInterval(() => {
      if (!this.active) return;
      // Do not interfere while a restart is already pending
      if (this.restartTimer !== null) return;
      const idleMs = Date.now() - this.lastActivityAt;
      if (idleMs < this.stallTimeoutMs) return;

      // Silent stall detected (no audio/speech/result for 20s) -> recycle cleanly!
      this.lastActivityAt = Date.now();
      const rec = this.recognition;
      const currentToken = this.sessionToken;
      if (rec) {
        try {
          if (typeof rec.abort === 'function') rec.abort();
          else rec.stop();
        } catch {
          // ignore
        }
      }
      // Fallback in case the stalled browser never fires `onend` after abort/stop
      if (this.fallbackRestartTimer !== null) {
        clearTimeout(this.fallbackRestartTimer);
      }
      this.fallbackRestartTimer = setTimeout(() => {
        this.fallbackRestartTimer = null;
        if (this.active && this.sessionToken === currentToken && this.restartTimer === null) {
          this.spawnSession();
        }
      }, 750);
    }, 3000);
  }

  private attachVisibilityListener(): void {
    if (typeof document === 'undefined' || this.visibilityHandler) return;
    this.visibilityHandler = () => {
      if (!this.active) return;
      if (document.visibilityState === 'visible') {
        this.acquireWakeLock();
        // If OS paused recognition while tab briefly lost focus, refresh seamlessly
        if (Date.now() - this.lastActivityAt > 4000 && this.restartTimer === null) {
          this.scheduleRestart(250, true);
        }
      }
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);
  }

  private detachVisibilityListener(): void {
    if (typeof document !== 'undefined' && this.visibilityHandler) {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
  }

  private acquireWakeLock(): void {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock || this.wakeLock) return;
    nav.wakeLock
      .request('screen')
      .then((sentinel) => {
        if (this.active) {
          this.wakeLock = sentinel;
        } else {
          void sentinel.release().catch(() => {});
        }
      })
      .catch(() => {
        // Wake Lock not available or blocked — ignore gracefully
      });
  }

  private releaseWakeLock(): void {
    if (!this.wakeLock) return;
    const lock = this.wakeLock;
    this.wakeLock = null;
    void lock.release().catch(() => {});
  }
}
