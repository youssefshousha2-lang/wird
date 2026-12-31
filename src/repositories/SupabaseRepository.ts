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
import type { StorageRepository, WirdSnapshot } from './StorageRepository';

export interface SupabaseConnectionConfig {
  url: string;
  anonKey: string;
}

export interface AuthSessionSummary {
  isAuthenticated: boolean;
  provider: 'local' | 'supabase';
  email?: string;
  userId?: string;
}

/**
 * Future Supabase Integration Adapter (Ready for @supabase/supabase-js)
 *
 * When cloud sync & authentication are enabled:
 *   1. Apply `supabase/schema.sql` to your Supabase project (includes RLS policies).
 *   2. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in `.env`.
 *   3. Install `@supabase/supabase-js` and wire this adapter in `WirdContext`.
 *
 * Every table mirrors `src/types/models.ts` 1-to-1 with `user_id` foreign keys to `auth.users(id)`.
 */
export class SupabaseRepository implements StorageRepository {
  public readonly driverName = 'supabase' as const;
  private readonly config: SupabaseConnectionConfig;

  constructor(config: SupabaseConnectionConfig) {
    this.config = config;
  }

  public isConfigured(): boolean {
    return Boolean(this.config.url && this.config.anonKey);
  }

  private notEnabledError(): never {
    throw new Error(
      'مزامنة Supabase مهيأة معمارياً ولم تُفعّل بعد. يعمل التطبيق حالياً بالتخزين المحلي الآمن (IndexedDB).'
    );
  }

  loadAll(): Promise<WirdSnapshot> {
    this.notEnabledError();
  }
  saveUser(_user: User): Promise<void> {
    this.notEnabledError();
  }
  saveSettings(_settings: UserSettings): Promise<void> {
    this.notEnabledError();
  }
  savePassage(_passage: MemorizedPassage): Promise<void> {
    this.notEnabledError();
  }
  savePassagesBulk(_passages: MemorizedPassage[]): Promise<void> {
    this.notEnabledError();
  }
  deletePassage(_id: string): Promise<void> {
    this.notEnabledError();
  }
  saveFlashcard(_card: Flashcard): Promise<void> {
    this.notEnabledError();
  }
  saveFlashcardsBulk(_cards: Flashcard[]): Promise<void> {
    this.notEnabledError();
  }
  deleteFlashcard(_id: string): Promise<void> {
    this.notEnabledError();
  }
  saveSession(_session: ReviewSession): Promise<void> {
    this.notEnabledError();
  }
  saveErrorNote(_note: ErrorNote): Promise<void> {
    this.notEnabledError();
  }
  deleteErrorNote(_id: string): Promise<void> {
    this.notEnabledError();
  }
  saveBookmark(_bookmark: Bookmark): Promise<void> {
    this.notEnabledError();
  }
  deleteBookmark(_id: string): Promise<void> {
    this.notEnabledError();
  }
  saveStudyPlan(_plan: StudyPlan): Promise<void> {
    this.notEnabledError();
  }
  deleteStudyPlan(_id: string): Promise<void> {
    this.notEnabledError();
  }
  saveActiveSession(_progress: SavedSessionProgress | null): Promise<void> {
    this.notEnabledError();
  }
  exportBackup(_quranEditionId: string): Promise<BackupPayload> {
    this.notEnabledError();
  }
  importBackup(_payload: BackupPayload): Promise<WirdSnapshot> {
    this.notEnabledError();
  }
  clearAll(): Promise<void> {
    this.notEnabledError();
  }
}

export function getSupabaseEnvStatus(): {
  configured: boolean;
  hasUrl: boolean;
  hasAnonKey: boolean;
} {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return {
    configured: Boolean(url && key),
    hasUrl: Boolean(url),
    hasAnonKey: Boolean(key),
  };
}
