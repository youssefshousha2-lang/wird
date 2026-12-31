import { describe, expect, it } from 'vitest';
import {
  advanceRecitationCursor,
  normalizeRecitationWord,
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

  it('matches spoken Arabic words against Quranic words tolerantly without false skips', () => {
    expect(wordsMatchForRecitation('الرحمان', 'الرحمن')).toBe(true);
    expect(wordsMatchForRecitation('ذالك', 'ذلك')).toBe(true);
    expect(wordsMatchForRecitation('تبارك', 'تبارك')).toBe(true);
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

  it('marks skipped real words RED when the user forgets a word and continues', () => {
    // User skips "الموت" (index 2) and recites "الذي خلق والحياه"
    const expected = ['الذي', 'خلق', 'الموت', 'والحياه', 'ليبلوكم'];
    const step = advanceRecitationCursor(expected, 0, 'الذي خلق والحياه ليبلوكم');
    expect(step.newCursor).toBe(5);
    expect(step.skippedIndices).toEqual([2]);
  });

  it('detects jumping to the NEXT ayah when confused on an ayah, marking the skipped ayah RED', () => {
    // Surah An-Naba 78:1-5:
    // Ayah 1: عم يتساءلون (0, 1)
    // Ayah 2: عن النبا العظيم (2, 3, 4)
    // Ayah 3: الذي هم فيه مختلفون (5, 6, 7, 8)
    // Ayah 4: كلا سيعلمون (9, 10)
    const expected = [
      'عم', 'يتساءلون',
      'عن', 'النبا', 'العظيم',
      'الذي', 'هم', 'فيه', 'مختلفون',
      'كلا', 'سيعلمون',
    ];

    // User recites Ayah 1, gets confused and skips Ayah 2 & Ayah 3, and jumps directly to Ayah 4 "كلا سيعلمون"
    const step1 = advanceRecitationCursor(expected, 0, 'عم يتساءلون');
    expect(step1.newCursor).toBe(2);
    expect(step1.skippedIndices).toEqual([]);

    const step2 = advanceRecitationCursor(expected, step1.newCursor, 'كلا سيعلمون');
    expect(step2.newCursor).toBe(11);
    // Every word of Ayah 2 & Ayah 3 (indices 2..8) is marked RED!
    expect(step2.skippedIndices).toEqual([2, 3, 4, 5, 6, 7, 8]);
  });

  it('does not jump ahead on unrelated spoken words', () => {
    const expected = ['الحمد', 'لله', 'رب', 'العالمين'];
    const step = advanceRecitationCursor(expected, 0, 'السلام عليكم اختبار صوت');
    expect(step.newCursor).toBe(0);
    expect(step.skippedIndices).toEqual([]);
  });
});
