import type {
  JuzRange,
  QuranMetaDataset,
  QuranSearchDataset,
  QuranTafsirDataset,
  QuranTajweedDataset,
  QuranUthmaniDataset,
  QuranVerse,
  SurahMeta,
  SurahText,
} from '../types/models';

let metaCache: QuranMetaDataset | null = null;
let uthmaniCache: QuranUthmaniDataset | null = null;
let searchCache: QuranSearchDataset | null = null;
let tajweedCache: QuranTajweedDataset | null = null;
let tafsirCache: QuranTafsirDataset | null = null;

export async function loadQuranMeta(): Promise<QuranMetaDataset> {
  if (metaCache) return metaCache;
  const res = await fetch('./data/quran-meta.json');
  if (!res.ok) {
    throw new Error(`تعذّر تحميل بيانات فهرس المصحف (${res.status})`);
  }
  metaCache = (await res.json()) as QuranMetaDataset;
  return metaCache;
}

export async function loadQuranUthmani(): Promise<QuranUthmaniDataset> {
  if (uthmaniCache) return uthmaniCache;
  const res = await fetch('./data/quran-uthmani.json');
  if (!res.ok) {
    throw new Error(`تعذّر تحميل نص المصحف الموثّق (${res.status})`);
  }
  uthmaniCache = (await res.json()) as QuranUthmaniDataset;
  return uthmaniCache;
}

export async function loadQuranSearchIndex(): Promise<QuranSearchDataset> {
  if (searchCache) return searchCache;
  const res = await fetch('./data/quran-search.json');
  if (!res.ok) {
    throw new Error(`تعذّر تحميل فهرس البحث (${res.status})`);
  }
  searchCache = (await res.json()) as QuranSearchDataset;
  return searchCache;
}

export async function loadQuranTajweed(): Promise<QuranTajweedDataset> {
  if (tajweedCache) return tajweedCache;
  const res = await fetch('./data/quran-tajweed.json');
  if (!res.ok) {
    throw new Error(`تعذّر تحميل بيانات مصحف التجويد (${res.status})`);
  }
  tajweedCache = (await res.json()) as QuranTajweedDataset;
  return tajweedCache;
}

export function getTajweedVerseMarkup(
  dataset: QuranTajweedDataset | null,
  surahNumber: number,
  verseNumber: number
): string | undefined {
  const surah = dataset?.surahs[surahNumber - 1];
  if (!surah) return undefined;
  return surah.verses[verseNumber - 1];
}

export async function loadQuranTafsirMuyassar(): Promise<QuranTafsirDataset> {
  if (tafsirCache) return tafsirCache;
  const res = await fetch('./data/quran-tafsir-muyassar.json');
  if (!res.ok) {
    throw new Error(`تعذّر تحميل بيانات التفسير الميسّر (${res.status})`);
  }
  tafsirCache = (await res.json()) as QuranTafsirDataset;
  return tafsirCache;
}

export function getTafsirForVerse(
  dataset: QuranTafsirDataset | null,
  surahNumber: number,
  verseNumber: number
): string | undefined {
  const surah = dataset?.surahs[surahNumber - 1];
  if (!surah) return undefined;
  return surah.verses[verseNumber - 1];
}

export function getSurahMeta(meta: QuranMetaDataset, surahNumber: number): SurahMeta | undefined {
  return meta.surahs[surahNumber - 1];
}

export function getSurahText(
  dataset: QuranUthmaniDataset,
  surahNumber: number
): SurahText | undefined {
  return dataset.surahs[surahNumber - 1];
}

export function getVerse(
  dataset: QuranUthmaniDataset,
  surahNumber: number,
  verseNumber: number
): QuranVerse | undefined {
  const surah = dataset.surahs[surahNumber - 1];
  if (!surah) return undefined;
  return surah.verses[verseNumber - 1];
}

export function getVerseRange(
  dataset: QuranUthmaniDataset,
  surahNumber: number,
  startVerse: number,
  endVerse: number
): QuranVerse[] {
  const surah = dataset.surahs[surahNumber - 1];
  if (!surah) return [];
  const start = Math.max(1, startVerse);
  const end = Math.min(surah.verses.length, endVerse);
  return surah.verses.slice(start - 1, end);
}

export interface SurahPageSlice {
  page: number;
  surahNumber: number;
  startVerse: number;
  endVerse: number;
  verseCount: number;
}

/**
 * Groups a surah's verses into exact Madani Mushaf pages (1..604).
 * Example: Surah Al-Mulk (67) -> Page 562 (1-12), Page 563 (13-26), Page 564 (27-30).
 */
export function getSurahMushafPages(
  dataset: QuranUthmaniDataset,
  surahNumber: number
): SurahPageSlice[] {
  const surah = dataset.surahs[surahNumber - 1];
  if (!surah) return [];

  const slices: SurahPageSlice[] = [];
  for (const v of surah.verses) {
    const last = slices[slices.length - 1];
    if (last && last.page === v.page) {
      last.endVerse = v.number;
      last.verseCount += 1;
    } else {
      slices.push({
        page: v.page,
        surahNumber,
        startVerse: v.number,
        endVerse: v.number,
        verseCount: 1,
      });
    }
  }
  return slices;
}

export function getJuzForSurah(meta: QuranMetaDataset, surahNumber: number): JuzRange[] {
  const surah = getSurahMeta(meta, surahNumber);
  if (!surah) return [];
  return surah.juzNumbers
    .map((j) => meta.juzs[j - 1])
    .filter((j): j is JuzRange => Boolean(j));
}

/**
 * Normalizes a user's Arabic search query ONLY for search comparison against
 * the Tanzil Simple-Clean index. Never modifies displayed Uthmani text.
 */
export function normalizeArabicQuery(input: string): string {
  return input
    .trim()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ');
}

export interface VerseSearchHit {
  surahNumber: number;
  verseNumber: number;
  surahName: string;
  uthmaniText: string;
  juz: number;
}

export function searchQuranVerses(
  query: string,
  meta: QuranMetaDataset,
  uthmani: QuranUthmaniDataset,
  searchIndex: QuranSearchDataset,
  limit = 40
): VerseSearchHit[] {
  const normalized = normalizeArabicQuery(query);
  if (normalized.length < 2) return [];

  const hits: VerseSearchHit[] = [];
  for (let sIdx = 0; sIdx < searchIndex.surahs.length; sIdx++) {
    const sSearch = searchIndex.surahs[sIdx];
    const sMeta = meta.surahs[sIdx];
    const sUthmani = uthmani.surahs[sIdx];
    for (let vIdx = 0; vIdx < sSearch.verses.length; vIdx++) {
      const normalizedVerse = normalizeArabicQuery(sSearch.verses[vIdx]);
      if (normalizedVerse.includes(normalized)) {
        const verse = sUthmani.verses[vIdx];
        hits.push({
          surahNumber: sMeta.number,
          verseNumber: verse.number,
          surahName: sMeta.nameArabic,
          uthmaniText: verse.text, // Always display verbatim Tanzil Uthmani text
          juz: verse.juz,
        });
        if (hits.length >= limit) return hits;
      }
    }
  }
  return hits;
}

/**
 * Extracts a leading verbatim word slice of a verse for active-recall prompts
 * (verse_beginning / continue_verse) without altering any Arabic characters.
 */
export function sliceVerbatimWords(
  verseText: string,
  mode: 'beginning' | 'fragment'
): { prompt: string; isFullVerse: boolean } {
  const words = verseText.trim().split(/\s+/);
  if (words.length <= 2) {
    return { prompt: words[0] ?? verseText, isFullVerse: words.length <= 1 };
  }
  if (mode === 'beginning') {
    const count = words.length <= 4 ? 1 : words.length <= 8 ? 2 : 3;
    return { prompt: words.slice(0, count).join(' '), isFullVerse: false };
  }
  // 'fragment' — roughly first 45% of the verse words
  const count = Math.max(2, Math.min(words.length - 1, Math.floor(words.length * 0.45)));
  return { prompt: words.slice(0, count).join(' '), isFullVerse: false };
}

/**
 * Formats Western digits to Eastern Arabic-Indic numerals for Mushaf verse markers.
 */
const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toArabicDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] ?? d);
}

/**
 * Formats today's Gregorian and Hijri dates cleanly in Arabic.
 */
export function formatArabicDates(date: Date = new Date()): {
  gregorian: string;
  hijri: string;
  greeting: string;
  isoDate: string;
} {
  const hour = date.getHours();
  let greeting = 'السلام عليكم';
  if (hour >= 4 && hour < 12) greeting = 'صباح الخير والبركة';
  else if (hour >= 12 && hour < 17) greeting = 'طاب نهارك بالقرآن';
  else greeting = 'مساء السكينة والوِرد';

  const gregorian = new Intl.DateTimeFormat('ar-EG', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);

  let hijri = '';
  try {
    hijri = new Intl.DateTimeFormat('ar-SA-u-ca-islamic', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date);
  } catch {
    hijri = '';
  }

  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');

  return { gregorian, hijri, greeting, isoDate: `${y}-${m}-${d}` };
}

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Computes word-level differences between two verses (for Similar Verses comparison).
 * Always operates on the verbatim Uthmani tokens and never alters text.
 */
export function computeVerseWordDiff(
  textA: string,
  textB: string
): {
  tokensA: Array<{ word: string; isDifferent: boolean }>;
  tokensB: Array<{ word: string; isDifferent: boolean }>;
} {
  const wordsA = textA.trim().split(/\s+/);
  const wordsB = textB.trim().split(/\s+/);
  const normA = wordsA.map(normalizeArabicQuery);
  const normB = wordsB.map(normalizeArabicQuery);

  const setA = new Set(normA);
  const setB = new Set(normB);

  return {
    tokensA: wordsA.map((word, idx) => ({
      word,
      isDifferent: !setB.has(normA[idx]),
    })),
    tokensB: wordsB.map((word, idx) => ({
      word,
      isDifferent: !setA.has(normB[idx]),
    })),
  };
}
