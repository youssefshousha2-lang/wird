/**
 * Verified Mutashabihat (Similar Verses) Coordinate Reference Index
 *
 * IMPORTANT INTEGRITY RULE:
 * This index contains ONLY (surahNumber, verseNumber) coordinates and short study hints.
 * NO Quranic text is written or stored here. Every verse displayed to the user is loaded
 * verbatim at runtime from the verified Tanzil Uthmani dataset.
 */

export interface MutashabihatPair {
  id: string;
  surahA: number;
  verseA: number;
  surahB: number;
  verseB: number;
  focusHint: string;
}

export const VERIFIED_MUTASHABIHAT_PAIRS: MutashabihatPair[] = [
  {
    id: 'mut-baqarah-35-araf-19',
    surahA: 2,
    verseA: 35,
    surahB: 7,
    verseB: 19,
    focusHint: 'قارن بين «وكلا منها رغداً» في البقرة و«فكلا من حيث شئتما» في الأعراف.',
  },
  {
    id: 'mut-baqarah-47-122',
    surahA: 2,
    verseA: 47,
    surahB: 2,
    verseB: 122,
    focusHint: 'آيتان متطابقتان في اللفظ بسورة البقرة — تنبّه لما يأتي بعد كل موضع.',
  },
  {
    id: 'mut-baqarah-58-araf-161',
    surahA: 2,
    verseA: 58,
    surahB: 7,
    verseB: 161,
    focusHint: 'قارن بين «وإذ قلنا ادخلوا» و«وإذ قيل لهم اسكنوا»، وترتيب «حطة» و«وادخلوا الباب سجداً».',
  },
  {
    id: 'mut-baqarah-60-araf-160',
    surahA: 2,
    verseA: 60,
    surahB: 7,
    verseB: 160,
    focusHint: 'انتبه للفرق بين «فانفجرت» في البقرة و«فانبجست» في الأعراف.',
  },
  {
    id: 'mut-baqarah-173-nahl-115',
    surahA: 2,
    verseA: 173,
    surahB: 16,
    verseB: 115,
    focusHint: 'قارن ختام الآيتين: «فلا إثم عليه إن الله غفور رحيم» مقابل «فإن الله غفور رحيم».',
  },
  {
    id: 'mut-imran-18-59-hashr',
    surahA: 3,
    verseA: 51,
    surahB: 19,
    verseB: 36,
    focusHint: 'قارن بداية الآية: «إن الله ربي وربكم» في آل عمران مقابل «وإن الله ربي وربكم» في مريم.',
  },
  {
    id: 'mut-anam-151-isra-31',
    surahA: 6,
    verseA: 151,
    surahB: 17,
    verseB: 31,
    focusHint: 'قارن «من إملاق نحن نرزقكم وإياهم» في الأنعام مع «خشية إملاق نحن نرزقهم وإياكم» في الإسراء.',
  },
  {
    id: 'mut-yasin-48-mulk-25',
    surahA: 36,
    verseA: 48,
    surahB: 67,
    verseB: 25,
    focusHint: 'موضع «ويقولون متى هذا الوعد إن كنتم صادقين» المتكرر — اربط كل موضع بالآية التي تليه.',
  },
  {
    id: 'mut-mulk-25-saba-29',
    surahA: 67,
    verseA: 25,
    surahB: 34,
    verseB: 29,
    focusHint: 'قارن الرد بعد «ويقولون متى هذا الوعد»: في الملك «قل إنما العلم عند الله» وفي سبأ «قل لكم ميعاد يوم».',
  },
  {
    id: 'mut-mulk-13-14-baqarah',
    surahA: 67,
    verseA: 2,
    surahB: 18,
    verseB: 7,
    focusHint: 'قارن «ليبلوكم أيكم أحسن عملاً» في الملك مع «لنبلوهم أيهم أحسن عملاً» في الكهف.',
  },
  {
    id: 'mut-qalam-36-saffat-154',
    surahA: 68,
    verseA: 36,
    surahB: 37,
    verseB: 154,
    focusHint: 'موضع «ما لكم كيف تحكمون» — راقب السياق قبلها وبعدها في القلم والصافات.',
  },
  {
    id: 'mut-haqqah-52-waqiah-74',
    surahA: 69,
    verseA: 52,
    surahB: 56,
    verseB: 74,
    focusHint: 'آية «فسبح باسم ربك العظيم» في ختام الحاقة وموضعها داخل سورة الواقعة.',
  },
  {
    id: 'mut-mursalat-15-19',
    surahA: 77,
    verseA: 15,
    surahB: 77,
    verseB: 19,
    focusHint: 'تكرّر الفاصلة في سورة المرسلات — ثبّت الآية التي تلي كل تكرار.',
  },
  {
    id: 'mut-naba-39-muddathir-55',
    surahA: 78,
    verseA: 39,
    surahB: 73,
    verseB: 19,
    focusHint: 'قارن «فمن شاء اتخذ إلى ربه مآباً» في النبأ مع «فمن شاء اتخذ إلى ربه سبيلاً» في المزمل والإنسان.',
  },
  {
    id: 'mut-naziat-15-taha-9',
    surahA: 79,
    verseA: 15,
    surahB: 20,
    verseB: 9,
    focusHint: 'قارن «هل أتاك حديث موسى» في النازعات مع «وهل أتاك حديث موسى» بالواو في طه.',
  },
  {
    id: 'mut-abasa-11-muddathir-54',
    surahA: 80,
    verseA: 11,
    surahB: 74,
    verseB: 54,
    focusHint: 'قارن «كلا إنها تذكرة» في عبس مع «كلا إنه تذكرة» في المدثر.',
  },
  {
    id: 'mut-infitar-13-mutaffifin-22',
    surahA: 82,
    verseA: 13,
    surahB: 83,
    verseB: 22,
    focusHint: 'آية «إن الأبرار لفي نعيم» في الانفطار والمطففين — تنبّه لما يليها في كل سورة.',
  },
  {
    id: 'mut-inshiqaq-25-tin-6',
    surahA: 84,
    verseA: 25,
    surahB: 95,
    verseB: 6,
    focusHint: 'آية «إلا الذين آمنوا وعملوا الصالحات فلهم أجر غير ممنون» في الانشقاق والتين.',
  },
  {
    id: 'mut-ala-8-layl-7',
    surahA: 87,
    verseA: 8,
    surahB: 92,
    verseB: 7,
    focusHint: 'قارن «ونيسرك لليسرى» في الأعلى مع «فسنيسره لليسرى» في الليل.',
  },
  {
    id: 'mut-ghashiyah-1-buruj-17',
    surahA: 88,
    verseA: 1,
    surahB: 85,
    verseB: 17,
    focusHint: 'قارن افتتاحية «هل أتاك حديث الغاشية» مع «هل أتاك حديث الجنود» في البروج.',
  },
  {
    id: 'mut-shams-11-haqqah-4',
    surahA: 91,
    verseA: 11,
    surahB: 69,
    verseB: 4,
    focusHint: 'قارن ذكر تكذيب ثمود في الشمس «كذبت ثمود بطغواها» وفي الحاقة «كذبت ثمود وعاد بالقارعة».',
  },
  {
    id: 'mut-kafirun-3-5',
    surahA: 109,
    verseA: 3,
    surahB: 109,
    verseB: 5,
    focusHint: 'التمييز الدقيق بين الآية الثالثة والرابعة والخامسة في سورة الكافرون («ولا أنتم عابدون ما أعبد» و«ولا أنا عابد ما عبدتم»).',
  },
  {
    id: 'mut-falaq-1-nas-1',
    surahA: 113,
    verseA: 1,
    surahB: 114,
    verseB: 1,
    focusHint: 'مقارنة مطلع المعوذتين «قل أعوذ برب الفلق» و«قل أعوذ برب الناس».',
  },
];
