import React, { useMemo, useState } from 'react';
import {
  CalendarRange,
  CheckCircle2,
  Circle,
  BookOpen,
  Mic,
  Headphones,
  Plus,
  Trash2,
  Clock,
  Layers,
  Sparkles,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  BookmarkPlus,
} from 'lucide-react';
import { useWird } from '../context/WirdContext';
import { getLocalDateKey, toArabicDigits } from '../services/quranService';
import {
  buildStudyPlan,
  calculateDaysFromPagesPerDay,
  formatArabicDays,
  formatArabicDuration,
  formatArabicFullDate,
  formatArabicPages,
  formatArabicShortDate,
  getActiveDayForPlan,
  getDefaultMinutesPerPage,
  getPlanProgress,
  getScopeSummary,
  JUZ_NAMES_ARABIC,
  MEMORIZE_PACE_PRESETS,
  REVIEW_PACE_PRESETS,
} from '../services/studyPlanEngine';
import type {
  StudyPlan,
  StudyPlanDay,
  StudyPlanDirection,
  StudyPlanGoal,
  StudyPlanScopeType,
} from '../types/models';

const SCOPE_OPTIONS: Array<{ id: StudyPlanScopeType; label: string }> = [
  { id: 'full_quran', label: 'القرآن كاملاً' },
  { id: 'juz', label: 'جزء معين' },
  { id: 'juz_range', label: 'عدة أجزاء' },
  { id: 'surah', label: 'سورة معينة' },
  { id: 'page_range', label: 'نطاق صفحات' },
];

const PAGES_PER_DAY_PRESETS = [0.5, 1, 2, 3, 5, 10, 20];

function getDayPresetsForScope(scope: StudyPlanScopeType): number[] {
  if (scope === 'full_quran') return [7, 15, 30, 60, 90, 180, 365, 604];
  if (scope === 'surah') return [1, 3, 5, 7, 14, 30];
  return [3, 5, 7, 10, 14, 21, 30];
}

export const StudyPlannerView: React.FC = () => {
  const {
    quranMeta,
    quranUthmani,
    studyPlans,
    saveStudyPlan,
    toggleStudyPlanDay,
    deleteStudyPlan,
    openInLibrary,
    openInAudio,
    upsertPassage,
  } = useWird();

  // Builder state
  const [showBuilder, setShowBuilder] = useState<boolean>(studyPlans.length === 0);
  const [goal, setGoal] = useState<StudyPlanGoal>('review');
  const [scopeType, setScopeType] = useState<StudyPlanScopeType>('juz');
  const [startJuz, setStartJuz] = useState<number>(30);
  const [endJuz, setEndJuz] = useState<number>(30);
  const [surahNumber, setSurahNumber] = useState<number>(67);
  const [startPage, setStartPage] = useState<number>(562);
  const [endPage, setEndPage] = useState<number>(604);
  const [direction, setDirection] = useState<StudyPlanDirection>('forward');
  const [calcMode, setCalcMode] = useState<'by_days' | 'by_pages'>('by_days');
  const [requestedDays, setRequestedDays] = useState<number>(7);
  const [targetPagesPerDay, setTargetPagesPerDay] = useState<number>(2);
  const [minutesPerPage, setMinutesPerPage] = useState<number>(getDefaultMinutesPerPage('review'));
  const [startDate, setStartDate] = useState<string>(() => getLocalDateKey(new Date()));
  const [customTitle, setCustomTitle] = useState<string>('');
  const [syncDailyGoal, setSyncDailyGoal] = useState<boolean>(false);
  const [showPreviewSchedule, setShowPreviewSchedule] = useState<boolean>(false);

  // Active saved plan state
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [dayFilter, setDayFilter] = useState<'all' | 'remaining' | 'completed'>('all');
  const [visibleDaysLimit, setVisibleDaysLimit] = useState<number>(30);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 4000);
  };

  const handleGoalChange = (nextGoal: StudyPlanGoal) => {
    setGoal(nextGoal);
    setMinutesPerPage(getDefaultMinutesPerPage(nextGoal));
  };

  const handleScopeChange = (nextScope: StudyPlanScopeType) => {
    setScopeType(nextScope);
    if (nextScope === 'full_quran' && requestedDays < 15) {
      setRequestedDays(goal === 'review' ? 30 : 365);
    } else if (nextScope === 'juz' && requestedDays > 60) {
      setRequestedDays(goal === 'review' ? 7 : 20);
    } else if (nextScope === 'juz_range') {
      setStartJuz(28);
      setEndJuz(30);
      if (requestedDays > 90) setRequestedDays(14);
    } else if (nextScope === 'surah' && requestedDays > 30) {
      setRequestedDays(5);
    }
  };

  const scopeSummary = useMemo(() => {
    if (!quranUthmani) return null;
    return getScopeSummary(quranUthmani, {
      scopeType,
      startJuz,
      endJuz,
      surahNumber,
      startPage,
      endPage,
      direction,
    });
  }, [direction, endJuz, endPage, quranUthmani, scopeType, startJuz, startPage, surahNumber]);

  const effectiveInputDays = useMemo(() => {
    if (calcMode === 'by_pages' && scopeSummary) {
      return calculateDaysFromPagesPerDay(scopeSummary.totalPages, targetPagesPerDay);
    }
    return Math.max(1, Math.min(1825, Math.round(requestedDays || 1)));
  }, [calcMode, requestedDays, scopeSummary, targetPagesPerDay]);

  const previewPlan = useMemo<StudyPlan | null>(() => {
    if (!quranUthmani || !quranMeta) return null;
    try {
      return buildStudyPlan(quranUthmani, quranMeta, {
        goal,
        scopeType,
        startJuz,
        endJuz,
        surahNumber,
        startPage,
        endPage,
        direction,
        totalDays: effectiveInputDays,
        minutesPerPage,
        startDate,
        customTitle,
      });
    } catch {
      return null;
    }
  }, [
    customTitle,
    direction,
    effectiveInputDays,
    endJuz,
    endPage,
    goal,
    minutesPerPage,
    quranMeta,
    quranUthmani,
    scopeType,
    startDate,
    startJuz,
    startPage,
    surahNumber,
  ]);

  const activePlan = useMemo<StudyPlan | null>(() => {
    if (studyPlans.length === 0) return null;
    if (selectedPlanId) {
      const found = studyPlans.find((p) => p.id === selectedPlanId);
      if (found) return found;
    }
    return studyPlans[0];
  }, [selectedPlanId, studyPlans]);

  const activePlanProgress = useMemo(
    () => (activePlan ? getPlanProgress(activePlan) : null),
    [activePlan]
  );

  const activePlanTodayDay = useMemo(
    () => (activePlan ? getActiveDayForPlan(activePlan) : null),
    [activePlan]
  );

  const filteredPlanDays = useMemo(() => {
    if (!activePlan) return [];
    if (dayFilter === 'remaining') return activePlan.days.filter((d) => !d.completedAt);
    if (dayFilter === 'completed') return activePlan.days.filter((d) => Boolean(d.completedAt));
    return activePlan.days;
  }, [activePlan, dayFilter]);

  const handleSavePlan = async () => {
    if (!previewPlan) return;
    await saveStudyPlan(previewPlan, syncDailyGoal);
    setSelectedPlanId(previewPlan.id);
    setShowBuilder(false);
    setCustomTitle('');
    setVisibleDaysLimit(30);
    setDayFilter('all');
    showToast(
      syncDailyGoal
        ? `تم حفظ الخطة وتحديث هدفك اليومي إلى ${toArabicDigits(previewPlan.dailyMinutes)} دقيقة ✓`
        : 'تم حفظ الخطة وتفعيل الجدول اليومي بنجاح ✓'
    );
  };

  const handleDeletePlan = async (plan: StudyPlan) => {
    await deleteStudyPlan(plan.id);
    if (selectedPlanId === plan.id) setSelectedPlanId(null);
    if (studyPlans.length <= 1) setShowBuilder(true);
    showToast('تم حذف الخطة بنجاح.');
  };

  const handleSyncDayToMemorized = async (plan: StudyPlan, day: StudyPlanDay) => {
    for (const seg of day.segments) {
      await upsertPassage({
        surahNumber: seg.surahNumber,
        startVerse: seg.startVerse,
        endVerse: seg.endVerse,
        memorizationStatus: plan.goal === 'memorize' ? 'memorized' : 'memorized',
        confidenceLevel: plan.goal === 'memorize' ? 3 : 4,
      });
    }
    showToast(`تم تسجيل آيات اليوم ${toArabicDigits(day.dayNumber)} في محفوظك وتوليد بطاقاتها ✓`);
  };

  const pacePresets = goal === 'memorize' ? MEMORIZE_PACE_PRESETS : REVIEW_PACE_PRESETS;
  const dayPresets = getDayPresetsForScope(scopeType);

  if (!quranMeta || !quranUthmani) return null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-wird-text">
            <CalendarRange className="h-6 w-6 text-wird-emerald" />
            <span>مُخطِّط الحفظ والمراجعة</span>
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-wird-muted">
            اختر القرآن كاملاً أو جزءاً أو سورة محددة وحدّد عدد الأيام، ليقسم لك وِرد الخطة بالصفحات والآيات
            والوقت اليومي المقترح.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowBuilder((v) => !v)}
          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-wird-emerald px-4 py-2 text-xs font-bold text-white shadow-calm transition hover:bg-wird-emeraldHover"
        >
          {showBuilder && studyPlans.length > 0 ? (
            <>
              <ChevronUp className="h-4 w-4" />
              <span>إخفاء منشئ الخطط</span>
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" />
              <span>إنشاء خطة جديدة</span>
            </>
          )}
        </button>
      </div>

      {toastMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-wird-emerald/30 bg-wird-emeraldSoft/70 px-4 py-2.5 text-xs font-semibold text-wird-emerald">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* ── PLAN BUILDER & LIVE CALCULATOR ───────────────────────────────────── */}
      {showBuilder && (
        <section className="wird-card space-y-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-wird-text">صمّم خطة حفظ أو مراجعة مخصصة</h2>
            <span className="rounded-full bg-wird-goldSoft px-3 py-0.5 text-[11px] font-semibold text-wird-gold">
              مصحف المدينة (٦٠٤ صفحة • ٦٬٢٣٦ آية)
            </span>
          </div>

          {/* 1. Goal: Memorize vs Review */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-wird-muted">١. نوع الخطة</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleGoalChange('memorize')}
                className={`flex min-h-[54px] flex-col items-center justify-center rounded-xl border p-3 text-center transition ${
                  goal === 'memorize'
                    ? 'border-wird-emerald bg-wird-emerald text-white shadow-calm'
                    : 'border-wird-border bg-wird-surfaceAlt/50 text-wird-text hover:border-wird-emerald'
                }`}
              >
                <span className="text-sm font-bold">حفظ جديد</span>
                <span
                  className={`text-[11px] ${
                    goal === 'memorize' ? 'text-white/80' : 'text-wird-muted'
                  }`}
                >
                  حفظ آيات وصفحات جديدة بانتظام
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleGoalChange('review')}
                className={`flex min-h-[54px] flex-col items-center justify-center rounded-xl border p-3 text-center transition ${
                  goal === 'review'
                    ? 'border-wird-gold bg-wird-gold text-white shadow-calm'
                    : 'border-wird-border bg-wird-surfaceAlt/50 text-wird-text hover:border-wird-gold'
                }`}
              >
                <span className="text-sm font-bold">مراجعة وتثبيت</span>
                <span
                  className={`text-[11px] ${
                    goal === 'review' ? 'text-white/85' : 'text-wird-muted'
                  }`}
                >
                  تثبيت المحفوظ ومراجعة الأجزاء
                </span>
              </button>
            </div>
          </div>

          {/* 2. Scope Selection */}
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-wird-muted">
              ٢. النطاق المطلوب ({goal === 'memorize' ? 'للحفظ' : 'للمراجعة'})
            </label>
            <div className="flex flex-wrap gap-2">
              {SCOPE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleScopeChange(opt.id)}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                    scopeType === opt.id
                      ? 'border-wird-emerald bg-wird-emeraldSoft text-wird-emerald'
                      : 'border-wird-border bg-wird-bg text-wird-muted hover:text-wird-text'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {scopeType === 'juz' && (
              <div className="max-w-md">
                <label className="mb-1 block text-[11px] text-wird-muted">اختر الجزء</label>
                <select
                  aria-label="اختر الجزء"
                  value={startJuz}
                  onChange={(e) => setStartJuz(Number(e.target.value))}
                  className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2.5 text-sm text-wird-text outline-none focus:border-wird-emerald"
                >
                  {JUZ_NAMES_ARABIC.map((label, idx) => (
                    <option key={idx + 1} value={idx + 1}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {scopeType === 'juz_range' && (
              <div className="grid max-w-lg grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] text-wird-muted">من الجزء</label>
                  <select
                    aria-label="من الجزء"
                    value={startJuz}
                    onChange={(e) => setStartJuz(Number(e.target.value))}
                    className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2.5 text-sm text-wird-text outline-none focus:border-wird-emerald"
                  >
                    {JUZ_NAMES_ARABIC.map((label, idx) => (
                      <option key={idx + 1} value={idx + 1}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-wird-muted">إلى الجزء</label>
                  <select
                    aria-label="إلى الجزء"
                    value={endJuz}
                    onChange={(e) => setEndJuz(Number(e.target.value))}
                    className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2.5 text-sm text-wird-text outline-none focus:border-wird-emerald"
                  >
                    {JUZ_NAMES_ARABIC.map((label, idx) => (
                      <option key={idx + 1} value={idx + 1}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {scopeType === 'surah' && (
              <div className="max-w-md">
                <label className="mb-1 block text-[11px] text-wird-muted">اختر السورة</label>
                <select
                  aria-label="اختر السورة"
                  value={surahNumber}
                  onChange={(e) => setSurahNumber(Number(e.target.value))}
                  className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2.5 text-sm text-wird-text outline-none focus:border-wird-emerald"
                >
                  {quranMeta.surahs.map((s) => (
                    <option key={s.number} value={s.number}>
                      {toArabicDigits(s.number)}. سورة {s.nameArabic} ({toArabicDigits(s.ayahCount)} آية)
                    </option>
                  ))}
                </select>
              </div>
            )}

            {scopeType === 'page_range' && (
              <div className="grid max-w-md grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] text-wird-muted">من صفحة (١ – ٦٠٤)</label>
                  <input
                    type="number"
                    min={1}
                    max={604}
                    value={startPage}
                    onChange={(e) => setStartPage(Math.max(1, Math.min(604, Number(e.target.value) || 1)))}
                    className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2.5 text-sm text-wird-text outline-none focus:border-wird-emerald"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-wird-muted">إلى صفحة (١ – ٦٠٤)</label>
                  <input
                    type="number"
                    min={1}
                    max={604}
                    value={endPage}
                    onChange={(e) => setEndPage(Math.max(1, Math.min(604, Number(e.target.value) || 1)))}
                    className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2.5 text-sm text-wird-text outline-none focus:border-wird-emerald"
                  />
                </div>
              </div>
            )}

            {scopeSummary && (
              <p className="text-xs text-wird-muted">
                النطاق المختار:{' '}
                <strong className="text-wird-text">{formatArabicPages(scopeSummary.totalPages)}</strong>{' '}
                (ص {toArabicDigits(scopeSummary.startPage)} – {toArabicDigits(scopeSummary.endPage)}) •{' '}
                <strong className="text-wird-text">{toArabicDigits(scopeSummary.totalVerses)} آية</strong> •{' '}
                {toArabicDigits(scopeSummary.surahCount)} سورة
              </p>
            )}
          </div>

          {/* 3. Duration (Days OR Pages/day) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-wird-muted">٣. المدة الزمنية للخطة</label>
              <div className="inline-flex rounded-xl border border-wird-border bg-wird-surfaceAlt/60 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setCalcMode('by_days')}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                    calcMode === 'by_days'
                      ? 'bg-wird-surface text-wird-emerald shadow-sm'
                      : 'text-wird-muted'
                  }`}
                >
                  حسب عدد الأيام
                </button>
                <button
                  type="button"
                  onClick={() => setCalcMode('by_pages')}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                    calcMode === 'by_pages'
                      ? 'bg-wird-surface text-wird-emerald shadow-sm'
                      : 'text-wird-muted'
                  }`}
                >
                  حسب الصفحات يومياً
                </button>
              </div>
            </div>

            {calcMode === 'by_days' ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="w-40">
                    <input
                      type="number"
                      aria-label="عدد الأيام"
                      min={1}
                      max={1825}
                      value={requestedDays}
                      onChange={(e) =>
                        setRequestedDays(Math.max(1, Math.min(1825, Number(e.target.value) || 1)))
                      }
                      className="w-full rounded-xl border border-wird-border bg-wird-bg px-3.5 py-2.5 text-base font-bold text-wird-emerald outline-none focus:border-wird-emerald"
                    />
                  </div>
                  <span className="text-xs text-wird-muted">
                    ({formatArabicDays(requestedDays)})
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {dayPresets.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setRequestedDays(d)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        requestedDays === d
                          ? 'border-wird-emerald bg-wird-emerald text-white'
                          : 'border-wird-border bg-wird-bg text-wird-muted hover:border-wird-emerald hover:text-wird-emerald'
                      }`}
                    >
                      {toArabicDigits(d)} {d <= 10 ? 'أيام' : 'يوم'}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="w-40">
                    <input
                      type="number"
                      aria-label="عدد الصفحات يومياً"
                      min={0.25}
                      max={60}
                      step={0.5}
                      value={targetPagesPerDay}
                      onChange={(e) =>
                        setTargetPagesPerDay(Math.max(0.25, Math.min(60, Number(e.target.value) || 0.5)))
                      }
                      className="w-full rounded-xl border border-wird-border bg-wird-bg px-3.5 py-2.5 text-base font-bold text-wird-emerald outline-none focus:border-wird-emerald"
                    />
                  </div>
                  <span className="text-xs text-wird-muted">صفحة يومياً</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PAGES_PER_DAY_PRESETS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setTargetPagesPerDay(p)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        targetPagesPerDay === p
                          ? 'border-wird-emerald bg-wird-emerald text-white'
                          : 'border-wird-border bg-wird-bg text-wird-muted hover:border-wird-emerald hover:text-wird-emerald'
                      }`}
                    >
                      {toArabicDigits(p)} صفحة/يوم
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 4. Pace, Direction & Start Date */}
          <div className="grid gap-4 border-t border-wird-border/70 pt-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold text-wird-muted">
                معدّل الوقت لكل صفحة ({toArabicDigits(minutesPerPage)} د)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {pacePresets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setMinutesPerPage(p.minutesPerPage)}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                      minutesPerPage === p.minutesPerPage
                        ? 'border-wird-emerald bg-wird-emeraldSoft text-wird-emerald'
                        : 'border-wird-border bg-wird-bg text-wird-muted'
                    }`}
                  >
                    {p.label} ({p.hint})
                  </button>
                ))}
              </div>
            </div>

            {scopeType !== 'surah' && (
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold text-wird-muted">
                  ترتيب التدرّج في السور
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDirection('forward')}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                      direction === 'forward'
                        ? 'border-wird-emerald bg-wird-emeraldSoft text-wird-emerald'
                        : 'border-wird-border bg-wird-bg text-wird-muted'
                    }`}
                  >
                    من البداية
                  </button>
                  <button
                    type="button"
                    onClick={() => setDirection('reverse')}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                      direction === 'reverse'
                        ? 'border-wird-emerald bg-wird-emeraldSoft text-wird-emerald'
                        : 'border-wird-border bg-wird-bg text-wird-muted'
                    }`}
                  >
                    من آخر سورة
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-[11px] font-semibold text-wird-muted">
                تاريخ البدء
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value || getLocalDateKey(new Date()))}
                className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-1.5 text-xs text-wird-text outline-none focus:border-wird-emerald"
              />
            </div>
          </div>

          {/* ── LIVE RESULT SUMMARY BANNER ──────────────────────────────────── */}
          {previewPlan && (
            <div className="rounded-2xl border border-wird-emerald/25 bg-wird-emeraldSoft/45 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-wird-emerald" />
                  <h3 className="text-sm font-bold text-wird-text">{previewPlan.title}</h3>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    previewPlan.goal === 'memorize'
                      ? 'bg-wird-emerald text-white'
                      : 'bg-wird-gold text-white'
                  }`}
                >
                  {previewPlan.goal === 'memorize' ? 'خطة حفظ' : 'خطة مراجعة'}
                </span>
              </div>

              {calcMode === 'by_days' && requestedDays > previewPlan.totalDays && (
                <p className="mt-2 rounded-lg bg-wird-amberSoft/70 px-3 py-1.5 text-[11px] text-wird-amber">
                  تم ضبط المدة تلقائياً إلى {formatArabicDays(previewPlan.totalDays)} لتساوي عدد آيات النطاق
                  المختار حتى لا توجد أيام فارغة.
                </p>
              )}

              {/* 4 Key Live Answer Cards */}
              <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-xl border border-wird-border bg-wird-surface p-3">
                  <span className="flex items-center gap-1 text-[11px] text-wird-muted">
                    <Layers className="h-3.5 w-3.5 text-wird-emerald" />
                    <span>المطلوب يومياً</span>
                  </span>
                  <p className="mt-1.5 text-lg font-bold text-wird-emerald">
                    {formatArabicPages(previewPlan.pagesPerDay)}
                  </p>
                  <p className="text-[11px] text-wird-muted">يومياً تقريباً</p>
                </div>

                <div className="rounded-xl border border-wird-border bg-wird-surface p-3">
                  <span className="flex items-center gap-1 text-[11px] text-wird-muted">
                    <BookOpen className="h-3.5 w-3.5 text-wird-gold" />
                    <span>متوسط الآيات</span>
                  </span>
                  <p className="mt-1.5 text-lg font-bold text-wird-text">
                    {toArabicDigits(previewPlan.versesPerDay)} آية
                  </p>
                  <p className="text-[11px] text-wird-muted">
                    من إجمالي {toArabicDigits(previewPlan.totalVerses)} آية
                  </p>
                </div>

                <div className="rounded-xl border border-wird-border bg-wird-surface p-3">
                  <span className="flex items-center gap-1 text-[11px] text-wird-muted">
                    <Clock className="h-3.5 w-3.5 text-wird-emerald" />
                    <span>الوقت اليومي المقترح</span>
                  </span>
                  <p className="mt-1.5 text-lg font-bold text-wird-text">
                    {formatArabicDuration(previewPlan.dailyMinutes)}
                  </p>
                  <p className="text-[11px] text-wird-muted">
                    بمعدل {toArabicDigits(previewPlan.minutesPerPage)} د / صفحة
                  </p>
                </div>

                <div className="rounded-xl border border-wird-border bg-wird-surface p-3">
                  <span className="flex items-center gap-1 text-[11px] text-wird-muted">
                    <CalendarRange className="h-3.5 w-3.5 text-wird-gold" />
                    <span>المدة والختم</span>
                  </span>
                  <p className="mt-1.5 text-lg font-bold text-wird-text">
                    {formatArabicDays(previewPlan.totalDays)}
                  </p>
                  <p className="text-[11px] text-wird-muted">
                    تنتهي {formatArabicFullDate(previewPlan.endDate)}
                  </p>
                </div>
              </div>

              {/* Optional Custom Title + Sync Daily Goal */}
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="اسم مخصص للخطة (اختياري)..."
                  className="rounded-xl border border-wird-border bg-wird-surface px-3.5 py-2 text-xs text-wird-text outline-none focus:border-wird-emerald"
                />
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-wird-border bg-wird-surface px-3.5 py-2 text-xs text-wird-text">
                  <input
                    type="checkbox"
                    checked={syncDailyGoal}
                    onChange={(e) => setSyncDailyGoal(e.target.checked)}
                    className="h-4 w-4 accent-wird-emerald"
                  />
                  <span>
                    تحديث هدفي اليومي ليصبح {toArabicDigits(previewPlan.dailyMinutes)} دقيقة
                  </span>
                </label>
              </div>

              {/* Preview Schedule Accordion */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowPreviewSchedule((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-wird-emerald hover:underline"
                >
                  {showPreviewSchedule ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                  <span>
                    {showPreviewSchedule
                      ? 'إخفاء معاينة الجدول اليومي'
                      : `معاينة تقسيم الأيام (${formatArabicDays(previewPlan.totalDays)})`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleSavePlan}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-wird-emerald px-6 py-2.5 text-sm font-bold text-white shadow-calm transition hover:bg-wird-emeraldHover"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>اعتماد وحفظ الخطة</span>
                </button>
              </div>

              {showPreviewSchedule && (
                <div className="mt-3 max-h-72 space-y-2 overflow-y-auto rounded-xl border border-wird-border bg-wird-surface p-3">
                  {previewPlan.days.slice(0, 60).map((day) => (
                    <div
                      key={day.dayNumber}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-wird-surfaceAlt/50 px-3 py-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-wird-emerald">
                          اليوم {toArabicDigits(day.dayNumber)}
                        </span>
                        <span className="text-[11px] text-wird-muted">
                          ({formatArabicShortDate(day.scheduledDate)})
                        </span>
                        <span className="text-wird-text">
                          {day.segments
                            .slice(0, 3)
                            .map((s) => {
                              const name = quranMeta.surahs[s.surahNumber - 1]?.nameArabic ?? '';
                              return `سورة ${name} (${toArabicDigits(s.startVerse)}–${toArabicDigits(s.endVerse)})`;
                            })
                            .join(' • ')}
                          {day.segments.length > 3
                            ? ` + ${toArabicDigits(day.segments.length - 3)} سور أخرى`
                            : ''}
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-wird-muted">
                        ص {toArabicDigits(day.startPage)}
                        {day.endPage !== day.startPage ? `–${toArabicDigits(day.endPage)}` : ''} •{' '}
                        {formatArabicPages(day.pageCount)} • {formatArabicDuration(day.estimatedMinutes)}
                      </span>
                    </div>
                  ))}
                  {previewPlan.days.length > 60 && (
                    <p className="text-center text-[11px] text-wird-muted">
                      يُعرض أول ٦٠ يوماً في المعاينة، وسيظهر الجدول كاملاً بعد حفظ الخطة.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ── SAVED ACTIVE PLANS ───────────────────────────────────────────────── */}
      {studyPlans.length > 0 && activePlan && activePlanProgress && (
        <div className="space-y-5">
          {/* Plan Switcher Tabs if multiple plans */}
          {studyPlans.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              {studyPlans.map((p) => {
                const prog = getPlanProgress(p);
                const isSelected = p.id === activePlan.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedPlanId(p.id);
                      setVisibleDaysLimit(30);
                    }}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                      isSelected
                        ? 'border-wird-emerald bg-wird-emerald text-white shadow-calm'
                        : 'border-wird-border bg-wird-surface text-wird-text hover:border-wird-emerald'
                    }`}
                  >
                    <span>{p.title}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-wird-surfaceAlt text-wird-muted'
                      }`}
                    >
                      {toArabicDigits(prog.percent)}٪
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Active Plan Progress Header */}
          <section className="wird-card space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      activePlan.goal === 'memorize'
                        ? 'bg-wird-emeraldSoft text-wird-emerald'
                        : 'bg-wird-goldSoft text-wird-gold'
                    }`}
                  >
                    {activePlan.goal === 'memorize' ? 'خطة حفظ' : 'خطة مراجعة'}
                  </span>
                  <span className="text-[11px] text-wird-muted">
                    {formatArabicPages(activePlan.pagesPerDay)} يومياً •{' '}
                    {formatArabicDuration(activePlan.dailyMinutes)} / يوم
                  </span>
                </div>
                <h2 className="mt-1.5 text-lg font-bold text-wird-text">{activePlan.title}</h2>
                <p className="mt-0.5 text-xs text-wird-muted">
                  من {formatArabicFullDate(activePlan.startDate)} إلى{' '}
                  {formatArabicFullDate(activePlan.endDate)} • ص {toArabicDigits(activePlan.startPage)} –{' '}
                  {toArabicDigits(activePlan.endPage)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleDeletePlan(activePlan)}
                className="inline-flex items-center gap-1 rounded-xl border border-wird-border px-3 py-1.5 text-xs text-wird-muted transition hover:border-wird-danger hover:text-wird-danger"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>حذف الخطة</span>
              </button>
            </div>

            {/* Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between text-xs">
                <span className="font-semibold text-wird-emerald">
                  أُنجز {toArabicDigits(activePlanProgress.completedDays)} من{' '}
                  {toArabicDigits(activePlanProgress.totalDays)} يوم ({toArabicDigits(activePlanProgress.percent)}٪)
                </span>
                <span className="text-wird-muted">
                  المتبقي: {formatArabicPages(activePlanProgress.remainingPages)} •{' '}
                  {formatArabicDays(Math.max(1, activePlanProgress.remainingDays))}
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-wird-surfaceAlt">
                <div
                  className="h-full rounded-full bg-wird-emerald transition-all duration-500"
                  style={{ width: `${activePlanProgress.percent}%` }}
                />
              </div>
            </div>

            {/* Next Actionable Day Spotlight */}
            {activePlanTodayDay ? (
              <div className="rounded-2xl border-2 border-wird-emerald/30 bg-wird-emeraldSoft/40 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-wird-emerald px-3 py-0.5 text-[11px] font-bold text-white">
                      <Sparkles className="h-3 w-3" />
                      <span>وِردك التالي — اليوم {toArabicDigits(activePlanTodayDay.dayNumber)}</span>
                    </span>
                    <p className="mt-1.5 text-xs text-wird-muted">
                      {formatArabicShortDate(activePlanTodayDay.scheduledDate)} • ص{' '}
                      {toArabicDigits(activePlanTodayDay.startPage)}
                      {activePlanTodayDay.endPage !== activePlanTodayDay.startPage
                        ? ` – ${toArabicDigits(activePlanTodayDay.endPage)}`
                        : ''}{' '}
                      • {formatArabicPages(activePlanTodayDay.pageCount)} •{' '}
                      {toArabicDigits(activePlanTodayDay.verseCount)} آية •{' '}
                      {formatArabicDuration(activePlanTodayDay.estimatedMinutes)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleStudyPlanDay(activePlan.id, activePlanTodayDay.dayNumber)}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-wird-emerald px-4 py-2 text-xs font-bold text-white shadow-calm transition hover:bg-wird-emeraldHover"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>تحديد اليوم كمُنجَز ✓</span>
                  </button>
                </div>

                {/* Surah Segments for Today's Day */}
                <div className="mt-3 flex flex-wrap gap-2">
                  {activePlanTodayDay.segments.map((seg, idx) => {
                    const sName = quranMeta.surahs[seg.surahNumber - 1]?.nameArabic ?? '';
                    return (
                      <button
                        key={`${seg.surahNumber}-${seg.startVerse}-${idx}`}
                        type="button"
                        onClick={() =>
                          openInAudio(seg.surahNumber, seg.startVerse, seg.endVerse, 'recite_test')
                        }
                        title="اضغط لفتح التسميع المباشر لهذا المقطع"
                        className="rounded-xl border border-wird-emerald/25 bg-wird-surface px-3 py-1.5 text-xs font-semibold text-wird-text transition hover:border-wird-emerald hover:text-wird-emerald"
                      >
                        سورة {sName} ({toArabicDigits(seg.startVerse)} – {toArabicDigits(seg.endVerse)})
                      </button>
                    );
                  })}
                </div>

                {/* Quick Direct Launch Actions */}
                {activePlanTodayDay.segments[0] && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const first = activePlanTodayDay.segments[0];
                        openInAudio(first.surahNumber, first.startVerse, first.endVerse, 'recite_test');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-wird-surface px-3.5 py-2 text-xs font-semibold text-wird-emerald shadow-sm transition hover:bg-wird-emeraldSoft"
                    >
                      <Mic className="h-4 w-4" />
                      <span>تسميع اليوم (صفحة فارغة)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const first = activePlanTodayDay.segments[0];
                        openInLibrary(first.surahNumber, first.startVerse);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-wird-border bg-wird-surface px-3.5 py-2 text-xs font-medium text-wird-text transition hover:border-wird-emerald hover:text-wird-emerald"
                    >
                      <BookOpen className="h-4 w-4 text-wird-emerald" />
                      <span>اقرأ في المصحف</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const first = activePlanTodayDay.segments[0];
                        openInAudio(first.surahNumber, first.startVerse, first.endVerse, 'listen');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-wird-border bg-wird-surface px-3.5 py-2 text-xs font-medium text-wird-text transition hover:border-wird-gold hover:text-wird-gold"
                    >
                      <Headphones className="h-4 w-4 text-wird-gold" />
                      <span>استمع للمقطع</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSyncDayToMemorized(activePlan, activePlanTodayDay)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-wird-border bg-wird-surface px-3.5 py-2 text-xs font-medium text-wird-text transition hover:border-wird-emerald hover:text-wird-emerald"
                    >
                      <BookmarkPlus className="h-4 w-4 text-wird-emerald" />
                      <span>إضافة للمحفوظ وتوليد بطاقات</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-wird-emerald/30 bg-wird-emeraldSoft/55 p-5 text-center">
                <CheckCircle2 className="mx-auto h-9 w-9 text-wird-emerald" />
                <p className="mt-2 text-base font-bold text-wird-emerald">
                  مبارك! أتممت جميع أيام هذه الخطة بالكامل
                </p>
                <p className="mt-1 text-xs text-wird-muted">
                  يمكنك إنشاء خطة جديدة للمراجعة الدورية أو البدء بجزء جديد.
                </p>
              </div>
            )}
          </section>

          {/* Full Day-by-Day Schedule */}
          <section className="wird-card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-wird-text">
                الجدول اليومي الكامل ({formatArabicDays(activePlan.totalDays)})
              </h3>
              <div className="inline-flex rounded-xl border border-wird-border bg-wird-surfaceAlt/60 p-0.5 text-[11px]">
                {(
                  [
                    { id: 'all', label: `الكل (${toArabicDigits(activePlan.days.length)})` },
                    {
                      id: 'remaining',
                      label: `المتبقي (${toArabicDigits(activePlanProgress.remainingDays)})`,
                    },
                    {
                      id: 'completed',
                      label: `المكتمل (${toArabicDigits(activePlanProgress.completedDays)})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setDayFilter(tab.id);
                      setVisibleDaysLimit(30);
                    }}
                    className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                      dayFilter === tab.id
                        ? 'bg-wird-surface text-wird-emerald shadow-sm'
                        : 'text-wird-muted'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredPlanDays.length === 0 ? (
              <p className="rounded-xl bg-wird-surfaceAlt/50 p-4 text-center text-xs text-wird-muted">
                لا توجد أيام في هذا التصنيف حالياً.
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredPlanDays.slice(0, visibleDaysLimit).map((day) => {
                  const isDone = Boolean(day.completedAt);
                  const isNext = activePlanTodayDay?.dayNumber === day.dayNumber;
                  const firstSeg = day.segments[0];
                  return (
                    <div
                      key={day.dayNumber}
                      className={`rounded-xl border p-3.5 transition ${
                        isDone
                          ? 'border-wird-emerald/25 bg-wird-emeraldSoft/25'
                          : isNext
                          ? 'border-wird-emerald bg-wird-surface shadow-sm'
                          : 'border-wird-border bg-wird-bg/60'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => toggleStudyPlanDay(activePlan.id, day.dayNumber)}
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
                              isDone
                                ? 'bg-wird-emerald text-white'
                                : 'border border-wird-border bg-wird-surface text-wird-muted hover:border-wird-emerald hover:text-wird-emerald'
                            }`}
                            aria-label={
                              isDone
                                ? `إلغاء إنجاز اليوم ${day.dayNumber}`
                                : `تحديد اليوم ${day.dayNumber} كمُنجز`
                            }
                          >
                            {isDone ? (
                              <CheckCircle2 className="h-4 w-4" />
                            ) : (
                              <Circle className="h-4 w-4" />
                            )}
                          </button>

                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`text-sm font-bold ${
                                  isDone ? 'text-wird-emerald line-through' : 'text-wird-text'
                                }`}
                              >
                                اليوم {toArabicDigits(day.dayNumber)}
                              </span>
                              <span className="text-[11px] text-wird-muted">
                                {formatArabicShortDate(day.scheduledDate)}
                              </span>
                              {isNext && (
                                <span className="rounded-full bg-wird-goldSoft px-2 py-0.5 text-[10px] font-bold text-wird-gold">
                                  التالي الآن
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-wird-muted">
                              ص {toArabicDigits(day.startPage)}
                              {day.endPage !== day.startPage
                                ? ` – ${toArabicDigits(day.endPage)}`
                                : ''}{' '}
                              • {formatArabicPages(day.pageCount)} • {toArabicDigits(day.verseCount)}{' '}
                              آية • {formatArabicDuration(day.estimatedMinutes)}
                            </p>
                          </div>
                        </div>

                        {firstSeg && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openInLibrary(firstSeg.surahNumber, firstSeg.startVerse)}
                              className="rounded-lg border border-wird-border bg-wird-surface px-2.5 py-1 text-[11px] font-medium text-wird-text hover:border-wird-emerald hover:text-wird-emerald"
                            >
                              المصحف
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openInAudio(
                                  firstSeg.surahNumber,
                                  firstSeg.startVerse,
                                  firstSeg.endVerse,
                                  'recite_test'
                                )
                              }
                              className="rounded-lg border border-wird-emerald/30 bg-wird-emeraldSoft/60 px-2.5 py-1 text-[11px] font-semibold text-wird-emerald hover:bg-wird-emerald hover:text-white"
                            >
                              تسميع
                            </button>
                            {isDone && (
                              <button
                                type="button"
                                onClick={() => toggleStudyPlanDay(activePlan.id, day.dayNumber)}
                                className="rounded-lg p-1 text-wird-muted hover:text-wird-text"
                                title="تراجع عن الإنجاز"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5 pr-10">
                        {day.segments.map((seg, idx) => {
                          const sName = quranMeta.surahs[seg.surahNumber - 1]?.nameArabic ?? '';
                          return (
                            <span
                              key={`${seg.surahNumber}-${seg.startVerse}-${idx}`}
                              className="rounded-md bg-wird-surfaceAlt/80 px-2 py-0.5 text-[11px] text-wird-text"
                            >
                              سورة {sName} ({toArabicDigits(seg.startVerse)}–
                              {toArabicDigits(seg.endVerse)})
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {filteredPlanDays.length > visibleDaysLimit && (
                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={() => setVisibleDaysLimit((n) => n + 30)}
                      className="rounded-xl border border-wird-border bg-wird-surface px-4 py-2 text-xs font-semibold text-wird-emerald hover:border-wird-emerald"
                    >
                      عرض المزيد ({toArabicDigits(filteredPlanDays.length - visibleDaysLimit)} يوم متبقٍ)
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
