export type MemorizationStatus =
  | 'not_memorized'
  | 'memorizing'
  | 'memorized'
  | 'needs_revision';

export type CardType =
  | 'verse_beginning'
  | 'continue_verse'
  | 'next_verse'
  | 'random_recall'
  | 'similar_verses'
  | 'full_passage';

export type RecallRating = 'again' | 'hard' | 'easy';

export type ErrorCategory =
  | 'frequently_forgotten'
  | 'confusing_beginning'
  | 'similar_verses'
  | 'personal_note';

export type ThemePreference = 'light' | 'dark' | 'system';

export type ColorThemeId = 'emerald' | 'blue' | 'crimson' | 'black';

export type AppView =
  | 'dashboard'
  | 'session'
  | 'planner'
  | 'flashcards'
  | 'library'
  | 'errors'
  | 'audio'
  | 'progress'
  | 'settings';

export type StudyPlanGoal = 'memorize' | 'review';
export type StudyPlanScopeType = 'full_quran' | 'juz' | 'juz_range' | 'surah' | 'page_range';
export type StudyPlanDirection = 'forward' | 'reverse';

export interface StudyPlanSurahSegment {
  surahNumber: number;
  startVerse: number;
  endVerse: number;
  verseCount: number;
}

export interface StudyPlanDay {
  dayNumber: number;
  scheduledDate: string; // YYYY-MM-DD local date
  startPage: number;
  endPage: number;
  pageCount: number;
  verseCount: number;
  estimatedMinutes: number;
  segments: StudyPlanSurahSegment[];
  completedAt: string | null;
}

export interface StudyPlan {
  id: string;
  title: string;
  goal: StudyPlanGoal;
  scopeType: StudyPlanScopeType;
  startJuz?: number;
  endJuz?: number;
  surahNumber?: number;
  startPage: number;
  endPage: number;
  direction: StudyPlanDirection;
  totalDays: number;
  totalPages: number;
  totalVerses: number;
  pagesPerDay: number;
  versesPerDay: number;
  minutesPerPage: number;
  dailyMinutes: number;
  startDate: string;
  endDate: string;
  days: StudyPlanDay[];
  createdAt: string;
  updatedAt: string;
}

export type SessionPhaseId = 'warmup' | 'active_recall' | 'error_review' | 'recitation';

// ── Section 13: Required Structured Data Models ─────────────────────────────

export interface User {
  id: string;
  name: string;
  dailyGoalMinutes: number; // default 30
  createdAt: string; // ISO string
  onboardingCompleted: boolean;
  isDemoMode?: boolean;
}

export interface MemorizedPassage {
  id: string;
  surahNumber: number;
  startVerse: number;
  endVerse: number;
  memorizationStatus: MemorizationStatus;
  confidenceLevel: number; // 1..5
  lastReviewedAt: string | null; // ISO string or null
  createdAt: string;
  updatedAt: string;
}

export interface Flashcard {
  id: string;
  surahNumber: number;
  verseNumber: number;
  endVerseNumber?: number; // for full_passage
  compareSurahNumber?: number; // for similar_verses
  compareVerseNumber?: number; // for similar_verses
  cardType: CardType;
  difficulty: number; // 1 (easy) .. 5 (hard)
  easeFactor: number; // SM-2 inspired ease factor (default 2.2)
  intervalDays: number; // transparent current interval in days
  streak: number; // consecutive successful recalls
  nextReviewAt: string; // ISO string
  lastReviewedAt: string | null;
  reviewCount: number;
  mistakeCount: number;
  personalNote?: string;
}

export interface ReviewSession {
  id: string;
  date: string; // YYYY-MM-DD local date
  startedAt: string; // ISO
  completedAt: string | null;
  durationMinutes: number;
  targetMinutes: number;
  cardsReviewed: number;
  correctResponses: number;
  difficultResponses: number;
  missedResponses: number;
  recitationCompleted: boolean;
  recitationPassage?: {
    surahNumber: number;
    startVerse: number;
    endVerse: number;
  };
  surahsTouched: number[];
  isDemo?: boolean;
}

export interface MistakeHistoryEntry {
  timestamp: string;
  action: 'mistake_logged' | 'reviewed_hard' | 'reviewed_correct' | 'note_updated';
  summary: string;
}

export interface ErrorNote {
  id: string;
  surahNumber: number;
  verseNumber: number;
  compareSurahNumber?: number;
  compareVerseNumber?: number;
  category: ErrorCategory;
  note: string;
  mistakeCount: number;
  resolved: boolean;
  history: MistakeHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

// ── Supporting App Models ───────────────────────────────────────────────────

export interface Bookmark {
  id: string;
  surahNumber: number;
  verseNumber: number;
  label?: string;
  createdAt: string;
}

export interface UserSettings {
  id: 'default';
  preferredReciterId: string;
  playbackSpeed: number; // 0.75 | 1 | 1.25 | 1.5 | 1.75 | 2
  theme: ThemePreference;
  colorTheme?: ColorThemeId;
  reminderEnabled: boolean;
  reminderTime: string; // HH:mm e.g. "06:30"
  quranFontSize: 'normal' | 'large' | 'xlarge';
  listenBeforeRecallDefault: boolean;
  tajweedMode: boolean; // true = color-coded verified Tajweed; false = plain Uthmani text
  updatedAt: string;
}

export interface SavedSessionProgress {
  id: 'active';
  sessionId: string;
  startedAt: string;
  date: string;
  targetMinutes: number;
  currentPhase: SessionPhaseId;
  elapsedSeconds: number;
  phaseDurationsMinutes: Record<SessionPhaseId, number>;
  warmupQueueIds: string[];
  activeRecallQueueIds: string[];
  errorReviewQueueIds: string[];
  completedWarmupIds: string[];
  completedActiveRecallIds: string[];
  completedErrorReviewIds: string[];
  missedInSessionCardIds: string[];
  recitationPassage: {
    surahNumber: number;
    startVerse: number;
    endVerse: number;
  } | null;
  recitationCompleted: boolean;
  cardsReviewed: number;
  correctResponses: number;
  difficultResponses: number;
  missedResponses: number;
  surahsTouched: number[];
  updatedAt: string;
}

// ── Verified Tanzil Quran Dataset Types ─────────────────────────────────────

export interface QuranSourceMetadata {
  sourceName: string;
  sourceUrl: string;
  updatesUrl: string;
  edition: string;
  editionId: string;
  license: string;
  licenseUrl: string;
  copyright: string;
  termsSummary: string;
  totalSurahs: number;
  totalVerses: number;
  rawXmlSha256: string;
  canonicalVersesSha256: string;
  compiledAt: string;
}

export interface SurahMeta {
  number: number;
  ayahCount: number;
  startGlobalIndex: number;
  nameArabic: string;
  nameTransliteration: string;
  nameEnglish: string;
  revelationType: 'Meccan' | 'Medinan';
  revelationOrder: number;
  rukus: number;
  bismillah: string | null;
  juzNumbers: number[];
}

export interface JuzRange {
  index: number;
  startSurah: number;
  startAyah: number;
  endSurah: number;
  endAyah: number;
}

export interface SajdaRef {
  index: number;
  surah: number;
  ayah: number;
  type: 'recommended' | 'obligatory';
}

export interface QuranMetaDataset {
  source: QuranSourceMetadata;
  surahs: SurahMeta[];
  juzs: JuzRange[];
  sajdas: SajdaRef[];
}

export interface QuranVerse {
  number: number;
  globalNumber: number;
  text: string; // Verbatim untouched Tanzil Uthmani text
  juz: number;
  page: number;
  sajdah?: 'recommended' | 'obligatory';
}

export interface SurahText {
  number: number;
  bismillah: string | null;
  verses: QuranVerse[];
}

export interface QuranUthmaniDataset {
  source: QuranSourceMetadata;
  surahs: SurahText[];
}

export interface QuranSearchDataset {
  source: {
    sourceName: string;
    sourceUrl: string;
    edition: string;
    license: string;
    copyright: string;
  };
  surahs: Array<{
    number: number;
    verses: string[];
  }>;
}

export interface QuranTajweedDataset {
  source: {
    sourceName: string;
    sourceUrl: string;
    edition: string;
    editionId: string;
    totalSurahs: number;
    totalVerses: number;
    ruleClasses: string[];
    rawSha256: string;
    canonicalSha256: string;
    compiledAt: string;
  };
  surahs: Array<{
    number: number;
    verses: string[];
  }>;
}

export interface QuranTafsirDataset {
  source: {
    id: string;
    nameArabic: string;
    publisherArabic: string;
    sourceName: string;
    sourceUrl: string;
    totalSurahs: number;
    totalVerses: number;
    rawSha256: string;
    compiledAt: string;
  };
  surahs: Array<{
    number: number;
    verses: string[];
  }>;
}

export interface AudioReciter {
  id: string;
  nameArabic: string;
  styleArabic: string;
  bitrate: string;
  granularity: 'ayah' | 'timed_surah' | 'surah';
  sourceName: string;
  sourceUrl: string;
  baseUrl: string;
  timingsPath?: string;
}

export interface BackupPayload {
  schemaVersion: 1;
  app: 'WIRD';
  exportedAt: string;
  quranEditionId: string;
  user: User | null;
  settings: UserSettings | null;
  passages: MemorizedPassage[];
  flashcards: Flashcard[];
  sessions: ReviewSession[];
  errorNotes: ErrorNote[];
  bookmarks: Bookmark[];
  studyPlans?: StudyPlan[];
}
