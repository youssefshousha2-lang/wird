/**
 * Arabic Recitation Alignment Engine (Tarteel-style word-by-word reveal)
 *
 * Matches live Arabic Web Speech Recognition transcripts against the verified
 * Tanzil Simple-Clean word stream (modern Arabic orthography), advancing the
 * Mushaf cursor word-by-word so the blank page fills cleanly as the user recites.
 *
 * NOTE: Strictly an assistive memorization recall helper — NOT Tajweed certification.
 */

export function normalizeRecitationWord(raw: string): string {
  return raw
    .trim()
    // Normalize hamza / alif-wasla (U+0671) / ya / ta-marbuta BEFORE stripping non-letter marks
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    // Remove Quranic diacritics, harakat, waqf marks, tatweel, and dagger alif
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    // Remove non-Arabic punctuation/digits/brackets
    .replace(/[^\u0621-\u064A]/g, '');
}

export function tokenizeArabicTranscript(transcript: string): string[] {
  return transcript
    .split(/\s+/)
    .map(normalizeRecitationWord)
    .filter((w) => w.length > 0);
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

/**
 * Strips optional internal long alif differences common between Uthmani & modern Arabic ASR
 * (e.g., الرحمن/الرحمان, ذلك/ذالك, العالمين/العلمين, السماوات/السموات).
 */
function skeletonize(norm: string): string {
  if (norm.length <= 3) return norm;
  return norm[0] + norm.slice(1).replace(/ا/g, '');
}

export function wordsMatchForRecitation(
  spokenNorm: string,
  expectedNorm: string,
  strict = false
): boolean {
  if (!spokenNorm || !expectedNorm) return false;
  if (spokenNorm === expectedNorm) return true;

  // Handle common Quranic spelling / ASR variations (e.g., ذلك vs ذالك, الرحمن vs الرحمان)
  if (skeletonize(spokenNorm) === skeletonize(expectedNorm)) return true;

  // Strip leading conjunction "و" if ASR attached or separated waw
  if (
    spokenNorm.length > 3 &&
    spokenNorm.startsWith('و') &&
    spokenNorm.slice(1) === expectedNorm
  ) {
    return true;
  }
  if (
    expectedNorm.length > 3 &&
    expectedNorm.startsWith('و') &&
    expectedNorm.slice(1) === spokenNorm
  ) {
    return true;
  }

  if (strict) return false;

  const maxLen = Math.max(spokenNorm.length, expectedNorm.length);
  if (maxLen <= 2) return false;

  const dist = levenshtein(spokenNorm, expectedNorm);
  if (maxLen <= 5) return dist <= 1;
  return dist <= 2 && dist / maxLen <= 0.3;
}

export interface AlignmentStepResult {
  newCursor: number;
  advancedBy: number;
}

/**
 * Advances the recitation cursor smoothly across `expectedNormWords` using newly spoken words.
 * Uses a bounded lookahead window so minor ASR omissions on short particles don't stall recitation,
 * while requiring stronger matches for multi-word jumps so stray noise doesn't jump ahead.
 */
export function advanceRecitationCursor(
  expectedNormWords: string[],
  currentCursor: number,
  spokenTranscript: string,
  lookahead = 4
): AlignmentStepResult {
  const spokenWords = tokenizeArabicTranscript(spokenTranscript);
  if (spokenWords.length === 0 || currentCursor >= expectedNormWords.length) {
    return { newCursor: currentCursor, advancedBy: 0 };
  }

  // Only inspect the trailing tail of interim/final transcripts for efficiency & recency
  const recentSpoken = spokenWords.slice(-24);
  let cursor = currentCursor;

  for (const spoken of recentSpoken) {
    if (cursor >= expectedNormWords.length) break;

    const maxLook = Math.min(expectedNormWords.length - 1, cursor + lookahead);
    let matchedAt = -1;

    for (let pos = cursor; pos <= maxLook; pos++) {
      const target = expectedNormWords[pos];
      const jump = pos - cursor;
      // If jumping over >= 2 words, require either exact/skeleton match or a distinctive >= 4 char word
      if (jump >= 2 && target.length < 4) continue;
      const strict = jump >= 2;
      if (wordsMatchForRecitation(spoken, target, strict)) {
        matchedAt = pos;
        break;
      }
    }

    if (matchedAt !== -1) {
      cursor = matchedAt + 1;
    }
  }

  return {
    newCursor: cursor,
    advancedBy: cursor - currentCursor,
  };
}
