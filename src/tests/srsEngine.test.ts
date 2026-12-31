import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildDailySessionPlan,
  calculateStreak,
  computeCardPriority,
  computeSurahMastery,
  evaluateFlashcardReview,
  MAX_INTERVAL_DAYS,
  rescheduleFlashcard,
  syncFlashcardsForPassages,
} from '../services/srsEngine';
import type {
  ErrorNote,
  Flashcard,
  MemorizedPassage,
  QuranMetaDataset,
  ReviewSession,
} from '../types/models';

const metaPath = path.resolve(__dirname, '..', '..', 'public', 'data', 'quran-meta.json');
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as QuranMetaDataset;

function makeBaseCard(overrides: Partial<Flashcard> = {}): Flashcard {
  return {
    id: 'fc-67-1-verse_beginning',
    surahNumber: 67,
    verseNumber: 1,
    cardType: 'verse_beginning',
    difficulty: 3,
    easeFactor: 2.2,
    intervalDays: 0,
    streak: 0,
    nextReviewAt: '2026-12-31T08:00:00.000Z',
    lastReviewedAt: null,
    reviewCount: 0,
    mistakeCount: 0,
    ...overrides,
  };
}

describe('Spaced Repetition Engine (WIRD SRS)', () => {
  const fixedNow = new Date('2026-12-31T10:00:00.000Z');

  it('implements transparent initial scheduling: Again (requeue/1d), Hard (~1d), Easy (~3d then grows)', () => {
    const fresh = makeBaseCard();

    const againRes = evaluateFlashcardReview(fresh, 'again', fixedNow);
    expect(againRes.requeueInSession).toBe(true);
    expect(againRes.updatedCard.intervalDays).toBe(1);
    expect(againRes.updatedCard.streak).toBe(0);
    expect(againRes.updatedCard.mistakeCount).toBe(1);

    const hardRes = evaluateFlashcardReview(fresh, 'hard', fixedNow);
    expect(hardRes.requeueInSession).toBe(false);
    expect(hardRes.updatedCard.intervalDays).toBe(1);
    expect(hardRes.updatedCard.streak).toBe(1);

    const easy1 = evaluateFlashcardReview(fresh, 'easy', fixedNow);
    expect(easy1.updatedCard.intervalDays).toBe(3);
    expect(easy1.updatedCard.streak).toBe(1);

    const easy2 = evaluateFlashcardReview(easy1.updatedCard, 'easy', fixedNow);
    expect(easy2.updatedCard.intervalDays).toBeGreaterThan(3);
    expect(easy2.updatedCard.intervalDays).toBeLessThanOrEqual(MAX_INTERVAL_DAYS);

    const easy3 = evaluateFlashcardReview(easy2.updatedCard, 'easy', fixedNow);
    expect(easy3.updatedCard.intervalDays).toBeGreaterThan(easy2.updatedCard.intervalDays);
  });

  it('prioritizes frequently forgotten verses, active error notes, and stale passages', () => {
    const passages: MemorizedPassage[] = [
      {
        id: 'p-67',
        surahNumber: 67,
        startVerse: 1,
        endVerse: 30,
        memorizationStatus: 'needs_revision',
        confidenceLevel: 2,
        lastReviewedAt: '2026-12-10T08:00:00.000Z',
        createdAt: '2026-12-01T08:00:00.000Z',
        updatedAt: '2026-12-10T08:00:00.000Z',
      },
      {
        id: 'p-112',
        surahNumber: 112,
        startVerse: 1,
        endVerse: 4,
        memorizationStatus: 'memorized',
        confidenceLevel: 5,
        lastReviewedAt: '2026-12-30T08:00:00.000Z',
        createdAt: '2026-12-01T08:00:00.000Z',
        updatedAt: '2026-12-30T08:00:00.000Z',
      },
    ];
    const errorNotes: ErrorNote[] = [
      {
        id: 'err-1',
        surahNumber: 67,
        verseNumber: 14,
        category: 'frequently_forgotten',
        note: 'موضع صعب',
        mistakeCount: 3,
        resolved: false,
        history: [],
        createdAt: '2026-12-20T08:00:00.000Z',
        updatedAt: '2026-12-20T08:00:00.000Z',
      },
    ];

    const weakCard = makeBaseCard({
      id: 'weak',
      surahNumber: 67,
      verseNumber: 14,
      mistakeCount: 3,
      difficulty: 5,
      nextReviewAt: '2026-12-28T08:00:00.000Z',
    });
    const strongCard = makeBaseCard({
      id: 'strong',
      surahNumber: 112,
      verseNumber: 1,
      mistakeCount: 0,
      difficulty: 1,
      intervalDays: 14,
      reviewCount: 4,
      nextReviewAt: '2027-01-10T08:00:00.000Z',
    });

    const weakScore = computeCardPriority(weakCard, passages, errorNotes, fixedNow);
    const strongScore = computeCardPriority(strongCard, passages, errorNotes, fixedNow);
    expect(weakScore).toBeGreaterThan(strongScore + 100);
  });

  it('supports manual schedule adjustment transparently', () => {
    const card = makeBaseCard();
    const targetIso = '2027-01-05T08:00:00.000Z';
    const updated = rescheduleFlashcard(card, targetIso, fixedNow);
    expect(updated.nextReviewAt).toBe(targetIso);
    expect(updated.intervalDays).toBe(5);
  });

  it('NEVER treats a single successful flashcard as proof that an entire surah is mastered', () => {
    const passages: MemorizedPassage[] = [
      {
        id: 'p-67',
        surahNumber: 67,
        startVerse: 1,
        endVerse: 30,
        memorizationStatus: 'memorized',
        confidenceLevel: 4,
        lastReviewedAt: fixedNow.toISOString(),
        createdAt: fixedNow.toISOString(),
        updatedAt: fixedNow.toISOString(),
      },
    ];

    const singleGoodCard = makeBaseCard({
      surahNumber: 67,
      verseNumber: 1,
      streak: 3,
      intervalDays: 15,
      reviewCount: 3,
    });

    const assessment = computeSurahMastery(67, 30, passages, [singleGoodCard]);
    expect(assessment.isStable).toBe(false);
    expect(assessment.uniqueVersesReviewedSuccessfully).toBe(1);
  });

  it('generates flashcards across all 6 card types and preserves existing history', () => {
    const passages: MemorizedPassage[] = [
      {
        id: 'p-67',
        surahNumber: 67,
        startVerse: 1,
        endVerse: 30,
        memorizationStatus: 'memorized',
        confidenceLevel: 4,
        lastReviewedAt: null,
        createdAt: fixedNow.toISOString(),
        updatedAt: fixedNow.toISOString(),
      },
    ];

    const existingReviewed = makeBaseCard({
      id: 'fc-67-1-random_recall',
      surahNumber: 67,
      verseNumber: 1,
      cardType: 'random_recall',
      reviewCount: 5,
      intervalDays: 12,
    });

    const cards = syncFlashcardsForPassages(passages, [existingReviewed], meta, fixedNow);
    const types = new Set(cards.map((c) => c.cardType));

    expect(types.has('verse_beginning')).toBe(true);
    expect(types.has('continue_verse')).toBe(true);
    expect(types.has('next_verse')).toBe(true);
    expect(types.has('random_recall')).toBe(true);
    expect(types.has('similar_verses')).toBe(true);
    expect(types.has('full_passage')).toBe(true);

    // Preserved history
    const found = cards.find((c) => c.id === 'fc-67-1-random_recall');
    expect(found?.reviewCount).toBe(5);
    expect(found?.intervalDays).toBe(12);
  });

  it('builds a 30-minute default 4-phase session (5/15/5/5) and adapts proportionally to other durations', () => {
    const passages: MemorizedPassage[] = [
      {
        id: 'p-67',
        surahNumber: 67,
        startVerse: 1,
        endVerse: 30,
        memorizationStatus: 'memorized',
        confidenceLevel: 4,
        lastReviewedAt: null,
        createdAt: fixedNow.toISOString(),
        updatedAt: fixedNow.toISOString(),
      },
    ];
    const cards = syncFlashcardsForPassages(passages, [], meta, fixedNow);

    const plan30 = buildDailySessionPlan(30, passages, cards, [], undefined, fixedNow);
    expect(plan30.phaseDurationsMinutes).toEqual({
      warmup: 5,
      active_recall: 15,
      error_review: 5,
      recitation: 5,
    });
    expect(plan30.recitationPassage?.surahNumber).toBe(67);

    const plan60 = buildDailySessionPlan(60, passages, cards, [], undefined, fixedNow);
    expect(plan60.phaseDurationsMinutes.warmup + plan60.phaseDurationsMinutes.active_recall + plan60.phaseDurationsMinutes.error_review + plan60.phaseDurationsMinutes.recitation).toBe(60);
    expect(plan60.phaseDurationsMinutes.active_recall).toBe(30);
  });

  it('calculates consecutive revision streaks accurately', () => {
    const makeSess = (date: string): ReviewSession => ({
      id: `s-${date}`,
      date,
      startedAt: `${date}T08:00:00Z`,
      completedAt: `${date}T08:30:00Z`,
      durationMinutes: 30,
      targetMinutes: 30,
      cardsReviewed: 12,
      correctResponses: 10,
      difficultResponses: 1,
      missedResponses: 1,
      recitationCompleted: true,
      surahsTouched: [67],
    });

    expect(
      calculateStreak([makeSess('2026-12-31'), makeSess('2026-12-30'), makeSess('2026-12-29')], '2026-12-31')
    ).toBe(3);

    expect(
      calculateStreak([makeSess('2026-12-30'), makeSess('2026-12-28')], '2026-12-31')
    ).toBe(1);

    expect(calculateStreak([makeSess('2026-12-25')], '2026-12-31')).toBe(0);
  });
});
