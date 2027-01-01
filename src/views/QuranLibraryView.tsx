import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark as BookmarkIcon,
  BookOpen,
  BookOpenText,
  CheckCircle2,
  Clock,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileText,
  Headphones,
  Info,
  Layers,
  ListFilter,
  Mic,
  NotebookPen,
  Pause,
  Play,
  Plus,
  Repeat,
  Search,
  SlidersHorizontal,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useWird } from '../context/WirdContext';
import {
  getReciterById,
  PLAYBACK_SPEEDS,
  VERIFIED_RECITERS,
  VERSE_REPEAT_OPTIONS,
} from '../data/reciters';
import { useSheikhAyahPlayer } from '../hooks/useSheikhAyahPlayer';
import {
  getSurahMushafPages,
  loadQuranSearchIndex,
  searchQuranVerses,
  toArabicDigits,
  type VerseSearchHit,
} from '../services/quranService';
import { computeSurahMastery } from '../services/srsEngine';
import { VerseAudioMiniPlayer } from '../components/VerseAudioMiniPlayer';
import { QuranVerseText } from '../components/QuranVerseText';
import { TajweedControls } from '../components/TajweedControls';
import { VerseTafsirBox } from '../components/VerseTafsirBox';
import { QuranAttributionBadge } from '../components/QuranAttributionBadge';
import type { ErrorCategory, MemorizationStatus, QuranSearchDataset } from '../types/models';

const STATUS_BADGE: Record<MemorizationStatus, { label: string; cls: string }> = {
  not_memorized: { label: 'غير محفوظ', cls: 'bg-wird-surfaceAlt text-wird-muted' },
  memorizing: { label: 'قيد الحفظ', cls: 'bg-wird-goldSoft text-wird-gold' },
  memorized: { label: 'محفوظ', cls: 'bg-wird-emeraldSoft text-wird-emerald' },
  needs_revision: { label: 'يحتاج مراجعة', cls: 'bg-wird-amberSoft text-wird-amber' },
};

export const QuranLibraryView: React.FC = () => {
  const {
    quranMeta,
    quranUthmani,
    settings,
    updateSettings,
    passages,
    flashcards,
    bookmarks,
    libraryTarget,
    setLibrarySelection,
    upsertPassage,
    removePassage,
    toggleBookmark,
    addOrIncrementErrorNote,
    createCustomFlashcard,
    createPageFlashcardsBundle,
    openInAudio,
    openFlashcardsWithFilter,
  } = useWird();

  const [selectedSurahNum, setSelectedSurahNum] = useState<number>(libraryTarget?.surahNumber ?? 1);
  const [highlightVerse, setHighlightVerse] = useState<number | null>(libraryTarget?.verseNumber ?? null);

  const selectSurah = (num: number, verse?: number) => {
    setSelectedSurahNum(num);
    setHighlightVerse(verse ?? null);
    setSelectedMushafVerse(verse ?? null);
    setMobileIndexOpen(false);
    setLibrarySelection(num, verse);
  };
  const [sidebarTab, setSidebarTab] = useState<'surahs' | 'juzs' | 'bookmarks' | 'search'>('surahs');
  const [surahFilter, setSurahFilter] = useState('');
  const [selectedJuz, setSelectedJuz] = useState<number | null>(null);
  const [verseJumpInput, setVerseJumpInput] = useState('');

  // Passage editor state
  const [rangeStart, setRangeStart] = useState(1);
  const [rangeEnd, setRangeEnd] = useState(7);
  const [rangeStatus, setRangeStatus] = useState<MemorizationStatus>('memorized');
  const [rangeConfidence, setRangeConfidence] = useState(4);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  // Full-text verse search
  const [verseQuery, setVerseQuery] = useState('');
  const [searchIndex, setSearchIndex] = useState<QuranSearchDataset | null>(null);
  const [searchHits, setSearchHits] = useState<VerseSearchHit[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Quick Error Note modal
  const [noteModalVerse, setNoteModalVerse] = useState<number | null>(null);
  const [noteText, setNoteText] = useState('');
  const [noteCategory, setNoteCategory] = useState<ErrorCategory>('frequently_forgotten');

  // Tafsir display controls (OFF = Full Continuous Mushaf View; ON = Ayah-by-Ayah with Tafsir Al-Muyassar!)
  const [showAllTafsir, setShowAllTafsir] = useState(false);
  const [openTafsirVerses, setOpenTafsirVerses] = useState<Set<number>>(new Set());
  // Mobile declutter toggles (keep Mushaf immediately visible at top of phone screen!)
  const [mobileIndexOpen, setMobileIndexOpen] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  // Integrated Listen & Repeat Audio Studio inside the Mushaf!
  const [listenPanelOpen, setListenPanelOpen] = useState<boolean>(
    Boolean(libraryTarget?.openListenPanel)
  );
  const [listenStartVerse, setListenStartVerse] = useState<number>(
    libraryTarget?.listenStartVerse ?? 1
  );
  const [listenEndVerse, setListenEndVerse] = useState<number>(
    libraryTarget?.listenEndVerse ?? 7
  );
  const [verseRepeatCount, setVerseRepeatCount] = useState<number>(1);
  const [repeatPassage, setRepeatPassage] = useState<boolean>(false);
  const [hideTextForRecall, setHideTextForRecall] = useState<boolean>(false);
  // Personal voice recording for self-review
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [recordingError, setRecordingError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  // Active selected ayah in Full Mushaf Mode (tap ﴿١﴾ to hear Sheikh & access quick verse tools)
  const [selectedMushafVerse, setSelectedMushafVerse] = useState<number | null>(null);

  const toggleVerseTafsir = (vNum: number) => {
    setOpenTafsirVerses((prev) => {
      const next = new Set(prev);
      if (next.has(vNum)) next.delete(vNum);
      else next.add(vNum);
      return next;
    });
  };

  // Sync incoming navigation target
  useEffect(() => {
    if (libraryTarget) {
      setSelectedSurahNum(libraryTarget.surahNumber);
      if (libraryTarget.verseNumber) {
        setHighlightVerse(libraryTarget.verseNumber);
      }
      if (libraryTarget.listenStartVerse !== undefined) {
        setListenStartVerse(libraryTarget.listenStartVerse);
      }
      if (libraryTarget.listenEndVerse !== undefined) {
        setListenEndVerse(libraryTarget.listenEndVerse);
      }
      if (libraryTarget.openListenPanel) {
        setListenPanelOpen(true);
      }
    }
  }, [libraryTarget]);

  const surahMeta = quranMeta?.surahs[selectedSurahNum - 1];
  const surahText = quranUthmani?.surahs[selectedSurahNum - 1];

  // Reset range defaults when surah changes
  useEffect(() => {
    if (surahMeta) {
      setRangeStart(1);
      setRangeEnd(surahMeta.ayahCount);
      setListenStartVerse(
        libraryTarget?.surahNumber === surahMeta.number && libraryTarget.listenStartVerse
          ? Math.max(1, Math.min(surahMeta.ayahCount, libraryTarget.listenStartVerse))
          : 1
      );
      setListenEndVerse((prev) =>
        libraryTarget?.surahNumber === surahMeta.number && libraryTarget.listenEndVerse
          ? Math.max(1, Math.min(surahMeta.ayahCount, libraryTarget.listenEndVerse))
          : prev > 0 && libraryTarget?.surahNumber === surahMeta.number
          ? Math.min(surahMeta.ayahCount, prev)
          : surahMeta.ayahCount
      );
      setStatusFeedback(null);
      setOpenTafsirVerses(new Set());
    }
  }, [libraryTarget, surahMeta]);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (recordedAudioUrl) URL.revokeObjectURL(recordedAudioUrl);
    };
  }, [recordedAudioUrl]);

  const startVoiceRecording = async () => {
    setRecordingError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      setRecordingError('المتصفح الحالي لا يدعم التسجيل الصوتي عبر الميكروفون.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (recordedAudioUrl) URL.revokeObjectURL(recordedAudioUrl);
        setRecordedAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      recordTimerRef.current = window.setInterval(() => setRecordingSeconds((s) => s + 1), 1000);
    } catch {
      setRecordingError('تعذّر الوصول إلى الميكروفون — تأكد من منح الإذن في المتصفح.');
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
  };

  const clearRecording = () => {
    if (recordedAudioUrl) URL.revokeObjectURL(recordedAudioUrl);
    setRecordedAudioUrl(null);
    setRecordingSeconds(0);
  };

  // Scroll to highlighted verse when selected
  useEffect(() => {
    if (highlightVerse) {
      const el = document.getElementById(`ayah-${selectedSurahNum}-${highlightVerse}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [highlightVerse, selectedSurahNum]);

  // Full-text search effect
  useEffect(() => {
    if (sidebarTab !== 'search') return;
    let active = true;
    const trimmed = verseQuery.trim();
    if (trimmed.length < 2) {
      setSearchHits([]);
      return;
    }
    setIsSearching(true);
    (async () => {
      try {
        const idx = searchIndex ?? (await loadQuranSearchIndex());
        if (!active) return;
        if (!searchIndex) setSearchIndex(idx);
        if (quranMeta && quranUthmani) {
          setSearchHits(searchQuranVerses(trimmed, quranMeta, quranUthmani, idx, 35));
        }
      } finally {
        if (active) setIsSearching(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [quranMeta, quranUthmani, searchIndex, sidebarTab, verseQuery]);

  const surahPassages = useMemo(
    () => passages.filter((p) => p.surahNumber === selectedSurahNum),
    [passages, selectedSurahNum]
  );

  const surahCards = useMemo(
    () => flashcards.filter((c) => c.surahNumber === selectedSurahNum),
    [flashcards, selectedSurahNum]
  );

  const surahMastery = useMemo(() => {
    if (!surahMeta) return null;
    return computeSurahMastery(surahMeta.number, surahMeta.ayahCount, passages, flashcards);
  }, [flashcards, passages, surahMeta]);

  const surahPages = useMemo(() => {
    if (!quranUthmani || !surahMeta) return [];
    return getSurahMushafPages(quranUthmani, surahMeta.number);
  }, [quranUthmani, surahMeta]);

  const surahStatusMap = useMemo(() => {
    const map = new Map<number, MemorizationStatus>();
    for (const p of passages) {
      if (p.memorizationStatus === 'not_memorized') continue;
      const existing = map.get(p.surahNumber);
      if (!existing || p.memorizationStatus === 'needs_revision') {
        map.set(p.surahNumber, p.memorizationStatus);
      }
    }
    return map;
  }, [passages]);

  const filteredSurahs = useMemo(() => {
    if (!quranMeta) return [];
    return quranMeta.surahs.filter((s) => {
      if (selectedJuz !== null && !s.juzNumbers.includes(selectedJuz)) return false;
      const q = surahFilter.trim();
      if (!q) return true;
      return (
        s.nameArabic.includes(q) ||
        String(s.number) === q ||
        s.nameTransliteration.toLowerCase().includes(q.toLowerCase())
      );
    });
  }, [quranMeta, selectedJuz, surahFilter]);

  const bookmarkSet = useMemo(
    () => new Set(bookmarks.map((b) => `${b.surahNumber}:${b.verseNumber}`)),
    [bookmarks]
  );

  const fontSizeClass =
    settings.quranFontSize === 'xlarge'
      ? 'quran-size-xlarge'
      : settings.quranFontSize === 'normal'
      ? 'quran-size-normal'
      : 'quran-size-large';

  const handleSavePassage = async () => {
    if (!surahMeta) return;
    const start = Math.max(1, Math.min(surahMeta.ayahCount, rangeStart));
    const end = Math.max(start, Math.min(surahMeta.ayahCount, rangeEnd));
    await upsertPassage({
      surahNumber: surahMeta.number,
      startVerse: start,
      endVerse: end,
      memorizationStatus: rangeStatus,
      confidenceLevel: rangeConfidence,
    });
    setStatusFeedback(
      `تم حفظ حالة المقطع (الآيات ${toArabicDigits(start)} – ${toArabicDigits(end)}) وتحديث بطاقات المراجعة تلقائياً.`
    );
  };

  const handleQuickFullSurah = async (status: MemorizationStatus) => {
    if (!surahMeta) return;
    await upsertPassage({
      surahNumber: surahMeta.number,
      startVerse: 1,
      endVerse: surahMeta.ayahCount,
      memorizationStatus: status,
      confidenceLevel: status === 'memorized' ? 4 : status === 'needs_revision' ? 2 : 3,
    });
    setStatusFeedback(`تم تحديث حالة سورة ${surahMeta.nameArabic} بالكامل إلى «${STATUS_BADGE[status].label}».`);
  };

  const handleJumpToVerse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!surahMeta) return;
    const v = Math.max(1, Math.min(surahMeta.ayahCount, Number(verseJumpInput) || 1));
    setHighlightVerse(v);
  };

  const handleSaveNoteModal = async () => {
    if (!noteModalVerse || !surahMeta) return;
    await addOrIncrementErrorNote({
      surahNumber: surahMeta.number,
      verseNumber: noteModalVerse,
      category: noteCategory,
      note: noteText.trim() || `ملاحظة مراجعة على سورة ${surahMeta.nameArabic} الآية ${noteModalVerse}`,
    });
    setNoteModalVerse(null);
    setNoteText('');
    setStatusFeedback(`تم حفظ الملاحظة في دفتر الأخطاء (الآية ${toArabicDigits(noteModalVerse)}).`);
  };

  const activeReciter = getReciterById(settings.preferredReciterId);
  const safeListenStart = Math.max(1, Math.min(surahMeta?.ayahCount ?? 1, listenStartVerse));
  const safeListenEnd = Math.max(
    safeListenStart,
    Math.min(surahMeta?.ayahCount ?? safeListenStart, listenEndVerse)
  );

  const mushafPlayer = useSheikhAyahPlayer({
    surahNumber: selectedSurahNum,
    startVerse: safeListenStart,
    endVerse: safeListenEnd,
    reciterId: settings.preferredReciterId,
    playbackSpeed: settings.playbackSpeed || 1,
    verseRepeatCount,
    repeatPassage,
  });

  if (!quranMeta || !quranUthmani || !surahMeta || !surahText) {
    return <div className="p-8 text-center text-sm text-wird-muted">جارٍ تحميل المصحف الموثّق...</div>;
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h1 className="text-xl font-bold text-wird-text sm:text-2xl">المصحف والتلاوة</h1>
          <p className="mt-0.5 hidden text-xs text-wird-muted sm:block">
            قراءة المصحف الكامل مع الاستماع والتكرار بصوت ١٢ قارئاً، والتفسير الميسّر آيةً بآية، وإدارة الحفظ
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setShowAllTafsir((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              showAllTafsir
                ? 'border-wird-gold bg-wird-goldSoft text-wird-gold shadow-sm'
                : 'border-wird-border bg-wird-surface text-wird-text hover:border-wird-gold/60'
            }`}
            aria-pressed={showAllTafsir}
          >
            <BookOpenText className="h-3.5 w-3.5" />
            <span>{showAllTafsir ? 'التفسير الميسّر (آية بآية)' : 'التفسير الميسّر'}</span>
          </button>
          <div className="hidden sm:block">
            <TajweedControls />
          </div>
        </div>
      </div>

      {/* Mobile Quick Surah Bar (lets phone users pick Surah or open full Index without scrolling past a giant sidebar!) */}
      <div className="flex items-center gap-2 lg:hidden">
        <select
          aria-label="اختيار السورة"
          value={selectedSurahNum}
          onChange={(e) => selectSurah(Number(e.target.value))}
          className="min-w-0 flex-1 rounded-xl border border-wird-border bg-wird-surface px-3 py-2 text-sm font-bold text-wird-emerald"
        >
          {quranMeta.surahs.map((s) => (
            <option key={s.number} value={s.number}>
              {toArabicDigits(s.number)}. سورة {s.nameArabic} ({toArabicDigits(s.ayahCount)})
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setMobileIndexOpen((v) => !v)}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
            mobileIndexOpen
              ? 'border-wird-emerald bg-wird-emerald text-white'
              : 'border-wird-border bg-wird-surface text-wird-text'
          }`}
        >
          <ListFilter className="h-4 w-4" />
          <span>الفهرس</span>
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Navigation Panel (Always shown on Desktop; expandable on Mobile so Mushaf sits right at top!) */}
        <aside
          className={`wird-card flex-col overflow-hidden lg:col-span-4 lg:flex lg:max-h-[calc(100vh-11rem)] ${
            mobileIndexOpen ? 'flex' : 'hidden'
          }`}
        >
          {/* Tabs */}
          <div className="grid grid-cols-4 border-b border-wird-border bg-wird-surfaceAlt/50 p-1.5 text-xs font-medium">
            {(
              [
                { id: 'surahs', label: 'السور' },
                { id: 'juzs', label: 'الأجزاء' },
                { id: 'bookmarks', label: `العلامات (${toArabicDigits(bookmarks.length)})` },
                { id: 'search', label: 'بحث' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSidebarTab(tab.id)}
                className={`rounded-lg py-2 text-center transition ${
                  sidebarTab === tab.id
                    ? 'bg-wird-emerald text-white shadow-sm'
                    : 'text-wird-muted hover:text-wird-text'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Tab 1: All 114 Surahs */}
          {sidebarTab === 'surahs' && (
            <div className="flex flex-1 flex-col overflow-hidden p-3">
              <div className="relative mb-2.5">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-wird-muted" />
                <input
                  type="text"
                  value={surahFilter}
                  onChange={(e) => setSurahFilter(e.target.value)}
                  placeholder="ابحث باسم السورة أو رقمها..."
                  className="w-full rounded-xl border border-wird-border bg-wird-bg py-2 pl-3 pr-9 text-xs text-wird-text focus:border-wird-emerald focus:outline-none"
                />
              </div>

              {selectedJuz !== null && (
                <div className="mb-2 flex items-center justify-between rounded-lg bg-wird-goldSoft px-3 py-1.5 text-xs text-wird-gold">
                  <span>تصفية: الجزء {toArabicDigits(selectedJuz)}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedJuz(null)}
                    className="font-semibold hover:underline"
                  >
                    عرض الكل
                  </button>
                </div>
              )}

              <div className="max-h-72 flex-1 space-y-1 overflow-y-auto pl-1 lg:max-h-none">
                {filteredSurahs.map((s) => {
                  const st = surahStatusMap.get(s.number);
                  const active = s.number === selectedSurahNum;
                  return (
                    <button
                      key={s.number}
                      type="button"
                      onClick={() => selectSurah(s.number)}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-right transition ${
                        active
                          ? 'bg-wird-emerald text-white'
                          : 'hover:bg-wird-surfaceAlt'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${
                            active ? 'bg-white/20 text-white' : 'bg-wird-surfaceAlt text-wird-muted'
                          }`}
                        >
                          {toArabicDigits(s.number)}
                        </span>
                        <div>
                          <p className={`text-sm font-semibold ${active ? 'text-white' : 'text-wird-text'}`}>
                            {s.nameArabic}
                          </p>
                          <p className={`text-[11px] ${active ? 'text-white/80' : 'text-wird-muted'}`}>
                            {toArabicDigits(s.ayahCount)} آية • {s.revelationType === 'Meccan' ? 'مكية' : 'مدنية'}
                          </p>
                        </div>
                      </div>
                      {st && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            active ? 'bg-white/20 text-white' : STATUS_BADGE[st].cls
                          }`}
                        >
                          {STATUS_BADGE[st].label}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tab 2: All 30 Juzs */}
          {sidebarTab === 'juzs' && (
            <div className="max-h-96 flex-1 space-y-1.5 overflow-y-auto p-3 lg:max-h-none">
              {quranMeta.juzs.map((juz) => {
                const startSura = quranMeta.surahs[juz.startSurah - 1]?.nameArabic ?? '';
                const endSura = quranMeta.surahs[juz.endSurah - 1]?.nameArabic ?? '';
                return (
                  <div
                    key={juz.index}
                    className="flex items-center justify-between gap-2 rounded-xl border border-wird-border bg-wird-surface p-2.5"
                  >
                    <div>
                      <p className="text-xs font-bold text-wird-emerald">
                        الجزء {toArabicDigits(juz.index)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-wird-muted">
                        من {startSura} ({toArabicDigits(juz.startAyah)}) إلى {endSura} ({toArabicDigits(juz.endAyah)})
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => selectSurah(juz.startSurah, juz.startAyah)}
                        className="rounded-lg bg-wird-emeraldSoft px-2.5 py-1 text-[11px] font-semibold text-wird-emerald hover:bg-wird-emerald hover:text-white"
                      >
                        فتح
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedJuz(juz.index);
                          setSidebarTab('surahs');
                        }}
                        className="rounded-lg border border-wird-border px-2 py-1 text-[11px] text-wird-muted hover:text-wird-text"
                      >
                        سوره
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Tab 3: Bookmarks */}
          {sidebarTab === 'bookmarks' && (
            <div className="max-h-96 flex-1 space-y-2 overflow-y-auto p-3 lg:max-h-none">
              {bookmarks.length === 0 ? (
                <div className="p-6 text-center text-xs text-wird-muted">
                  <BookmarkIcon className="mx-auto mb-2 h-7 w-7 opacity-40" />
                  لا توجد علامات مرجعية بعد. اضغط على أيقونة العلامة بجانب أي آية لحفظ موضعك.
                </div>
              ) : (
                bookmarks.map((bm) => {
                  const sName = quranMeta.surahs[bm.surahNumber - 1]?.nameArabic ?? '';
                  return (
                    <div
                      key={bm.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-wird-border p-3"
                    >
                      <button
                        type="button"
                        onClick={() => selectSurah(bm.surahNumber, bm.verseNumber)}
                        className="text-right"
                      >
                        <p className="text-xs font-semibold text-wird-emerald">
                          سورة {sName} — الآية {toArabicDigits(bm.verseNumber)}
                        </p>
                        {bm.label && <p className="mt-0.5 text-[11px] text-wird-muted">{bm.label}</p>}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleBookmark(bm.surahNumber, bm.verseNumber)}
                        className="rounded-lg p-1.5 text-wird-muted hover:text-wird-danger"
                        aria-label="إزالة العلامة"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Tab 4: Full-Text Verse Search */}
          {sidebarTab === 'search' && (
            <div className="flex flex-1 flex-col overflow-hidden p-3">
              <div className="relative mb-2.5">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-wird-muted" />
                <input
                  type="text"
                  value={verseQuery}
                  onChange={(e) => setVerseQuery(e.target.value)}
                  placeholder="ابحث بكلمة أو مقطع من آية..."
                  className="w-full rounded-xl border border-wird-border bg-wird-bg py-2 pl-3 pr-9 text-xs text-wird-text focus:border-wird-emerald focus:outline-none"
                />
              </div>
              <div className="max-h-80 flex-1 space-y-2 overflow-y-auto pl-1 lg:max-h-none">
                {isSearching && <p className="p-4 text-center text-xs text-wird-muted">جارٍ البحث في المصحف...</p>}
                {!isSearching && verseQuery.trim().length >= 2 && searchHits.length === 0 && (
                  <p className="p-4 text-center text-xs text-wird-muted">لم يُعثر على نتائج مطابقة.</p>
                )}
                {!isSearching && verseQuery.trim().length < 2 && (
                  <p className="p-4 text-center text-xs text-wird-muted">
                    أدخل كلمتين أو أكثر للبحث في جميع آيات القرآن (يُعرض النص العثماني الأصلي).
                  </p>
                )}
                {searchHits.map((hit) => (
                  <button
                    key={`${hit.surahNumber}:${hit.verseNumber}`}
                    type="button"
                    onClick={() => selectSurah(hit.surahNumber, hit.verseNumber)}
                    className="w-full rounded-xl border border-wird-border p-3 text-right transition hover:border-wird-emerald"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-wird-emerald">
                      <span>
                        سورة {hit.surahName} — آية {toArabicDigits(hit.verseNumber)}
                      </span>
                      <span className="text-wird-muted">الجزء {toArabicDigits(hit.juz)}</span>
                    </div>
                    <p className="quran-text mt-1 line-clamp-2 text-base text-wird-text">
                      <QuranVerseText
                        surahNumber={hit.surahNumber}
                        verseNumber={hit.verseNumber}
                        plainText={hit.uthmaniText}
                        showEndMark={false}
                        interactiveWords={false}
                      />
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Main Surah Reader & Memorization Controls */}
        <section className="space-y-4 sm:space-y-5 lg:col-span-8">
          {/* Compact Surah Header + Collapsible Tools on Mobile */}
          <div className="wird-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-wird-emerald sm:text-2xl">
                    سورة {surahMeta.nameArabic}
                  </h2>
                  <span className="rounded-full bg-wird-surfaceAlt px-2 py-0.5 text-[11px] text-wird-muted">
                    {toArabicDigits(surahMeta.ayahCount)} آية
                  </span>
                  <span className="rounded-full bg-wird-goldSoft px-2 py-0.5 text-[11px] text-wird-gold">
                    الجزء {surahMeta.juzNumbers.map(toArabicDigits).join('، ')}
                  </span>
                </div>
                {surahMastery && (
                  <p className="mt-1 hidden text-xs text-wird-muted sm:block">
                    حالة الإتقان:{' '}
                    <strong className="text-wird-text">{surahMastery.statusLabelArabic}</strong> • محفوظ{' '}
                    {toArabicDigits(surahMastery.memorizedVerseCount)} من {toArabicDigits(surahMeta.ayahCount)} آية
                  </p>
                )}
              </div>

              {/* Compact Core Actions */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => mushafPlayer.togglePassagePlay()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-wird-emerald px-3 py-1.5 text-xs font-semibold text-white hover:bg-wird-emeraldHover"
                  title={`تشغيل التلاوة بصوت ${activeReciter.nameArabic}`}
                >
                  {mushafPlayer.isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>
                    {mushafPlayer.isPlaying
                      ? `إيقاف (${toArabicDigits(mushafPlayer.activeVerse)})`
                      : 'تشغيل التلاوة'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setListenPanelOpen((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                    listenPanelOpen
                      ? 'border-wird-emerald bg-wird-emeraldSoft text-wird-emerald'
                      : 'border-wird-border bg-wird-surface text-wird-text hover:border-wird-emerald'
                  }`}
                >
                  <Headphones className="h-3.5 w-3.5 text-wird-emerald" />
                  <span>التلاوة والتكرار</span>
                  {listenPanelOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => openInAudio(surahMeta.number, 1, Math.min(surahMeta.ayahCount, 12), 'recite_test')}
                  className="inline-flex items-center gap-1 rounded-xl border border-wird-border px-2.5 py-1.5 text-xs font-medium text-wird-text hover:border-wird-emerald hover:text-wird-emerald"
                >
                  <Mic className="h-3.5 w-3.5" />
                  <span>اختبر نفسك</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileToolsOpen((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                    mobileToolsOpen
                      ? 'border-wird-emerald bg-wird-emeraldSoft text-wird-emerald'
                      : 'border-wird-border text-wird-muted hover:text-wird-text'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>الحفظ</span>
                  {mobileToolsOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            {/* Integrated Listen, Repeat, Speed & Voice-Recording Studio right inside the Mushaf! */}
            {listenPanelOpen && (
              <div className="mt-4 space-y-3.5 border-t border-wird-border pt-4">
                <div className="grid gap-2.5 sm:grid-cols-4">
                  <label className="text-xs sm:col-span-2">
                    <span className="mb-1 block font-medium text-wird-muted">
                      القارئ ({toArabicDigits(VERIFIED_RECITERS.length)} قارئاً — آية بآية)
                    </span>
                    <select
                      aria-label="اختيار القارئ في المصحف"
                      value={settings.preferredReciterId}
                      onChange={(e) => {
                        mushafPlayer.stopPlayback();
                        updateSettings({ preferredReciterId: e.target.value });
                      }}
                      className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2 text-sm font-semibold text-wird-text"
                    >
                      {VERIFIED_RECITERS.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.nameArabic}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="text-xs">
                    <span className="mb-1 block font-medium text-wird-muted">من الآية</span>
                    <input
                      type="number"
                      min={1}
                      max={surahMeta.ayahCount}
                      value={safeListenStart}
                      onChange={(e) => {
                        mushafPlayer.stopPlayback();
                        const v = Math.max(1, Math.min(surahMeta.ayahCount, Number(e.target.value) || 1));
                        setListenStartVerse(v);
                        if (v > safeListenEnd) setListenEndVerse(v);
                      }}
                      className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2 text-sm text-wird-text"
                    />
                  </label>

                  <label className="text-xs">
                    <span className="mb-1 block font-medium text-wird-muted">إلى الآية</span>
                    <input
                      type="number"
                      min={safeListenStart}
                      max={surahMeta.ayahCount}
                      value={safeListenEnd}
                      onChange={(e) => {
                        mushafPlayer.stopPlayback();
                        const v = Math.max(
                          safeListenStart,
                          Math.min(surahMeta.ayahCount, Number(e.target.value) || safeListenStart)
                        );
                        setListenEndVerse(v);
                      }}
                      className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2 text-sm text-wird-text"
                    />
                  </label>
                </div>

                {/* Repeat, Passage Repeat, Speed & Hide Text Controls */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1 rounded-xl border border-wird-border bg-wird-surface px-2.5 py-1.5">
                    <span className="text-wird-muted">تكرار الآية:</span>
                    {VERSE_REPEAT_OPTIONS.map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setVerseRepeatCount(cnt)}
                        className={`rounded-md px-2 py-0.5 font-semibold ${
                          verseRepeatCount === cnt
                            ? 'bg-wird-emerald text-white'
                            : 'text-wird-muted hover:text-wird-text'
                        }`}
                      >
                        {cnt === 0 ? '∞' : `${toArabicDigits(cnt)}×`}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setRepeatPassage((r) => !r)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-medium transition ${
                      repeatPassage
                        ? 'border-wird-gold bg-wird-goldSoft text-wird-gold'
                        : 'border-wird-border bg-wird-surface text-wird-muted hover:text-wird-text'
                    }`}
                  >
                    <Repeat className="h-3.5 w-3.5" />
                    <span>تكرار المقطع</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-1 rounded-xl border border-wird-border bg-wird-surface px-2.5 py-1.5">
                    <span className="text-wird-muted">السرعة:</span>
                    {PLAYBACK_SPEEDS.map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => updateSettings({ playbackSpeed: spd })}
                        className={`rounded-md px-1.5 py-0.5 font-semibold ${
                          settings.playbackSpeed === spd
                            ? 'bg-wird-emerald text-white'
                            : 'text-wird-muted hover:text-wird-text'
                        }`}
                        dir="ltr"
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setHideTextForRecall((h) => !h)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-medium transition ${
                      hideTextForRecall
                        ? 'border-wird-emerald bg-wird-emeraldSoft text-wird-emerald'
                        : 'border-wird-border bg-wird-surface text-wird-muted hover:text-wird-text'
                    }`}
                  >
                    {hideTextForRecall ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{hideTextForRecall ? 'النص مخفي للاسترجاع' : 'إخفاء النص للاسترجاع'}</span>
                  </button>
                </div>

                {/* Personal Voice Recording Strip */}
                <div className="rounded-xl border border-wird-border bg-wird-surfaceAlt/50 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-wird-text">
                      <Mic className="h-3.5 w-3.5 text-wird-emerald" />
                      <span>تسجيل صوتك للمراجعة الذاتية (محلي على جهازك)</span>
                    </span>
                    {!isRecording ? (
                      <button
                        type="button"
                        onClick={startVoiceRecording}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-wird-emerald px-3 py-1.5 text-xs font-semibold text-white hover:bg-wird-emeraldHover"
                      >
                        <Mic className="h-3.5 w-3.5" />
                        <span>بدء التسجيل</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopVoiceRecording}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-wird-danger px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        <Square className="h-3 w-3 fill-current" />
                        <span>إيقاف ({toArabicDigits(recordingSeconds)} ث)</span>
                      </button>
                    )}
                  </div>
                  {recordingError && <p className="mt-1.5 text-xs text-wird-danger">{recordingError}</p>}
                  {recordedAudioUrl && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <audio controls src={recordedAudioUrl} className="h-9 max-w-full flex-1" />
                      <button
                        type="button"
                        onClick={clearRecording}
                        className="rounded-lg border border-wird-border px-2.5 py-1.5 text-xs text-wird-danger hover:bg-wird-dangerSoft"
                      >
                        مسح
                      </button>
                    </div>
                  )}
                  <p className="mt-2 flex items-start gap-1.5 text-[11px] text-wird-muted">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-wird-gold" />
                    <span>التسجيل الصوتي أداة مساعدة للمراجعة الشخصية فقط ولا يُغني عن المشافهة على معلم متقن.</span>
                  </p>
                </div>

                {mushafPlayer.audioError && (
                  <div className="flex items-center gap-2 rounded-xl bg-wird-dangerSoft px-3.5 py-2 text-xs text-wird-danger">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{mushafPlayer.audioError}</span>
                  </div>
                )}
              </div>
            )}

            {statusFeedback && !mobileToolsOpen && (
              <p className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-wird-emerald">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{statusFeedback}</span>
              </p>
            )}

            {/* Collapsible Pages, Jump-to-Verse & Memorization Panel (cleanly hidden until tapped, keeping Mushaf calm!) */}
            {mobileToolsOpen && (
              <div className="mt-4 space-y-4 border-t border-wird-border pt-4">
                <form onSubmit={handleJumpToVerse} className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={surahMeta.ayahCount}
                    value={verseJumpInput}
                    onChange={(e) => setVerseJumpInput(e.target.value)}
                    placeholder="انتقال لآية رقم..."
                    className="w-36 rounded-xl border border-wird-border bg-wird-bg px-3 py-1.5 text-xs text-wird-text focus:border-wird-emerald focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-xl border border-wird-border bg-wird-surface px-3 py-1.5 text-xs font-medium text-wird-text hover:border-wird-emerald"
                  >
                    انتقال
                  </button>
                  <div className="sm:hidden">
                    <TajweedControls />
                  </div>
                </form>

            {/* Mushaf Pages Quick-Action Strip (1-Click Save Page + Create Page Flashcards / Recite Test) */}
            {surahPages.length > 0 && (
              <div className="mb-4 rounded-xl border border-wird-border bg-wird-surfaceAlt/40 p-3.5">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-wird-text">
                    <FileText className="h-3.5 w-3.5 text-wird-gold" />
                    <span>صفحات سورة {surahMeta.nameArabic} في المصحف ({toArabicDigits(surahPages.length)} {surahPages.length === 1 ? 'صفحة' : 'صفحات'})</span>
                  </span>
                  <span className="text-[11px] text-wird-muted">
                    احفظ أي صفحة وأنشئ لها بطاقات فلاش كارد أو اختبر تلاوتها بضغطة واحدة
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {surahPages.map((pg) => (
                    <div
                      key={pg.page}
                      className="flex flex-wrap items-center gap-1.5 rounded-xl border border-wird-border bg-wird-surface px-3 py-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => setHighlightVerse(pg.startVerse)}
                        className="font-bold text-wird-emerald hover:underline"
                      >
                        صفحة {toArabicDigits(pg.page)}
                      </button>
                      <span className="text-[11px] text-wird-muted">
                        (آية {toArabicDigits(pg.startVerse)}–{toArabicDigits(pg.endVerse)})
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          const cards = await createPageFlashcardsBundle({
                            surahNumber: surahMeta.number,
                            pageNumber: pg.page,
                            startVerse: pg.startVerse,
                            endVerse: pg.endVerse,
                            includeVerseCards: true,
                            markPageAsMemorized: true,
                          });
                          setStatusFeedback(
                            `تم حفظ صفحة ${toArabicDigits(pg.page)} من سورة ${surahMeta.nameArabic} وإنشاء ${toArabicDigits(cards.length)} بطاقة فلاش كارد لها (تسميع الصفحة كاملة + بطاقات الآيات).`
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-wird-emeraldSoft px-2 py-1 text-[11px] font-semibold text-wird-emerald transition hover:bg-wird-emerald hover:text-white"
                        title="حفظ الصفحة وإنشاء فلاش كاردز لها"
                      >
                        <Layers className="h-3 w-3" />
                        <span>+ فلاش كارد للصفحة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openInAudio(surahMeta.number, pg.startVerse, pg.endVerse, 'recite_test')}
                        className="inline-flex items-center gap-1 rounded-lg border border-wird-border px-2 py-1 text-[11px] font-medium text-wird-text transition hover:border-wird-gold hover:text-wird-gold"
                        title="اختبر تسميع هذه الصفحة على صفحة فارغة"
                      >
                        <Mic className="h-3 w-3" />
                        <span>سمّع الصفحة</span>
                      </button>
                    </div>
                  ))}
                </div>
                {statusFeedback && statusFeedback.includes('بطاقة فلاش كارد') && (
                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg bg-wird-emeraldSoft/60 px-3 py-1.5 text-xs">
                    <span className="font-medium text-wird-emerald">{statusFeedback}</span>
                    <button
                      type="button"
                      onClick={() => openFlashcardsWithFilter('full_passage')}
                      className="shrink-0 font-bold text-wird-emerald underline"
                    >
                      افتح البطاقات الآن
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Memorization Range Setter */}
            <div className="rounded-xl border border-wird-border bg-wird-surfaceAlt/50 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-wird-text">تحديد حالة الحفظ لهذا النطاق</span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleQuickFullSurah('memorized')}
                    className="rounded-lg bg-wird-emerald px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-wird-emeraldHover"
                  >
                    السورة كاملة محفوظة
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickFullSurah('needs_revision')}
                    className="rounded-lg bg-wird-amberSoft px-2.5 py-1 text-[11px] font-semibold text-wird-amber hover:opacity-90"
                  >
                    السورة تحتاج مراجعة
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                <label className="text-xs">
                  <span className="mb-1 block text-wird-muted">من الآية</span>
                  <input
                    type="number"
                    min={1}
                    max={surahMeta.ayahCount}
                    value={rangeStart}
                    onChange={(e) => setRangeStart(Number(e.target.value))}
                    className="w-full rounded-lg border border-wird-border bg-wird-surface px-2.5 py-1.5 text-wird-text"
                  />
                </label>
                <label className="text-xs">
                  <span className="mb-1 block text-wird-muted">إلى الآية</span>
                  <input
                    type="number"
                    min={1}
                    max={surahMeta.ayahCount}
                    value={rangeEnd}
                    onChange={(e) => setRangeEnd(Number(e.target.value))}
                    className="w-full rounded-lg border border-wird-border bg-wird-surface px-2.5 py-1.5 text-wird-text"
                  />
                </label>
                <label className="text-xs">
                  <span className="mb-1 block text-wird-muted">الحالة</span>
                  <select
                    value={rangeStatus}
                    onChange={(e) => setRangeStatus(e.target.value as MemorizationStatus)}
                    className="w-full rounded-lg border border-wird-border bg-wird-surface px-2 py-1.5 text-wird-text"
                  >
                    <option value="memorized">محفوظ</option>
                    <option value="memorizing">قيد الحفظ</option>
                    <option value="needs_revision">يحتاج مراجعة</option>
                    <option value="not_memorized">غير محفوظ</option>
                  </select>
                </label>
                <label className="text-xs">
                  <span className="mb-1 block text-wird-muted">الثقة ({toArabicDigits(rangeConfidence)}/٥)</span>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={rangeConfidence}
                    onChange={(e) => setRangeConfidence(Number(e.target.value))}
                    className="mt-2 w-full accent-wird-emerald"
                  />
                </label>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={handleSavePassage}
                    className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-wird-emerald px-3 py-2 text-xs font-semibold text-white hover:bg-wird-emeraldHover"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>حفظ النطاق</span>
                  </button>
                </div>
              </div>

              {statusFeedback && (
                <p className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-wird-emerald">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{statusFeedback}</span>
                </p>
              )}

              {/* Saved Passages & Revision History for this Surah */}
              {surahPassages.length > 0 && (
                <div className="mt-3.5 space-y-1.5 border-t border-wird-border/70 pt-3">
                  <p className="text-[11px] font-semibold text-wird-muted">المقاطع المسجّلة وسجل المراجعة لهذه السورة:</p>
                  <div className="flex flex-wrap gap-2">
                    {surahPassages.map((p) => (
                      <div
                        key={p.id}
                        className="inline-flex items-center gap-2 rounded-lg border border-wird-border bg-wird-surface px-2.5 py-1.5 text-xs"
                      >
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[p.memorizationStatus].cls}`}>
                          {STATUS_BADGE[p.memorizationStatus].label}
                        </span>
                        <span className="font-medium text-wird-text">
                          آية {toArabicDigits(p.startVerse)} – {toArabicDigits(p.endVerse)}
                        </span>
                        <span className="flex items-center gap-1 text-[11px] text-wird-muted">
                          <Clock className="h-3 w-3" />
                          {p.lastReviewedAt
                            ? new Date(p.lastReviewedAt).toLocaleDateString('ar-EG')
                            : 'لم تُراجع بعد'}
                        </span>
                        <button
                          type="button"
                          onClick={() => removePassage(p.id)}
                          className="text-wird-muted hover:text-wird-danger"
                          aria-label="حذف المقطع"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-wird-muted">
                    البطاقات المولّدة لهذه السورة: {toArabicDigits(surahCards.length)} • مجموع المراجعات:{' '}
                    {toArabicDigits(surahCards.reduce((s, c) => s + c.reviewCount, 0))}
                  </p>
                </div>
              )}
            </div>
              </div>
            )}
          </div>

          {/* Verbatim Uthmani Mushaf Display:
              - Default (showAllTafsir === false): Authentic Continuous Full-Mushaf Page Flow!
              - Tafsir Mode (showAllTafsir === true): Clean Ayah-by-Ayah Cards with Tafsir Al-Muyassar underneath each Ayah! */}
          <div className="wird-card p-4 sm:p-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-wird-surfaceAlt/50 px-3 py-2 text-[11px] text-wird-muted">
              <span className="inline-flex items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5 shrink-0 text-wird-emerald" />
                <span>
                  {showAllTafsir
                    ? 'وضع التفسير الميسّر (آية بآية) — اضغط أي كلمة لنطقها'
                    : 'وضع المصحف الكامل — اضغط الكلمة لنطقها، ورقم الآية ﴿١﴾ لسماعها أو تفسيرها'}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setShowAllTafsir((v) => !v)}
                className="font-semibold text-wird-gold hover:underline"
              >
                {showAllTafsir ? 'العودة لعرض المصحف الكامل' : 'عرض التفسير الميسّر (آية بآية)'}
              </button>
            </div>

            {/* Official Bismillah from Tanzil */}
            {!hideTextForRecall && surahText.bismillah && (
              <div className="mb-5 rounded-xl bg-wird-surfaceAlt/45 py-3.5 text-center">
                <p className="quran-text text-2xl text-wird-emerald sm:text-3xl">{surahText.bismillah}</p>
              </div>
            )}

            {hideTextForRecall ? (
              <div className="rounded-2xl border border-dashed border-wird-border bg-wird-bg p-8 text-center">
                <Volume2 className="mx-auto h-9 w-9 text-wird-emerald opacity-75" />
                <p className="mt-3 text-sm font-bold text-wird-text">وضع الاستماع قبل الاسترجاع مفعّل</p>
                <p className="mx-auto mt-1 max-w-md text-xs text-wird-muted">
                  استمع لتلاوة {activeReciter.nameArabic} واختبر استحضارك للمقطع من الذاكرة، ثم أظهر النص للتحقق.
                </p>
                <button
                  type="button"
                  onClick={() => setHideTextForRecall(false)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-wird-emerald px-5 py-2 text-xs font-semibold text-white hover:bg-wird-emeraldHover"
                >
                  <Eye className="h-4 w-4" />
                  <span>إظهار نص المصحف</span>
                </button>
              </div>
            ) : !showAllTafsir ? (
              /* ── FULL CONTINUOUS MUSHAF MODE (grouped cleanly by Madani Mushaf pages!) ── */
              <div className="space-y-6">
                {/* Floating Quick Action Strip when user taps any Ayah number in Full Mushaf Mode */}
                {selectedMushafVerse !== null && (
                  <div className="space-y-2.5 rounded-2xl border border-wird-emerald/30 bg-wird-emeraldSoft/45 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-wird-emerald">
                        سورة {surahMeta.nameArabic} — الآية {toArabicDigits(selectedMushafVerse)}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => mushafPlayer.toggleSingleAyah(selectedMushafVerse)}
                          className="inline-flex items-center gap-1 rounded-lg bg-wird-emerald px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          {mushafPlayer.isPlaying && mushafPlayer.activeVerse === selectedMushafVerse ? (
                            <>
                              <Pause className="h-3 w-3" />
                              <span>إيقاف</span>
                            </>
                          ) : (
                            <>
                              <Play className="h-3 w-3" />
                              <span>سماع الشيخ</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleVerseTafsir(selectedMushafVerse)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                            openTafsirVerses.has(selectedMushafVerse)
                              ? 'border-wird-gold bg-wird-goldSoft text-wird-gold'
                              : 'border-wird-border bg-wird-surface text-wird-text'
                          }`}
                        >
                          <BookOpenText className="h-3 w-3" />
                          <span>تفسير الآية</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleBookmark(surahMeta.number, selectedMushafVerse)}
                          className={`rounded-lg border p-1.5 ${
                            bookmarkSet.has(`${surahMeta.number}:${selectedMushafVerse}`)
                              ? 'border-wird-gold bg-wird-goldSoft text-wird-gold'
                              : 'border-wird-border bg-wird-surface text-wird-muted'
                          }`}
                          aria-label="علامة مرجعية"
                        >
                          <BookmarkIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNoteModalVerse(selectedMushafVerse);
                            setNoteText('');
                          }}
                          className="rounded-lg border border-wird-border bg-wird-surface p-1.5 text-wird-muted hover:text-wird-amber"
                          aria-label="ملاحظة خطأ"
                        >
                          <NotebookPen className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedMushafVerse(null)}
                          className="rounded-lg p-1 text-wird-muted hover:text-wird-text"
                          aria-label="إغلاق"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    {openTafsirVerses.has(selectedMushafVerse) && (
                      <VerseTafsirBox
                        surahNumber={surahMeta.number}
                        startVerse={selectedMushafVerse}
                        compact
                      />
                    )}
                  </div>
                )}

                {surahPages.map((pg) => {
                  const pageVerses = surahText.verses.filter(
                    (v) => v.number >= pg.startVerse && v.number <= pg.endVerse
                  );
                  return (
                    <div
                      key={pg.page}
                      className="rounded-2xl border border-wird-border/80 bg-wird-bg/85 p-4 sm:p-7"
                    >
                      <div className={`quran-text ${fontSizeClass} text-justify leading-[2.55] text-wird-text`}>
                        {pageVerses.map((verse) => {
                          const isPlayingThis =
                            mushafPlayer.isPlaying && mushafPlayer.activeVerse === verse.number;
                          const isSelectedOrHl =
                            selectedMushafVerse === verse.number || highlightVerse === verse.number;
                          return (
                            <span
                              key={verse.number}
                              id={`ayah-${surahMeta.number}-${verse.number}`}
                              className={`inline transition ${
                                isPlayingThis
                                  ? 'ayah-inline-playing'
                                  : isSelectedOrHl
                                  ? 'rounded bg-wird-goldSoft/65 px-0.5'
                                  : ''
                              }`}
                            >
                              <QuranVerseText
                                surahNumber={surahMeta.number}
                                verseNumber={verse.number}
                                plainText={verse.text}
                                isAyahPlaying={isPlayingThis}
                                onAyahNumberClick={(vNum) => {
                                  setSelectedMushafVerse(vNum);
                                  mushafPlayer.toggleSingleAyah(vNum);
                                }}
                              />{' '}
                            </span>
                          );
                        })}
                      </div>

                      {/* Authentic Mushaf Page Footer */}
                      <div className="mt-4 flex items-center justify-between border-t border-wird-border/60 pt-2.5 text-[11px] text-wird-muted">
                        <span>الجزء {toArabicDigits(pageVerses[0]?.juz ?? 1)}</span>
                        <span className="rounded-full bg-wird-surfaceAlt px-3 py-0.5 font-bold text-wird-emerald">
                          صفحة {toArabicDigits(pg.page)}
                        </span>
                        <button
                          type="button"
                          onClick={() => openInAudio(surahMeta.number, pg.startVerse, pg.endVerse, 'recite_test')}
                          className="font-semibold text-wird-emerald hover:underline"
                        >
                          سمّع الصفحة
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* ── AYAH-BY-AYAH TAFSIR AL-MUYASSAR MODE ── */
              <div className="space-y-4">
                {surahText.verses.map((verse) => {
                  const isBookmarked = bookmarkSet.has(`${surahMeta.number}:${verse.number}`);
                  const isHighlighted = highlightVerse === verse.number;
                  const isMemorizedVerse = surahPassages.some(
                    (p) =>
                      p.memorizationStatus !== 'not_memorized' &&
                      verse.number >= p.startVerse &&
                      verse.number <= p.endVerse
                  );

                  return (
                    <article
                      key={verse.number}
                      id={`ayah-${surahMeta.number}-${verse.number}`}
                      className={`rounded-2xl border p-4 transition sm:p-5 ${
                        isHighlighted
                          ? 'border-wird-gold bg-wird-goldSoft/40 ring-1 ring-wird-gold/40'
                          : isMemorizedVerse
                          ? 'border-wird-emerald/25 bg-wird-surface'
                          : 'border-wird-border/70 bg-wird-surface'
                      }`}
                    >
                      {/* Top Verse Metadata & Actions */}
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-wird-muted">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-wird-emeraldSoft px-1.5 font-semibold text-wird-emerald">
                            {toArabicDigits(verse.number)}
                          </span>
                          <span>صفحة {toArabicDigits(verse.page)}</span>
                          <span>• الجزء {toArabicDigits(verse.juz)}</span>
                          {verse.sajdah && (
                            <span className="rounded-full bg-wird-goldSoft px-2 py-0.5 font-medium text-wird-gold">
                              سجدة تلاوة
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <VerseAudioMiniPlayer
                            surahNumber={surahMeta.number}
                            startVerse={verse.number}
                            compact
                          />
                          <button
                            type="button"
                            onClick={() => toggleBookmark(surahMeta.number, verse.number)}
                            className={`rounded-lg border p-1.5 transition ${
                              isBookmarked
                                ? 'border-wird-gold bg-wird-goldSoft text-wird-gold'
                                : 'border-wird-border text-wird-muted hover:text-wird-text'
                            }`}
                            title={isBookmarked ? 'إزالة العلامة المرجعية' : 'حفظ علامة مرجعية'}
                            aria-label="علامة مرجعية"
                          >
                            <BookmarkIcon className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setNoteModalVerse(verse.number);
                              setNoteText('');
                            }}
                            className="rounded-lg border border-wird-border p-1.5 text-wird-muted transition hover:border-wird-amber hover:text-wird-amber"
                            title="إضافة لدفتر الأخطاء والملاحظات"
                            aria-label="إضافة ملاحظة"
                          >
                            <NotebookPen className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await createCustomFlashcard({
                                surahNumber: surahMeta.number,
                                verseNumber: verse.number,
                                cardType: 'verse_beginning',
                              });
                              setStatusFeedback(
                                `تمت إضافة بطاقة استرجاع للآية ${toArabicDigits(verse.number)} من سورة ${surahMeta.nameArabic}.`
                              );
                            }}
                            className="rounded-lg border border-wird-border p-1.5 text-wird-muted transition hover:border-wird-emerald hover:text-wird-emerald"
                            title="إضافة كبطاقة استرجاع"
                            aria-label="إضافة كبطاقة استرجاع"
                          >
                            <Layers className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Verbatim Tanzil Uthmani / Verified Tajweed Verse Text */}
                      <p className={`quran-text ${fontSizeClass} text-wird-text`}>
                        <QuranVerseText
                          surahNumber={surahMeta.number}
                          verseNumber={verse.number}
                          plainText={verse.text}
                          isAyahPlaying={mushafPlayer.isPlaying && mushafPlayer.activeVerse === verse.number}
                          onAyahNumberClick={(vNum) => mushafPlayer.toggleSingleAyah(vNum)}
                        />
                      </p>

                      <VerseTafsirBox
                        surahNumber={surahMeta.number}
                        startVerse={verse.number}
                        compact
                      />
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          <QuranAttributionBadge />
        </section>
      </div>

      {/* Quick Add Error Note Modal */}
      {noteModalVerse !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="wird-card w-full max-w-md p-6">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-wird-text">
                <BookOpen className="h-4 w-4 text-wird-emerald" />
                <span>
                  إضافة لدفتر الأخطاء — سورة {surahMeta.nameArabic} ({toArabicDigits(noteModalVerse)})
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setNoteModalVerse(null)}
                className="rounded-lg p-1 text-wird-muted hover:text-wird-text"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <label className="block text-xs">
                <span className="mb-1 block font-medium text-wird-muted">التصنيف</span>
                <select
                  value={noteCategory}
                  onChange={(e) => setNoteCategory(e.target.value as ErrorCategory)}
                  className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2 text-sm text-wird-text"
                >
                  <option value="frequently_forgotten">آية كثيرة النسيان</option>
                  <option value="confusing_beginning">بداية آية مُلتبسة</option>
                  <option value="similar_verses">آية متشابهة مع موضع آخر</option>
                  <option value="personal_note">ملاحظة شخصية</option>
                </select>
              </label>
              <label className="block text-xs">
                <span className="mb-1 block font-medium text-wird-muted">ملاحظتك أو سبب اللبس</span>
                <textarea
                  rows={3}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="مثال: ألتبس في الكلمة الختامية مع موضع سورة أخرى..."
                  className="w-full rounded-xl border border-wird-border bg-wird-bg p-3 text-sm text-wird-text focus:border-wird-emerald focus:outline-none"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNoteModalVerse(null)}
                  className="rounded-xl border border-wird-border px-4 py-2 text-xs font-medium text-wird-muted"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={handleSaveNoteModal}
                  className="rounded-xl bg-wird-emerald px-5 py-2 text-xs font-semibold text-white hover:bg-wird-emeraldHover"
                >
                  حفظ في الدفتر
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
