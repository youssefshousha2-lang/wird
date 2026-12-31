/**
 * Smart Arabic Recitation Alignment Engine (Tarteel-style live recitation)
 *
 * Features:
 *  - Smooth word-by-word advancement tolerant of Arabic ASR orthographic differences
 *  - Smart skipped-word & skipped-ayah detection:
 *      * If the user skips real word(s) inside a verse, or gets confused on an ayah and
 *        jumps ahead to recite the next ayah (detected via consecutive 2-word bigram match
 *        up to 24 words ahead), the engine catches up smoothly AND returns every skipped/missed
 *        word index in `skippedIndices` so they are marked clearly in RED!
 *      * Single tiny ASR-swallowed particles (<= 2 chars like و / في / من / ما / لا) are forgiven
 *        silently when the immediately following word matches cleanly, keeping recitation smooth.
 *
 * NOTE: Strictly an assistive memorization recall helper — NOT Tajweed certification.
 */

export function normalizeRecitationWord(raw: string): string {
  return raw
    .trim()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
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

function skeletonize(norm: string): string {
  if (norm.length <= 3) return norm;
  return norm[0] + norm.slice(1).replace(/ا/g, '');
}

const TINY_FORGIVABLE_PARTICLES = new Set([
  'و',
  'ف',
  'في',
  'من',
  'عن',
  'ان',
  'ما',
  'لا',
  'يا',
  'او',
  'ام',
  'قد',
  'بل',
  'ثم',
  'لم',
  'لن',
  'هو',
  'هي',
  'هم',
  'كم',
  'له',
  'به',
  'اذ',
  'علي',
  'الي',
]);

export function wordsMatchForRecitation(
  spokenNorm: string,
  expectedNorm: string,
  strict = false
): boolean {
  if (!spokenNorm || !expectedNorm) return false;
  if (spokenNorm === expectedNorm) return true;

  if (skeletonize(spokenNorm) === skeletonize(expectedNorm)) return true;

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
  return dist <= 2 && dist / maxLen <= 0.34;
}

export interface AlignmentStepResult {
  newCursor: number;
  advancedBy: number;
  /** Word indices skipped over (forgotten/misrecited) when the user jumped ahead to a later word or ayah */
  skippedIndices: number[];
}

/**
 * Advances the recitation cursor smoothly across `expectedNormWords` using newly spoken words.
 *
 * 1. Immediate next word (`pos === cursor`): smooth advance, zero error.
 * 2. Small intra-verse skip (`jump = 1..3`): catches up and marks skipped real words as red
 *    (forgiving a single tiny ASR-dropped particle like "في"/"من" when jumping by just 1 word).
 * 3. Cross-ayah jump (`jump = 2..24` via 2-word consecutive bigram match): if the user got
 *    confused on an ayah and began reciting the NEXT ayah, smoothly resumes on the new ayah
 *    and marks EVERY word of the skipped/confused ayah(s) in `skippedIndices` (RED)!
 */
export function advanceRecitationCursor(
  expectedNormWords: string[],
  currentCursor: number,
  spokenTranscript: string,
  localLookahead = 3,
  ayahJumpLookahead = 24
): AlignmentStepResult {
  const spokenWords = tokenizeArabicTranscript(spokenTranscript);
  if (spokenWords.length === 0 || currentCursor >= expectedNormWords.length) {
    return { newCursor: currentCursor, advancedBy: 0, skippedIndices: [] };
  }

  const recentSpoken = spokenWords.slice(-30);
  let cursor = currentCursor;
  const skippedSet = new Set<number>();

  for (let sIdx = 0; sIdx < recentSpoken.length; sIdx++) {
    if (cursor >= expectedNormWords.length) break;
    const spoken = recentSpoken[sIdx];

    // 1. Direct match on the exact expected next word (smoothest & fastest path)
    if (wordsMatchForRecitation(spoken, expectedNormWords[cursor], false)) {
      cursor += 1;
      continue;
    }

    // 2. Check small local lookahead (1..3 words ahead within current phrase)
    let matchedLocal = -1;
    const maxLocal = Math.min(expectedNormWords.length - 1, cursor + localLookahead);
    for (let pos = cursor + 1; pos <= maxLocal; pos++) {
      const target = expectedNormWords[pos];
      const jump = pos - cursor;
      if (jump >= 2 && target.length < 3) continue;
      const strict = jump >= 2;
      if (wordsMatchForRecitation(spoken, target, strict)) {
        matchedLocal = pos;
        break;
      }
    }

    if (matchedLocal !== -1) {
      const jump = matchedLocal - cursor;
      // Forgive a single tiny ASR-dropped particle; otherwise mark skipped words RED!
      const isSingleTinyParticle =
        jump === 1 &&
        (expectedNormWords[cursor].length <= 2 ||
          TINY_FORGIVABLE_PARTICLES.has(expectedNormWords[cursor]));

      if (!isSingleTinyParticle) {
        for (let k = cursor; k < matchedLocal; k++) {
          skippedSet.add(k);
        }
      }
      cursor = matchedLocal + 1;
      continue;
    }

    // 3. Cross-ayah jump detection (2-word bigram match up to 24 words ahead):
    // If user confused an ayah and started reciting the following ayah, catch up smoothly
    // and mark all missed/confused words in between as RED!
    if (sIdx + 1 < recentSpoken.length) {
      const nextSpoken = recentSpoken[sIdx + 1];
      const maxJump = Math.min(expectedNormWords.length - 2, cursor + ayahJumpLookahead);
      let bigramStart = -1;

      for (let pos = cursor + 2; pos <= maxJump; pos++) {
        const w1 = expectedNormWords[pos];
        const w2 = expectedNormWords[pos + 1];
        // Require at least one distinctive word (>= 3 chars) so common particles don't false-jump
        if (w1.length < 3 && w2.length < 3) continue;
        if (
          wordsMatchForRecitation(spoken, w1, false) &&
          wordsMatchForRecitation(nextSpoken, w2, false)
        ) {
          bigramStart = pos;
          break;
        }
      }

      if (bigramStart !== -1) {
        for (let k = cursor; k < bigramStart; k++) {
          skippedSet.add(k);
        }
        cursor = bigramStart + 2;
        sIdx += 1; // consumed nextSpoken as well
      }
    }
  }

  return {
    newCursor: cursor,
    advancedBy: cursor - currentCursor,
    skippedIndices: Array.from(skippedSet).sort((a, b) => a - b),
  };
}
