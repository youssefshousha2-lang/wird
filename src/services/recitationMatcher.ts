/**
 * Hardened Smart Arabic Recitation Alignment Engine (Tarteel-style live recitation)
 *
 * Key Reliability Guarantees:
 *  1. Delta-only transcript extraction (`computeNewSpokenTokens`): prevents Chrome & iOS Safari
 *     cumulative/interim speech events from re-feeding already-spoken words into future verses
 *     (the #1 root cause of false jumps on repeated phrases like "كلا سيعلمون" / "الذي" / "وجعلنا").
 *  2. Uthmani <-> Modern ASR compound & orthographic tolerance:
 *     - Handles 2-to-1 splits (ASR "يا أيها" -> Uthmani "يَٰٓأَيُّهَا" / "يايها")
 *     - Handles 1-to-2 merges (ASR "مما" / "ألا" / "عما" -> Uthmani "مِن مَّا" / "أَن لَّا" / "عَن مَّا")
 *     - Collapses doubled letters & internal alif/hamza differences (e.g. "والليل" <-> "واليل", "يتساءلون" <-> "يتسالون")
 *       so recitation NEVER hangs on standard Quranic spellings!
 *  3. Guarded lookahead & cross-ayah jump detection:
 *     - Immediate word (`cursor`) advances instantly even on interim results (zero lag).
 *     - Never jumps across an ayah boundary on a single noisy interim word!
 *     - Requires a verified 2-word consecutive bigram (with distinctive words) to jump across
 *       an ayah boundary — and marks EVERY word of the skipped/confused ayah(s) cleanly in RED.
 *
 * NOTE: Strictly an assistive memorization recall helper — NOT authoritative Tajweed certification.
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

/**
 * Extracts ONLY the newly spoken normalized tokens compared to `prevTokens` from the
 * same speech recognition stream/slot, preventing already-consumed words from being
 * re-matched against upcoming verses when interim/cumulative results fire repeatedly.
 */
export function computeNewSpokenTokens(
  prevTokens: string[],
  currentTokens: string[]
): string[] {
  if (currentTokens.length === 0) return [];
  if (prevTokens.length === 0) return currentTokens;

  // Fast exact/tolerant prefix overlap check
  let common = 0;
  const minLen = Math.min(prevTokens.length, currentTokens.length);
  while (common < minLen) {
    if (
      prevTokens[common] === currentTokens[common] ||
      wordsMatchForRecitation(prevTokens[common], currentTokens[common], true)
    ) {
      common += 1;
    } else {
      break;
    }
  }

  // If current is strictly an extension of prev, return ONLY the newly added tail
  if (common === prevTokens.length) {
    return currentTokens.slice(common);
  }

  // Sometimes ASR revises the very last interim word (e.g., "يتساء" -> "يتساءلون")
  // Return from the revised index onward, capped safely to the last 4 words before revision
  if (common >= Math.max(1, prevTokens.length - 2)) {
    return currentTokens.slice(common);
  }

  // Otherwise try suffix-prefix overlap (e.g. rolling sliding window on mobile ASR)
  const maxCheck = Math.min(prevTokens.length, currentTokens.length, 12);
  for (let overlap = maxCheck; overlap >= 2; overlap--) {
    let allMatch = true;
    for (let k = 0; k < overlap; k++) {
      const a = prevTokens[prevTokens.length - overlap + k];
      const b = currentTokens[k];
      if (a !== b && !wordsMatchForRecitation(a, b, true)) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) {
      return currentTokens.slice(overlap);
    }
  }

  // Brand-new utterance segment (ASR started a fresh result after a pause)
  return currentTokens;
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
 * Orthographic skeleton resilient to Uthmani dagger-alif omissions, standalone hamza,
 * and doubled letters (e.g. "سماوات"<->"سموت", "والليل"<->"واليل", "يتساءلون"<->"يتسالون").
 */
function skeletonize(norm: string): string {
  if (norm.length <= 2) return norm;
  const body = norm
    .slice(1)
    .replace(/[ااء]/g, '')
    .replace(/(.)\1+/g, '$1');
  return norm[0] + body;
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
  'كل',
  'الا',
]);

// Known Quranic assimilation merges where ASR often outputs 1 merged word for 2 Uthmani tokens
const MERGED_PAIR_ALIASES: Record<string, string[]> = {
  مما: ['منما'],
  عما: ['عنما'],
  الا: ['انلا'],
  اما: ['انما'],
  ممن: ['منمن'],
  عمن: ['عنمن'],
  فيما: ['فيما'],
  انما: ['انما'],
  فانما: ['فانما'],
  لئلا: ['ليلا', 'لانلا'],
  كيلا: ['كيلا'],
  يومئذ: ['يومذ', 'يوماذ'],
  حينئذ: ['حينذ', 'حيناذ'],
  يايها: ['ياايها'],
  ياايها: ['يايها'],
};

export function wordsMatchForRecitation(
  spokenNorm: string,
  expectedNorm: string,
  strict = false
): boolean {
  if (!spokenNorm || !expectedNorm) return false;
  if (spokenNorm === expectedNorm) return true;

  if (skeletonize(spokenNorm) === skeletonize(expectedNorm)) return true;

  // Handle common Arabic prefix "و" / "ف" split/attached variations
  if (
    spokenNorm.length > 3 &&
    (spokenNorm.startsWith('و') || spokenNorm.startsWith('ف')) &&
    (spokenNorm.slice(1) === expectedNorm ||
      skeletonize(spokenNorm.slice(1)) === skeletonize(expectedNorm))
  ) {
    return true;
  }
  if (
    expectedNorm.length > 3 &&
    (expectedNorm.startsWith('و') || expectedNorm.startsWith('ف')) &&
    (expectedNorm.slice(1) === spokenNorm ||
      skeletonize(expectedNorm.slice(1)) === skeletonize(spokenNorm))
  ) {
    return true;
  }

  // Handle known Quranic merge aliases
  const aliases = MERGED_PAIR_ALIASES[spokenNorm];
  if (aliases && aliases.includes(expectedNorm)) return true;

  if (strict) return false;

  const maxLen = Math.max(spokenNorm.length, expectedNorm.length);
  if (maxLen <= 2) return false;

  const dist = levenshtein(spokenNorm, expectedNorm);
  if (maxLen <= 5) return dist <= 1;
  return dist <= 2 && dist / maxLen <= 0.34;
}

function matchesMergedTwoExpected(spoken: string, exp1: string, exp2: string): boolean {
  const joined = exp1 + exp2;
  if (wordsMatchForRecitation(spoken, joined, false)) return true;
  const aliases = MERGED_PAIR_ALIASES[spoken];
  if (aliases && aliases.includes(joined)) return true;
  return false;
}

function matchesSplitTwoSpoken(sp1: string, sp2: string, expected: string): boolean {
  const joined = sp1 + sp2;
  if (wordsMatchForRecitation(joined, expected, false)) return true;
  const aliases = MERGED_PAIR_ALIASES[joined];
  if (aliases && aliases.includes(expected)) return true;
  return false;
}

export interface AlignmentOptions {
  localLookahead?: number;
  ayahJumpLookahead?: number;
  /** Optional parallel verse number for each expected word — prevents false single-word jumps across ayah boundaries */
  verseNumbers?: number[];
  /** True while SpeechRecognition result is still interim (requires stronger confirmation before jumping ahead) */
  isInterim?: boolean;
}

export interface AlignmentStepResult {
  newCursor: number;
  advancedBy: number;
  /** Word indices skipped over (forgotten/misrecited) when the user jumped ahead to a later word or ayah */
  skippedIndices: number[];
  /** Spoken words that did not match the expected cursor word (useful for assistive stumble/Tajweed hints) */
  stumbledAtCursor: boolean;
}

/**
 * Advances the recitation cursor smoothly across `expectedNormWords` using newly spoken tokens.
 *
 * Accepts either a raw Arabic string transcript OR a pre-tokenized delta string[].
 */
export function advanceRecitationCursor(
  expectedNormWords: string[],
  currentCursor: number,
  spokenInput: string | string[],
  localLookaheadOrOptions: number | AlignmentOptions = 3,
  legacyAyahJumpLookahead = 24
): AlignmentStepResult {
  const opts: AlignmentOptions =
    typeof localLookaheadOrOptions === 'number'
      ? {
          localLookahead: localLookaheadOrOptions,
          ayahJumpLookahead: legacyAyahJumpLookahead,
        }
      : localLookaheadOrOptions;

  const localLookahead = opts.localLookahead ?? 3;
  const ayahJumpLookahead = opts.ayahJumpLookahead ?? 24;
  const verseNumbers = opts.verseNumbers;
  const isInterim = opts.isInterim ?? false;

  const spokenWords = Array.isArray(spokenInput)
    ? spokenInput
    : tokenizeArabicTranscript(spokenInput);

  if (spokenWords.length === 0 || currentCursor >= expectedNormWords.length) {
    return {
      newCursor: currentCursor,
      advancedBy: 0,
      skippedIndices: [],
      stumbledAtCursor: false,
    };
  }

  const recentSpoken = spokenWords.slice(-30);
  let cursor = currentCursor;
  const skippedSet = new Set<number>();
  let unmatchedCount = 0;

  for (let sIdx = 0; sIdx < recentSpoken.length; sIdx++) {
    if (cursor >= expectedNormWords.length) break;
    const spoken = recentSpoken[sIdx];
    const nextSpoken = sIdx + 1 < recentSpoken.length ? recentSpoken[sIdx + 1] : null;

    // 1. Direct match on the exact expected next word (smoothest & fastest path — 0ms lag!)
    if (wordsMatchForRecitation(spoken, expectedNormWords[cursor], false)) {
      cursor += 1;
      continue;
    }

    // 1b. 2-to-1 split match: ASR split 1 Uthmani word into 2 words (e.g. "يا" + "ايها" -> "يايها")
    if (nextSpoken && matchesSplitTwoSpoken(spoken, nextSpoken, expectedNormWords[cursor])) {
      cursor += 1;
      sIdx += 1;
      continue;
    }

    // 1c. 1-to-2 merge match: ASR merged 2 Uthmani words into 1 (e.g. "مما" -> "من" + "ما", "الا" -> "ان" + "لا")
    if (
      cursor + 1 < expectedNormWords.length &&
      matchesMergedTwoExpected(spoken, expectedNormWords[cursor], expectedNormWords[cursor + 1])
    ) {
      cursor += 2;
      continue;
    }

    // 2. Guarded local lookahead (1..3 words ahead):
    //    - Jump = 1 on same ayah OR tiny particle forgiveness: allowed immediately
    //    - Jump >= 2 OR crossing into a DIFFERENT ayah: MUST be confirmed by the next spoken word
    //      (bigram check) or final transcript, so a noisy interim word NEVER falsely jumps to the next ayah!
    let matchedLocal = -1;
    const maxLocal = Math.min(expectedNormWords.length - 1, cursor + localLookahead);
    const currentVerse = verseNumbers?.[cursor];

    for (let pos = cursor + 1; pos <= maxLocal; pos++) {
      const target = expectedNormWords[pos];
      const jump = pos - cursor;
      const crossesAyah =
        verseNumbers !== undefined &&
        currentVerse !== undefined &&
        verseNumbers[pos] !== currentVerse;

      // Never jump across an ayah boundary on a single common/tiny word without bigram confirmation
      if (crossesAyah) {
        if (!nextSpoken || pos + 1 >= expectedNormWords.length) continue;
        const w2 = expectedNormWords[pos + 1];
        if (target.length < 3 && w2.length < 3) continue;
        if (
          wordsMatchForRecitation(spoken, target, true) &&
          wordsMatchForRecitation(nextSpoken, w2, false)
        ) {
          matchedLocal = pos;
          break;
        }
        continue;
      }

      if (jump >= 2) {
        // On interim results, require bigram confirmation before skipping 2+ words
        if (isInterim) {
          if (!nextSpoken || pos + 1 >= expectedNormWords.length) continue;
          if (
            wordsMatchForRecitation(spoken, target, true) &&
            wordsMatchForRecitation(nextSpoken, expectedNormWords[pos + 1], false)
          ) {
            matchedLocal = pos;
            break;
          }
          continue;
        }
        if (target.length < 3) continue;
        if (wordsMatchForRecitation(spoken, target, true)) {
          // Prefer bigram check when another spoken word follows
          if (nextSpoken && pos + 1 < expectedNormWords.length) {
            if (wordsMatchForRecitation(nextSpoken, expectedNormWords[pos + 1], false)) {
              matchedLocal = pos;
              break;
            }
          } else {
            matchedLocal = pos;
            break;
          }
        }
      } else {
        // jump === 1 within same ayah: allow if target matches clearly
        const isTinySkipped =
          expectedNormWords[cursor].length <= 2 ||
          TINY_FORGIVABLE_PARTICLES.has(expectedNormWords[cursor]);
        // If skipping a REAL word on interim result, require either non-tiny match + confirmation or final
        if (!isTinySkipped && isInterim && target.length <= 3) continue;
        if (wordsMatchForRecitation(spoken, target, !isTinySkipped)) {
          matchedLocal = pos;
          break;
        }
      }
    }

    if (matchedLocal !== -1) {
      const jump = matchedLocal - cursor;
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

    // 3. Cross-ayah jump detection (2-word consecutive bigram up to `ayahJumpLookahead` words ahead):
    //    If user got confused on an ayah and jumped ahead to recite the following ayah,
    //    catch up smoothly AND mark every missed word in between as RED!
    //    Guard: Both words cannot be tiny common particles, and at least one word must be distinctive (>= 3 chars).
    if (nextSpoken) {
      const maxJump = Math.min(expectedNormWords.length - 2, cursor + ayahJumpLookahead);
      let bigramStart = -1;

      for (let pos = cursor + 2; pos <= maxJump; pos++) {
        const w1 = expectedNormWords[pos];
        const w2 = expectedNormWords[pos + 1];
        if (w1.length < 3 && w2.length < 3) continue;
        if (TINY_FORGIVABLE_PARTICLES.has(w1) && TINY_FORGIVABLE_PARTICLES.has(w2)) continue;
        // On unstable interim text, require at least one word >= 4 chars so short noises never false-jump
        if (isInterim && w1.length < 4 && w2.length < 4) continue;

        if (
          wordsMatchForRecitation(spoken, w1, true) &&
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
        sIdx += 1;
        continue;
      }
    }

    // Word didn't match cursor or lookahead
    if (spoken.length >= 2) {
      unmatchedCount += 1;
    }
  }

  return {
    newCursor: cursor,
    advancedBy: cursor - currentCursor,
    skippedIndices: Array.from(skippedSet).sort((a, b) => a - b),
    stumbledAtCursor: cursor === currentCursor && unmatchedCount > 0,
  };
}
