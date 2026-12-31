/**
 * Precision Ayah-Timing Loader & Seek-Window Helper
 *
 * Enables exact ayah-by-ayah playback & single-ayah repetition on surah-level MP3 files
 * (such as Sheikh Ahmed Mohamed Amer via MP3Quran.net) using official millisecond timestamps
 * and HTTP Byte-Range seeking.
 */

export interface AyahTimingDataset {
  source: {
    reciterId: string;
    mp3quranReadId: number;
    reciterNameArabic: string;
    sourceName: string;
    sourceUrl: string;
    audioBaseUrl: string;
    totalSurahs: number;
    totalTimedAyahs: number;
    compiledAt: string;
  };
  /** surahs[surahNumber - 1][verseNumber - 1] = [startMs, endMs] */
  surahs: Array<Array<[number, number] | null>>;
}

export interface AyahTimeWindow {
  startSec: number;
  endSec: number;
}

const timingsCache = new Map<string, Promise<AyahTimingDataset>>();

export function loadAyahTimings(timingsPath: string): Promise<AyahTimingDataset> {
  const existing = timingsCache.get(timingsPath);
  if (existing) return existing;

  const promise = fetch(timingsPath).then((res) => {
    if (!res.ok) throw new Error(`تعذّر تحميل توقيتات الآيات (${res.status})`);
    return res.json() as Promise<AyahTimingDataset>;
  });

  timingsCache.set(timingsPath, promise);
  return promise;
}

export function getAyahTimeWindow(
  dataset: AyahTimingDataset,
  surahNumber: number,
  verseNumber: number
): AyahTimeWindow | null {
  const pair = dataset.surahs[surahNumber - 1]?.[verseNumber - 1];
  if (!pair || pair.length !== 2) return null;
  const [startMs, endMs] = pair;
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return null;
  return {
    startSec: Math.max(0, startMs / 1000),
    endSec: endMs / 1000,
  };
}

/**
 * Seeks an HTMLAudioElement to `window.startSec` (handling metadata load cleanly when switching surahs)
 * and invokes `onWindowEnd` precisely when `audio.currentTime` reaches `window.endSec`.
 * Returns a cleanup function that cancels the monitor interval and pending metadata listeners.
 */
export function playAudioSegment(options: {
  audio: HTMLAudioElement;
  url: string;
  window: AyahTimeWindow;
  playbackSpeed: number;
  onStarted: () => void;
  onWindowEnd: () => void;
  onError: () => void;
}): () => void {
  const { audio, url, window: win, playbackSpeed, onStarted, onWindowEnd, onError } = options;
  let cancelled = false;
  let endTriggered = false;
  let pollTimer: number | null = null;

  const stopPolling = () => {
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const finishOnce = () => {
    if (cancelled || endTriggered) return;
    endTriggered = true;
    stopPolling();
    audio.pause();
    onWindowEnd();
  };

  const beginPlayback = () => {
    if (cancelled) return;
    try {
      audio.currentTime = win.startSec;
    } catch {
      // ignore if seekable range updates right after play
    }
    audio.playbackRate = playbackSpeed || 1;
    audio.onended = finishOnce;
    audio.onerror = () => {
      if (!cancelled) {
        stopPolling();
        onError();
      }
    };

    audio
      .play()
      .then(() => {
        if (cancelled) {
          audio.pause();
          return;
        }
        onStarted();
        stopPolling();
        // High-precision 30ms check with speed-aware lead so audio stops cleanly even at 1.5x–2x
        pollTimer = window.setInterval(() => {
          if (cancelled) {
            stopPolling();
            return;
          }
          const leadSec = Math.max(0.04, 0.03 * (audio.playbackRate || 1));
          if (!audio.paused && audio.currentTime >= win.endSec - leadSec) {
            finishOnce();
          }
        }, 30);
      })
      .catch(() => {
        if (!cancelled) {
          stopPolling();
          onError();
        }
      });
  };

  const sameSource = audio.src === url && audio.readyState >= 1;
  if (sameSource) {
    beginPlayback();
    return () => {
      cancelled = true;
      stopPolling();
    };
  }

  audio.pause();
  const onLoaded = () => {
    audio.removeEventListener('loadedmetadata', onLoaded);
    beginPlayback();
  };
  const onLoadErr = () => {
    audio.removeEventListener('loadedmetadata', onLoaded);
    audio.removeEventListener('error', onLoadErr);
    if (!cancelled) onError();
  };

  audio.addEventListener('loadedmetadata', onLoaded);
  audio.addEventListener('error', onLoadErr, { once: true });
  audio.src = url;
  audio.load();

  return () => {
    cancelled = true;
    stopPolling();
    audio.removeEventListener('loadedmetadata', onLoaded);
    audio.removeEventListener('error', onLoadErr);
  };
}
