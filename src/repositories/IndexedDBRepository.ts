import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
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
import {
  DEFAULT_USER_SETTINGS,
  type StorageRepository,
  type WirdSnapshot,
} from './StorageRepository';

interface WirdDBSchema extends DBSchema {
  user: {
    key: string;
    value: User;
  };
  settings: {
    key: string;
    value: UserSettings;
  };
  passages: {
    key: string;
    value: MemorizedPassage;
    indexes: { 'by-surah': number };
  };
  flashcards: {
    key: string;
    value: Flashcard;
    indexes: { 'by-surah': number; 'by-next-review': string };
  };
  sessions: {
    key: string;
    value: ReviewSession;
    indexes: { 'by-date': string };
  };
  errorNotes: {
    key: string;
    value: ErrorNote;
    indexes: { 'by-surah': number };
  };
  bookmarks: {
    key: string;
    value: Bookmark;
    indexes: { 'by-surah': number };
  };
  studyPlans: {
    key: string;
    value: StudyPlan;
  };
  activeSession: {
    key: string;
    value: SavedSessionProgress;
  };
}

const DB_NAME = 'wird-quran-db';
const DB_VERSION = 2;

export class IndexedDBRepository implements StorageRepository {
  public readonly driverName = 'indexeddb' as const;
  private dbPromise: Promise<IDBPDatabase<WirdDBSchema>> | null = null;
  private readonly dbName: string;

  constructor(dbName: string = DB_NAME) {
    this.dbName = dbName;
  }

  private getDB(): Promise<IDBPDatabase<WirdDBSchema>> {
    if (!this.dbPromise) {
      this.dbPromise = openDB<WirdDBSchema>(this.dbName, DB_VERSION, {
        upgrade(db) {
          if (!db.objectStoreNames.contains('user')) {
            db.createObjectStore('user', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('settings')) {
            db.createObjectStore('settings', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('passages')) {
            const store = db.createObjectStore('passages', { keyPath: 'id' });
            store.createIndex('by-surah', 'surahNumber');
          }
          if (!db.objectStoreNames.contains('flashcards')) {
            const store = db.createObjectStore('flashcards', { keyPath: 'id' });
            store.createIndex('by-surah', 'surahNumber');
            store.createIndex('by-next-review', 'nextReviewAt');
          }
          if (!db.objectStoreNames.contains('sessions')) {
            const store = db.createObjectStore('sessions', { keyPath: 'id' });
            store.createIndex('by-date', 'date');
          }
          if (!db.objectStoreNames.contains('errorNotes')) {
            const store = db.createObjectStore('errorNotes', { keyPath: 'id' });
            store.createIndex('by-surah', 'surahNumber');
          }
          if (!db.objectStoreNames.contains('bookmarks')) {
            const store = db.createObjectStore('bookmarks', { keyPath: 'id' });
            store.createIndex('by-surah', 'surahNumber');
          }
          if (!db.objectStoreNames.contains('studyPlans')) {
            db.createObjectStore('studyPlans', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('activeSession')) {
            db.createObjectStore('activeSession', { keyPath: 'id' });
          }
        },
      });
    }
    return this.dbPromise;
  }

  async loadAll(): Promise<WirdSnapshot> {
    const db = await this.getDB();
    const [users, savedSettings, passages, flashcards, sessions, errorNotes, bookmarks, studyPlans, activeSession] =
      await Promise.all([
        db.getAll('user'),
        db.get('settings', 'default'),
        db.getAll('passages'),
        db.getAll('flashcards'),
        db.getAll('sessions'),
        db.getAll('errorNotes'),
        db.getAll('bookmarks'),
        db.getAll('studyPlans'),
        db.get('activeSession', 'active'),
      ]);

    const settings: UserSettings = savedSettings
      ? { ...DEFAULT_USER_SETTINGS, ...savedSettings }
      : { ...DEFAULT_USER_SETTINGS, updatedAt: new Date().toISOString() };

    return {
      user: users[0] ?? null,
      settings,
      passages: passages.sort((a, b) => a.surahNumber - b.surahNumber || a.startVerse - b.startVerse),
      flashcards,
      sessions: sessions.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1)),
      errorNotes: errorNotes.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)),
      bookmarks: bookmarks.sort((a, b) => a.surahNumber - b.surahNumber || a.verseNumber - b.verseNumber),
      studyPlans: studyPlans.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)),
      activeSession: activeSession ?? null,
    };
  }

  async saveUser(user: User): Promise<void> {
    const db = await this.getDB();
    await db.put('user', user);
  }

  async saveSettings(settings: UserSettings): Promise<void> {
    const db = await this.getDB();
    await db.put('settings', { ...settings, id: 'default', updatedAt: new Date().toISOString() });
  }

  async savePassage(passage: MemorizedPassage): Promise<void> {
    const db = await this.getDB();
    await db.put('passages', passage);
  }

  async savePassagesBulk(passages: MemorizedPassage[]): Promise<void> {
    const db = await this.getDB();
    const tx = db.transaction('passages', 'readwrite');
    for (const p of passages) {
      await tx.store.put(p);
    }
    await tx.done;
  }

  async deletePassage(id: string): Promise<void> {
    const db = await this.getDB();
    await db.delete('passages', id);
  }

  async saveFlashcard(card: Flashcard): Promise<void> {
    const db = await this.getDB();
    await db.put('flashcards', card);
  }

  async saveFlashcardsBulk(cards: Flashcard[]): Promise<void> {
    const db = await this.getDB();
    const tx = db.transaction('flashcards', 'readwrite');
    for (const c of cards) {
      await tx.store.put(c);
    }
    await tx.done;
  }

  async deleteFlashcard(id: string): Promise<void> {
    const db = await this.getDB();
    await db.delete('flashcards', id);
  }

  async saveSession(session: ReviewSession): Promise<void> {
    const db = await this.getDB();
    await db.put('sessions', session);
  }

  async saveErrorNote(note: ErrorNote): Promise<void> {
    const db = await this.getDB();
    await db.put('errorNotes', note);
  }

  async deleteErrorNote(id: string): Promise<void> {
    const db = await this.getDB();
    await db.delete('errorNotes', id);
  }

  async saveBookmark(bookmark: Bookmark): Promise<void> {
    const db = await this.getDB();
    await db.put('bookmarks', bookmark);
  }

  async deleteBookmark(id: string): Promise<void> {
    const db = await this.getDB();
    await db.delete('bookmarks', id);
  }

  async saveStudyPlan(plan: StudyPlan): Promise<void> {
    const db = await this.getDB();
    await db.put('studyPlans', plan);
  }

  async deleteStudyPlan(id: string): Promise<void> {
    const db = await this.getDB();
    await db.delete('studyPlans', id);
  }

  async saveActiveSession(progress: SavedSessionProgress | null): Promise<void> {
    const db = await this.getDB();
    if (!progress) {
      await db.delete('activeSession', 'active');
    } else {
      await db.put('activeSession', { ...progress, id: 'active', updatedAt: new Date().toISOString() });
    }
  }

  async exportBackup(quranEditionId: string): Promise<BackupPayload> {
    const snap = await this.loadAll();
    return {
      schemaVersion: 1,
      app: 'WIRD',
      exportedAt: new Date().toISOString(),
      quranEditionId,
      user: snap.user,
      settings: snap.settings,
      passages: snap.passages,
      flashcards: snap.flashcards,
      sessions: snap.sessions,
      errorNotes: snap.errorNotes,
      bookmarks: snap.bookmarks,
      studyPlans: snap.studyPlans,
    };
  }

  async importBackup(payload: BackupPayload): Promise<WirdSnapshot> {
    if (!payload || payload.app !== 'WIRD' || payload.schemaVersion !== 1) {
      throw new Error('ملف النسخة الاحتياطية غير صالح أو لا يطابق صيغة تطبيق وِرد.');
    }

    const db = await this.getDB();
    const stores = [
      'user',
      'settings',
      'passages',
      'flashcards',
      'sessions',
      'errorNotes',
      'bookmarks',
      'studyPlans',
      'activeSession',
    ] as const;

    const tx = db.transaction(stores, 'readwrite');
    for (const s of stores) {
      await tx.objectStore(s).clear();
    }

    if (payload.user) await tx.objectStore('user').put(payload.user);
    if (payload.settings) {
      await tx.objectStore('settings').put({ ...DEFAULT_USER_SETTINGS, ...payload.settings, id: 'default' });
    }
    for (const p of payload.passages ?? []) await tx.objectStore('passages').put(p);
    for (const c of payload.flashcards ?? []) await tx.objectStore('flashcards').put(c);
    for (const s of payload.sessions ?? []) await tx.objectStore('sessions').put(s);
    for (const n of payload.errorNotes ?? []) await tx.objectStore('errorNotes').put(n);
    for (const b of payload.bookmarks ?? []) await tx.objectStore('bookmarks').put(b);
    for (const pl of payload.studyPlans ?? []) await tx.objectStore('studyPlans').put(pl);

    await tx.done;
    return this.loadAll();
  }

  async clearAll(): Promise<void> {
    const db = await this.getDB();
    const stores = [
      'user',
      'settings',
      'passages',
      'flashcards',
      'sessions',
      'errorNotes',
      'bookmarks',
      'studyPlans',
      'activeSession',
    ] as const;
    const tx = db.transaction(stores, 'readwrite');
    for (const s of stores) {
      await tx.objectStore(s).clear();
    }
    await tx.done;
  }
}
