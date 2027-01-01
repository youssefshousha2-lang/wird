import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createLabeledDemoBackup } from '../data/demoData';
import { getColorThemeOption } from '../data/colorThemes';
import { IndexedDBRepository } from '../repositories/IndexedDBRepository';
import { DEFAULT_USER_SETTINGS, type StorageRepository } from '../repositories/StorageRepository';
import {
  getLocalDateKey,
  loadQuranMeta,
  loadQuranTafsirMuyassar,
  loadQuranTajweed,
  loadQuranUthmani,
} from '../services/quranService';
import {
  buildDailySessionPlan,
  calculateStreak,
  evaluateFlashcardReview,
  rescheduleFlashcard,
  syncFlashcardsForPassages,
  type DailySessionPlan,
  type SRSUpdateResult,
} from '../services/srsEngine';
import type {
  AppView,
  BackupPayload,
  Bookmark,
  CardType,
  ErrorCategory,
  ErrorNote,
  Flashcard,
  MemorizationStatus,
  MemorizedPassage,
  QuranMetaDataset,
  QuranTafsirDataset,
  QuranTajweedDataset,
  QuranUthmaniDataset,
  RecallRating,
  ReviewSession,
  SavedSessionProgress,
  StudyPlan,
  User,
  UserSettings,
} from '../types/models';

export interface LibraryNavigationTarget {
  surahNumber: number;
  verseNumber?: number;
  listenStartVerse?: number;
  listenEndVerse?: number;
  openListenPanel?: boolean;
}

export interface AudioNavigationTarget {
  surahNumber: number;
  startVerse: number;
  endVerse: number;
  mode: 'recite_test' | 'listen';
}

interface WirdContextValue {
  // Loading & Quran Datasets
  isLoading: boolean;
  loadError: string | null;
  quranMeta: QuranMetaDataset | null;
  quranUthmani: QuranUthmaniDataset | null;
  quranTajweed: QuranTajweedDataset | null;
  tajweedLoading: boolean;
  quranTafsir: QuranTafsirDataset | null;

  // Navigation
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  libraryTarget: LibraryNavigationTarget | null;
  openInLibrary: (surahNumber: number, verseNumber?: number) => void;
  setLibrarySelection: (surahNumber: number, verseNumber?: number) => void;
  audioTarget: AudioNavigationTarget;
  setAudioSelection: (next: Partial<AudioNavigationTarget>) => void;
  openInAudio: (
    surahNumber: number,
    startVerse: number,
    endVerse?: number,
    mode?: 'recite_test' | 'listen'
  ) => void;
  flashcardFilterPreset: 'all' | 'due' | 'weak' | CardType;
  openFlashcardsWithFilter: (preset: 'all' | 'due' | 'weak' | CardType) => void;

  // Persistent State
  user: User | null;
  settings: UserSettings;
  passages: MemorizedPassage[];
  flashcards: Flashcard[];
  sessions: ReviewSession[];
  errorNotes: ErrorNote[];
  bookmarks: Bookmark[];
  studyPlans: StudyPlan[];
  activeSession: SavedSessionProgress | null;
  lastSavedAt: string | null;

  // Computed Summaries
  dailyPlan: DailySessionPlan | null;
  streakDays: number;
  todayMinutesCompleted: number;
  memorizedStats: {
    surahsCount: number;
    versesCount: number;
    totalQuranVerses: number;
  };

  // Actions
  completeOnboarding: (payload: {
    name: string;
    dailyGoalMinutes: number;
    initialPassages: Array<{
      surahNumber: number;
      startVerse: number;
      endVerse: number;
      memorizationStatus: MemorizationStatus;
    }>;
    startSessionImmediately: boolean;
  }) => Promise<void>;
  loadDemoData: () => Promise<void>;
  updateUserProfile: (patch: Partial<Pick<User, 'name' | 'dailyGoalMinutes'>>) => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;

  upsertPassage: (input: {
    id?: string;
    surahNumber: number;
    startVerse: number;
    endVerse: number;
    memorizationStatus: MemorizationStatus;
    confidenceLevel?: number;
  }) => Promise<void>;
  removePassage: (id: string) => Promise<void>;

  rateFlashcard: (
    cardId: string,
    rating: RecallRating,
    personalNote?: string
  ) => Promise<SRSUpdateResult | null>;
  updateFlashcardNote: (cardId: string, note: string) => Promise<void>;
  manualRescheduleCard: (cardId: string, nextReviewDateIso: string) => Promise<void>;
  createCustomFlashcard: (input: {
    surahNumber: number;
    verseNumber: number;
    endVerseNumber?: number;
    compareSurahNumber?: number;
    compareVerseNumber?: number;
    cardType: CardType;
    personalNote?: string;
  }) => Promise<Flashcard>;
  createPageFlashcardsBundle: (input: {
    surahNumber: number;
    pageNumber: number;
    startVerse: number;
    endVerse: number;
    includeVerseCards: boolean;
    markPageAsMemorized: boolean;
  }) => Promise<Flashcard[]>;

  saveActiveSessionProgress: (progress: SavedSessionProgress | null) => Promise<void>;
  finishReviewSession: (session: ReviewSession) => Promise<void>;

  addOrIncrementErrorNote: (input: {
    surahNumber: number;
    verseNumber: number;
    compareSurahNumber?: number;
    compareVerseNumber?: number;
    category: ErrorCategory;
    note: string;
    summary?: string;
  }) => Promise<ErrorNote>;
  updateErrorNote: (note: ErrorNote) => Promise<void>;
  removeErrorNote: (id: string) => Promise<void>;

  toggleBookmark: (surahNumber: number, verseNumber: number, label?: string) => Promise<void>;

  saveStudyPlan: (plan: StudyPlan, syncDailyGoal?: boolean) => Promise<void>;
  toggleStudyPlanDay: (planId: string, dayNumber: number) => Promise<void>;
  deleteStudyPlan: (id: string) => Promise<void>;

  exportDataBackup: () => Promise<BackupPayload>;
  importDataBackup: (payload: BackupPayload) => Promise<void>;
  resetAllData: () => Promise<void>;
}

const WirdContext = createContext<WirdContextValue | null>(null);

const defaultRepository: StorageRepository = new IndexedDBRepository();

function applyThemeToDocument(
  theme: UserSettings['theme'],
  colorTheme: UserSettings['colorTheme'] = 'emerald'
) {
  const root = document.documentElement;
  const activeColor = colorTheme ?? 'emerald';
  try {
    localStorage.setItem('wird-theme', theme);
    localStorage.setItem('wird-color-theme', activeColor);
  } catch {
    // ignore storage errors
  }
  root.setAttribute('data-color-theme', activeColor);

  const shouldDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  if (shouldDark) root.classList.add('dark');
  else root.classList.remove('dark');

  // Keep iPhone Safari / PWA status bar color synced with active color theme + light/dark mode
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    const opt = getColorThemeOption(activeColor);
    themeMeta.setAttribute('content', shouldDark ? opt.metaBgDark : opt.metaBgLight);
  }
}

function loadSavedAudioSelection(): AudioNavigationTarget {
  try {
    const raw = localStorage.getItem('wird-audio-selection');
    if (raw) {
      const p = JSON.parse(raw) as Partial<AudioNavigationTarget>;
      if (p.surahNumber && p.surahNumber >= 1 && p.surahNumber <= 114) {
        return {
          surahNumber: p.surahNumber,
          startVerse: Math.max(1, p.startVerse ?? 1),
          endVerse: Math.max(1, p.endVerse ?? 12),
          mode: p.mode === 'listen' ? 'listen' : 'recite_test',
        };
      }
    }
  } catch {
    // ignore
  }
  return { surahNumber: 67, startVerse: 1, endVerse: 12, mode: 'recite_test' };
}

function loadSavedLibrarySelection(): LibraryNavigationTarget {
  try {
    const raw = localStorage.getItem('wird-library-surah');
    const n = Number(raw);
    if (n >= 1 && n <= 114) return { surahNumber: n };
  } catch {
    // ignore
  }
  return { surahNumber: 1 };
}

export const WirdProvider: React.FC<{
  children: React.ReactNode;
  repository?: StorageRepository;
}> = ({ children, repository = defaultRepository }) => {
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [quranMeta, setQuranMeta] = useState<QuranMetaDataset | null>(null);
  const [quranUthmani, setQuranUthmani] = useState<QuranUthmaniDataset | null>(null);
  const [quranTajweed, setQuranTajweed] = useState<QuranTajweedDataset | null>(null);
  const [tajweedLoading, setTajweedLoading] = useState(false);
  const [quranTafsir, setQuranTafsir] = useState<QuranTafsirDataset | null>(null);

  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [libraryTarget, setLibraryTarget] = useState<LibraryNavigationTarget>(() =>
    loadSavedLibrarySelection()
  );
  const [audioTarget, setAudioTarget] = useState<AudioNavigationTarget>(() =>
    loadSavedAudioSelection()
  );
  const [flashcardFilterPreset, setFlashcardFilterPreset] = useState<
    'all' | 'due' | 'weak' | CardType
  >('due');

  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const [passages, setPassages] = useState<MemorizedPassage[]>([]);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [sessions, setSessions] = useState<ReviewSession[]>([]);
  const [errorNotes, setErrorNotes] = useState<ErrorNote[]>([]);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [studyPlans, setStudyPlans] = useState<StudyPlan[]>([]);
  const [activeSession, setActiveSession] = useState<SavedSessionProgress | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const touchSaved = useCallback(() => setLastSavedAt(new Date().toISOString()), []);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const [meta, uthmani, snapshot] = await Promise.all([
          loadQuranMeta(),
          loadQuranUthmani(),
          repository.loadAll(),
        ]);
        if (cancelled) return;
        setQuranMeta(meta);
        setQuranUthmani(uthmani);
        setUser(snapshot.user);
        setSettings(snapshot.settings);
        setPassages(snapshot.passages);
        setFlashcards(snapshot.flashcards);
        setSessions(snapshot.sessions);
        setErrorNotes(snapshot.errorNotes);
        setBookmarks(snapshot.bookmarks);
        setStudyPlans(snapshot.studyPlans);
        setActiveSession(snapshot.activeSession);
        applyThemeToDocument(snapshot.settings.theme, snapshot.settings.colorTheme);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'حدث خطأ أثناء تحميل بيانات المصحف.');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    boot();
    return () => {
      cancelled = true;
    };
  }, [repository]);

  useEffect(() => {
    applyThemeToDocument(settings.theme, settings.colorTheme);
  }, [settings.theme, settings.colorTheme]);

  // Prefetch verified Tajweed dataset in background right after boot so toggling Tajweed in any view/flashcard is instant!
  useEffect(() => {
    if (isLoading || quranTajweed) return;
    let cancelled = false;
    if (settings.tajweedMode) setTajweedLoading(true);
    loadQuranTajweed()
      .then((data) => {
        if (!cancelled) setQuranTajweed(data);
      })
      .catch(() => {
        // Fallback smoothly to plain Uthmani text if offline before first cache
      })
      .finally(() => {
        if (!cancelled) setTajweedLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isLoading, quranTajweed, settings.tajweedMode]);

  // Prefetch verified Tafsir Al-Muyassar in background so Tafsir opens instantaneously offline
  useEffect(() => {
    if (isLoading || quranTafsir) return;
    let cancelled = false;
    loadQuranTafsirMuyassar()
      .then((data) => {
        if (!cancelled) setQuranTafsir(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isLoading, quranTafsir]);

  const setLibrarySelection = useCallback((surahNumber: number, verseNumber?: number) => {
    setLibraryTarget({ surahNumber, verseNumber });
    try {
      localStorage.setItem('wird-library-surah', String(surahNumber));
    } catch {
      // ignore
    }
  }, []);

  const openInLibrary = useCallback(
    (surahNumber: number, verseNumber?: number) => {
      setLibrarySelection(surahNumber, verseNumber);
      setActiveView('library');
    },
    [setLibrarySelection]
  );

  const setAudioSelection = useCallback((patch: Partial<AudioNavigationTarget>) => {
    setAudioTarget((prev) => {
      const next: AudioNavigationTarget = {
        surahNumber: patch.surahNumber ?? prev.surahNumber,
        startVerse: patch.startVerse ?? prev.startVerse,
        endVerse: patch.endVerse ?? prev.endVerse,
        mode: patch.mode ?? prev.mode,
      };
      try {
        localStorage.setItem('wird-audio-selection', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const openInAudio = useCallback(
    (
      surahNumber: number,
      startVerse: number,
      endVerse?: number,
      mode: 'recite_test' | 'listen' = 'recite_test'
    ) => {
      if (mode === 'listen') {
        setLibraryTarget({
          surahNumber,
          verseNumber: startVerse,
          listenStartVerse: startVerse,
          listenEndVerse: endVerse ?? startVerse,
          openListenPanel: true,
        });
        try {
          localStorage.setItem('wird-library-surah', String(surahNumber));
        } catch {
          // ignore
        }
        setActiveView('library');
        return;
      }
      setAudioSelection({
        surahNumber,
        startVerse,
        endVerse: endVerse ?? startVerse,
        mode: 'recite_test',
      });
      setActiveView('audio');
    },
    [setAudioSelection]
  );

  const openFlashcardsWithFilter = useCallback((preset: 'all' | 'due' | 'weak' | CardType) => {
    setFlashcardFilterPreset(preset);
    setActiveView('flashcards');
  }, []);

  const completeOnboarding = useCallback(
    async (payload: {
      name: string;
      dailyGoalMinutes: number;
      initialPassages: Array<{
        surahNumber: number;
        startVerse: number;
        endVerse: number;
        memorizationStatus: MemorizationStatus;
      }>;
      startSessionImmediately: boolean;
    }) => {
      if (!quranMeta) return;
      const now = new Date();
      const nowIso = now.toISOString();
      const newUser: User = {
        id: 'local-user-1',
        name: payload.name.trim() || 'حافظ القرآن',
        dailyGoalMinutes: Math.max(10, Math.min(120, payload.dailyGoalMinutes || 30)),
        createdAt: nowIso,
        onboardingCompleted: true,
        isDemoMode: false,
      };

      const newPassages: MemorizedPassage[] = payload.initialPassages.map((p) => ({
        id: `passage-${p.surahNumber}-${p.startVerse}-${p.endVerse}`,
        surahNumber: p.surahNumber,
        startVerse: p.startVerse,
        endVerse: p.endVerse,
        memorizationStatus: p.memorizationStatus,
        confidenceLevel: p.memorizationStatus === 'memorized' ? 4 : 2,
        lastReviewedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      }));

      const generatedCards = syncFlashcardsForPassages(newPassages, [], quranMeta, now);

      await repository.clearAll();
      await repository.saveUser(newUser);
      await repository.saveSettings(settings);
      if (newPassages.length > 0) await repository.savePassagesBulk(newPassages);
      if (generatedCards.length > 0) await repository.saveFlashcardsBulk(generatedCards);

      setUser(newUser);
      setPassages(newPassages);
      setFlashcards(generatedCards);
      setSessions([]);
      setErrorNotes([]);
      setBookmarks([]);
      setStudyPlans([]);
      setActiveSession(null);
      touchSaved();
      setActiveView(payload.startSessionImmediately && generatedCards.length > 0 ? 'session' : 'dashboard');
    },
    [quranMeta, repository, settings, touchSaved]
  );

  const loadDemoData = useCallback(async () => {
    if (!quranMeta) return;
    const demoBackup = createLabeledDemoBackup(quranMeta, new Date());
    const snap = await repository.importBackup(demoBackup);
    setUser(snap.user);
    setSettings(snap.settings);
    setPassages(snap.passages);
    setFlashcards(snap.flashcards);
    setSessions(snap.sessions);
    setErrorNotes(snap.errorNotes);
    setBookmarks(snap.bookmarks);
    setStudyPlans(snap.studyPlans);
    setActiveSession(null);
    touchSaved();
    setActiveView('dashboard');
  }, [quranMeta, repository, touchSaved]);

  const updateUserProfile = useCallback(
    async (patch: Partial<Pick<User, 'name' | 'dailyGoalMinutes'>>) => {
      if (!user) return;
      const updated: User = { ...user, ...patch };
      await repository.saveUser(updated);
      setUser(updated);
      touchSaved();
    },
    [repository, touchSaved, user]
  );

  const updateSettings = useCallback(
    async (patch: Partial<UserSettings>) => {
      const updated: UserSettings = {
        ...settings,
        ...patch,
        id: 'default',
        updatedAt: new Date().toISOString(),
      };
      await repository.saveSettings(updated);
      setSettings(updated);
      touchSaved();
    },
    [repository, settings, touchSaved]
  );

  const upsertPassage = useCallback(
    async (input: {
      id?: string;
      surahNumber: number;
      startVerse: number;
      endVerse: number;
      memorizationStatus: MemorizationStatus;
      confidenceLevel?: number;
    }) => {
      if (!quranMeta) return;
      const now = new Date();
      const nowIso = now.toISOString();
      const existing = passages.find(
        (p) =>
          (input.id && p.id === input.id) ||
          (p.surahNumber === input.surahNumber &&
            p.startVerse === input.startVerse &&
            p.endVerse === input.endVerse)
      );

      let nextPassages: MemorizedPassage[];
      if (input.memorizationStatus === 'not_memorized' && existing) {
        await repository.deletePassage(existing.id);
        nextPassages = passages.filter((p) => p.id !== existing.id);
      } else {
        const passage: MemorizedPassage = {
          id: existing?.id ?? `passage-${input.surahNumber}-${input.startVerse}-${input.endVerse}-${Date.now()}`,
          surahNumber: input.surahNumber,
          startVerse: input.startVerse,
          endVerse: input.endVerse,
          memorizationStatus: input.memorizationStatus,
          confidenceLevel:
            input.confidenceLevel ??
            existing?.confidenceLevel ??
            (input.memorizationStatus === 'memorized' ? 4 : 2),
          lastReviewedAt: existing?.lastReviewedAt ?? null,
          createdAt: existing?.createdAt ?? nowIso,
          updatedAt: nowIso,
        };
        await repository.savePassage(passage);
        nextPassages = existing
          ? passages.map((p) => (p.id === existing.id ? passage : p))
          : [...passages, passage].sort(
              (a, b) => a.surahNumber - b.surahNumber || a.startVerse - b.startVerse
            );
      }

      const syncedCards = syncFlashcardsForPassages(nextPassages, flashcards, quranMeta, now);
      await repository.saveFlashcardsBulk(syncedCards);

      setPassages(nextPassages);
      setFlashcards(syncedCards);
      touchSaved();
    },
    [flashcards, passages, quranMeta, repository, touchSaved]
  );

  const removePassage = useCallback(
    async (id: string) => {
      await repository.deletePassage(id);
      const nextPassages = passages.filter((p) => p.id !== id);
      setPassages(nextPassages);
      touchSaved();
    },
    [passages, repository, touchSaved]
  );

  const rateFlashcard = useCallback(
    async (
      cardId: string,
      rating: RecallRating,
      personalNote?: string
    ): Promise<SRSUpdateResult | null> => {
      const card = flashcards.find((c) => c.id === cardId);
      if (!card) return null;
      const now = new Date();
      const result = evaluateFlashcardReview(card, rating, now);
      const finalCard: Flashcard =
        personalNote !== undefined
          ? { ...result.updatedCard, personalNote }
          : result.updatedCard;

      await repository.saveFlashcard(finalCard);
      setFlashcards((prev) => prev.map((c) => (c.id === cardId ? finalCard : c)));

      // Also update matching passage lastReviewedAt cleanly
      const matchingPassage = passages.find(
        (p) =>
          p.surahNumber === card.surahNumber &&
          card.verseNumber >= p.startVerse &&
          card.verseNumber <= p.endVerse
      );
      if (matchingPassage) {
        const updatedPassage: MemorizedPassage = {
          ...matchingPassage,
          lastReviewedAt: now.toISOString(),
          updatedAt: now.toISOString(),
          confidenceLevel:
            rating === 'easy'
              ? Math.min(5, matchingPassage.confidenceLevel + (matchingPassage.confidenceLevel < 4 ? 1 : 0))
              : rating === 'again'
              ? Math.max(1, matchingPassage.confidenceLevel - 1)
              : matchingPassage.confidenceLevel,
        };
        await repository.savePassage(updatedPassage);
        setPassages((prev) =>
          prev.map((p) => (p.id === updatedPassage.id ? updatedPassage : p))
        );
      }

      touchSaved();
      return { ...result, updatedCard: finalCard };
    },
    [flashcards, passages, repository, touchSaved]
  );

  const updateFlashcardNote = useCallback(
    async (cardId: string, note: string) => {
      const card = flashcards.find((c) => c.id === cardId);
      if (!card) return;
      const updated: Flashcard = { ...card, personalNote: note };
      await repository.saveFlashcard(updated);
      setFlashcards((prev) => prev.map((c) => (c.id === cardId ? updated : c)));
      touchSaved();
    },
    [flashcards, repository, touchSaved]
  );

  const manualRescheduleCard = useCallback(
    async (cardId: string, nextReviewDateIso: string) => {
      const card = flashcards.find((c) => c.id === cardId);
      if (!card) return;
      const updated = rescheduleFlashcard(card, nextReviewDateIso, new Date());
      await repository.saveFlashcard(updated);
      setFlashcards((prev) => prev.map((c) => (c.id === cardId ? updated : c)));
      touchSaved();
    },
    [flashcards, repository, touchSaved]
  );

  const createCustomFlashcard = useCallback(
    async (input: {
      surahNumber: number;
      verseNumber: number;
      endVerseNumber?: number;
      compareSurahNumber?: number;
      compareVerseNumber?: number;
      cardType: CardType;
      personalNote?: string;
    }): Promise<Flashcard> => {
      const card: Flashcard = {
        id: `fc-custom-${input.surahNumber}-${input.verseNumber}-${input.cardType}-${Date.now()}`,
        surahNumber: input.surahNumber,
        verseNumber: input.verseNumber,
        endVerseNumber: input.endVerseNumber,
        compareSurahNumber: input.compareSurahNumber,
        compareVerseNumber: input.compareVerseNumber,
        cardType: input.cardType,
        difficulty: 3,
        easeFactor: 2.2,
        intervalDays: 0,
        streak: 0,
        nextReviewAt: new Date().toISOString(),
        lastReviewedAt: null,
        reviewCount: 0,
        mistakeCount: 0,
        personalNote: input.personalNote,
      };
      await repository.saveFlashcard(card);
      setFlashcards((prev) => [card, ...prev]);
      touchSaved();
      return card;
    },
    [repository, touchSaved]
  );

  const createPageFlashcardsBundle = useCallback(
    async (input: {
      surahNumber: number;
      pageNumber: number;
      startVerse: number;
      endVerse: number;
      includeVerseCards: boolean;
      markPageAsMemorized: boolean;
    }): Promise<Flashcard[]> => {
      const now = new Date();
      const nowIso = now.toISOString();
      const surahName = quranMeta?.surahs[input.surahNumber - 1]?.nameArabic ?? '';

      if (input.markPageAsMemorized) {
        await upsertPassage({
          surahNumber: input.surahNumber,
          startVerse: input.startVerse,
          endVerse: input.endVerse,
          memorizationStatus: 'memorized',
          confidenceLevel: 4,
        });
      }

      const created: Flashcard[] = [];
      const pageCardId = `fc-page-${input.pageNumber}-${input.surahNumber}-${input.startVerse}-${input.endVerse}`;
      const existingMap = new Map(flashcards.map((c) => [c.id, c]));

      const fullPageCard: Flashcard = existingMap.get(pageCardId) ?? {
        id: pageCardId,
        surahNumber: input.surahNumber,
        verseNumber: input.startVerse,
        endVerseNumber: input.endVerse,
        cardType: 'full_passage',
        difficulty: 3,
        easeFactor: 2.2,
        intervalDays: 0,
        streak: 0,
        nextReviewAt: nowIso,
        lastReviewedAt: null,
        reviewCount: 0,
        mistakeCount: 0,
        personalNote: `تسميع صفحة ${input.pageNumber} من المصحف — سورة ${surahName} (الآيات ${input.startVerse} إلى ${input.endVerse})`,
      };
      created.push(fullPageCard);

      if (input.includeVerseCards) {
        const types: CardType[] = ['verse_beginning', 'continue_verse', 'next_verse', 'random_recall'];
        const len = input.endVerse - input.startVerse + 1;
        const step = len <= 8 ? 1 : 2;
        let cursor = 0;
        for (let v = input.startVerse; v <= input.endVerse; v += step) {
          let cardType = types[cursor % types.length];
          if (cardType === 'next_verse' && v >= input.endVerse) {
            cardType = 'verse_beginning';
          }
          const cid = `fc-page-${input.pageNumber}-${input.surahNumber}-${v}-${cardType}`;
          const existing = existingMap.get(cid);
          created.push(
            existing ?? {
              id: cid,
              surahNumber: input.surahNumber,
              verseNumber: v,
              cardType,
              difficulty: 3,
              easeFactor: 2.2,
              intervalDays: 0,
              streak: 0,
              nextReviewAt: nowIso,
              lastReviewedAt: null,
              reviewCount: 0,
              mistakeCount: 0,
              personalNote: `صفحة ${input.pageNumber} — سورة ${surahName}`,
            }
          );
          cursor += 1;
        }
      }

      await repository.saveFlashcardsBulk(created);
      setFlashcards((prev) => {
        const createdIds = new Set(created.map((c) => c.id));
        return [...created, ...prev.filter((c) => !createdIds.has(c.id))];
      });
      touchSaved();
      return created;
    },
    [flashcards, quranMeta, repository, touchSaved, upsertPassage]
  );

  const saveActiveSessionProgress = useCallback(
    async (progress: SavedSessionProgress | null) => {
      await repository.saveActiveSession(progress);
      setActiveSession(progress);
      touchSaved();
    },
    [repository, touchSaved]
  );

  const finishReviewSession = useCallback(
    async (session: ReviewSession) => {
      await repository.saveSession(session);
      await repository.saveActiveSession(null);
      setSessions((prev) => [session, ...prev.filter((s) => s.id !== session.id)]);
      setActiveSession(null);

      // Update recitation passage lastReviewedAt if recitation was completed
      if (session.recitationCompleted && session.recitationPassage) {
        const { surahNumber, startVerse } = session.recitationPassage;
        const match = passages.find(
          (p) => p.surahNumber === surahNumber && startVerse >= p.startVerse && startVerse <= p.endVerse
        );
        if (match) {
          const updated: MemorizedPassage = {
            ...match,
            lastReviewedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          await repository.savePassage(updated);
          setPassages((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        }
      }
      touchSaved();
    },
    [passages, repository, touchSaved]
  );

  const addOrIncrementErrorNote = useCallback(
    async (input: {
      surahNumber: number;
      verseNumber: number;
      compareSurahNumber?: number;
      compareVerseNumber?: number;
      category: ErrorCategory;
      note: string;
      summary?: string;
    }): Promise<ErrorNote> => {
      const nowIso = new Date().toISOString();
      const existing = errorNotes.find(
        (n) =>
          n.surahNumber === input.surahNumber &&
          n.verseNumber === input.verseNumber &&
          n.category === input.category
      );

      let saved: ErrorNote;
      if (existing) {
        saved = {
          ...existing,
          note: input.note.trim() || existing.note,
          compareSurahNumber: input.compareSurahNumber ?? existing.compareSurahNumber,
          compareVerseNumber: input.compareVerseNumber ?? existing.compareVerseNumber,
          mistakeCount: existing.mistakeCount + 1,
          resolved: false,
          history: [
            {
              timestamp: nowIso,
              action: 'mistake_logged',
              summary: input.summary ?? 'تكرار خطأ أثناء المراجعة',
            },
            ...existing.history,
          ],
          updatedAt: nowIso,
        };
      } else {
        saved = {
          id: `err-${input.surahNumber}-${input.verseNumber}-${Date.now()}`,
          surahNumber: input.surahNumber,
          verseNumber: input.verseNumber,
          compareSurahNumber: input.compareSurahNumber,
          compareVerseNumber: input.compareVerseNumber,
          category: input.category,
          note: input.note.trim() || 'موضع يحتاج مراجعة وتثبيتاً إضافياً.',
          mistakeCount: 1,
          resolved: false,
          history: [
            {
              timestamp: nowIso,
              action: 'mistake_logged',
              summary: input.summary ?? 'تسجيل موضع جديد في دفتر الأخطاء',
            },
          ],
          createdAt: nowIso,
          updatedAt: nowIso,
        };
      }

      await repository.saveErrorNote(saved);
      setErrorNotes((prev) =>
        existing
          ? prev.map((n) => (n.id === saved.id ? saved : n))
          : [saved, ...prev]
      );
      touchSaved();
      return saved;
    },
    [errorNotes, repository, touchSaved]
  );

  const updateErrorNote = useCallback(
    async (note: ErrorNote) => {
      const updated: ErrorNote = { ...note, updatedAt: new Date().toISOString() };
      await repository.saveErrorNote(updated);
      setErrorNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      touchSaved();
    },
    [repository, touchSaved]
  );

  const removeErrorNote = useCallback(
    async (id: string) => {
      await repository.deleteErrorNote(id);
      setErrorNotes((prev) => prev.filter((n) => n.id !== id));
      touchSaved();
    },
    [repository, touchSaved]
  );

  const toggleBookmark = useCallback(
    async (surahNumber: number, verseNumber: number, label?: string) => {
      const existing = bookmarks.find(
        (b) => b.surahNumber === surahNumber && b.verseNumber === verseNumber
      );
      if (existing) {
        await repository.deleteBookmark(existing.id);
        setBookmarks((prev) => prev.filter((b) => b.id !== existing.id));
      } else {
        const bm: Bookmark = {
          id: `bm-${surahNumber}-${verseNumber}`,
          surahNumber,
          verseNumber,
          label,
          createdAt: new Date().toISOString(),
        };
        await repository.saveBookmark(bm);
        setBookmarks((prev) =>
          [...prev, bm].sort((a, b) => a.surahNumber - b.surahNumber || a.verseNumber - b.verseNumber)
        );
      }
      touchSaved();
    },
    [bookmarks, repository, touchSaved]
  );

  const saveStudyPlan = useCallback(
    async (plan: StudyPlan, syncDailyGoal = false) => {
      const updated: StudyPlan = { ...plan, updatedAt: new Date().toISOString() };
      await repository.saveStudyPlan(updated);
      setStudyPlans((prev) => [updated, ...prev.filter((p) => p.id !== updated.id)]);
      if (syncDailyGoal && user) {
        const clampedGoal = Math.max(10, Math.min(240, updated.dailyMinutes));
        const nextUser: User = { ...user, dailyGoalMinutes: clampedGoal };
        await repository.saveUser(nextUser);
        setUser(nextUser);
      }
      touchSaved();
    },
    [repository, touchSaved, user]
  );

  const toggleStudyPlanDay = useCallback(
    async (planId: string, dayNumber: number) => {
      const target = studyPlans.find((p) => p.id === planId);
      if (!target) return;
      const nowIso = new Date().toISOString();
      const updated: StudyPlan = {
        ...target,
        updatedAt: nowIso,
        days: target.days.map((d) =>
          d.dayNumber === dayNumber
            ? { ...d, completedAt: d.completedAt ? null : nowIso }
            : d
        ),
      };
      await repository.saveStudyPlan(updated);
      setStudyPlans((prev) => prev.map((p) => (p.id === planId ? updated : p)));
      touchSaved();
    },
    [repository, studyPlans, touchSaved]
  );

  const deleteStudyPlan = useCallback(
    async (id: string) => {
      await repository.deleteStudyPlan(id);
      setStudyPlans((prev) => prev.filter((p) => p.id !== id));
      touchSaved();
    },
    [repository, touchSaved]
  );

  const exportDataBackup = useCallback(async (): Promise<BackupPayload> => {
    return repository.exportBackup(quranMeta?.source.editionId ?? 'tanzil-uthmani-v1.1');
  }, [quranMeta, repository]);

  const importDataBackup = useCallback(
    async (payload: BackupPayload) => {
      const snap = await repository.importBackup(payload);
      setUser(snap.user);
      setSettings(snap.settings);
      setPassages(snap.passages);
      setFlashcards(snap.flashcards);
      setSessions(snap.sessions);
      setErrorNotes(snap.errorNotes);
      setBookmarks(snap.bookmarks);
      setStudyPlans(snap.studyPlans);
      setActiveSession(snap.activeSession);
      touchSaved();
    },
    [repository, touchSaved]
  );

  const resetAllData = useCallback(async () => {
    await repository.clearAll();
    setUser(null);
    setPassages([]);
    setFlashcards([]);
    setSessions([]);
    setErrorNotes([]);
    setBookmarks([]);
    setStudyPlans([]);
    setActiveSession(null);
    setActiveView('dashboard');
    touchSaved();
  }, [repository, touchSaved]);

  const dailyPlan = useMemo(() => {
    if (!user || !quranUthmani) return null;
    return buildDailySessionPlan(
      user.dailyGoalMinutes,
      passages,
      flashcards,
      errorNotes,
      quranUthmani
    );
  }, [errorNotes, flashcards, passages, quranUthmani, user]);

  const todayKey = getLocalDateKey();

  const streakDays = useMemo(() => calculateStreak(sessions, todayKey), [sessions, todayKey]);

  const todayMinutesCompleted = useMemo(() => {
    return sessions
      .filter((s) => s.date === todayKey)
      .reduce((acc, s) => acc + s.durationMinutes, 0);
  }, [sessions, todayKey]);

  const memorizedStats = useMemo(() => {
    const active = passages.filter((p) => p.memorizationStatus !== 'not_memorized');
    const surahVerseSets = new Map<number, Set<number>>();
    for (const p of active) {
      const set = surahVerseSets.get(p.surahNumber) ?? new Set<number>();
      for (let v = p.startVerse; v <= p.endVerse; v++) set.add(v);
      surahVerseSets.set(p.surahNumber, set);
    }
    let versesCount = 0;
    for (const set of surahVerseSets.values()) versesCount += set.size;
    return {
      surahsCount: surahVerseSets.size,
      versesCount,
      totalQuranVerses: quranMeta?.source.totalVerses ?? 6236,
    };
  }, [passages, quranMeta]);

  const value: WirdContextValue = {
    isLoading,
    loadError,
    quranMeta,
    quranUthmani,
    quranTajweed,
    tajweedLoading,
    quranTafsir,
    activeView,
    setActiveView,
    libraryTarget,
    openInLibrary,
    setLibrarySelection,
    audioTarget,
    setAudioSelection,
    openInAudio,
    flashcardFilterPreset,
    openFlashcardsWithFilter,
    user,
    settings,
    passages,
    flashcards,
    sessions,
    errorNotes,
    bookmarks,
    studyPlans,
    activeSession,
    lastSavedAt,
    dailyPlan,
    streakDays,
    todayMinutesCompleted,
    memorizedStats,
    completeOnboarding,
    loadDemoData,
    updateUserProfile,
    updateSettings,
    upsertPassage,
    removePassage,
    rateFlashcard,
    updateFlashcardNote,
    manualRescheduleCard,
    createCustomFlashcard,
    createPageFlashcardsBundle,
    saveActiveSessionProgress,
    finishReviewSession,
    addOrIncrementErrorNote,
    updateErrorNote,
    removeErrorNote,
    toggleBookmark,
    saveStudyPlan,
    toggleStudyPlanDay,
    deleteStudyPlan,
    exportDataBackup,
    importDataBackup,
    resetAllData,
  };

  return <WirdContext.Provider value={value}>{children}</WirdContext.Provider>;
};

export function useWird(): WirdContextValue {
  const ctx = useContext(WirdContext);
  if (!ctx) throw new Error('useWird must be used within WirdProvider');
  return ctx;
}
