import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  PlayCircle,
  RotateCcw,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import { useWird } from '../context/WirdContext';
import { useSheikhAyahPlayer } from '../hooks/useSheikhAyahPlayer';
import { buildDailySessionPlan } from '../services/srsEngine';
import { getLocalDateKey, getVerseRange, toArabicDigits } from '../services/quranService';
import { FlashcardItem } from '../components/FlashcardItem';
import { VerseAudioMiniPlayer } from '../components/VerseAudioMiniPlayer';
import { QuranVerseText } from '../components/QuranVerseText';
import { TajweedControls } from '../components/TajweedControls';
import { TarteelRecitationPanel } from '../components/TarteelRecitationPanel';
import { QuranAttributionBadge } from '../components/QuranAttributionBadge';
import type {
  RecallRating,
  ReviewSession,
  SavedSessionProgress,
  SessionPhaseId,
} from '../types/models';

const PHASES: Array<{ id: SessionPhaseId; code: string; title: string; subtitle: string }> = [
  {
    id: 'warmup',
    code: 'أ',
    title: 'الإحماء',
    subtitle: 'مراجعة آيات سابقة مع أولوية للمواضع الصعبة',
  },
  {
    id: 'active_recall',
    code: 'ب',
    title: 'الاسترجاع النشط',
    subtitle: 'اختبار الحفظ غيباً عبر البطاقات المتنوعة',
  },
  {
    id: 'error_review',
    code: 'ج',
    title: 'مراجعة الأخطاء',
    subtitle: 'معالجة ما أخطأت فيه ومواضع دفتر الأخطاء',
  },
  {
    id: 'recitation',
    code: 'د',
    title: 'التلاوة المتصلة',
    subtitle: 'قراءة هادئة متصلة لمقطع محفوظ وإتمام الوِرد',
  },
];

function formatSecondsMMSS(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const DailySessionView: React.FC = () => {
  const {
    user,
    settings,
    quranMeta,
    quranUthmani,
    passages,
    flashcards,
    errorNotes,
    activeSession,
    rateFlashcard,
    saveActiveSessionProgress,
    finishReviewSession,
    setActiveView,
  } = useWird();

  const [durationOverride, setDurationOverride] = useState<number>(user?.dailyGoalMinutes ?? 30);
  const [sessionState, setSessionState] = useState<SavedSessionProgress | null>(activeSession);
  const [timerRunning, setTimerRunning] = useState<boolean>(Boolean(activeSession));
  const [completedSummary, setCompletedSummary] = useState<ReviewSession | null>(null);
  const [recitationMode, setRecitationMode] = useState<'blank_test' | 'read'>('blank_test');

  const phaseDPlayer = useSheikhAyahPlayer({
    surahNumber: sessionState?.recitationPassage?.surahNumber ?? 1,
    startVerse: sessionState?.recitationPassage?.startVerse ?? 1,
    endVerse: sessionState?.recitationPassage?.endVerse ?? 7,
    reciterId: settings.preferredReciterId,
    playbackSpeed: settings.playbackSpeed || 1,
    verseRepeatCount: 1,
    repeatPassage: false,
  });

  // Sync restored active session from context if loaded asynchronously
  useEffect(() => {
    if (activeSession && !sessionState && !completedSummary) {
      setSessionState(activeSession);
    }
  }, [activeSession, completedSummary, sessionState]);

  const previewPlan = useMemo(() => {
    if (!quranUthmani) return null;
    return buildDailySessionPlan(durationOverride, passages, flashcards, errorNotes, quranUthmani);
  }, [durationOverride, errorNotes, flashcards, passages, quranUthmani]);

  // Live 1-second session timer with periodic auto-save every 15s
  useEffect(() => {
    if (!sessionState || !timerRunning) return;
    const interval = window.setInterval(() => {
      setSessionState((prev) => {
        if (!prev) return null;
        const next = { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 };
        if (next.elapsedSeconds % 15 === 0) {
          saveActiveSessionProgress(next);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [saveActiveSessionProgress, sessionState, timerRunning]);

  const cardById = useMemo(() => new Map(flashcards.map((c) => [c.id, c])), [flashcards]);

  const startNewSession = async () => {
    if (!previewPlan) return;
    const now = new Date();
    const initialPhase: SessionPhaseId =
      previewPlan.warmupCards.length > 0
        ? 'warmup'
        : previewPlan.activeRecallCards.length > 0
        ? 'active_recall'
        : previewPlan.errorReviewCards.length > 0
        ? 'error_review'
        : 'recitation';

    const progress: SavedSessionProgress = {
      id: 'active',
      sessionId: `sess-${Date.now()}`,
      startedAt: now.toISOString(),
      date: getLocalDateKey(now),
      targetMinutes: previewPlan.targetMinutes,
      currentPhase: initialPhase,
      elapsedSeconds: 0,
      phaseDurationsMinutes: previewPlan.phaseDurationsMinutes,
      warmupQueueIds: previewPlan.warmupCards.map((c) => c.id),
      activeRecallQueueIds: previewPlan.activeRecallCards.map((c) => c.id),
      errorReviewQueueIds: previewPlan.errorReviewCards.map((c) => c.id),
      completedWarmupIds: [],
      completedActiveRecallIds: [],
      completedErrorReviewIds: [],
      missedInSessionCardIds: [],
      recitationPassage: previewPlan.recitationPassage,
      recitationCompleted: false,
      cardsReviewed: 0,
      correctResponses: 0,
      difficultResponses: 0,
      missedResponses: 0,
      surahsTouched: [],
      updatedAt: now.toISOString(),
    };

    setCompletedSummary(null);
    setSessionState(progress);
    setTimerRunning(true);
    await saveActiveSessionProgress(progress);
  };

  const abandonSession = async () => {
    setTimerRunning(false);
    setSessionState(null);
    await saveActiveSessionProgress(null);
  };

  const getCurrentQueueInfo = (st: SavedSessionProgress) => {
    if (st.currentPhase === 'warmup') {
      const remaining = st.warmupQueueIds.filter((id) => !st.completedWarmupIds.includes(id));
      return { total: st.warmupQueueIds.length, completed: st.completedWarmupIds.length, remaining };
    }
    if (st.currentPhase === 'active_recall') {
      const remaining = st.activeRecallQueueIds.filter((id) => !st.completedActiveRecallIds.includes(id));
      return { total: st.activeRecallQueueIds.length, completed: st.completedActiveRecallIds.length, remaining };
    }
    if (st.currentPhase === 'error_review') {
      // Combine initial error queue + any card missed earlier in this session!
      const combined = Array.from(new Set([...st.missedInSessionCardIds, ...st.errorReviewQueueIds]));
      const remaining = combined.filter((id) => !st.completedErrorReviewIds.includes(id));
      return { total: combined.length, completed: st.completedErrorReviewIds.length, remaining };
    }
    return { total: 0, completed: 0, remaining: [] as string[] };
  };

  const moveToNextPhase = async (st: SavedSessionProgress) => {
    const order: SessionPhaseId[] = ['warmup', 'active_recall', 'error_review', 'recitation'];
    const idx = order.indexOf(st.currentPhase);
    const nextPhase = order[idx + 1];
    if (!nextPhase) {
      await completeSessionNow(st, true);
      return;
    }
    const updated: SavedSessionProgress = { ...st, currentPhase: nextPhase };
    setSessionState(updated);
    await saveActiveSessionProgress(updated);
  };

  const handleCardRated = async (rating: RecallRating, note?: string) => {
    if (!sessionState) return;
    const queueInfo = getCurrentQueueInfo(sessionState);
    const currentCardId = queueInfo.remaining[0];
    if (!currentCardId) return;

    const cardObj = cardById.get(currentCardId);
    await rateFlashcard(currentCardId, rating, note);

    const surahsTouched = cardObj
      ? Array.from(new Set([...sessionState.surahsTouched, cardObj.surahNumber]))
      : sessionState.surahsTouched;

    let nextState: SavedSessionProgress = {
      ...sessionState,
      cardsReviewed: sessionState.cardsReviewed + 1,
      correctResponses: sessionState.correctResponses + (rating === 'easy' ? 1 : 0),
      difficultResponses: sessionState.difficultResponses + (rating === 'hard' ? 1 : 0),
      missedResponses: sessionState.missedResponses + (rating === 'again' ? 1 : 0),
      surahsTouched,
      missedInSessionCardIds:
        rating === 'again'
          ? Array.from(new Set([...sessionState.missedInSessionCardIds, currentCardId]))
          : sessionState.missedInSessionCardIds,
    };

    if (sessionState.currentPhase === 'warmup') {
      nextState = {
        ...nextState,
        completedWarmupIds: [...sessionState.completedWarmupIds, currentCardId],
      };
      if (nextState.warmupQueueIds.every((id) => nextState.completedWarmupIds.includes(id))) {
        nextState.currentPhase = 'active_recall';
      }
    } else if (sessionState.currentPhase === 'active_recall') {
      nextState = {
        ...nextState,
        completedActiveRecallIds: [...sessionState.completedActiveRecallIds, currentCardId],
      };
      if (nextState.activeRecallQueueIds.every((id) => nextState.completedActiveRecallIds.includes(id))) {
        nextState.currentPhase = 'error_review';
      }
    } else if (sessionState.currentPhase === 'error_review') {
      if (rating === 'again') {
        // Re-queue at the end of error_review so user retries within the same session!
        const deduped = Array.from(
          new Set([...sessionState.missedInSessionCardIds, ...sessionState.errorReviewQueueIds])
        ).filter((id) => id !== currentCardId);
        nextState = {
          ...nextState,
          errorReviewQueueIds: [...deduped, currentCardId],
        };
      } else {
        nextState = {
          ...nextState,
          completedErrorReviewIds: [...sessionState.completedErrorReviewIds, currentCardId],
        };
        const combined = Array.from(
          new Set([...nextState.missedInSessionCardIds, ...nextState.errorReviewQueueIds])
        );
        if (combined.every((id) => nextState.completedErrorReviewIds.includes(id))) {
          nextState.currentPhase = 'recitation';
        }
      }
    }

    setSessionState(nextState);
    await saveActiveSessionProgress(nextState);
  };

  const completeSessionNow = async (st: SavedSessionProgress, recitationDone: boolean) => {
    setTimerRunning(false);
    const now = new Date();
    const elapsedMins = Math.max(1, Math.round(st.elapsedSeconds / 60));
    const finished: ReviewSession = {
      id: st.sessionId,
      date: st.date,
      startedAt: st.startedAt,
      completedAt: now.toISOString(),
      durationMinutes: elapsedMins,
      targetMinutes: st.targetMinutes,
      cardsReviewed: st.cardsReviewed,
      correctResponses: st.correctResponses,
      difficultResponses: st.difficultResponses,
      missedResponses: st.missedResponses,
      recitationCompleted: recitationDone,
      recitationPassage: st.recitationPassage ?? undefined,
      surahsTouched: st.surahsTouched,
    };

    await finishReviewSession(finished);
    setSessionState(null);
    setCompletedSummary(finished);
  };

  const fontSizeClass =
    settings.quranFontSize === 'xlarge'
      ? 'quran-size-xlarge'
      : settings.quranFontSize === 'normal'
      ? 'quran-size-normal'
      : 'quran-size-large';

  // Empty state if user has zero memorized passages
  const hasMemorized = passages.some((p) => p.memorizationStatus !== 'not_memorized');
  if (!hasMemorized && !sessionState && !completedSummary) {
    return (
      <div className="wird-card p-10 text-center">
        <BookOpen className="mx-auto h-10 w-10 text-wird-emerald opacity-75" />
        <h1 className="mt-3 text-xl font-bold text-wird-text">حدّد محفوظك أولاً لبدء وِرد اليوم</h1>
        <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-wird-muted">
          يقوم وِرد ببناء جلستك اليومية تلقائياً من السور والآيات التي حفظتها. اختر سورة واحدة على الأقل من قسم المصحف
          للبدء.
        </p>
        <button
          type="button"
          onClick={() => setActiveView('library')}
          className="mt-5 rounded-xl bg-wird-emerald px-6 py-2.5 text-sm font-semibold text-white hover:bg-wird-emeraldHover"
        >
          تحديد المحفوظ من المصحف
        </button>
      </div>
    );
  }

  // Completed Summary Screen
  if (completedSummary) {
    const accuracy =
      completedSummary.cardsReviewed > 0
        ? Math.round(
            ((completedSummary.correctResponses + completedSummary.difficultResponses * 0.5) /
              completedSummary.cardsReviewed) *
              100
          )
        : 100;
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="wird-card p-7 text-center sm:p-9">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-wird-emeraldSoft text-wird-emerald">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-wird-text">أتممت جلسة وِرد اليوم بنجاح</h1>
          <p className="mt-1.5 text-sm text-wird-muted">
            تم حفظ سجل الجلسة وتحديث مواعيد التكرار المتباعد تلقائياً.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-wird-surfaceAlt p-3.5">
              <p className="text-lg font-bold text-wird-emerald">
                {toArabicDigits(completedSummary.durationMinutes)} د
              </p>
              <p className="text-[11px] text-wird-muted">مدة الجلسة</p>
            </div>
            <div className="rounded-xl bg-wird-surfaceAlt p-3.5">
              <p className="text-lg font-bold text-wird-text">
                {toArabicDigits(completedSummary.cardsReviewed)}
              </p>
              <p className="text-[11px] text-wird-muted">بطاقة مُراجعة</p>
            </div>
            <div className="rounded-xl bg-wird-emeraldSoft p-3.5">
              <p className="text-lg font-bold text-wird-emerald">{toArabicDigits(accuracy)}٪</p>
              <p className="text-[11px] text-wird-muted">مؤشر الاسترجاع</p>
            </div>
            <div className="rounded-xl bg-wird-goldSoft p-3.5">
              <p className="text-lg font-bold text-wird-gold">
                {completedSummary.recitationCompleted ? 'مكتملة' : 'تخطّي'}
              </p>
              <p className="text-[11px] text-wird-muted">التلاوة المتصلة</p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setActiveView('dashboard')}
              className="rounded-xl bg-wird-emerald px-6 py-3 text-sm font-semibold text-white hover:bg-wird-emeraldHover"
            >
              العودة للوحة التحكم
            </button>
            <button
              type="button"
              onClick={() => {
                setCompletedSummary(null);
                setActiveView('progress');
              }}
              className="rounded-xl border border-wird-border bg-wird-surface px-5 py-3 text-sm font-medium text-wird-text hover:border-wird-emerald"
            >
              عرض إحصائيات التقدّم
            </button>
          </div>
        </div>
        <QuranAttributionBadge />
      </div>
    );
  }

  // Pre-Session Launch View (lets user adapt duration & inspect the 4 phases)
  if (!sessionState && previewPlan) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-wird-text">جلسة وِرد اليوم الموجّهة</h1>
            <p className="mt-0.5 text-xs text-wird-muted">
              تتكيّف الجلسة تلقائياً مع وقتك المتاح وأدائك في المراجعات السابقة
            </p>
          </div>
        </div>

        <div className="wird-card p-6 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-wird-emeraldSoft px-3 py-1 text-xs font-medium text-wird-emerald">
                <Sparkles className="h-3.5 w-3.5" />
                اختر الوقت المتاح لك اليوم
              </span>
              <h2 className="mt-2 text-lg font-bold text-wird-text">
                خطة مراجعة متكاملة لمدة {toArabicDigits(durationOverride)} دقيقة
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">
              {[15, 20, 30, 45, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setDurationOverride(mins)}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                    durationOverride === mins
                      ? 'border-wird-emerald bg-wird-emerald text-white'
                      : 'border-wird-border bg-wird-surface text-wird-text hover:border-wird-emerald/50'
                  }`}
                >
                  {toArabicDigits(mins)} دقيقة
                </button>
              ))}
            </div>
          </div>

          <div className="gold-hairline my-5" />

          {/* 4 Phases Overview */}
          <div className="grid gap-3 sm:grid-cols-2">
            {PHASES.map((phase) => {
              const mins = previewPlan.phaseDurationsMinutes[phase.id];
              const count =
                phase.id === 'warmup'
                  ? previewPlan.warmupCards.length
                  : phase.id === 'active_recall'
                  ? previewPlan.activeRecallCards.length
                  : phase.id === 'error_review'
                  ? previewPlan.errorReviewCards.length
                  : previewPlan.recitationPassage
                  ? previewPlan.recitationPassage.endVerse - previewPlan.recitationPassage.startVerse + 1
                  : 0;
              return (
                <div
                  key={phase.id}
                  className="rounded-xl border border-wird-border bg-wird-surfaceAlt/45 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-wird-emeraldSoft text-xs font-bold text-wird-emerald">
                        {phase.code}
                      </span>
                      <span className="text-sm font-bold text-wird-text">{phase.title}</span>
                    </div>
                    <span className="rounded-full bg-wird-surface px-2.5 py-0.5 text-xs font-semibold text-wird-emerald">
                      {toArabicDigits(mins)} د
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-wird-muted">{phase.subtitle}</p>
                  <p className="mt-2 text-[11px] font-medium text-wird-gold">
                    {phase.id === 'recitation'
                      ? previewPlan.recitationPassage
                        ? `مقطع مقترح: سورة ${quranMeta?.surahs[previewPlan.recitationPassage.surahNumber - 1]?.nameArabic ?? ''} (${toArabicDigits(previewPlan.recitationPassage.startVerse)} – ${toArabicDigits(previewPlan.recitationPassage.endVerse)})`
                        : 'لا يوجد مقطع محدد'
                      : `${toArabicDigits(count)} بطاقة مهيّأة`}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-wird-muted">
              يتم حفظ تقدّم الجلسة تلقائياً بعد كل بطاقة — يمكنك الإيقاف والاستئناف في أي وقت.
            </p>
            <button
              type="button"
              onClick={startNewSession}
              className="inline-flex items-center gap-2 rounded-xl bg-wird-emerald px-7 py-3.5 text-sm font-bold text-white shadow-calm transition hover:bg-wird-emeraldHover"
            >
              <PlayCircle className="h-5 w-5" />
              <span>ابدأ الجلسة الآن</span>
            </button>
          </div>
        </div>

        <QuranAttributionBadge />
      </div>
    );
  }

  // Active Guided Session Execution
  if (!sessionState || !quranMeta || !quranUthmani) return null;

  const queueInfo = getCurrentQueueInfo(sessionState);
  const currentCardId = queueInfo.remaining[0];
  const currentCard = currentCardId ? cardById.get(currentCardId) ?? null : null;

  const recitationVerses = sessionState.recitationPassage
    ? getVerseRange(
        quranUthmani,
        sessionState.recitationPassage.surahNumber,
        sessionState.recitationPassage.startVerse,
        sessionState.recitationPassage.endVerse
      )
    : [];
  const recitationSurahMeta = sessionState.recitationPassage
    ? quranMeta.surahs[sessionState.recitationPassage.surahNumber - 1]
    : null;

  return (
    <div className="space-y-5">
      {/* Top Active Session Control Bar */}
      <div className="wird-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-wird-emeraldSoft text-wird-emerald transition hover:bg-wird-emerald hover:text-white"
              aria-label={timerRunning ? 'إيقاف المؤقت' : 'استئناف المؤقت'}
            >
              {timerRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-wird-text">
                <Clock className="h-4 w-4 text-wird-gold" />
                <span dir="ltr">{formatSecondsMMSS(sessionState.elapsedSeconds)}</span>
                <span className="text-xs font-normal text-wird-muted">
                  / {toArabicDigits(sessionState.targetMinutes)} دقيقة
                </span>
              </div>
              <p className="text-[11px] text-wird-muted">
                تمت مراجعة {toArabicDigits(sessionState.cardsReviewed)} بطاقة • سهل:{' '}
                {toArabicDigits(sessionState.correctResponses)} • صعب:{' '}
                {toArabicDigits(sessionState.difficultResponses)} • إعادة:{' '}
                {toArabicDigits(sessionState.missedResponses)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {sessionState.currentPhase !== 'recitation' && (
              <button
                type="button"
                onClick={() => moveToNextPhase(sessionState)}
                className="inline-flex items-center gap-1 rounded-xl border border-wird-border px-3 py-2 text-xs font-medium text-wird-muted hover:border-wird-emerald hover:text-wird-text"
              >
                <span>المرحلة التالية</span>
                <SkipForward className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={abandonSession}
              className="inline-flex items-center gap-1 rounded-xl border border-wird-border px-3 py-2 text-xs font-medium text-wird-danger hover:bg-wird-dangerSoft"
              title="إلغاء الجلسة الحالية"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>إنهاء</span>
            </button>
          </div>
        </div>

        {/* 4-Phase Stepper */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {PHASES.map((phase) => {
            const isCurrent = sessionState.currentPhase === phase.id;
            const order: SessionPhaseId[] = ['warmup', 'active_recall', 'error_review', 'recitation'];
            const isDone = order.indexOf(phase.id) < order.indexOf(sessionState.currentPhase);
            return (
              <button
                key={phase.id}
                type="button"
                onClick={async () => {
                  const next = { ...sessionState, currentPhase: phase.id };
                  setSessionState(next);
                  await saveActiveSessionProgress(next);
                }}
                className={`rounded-xl border px-3 py-2 text-right transition ${
                  isCurrent
                    ? 'border-wird-emerald bg-wird-emerald text-white'
                    : isDone
                    ? 'border-wird-emerald/30 bg-wird-emeraldSoft/60 text-wird-emerald'
                    : 'border-wird-border bg-wird-surfaceAlt/50 text-wird-muted hover:text-wird-text'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span className="truncate">
                    {phase.code}. {phase.title}
                  </span>
                  <span className="shrink-0 opacity-90">
                    {toArabicDigits(sessionState.phaseDurationsMinutes[phase.id])} د
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Phase A / B / C: Flashcard Execution */}
      {sessionState.currentPhase !== 'recitation' ? (
        currentCard ? (
          <FlashcardItem
            card={currentCard}
            positionLabel={`${PHASES.find((p) => p.id === sessionState.currentPhase)?.title ?? ''} • ${toArabicDigits(queueInfo.completed + 1)} / ${toArabicDigits(queueInfo.total)}`}
            onRate={handleCardRated}
            showRecurringErrorAction
          />
        ) : (
          <div className="wird-card p-8 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-wird-emerald" />
            <h2 className="mt-3 text-lg font-bold text-wird-text">
              {sessionState.currentPhase === 'error_review'
                ? 'لا توجد أخطاء متبقية للمراجعة في هذه المرحلة'
                : 'اكتملت بطاقات هذه المرحلة بنجاح'}
            </h2>
            <p className="mt-1 text-xs text-wird-muted">
              انتقل الآن بهدوء إلى المرحلة التالية من وِردك اليومي.
            </p>
            <button
              type="button"
              onClick={() => moveToNextPhase(sessionState)}
              className="mt-5 rounded-xl bg-wird-emerald px-6 py-2.5 text-sm font-semibold text-white hover:bg-wird-emeraldHover"
            >
              الانتقال للمرحلة التالية
            </button>
          </div>
        )
      ) : (
        /* Phase D: Continuous Recitation */
        <div className="wird-card space-y-5 p-6 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="rounded-full bg-wird-goldSoft px-3 py-1 text-xs font-semibold text-wird-gold">
                المرحلة د — التلاوة المتصلة ({toArabicDigits(sessionState.phaseDurationsMinutes.recitation)} دقائق)
              </span>
              {recitationSurahMeta && sessionState.recitationPassage && (
                <h2 className="mt-2 text-xl font-bold text-wird-emerald">
                  سورة {recitationSurahMeta.nameArabic} — الآيات{' '}
                  {toArabicDigits(sessionState.recitationPassage.startVerse)} إلى{' '}
                  {toArabicDigits(sessionState.recitationPassage.endVerse)}
                </h2>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-wird-border bg-wird-surfaceAlt p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setRecitationMode('blank_test')}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    recitationMode === 'blank_test'
                      ? 'bg-wird-emerald text-white'
                      : 'text-wird-muted hover:text-wird-text'
                  }`}
                >
                  تسميع (صفحة فارغة)
                </button>
                <button
                  type="button"
                  onClick={() => setRecitationMode('read')}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    recitationMode === 'read'
                      ? 'bg-wird-emerald text-white'
                      : 'text-wird-muted hover:text-wird-text'
                  }`}
                >
                  قراءة من المصحف
                </button>
              </div>
              <TajweedControls />
            </div>
          </div>

          {recitationMode === 'blank_test' && sessionState.recitationPassage ? (
            <TarteelRecitationPanel
              initialSurahNumber={sessionState.recitationPassage.surahNumber}
              initialStartVerse={sessionState.recitationPassage.startVerse}
              initialEndVerse={sessionState.recitationPassage.endVerse}
              onSelectionChange={async (sel) => {
                const updated = {
                  ...sessionState,
                  recitationPassage: {
                    surahNumber: sel.surahNumber,
                    startVerse: sel.startVerse,
                    endVerse: sel.endVerse,
                  },
                };
                setSessionState(updated);
                await saveActiveSessionProgress(updated);
              }}
              onPassageCompleted={() => completeSessionNow(sessionState, true)}
            />
          ) : (
            <>
              {sessionState.recitationPassage && (
                <VerseAudioMiniPlayer
                  surahNumber={sessionState.recitationPassage.surahNumber}
                  startVerse={sessionState.recitationPassage.startVerse}
                  endVerse={sessionState.recitationPassage.endVerse}
                  label="الاستماع لتلاوة المقطع كاملاً"
                />
              )}

              {recitationVerses.length > 0 ? (
                <div className="rounded-2xl border border-wird-border bg-wird-bg p-5 sm:p-7">
                  {recitationSurahMeta?.bismillah && sessionState.recitationPassage?.startVerse === 1 && (
                    <p className="quran-text mb-5 text-center text-2xl text-wird-emerald">
                      {recitationSurahMeta.bismillah}
                    </p>
                  )}
                  <p className={`quran-text ${fontSizeClass} text-justify leading-[2.55] text-wird-text`}>
                    {recitationVerses.map((v) => {
                      const isPlayingThis = phaseDPlayer.isPlaying && phaseDPlayer.activeVerse === v.number;
                      return (
                        <React.Fragment key={v.number}>
                          <span className={`inline transition ${isPlayingThis ? 'ayah-inline-playing' : ''}`}>
                            <QuranVerseText
                              surahNumber={sessionState.recitationPassage!.surahNumber}
                              verseNumber={v.number}
                              plainText={v.text}
                              isAyahPlaying={isPlayingThis}
                              onAyahNumberClick={(vNum) => phaseDPlayer.toggleSingleAyah(vNum)}
                            />
                          </span>{' '}
                        </React.Fragment>
                      );
                    })}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl bg-wird-surfaceAlt p-6 text-center text-xs text-wird-muted">
                  <AlertTriangle className="mx-auto mb-2 h-6 w-6 text-wird-amber" />
                  لا يوجد مقطع محدد للتلاوة المتصلة حالياً.
                </div>
              )}
            </>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-wird-border pt-4">
            <p className="text-xs text-wird-muted">
              بعد إتمام قراءة المقطع بتدبّر وهدوء، اضغط أدناه لتوثيق إتمام وِرد اليوم.
            </p>
            <button
              type="button"
              onClick={() => completeSessionNow(sessionState, true)}
              className="inline-flex items-center gap-2 rounded-xl bg-wird-emerald px-7 py-3 text-sm font-bold text-white shadow-calm hover:bg-wird-emeraldHover"
            >
              <CheckCircle2 className="h-5 w-5" />
              <span>تمّت التلاوة — إتمام وِرد اليوم</span>
            </button>
          </div>
        </div>
      )}

      <QuranAttributionBadge />
    </div>
  );
};
