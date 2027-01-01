import { describe, expect, it } from 'vitest';
import {
  advanceRecitationCursor,
  computeNewSpokenTokens,
  normalizeRecitationWord,
  pickBestAlternativeTranscript,
  tokenizeArabicTranscript,
  wordsMatchForRecitation,
} from '../services/recitationMatcher';

describe('Tarteel-Style Arabic Recitation Alignment Matcher', () => {
  it('normalizes Quranic diacritics, hamza variants, ta-marbuta, and alif maqsura cleanly', () => {
    expect(normalizeRecitationWord('بِسْمِ')).toBe('بسم');
    expect(normalizeRecitationWord('ٱلرَّحْمَٰنِ')).toBe('الرحمن');
    expect(normalizeRecitationWord('ٱلصَّلَوٰةَ')).toBe('الصلوه');
    expect(normalizeRecitationWord('أَنْعَمْتَ')).toBe('انعمت');
    expect(normalizeRecitationWord('هُدًى')).toBe('هدي');
  });

  it('matches spoken Arabic words against Quranic words tolerantly (including Uthmani spelling differences)', () => {
    expect(wordsMatchForRecitation('الرحمان', 'الرحمن')).toBe(true);
    expect(wordsMatchForRecitation('ذالك', 'ذلك')).toBe(true);
    expect(wordsMatchForRecitation('تبارك', 'تبارك')).toBe(true);
    expect(wordsMatchForRecitation('والليل', 'واليل')).toBe(true); // Doubled lam vs Uthmani single lam
    expect(wordsMatchForRecitation('يتسالون', 'يتسايلون')).toBe(true);
    expect(wordsMatchForRecitation('الكتاب', 'الشمس')).toBe(false);
  });

  it('advances smoothly word-by-word and forgives a single tiny ASR-swallowed particle', () => {
    const expected = [
      'تبارك',
      'الذي',
      'بيده',
      'الملك',
      'وهو',
      'علي',
      'كل',
      'شيء',
      'قدير',
    ];

    const step1 = advanceRecitationCursor(expected, 0, 'تبارك الذي بيده الملك');
    expect(step1.newCursor).toBe(4);
    expect(step1.skippedIndices).toEqual([]);

    // ASR swallowed tiny particle "علي" -> smoothly advances without false red error
    const step2 = advanceRecitationCursor(expected, step1.newCursor, 'وهو كل شيء قدير');
    expect(step2.newCursor).toBe(9);
    expect(step2.skippedIndices).toEqual([]);
  });

  it('handles 2-to-1 split words ("يا أيها" -> "يايها") and 1-to-2 merged words ("مما" -> "من ما") without hanging', () => {
    // 2-to-1: ASR outputs ["يا", "ايها"] while Uthmani token is "يايها"
    const expected1 = ['يايها', 'المزمل', 'قم', 'اليل'];
    const step1 = advanceRecitationCursor(expected1, 0, 'يا أيها المزمل قم الليل');
    expect(step1.newCursor).toBe(4);
    expect(step1.skippedIndices).toEqual([]);

    // 1-to-2: ASR outputs "مما" while Uthmani tokens are ["من", "ما"]
    const expected2 = ['ومما', 'رزقنهم', 'ينفقون'];
    const step2 = advanceRecitationCursor(expected2, 0, 'ومما رزقناهم ينفقون');
    expect(step2.newCursor).toBe(3);

    const expected3 = ['من', 'ما', 'في', 'الارض'];
    const step3 = advanceRecitationCursor(expected3, 0, 'مما في الارض');
    expect(step3.newCursor).toBe(4);
    expect(step3.skippedIndices).toEqual([]);
  });

  it('deduplicates cumulative/interim transcripts so repeated ayahs (e.g. كلا سيعلمون) NEVER falsely jump ahead', () => {
    // Surah An-Naba 78:4-5: Ayah 4 = "كلا سيعلمون", Ayah 5 = "ثم كلا سيعلمون"
    const expected = ['كلا', 'سيعلمون', 'ثم', 'كلا', 'سيعلمون'];
    const verses = [4, 4, 5, 5, 5];

    const t1 = tokenizeArabicTranscript('كلا سيعلمون');
    const delta1 = computeNewSpokenTokens([], t1);
    const step1 = advanceRecitationCursor(expected, 0, delta1, { verseNumbers: verses, isInterim: true });
    expect(step1.newCursor).toBe(2); // Finished Ayah 4 cleanly

    // Browser fires cumulative interim/final event again with the SAME transcript "كلا سيعلمون"
    const t2 = tokenizeArabicTranscript('كلا سيعلمون');
    const delta2 = computeNewSpokenTokens(t1, t2);
    expect(delta2).toEqual([]); // Zero re-fed tokens!

    const step2 = advanceRecitationCursor(expected, step1.newCursor, delta2, {
      verseNumbers: verses,
      isInterim: false,
    });
    expect(step2.newCursor).toBe(2); // Stays cleanly at start of Ayah 5 — NO FALSE JUMP!
    expect(step2.skippedIndices).toEqual([]);
  });

  it('does NOT jump across an ayah boundary on a single noisy interim word', () => {
    // Ayah 1: عم يتساءلون (0, 1); Ayah 2: عن النبا العظيم (2, 3, 4)
    const expected = ['عم', 'يتسايلون', 'عن', 'النبا', 'العظيم'];
    const verses = [1, 1, 2, 2, 2];

    const step = advanceRecitationCursor(expected, 0, ['العظيم'], {
      verseNumbers: verses,
      isInterim: true,
    });
    expect(step.newCursor).toBe(0);
    expect(step.skippedIndices).toEqual([]);
  });

  it('marks skipped real words RED when the user forgets a word and continues', () => {
    const expected = ['الذي', 'خلق', 'الموت', 'والحياه', 'ليبلوكم'];
    const step = advanceRecitationCursor(expected, 0, 'الذي خلق والحياه ليبلوكم');
    expect(step.newCursor).toBe(5);
    expect(step.skippedIndices).toEqual([2]);
  });

  it('detects jumping to the NEXT ayah when confused on an ayah, marking the skipped ayah RED', () => {
    const expected = [
      'عم', 'يتسايلون',
      'عن', 'النبا', 'العظيم',
      'الذي', 'هم', 'فيه', 'مختلفون',
      'كلا', 'سيعلمون',
    ];
    const verses = [1, 1, 2, 2, 2, 3, 3, 3, 3, 4, 4];

    const step1 = advanceRecitationCursor(expected, 0, 'عم يتساءلون', { verseNumbers: verses });
    expect(step1.newCursor).toBe(2);
    expect(step1.skippedIndices).toEqual([]);

    const step2 = advanceRecitationCursor(expected, step1.newCursor, 'كلا سيعلمون', {
      verseNumbers: verses,
    });
    expect(step2.newCursor).toBe(11);
    expect(step2.skippedIndices).toEqual([2, 3, 4, 5, 6, 7, 8]);
  });

  it('does not jump ahead on unrelated spoken words and flags stumble cleanly', () => {
    const expected = ['الحمد', 'لله', 'رب', 'العالمين'];
    const step = advanceRecitationCursor(expected, 0, 'السلام عليكم اختبار صوت');
    expect(step.newCursor).toBe(0);
    expect(step.skippedIndices).toEqual([]);
    expect(step.stumbledAtCursor).toBe(true);
  });

  it('matches hard/rare Quranic words with phonetic & tanween ASR variations smoothly without stalling', () => {
    // Hard Surah An-Naba words + phonetic ASR swaps (ث->س, ص->س, ظ->ض, trailing tanween -ن)
    expect(wordsMatchForRecitation('سجاجن', 'ثجاجا', false, true)).toBe(true);
    expect(wordsMatchForRecitation('مرسادن', 'مرصادا', false, true)).toBe(true);
    expect(wordsMatchForRecitation('المعسرت', 'المعصرت', false, true)).toBe(true);
    expect(wordsMatchForRecitation('ضلمات', 'ظلمت', false, true)).toBe(true);
    expect(wordsMatchForRecitation('فسيكفيكهم', 'فسيكفيكهم', false, true)).toBe(true);
    expect(wordsMatchForRecitation('فسيكفكهم', 'فسيكفيكهم', false, true)).toBe(true);

    // Multi-alternative ASR ranking selects the hypothesis matching the expected Quranic word
    const expected = ['وانزلنا', 'من', 'المعصرت', 'ماء', 'ثجاجا'];
    const picked = pickBestAlternativeTranscript(
      ['و انزلنا من المسارات ماء زجاج', 'وانزلنا من المعصرات ماء ثجاجا'],
      [],
      expected,
      0,
      { highSensitivity: true }
    );
    expect(picked.step.newCursor).toBe(5);
    expect(picked.step.skippedIndices).toEqual([]);
  });
});
