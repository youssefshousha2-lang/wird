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

  it('advances cursor word-by-word on Surah Al-Mulk opening recitation', () => {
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
    expect(step1.advancedBy).toBe(4);

    // Even if ASR drops short particle "علي", distinctive next words recover smoothly
    const step2 = advanceRecitationCursor(expected, step1.newCursor, 'وهو كل شيء قدير');
    expect(step2.newCursor).toBe(9);
  });

  it('does not jump ahead on unrelated spoken words', () => {
    const expected = ['الحمد', 'لله', 'رب', 'العالمين'];
    const step = advanceRecitationCursor(expected, 0, 'السلام عليكم اختبار صوت');
    expect(step.newCursor).toBe(0);
    expect(step.advancedBy).toBe(0);
  });
});
