import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { IndexedDBRepository } from '../repositories/IndexedDBRepository';
import type {
  BackupPayload,
  Bookmark,
  ErrorNote,
  Flashcard,
  MemorizedPassage,
  ReviewSession,
  SavedSessionProgress,
  StudyPlan,
  User,
} from '../types/models';

describe('IndexedDBRepository Persistence & Backup', () => {
  it('automatically saves and reloads all structured WIRD models', async () => {
    const repo = new IndexedDBRepository(`wird-test-db-${Date.now()}`);

    const user: User = {
      id: 'u-1',
      name: 'يوسف',
      dailyGoalMinutes: 30,
      createdAt: '2026-12-31T08:00:00.000Z',
      onboardingCompleted: true,
    };
    const passage: MemorizedPassage = {
      id: 'p-67',
      surahNumber: 67,
      startVerse: 1,
      endVerse: 30,
      memorizationStatus: 'memorized',
      confidenceLevel: 4,
      lastReviewedAt: null,
      createdAt: '2026-12-31T08:00:00.000Z',
      updatedAt: '2026-12-31T08:00:00.000Z',
    };
    const card: Flashcard = {
      id: 'fc-67-1',
      surahNumber: 67,
      verseNumber: 1,
      cardType: 'verse_beginning',
      difficulty: 3,
      easeFactor: 2.2,
      intervalDays: 3,
      streak: 1,
      nextReviewAt: '2027-01-03T08:00:00.000Z',
      lastReviewedAt: '2026-12-31T08:00:00.000Z',
      reviewCount: 1,
      mistakeCount: 0,
    };
    const session: ReviewSession = {
      id: 'sess-1',
      date: '2026-12-31',
      startedAt: '2026-12-31T08:00:00.000Z',
      completedAt: '2026-12-31T08:30:00.000Z',
      durationMinutes: 30,
      targetMinutes: 30,
      cardsReviewed: 15,
      correctResponses: 11,
      difficultResponses: 3,
      missedResponses: 1,
      recitationCompleted: true,
      surahsTouched: [67],
    };
    const errNote: ErrorNote = {
      id: 'err-1',
      surahNumber: 67,
      verseNumber: 25,
      category: 'similar_verses',
      note: 'ربطها بالآية ٢٦ في الملك',
      mistakeCount: 2,
      resolved: false,
      history: [{ timestamp: '2026-12-31T08:10:00.000Z', action: 'mistake_logged', summary: 'تكرار' }],
      createdAt: '2026-12-31T08:10:00.000Z',
      updatedAt: '2026-12-31T08:10:00.000Z',
    };
    const bookmark: Bookmark = {
      id: 'bm-67-1',
      surahNumber: 67,
      verseNumber: 1,
      label: 'بداية سورة الملك',
      createdAt: '2026-12-31T08:00:00.000Z',
    };
    const plan: StudyPlan = {
      id: 'plan-1',
      title: 'خطة مراجعة جزء عمّ في ٧ أيام',
      goal: 'review',
      scopeType: 'juz',
      startJuz: 30,
      endJuz: 30,
      startPage: 582,
      endPage: 604,
      direction: 'forward',
      totalDays: 7,
      totalPages: 22.8,
      totalVerses: 564,
      pagesPerDay: 3.3,
      versesPerDay: 81,
      minutesPerPage: 5,
      dailyMinutes: 16,
      startDate: '2026-12-31',
      endDate: '2027-01-06',
      days: [
        {
          dayNumber: 1,
          scheduledDate: '2026-12-31',
          startPage: 582,
          endPage: 585,
          pageCount: 3.3,
          verseCount: 86,
          estimatedMinutes: 16,
          segments: [{ surahNumber: 78, startVerse: 1, endVerse: 40, verseCount: 40 }],
          completedAt: null,
        },
      ],
      createdAt: '2026-12-31T08:00:00.000Z',
      updatedAt: '2026-12-31T08:00:00.000Z',
    };
    const active: SavedSessionProgress = {
      id: 'active',
      sessionId: 'sess-2',
      startedAt: '2026-12-31T09:00:00.000Z',
      date: '2026-12-31',
      targetMinutes: 30,
      currentPhase: 'active_recall',
      elapsedSeconds: 420,
      phaseDurationsMinutes: { warmup: 5, active_recall: 15, error_review: 5, recitation: 5 },
      warmupQueueIds: ['fc-67-1'],
      activeRecallQueueIds: ['fc-67-1'],
      errorReviewQueueIds: [],
      completedWarmupIds: ['fc-67-1'],
      completedActiveRecallIds: [],
      completedErrorReviewIds: [],
      missedInSessionCardIds: [],
      recitationPassage: { surahNumber: 67, startVerse: 1, endVerse: 10 },
      recitationCompleted: false,
      cardsReviewed: 1,
      correctResponses: 1,
      difficultResponses: 0,
      missedResponses: 0,
      surahsTouched: [67],
      updatedAt: '2026-12-31T09:07:00.000Z',
    };

    await repo.saveUser(user);
    await repo.savePassage(passage);
    await repo.saveFlashcard(card);
    await repo.saveSession(session);
    await repo.saveErrorNote(errNote);
    await repo.saveBookmark(bookmark);
    await repo.saveStudyPlan(plan);
    await repo.saveActiveSession(active);

    const loaded = await repo.loadAll();
    expect(loaded.user?.name).toBe('يوسف');
    expect(loaded.passages).toHaveLength(1);
    expect(loaded.flashcards).toHaveLength(1);
    expect(loaded.sessions).toHaveLength(1);
    expect(loaded.errorNotes).toHaveLength(1);
    expect(loaded.bookmarks).toHaveLength(1);
    expect(loaded.studyPlans).toHaveLength(1);
    expect(loaded.activeSession?.elapsedSeconds).toBe(420);

    // Export -> Clear -> Import round-trip
    const backup = await repo.exportBackup('tanzil-uthmani-v1.1');
    expect(backup.app).toBe('WIRD');
    expect(backup.schemaVersion).toBe(1);

    await repo.clearAll();
    const afterClear = await repo.loadAll();
    expect(afterClear.user).toBeNull();
    expect(afterClear.passages).toHaveLength(0);

    const restored = await repo.importBackup(backup);
    expect(restored.user?.name).toBe('يوسف');
    expect(restored.passages[0].surahNumber).toBe(67);
    expect(restored.errorNotes[0].note).toContain('الملك');
    expect(restored.bookmarks).toHaveLength(1);
    expect(restored.studyPlans).toHaveLength(1);
    expect(restored.studyPlans[0].totalDays).toBe(7);

    // Rejects invalid backup payload
    await expect(
      repo.importBackup({ app: 'OTHER' } as unknown as BackupPayload)
    ).rejects.toThrow();
  });
});
