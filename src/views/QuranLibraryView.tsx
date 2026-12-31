import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark as BookmarkIcon,
  BookOpen,
  BookOpenText,
  CheckCircle2,
  Clock,
  FileText,
  Headphones,
  Layers,
  Mic,
  NotebookPen,
  Plus,
  Search,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useWird } from '../context/WirdContext';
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
    passages,
    flashcards,
    bookmarks,
    libraryTarget,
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

  // Tafsir display controls (global all-verses toggle + individual verse toggle)
  const [showAllTafsir, setShowAllTafsir] = useState(false);
  const [openTafsirVerses, setOpenTafsirVerses] = useState<Set<number>>(new Set());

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
    }
  }, [libraryTarget]);

  const surahMeta = quranMeta?.surahs[selectedSurahNum - 1];
  const surahText = quranUthmani?.surahs[selectedSurahNum - 1];

  // Reset range defaults when surah changes
  useEffect(() => {
    if (surahMeta) {
      setRangeStart(1);
      setRangeEnd(surahMeta.ayahCount);
      setStatusFeedback(null);
      setOpenTafsirVerses(new Set());
    }
  }, [surahMeta]);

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

  if (!quranMeta || !quranUthmani || !surahMeta || !surahText) {
    return <div className="p-8 text-center text-sm text-wird-muted">جارٍ تحميل المصحف الموثّق...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-wird-text">المصحف وإدارة المحفوظ</h1>
          <p className="mt-0.5 text-xs text-wird-muted">
            تصفّح السور الـ ١١٤ والأجزاء الـ ٣٠ بالنص العثماني الموثّق، وحدّد محفوظك وتابع تاريخ مراجعته
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
            <span>{showAllTafsir ? 'التفسير الميسّر: ظاهر' : 'إظهار التفسير الميسّر'}</span>
          </button>
          <TajweedControls />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Navigation Panel (Surahs / Juz / Bookmarks / Search) */}
        <aside className="wird-card flex flex-col overflow-hidden lg:col-span-4 lg:max-h-[calc(100vh-11rem)]">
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
                      onClick={() => {
                        setSelectedSurahNum(s.number);
                        setHighlightVerse(null);
                      }}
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
                        onClick={() => {
                          setSelectedSurahNum(juz.startSurah);
                          setHighlightVerse(juz.startAyah);
                        }}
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
                        onClick={() => {
                          setSelectedSurahNum(bm.surahNumber);
                          setHighlightVerse(bm.verseNumber);
                        }}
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
                    onClick={() => {
                      setSelectedSurahNum(hit.surahNumber);
                      setHighlightVerse(hit.verseNumber);
                    }}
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
        <section className="space-y-5 lg:col-span-8">
          {/* Surah Header + Quick Memorization Panel */}
          <div className="wird-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold text-wird-emerald sm:text-2xl">
                    سورة {surahMeta.nameArabic}
                  </h2>
                  <span className="rounded-full bg-wird-surfaceAlt px-2.5 py-0.5 text-xs text-wird-muted">
                    {surahMeta.revelationType === 'Meccan' ? 'مكية' : 'مدنية'}
                  </span>
                  <span className="rounded-full bg-wird-surfaceAlt px-2.5 py-0.5 text-xs text-wird-muted">
                    {toArabicDigits(surahMeta.ayahCount)} آية
                  </span>
                  <span className="rounded-full bg-wird-goldSoft px-2.5 py-0.5 text-xs text-wird-gold">
                    الجزء {surahMeta.juzNumbers.map(toArabicDigits).join('، ')}
                  </span>
                </div>
                {surahMastery && (
                  <p className="mt-1.5 text-xs text-wird-muted">
                    حالة الإتقان:{' '}
                    <strong className="text-wird-text">{surahMastery.statusLabelArabic}</strong> • محفوظ{' '}
                    {toArabicDigits(surahMastery.memorizedVerseCount)} من {toArabicDigits(surahMeta.ayahCount)} آية •
                    آيات مثبّتة بالتكرار المتباعد: {toArabicDigits(surahMastery.uniqueVersesReviewedSuccessfully)}
                  </p>
                )}
              </div>

              {/* Jump to Verse + Audio Studio */}
              <div className="flex flex-wrap items-center gap-2">
                <form onSubmit={handleJumpToVerse} className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={surahMeta.ayahCount}
                    value={verseJumpInput}
                    onChange={(e) => setVerseJumpInput(e.target.value)}
                    placeholder="آية رقم..."
                    className="w-24 rounded-xl border border-wird-border bg-wird-bg px-2.5 py-1.5 text-xs text-wird-text focus:border-wird-emerald focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-xl border border-wird-border bg-wird-surface px-2.5 py-1.5 text-xs font-medium text-wird-text hover:border-wird-emerald"
                  >
                    انتقال
                  </button>
                </form>
                <button
                  type="button"
                  onClick={() => openInAudio(surahMeta.number, 1, Math.min(surahMeta.ayahCount, 12), 'recite_test')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-wird-emerald px-3 py-1.5 text-xs font-semibold text-white hover:bg-wird-emeraldHover"
                >
                  <Mic className="h-3.5 w-3.5" />
                  <span>اختبر نفسك بالتلاوة</span>
                </button>
                <button
                  type="button"
                  onClick={() => openInAudio(surahMeta.number, 1, Math.min(surahMeta.ayahCount, 10), 'listen')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-wird-emeraldSoft px-3 py-1.5 text-xs font-semibold text-wird-emerald hover:bg-wird-emerald hover:text-white"
                >
                  <Headphones className="h-3.5 w-3.5" />
                  <span>استماع</span>
                </button>
              </div>
            </div>

            <div className="gold-hairline my-4" />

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
                    {toArabicDigits(surahCards.reduce((s, c) => s + c.reviewCount, 0))} • ملاحظة: لا تُعدّ السورة
                    «مستقرة» بمجرد نجاح بطاقة واحدة، بل بتكرار الاسترجاع الناجح عبر آياتها.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Verbatim Uthmani Mushaf Verses Display */}
          <div className="wird-card p-5 sm:p-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-wird-surfaceAlt/50 px-3.5 py-2 text-[11px] text-wird-muted">
              <span className="inline-flex items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5 text-wird-emerald" />
                <span>اضغط على <strong className="text-wird-text">أي كلمة</strong> داخل الآية لسماع نطقها منفردةً فقط</span>
              </span>
              <span>التفسير المتاح: التفسير الميسّر</span>
            </div>

            {/* Official Bismillah from Tanzil (shown for every surah that carries it, i.e., all except Al-Fatihah 1 & At-Tawbah 9) */}
            {surahText.bismillah && (
              <div className="mb-6 rounded-xl bg-wird-surfaceAlt/50 py-4 text-center">
                <p className="quran-text text-2xl text-wird-emerald sm:text-3xl">{surahText.bismillah}</p>
              </div>
            )}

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
                          onClick={() => toggleVerseTafsir(verse.number)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                            showAllTafsir || openTafsirVerses.has(verse.number)
                              ? 'border-wird-gold bg-wird-goldSoft text-wird-gold'
                              : 'border-wird-border text-wird-muted hover:border-wird-gold hover:text-wird-text'
                          }`}
                          title="عرض التفسير الميسّر لهذه الآية"
                        >
                          <BookOpenText className="h-3.5 w-3.5" />
                          <span>تفسير</span>
                        </button>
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

                    {/* Verbatim Tanzil Uthmani / Verified Tajweed Verse Text (click any word to hear pronunciation) */}
                    <p className={`quran-text ${fontSizeClass} text-wird-text`}>
                      <QuranVerseText
                        surahNumber={surahMeta.number}
                        verseNumber={verse.number}
                        plainText={verse.text}
                      />
                    </p>

                    {(showAllTafsir || openTafsirVerses.has(verse.number)) && (
                      <VerseTafsirBox
                        surahNumber={surahMeta.number}
                        startVerse={verse.number}
                        compact
                      />
                    )}
                  </article>
                );
              })}
            </div>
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
