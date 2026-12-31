import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PersistentSpeechController,
  type BrowserSpeechRecognition,
  type BrowserSpeechRecognitionEvent,
  type MicStatusState,
} from '../services/persistentSpeechController';

describe('PersistentSpeechController (Never Shuts Off After 2-3 Ayahs)', () => {
  let instances: MockRecognition[];
  let failNextStarts = 0;

  class MockRecognition implements BrowserSpeechRecognition {
    lang = '';
    continuous = false;
    interimResults = false;
    onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null = null;
    onerror: ((ev: { error: string }) => void) | null = null;
    onend: (() => void) | null = null;
    onaudiostart: (() => void) | null = null;
    onsoundstart: (() => void) | null = null;
    onspeechstart: (() => void) | null = null;
    started = false;
    stopped = false;
    aborted = false;

    constructor() {
      instances.push(this);
    }

    start() {
      if (failNextStarts > 0) {
        failNextStarts -= 1;
        throw new Error('InvalidStateError');
      }
      this.started = true;
    }

    stop() {
      this.stopped = true;
    }

    abort() {
      this.aborted = true;
    }
  }

  beforeEach(() => {
    vi.useFakeTimers();
    instances = [];
    failNextStarts = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('automatically restarts seamlessly every time browser ends session after 2-3 ayahs', () => {
    const statuses: MicStatusState[] = [];
    const results: string[] = [];
    const fatals: string[] = [];

    const ctrl = new PersistentSpeechController({
      ctor: MockRecognition,
      restartDelayMs: 300,
      onStatusChange: (s) => statuses.push(s),
      onResult: (ev) => results.push(ev.results[0][0].transcript),
      onFatalError: (m) => fatals.push(m),
    });

    ctrl.start();
    expect(ctrl.isRunning()).toBe(true);
    expect(instances).toHaveLength(1);

    // Simulate 5 automatic browser session timeouts (e.g. every 2-3 ayahs on iOS Safari)
    for (let cycle = 0; cycle < 5; cycle++) {
      const cur = instances[instances.length - 1];
      cur.onresult?.({
        resultIndex: 0,
        results: { length: 1, 0: { isFinal: true, 0: { transcript: `آية ${cycle + 1}` } } },
      });
      // Browser naturally fires onend!
      cur.onend?.();
      vi.advanceTimersByTime(320);
      expect(ctrl.isRunning()).toBe(true);
      expect(instances).toHaveLength(cycle + 2);
    }

    expect(results).toHaveLength(5);
    expect(fatals).toHaveLength(0);
    ctrl.stop();
    expect(ctrl.isRunning()).toBe(false);
  });

  it('recovers automatically from transient network errors and InvalidStateError on restart without shutting off', () => {
    const fatals: string[] = [];
    const notices: Array<string | null> = [];

    const ctrl = new PersistentSpeechController({
      ctor: MockRecognition,
      restartDelayMs: 300,
      onStatusChange: () => {},
      onResult: () => {},
      onFatalError: (m) => fatals.push(m),
      onTransientNotice: (n) => notices.push(n),
    });

    ctrl.start();
    expect(instances).toHaveLength(1);

    // Browser fires transient network error + onend, and next start() throws InvalidStateError once
    failNextStarts = 1;
    instances[0].onerror?.({ error: 'network' });
    instances[0].onend?.();

    // Backoff retry #1 (throws InvalidStateError) -> automatically schedules retry #2
    vi.advanceTimersByTime(700);
    expect(ctrl.isRunning()).toBe(true);

    // Backoff retry #2 succeeds!
    vi.advanceTimersByTime(1200);
    expect(ctrl.isRunning()).toBe(true);
    expect(instances[instances.length - 1].started).toBe(true);
    expect(fatals).toHaveLength(0);
    expect(notices.some((n) => n && n.includes('إعادة وصل'))).toBe(true);

    ctrl.stop();
  });

  it('recycles a silently stalled browser mic after stallTimeoutMs even if onend never fires', () => {
    const ctrl = new PersistentSpeechController({
      ctor: MockRecognition,
      stallTimeoutMs: 12000,
      restartDelayMs: 300,
      onStatusChange: () => {},
      onResult: () => {},
      onFatalError: () => {},
    });

    ctrl.start();
    expect(instances).toHaveLength(1);

    // 15 seconds of dead silence with NO onend fired by browser
    vi.advanceTimersByTime(16000);

    // Watchdog aborted stalled instance and fallback spawned a fresh instance automatically!
    expect(instances[0].aborted).toBe(true);
    expect(instances.length).toBeGreaterThanOrEqual(2);
    expect(ctrl.isRunning()).toBe(true);

    ctrl.stop();
  });

  it('stops cleanly and ignores late stale onend events when user stops manually or permission is denied', () => {
    const fatals: string[] = [];
    const ctrl = new PersistentSpeechController({
      ctor: MockRecognition,
      restartDelayMs: 300,
      onStatusChange: () => {},
      onResult: () => {},
      onFatalError: (m) => fatals.push(m),
    });

    ctrl.start();
    const first = instances[0];
    ctrl.stop();

    // Stale onend fires after stop -> must NOT restart!
    first.onend?.();
    vi.advanceTimersByTime(1000);
    expect(instances).toHaveLength(1);
    expect(ctrl.isRunning()).toBe(false);

    // Explicit permission denial stops cleanly with clear Arabic message
    ctrl.start();
    instances[1].onerror?.({ error: 'not-allowed' });
    expect(ctrl.isRunning()).toBe(false);
    expect(fatals).toHaveLength(1);
  });
});
