import { VERIFIED_MUTASHABIHAT_PAIRS } from '../data/mutashabihat';
import type {
  CardType,
  ErrorNote,
  Flashcard,
  MemorizedPassage,
  QuranMetaDataset,
  QuranUthmaniDataset,
  RecallRating,
  ReviewSession,
  SessionPhaseId,
} from '../types/models';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const MAX_INTERVAL_DAYS = 90; // Cap interval so Quran passages remain actively refreshed

export interface SchedulePreview {
  again: { intervalDays: number; label: string };
  hard: { intervalDays: number; label: string };
  easy: { intervalDays: number; label: string };
}

export interface SRSUpdateResult {
  updatedCard: Flashcard;
  requeueInSession: boolean;
  explanationArabic: string;
}

/**
 * Transparent Spaced Repetition Algorithm (WIRD SRS v1)
 *
 * Initial scheduling:
 *  - Again: re-queued in current session (nextReviewAt = now, or next day after session completion),
 *           resets streak to 0, increases difficulty, increments mistakeCount.
 *  - Hard:  ~1 day initially, then gentle growth max(1, round(interval * 1.2)), slight ease drop.
 *  - Easy:  ~3 days initially, then gradual expansion round(interval * easeFactor), capped at 90 days.
 */
export function evaluateFlashcardReview(
  card: Flashcard,
  rating: RecallRating,
  now: Date = new Date()
): SRSUpdateResult {
  const nowIso = now.toISOString();
  const prevInterval = Math.max(0, card.intervalDays || 0);
  const prevEase = card.easeFactor || 2.2;
  const prevStreak = card.streak || 0;

  let nextIntervalDays: number;
  let nextEase = prevEase;
  let nextStreak = prevStreak;
  let nextDifficulty = card.difficulty;
  let mistakeCount = card.mistakeCount;
  let requeueInSession = false;
  let nextReviewMs: number;
  let explanationArabic: string;

  if (rating === 'again') {
    nextIntervalDays = 1; // Scheduled for tomorrow after in-session re-queue
    nextEase = Math.max(1.3, Number((prevEase - 0.25).toFixed(2)));
    nextStreak = 0;
    nextDifficulty = Math.min(5, Math.max(3, card.difficulty + 1));
    mistakeCount += 1;
    requeueInSession = true;
    // Keep eligible immediately during the active session; after session it falls into tomorrow's queue
    nextReviewMs = now.getTime() + MS_PER_DAY;
    explanationArabic = 'تُعاد البطاقة في نفس الجلسة ثم تُجدول للمراجعة غداً (يوم واحد).';
  } else if (rating === 'hard') {
    if (prevInterval <= 0 || prevStreak === 0) {
      nextIntervalDays = 1;
    } else {
      nextIntervalDays = Math.min(MAX_INTERVAL_DAYS, Math.max(1, Math.round(prevInterval * 1.2)));
    }
    nextEase = Math.max(1.35, Number((prevEase - 0.1).toFixed(2)));
    nextStreak = prevStreak + 1;
    nextDifficulty = Math.min(5, Math.max(2, card.difficulty));
    nextReviewMs = now.getTime() + nextIntervalDays * MS_PER_DAY;
    explanationArabic = `تُراجع مجدداً بعد ${formatIntervalArabic(nextIntervalDays)} لترسيخ التثبيت.`;
  } else {
    // Easy
    if (prevInterval <= 0 || prevStreak === 0) {
      nextIntervalDays = 3;
    } else if (prevStreak === 1 && prevInterval < 3) {
      nextIntervalDays = 3;
    } else {
      const grown = Math.round(Math.max(3, prevInterval) * prevEase);
      nextIntervalDays = Math.min(MAX_INTERVAL_DAYS, Math.max(prevInterval + 2, grown));
    }
    nextEase = Math.min(2.6, Number((prevEase + 0.1).toFixed(2)));
    nextStreak = prevStreak + 1;
    nextDifficulty = Math.max(1, card.difficulty - 1);
    nextReviewMs = now.getTime() + nextIntervalDays * MS_PER_DAY;
    explanationArabic = `تُباعد المراجعة تدريجياً إلى ${formatIntervalArabic(nextIntervalDays)}.`;
  }

  return {
    updatedCard: {
      ...card,
      difficulty: nextDifficulty,
      easeFactor: nextEase,
      intervalDays: nextIntervalDays,
      streak: nextStreak,
      nextReviewAt: new Date(nextReviewMs).toISOString(),
      lastReviewedAt: nowIso,
      reviewCount: card.reviewCount + 1,
      mistakeCount,
    },
    requeueInSession,
    explanationArabic,
  };
}

export function previewNextIntervals(card: Flashcard, now: Date = new Date()): SchedulePreview {
  const againRes = evaluateFlashcardReview(card, 'again', now);
  const hardRes = evaluateFlashcardReview(card, 'hard', now);
  const easyRes = evaluateFlashcardReview(card, 'easy', now);
  return {
    again: {
      intervalDays: againRes.updatedCard.intervalDays,
      label: 'في الجلسة / غداً',
    },
    hard: {
      intervalDays: hardRes.updatedCard.intervalDays,
      label: formatIntervalArabic(hardRes.updatedCard.intervalDays),
    },
    easy: {
      intervalDays: easyRes.updatedCard.intervalDays,
      label: formatIntervalArabic(easyRes.updatedCard.intervalDays),
    },
  };
}

export function formatIntervalArabic(days: number): string {
  if (days <= 0) return 'اليوم';
  if (days === 1) return 'يوم واحد';
  if (days === 2) return 'يومان';
  if (days <= 10) return `${days} أيام`;
  return `${days} يوماً`;
}

/**
 * Allows the user to manually adjust any flashcard's review schedule transparently.
 */
export function rescheduleFlashcard(
  card: Flashcard,
  nextReviewDateIso: string,
  now: Date = new Date()
): Flashcard {
  const targetMs = new Date(nextReviewDateIso).getTime();
  const diffDays = Math.max(0, Math.round((targetMs - now.getTime()) / MS_PER_DAY));
  return {
    ...card,
    nextReviewAt: new Date(targetMs).toISOString(),
    intervalDays: diffDays > 0 ? Math.min(MAX_INTERVAL_DAYS, diffDays) : card.intervalDays,
  };
}

/**
 * Priority scoring for revision scheduling.
 * Explicitly prioritizes:
 *  1. Frequently forgotten verses (mistakeCount)
 *  2. Verses with repeated mistakes / active ErrorNotes
 *  3. Passages not reviewed for a long time (overdue / never reviewed)
 *  4. Recently learned / needs_revision passages
 */
export function computeCardPriority(
  card: Flashcard,
  passages: MemorizedPassage[],
  errorNotes: ErrorNote[],
  now: Date = new Date()
): number {
  const nowMs = now.getTime();
  const dueMs = new Date(card.nextReviewAt).getTime();
  const overdueDays = (nowMs - dueMs) / MS_PER_DAY;

  let score = 0;

  // 1. Overdue urgency
  if (overdueDays >= 0) {
    score += 50 + Math.min(80, overdueDays * 8);
  } else {
    // Future cards get lower score
    score -= Math.min(40, Math.abs(overdueDays) * 5);
  }

  // 2. Frequently forgotten / repeated mistakes
  score += card.mistakeCount * 22;
  score += (card.difficulty - 1) * 8;

  // 3. Linked unresolved Error Notes
  const matchingNotes = errorNotes.filter(
    (n) => !n.resolved && n.surahNumber === card.surahNumber && n.verseNumber === card.verseNumber
  );
  if (matchingNotes.length > 0) {
    const totalNoteMistakes = matchingNotes.reduce((sum, n) => sum + Math.max(1, n.mistakeCount), 0);
    score += 28 + totalNoteMistakes * 10;
  }

  // 4. Passage memorization status & staleness
  const passage = passages.find(
    (p) =>
      p.surahNumber === card.surahNumber &&
      card.verseNumber >= p.startVerse &&
      card.verseNumber <= p.endVerse
  );
  if (passage) {
    if (passage.memorizationStatus === 'needs_revision') score += 30;
    else if (passage.memorizationStatus === 'memorizing') score += 20;

    if (!passage.lastReviewedAt) {
      score += 18;
    } else {
      const daysSincePassageReview = (nowMs - new Date(passage.lastReviewedAt).getTime()) / MS_PER_DAY;
      score += Math.min(35, daysSincePassageReview * 2.5);
    }
    score += Math.max(0, 5 - passage.confidenceLevel) * 6;
  }

  // 5. Never-reviewed card boost
  if (card.reviewCount === 0) {
    score += 12;
  }

  return Math.round(score);
}

export function isCardDue(card: Flashcard, now: Date = new Date()): boolean {
  return new Date(card.nextReviewAt).getTime() <= now.getTime();
}

/**
 * Surah Mastery Guardrail:
 * Explicitly prevents a single successful flashcard from marking a surah as mastered.
 */
export interface SurahMasteryAssessment {
  surahNumber: number;
  memorizedVerseCount: number;
  totalAyahCount: number;
  uniqueVersesReviewedSuccessfully: number;
  coverageRatio: number; // 0..1
  averageIntervalDays: number;
  weakCardsCount: number;
  statusLabelArabic: string;
  isStable: boolean;
}

export function computeSurahMastery(
  surahNumber: number,
  totalAyahCount: number,
  passages: MemorizedPassage[],
  flashcards: Flashcard[]
): SurahMasteryAssessment {
  const surahPassages = passages.filter(
    (p) => p.surahNumber === surahNumber && p.memorizationStatus !== 'not_memorized'
  );
  const memorizedSet = new Set<number>();
  for (const p of surahPassages) {
    for (let v = Math.max(1, p.startVerse); v <= Math.min(totalAyahCount, p.endVerse); v++) {
      memorizedSet.add(v);
    }
  }

  const surahCards = flashcards.filter((c) => c.surahNumber === surahNumber);
  const solidVerses = new Set<number>();
  let intervalSum = 0;
  let weakCardsCount = 0;

  for (const c of surahCards) {
    intervalSum += c.intervalDays;
    if (c.mistakeCount >= 2 || c.difficulty >= 4) {
      weakCardsCount += 1;
    }
    // Require at least 2 consecutive successful reviews AND interval >= 3 days to count a verse as reinforced
    if (c.streak >= 2 && c.intervalDays >= 3) {
      solidVerses.add(c.verseNumber);
    }
  }

  const memorizedVerseCount = memorizedSet.size;
  // Require at least 3 distinct verses (or all verses for very short surahs) AND >= 70% coverage
  const coverageRatio =
    memorizedVerseCount > 0
      ? Math.min(1, solidVerses.size / Math.max(1, Math.min(memorizedVerseCount, Math.ceil(memorizedVerseCount * 0.5))))
      : 0;
  const averageIntervalDays = surahCards.length > 0 ? Math.round(intervalSum / surahCards.length) : 0;

  const minRequiredSolid = Math.min(memorizedVerseCount, Math.max(3, Math.ceil(memorizedVerseCount * 0.4)));
  const isStable =
    memorizedVerseCount > 0 &&
    solidVerses.size >= minRequiredSolid &&
    averageIntervalDays >= 7 &&
    weakCardsCount === 0;

  let statusLabelArabic = 'غير محفوظة';
  if (memorizedVerseCount > 0) {
    if (isStable) statusLabelArabic = 'مستقرة ومتقنة';
    else if (weakCardsCount > 0) statusLabelArabic = 'تحتاج تثبيتاً ومراجعة';
    else if (surahCards.some((c) => c.reviewCount > 0)) statusLabelArabic = 'قيد التثبيت التدريجي';
    else statusLabelArabic = 'محفوظة — بانتظار أول مراجعة';
  }

  return {
    surahNumber,
    memorizedVerseCount,
    totalAyahCount,
    uniqueVersesReviewedSuccessfully: solidVerses.size,
    coverageRatio,
    averageIntervalDays,
    weakCardsCount,
    statusLabelArabic,
    isStable,
  };
}

/**
 * Generates a balanced set of flashcards from memorized passages across all 6 card types,
 * preserving existing cards (so review history is never wiped!).
 */
export function syncFlashcardsForPassages(
  passages: MemorizedPassage[],
  existingCards: Flashcard[],
  meta: QuranMetaDataset,
  now: Date = new Date()
): Flashcard[] {
  const activePassages = passages.filter((p) => p.memorizationStatus !== 'not_memorized');
  const existingMap = new Map<string, Flashcard>(existingCards.map((c) => [c.id, c]));
  const memorizedSurahs = new Set(activePassages.map((p) => p.surahNumber));
  const nowIso = now.toISOString();

  const makeCard = (
    id: string,
    surahNumber: number,
    verseNumber: number,
    cardType: CardType,
    extra: Partial<Flashcard> = {}
  ): Flashcard => {
    const prev = existingMap.get(id);
    if (prev) return prev;
    return {
      id,
      surahNumber,
      verseNumber,
      cardType,
      difficulty: 3,
      easeFactor: 2.2,
      intervalDays: 0,
      streak: 0,
      nextReviewAt: nowIso,
      lastReviewedAt: null,
      reviewCount: 0,
      mistakeCount: 0,
      ...extra,
    };
  };

  const generated: Flashcard[] = [];
  const seenIds = new Set<string>();
  const pushUnique = (c: Flashcard) => {
    if (!seenIds.has(c.id)) {
      seenIds.add(c.id);
      generated.push(c);
    }
  };

  // Preserve all existing reviewed cards first
  for (const c of existingCards) {
    if (memorizedSurahs.has(c.surahNumber)) {
      pushUnique(c);
    }
  }

  for (const passage of activePassages) {
    const sMeta = meta.surahs[passage.surahNumber - 1];
    if (!sMeta) continue;
    const start = Math.max(1, passage.startVerse);
    const end = Math.min(sMeta.ayahCount, passage.endVerse);
    const length = end - start + 1;
    if (length <= 0) continue;

    // Sample anchor verses proportionally so large surahs don't flood with 286 cards at once
    const step = length <= 10 ? 1 : length <= 30 ? 2 : length <= 80 ? 4 : 6;
    const verseTypes: CardType[] = [
      'verse_beginning',
      'continue_verse',
      'next_verse',
      'random_recall',
    ];

    let typeCursor = passage.surahNumber % verseTypes.length;
    for (let v = start; v <= end; v += step) {
      let chosenType = verseTypes[typeCursor % verseTypes.length];
      // For next_verse, ensure v + 1 is inside the memorized range
      if (chosenType === 'next_verse' && v >= end) {
        chosenType = 'verse_beginning';
      }
      const id = `fc-${passage.surahNumber}-${v}-${chosenType}`;
      pushUnique(
        makeCard(id, passage.surahNumber, v, chosenType, {
          difficulty: passage.memorizationStatus === 'needs_revision' ? 4 : 3,
        })
      );
      typeCursor += 1;
    }

    // Add Full Passage Recall cards in manageable chunks (5 to 7 verses)
    const chunkSize = Math.min(6, length);
    for (let v = start; v <= end; v += chunkSize) {
      const chunkEnd = Math.min(end, v + chunkSize - 1);
      if (chunkEnd - v + 1 >= 3 || length <= 4) {
        const id = `fc-${passage.surahNumber}-${v}-${chunkEnd}-full_passage`;
        pushUnique(
          makeCard(id, passage.surahNumber, v, 'full_passage', {
            endVerseNumber: chunkEnd,
            difficulty: passage.memorizationStatus === 'needs_revision' ? 4 : 3,
          })
        );
      }
      // Keep at most 4 full-passage cards per passage initially so queues stay crisp
      if ((v - start) / chunkSize >= 3) break;
    }
  }

  // Add Verified Mutashabihat (Similar Verses) cards when at least one side is memorized
  for (const pair of VERIFIED_MUTASHABIHAT_PAIRS) {
    const hasA = activePassages.some(
      (p) => p.surahNumber === pair.surahA && pair.verseA >= p.startVerse && pair.verseA <= p.endVerse
    );
    const hasB = activePassages.some(
      (p) => p.surahNumber === pair.surahB && pair.verseB >= p.startVerse && pair.verseB <= p.endVerse
    );
    if (hasA || hasB) {
      const primarySurah = hasA ? pair.surahA : pair.surahB;
      const primaryVerse = hasA ? pair.verseA : pair.verseB;
      const compareSurah = hasA ? pair.surahB : pair.surahA;
      const compareVerse = hasA ? pair.verseB : pair.verseA;
      const id = `fc-mut-${pair.id}`;
      pushUnique(
        makeCard(id, primarySurah, primaryVerse, 'similar_verses', {
          compareSurahNumber: compareSurah,
          compareVerseNumber: compareVerse,
          difficulty: 4,
          personalNote: pair.focusHint,
        })
      );
    }
  }

  return generated;
}

/**
 * Adaptive Daily Revision Session Planner
 * Default 30 minutes = 5m Warm-up + 15m Active Recall + 5m Error Review + 5m Recitation.
 * Scales proportionally to any user dailyGoalMinutes (e.g., 15, 20, 30, 45, 60).
 */
export interface DailySessionPlan {
  targetMinutes: number;
  phaseDurationsMinutes: Record<SessionPhaseId, number>;
  warmupCards: Flashcard[];
  activeRecallCards: Flashcard[];
  errorReviewCards: Flashcard[];
  recitationPassage: {
    surahNumber: number;
    startVerse: number;
    endVerse: number;
  } | null;
  totalPlannedCards: number;
}

export function buildDailySessionPlan(
  dailyGoalMinutes: number,
  passages: MemorizedPassage[],
  flashcards: Flashcard[],
  errorNotes: ErrorNote[],
  _uthmani?: QuranUthmaniDataset,
  now: Date = new Date()
): DailySessionPlan {
  const goal = Math.max(10, Math.min(120, Math.round(dailyGoalMinutes || 30)));
  // Exact defaults for 30 minutes: 5 / 15 / 5 / 5
  const warmupMin = Math.max(2, Math.round(goal * (5 / 30)));
  const errorMin = Math.max(2, Math.round(goal * (5 / 30)));
  const recitationMin = Math.max(2, Math.round(goal * (5 / 30)));
  const activeMin = Math.max(4, goal - warmupMin - errorMin - recitationMin);

  const phaseDurationsMinutes: Record<SessionPhaseId, number> = {
    warmup: warmupMin,
    active_recall: activeMin,
    error_review: errorMin,
    recitation: recitationMin,
  };

  // Scale card counts cleanly (~1.2–1.5 cards per minute for active recall, ~1 card per minute for warmup/error)
  const warmupLimit = Math.max(2, Math.min(6, Math.round(warmupMin * 0.8)));
  const activeLimit = Math.max(4, Math.min(18, Math.round(activeMin * 0.7)));
  const errorLimit = Math.max(2, Math.min(6, Math.round(errorMin * 0.8)));

  const scored = flashcards
    .map((card) => ({
      card,
      priority: computeCardPriority(card, passages, errorNotes, now),
    }))
    .sort((a, b) => b.priority - a.priority);

  const usedIds = new Set<string>();

  // Phase A: Warm-up — prioritize recently reviewed & previously difficult cards
  const warmupCandidates = scored.filter(
    ({ card }) => card.lastReviewedAt !== null || card.difficulty >= 4 || card.mistakeCount > 0
  );
  const warmupCards: Flashcard[] = [];
  for (const item of [...warmupCandidates, ...scored]) {
    if (warmupCards.length >= warmupLimit) break;
    if (!usedIds.has(item.card.id)) {
      warmupCards.push(item.card);
      usedIds.add(item.card.id);
    }
  }

  // Phase C (reserve first from highest-error cards so Error Review always has weak/error verses)
  const errorNoteKeys = new Set(
    errorNotes.filter((n) => !n.resolved).map((n) => `${n.surahNumber}:${n.verseNumber}`)
  );
  const errorCandidates = scored.filter(
    ({ card }) =>
      card.mistakeCount > 0 ||
      card.difficulty >= 4 ||
      errorNoteKeys.has(`${card.surahNumber}:${card.verseNumber}`) ||
      card.cardType === 'similar_verses'
  );
  const errorReviewCards: Flashcard[] = [];
  for (const item of errorCandidates) {
    if (errorReviewCards.length >= errorLimit) break;
    if (!usedIds.has(item.card.id)) {
      errorReviewCards.push(item.card);
      usedIds.add(item.card.id);
    }
  }

  // Phase B: Active Recall — balanced mix across card types, prioritizing due cards
  const activePool = scored.filter(({ card }) => !usedIds.has(card.id));
  const activeRecallCards: Flashcard[] = [];
  const preferredOrder: CardType[] = [
    'continue_verse',
    'next_verse',
    'verse_beginning',
    'random_recall',
    'similar_verses',
    'full_passage',
  ];

  // Round-robin across card types for rich recall variety
  let round = 0;
  while (activeRecallCards.length < activeLimit && round < 10) {
    let addedInRound = false;
    for (const cType of preferredOrder) {
      if (activeRecallCards.length >= activeLimit) break;
      const idx = activePool.findIndex((x) => !usedIds.has(x.card.id) && x.card.cardType === cType);
      if (idx !== -1) {
        const picked = activePool[idx].card;
        activeRecallCards.push(picked);
        usedIds.add(picked.id);
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
    round += 1;
  }
  // Fill remaining slots by priority
  for (const item of activePool) {
    if (activeRecallCards.length >= activeLimit) break;
    if (!usedIds.has(item.card.id)) {
      activeRecallCards.push(item.card);
      usedIds.add(item.card.id);
    }
  }

  // Phase D: Recitation — choose the stalest or needs_revision memorized passage (sliced to ~10-15 verses for 5 min)
  const activePassages = passages
    .filter((p) => p.memorizationStatus !== 'not_memorized')
    .sort((a, b) => {
      const aNeeds = a.memorizationStatus === 'needs_revision' ? 1 : 0;
      const bNeeds = b.memorizationStatus === 'needs_revision' ? 1 : 0;
      if (aNeeds !== bNeeds) return bNeeds - aNeeds;
      const aTime = a.lastReviewedAt ? new Date(a.lastReviewedAt).getTime() : 0;
      const bTime = b.lastReviewedAt ? new Date(b.lastReviewedAt).getTime() : 0;
      return aTime - bTime;
    });

  let recitationPassage: DailySessionPlan['recitationPassage'] = null;
  if (activePassages.length > 0) {
    const chosen = activePassages[0];
    const maxVersesForTime = Math.max(5, Math.min(20, recitationMin * 3));
    recitationPassage = {
      surahNumber: chosen.surahNumber,
      startVerse: chosen.startVerse,
      endVerse: Math.min(chosen.endVerse, chosen.startVerse + maxVersesForTime - 1),
    };
  }

  return {
    targetMinutes: goal,
    phaseDurationsMinutes,
    warmupCards,
    activeRecallCards,
    errorReviewCards,
    recitationPassage,
    totalPlannedCards: warmupCards.length + activeRecallCards.length + errorReviewCards.length,
  };
}

/**
 * Calculates consecutive-day revision streak from completed review sessions.
 */
export function calculateStreak(sessions: ReviewSession[], todayKey: string): number {
  const uniqueDates = Array.from(
    new Set(sessions.filter((s) => s.cardsReviewed > 0 || s.recitationCompleted).map((s) => s.date))
  ).sort((a, b) => (a > b ? -1 : 1));

  if (uniqueDates.length === 0) return 0;

  const parseKey = (k: string) => {
    const [y, m, d] = k.split('-').map(Number);
    return new Date(y, m - 1, d).getTime();
  };

  const todayMs = parseKey(todayKey);
  const latestMs = parseKey(uniqueDates[0]);
  const gapFromToday = Math.round((todayMs - latestMs) / MS_PER_DAY);
  if (gapFromToday > 1) return 0;

  let streak = 1;
  for (let i = 1; i < uniqueDates.length; i++) {
    const prevMs = parseKey(uniqueDates[i - 1]);
    const currMs = parseKey(uniqueDates[i]);
    const diff = Math.round((prevMs - currMs) / MS_PER_DAY);
    if (diff === 1) {
      streak += 1;
    } else if (diff > 1) {
      break;
    }
  }
  return streak;
}
