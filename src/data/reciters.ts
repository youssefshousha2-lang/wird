import type { AudioReciter } from '../types/models';

export const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export const VERSE_REPEAT_OPTIONS = [1, 2, 3, 5, 0] as const; // 0 = infinite loop

/**
 * Verified Quran Recitation Audio Sources:
 *  - Sheikh Ahmed Mohamed Amer: Full 114 surahs via MP3Quran.net + official 6,236-ayah millisecond
 *    timing table (`ahmed-amer-timings.json`) enabling exact ayah-by-ayah playback & repeat!
 *  - Ayah-by-ayah reciters via EveryAyah.com ({SSS}{AAA}.mp3)
 */
export const VERIFIED_RECITERS: AudioReciter[] = [
  {
    id: 'ahmed_amer',
    nameArabic: 'الشيخ أحمد محمد عامر',
    styleArabic: 'المصحف المرتل — حفص عن عاصم (آية بآية بتوقيت دقيق)',
    bitrate: '128 kbps',
    granularity: 'timed_surah',
    sourceName: 'MP3Quran.net',
    sourceUrl: 'https://mp3quran.net',
    baseUrl: 'https://cdn.mp3quran.net/audio/ahmad-amer/r1',
    timingsPath: './data/ahmed-amer-timings.json',
  },
  {
    id: 'luhaidan',
    nameArabic: 'الشيخ محمد اللحيدان',
    styleArabic: 'تلاوة خاشعة — حفص عن عاصم (آية بآية بتوقيت دقيق)',
    bitrate: '128 kbps',
    granularity: 'timed_surah',
    sourceName: 'MP3Quran.net',
    sourceUrl: 'https://mp3quran.net',
    baseUrl: 'https://cdn.mp3quran.net/audio/muhammad-luhaidan/r1',
    timingsPath: './data/muhammad-luhaidan-timings.json',
  },
  {
    id: 'yasser_dosari',
    nameArabic: 'الشيخ ياسر الدوسري',
    styleArabic: 'تلاوة مؤثرة — إمام المسجد الحرام (آية بآية)',
    bitrate: '128 kbps',
    granularity: 'ayah',
    sourceName: 'EveryAyah.com',
    sourceUrl: 'https://everyayah.com',
    baseUrl: 'https://everyayah.com/data/Yasser_Ad-Dussary_128kbps',
  },
  {
    id: 'badr_turki',
    nameArabic: 'الشيخ بدر التركي',
    styleArabic: 'المصحف المرتل — حفص عن عاصم (آية بآية بتوقيت دقيق)',
    bitrate: '128 kbps',
    granularity: 'timed_surah',
    sourceName: 'MP3Quran.net',
    sourceUrl: 'https://mp3quran.net',
    baseUrl: 'https://cdn.mp3quran.net/audio/badr-turki/r1',
    timingsPath: './data/badr-turki-timings.json',
  },
  {
    id: 'ahmad_talib',
    nameArabic: 'الشيخ أحمد بن طالب بن حميد',
    styleArabic: 'إمام المسجد النبوي — حفص عن عاصم (آية بآية بتوقيت دقيق)',
    bitrate: '128 kbps',
    granularity: 'timed_surah',
    sourceName: 'MP3Quran.net',
    sourceUrl: 'https://mp3quran.net',
    baseUrl: 'https://cdn.mp3quran.net/audio/ahmad-humaid/r1',
    timingsPath: './data/ahmad-talib-timings.json',
  },
  {
    id: 'muhammad_ayyub',
    nameArabic: 'الشيخ محمد أيوب',
    styleArabic: 'تلاوة حجازية خاشعة — إمام المسجد النبوي سابقاً (آية بآية)',
    bitrate: '128 kbps',
    granularity: 'ayah',
    sourceName: 'EveryAyah.com',
    sourceUrl: 'https://everyayah.com',
    baseUrl: 'https://everyayah.com/data/Muhammad_Ayyoub_128kbps',
  },
  {
    id: 'ali_jaber',
    nameArabic: 'الشيخ علي جابر',
    styleArabic: 'تلاوة المسجد الحرام الخاشعة (آية بآية)',
    bitrate: '64 kbps',
    granularity: 'ayah',
    sourceName: 'EveryAyah.com',
    sourceUrl: 'https://everyayah.com',
    baseUrl: 'https://everyayah.com/data/Ali_Jaber_64kbps',
  },
  {
    id: 'hudhaify',
    nameArabic: 'الشيخ علي بن عبد الرحمن الحذيفي',
    styleArabic: 'المصحف المرتل — إمام المسجد النبوي (آية بآية)',
    bitrate: '128 kbps',
    granularity: 'ayah',
    sourceName: 'EveryAyah.com',
    sourceUrl: 'https://everyayah.com',
    baseUrl: 'https://everyayah.com/data/Hudhaify_128kbps',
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
  if (reciter.granularity === 'surah' || reciter.granularity === 'timed_surah') {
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
