import React, { useMemo } from 'react';
import {
  PlayCircle,
  Flame,
  BookMarked,
  Clock,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Calendar,
  CalendarRange,
  BookOpen,
  NotebookPen,
  Sparkles,
  Mic,
} from 'lucide-react';
import { useWird } from '../context/WirdContext';
import { formatArabicDates, getVerse, toArabicDigits } from '../services/quranService';
import { computeCardPriority, formatIntervalArabic, isCardDue } from '../services/srsEngine';
import {
  formatArabicDuration,
  formatArabicPages,
  getActiveDayForPlan,
  getPlanProgress,
} from '../services/studyPlanEngine';
import { QuranVerseText } from '../components/QuranVerseText';
import { QuranAttributionBadge } from '../components/QuranAttributionBadge';
import type { CardType } from '../types/models';

const CARD_TYPE_LABELS: Record<CardType, string> = {
  verse_beginning: 'بداية الآية',
  continue_verse: 'أكمل الآية',
  next_verse: 'الآية التالية',
  random_recall: 'استرجاع عشوائي',
  similar_verses: 'المتشابهات',
  full_passage: 'تسميع مقطع',
};

export const DashboardView: React.FC = () => {
  const {
    user,
    quranMeta,
    quranUthmani,
    passages,
    flashcards,
    sessions,
    errorNotes,
    studyPlans,
    activeSession,
    dailyPlan,
    streakDays,
    todayMinutesCompleted,
    memorizedStats,
    setActiveView,
    openInLibrary,
    openInAudio,
    openFlashcardsWithFilter,
    toggleStudyPlanDay,
  } = useWird();

  const dates = useMemo(() => formatArabicDates(new Date()), []);
  const targetMinutes = user?.dailyGoalMinutes ?? 30;
  const dailyProgressPct = Math.min(100, Math.round((todayMinutesCompleted / Math.max(1, targetMinutes)) * 100));

  const dueCards = useMemo(() => {
    const now = new Date();
    return flashcards
      .filter((c) => isCardDue(c, now))
      .sort(
        (a, b) =>
          computeCardPriority(b, passages, errorNotes, now) -
          computeCardPriority(a, passages, errorNotes, now)
      );
  }, [errorNotes, flashcards, passages]);

  const weakCards = useMemo(() => {
    return flashcards
      .filter((c) => c.mistakeCount > 0 || c.difficulty >= 4)
      .sort((a, b) => b.mistakeCount - a.mistakeCount || b.difficulty - a.difficulty)
      .slice(0, 5);
  }, [flashcards]);

  const lastSession = sessions[0] ?? null;
  const unresolvedErrors = errorNotes.filter((n) => !n.resolved);
  const hasMemorized = memorizedStats.versesCount > 0;
  const primaryPlan = studyPlans[0] ?? null;
  const primaryPlanProgress = useMemo(
    () => (primaryPlan ? getPlanProgress(primaryPlan) : null),
    [primaryPlan]
  );
  const primaryPlanNextDay = useMemo(
    () => (primaryPlan ? getActiveDayForPlan(primaryPlan) : null),
    [primaryPlan]
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Calm Header Greeting + Dates */}
      <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-wird-gold">{dates.hijri || dates.gregorian}</p>
          <h1 className="mt-0.5 text-xl font-bold text-wird-text sm:mt-1 sm:text-3xl">
            {dates.greeting}
            {user?.name ? `، ${user.name}` : ''}
          </h1>
          <p className="mt-0.5 hidden text-xs text-wird-muted sm:block">{dates.gregorian}</p>
        </div>
        <div className="hidden flex-wrap items-center gap-2 sm:flex">
          <button
            type="button"
            onClick={() => setActiveView('planner')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-wird-emerald/35 bg-wird-emeraldSoft/60 px-3.5 py-2 text-xs font-semibold text-wird-emerald transition hover:bg-wird-emerald hover:text-white"
          >
            <CalendarRange className="h-4 w-4" />
            <span>مخطط الحفظ والمراجعة</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('library')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-wird-border bg-wird-surface px-3.5 py-2 text-xs font-medium text-wird-text transition hover:border-wird-emerald hover:text-wird-emerald"
          >
            <BookOpen className="h-4 w-4 text-wird-emerald" />
            <span>إدارة السور المحفوظة</span>
          </button>
        </div>
      </div>

      {/* Prominent Hero CTA: Start Today's WIRD */}
      <section
        className="relative overflow-hidden rounded-2xl border p-6 text-white shadow-elevated sm:p-7"
        style={{
          backgroundColor: 'var(--wird-hero-bg)',
          borderColor: 'var(--wird-hero-border)',
        }}
      >
        <div className="pointer-events-none absolute -left-16 -top-16 h-52 w-52 rounded-full bg-white/5 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-20 right-10 h-44 w-44 rounded-full bg-[#C9A45C]/10 blur-2xl" />

        <div className="relative flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl space-y-2.5">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-[#F6EEDC]">
              <Sparkles className="h-3.5 w-3.5 text-[#D4AE5E]" />
              <span>
                {activeSession
                  ? 'لديك جلسة وِرد محفوظة قيد التنفيذ'
                  : hasMemorized
                  ? `جاهز لمراجعة اليوم • هدفك ${toArabicDigits(targetMinutes)} دقيقة`
                  : 'ابدأ بتحديد السور المحفوظة لتوليد وِردك اليومي'}
              </span>
            </div>

            <h2 className="text-xl font-bold leading-snug text-[#FAF8F3] sm:text-2xl">
              {hasMemorized
                ? dueCards.length > 0
                  ? `لديك ${toArabicDigits(dueCards.length)} بطاقة مستحقة للمراجعة اليوم`
                  : 'جميع بطاقاتك المجدولة مكتملة — يمكنك التثبيت والمراجعة الحرة'
                : 'اختر محفوظك من المصحف لتبدأ أول جلسة استرجاع نشط'}
            </h2>

            {dailyPlan && hasMemorized && (
              <div className="hidden flex-wrap gap-2 pt-1 text-xs text-white/80 sm:flex">
                <span className="rounded-lg bg-white/10 px-2.5 py-1">
                  إحماء: {toArabicDigits(dailyPlan.phaseDurationsMinutes.warmup)} د
                </span>
                <span className="rounded-lg bg-white/10 px-2.5 py-1">
                  استرجاع نشط: {toArabicDigits(dailyPlan.phaseDurationsMinutes.active_recall)} د
                </span>
                <span className="rounded-lg bg-white/10 px-2.5 py-1">
                  مراجعة الأخطاء: {toArabicDigits(dailyPlan.phaseDurationsMinutes.error_review)} د
                </span>
                <span className="rounded-lg bg-white/10 px-2.5 py-1">
                  تلاوة متصلة: {toArabicDigits(dailyPlan.phaseDurationsMinutes.recitation)} د
                </span>
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row md:flex-col">
            {hasMemorized ? (
              <button
                type="button"
                onClick={() => setActiveView('session')}
                className="inline-flex items-center justify-center gap-2.5 rounded-xl px-6 py-3.5 text-sm font-bold shadow-calm transition hover:opacity-95"
                style={{
                  backgroundColor: 'var(--wird-hero-btn-bg)',
                  color: 'var(--wird-hero-btn-text)',
                }}
              >
                <PlayCircle className="h-5 w-5" />
                <span>{activeSession ? 'استأنف وِرد اليوم' : 'ابدأ وِرد اليوم'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveView('library')}
                className="inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-bold shadow-calm transition hover:opacity-95"
                style={{
                  backgroundColor: 'var(--wird-hero-btn-bg)',
                  color: 'var(--wird-hero-btn-text)',
                }}
              >
                <BookOpen className="h-5 w-5" />
                <span>تحديد السور المحفوظة الآن</span>
              </button>
            )}
            {hasMemorized && (
              <button
                type="button"
                onClick={() => openFlashcardsWithFilter('due')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-medium text-white/90 transition hover:bg-white/15"
              >
                <span>مراجعة سريعة بالبطاقات</span>
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Core 4 Calm KPI Cards */}
      <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {/* Daily Target & Progress */}
        <div className="wird-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-wird-muted">الهدف اليومي</span>
            <Clock className="h-4 w-4 text-wird-emerald" />
          </div>
          <p className="mt-2 text-xl font-bold text-wird-text">
            {toArabicDigits(todayMinutesCompleted)}{' '}
            <span className="text-xs font-normal text-wird-muted">/ {toArabicDigits(targetMinutes)} د</span>
          </p>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-wird-surfaceAlt">
            <div
              className="h-full rounded-full bg-wird-emerald transition-all duration-500"
              style={{ width: `${dailyProgressPct}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-wird-muted">
            {dailyProgressPct >= 100
              ? 'أنجزت هدفك اليومي بحمد الله'
              : `أُنجز ${toArabicDigits(dailyProgressPct)}٪ من وِرد اليوم`}
          </p>
        </div>

        {/* Streak */}
        <div className="wird-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-wird-muted">انتظام المراجعة</span>
            <Flame className="h-4 w-4 text-wird-gold" />
          </div>
          <p className="mt-2 text-xl font-bold text-wird-text">
            {toArabicDigits(streakDays)}{' '}
            <span className="text-xs font-normal text-wird-muted">
              {streakDays === 1 ? 'يوم متتالي' : 'أيام متتالية'}
            </span>
          </p>
          <p className="mt-2 text-[11px] leading-relaxed text-wird-muted">
            {streakDays > 0 ? 'المداومة الهادئة مفتاح التثبيت طويل الأمد' : 'ابدأ جلستك الأولى لبناء سلسلة الانتظام'}
          </p>
        </div>

        {/* Memorized Surahs & Verses */}
        <div className="wird-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-wird-muted">المحفوظ المسجّل</span>
            <BookMarked className="h-4 w-4 text-wird-emerald" />
          </div>
          <p className="mt-2 text-xl font-bold text-wird-text">
            {toArabicDigits(memorizedStats.surahsCount)}{' '}
            <span className="text-xs font-normal text-wird-muted">سورة</span>
          </p>
          <p className="mt-2 text-[11px] text-wird-muted">
            {toArabicDigits(memorizedStats.versesCount)} من {toArabicDigits(memorizedStats.totalQuranVerses)} آية (
            {toArabicDigits(((memorizedStats.versesCount / memorizedStats.totalQuranVerses) * 100).toFixed(1))}٪)
          </p>
        </div>

        {/* Weak Verses & Error Notes */}
        <div className="wird-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-wird-muted">مواضع تحتاج عناية</span>
            <AlertTriangle className="h-4 w-4 text-wird-amber" />
          </div>
          <p className="mt-2 text-xl font-bold text-wird-text">
            {toArabicDigits(weakCards.length + unresolvedErrors.length)}{' '}
            <span className="text-xs font-normal text-wird-muted">موضع</span>
          </p>
          <button
            type="button"
            onClick={() => setActiveView('errors')}
            className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-wird-emerald hover:underline"
          >
            <span>فتح دفتر الأخطاء ({toArabicDigits(unresolvedErrors.length)})</span>
            <ArrowLeft className="h-3 w-3" />
          </button>
        </div>
      </section>

      {/* Active Study / Revision Plan Strip */}
      {primaryPlan && primaryPlanProgress ? (
        <section className="wird-card border border-wird-emerald/25 bg-wird-surface p-4 sm:p-5">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    primaryPlan.goal === 'memorize'
                      ? 'bg-wird-emeraldSoft text-wird-emerald'
                      : 'bg-wird-goldSoft text-wird-gold'
                  }`}
                >
                  {primaryPlan.goal === 'memorize' ? 'خطة حفظ نشطة' : 'خطة مراجعة نشطة'}
                </span>
                <span className="text-[11px] font-semibold text-wird-emerald">
                  {toArabicDigits(primaryPlanProgress.completedDays)} /{' '}
                  {toArabicDigits(primaryPlanProgress.totalDays)} يوم ({toArabicDigits(primaryPlanProgress.percent)}٪)
                </span>
              </div>
              <h2 className="text-base font-bold text-wird-text">{primaryPlan.title}</h2>
              {primaryPlanNextDay ? (
                <p className="text-xs text-wird-muted">
                  <strong className="text-wird-text">
                    اليوم {toArabicDigits(primaryPlanNextDay.dayNumber)}:
                  </strong>{' '}
                  ص {toArabicDigits(primaryPlanNextDay.startPage)}
                  {primaryPlanNextDay.endPage !== primaryPlanNextDay.startPage
                    ? `–${toArabicDigits(primaryPlanNextDay.endPage)}`
                    : ''}{' '}
                  ({formatArabicPages(primaryPlanNextDay.pageCount)} •{' '}
                  {formatArabicDuration(primaryPlanNextDay.estimatedMinutes)}) —{' '}
                  {primaryPlanNextDay.segments
                    .slice(0, 2)
                    .map((seg) => {
                      const sName = quranMeta?.surahs[seg.surahNumber - 1]?.nameArabic ?? '';
                      return `سورة ${sName} (${toArabicDigits(seg.startVerse)}–${toArabicDigits(seg.endVerse)})`;
                    })
                    .join(' • ')}
                </p>
              ) : (
                <p className="text-xs font-semibold text-wird-emerald">
                  أتممت جميع أيام هذه الخطة بحمد الله ✓
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {primaryPlanNextDay && (
                <>
                  <button
                    type="button"
                    onClick={() => toggleStudyPlanDay(primaryPlan.id, primaryPlanNextDay.dayNumber)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-wird-emerald px-3.5 py-2 text-xs font-bold text-white transition hover:bg-wird-emeraldHover"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>تم إنجاز اليوم</span>
                  </button>
                  {primaryPlanNextDay.segments[0] && (
                    <button
                      type="button"
                      onClick={() => {
                        const seg = primaryPlanNextDay.segments[0];
                        openInAudio(seg.surahNumber, seg.startVerse, seg.endVerse, 'recite_test');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-wird-border bg-wird-surfaceAlt/60 px-3 py-2 text-xs font-semibold text-wird-text hover:border-wird-emerald hover:text-wird-emerald"
                    >
                      <Mic className="h-3.5 w-3.5 text-wird-emerald" />
                      <span>تسميع اليوم</span>
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={() => setActiveView('planner')}
                className="inline-flex items-center gap-1 rounded-xl border border-wird-border px-3 py-2 text-xs font-medium text-wird-emerald hover:border-wird-emerald"
              >
                <span>فتح الجدول</span>
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      ) : (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-wird-emerald/35 bg-wird-emeraldSoft/25 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <CalendarRange className="h-5 w-5 shrink-0 text-wird-emerald" />
            <div>
              <p className="text-xs font-bold text-wird-text">
                تريد خطة مخصصة لحفظ أو مراجعة القرآن أو جزء أو سورة في عدد أيام محدد؟
              </p>
              <p className="text-[11px] text-wird-muted">
                حدّد النطاق والمدة وسيحسب لك وِرد تلقائياً عدد الصفحات والوقت اليومي وجدول كل يوم.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveView('planner')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-wird-emerald px-4 py-2 text-xs font-bold text-white transition hover:bg-wird-emeraldHover"
          >
            <span>صمّم خطتك الآن</span>
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
        </section>
      )}

      {/* Main 2-Column Operational Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Today's Revision Queue */}
        <section className="wird-card p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-wird-text">قائمة مراجعة اليوم</h2>
              <p className="text-xs text-wird-muted">
                مرتّبة تلقائياً حسب الأولوية (الأخطاء المتكررة، الآيات المتأخرة، والمواضع الحديثة)
              </p>
            </div>
            {dueCards.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveView('session')}
                className="text-xs font-semibold text-wird-emerald hover:underline"
              >
                بدء الكل
              </button>
            )}
          </div>

          <div className="gold-hairline my-4" />

          {!hasMemorized ? (
            <div className="rounded-xl border border-dashed border-wird-border bg-wird-surfaceAlt/40 p-6 text-center">
              <BookOpen className="mx-auto h-8 w-8 text-wird-muted" />
              <p className="mt-2 text-sm font-semibold text-wird-text">لا توجد مقاطع محفوظة بعد</p>
              <p className="mt-1 text-xs text-wird-muted">
                انتقل إلى المصحف وحدّد السور أو الآيات التي حفظتها لتظهر هنا خطة مراجعتك اليومية.
              </p>
              <button
                type="button"
                onClick={() => setActiveView('library')}
                className="mt-4 rounded-xl bg-wird-emerald px-4 py-2 text-xs font-semibold text-white hover:bg-wird-emeraldHover"
              >
                اختيار السور المحفوظة
              </button>
            </div>
          ) : dueCards.length === 0 ? (
            <div className="rounded-xl bg-wird-emeraldSoft/50 p-6 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-wird-emerald" />
              <p className="mt-2 text-sm font-semibold text-wird-emerald">قائمة اليوم منجَزة بالكامل</p>
              <p className="mt-1 text-xs text-wird-muted">
                كل البطاقات مجدولة لمواعيدها القادمة. يمكنك المراجعة الحرة أو تلاوة مقطع متصل من محفوظك.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-wird-border/70">
              {dueCards.slice(0, 6).map((card) => {
                const surahName = quranMeta?.surahs[card.surahNumber - 1]?.nameArabic ?? '';
                return (
                  <li
                    key={card.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-wird-text">
                          سورة {surahName} — الآية {toArabicDigits(card.verseNumber)}
                          {card.endVerseNumber ? ` إلى ${toArabicDigits(card.endVerseNumber)}` : ''}
                        </span>
                        <span className="rounded-full bg-wird-surfaceAlt px-2 py-0.5 text-[11px] text-wird-muted">
                          {CARD_TYPE_LABELS[card.cardType]}
                        </span>
                        {card.mistakeCount > 0 && (
                          <span className="rounded-full bg-wird-dangerSoft px-2 py-0.5 text-[11px] font-medium text-wird-danger">
                            {toArabicDigits(card.mistakeCount)} أخطاء سابقة
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-wird-muted">
                        {card.reviewCount === 0
                          ? 'مراجعة أولى — استرجاع من الذاكرة'
                          : `الفترة الحالية: ${formatIntervalArabic(card.intervalDays)} • عدد المراجعات: ${toArabicDigits(card.reviewCount)}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openFlashcardsWithFilter('due')}
                      className="shrink-0 rounded-lg border border-wird-border px-3 py-1.5 text-xs font-medium text-wird-emerald transition hover:border-wird-emerald hover:bg-wird-emeraldSoft"
                    >
                      مراجعة
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {dueCards.length > 6 && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => setActiveView('session')}
                className="text-xs font-medium text-wird-emerald hover:underline"
              >
                + {toArabicDigits(dueCards.length - 6)} بطاقات أخرى في جلسة اليوم
              </button>
            </div>
          )}
        </section>

        {/* Right Column: Weak Verses + Last Revision Session */}
        <div className="space-y-6 lg:col-span-5">
          {/* Weak Verses Needing Attention */}
          <section className="wird-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-wird-text">آيات ضعيفة تحتاج تثبيتاً</h2>
              <button
                type="button"
                onClick={() => openFlashcardsWithFilter('weak')}
                className="text-xs font-medium text-wird-emerald hover:underline"
              >
                تدرّب عليها
              </button>
            </div>
            <div className="gold-hairline my-3.5" />

            {weakCards.length === 0 ? (
              <p className="rounded-xl bg-wird-surfaceAlt/50 p-4 text-xs leading-relaxed text-wird-muted">
                لم تُسجَّل آيات ضعيفة حتى الآن. أثناء جلسات الاسترجاع النشط، كل آية تُقيّم بـ «إعادة» أو «صعب» ستظهر
                هنا تلقائياً لتركّز عليها.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {weakCards.map((card) => {
                  const surahName = quranMeta?.surahs[card.surahNumber - 1]?.nameArabic ?? '';
                  const verse = quranUthmani ? getVerse(quranUthmani, card.surahNumber, card.verseNumber) : undefined;
                  return (
                    <li
                      key={card.id}
                      className="rounded-xl border border-wird-border bg-wird-surfaceAlt/40 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openInLibrary(card.surahNumber, card.verseNumber)}
                          className="text-xs font-semibold text-wird-emerald hover:underline"
                        >
                          سورة {surahName} — آية {toArabicDigits(card.verseNumber)}
                        </button>
                        <span className="rounded-full bg-wird-amberSoft px-2 py-0.5 text-[11px] font-medium text-wird-amber">
                          أخطاء: {toArabicDigits(card.mistakeCount)}
                        </span>
                      </div>
                      {verse && (
                        <p className="quran-text mt-1 truncate text-base leading-relaxed text-wird-text">
                          <QuranVerseText
                            surahNumber={card.surahNumber}
                            verseNumber={verse.number}
                            plainText={verse.text}
                            sliceMode="fragment"
                            showEndMark={false}
                          />{' '}
                          ...
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Last Revision Session */}
          <section className="wird-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-wird-text">آخر جلسة مراجعة</h2>
              <Calendar className="h-4 w-4 text-wird-gold" />
            </div>
            <div className="gold-hairline my-3.5" />

            {!lastSession ? (
              <div className="rounded-xl bg-wird-surfaceAlt/50 p-4 text-xs text-wird-muted">
                <p>لم تُكمل جلسة مراجعة بعد.</p>
                <p className="mt-1">بعد إتمام أول وِرد يومي سيظهر هنا ملخص دقيق لمدة الجلسة ونسبة التذكّر.</p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-wird-muted">
                  <span>التاريخ: {lastSession.date}</span>
                  <span className="rounded-full bg-wird-emeraldSoft px-2.5 py-0.5 font-semibold text-wird-emerald">
                    {toArabicDigits(lastSession.durationMinutes)} دقيقة
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-wird-emeraldSoft/60 p-2.5">
                    <p className="text-base font-bold text-wird-emerald">
                      {toArabicDigits(lastSession.correctResponses)}
                    </p>
                    <p className="text-[11px] text-wird-muted">سهل</p>
                  </div>
                  <div className="rounded-xl bg-wird-amberSoft/70 p-2.5">
                    <p className="text-base font-bold text-wird-amber">
                      {toArabicDigits(lastSession.difficultResponses)}
                    </p>
                    <p className="text-[11px] text-wird-muted">صعب</p>
                  </div>
                  <div className="rounded-xl bg-wird-dangerSoft/70 p-2.5">
                    <p className="text-base font-bold text-wird-danger">
                      {toArabicDigits(lastSession.missedResponses)}
                    </p>
                    <p className="text-[11px] text-wird-muted">إعادة</p>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-wird-muted">
                  <span>إجمالي البطاقات: {toArabicDigits(lastSession.cardsReviewed)}</span>
                  <span>
                    التلاوة المتصلة: {lastSession.recitationCompleted ? 'مكتملة ✓' : 'غير مكتملة'}
                  </span>
                </div>
              </div>
            )}

            {unresolvedErrors.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveView('errors')}
                className="mt-4 flex w-full items-center justify-between rounded-xl border border-wird-border bg-wird-surfaceAlt/60 px-3.5 py-2.5 text-xs font-medium text-wird-text transition hover:border-wird-emerald"
              >
                <span className="flex items-center gap-2">
                  <NotebookPen className="h-4 w-4 text-wird-gold" />
                  <span>مراجعة دفتر الأخطاء ({toArabicDigits(unresolvedErrors.length)} موضع)</span>
                </span>
                <ArrowLeft className="h-3.5 w-3.5 text-wird-muted" />
              </button>
            )}
          </section>
        </div>
      </div>

      <QuranAttributionBadge />
    </div>
  );
};
