import type { AudioReciter } from '../types/models';

/**
 * Verified Quran Recitation Audio Sources:
 *  - Ayah-by-ayah reciters via EveryAyah.com ({SSS}{AAA}.mp3)
 *  - Full-surah Murattal recitation of Sheikh Ahmed Mohamed Amer via MP3Quran.net ({SSS}.mp3)
 */
export const VERIFIED_RECITERS: AudioReciter[] = [
  {
    id: 'ahmed_amer',
    nameArabic: 'الشيخ أحمد محمد عامر',
    styleArabic: 'المصحف المرتل (حفص عن عاصم — تلاوة السورة كاملة)',
    bitrate: '128 kbps',
    granularity: 'surah',
    sourceName: 'MP3Quran.net',
    sourceUrl: 'https://mp3quran.net',
    baseUrl: 'https://cdn.mp3quran.net/audio/ahmad-amer/r1',
  },
  {
    id: 'husary',
    nameArabic: 'الشيخ محمود خليل الحصري',
    styleArabic: 'المصحف المرتل — مثالي للتثبيت والتكرار (آية بآية)',
    bitrate: '128 kbps',
    granularity: 'ayah',
    sourceName: 'EveryAyah.com',
    sourceUrl: 'https://everyayah.com',
    baseUrl: 'https://everyayah.com/data/Husary_128kbps',
  },
  {
    id: 'alafasy',
    nameArabic: 'الشيخ مشاري راشد العفاسي',
    styleArabic: 'تلاوة مرتلة واضحة (آية بآية)',
    bitrate: '128 kbps',
    granularity: 'ayah',
    sourceName: 'EveryAyah.com',
    sourceUrl: 'https://everyayah.com',
    baseUrl: 'https://everyayah.com/data/Alafasy_128kbps',
  },
  {
    id: 'minshawy',
    nameArabic: 'الشيخ محمد صديق المنشاوي',
    styleArabic: 'المصحف المرتل (آية بآية)',
    bitrate: '128 kbps',
    granularity: 'ayah',
    sourceName: 'EveryAyah.com',
    sourceUrl: 'https://everyayah.com',
    baseUrl: 'https://everyayah.com/data/Minshawy_Murattal_128kbps',
  },
  {
    id: 'abdulbasit',
    nameArabic: 'الشيخ عبد الباسط عبد الصمد',
    styleArabic: 'المصحف المرتل (آية بآية)',
    bitrate: '192 kbps',
    granularity: 'ayah',
    sourceName: 'EveryAyah.com',
    sourceUrl: 'https://everyayah.com',
    baseUrl: 'https://everyayah.com/data/Abdul_Basit_Murattal_192kbps',
  },
];

export function getReciterById(id: string): AudioReciter {
  return VERIFIED_RECITERS.find((r) => r.id === id) ?? VERIFIED_RECITERS[0];
}

export function buildVerseAudioUrl(
  reciterId: string,
  surahNumber: number,
  verseNumber: number
): string {
  const reciter = getReciterById(reciterId);
  const sss = String(surahNumber).padStart(3, '0');
  if (reciter.granularity === 'surah') {
    return `${reciter.baseUrl}/${sss}.mp3`;
  }
  const aaa = String(verseNumber).padStart(3, '0');
  return `${reciter.baseUrl}/${sss}${aaa}.mp3`;
}

export function buildSurahAudioUrl(reciterId: string, surahNumber: number): string {
  const reciter = getReciterById(reciterId);
  const sss = String(surahNumber).padStart(3, '0');
  return `${reciter.baseUrl}/${sss}.mp3`;
}
