import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { splitTajweedIntoWords } from '../components/QuranVerseText';
import {
  detectTimingTajweedSlip,
  extractPrimaryTajweedRulesForMistake,
  extractWordTajweedRules,
  groupTajweedMistakesByRule,
  type TajweedMistakeRecord,
} from '../services/tajweedAnalyzer';
import type { QuranTajweedDataset, QuranUthmaniDataset } from '../types/models';

const DATA_DIR = path.resolve(process.cwd(), 'public', 'data');
const uthmani = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'quran-uthmani.json'), 'utf8')
) as QuranUthmaniDataset;
const tajweed = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'quran-tajweed.json'), 'utf8')
) as QuranTajweedDataset;

describe('Exact Tajweed Rule Analyzer', () => {
  it('identifies exact Tajweed rules inside Surah An-Naba 78:1 (غنة + مد واجب متصل)', () => {
    const plain = uthmani.surahs[77].verses[0].text; // 78:1 عَمَّ يَتَسَآءَلُونَ
    const markup = tajweed.surahs[77].verses[0];
    const words = splitTajweedIntoWords(plain, markup).filter((w) => w.wbwAudioIndex !== null);

    expect(words.length).toBe(2);

    // Word 1: عَمَّ -> ghunnah (م مشددة)
    const w1Rules = extractWordTajweedRules(words[0]);
    expect(w1Rules.some((r) => r.rule.ruleClass === 'ghunnah')).toBe(true);

    // Word 2: يَتَسَآءَلُونَ -> madda_obligatory (مد واجب متصل)
    const w2Rules = extractWordTajweedRules(words[1]);
    expect(w2Rules.some((r) => r.rule.ruleClass === 'madda_obligatory')).toBe(true);

    // Timing slip detection on rushed مد واجب متصل (e.g., 250ms < 560ms threshold)
    const slip = detectTimingTajweedSlip(words[1], 250);
    expect(slip?.rule.ruleClass).toBe('madda_obligatory');

    // Adequate duration (900ms) -> zero false alert
    expect(detectTimingTajweedSlip(words[1], 900)).toBeNull();

    // Instant batch chunk (< 45ms) -> ignored so multi-word ASR packets don't spam alerts
    expect(detectTimingTajweedSlip(words[1], 10)).toBeNull();
  });

  it('identifies Qalqalah accurately on Surah Al-Mulk 67:2 (لِيَبْلُوَكُمْ)', () => {
    const plain = uthmani.surahs[66].verses[1].text;
    const markup = tajweed.surahs[66].verses[1];
    const words = splitTajweedIntoWords(plain, markup).filter((w) => w.wbwAudioIndex !== null);

    const qalqalahWord = words.find((w) =>
      extractPrimaryTajweedRulesForMistake(w).some((r) => r.rule.ruleClass === 'qalaqah')
    );
    expect(qalqalahWord).toBeDefined();
  });

  it('groups Tajweed mistake records cleanly by exact Tajweed rule', () => {
    const records: TajweedMistakeRecord[] = [
      {
        id: '1',
        surahNumber: 78,
        verseNumber: 1,
        globalWordIndex: 1,
        wordPlain: 'يَتَسَآءَلُونَ',
        wbwAudioIndex: 2,
        ruleClass: 'madda_obligatory',
        ruleNameArabic: 'مد واجب متصل (٤–٥ حركات)',
        cssColorVar: 'var(--tj-madd-long)',
        explanationArabic: 'يُمد ٤–٥ حركات.',
        matchedLetters: 'آ',
        source: 'timing_assist',
        reasonArabic: 'مرور سريع على موضع المد',
      },
      {
        id: '2',
        surahNumber: 78,
        verseNumber: 2,
        globalWordIndex: 3,
        wordPlain: 'ٱلنَّبَإِ',
        wbwAudioIndex: 2,
        ruleClass: 'ghunnah',
        ruleNameArabic: 'غنة مشدّدة (حركتان)',
        cssColorVar: 'var(--tj-ghunnah)',
        explanationArabic: 'غنة حركتين.',
        matchedLetters: 'نَّ',
        source: 'word_mistake',
        reasonArabic: 'كلمة منسية تحتوي على غنة',
      },
      {
        id: '3',
        surahNumber: 78,
        verseNumber: 1,
        globalWordIndex: 0,
        wordPlain: 'عَمَّ',
        wbwAudioIndex: 1,
        ruleClass: 'ghunnah',
        ruleNameArabic: 'غنة مشدّدة (حركتان)',
        cssColorVar: 'var(--tj-ghunnah)',
        explanationArabic: 'غنة حركتين.',
        matchedLetters: 'مَّ',
        source: 'self_logged',
        reasonArabic: 'تسجيل ذاتي',
      },
    ];

    const grouped = groupTajweedMistakesByRule(records);
    expect(grouped).toHaveLength(2);
    expect(grouped[0].ruleClass).toBe('ghunnah');
    expect(grouped[0].items).toHaveLength(2);
    expect(grouped[1].ruleClass).toBe('madda_obligatory');
    expect(grouped[1].items).toHaveLength(1);
  });
});
