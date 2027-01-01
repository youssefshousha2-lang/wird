/**
 * High-Sensitivity Hardened Arabic Recitation Alignment Engine (Tarteel-style live recitation)
 *
 * Key Reliability & Sensitivity Guarantees:
 *  1. High Sensitivity on Hard/Rare Quranic Words at `cursor`:
 *     - Phonetic Arabic ASR normalization (`ذ/ز/ظ -> ز`, `ث/س/ص -> س`, `ض/د -> د`, `ط/ت -> ت`, `ق/ك -> ك`)
 *     - Trailing tanween / accusative tolerance (`ثجاجا` <-> `سجاجن` / `سجاج`, `مرصادا` <-> `مرسادن`)
 *     - Multi-alternative ASR ranking (`pickBestAlternativeTranscript` across `maxAlternatives = 5`)
 *     - Tolerant long-word stem/distance matching for complex Quranic words (`المعصرات`, `فسيكفيكهم`, `يتساءلون`)
 *  2. Delta-only transcript extraction (`computeNewSpokenTokens`): prevents Chrome & iOS Safari
 *     cumulative/interim speech events from re-feeding already-spoken words into future verses.
 *  3. Uthmani <-> Modern ASR compound tolerance (2-to-1 splits like `يا أيها -> يايها` and 1-to-2 merges like `مما -> من ما`).
 *  4. Guarded cross-ayah jump detection: catches up cleanly when the user skips an ayah and
 *     marks every skipped word clearly in RED without false single-word jumps.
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

  if (common === prevTokens.length) {
    return currentTokens.slice(common);
  }

  if (common >= Math.max(1, prevTokens.length - 2)) {
    return currentTokens.slice(common);
  }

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

/**
 * Strips common Arabic ASR tanween/accusative endings (e.g. "ثجاجا" / "ثجاجن" / "ثجاجان" -> "ثجاج").
 */
function stripTrailingTanween(norm: string): string {
  if (norm.length >= 5 && norm.endsWith('ان')) return norm.slice(0, -2);
  if (norm.length >= 4 && (norm.endsWith('ا') || norm.endsWith('ن'))) return norm.slice(0, -1);
  return norm;
}

/**
 * Phonetic Arabic consonant fingerprint resilient to common ASR letter confusions
 * (ذ/ز/ظ -> ز, ث/س/ص -> س, ض/د -> د, ط/ت -> ت, ق/ك -> ك), vowel drops, and tanween endings.
 * Used with HIGH sensitivity on the immediate expected cursor word so difficult Quranic words
 * never stall recitation!
 */
export function phoneticFingerprint(norm: string): string {
  const base = stripTrailingTanween(norm)
    .replace(/[ذظ]/g, 'ز')
    .replace(/[ثص]/g, 'س')
    .replace(/ض/g, 'د')
    .replace(/ط/g, 'ت')
    .replace(/ق/g, 'ك');

  if (base.length <= 2) return base;
  const body = base
    .slice(1)
    .replace(/[اويء]/g, '')
    .replace(/(.)\1+/g, '$1');
  return base[0] + body;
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
  strict = false,
  highSensitivity = false
): boolean {
  if (!spokenNorm || !expectedNorm) return false;
  if (spokenNorm === expectedNorm) return true;

  if (skeletonize(spokenNorm) === skeletonize(expectedNorm)) return true;

  // Handle common Arabic prefix "و" / "ف" / "ب" / "ل" split/attached variations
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

  const aliases = MERGED_PAIR_ALIASES[spokenNorm];
  if (aliases && aliases.includes(expectedNorm)) return true;

  if (strict) return false;

  // Tanween / accusative ending tolerance (e.g., "ثجاجا" <-> "ثجاجن" / "ثجاج")
  const sTrim = stripTrailingTanween(spokenNorm);
  const eTrim = stripTrailingTanween(expectedNorm);
  if (sTrim === eTrim || skeletonize(sTrim) === skeletonize(eTrim)) return true;

  // Phonetic fingerprint check (e.g., "ثجاجا" <-> "سجاجن", "مرصادا" <-> "مرسادن", "ظلمات" <-> "ضلمات")
  const pSpoken = phoneticFingerprint(spokenNorm);
  const pExpected = phoneticFingerprint(expectedNorm);
  if (pSpoken.length >= 2 && pSpoken === pExpected) return true;

  const maxLen = Math.max(spokenNorm.length, expectedNorm.length);
  if (maxLen <= 2) return false;

  const dist = levenshtein(spokenNorm, expectedNorm);
  if (maxLen <= 5) {
    if (dist <= 1) return true;
  } else if (dist <= 2 && dist / maxLen <= 0.34) {
    return true;
  }

  // High-sensitivity tier (enabled ONLY for the immediate expected cursor word so hard/rare
  // Quranic words never stall while cross-ayah jumps remain strictly guarded!)
  if (highSensitivity) {
    const pMax = Math.max(pSpoken.length, pExpected.length);
    if (pMax >= 3 && levenshtein(pSpoken, pExpected) <= 1) {
      return true;
    }
    // Long complex Quranic words (>= 6 chars, e.g., "فسيكفيكهم", "المعصرات", "انلزمكموها")
    if (maxLen >= 6) {
      if (dist <= 3 && dist / maxLen <= 0.44) return true;
      if (pMax >= 5 && levenshtein(pSpoken, pExpected) <= 2 && levenshtein(pSpoken, pExpected) / pMax <= 0.4) {
        return true;
      }
      // Prefix stem match if ASR clips the end of a long word
      if (pSpoken.length >= 4 && pExpected.length >= 4 && (pExpected.startsWith(pSpoken) || pSpoken.startsWith(pExpected))) {
        return true;
      }
    }
    // Single-letter phonetic forgiveness on 3-char difficult words (e.g. "عم" <-> "عما", "نبا" <-> "نبأ")
    if (maxLen === 3 && dist <= 1) return true;
  }

  return false;
}

function matchesMergedTwoExpected(
  spoken: string,
  exp1: string,
  exp2: string,
  highSensitivity: boolean
): boolean {
  const joined = exp1 + exp2;
  if (wordsMatchForRecitation(spoken, joined, false, highSensitivity)) return true;
  const aliases = MERGED_PAIR_ALIASES[spoken];
  if (aliases && aliases.includes(joined)) return true;
  return false;
}

function matchesSplitTwoSpoken(
  sp1: string,
  sp2: string,
  expected: string,
  highSensitivity: boolean
): boolean {
  const joined = sp1 + sp2;
  if (wordsMatchForRecitation(joined, expected, false, highSensitivity)) return true;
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
  /** High-sensitivity matching for hard/rare Quranic words at the immediate cursor (default true) */
  highSensitivity?: boolean;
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
 * Given multiple SpeechRecognition alternatives (e.g. `maxAlternatives = 5`),
 * selects the alternative that best matches the expected Quranic words at `currentCursor`
 * (preferring clean zero-skip direct advances over skips or non-matches).
 */
export function pickBestAlternativeTranscript(
  alternatives: string[],
  prevSlotTokens: string[],
  expectedNormWords: string[],
  currentCursor: number,
  options: AlignmentOptions = {}
): { transcript: string; currentSlotTokens: string[]; deltaTokens: string[]; step: AlignmentStepResult } {
  const cleaned = alternatives.map((a) => a.trim()).filter(Boolean);
  if (cleaned.length === 0) {
    return {
      transcript: '',
      currentSlotTokens: prevSlotTokens,
      deltaTokens: [],
      step: { newCursor: currentCursor, advancedBy: 0, skippedIndices: [], stumbledAtCursor: false },
    };
  }

  let best: {
    transcript: string;
    currentSlotTokens: string[];
    deltaTokens: string[];
    step: AlignmentStepResult;
    score: number;
  } | null = null;

  for (let idx = 0; idx < cleaned.length; idx++) {
    const transcript = cleaned[idx];
    const currentSlotTokens = tokenizeArabicTranscript(transcript);
    const deltaTokens = computeNewSpokenTokens(prevSlotTokens, currentSlotTokens);
    const step = advanceRecitationCursor(expectedNormWords, currentCursor, deltaTokens, options);

    // Score prefers clean matched words, strongly penalizes skips, slight preference to primary ASR rank
    const cleanMatches = Math.max(0, step.advancedBy - step.skippedIndices.length);
    const score =
      cleanMatches * 100 -
      step.skippedIndices.length * 45 +
      (step.advancedBy > 0 ? 20 : 0) -
      idx * 2;

    if (!best || score > best.score) {
      best = { transcript, currentSlotTokens, deltaTokens, step, score };
    }
  }

  return best!;
}

/**
 * Advances the recitation cursor smoothly across `expectedNormWords` using newly spoken tokens.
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
  const highSensitivity = opts.highSensitivity ?? true;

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

    // 1. Direct match on the exact expected next word (HIGH sensitivity for hard Quranic words!)
    if (wordsMatchForRecitation(spoken, expectedNormWords[cursor], false, highSensitivity)) {
      cursor += 1;
      continue;
    }

    // 1b. 2-to-1 split match: ASR split 1 Uthmani word into 2 words (e.g. "يا" + "ايها" -> "يايها", "فسيكفي" + "كهم" -> "فسيكفيكهم")
    if (
      nextSpoken &&
      matchesSplitTwoSpoken(spoken, nextSpoken, expectedNormWords[cursor], highSensitivity)
    ) {
      cursor += 1;
      sIdx += 1;
      continue;
    }

    // 1c. 1-to-2 merge match: ASR merged 2 Uthmani words into 1 (e.g. "مما" -> "من" + "ما", "الا" -> "ان" + "لا")
    if (
      cursor + 1 < expectedNormWords.length &&
      matchesMergedTwoExpected(
        spoken,
        expectedNormWords[cursor],
        expectedNormWords[cursor + 1],
        highSensitivity
      )
    ) {
      cursor += 2;
      continue;
    }

    // 2. Guarded local lookahead (1..3 words ahead)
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

      if (crossesAyah) {
        if (!nextSpoken || pos + 1 >= expectedNormWords.length) continue;
        const w2 = expectedNormWords[pos + 1];
        if (target.length < 3 && w2.length < 3) continue;
        if (
          wordsMatchForRecitation(spoken, target, true) &&
          wordsMatchForRecitation(nextSpoken, w2, false, highSensitivity)
        ) {
          matchedLocal = pos;
          break;
        }
        continue;
      }

      if (jump >= 2) {
        if (isInterim) {
          if (!nextSpoken || pos + 1 >= expectedNormWords.length) continue;
          if (
            wordsMatchForRecitation(spoken, target, true) &&
            wordsMatchForRecitation(nextSpoken, expectedNormWords[pos + 1], false, highSensitivity)
          ) {
            matchedLocal = pos;
            break;
          }
          continue;
        }
        if (target.length < 3) continue;
        if (wordsMatchForRecitation(spoken, target, true)) {
          if (nextSpoken && pos + 1 < expectedNormWords.length) {
            if (wordsMatchForRecitation(nextSpoken, expectedNormWords[pos + 1], false, highSensitivity)) {
              matchedLocal = pos;
              break;
            }
          } else {
            matchedLocal = pos;
            break;
          }
        }
      } else {
        const isTinySkipped =
          expectedNormWords[cursor].length <= 2 ||
          TINY_FORGIVABLE_PARTICLES.has(expectedNormWords[cursor]);
        if (!isTinySkipped && isInterim && target.length <= 3) continue;
        if (wordsMatchForRecitation(spoken, target, !isTinySkipped, highSensitivity && isTinySkipped)) {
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

    // 3. Cross-ayah jump detection (2-word consecutive bigram up to `ayahJumpLookahead` words ahead)
    if (nextSpoken) {
      const maxJump = Math.min(expectedNormWords.length - 2, cursor + ayahJumpLookahead);
      let bigramStart = -1;

      for (let pos = cursor + 2; pos <= maxJump; pos++) {
        const w1 = expectedNormWords[pos];
        const w2 = expectedNormWords[pos + 1];
        if (w1.length < 3 && w2.length < 3) continue;
        if (TINY_FORGIVABLE_PARTICLES.has(w1) && TINY_FORGIVABLE_PARTICLES.has(w2)) continue;
        if (isInterim && w1.length < 4 && w2.length < 4) continue;

        if (
          wordsMatchForRecitation(spoken, w1, true) &&
          wordsMatchForRecitation(nextSpoken, w2, false, highSensitivity)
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
