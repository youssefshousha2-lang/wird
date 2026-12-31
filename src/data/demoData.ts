import { syncFlashcardsForPassages } from '../services/srsEngine';
import { getLocalDateKey } from '../services/quranService';
import type {
  BackupPayload,
  Bookmark,
  ErrorNote,
  MemorizedPassage,
  QuranMetaDataset,
  ReviewSession,
  User,
} from '../types/models';
import { DEFAULT_USER_SETTINGS } from '../repositories/StorageRepository';

const MS_DAY = 24 * 60 * 60 * 1000;

/**
 * Generates clearly-labeled Demonstration Data for previewing WIRD.
 * STRICT RULE: Contains ZERO handcrafted Quran text — only coordinates into the
 * verified Tanzil Uthmani dataset + sample review metrics & study notes.
 */
export function createLabeledDemoBackup(
  meta: QuranMetaDataset,
  now: Date = new Date()
): BackupPayload {
  const daysAgoIso = (d: number) => new Date(now.getTime() - d * MS_DAY).toISOString();
  const daysAgoKey = (d: number) => getLocalDateKey(new Date(now.getTime() - d * MS_DAY));

  const user: User = {
    id: 'demo-user-wird',
    name: 'يوسف (وضع المعاينة التجريبية)',
    dailyGoalMinutes: 30,
    createdAt: daysAgoIso(14),
    onboardingCompleted: true,
    isDemoMode: true,
  };

  const demoSpecs: Array<{
    surah: number;
    start: number;
    end: number;
    status: MemorizedPassage['memorizationStatus'];
    confidence: number;
    reviewedDaysAgo: number | null;
  }> = [
    { surah: 1, start: 1, end: 7, status: 'memorized', confidence: 5, reviewedDaysAgo: 2 },
    { surah: 67, start: 1, end: 30, status: 'needs_revision', confidence: 3, reviewedDaysAgo: 6 },
    { surah: 78, start: 1, end: 40, status: 'memorized', confidence: 4, reviewedDaysAgo: 3 },
    { surah: 87, start: 1, end: 19, status: 'memorized', confidence: 4, reviewedDaysAgo: 2 },
    { surah: 88, start: 1, end: 26, status: 'memorizing', confidence: 2, reviewedDaysAgo: 4 },
    { surah: 93, start: 1, end: 11, status: 'memorized', confidence: 5, reviewedDaysAgo: 5 },
    { surah: 109, start: 1, end: 6, status: 'needs_revision', confidence: 3, reviewedDaysAgo: 5 },
    { surah: 112, start: 1, end: 4, status: 'memorized', confidence: 5, reviewedDaysAgo: 1 },
    { surah: 113, start: 1, end: 5, status: 'memorized', confidence: 5, reviewedDaysAgo: 1 },
    { surah: 114, start: 1, end: 6, status: 'memorized', confidence: 5, reviewedDaysAgo: 1 },
  ];

  const passages: MemorizedPassage[] = demoSpecs.map((spec) => ({
    id: `demo-passage-${spec.surah}-${spec.start}-${spec.end}`,
    surahNumber: spec.surah,
    startVerse: spec.start,
    endVerse: spec.end,
    memorizationStatus: spec.status,
    confidenceLevel: spec.confidence,
    lastReviewedAt: spec.reviewedDaysAgo !== null ? daysAgoIso(spec.reviewedDaysAgo) : null,
    createdAt: daysAgoIso(14),
    updatedAt: daysAgoIso(spec.reviewedDaysAgo ?? 7),
  }));

  const rawCards = syncFlashcardsForPassages(passages, [], meta, now);

  // Give realistic spaced repetition history across generated cards so charts & priority queue come alive
  const flashcards = rawCards.map((card, idx) => {
    if (card.surahNumber === 67 && (card.verseNumber === 14 || card.verseNumber === 25 || card.verseNumber === 2)) {
      return {
        ...card,
        difficulty: 5,
        easeFactor: 1.55,
        intervalDays: 1,
        streak: 0,
        reviewCount: 4,
        mistakeCount: 3,
        lastReviewedAt: daysAgoIso(2),
        nextReviewAt: daysAgoIso(1), // overdue
      };
    }
    if (card.surahNumber === 88 && card.verseNumber <= 12) {
      return {
        ...card,
        difficulty: 4,
        easeFactor: 1.75,
        intervalDays: 1,
        streak: 1,
        reviewCount: 3,
        mistakeCount: 2,
        lastReviewedAt: daysAgoIso(2),
        nextReviewAt: daysAgoIso(0), // due today
      };
    }
    if (card.surahNumber === 109) {
      return {
        ...card,
        difficulty: 4,
        easeFactor: 1.8,
        intervalDays: 1,
        streak: 1,
        reviewCount: 3,
        mistakeCount: 2,
        lastReviewedAt: daysAgoIso(2),
        nextReviewAt: daysAgoIso(1),
      };
    }
    if (idx % 3 === 0) {
      return {
        ...card,
        difficulty: 2,
        easeFactor: 2.4,
        intervalDays: 9,
        streak: 3,
        reviewCount: 4,
        mistakeCount: 0,
        lastReviewedAt: daysAgoIso(2),
        nextReviewAt: new Date(now.getTime() + 5 * MS_DAY).toISOString(),
      };
    }
    if (idx % 2 === 0) {
      return {
        ...card,
        difficulty: 3,
        easeFactor: 2.1,
        intervalDays: 3,
        streak: 2,
        reviewCount: 2,
        mistakeCount: 0,
        lastReviewedAt: daysAgoIso(3),
        nextReviewAt: daysAgoIso(0),
      };
    }
    return card;
  });

  const sessions: ReviewSession[] = [
    {
      id: 'demo-sess-6',
      date: daysAgoKey(6),
      startedAt: daysAgoIso(6),
      completedAt: daysAgoIso(6),
      durationMinutes: 26,
      targetMinutes: 30,
      cardsReviewed: 14,
      correctResponses: 9,
      difficultResponses: 3,
      missedResponses: 2,
      recitationCompleted: true,
      recitationPassage: { surahNumber: 67, startVerse: 1, endVerse: 15 },
      surahsTouched: [67, 78, 87],
      isDemo: true,
    },
    {
      id: 'demo-sess-5',
      date: daysAgoKey(5),
      startedAt: daysAgoIso(5),
      completedAt: daysAgoIso(5),
      durationMinutes: 30,
      targetMinutes: 30,
      cardsReviewed: 17,
      correctResponses: 12,
      difficultResponses: 3,
      missedResponses: 2,
      recitationCompleted: true,
      recitationPassage: { surahNumber: 78, startVerse: 1, endVerse: 20 },
      surahsTouched: [78, 93, 109],
      isDemo: true,
    },
    {
      id: 'demo-sess-4',
      date: daysAgoKey(4),
      startedAt: daysAgoIso(4),
      completedAt: daysAgoIso(4),
      durationMinutes: 22,
      targetMinutes: 30,
      cardsReviewed: 12,
      correctResponses: 8,
      difficultResponses: 3,
      missedResponses: 1,
      recitationCompleted: true,
      recitationPassage: { surahNumber: 88, startVerse: 1, endVerse: 16 },
      surahsTouched: [88, 67],
      isDemo: true,
    },
    {
      id: 'demo-sess-3',
      date: daysAgoKey(3),
      startedAt: daysAgoIso(3),
      completedAt: daysAgoIso(3),
      durationMinutes: 31,
      targetMinutes: 30,
      cardsReviewed: 19,
      correctResponses: 14,
      difficultResponses: 4,
      missedResponses: 1,
      recitationCompleted: true,
      recitationPassage: { surahNumber: 87, startVerse: 1, endVerse: 19 },
      surahsTouched: [87, 78, 112],
      isDemo: true,
    },
    {
      id: 'demo-sess-2',
      date: daysAgoKey(2),
      startedAt: daysAgoIso(2),
      completedAt: daysAgoIso(2),
      durationMinutes: 28,
      targetMinutes: 30,
      cardsReviewed: 16,
      correctResponses: 11,
      difficultResponses: 3,
      missedResponses: 2,
      recitationCompleted: true,
      recitationPassage: { surahNumber: 67, startVerse: 16, endVerse: 30 },
      surahsTouched: [67, 88, 109],
      isDemo: true,
    },
    {
      id: 'demo-sess-1',
      date: daysAgoKey(1),
      startedAt: daysAgoIso(1),
      completedAt: daysAgoIso(1),
      durationMinutes: 30,
      targetMinutes: 30,
      cardsReviewed: 18,
      correctResponses: 14,
      difficultResponses: 3,
      missedResponses: 1,
      recitationCompleted: true,
      recitationPassage: { surahNumber: 78, startVerse: 21, endVerse: 40 },
      surahsTouched: [78, 112, 113, 114],
      isDemo: true,
    },
  ];

  const errorNotes: ErrorNote[] = [
    {
      id: 'demo-err-1',
      surahNumber: 67,
      verseNumber: 25,
      compareSurahNumber: 36,
      compareVerseNumber: 48,
      category: 'similar_verses',
      note: 'أخلط أحياناً بين الآية التي تلي هذا الموضع في سورة الملك وبين موضعها في سورة يس — أحتاج تثبيت الربط بالآية ٢٦ من الملك.',
      mistakeCount: 3,
      resolved: false,
      history: [
        { timestamp: daysAgoIso(6), action: 'mistake_logged', summary: 'توقف عند الانتقال للآية التالية' },
        { timestamp: daysAgoIso(2), action: 'reviewed_hard', summary: 'استرجاع ببطء — يحتاج مراجعة إضافية' },
      ],
      createdAt: daysAgoIso(6),
      updatedAt: daysAgoIso(2),
    },
    {
      id: 'demo-err-2',
      surahNumber: 87,
      verseNumber: 8,
      compareSurahNumber: 92,
      compareVerseNumber: 7,
      category: 'confusing_beginning',
      note: 'التفريق بين صيغة الأعلى وصيغة الليل عند البداية بالواو مقابل الفاء والسين.',
      mistakeCount: 2,
      resolved: false,
      history: [
        { timestamp: daysAgoIso(4), action: 'mistake_logged', summary: 'التباس في مطلع الآية مع سورة الليل' },
      ],
      createdAt: daysAgoIso(4),
      updatedAt: daysAgoIso(4),
    },
    {
      id: 'demo-err-3',
      surahNumber: 109,
      verseNumber: 4,
      category: 'frequently_forgotten',
      note: 'التركيز على تسلسل الآيات ٣ و٤ و٥ في سورة الكافرون دون تكرار خاطئ.',
      mistakeCount: 2,
      resolved: false,
      history: [
        { timestamp: daysAgoIso(5), action: 'mistake_logged', summary: 'تكرار غير مقصود للآية الثالثة' },
      ],
      createdAt: daysAgoIso(5),
      updatedAt: daysAgoIso(5),
    },
  ];

  const bookmarks: Bookmark[] = [
    {
      id: 'demo-bm-67-1',
      surahNumber: 67,
      verseNumber: 1,
      label: 'بداية مراجعة سورة الملك',
      createdAt: daysAgoIso(6),
    },
    {
      id: 'demo-bm-78-31',
      surahNumber: 78,
      verseNumber: 31,
      label: 'مقطع ختام سورة النبأ',
      createdAt: daysAgoIso(3),
    },
  ];

  return {
    schemaVersion: 1,
    app: 'WIRD',
    exportedAt: now.toISOString(),
    quranEditionId: meta.source.editionId,
    user,
    settings: { ...DEFAULT_USER_SETTINGS, updatedAt: now.toISOString() },
    passages,
    flashcards,
    sessions,
    errorNotes,
    bookmarks,
  };
}
