/**
 * Single-Word Quran Pronunciation Service (Word-by-Word Audio)
 *
 * Uses the verified Quran.com Word-by-Word audio CDN:
 *   https://audio.qurancdn.com/wbw/{SSS}_{AAA}_{WWW}.mp3
 * where WWW is the 1-based token index in the verbatim Tanzil Uthmani verse text
 * (verified 100% aligned across standalone waqf marks like 2:2, 2:5, 2:7, 67:2).
 */

type Listener = (activeKey: string | null, errorMsg: string | null) => void;

const listeners = new Set<Listener>();
let sharedAudio: HTMLAudioElement | null = null;
let currentActiveKey: string | null = null;
let currentError: string | null = null;

function notify() {
  for (const fn of listeners) {
    fn(currentActiveKey, currentError);
  }
}

export function subscribeWordAudio(fn: Listener): () => void {
  listeners.add(fn);
  fn(currentActiveKey, currentError);
  return () => {
    listeners.delete(fn);
  };
}

export function buildWordAudioKey(
  surahNumber: number,
  verseNumber: number,
  wbwIndex: number
): string {
  return `${surahNumber}:${verseNumber}:${wbwIndex}`;
}

export function buildWordAudioUrl(
  surahNumber: number,
  verseNumber: number,
  wbwIndex: number
): string {
  const sss = String(surahNumber).padStart(3, '0');
  const aaa = String(verseNumber).padStart(3, '0');
  const www = String(wbwIndex).padStart(3, '0');
  return `https://audio.qurancdn.com/wbw/${sss}_${aaa}_${www}.mp3`;
}

/**
 * Checks if a whitespace-delimited Uthmani token is purely a standalone Quranic
 * pause/waqf mark (e.g., ۛ ۖ ۗ ۚ ۙ ۜ ۞ ۩) rather than a spoken word.
 */
export function isStandaloneWaqfToken(token: string): boolean {
  const trimmed = token.trim();
  if (!trimmed) return true;
  return /^[\u06D6-\u06ED\u06DE\u06E9\u200C\u200D]+$/.test(trimmed);
}

/**
 * Computes the exact 1-based Quran.com WBW audio indices for every spoken word
 * in a verbatim Tanzil Uthmani verse text.
 */
export function computeWbwAudioIndices(uthmaniPlainText: string): number[] {
  const rawTokens = uthmaniPlainText.trim().split(/\s+/).filter(Boolean);
  const indices: number[] = [];
  rawTokens.forEach((tok, idx) => {
    if (!isStandaloneWaqfToken(tok)) {
      indices.push(idx + 1); // 1-based Tanzil token position matches Quran.com WBW CDN
    }
  });
  return indices;
}

export function stopSingleWordAudio(): void {
  if (sharedAudio) {
    sharedAudio.pause();
    sharedAudio.currentTime = 0;
  }
  currentActiveKey = null;
  currentError = null;
  notify();
}

export function playSingleWordAudio(
  surahNumber: number,
  verseNumber: number,
  wbwIndex: number,
  playbackSpeed = 1
): void {
  const key = buildWordAudioKey(surahNumber, verseNumber, wbwIndex);
  const url = buildWordAudioUrl(surahNumber, verseNumber, wbwIndex);

  if (!sharedAudio) {
    sharedAudio = new Audio();
  }

  // Clicking the currently playing word toggles it off cleanly
  if (currentActiveKey === key && !sharedAudio.paused) {
    stopSingleWordAudio();
    return;
  }

  sharedAudio.pause();
  sharedAudio.src = url;
  sharedAudio.playbackRate = playbackSpeed || 1;
  currentActiveKey = key;
  currentError = null;
  notify();

  sharedAudio.onended = () => {
    if (currentActiveKey === key) {
      currentActiveKey = null;
      notify();
    }
  };

  sharedAudio.onerror = () => {
    if (currentActiveKey === key) {
      currentActiveKey = null;
      currentError = 'تعذّر تشغيل نطق الكلمة (تحقق من الاتصال بالإنترنت).';
      notify();
    }
  };

  sharedAudio.play().catch(() => {
    currentActiveKey = null;
    currentError = 'لم يسمح المتصفح بتشغيل الصوت — اضغط على الكلمة مجدداً.';
    notify();
  });
}
