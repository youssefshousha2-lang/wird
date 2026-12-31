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
  UserSettings,
} from '../types/models';

export interface WirdSnapshot {
  user: User | null;
  settings: UserSettings;
  passages: MemorizedPassage[];
  flashcards: Flashcard[];
  sessions: ReviewSession[];
  errorNotes: ErrorNote[];
  bookmarks: Bookmark[];
  studyPlans: StudyPlan[];
  activeSession: SavedSessionProgress | null;
}

/**
 * StorageRepository abstraction decouples all UI & domain logic from the underlying persistence.
 * - Current active driver: IndexedDBRepository (local-first, zero-latency, offline-capable).
 * - Prepared future driver: SupabaseRepository (user auth + Row-Level Security cloud sync).
 */
export interface StorageRepository {
  readonly driverName: 'indexeddb' | 'supabase';

  loadAll(): Promise<WirdSnapshot>;

  saveUser(user: User): Promise<void>;
  saveSettings(settings: UserSettings): Promise<void>;

  savePassage(passage: MemorizedPassage): Promise<void>;
  savePassagesBulk(passages: MemorizedPassage[]): Promise<void>;
  deletePassage(id: string): Promise<void>;

  saveFlashcard(card: Flashcard): Promise<void>;
  saveFlashcardsBulk(cards: Flashcard[]): Promise<void>;
  deleteFlashcard(id: string): Promise<void>;

  saveSession(session: ReviewSession): Promise<void>;

  saveErrorNote(note: ErrorNote): Promise<void>;
  deleteErrorNote(id: string): Promise<void>;

  saveBookmark(bookmark: Bookmark): Promise<void>;
  deleteBookmark(id: string): Promise<void>;

  saveStudyPlan(plan: StudyPlan): Promise<void>;
  deleteStudyPlan(id: string): Promise<void>;

  saveActiveSession(progress: SavedSessionProgress | null): Promise<void>;

  exportBackup(quranEditionId: string): Promise<BackupPayload>;
  importBackup(payload: BackupPayload): Promise<WirdSnapshot>;
  clearAll(): Promise<void>;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  id: 'default',
  preferredReciterId: 'husary',
  playbackSpeed: 1,
  theme: 'light',
  colorTheme: 'emerald',
  reminderEnabled: false,
  reminderTime: '06:30',
  quranFontSize: 'large',
  listenBeforeRecallDefault: false,
  tajweedMode: false,
  updatedAt: new Date(0).toISOString(),
};
