import type {
  QuranMetaDataset,
  QuranUthmaniDataset,
  StudyPlan,
  StudyPlanDay,
  StudyPlanDirection,
  StudyPlanGoal,
  StudyPlanScopeType,
  StudyPlanSurahSegment,
} from '../types/models';
import { getLocalDateKey, toArabicDigits } from './quranService';

export interface StudyPlanInput {
  goal: StudyPlanGoal;
  scopeType: StudyPlanScopeType;
  startJuz?: number;
  endJuz?: number;
  surahNumber?: number;
  startPage?: number;
  endPage?: number;
  direction?: StudyPlanDirection;
  totalDays: number;
  minutesPerPage?: number;
  startDate?: string; // YYYY-MM-DD
  customTitle?: string;
}

export interface ScopeSummary {
  totalVerses: number;
  totalPages: number;
  distinctMushafPages: number;
  startPage: number;
  endPage: number;
  surahCount: number;
}

interface WeightedVerse {
  surahNumber: number;
  verseNumber: number;
  page: number;
  juz: number;
  pageWeight: number;
}

export const MEMORIZE_PACE_PRESETS = [
  { id: 'fast', label: 'مكثّف', minutesPerPage: 15, hint: '١٥ د / صفحة' },
  { id: 'balanced', label: 'متوازن', minutesPerPage: 20, hint: '٢٠ د / صفحة' },
  { id: 'calm', label: 'هادئ', minutesPerPage: 30, hint: '٣٠ د / صفحة' },
] as const;

export const REVIEW_PACE_PRESETS = [
  { id: 'fast', label: 'سريع', minutesPerPage: 3, hint: '٣ د / صفحة' },
  { id: 'balanced', label: 'متقن', minutesPerPage: 5, hint: '٥ د / صفحة' },
  { id: 'deep', label: 'بتأنٍّ', minutesPerPage: 8, hint: '٨ د / صفحة' },
] as const;

export const JUZ_NAMES_ARABIC: string[] = [
  'الجزء ١ (آلم)',
  'الجزء ٢ (سيقول)',
  'الجزء ٣ (تلك الرسل)',
  'الجزء ٤ (لن تنالوا)',
  'الجزء ٥ (والمحصنات)',
  'الجزء ٦ (لا يحب الله)',
  'الجزء ٧ (وإذا سمعوا)',
  'الجزء ٨ (ولو أننا)',
  'الجزء ٩ (قال الملأ)',
  'الجزء ١٠ (واعلموا)',
  'الجزء ١١ (يعتذرون)',
  'الجزء ١٢ (وما من دابة)',
  'الجزء ١٣ (وما أبرئ)',
  'الجزء ١٤ (ربما)',
  'الجزء ١٥ (سبحان الذي)',
  'الجزء ١٦ (قال ألم)',
  'الجزء ١٧ (اقترب للناس)',
  'الجزء ١٨ (قد أفلح)',
  'الجزء ١٩ (وقال الذين)',
  'الجزء ٢٠ (أمن خلق)',
  'الجزء ٢١ (اتل ما أوحي)',
  'الجزء ٢٢ (ومن يقنت)',
  'الجزء ٢٣ (وما لي)',
  'الجزء ٢٤ (فمن أظلم)',
  'الجزء ٢٥ (إليه يرد)',
  'الجزء ٢٦ (حم)',
  'الجزء ٢٧ (قال فما خطبكم)',
  'الجزء ٢٨ (قد سمع)',
  'الجزء ٢٩ (تبارك)',
  'الجزء ٣٠ (عمّ)',
];

const pageTotalsCache = new WeakMap<QuranUthmaniDataset, Map<number, number>>();

function getPageCharTotals(uthmani: QuranUthmaniDataset): Map<number, number> {
  const cached = pageTotalsCache.get(uthmani);
  if (cached) return cached;

  const totals = new Map<number, number>();
  for (const surah of uthmani.surahs) {
    for (const v of surah.verses) {
      const len = Math.max(1, v.text.length);
      totals.set(v.page, (totals.get(v.page) ?? 0) + len);
    }
  }
  pageTotalsCache.set(uthmani, totals);
  return totals;
}

export function getDefaultMinutesPerPage(goal: StudyPlanGoal): number {
  return goal === 'memorize' ? 20 : 5;
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const parts = dateKey.split('-').map(Number);
  const year = parts[0] || new Date().getFullYear();
  const month = (parts[1] || 1) - 1;
  const day = parts[2] || 1;
  const d = new Date(year, month, day);
  d.setDate(d.getDate() + deltaDays);
  return getLocalDateKey(d);
}

export function formatArabicShortDate(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3) return dateKey;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(d);
  } catch {
    return dateKey;
  }
}

export function formatArabicFullDate(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3) return dateKey;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(d);
  } catch {
    return dateKey;
  }
}

export function formatArabicDays(days: number): string {
  const n = Math.max(1, Math.round(days));
  if (n === 1) return 'يوم واحد';
  if (n === 2) return 'يومان';
  if (n >= 3 && n <= 10) return `${toArabicDigits(n)} أيام`;
  return `${toArabicDigits(n)} يوماً`;
}

export function formatArabicPages(pages: number): string {
  const rounded = Math.round(pages * 10) / 10;
  if (rounded === 1) return 'صفحة واحدة';
  if (rounded === 2) return 'صفحتان';
  if (Number.isInteger(rounded)) {
    if (rounded >= 3 && rounded <= 10) return `${toArabicDigits(rounded)} صفحات`;
    return `${toArabicDigits(rounded)} صفحة`;
  }
  return `${toArabicDigits(rounded.toFixed(1))} صفحة`;
}

export function formatArabicDuration(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) {
    if (m === 1) return 'دقيقة واحدة';
    if (m === 2) return 'دقيقتان';
    if (m >= 3 && m <= 10) return `${toArabicDigits(m)} دقائق`;
    return `${toArabicDigits(m)} دقيقة`;
  }
  const hrs = Math.floor(m / 60);
  const rem = m % 60;
  const hrText =
    hrs === 1 ? 'ساعة' : hrs === 2 ? 'ساعتان' : hrs <= 10 ? `${toArabicDigits(hrs)} ساعات` : `${toArabicDigits(hrs)} ساعة`;
  if (rem === 0) return hrText;
  return `${hrText} و${toArabicDigits(rem)} د`;
}

export function calculateDaysFromPagesPerDay(totalPages: number, pagesPerDay: number): number {
  const safeRate = Math.max(0.1, pagesPerDay);
  return Math.max(1, Math.ceil(totalPages / safeRate));
}

function collectWeightedVerses(
  uthmani: QuranUthmaniDataset,
  input: Pick<
    StudyPlanInput,
    'scopeType' | 'startJuz' | 'endJuz' | 'surahNumber' | 'startPage' | 'endPage' | 'direction'
  >
): { verses: WeightedVerse[]; normalizedScope: { startJuz?: number; endJuz?: number; surahNumber?: number; startPage: number; endPage: number } } {
  const pageTotals = getPageCharTotals(uthmani);
  const bySurah: Array<{ surahNumber: number; items: WeightedVerse[] }> = [];

  let normStartJuz: number | undefined;
  let normEndJuz: number | undefined;
  let normSurah: number | undefined;
  let filterStartPage = 1;
  let filterEndPage = 604;

  if (input.scopeType === 'juz') {
    const j = Math.max(1, Math.min(30, Math.round(input.startJuz ?? 30)));
    normStartJuz = j;
    normEndJuz = j;
  } else if (input.scopeType === 'juz_range') {
    const a = Math.max(1, Math.min(30, Math.round(input.startJuz ?? 28)));
    const b = Math.max(1, Math.min(30, Math.round(input.endJuz ?? 30)));
    normStartJuz = Math.min(a, b);
    normEndJuz = Math.max(a, b);
  } else if (input.scopeType === 'surah') {
    normSurah = Math.max(1, Math.min(114, Math.round(input.surahNumber ?? 67)));
  } else if (input.scopeType === 'page_range') {
    const a = Math.max(1, Math.min(604, Math.round(input.startPage ?? 562)));
    const b = Math.max(1, Math.min(604, Math.round(input.endPage ?? 604)));
    filterStartPage = Math.min(a, b);
    filterEndPage = Math.max(a, b);
  }

  for (const surah of uthmani.surahs) {
    if (input.scopeType === 'surah' && surah.number !== normSurah) continue;

    const matched: WeightedVerse[] = [];
    for (const v of surah.verses) {
      let include = false;
      if (input.scopeType === 'full_quran') {
        include = true;
      } else if (input.scopeType === 'juz') {
        include = v.juz === normStartJuz;
      } else if (input.scopeType === 'juz_range') {
        include = v.juz >= (normStartJuz ?? 1) && v.juz <= (normEndJuz ?? 30);
      } else if (input.scopeType === 'surah') {
        include = true;
      } else if (input.scopeType === 'page_range') {
        include = v.page >= filterStartPage && v.page <= filterEndPage;
      }

      if (include) {
        const totalChars = pageTotals.get(v.page) ?? Math.max(1, v.text.length);
        matched.push({
          surahNumber: surah.number,
          verseNumber: v.number,
          page: v.page,
          juz: v.juz,
          pageWeight: Math.max(1, v.text.length) / totalChars,
        });
      }
    }

    if (matched.length > 0) {
      bySurah.push({ surahNumber: surah.number, items: matched });
    }
  }

  // Reverse direction orders Surahs from last to first (e.g. An-Nas -> An-Naba),
  // while keeping each Surah's verses in natural recitation order 1..N.
  if (input.direction === 'reverse' && bySurah.length > 1) {
    bySurah.reverse();
  }

  const verses: WeightedVerse[] = [];
  let minPage = 604;
  let maxPage = 1;
  for (const group of bySurah) {
    for (const item of group.items) {
      verses.push(item);
      if (item.page < minPage) minPage = item.page;
      if (item.page > maxPage) maxPage = item.page;
    }
  }

  return {
    verses,
    normalizedScope: {
      startJuz: normStartJuz,
      endJuz: normEndJuz,
      surahNumber: normSurah,
      startPage: verses.length > 0 ? minPage : filterStartPage,
      endPage: verses.length > 0 ? maxPage : filterEndPage,
    },
  };
}

export function getScopeSummary(
  uthmani: QuranUthmaniDataset,
  input: Pick<
    StudyPlanInput,
    'scopeType' | 'startJuz' | 'endJuz' | 'surahNumber' | 'startPage' | 'endPage' | 'direction'
  >
): ScopeSummary {
  const { verses, normalizedScope } = collectWeightedVerses(uthmani, input);
  const pageSet = new Set<number>();
  const surahSet = new Set<number>();
  let totalWeight = 0;
  for (const v of verses) {
    totalWeight += v.pageWeight;
    pageSet.add(v.page);
    surahSet.add(v.surahNumber);
  }
  return {
    totalVerses: verses.length,
    totalPages: Math.max(0.1, Math.round(totalWeight * 10) / 10),
    distinctMushafPages: pageSet.size,
    startPage: normalizedScope.startPage,
    endPage: normalizedScope.endPage,
    surahCount: surahSet.size,
  };
}

function groupDaySegments(dayVerses: WeightedVerse[]): StudyPlanSurahSegment[] {
  const segments: StudyPlanSurahSegment[] = [];
  for (const v of dayVerses) {
    const last = segments[segments.length - 1];
    if (last && last.surahNumber === v.surahNumber && v.verseNumber === last.endVerse + 1) {
      last.endVerse = v.verseNumber;
      last.verseCount += 1;
    } else {
      segments.push({
        surahNumber: v.surahNumber,
        startVerse: v.verseNumber,
        endVerse: v.verseNumber,
        verseCount: 1,
      });
    }
  }
  return segments;
}

function generateDefaultPlanTitle(
  meta: QuranMetaDataset,
  goal: StudyPlanGoal,
  scopeType: StudyPlanScopeType,
  norm: { startJuz?: number; endJuz?: number; surahNumber?: number; startPage: number; endPage: number },
  days: number
): string {
  const verb = goal === 'memorize' ? 'حفظ' : 'مراجعة';
  const durationLabel = formatArabicDays(days);

  if (scopeType === 'full_quran') {
    return `خطة ${verb} القرآن الكريم كاملاً في ${durationLabel}`;
  }
  if (scopeType === 'juz' && norm.startJuz) {
    const juzLabel = JUZ_NAMES_ARABIC[norm.startJuz - 1] ?? `الجزء ${toArabicDigits(norm.startJuz)}`;
    return `خطة ${verb} ${juzLabel} في ${durationLabel}`;
  }
  if (scopeType === 'juz_range' && norm.startJuz && norm.endJuz) {
    if (norm.startJuz === norm.endJuz) {
      const juzLabel = JUZ_NAMES_ARABIC[norm.startJuz - 1] ?? `الجزء ${toArabicDigits(norm.startJuz)}`;
      return `خطة ${verb} ${juzLabel} في ${durationLabel}`;
    }
    return `خطة ${verb} الأجزاء ${toArabicDigits(norm.startJuz)} – ${toArabicDigits(norm.endJuz)} في ${durationLabel}`;
  }
  if (scopeType === 'surah' && norm.surahNumber) {
    const sName = meta.surahs[norm.surahNumber - 1]?.nameArabic ?? `${norm.surahNumber}`;
    return `خطة ${verb} سورة ${sName} في ${durationLabel}`;
  }
  return `خطة ${verb} الصفحات ${toArabicDigits(norm.startPage)} – ${toArabicDigits(norm.endPage)} في ${durationLabel}`;
}

/**
 * Generates a complete, balanced day-by-day Memorization or Revision Plan using
 * exact Madani Mushaf pages (1..604) and whole-verse boundaries (zero missing/split verses).
 */
export function buildStudyPlan(
  uthmani: QuranUthmaniDataset,
  meta: QuranMetaDataset,
  input: StudyPlanInput
): StudyPlan {
  const direction: StudyPlanDirection =
    input.scopeType === 'surah' ? 'forward' : input.direction ?? 'forward';
  const { verses, normalizedScope } = collectWeightedVerses(uthmani, {
    ...input,
    direction,
  });

  if (verses.length === 0) {
    throw new Error('لم يُعثر على آيات ضمن النطاق المحدد.');
  }

  const totalWeight = verses.reduce((sum, v) => sum + v.pageWeight, 0);
  const totalPages = Math.max(0.1, Math.round(totalWeight * 10) / 10);
  const requestedDays = Math.max(1, Math.min(1825, Math.round(input.totalDays || 1)));
  // Ensure every day has at least 1 real verse
  const effectiveDays = Math.min(requestedDays, verses.length);
  const minutesPerPage = Math.max(1, Math.min(90, input.minutesPerPage ?? getDefaultMinutesPerPage(input.goal)));
  const startDate = input.startDate || getLocalDateKey(new Date());
  const endDate = addDaysToDateKey(startDate, effectiveDays - 1);

  const days: StudyPlanDay[] = [];
  let cursor = 0;
  let cumulativeWeight = 0;

  for (let d = 1; d <= effectiveDays; d++) {
    const remainingDaysAfterThis = effectiveDays - d;
    const maxEndExclusive = verses.length - remainingDaysAfterThis;
    const targetCum = (totalWeight * d) / effectiveDays;

    let endExclusive: number;
    if (d === effectiveDays) {
      endExclusive = verses.length;
    } else {
      let bestEnd = cursor + 1;
      let runningCum = cumulativeWeight + verses[cursor].pageWeight;
      let bestDiff = Math.abs(runningCum - targetCum);

      for (let idx = cursor + 1; idx < maxEndExclusive; idx++) {
        runningCum += verses[idx].pageWeight;
        const diff = Math.abs(runningCum - targetCum);
        if (diff <= bestDiff) {
          bestDiff = diff;
          bestEnd = idx + 1;
        } else if (runningCum > targetCum) {
          break;
        }
      }
      endExclusive = bestEnd;
    }

    const slice = verses.slice(cursor, endExclusive);
    const dayWeight = slice.reduce((acc, v) => acc + v.pageWeight, 0);
    cumulativeWeight += dayWeight;
    cursor = endExclusive;

    const startPage = slice[0].page;
    const endPage = slice[slice.length - 1].page;
    const pageCount = Math.max(0.1, Math.round(dayWeight * 10) / 10);
    const estimatedMinutes = Math.max(2, Math.round(dayWeight * minutesPerPage));

    days.push({
      dayNumber: d,
      scheduledDate: addDaysToDateKey(startDate, d - 1),
      startPage,
      endPage,
      pageCount,
      verseCount: slice.length,
      estimatedMinutes,
      segments: groupDaySegments(slice),
      completedAt: null,
    });
  }

  const pagesPerDay = Math.max(0.1, Math.round((totalWeight / effectiveDays) * 10) / 10);
  const versesPerDay = Math.max(1, Math.round(verses.length / effectiveDays));
  const dailyMinutes = Math.max(2, Math.round((totalWeight / effectiveDays) * minutesPerPage));
  const nowIso = new Date().toISOString();

  const title =
    input.customTitle?.trim() ||
    generateDefaultPlanTitle(meta, input.goal, input.scopeType, normalizedScope, effectiveDays);

  return {
    id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    goal: input.goal,
    scopeType: input.scopeType,
    startJuz: normalizedScope.startJuz,
    endJuz: normalizedScope.endJuz,
    surahNumber: normalizedScope.surahNumber,
    startPage: normalizedScope.startPage,
    endPage: normalizedScope.endPage,
    direction,
    totalDays: effectiveDays,
    totalPages,
    totalVerses: verses.length,
    pagesPerDay,
    versesPerDay,
    minutesPerPage,
    dailyMinutes,
    startDate,
    endDate,
    days,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function getPlanProgress(plan: StudyPlan): {
  completedDays: number;
  totalDays: number;
  percent: number;
  completedPages: number;
  remainingPages: number;
  remainingDays: number;
  isComplete: boolean;
} {
  let completedDays = 0;
  let completedPagesRaw = 0;
  for (const day of plan.days) {
    if (day.completedAt) {
      completedDays += 1;
      completedPagesRaw += day.pageCount;
    }
  }
  const totalDays = Math.max(1, plan.days.length);
  const percent = Math.min(100, Math.round((completedDays / totalDays) * 100));
  const completedPages = Math.min(plan.totalPages, Math.round(completedPagesRaw * 10) / 10);
  const remainingPages = Math.max(0, Math.round((plan.totalPages - completedPages) * 10) / 10);
  return {
    completedDays,
    totalDays,
    percent,
    completedPages,
    remainingPages,
    remainingDays: Math.max(0, totalDays - completedDays),
    isComplete: completedDays >= totalDays,
  };
}

/**
 * Returns the next actionable day in the plan (first uncompleted day, or today's scheduled day).
 */
export function getActiveDayForPlan(plan: StudyPlan): StudyPlanDay | null {
  const firstUncompleted = plan.days.find((d) => !d.completedAt);
  return firstUncompleted ?? null;
}
