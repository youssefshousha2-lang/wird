import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  FileText,
  Layers,
  Plus,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useWird } from '../context/WirdContext';
import { CARD_TYPE_META, FlashcardItem } from '../components/FlashcardItem';
import { TajweedControls } from '../components/TajweedControls';
import {
  computeCardPriority,
  formatIntervalArabic,
  isCardDue,
} from '../services/srsEngine';
import { getSurahMushafPages, toArabicDigits } from '../services/quranService';
import { QuranAttributionBadge } from '../components/QuranAttributionBadge';
import type { CardType, RecallRating } from '../types/models';

type FilterMode = 'due' | 'all' | 'weak' | CardType;

export const FlashcardsView: React.FC = () => {
  const {
    quranMeta,
    quranUthmani,
    passages,
    flashcards,
    errorNotes,
    flashcardFilterPreset,
    rateFlashcard,
    manualRescheduleCard,
    createCustomFlashcard,
    createPageFlashcardsBundle,
    setActiveView,
  } = useWird();

  const [filter, setFilter] = useState<FilterMode>(flashcardFilterPreset);
  const [selectedSurah, setSelectedSurah] = useState<number | 'all'>('all');
  const [showTypeFiltersMobile, setShowTypeFiltersMobile] = useState(false);
  const [viewMode, setViewMode] = useState<'practice' | 'schedule'>('practice');
  const [cardIndex, setCardIndex] = useState(0);
  const [lastFeedback, setLastFeedback] = useState<string | null>(null);
  const [requeueIds, setRequeueIds] = useState<string[]>([]);

  // Custom flashcard modal state (supports both Mushaf Page mode & custom verse mode)
  const [createOpen, setCreateOpen] = useState(false);
  const [createMode, setCreateMode] = useState<'page' | 'verse'>('page');
  const [newSurah, setNewSurah] = useState(67); // Default to Surah Al-Mulk for easy page selection
  const [selectedPageNum, setSelectedPageNum] = useState<number>(562);
  const [pageIncludeVerseCards, setPageIncludeVerseCards] = useState(true);
  const [pageMarkMemorized, setPageMarkMemorized] = useState(true);
  const [newVerse, setNewVerse] = useState(1);
  const [newEndVerse, setNewEndVerse] = useState(5);
  const [newCompareSurah, setNewCompareSurah] = useState(2);
  const [newCompareVerse, setNewCompareVerse] = useState(1);
  const [newType, setNewType] = useState<CardType>('verse_beginning');
  const [newNote, setNewNote] = useState('');

  const availableSurahPages = useMemo(() => {
    if (!quranUthmani) return [];
    return getSurahMushafPages(quranUthmani, newSurah);
  }, [newSurah, quranUthmani]);

  useEffect(() => {
    if (availableSurahPages.length > 0 && !availableSurahPages.some((p) => p.page === selectedPageNum)) {
      setSelectedPageNum(availableSurahPages[0].page);
    }
  }, [availableSurahPages, selectedPageNum]);

  useEffect(() => {
    setFilter(flashcardFilterPreset);
    setCardIndex(0);
  }, [flashcardFilterPreset]);

  const surahBuckets = useMemo(() => {
    const now = new Date();
    const map = new Map<
      number,
      { surahNumber: number; nameArabic: string; total: number; due: number; weak: number }
    >();
    for (const c of flashcards) {
      const cur = map.get(c.surahNumber) ?? {
        surahNumber: c.surahNumber,
        nameArabic: quranMeta?.surahs[c.surahNumber - 1]?.nameArabic ?? `${c.surahNumber}`,
        total: 0,
        due: 0,
        weak: 0,
      };
      cur.total += 1;
      if (isCardDue(c, now) || requeueIds.includes(c.id)) cur.due += 1;
      if (c.mistakeCount > 0 || c.difficulty >= 4) cur.weak += 1;
      map.set(c.surahNumber, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.surahNumber - b.surahNumber);
  }, [flashcards, quranMeta, requeueIds]);

  // Reset surah selection if that surah no longer has cards
  useEffect(() => {
    if (selectedSurah !== 'all' && !surahBuckets.some((b) => b.surahNumber === selectedSurah)) {
      setSelectedSurah('all');
    }
  }, [selectedSurah, surahBuckets]);

  const orderedCards = useMemo(() => {
    const now = new Date();
    const list = flashcards.filter((c) => {
      if (selectedSurah !== 'all' && c.surahNumber !== selectedSurah) return false;
      if (filter === 'all') return true;
      if (filter === 'due') return isCardDue(c, now) || requeueIds.includes(c.id);
      if (filter === 'weak') return c.mistakeCount > 0 || c.difficulty >= 4;
      return c.cardType === filter;
    });
    return list.sort(
      (a, b) =>
        computeCardPriority(b, passages, errorNotes, now) -
        computeCardPriority(a, passages, errorNotes, now)
    );
  }, [errorNotes, filter, flashcards, passages, requeueIds, selectedSurah]);

  const safeIndex = Math.min(cardIndex, Math.max(0, orderedCards.length - 1));
  const currentCard = orderedCards[safeIndex] ?? null;

  const handleRate = async (rating: RecallRating, note?: string) => {
    if (!currentCard) return;
    const res = await rateFlashcard(currentCard.id, rating, note);
    if (res) {
      setLastFeedback(res.explanationArabic);
      if (res.requeueInSession) {
        setRequeueIds((prev) => (prev.includes(currentCard.id) ? prev : [...prev, currentCard.id]));
      } else {
        setRequeueIds((prev) => prev.filter((id) => id !== currentCard.id));
      }
    }
    if (safeIndex < orderedCards.length - 1) {
      setCardIndex((i) => i + 1);
    } else {
      setCardIndex(0);
    }
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quranMeta) return;

    if (createMode === 'page') {
      const pageSlice = availableSurahPages.find((p) => p.page === selectedPageNum) ?? availableSurahPages[0];
      if (!pageSlice) return;
      const created = await createPageFlashcardsBundle({
        surahNumber: newSurah,
        pageNumber: pageSlice.page,
        startVerse: pageSlice.startVerse,
        endVerse: pageSlice.endVerse,
        includeVerseCards: pageIncludeVerseCards,
        markPageAsMemorized: pageMarkMemorized,
      });
      setCreateOpen(false);
      setSelectedSurah(newSurah);
      setFilter('all');
      setCardIndex(0);
      setLastFeedback(
        `تم إنشاء ${toArabicDigits(created.length)} بطاقة لصفحة ${toArabicDigits(pageSlice.page)} من سورة ${quranMeta.surahs[newSurah - 1]?.nameArabic ?? ''} (آية ${toArabicDigits(pageSlice.startVerse)}–${toArabicDigits(pageSlice.endVerse)}).`
      );
      return;
    }

    const sMeta = quranMeta.surahs[newSurah - 1];
    const maxV = sMeta?.ayahCount ?? 1;
    const v = Math.max(1, Math.min(maxV, newVerse));
    await createCustomFlashcard({
      surahNumber: newSurah,
      verseNumber: v,
      endVerseNumber: newType === 'full_passage' ? Math.min(maxV, Math.max(v, newEndVerse)) : undefined,
      compareSurahNumber: newType === 'similar_verses' ? newCompareSurah : undefined,
      compareVerseNumber: newType === 'similar_verses' ? newCompareVerse : undefined,
      cardType: newType,
      personalNote: newNote.trim() || undefined,
    });
    setCreateOpen(false);
    setNewNote('');
    setSelectedSurah(newSurah);
    setFilter(newType);
    setCardIndex(0);
  };

  const filterChips: Array<{ id: FilterMode; label: string }> = [
    { id: 'due', label: 'المستحقة اليوم' },
    { id: 'weak', label: 'الآيات الضعيفة' },
    { id: 'all', label: 'جميع البطاقات' },
    { id: 'verse_beginning', label: 'بداية الآية' },
    { id: 'continue_verse', label: 'أكمل الآية' },
    { id: 'next_verse', label: 'الآية التالية' },
    { id: 'random_recall', label: 'استرجاع عشوائي' },
    { id: 'similar_verses', label: 'المتشابهات' },
    { id: 'full_passage', label: 'تسميع مقطع' },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header (clean & airy on mobile) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h1 className="text-xl font-bold text-wird-text sm:text-2xl">بطاقات الاسترجاع</h1>
          <p className="mt-0.5 hidden text-xs text-wird-muted sm:block">
            تدريب مركّز بـ ٦ أنماط استرجاع مقسّمة حسب السور مع جدولة تكرار متباعد شفافة
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div className="hidden sm:block">
            <TajweedControls />
          </div>
          <div className="inline-flex rounded-xl border border-wird-border bg-wird-surface p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setViewMode('practice')}
              className={`rounded-lg px-3 py-1.5 transition ${
                viewMode === 'practice' ? 'bg-wird-emerald text-white' : 'text-wird-muted hover:text-wird-text'
              }`}
            >
              التدريب
            </button>
            <button
              type="button"
              onClick={() => setViewMode('schedule')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition ${
                viewMode === 'schedule' ? 'bg-wird-emerald text-white' : 'text-wird-muted hover:text-wird-text'
              }`}
            >
              <CalendarClock className="h-3.5 w-3.5" />
              <span>الجدول</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setCreateMode('page');
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-wird-emerald/40 bg-wird-emeraldSoft/60 px-3 py-2 text-xs font-semibold text-wird-emerald transition hover:bg-wird-emerald hover:text-white"
          >
            <Plus className="h-4 w-4" />
            <span>جديد</span>
          </button>
        </div>
      </div>

      {/* Surah Breakdown & Filter Bar (choose a single Surah like سورة النبأ to practice ONLY its flashcards!) */}
      {surahBuckets.length > 0 && (
        <section className="wird-card space-y-2.5 p-3.5 sm:p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <label
                htmlFor="flashcard-surah-filter"
                className="shrink-0 text-xs font-bold text-wird-text"
              >
                السورة:
              </label>
              <select
                id="flashcard-surah-filter"
                aria-label="تصفية البطاقات حسب السورة"
                value={selectedSurah === 'all' ? 'all' : String(selectedSurah)}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedSurah(val === 'all' ? 'all' : Number(val));
                  setCardIndex(0);
                  setLastFeedback(null);
                }}
                className="min-w-0 flex-1 rounded-xl border border-wird-border bg-wird-bg px-3 py-2 text-xs font-semibold text-wird-text outline-none focus:border-wird-emerald sm:w-64 sm:flex-none"
              >
                <option value="all">
                  جميع السور المحفوظة ({toArabicDigits(flashcards.length)} بطاقة)
                </option>
                {surahBuckets.map((b) => (
                  <option key={b.surahNumber} value={b.surahNumber}>
                    {toArabicDigits(b.surahNumber)}. سورة {b.nameArabic} ({toArabicDigits(b.total)} بطاقة
                    {b.due > 0 ? ` • ${toArabicDigits(b.due)} مستحقة` : ''})
                  </option>
                ))}
              </select>
            </div>

            {/* Primary status tabs + optional type filters */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'due', label: 'المستحقة' },
                  { id: 'weak', label: 'الضعيفة' },
                  { id: 'all', label: 'الكل' },
                ] as Array<{ id: FilterMode; label: string }>
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => {
                    setFilter(chip.id);
                    setCardIndex(0);
                    setLastFeedback(null);
                  }}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    filter === chip.id
                      ? 'border-wird-emerald bg-wird-emerald text-white'
                      : 'border-wird-border bg-wird-surface text-wird-muted hover:border-wird-emerald/50'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowTypeFiltersMobile((v) => !v)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium sm:hidden ${
                  showTypeFiltersMobile || !['due', 'weak', 'all'].includes(filter)
                    ? 'border-wird-emerald bg-wird-emeraldSoft text-wird-emerald'
                    : 'border-wird-border text-wird-muted'
                }`}
              >
                أنماط البطاقات ▾
              </button>
            </div>
          </div>

          {/* Quick 1-Tap Surah Pills (horizontal scroll on mobile — zero wrapping clutter!) */}
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => {
                setSelectedSurah('all');
                setCardIndex(0);
              }}
              className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                selectedSurah === 'all'
                  ? 'border-wird-emerald bg-wird-emeraldSoft text-wird-emerald'
                  : 'border-wird-border bg-wird-bg text-wird-muted hover:text-wird-text'
              }`}
            >
              الكل ({toArabicDigits(flashcards.length)})
            </button>
            {surahBuckets.slice(0, 18).map((b) => (
              <button
                key={b.surahNumber}
                type="button"
                onClick={() => {
                  setSelectedSurah(b.surahNumber);
                  setCardIndex(0);
                  setLastFeedback(null);
                }}
                className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                  selectedSurah === b.surahNumber
                    ? 'border-wird-emerald bg-wird-emerald text-white'
                    : 'border-wird-border bg-wird-bg text-wird-muted hover:border-wird-emerald/50 hover:text-wird-text'
                }`}
              >
                {b.nameArabic} ({toArabicDigits(b.total)})
              </button>
            ))}
          </div>

          {/* Card-type filter chips (always shown on desktop, expandable on mobile to keep phone screen uncluttered) */}
          <div className={`${showTypeFiltersMobile ? 'flex' : 'hidden'} flex-wrap gap-1.5 pt-1 sm:flex`}>
            {filterChips.slice(3).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  setFilter(chip.id);
                  setCardIndex(0);
                  setLastFeedback(null);
                }}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                  filter === chip.id
                    ? 'border-wird-emerald bg-wird-emerald text-white'
                    : 'border-wird-border bg-wird-surface text-wird-muted hover:border-wird-emerald/50 hover:text-wird-text'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Transparent SRS Feedback Toast */}
      {lastFeedback && viewMode === 'practice' && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-wird-emerald/30 bg-wird-emeraldSoft/60 px-4 py-2.5 text-xs text-wird-emerald">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{lastFeedback}</span>
          </span>
          <button
            type="button"
            onClick={() => setLastFeedback(null)}
            className="text-wird-muted hover:text-wird-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Mode 1: Active Practice */}
      {viewMode === 'practice' && (
        <>
          {flashcards.length === 0 ? (
            <div className="wird-card p-10 text-center">
              <Layers className="mx-auto h-10 w-10 text-wird-muted opacity-50" />
              <h2 className="mt-3 text-base font-bold text-wird-text">لا توجد بطاقات بعد</h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-wird-muted">
                حدّد السور التي حفظتها من قسم المصحف ليقوم وِرد بتوليد بطاقات الاسترجاع النشط تلقائياً.
              </p>
              <button
                type="button"
                onClick={() => setActiveView('library')}
                className="mt-4 rounded-xl bg-wird-emerald px-5 py-2.5 text-xs font-semibold text-white hover:bg-wird-emeraldHover"
              >
                فتح المصحف وتحديد المحفوظ
              </button>
            </div>
          ) : !currentCard ? (
            <div className="wird-card p-10 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-wird-emerald" />
              <h2 className="mt-3 text-base font-bold text-wird-text">
                لا توجد بطاقات مطابقة لهذا التصنيف حالياً
              </h2>
              <p className="mt-1 text-xs text-wird-muted">
                يمكنك عرض «جميع البطاقات» للتدريب الإضافي أو الانتقال إلى جدول المراجعة لتعديل المواعيد.
              </p>
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  setCardIndex(0);
                }}
                className="mt-4 rounded-xl bg-wird-emeraldSoft px-4 py-2 text-xs font-semibold text-wird-emerald hover:bg-wird-emerald hover:text-white"
              >
                عرض جميع البطاقات ({toArabicDigits(flashcards.length)})
              </button>
            </div>
          ) : (
            <FlashcardItem
              card={currentCard}
              positionLabel={`بطاقة ${toArabicDigits(safeIndex + 1)} من ${toArabicDigits(orderedCards.length)}`}
              onRate={handleRate}
              onPrev={() => setCardIndex((i) => Math.max(0, i - 1))}
              onNext={() => setCardIndex((i) => Math.min(orderedCards.length - 1, i + 1))}
              canPrev={safeIndex > 0}
              canNext={safeIndex < orderedCards.length - 1}
            />
          )}
        </>
      )}

      {/* Mode 2: Transparent Spaced Repetition Schedule Viewer & Manual Adjuster */}
      {viewMode === 'schedule' && (
        <section className="wird-card p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-wird-text">
                <SlidersHorizontal className="h-4 w-4 text-wird-emerald" />
                <span>جدول التكرار المتباعد الشفاف</span>
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-wird-muted">
                <strong>آلية الجدولة:</strong> «إعادة» تعيد البطاقة في نفس الجلسة ثم غداً • «صعب» يجدولها بعد يوم
                واحد تقريباً • «سهل» يبدأ بـ ٣ أيام ثم يتضاعف الفاصل تدريجياً (حتى ٩٠ يوماً كحد أقصى للمحافظة على
                التعاهد). يمكنك تعديل تاريخ المراجعة القادم يدوياً لأي بطاقة أدناه.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-right text-xs">
              <thead>
                <tr className="border-b border-wird-border text-wird-muted">
                  <th className="pb-2.5 font-semibold">السورة والآية</th>
                  <th className="pb-2.5 font-semibold">النمط</th>
                  <th className="pb-2.5 font-semibold">الفاصل الحالي</th>
                  <th className="pb-2.5 font-semibold">المراجعات / الأخطاء</th>
                  <th className="pb-2.5 font-semibold">موعد المراجعة القادم (قابل للتعديل)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-wird-border/60">
                {orderedCards.slice(0, 60).map((c) => {
                  const sName = quranMeta?.surahs[c.surahNumber - 1]?.nameArabic ?? '';
                  const dateInputValue = c.nextReviewAt.slice(0, 10);
                  const due = isCardDue(c);
                  return (
                    <tr key={c.id} className="hover:bg-wird-surfaceAlt/40">
                      <td className="py-2.5 font-semibold text-wird-text">
                        سورة {sName} — آية {toArabicDigits(c.verseNumber)}
                        {c.endVerseNumber ? `–${toArabicDigits(c.endVerseNumber)}` : ''}
                      </td>
                      <td className="py-2.5 text-wird-muted">{CARD_TYPE_META[c.cardType].label}</td>
                      <td className="py-2.5">
                        <span className="rounded-full bg-wird-surfaceAlt px-2.5 py-0.5 text-wird-text">
                          {formatIntervalArabic(c.intervalDays)}
                        </span>
                      </td>
                      <td className="py-2.5 text-wird-muted">
                        {toArabicDigits(c.reviewCount)} مراجعة •{' '}
                        <span className={c.mistakeCount > 0 ? 'font-semibold text-wird-danger' : ''}>
                          {toArabicDigits(c.mistakeCount)} أخطاء
                        </span>
                      </td>
                      <td className="py-2.5">
                        <div className="flex items-center gap-2">
                          <input
                            type="date"
                            value={dateInputValue}
                            onChange={(e) => {
                              if (e.target.value) {
                                manualRescheduleCard(c.id, new Date(`${e.target.value}T08:00:00`).toISOString());
                              }
                            }}
                            className="rounded-lg border border-wird-border bg-wird-bg px-2.5 py-1 text-xs text-wird-text"
                          />
                          {due && (
                            <span className="rounded-full bg-wird-emeraldSoft px-2 py-0.5 text-[10px] font-semibold text-wird-emerald">
                              مستحقة
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Create Custom / Mushaf Page Flashcard Modal */}
      {createOpen && quranMeta && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <form onSubmit={handleCreateCustom} className="wird-card max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-wird-text">إنشاء فلاش كارد (لصفحة محفوظة أو آية)</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-wird-muted hover:text-wird-text"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Mode Switcher: Mushaf Page vs Custom Verse */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-wird-border bg-wird-surfaceAlt/60 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setCreateMode('page')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                  createMode === 'page' ? 'bg-wird-emerald text-white' : 'text-wird-muted hover:text-wird-text'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>صفحة من المصحف</span>
              </button>
              <button
                type="button"
                onClick={() => setCreateMode('verse')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                  createMode === 'verse' ? 'bg-wird-emerald text-white' : 'text-wird-muted hover:text-wird-text'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>آية أو نطاق مخصص</span>
              </button>
            </div>

            {createMode === 'page' ? (
              <div className="space-y-3.5">
                <label className="block text-xs">
                  <span className="mb-1 block font-medium text-wird-muted">اختر السورة (مثال: سورة الملك)</span>
                  <select
                    value={newSurah}
                    onChange={(e) => setNewSurah(Number(e.target.value))}
                    className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2 text-sm text-wird-text"
                  >
                    {quranMeta.surahs.map((s) => (
                      <option key={s.number} value={s.number}>
                        {toArabicDigits(s.number)}. سورة {s.nameArabic}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs">
                  <span className="mb-1 block font-medium text-wird-muted">اختر الصفحة المحفوظة في المصحف</span>
                  <select
                    value={selectedPageNum}
                    onChange={(e) => setSelectedPageNum(Number(e.target.value))}
                    className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2 text-sm text-wird-text"
                  >
                    {availableSurahPages.map((pg) => (
                      <option key={pg.page} value={pg.page}>
                        صفحة {toArabicDigits(pg.page)} — الآيات {toArabicDigits(pg.startVerse)} إلى{' '}
                        {toArabicDigits(pg.endVerse)} ({toArabicDigits(pg.verseCount)} آية)
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-2 rounded-xl border border-wird-border bg-wird-surfaceAlt/50 p-3 text-xs">
                  <label className="flex cursor-pointer items-center gap-2 text-wird-text">
                    <input
                      type="checkbox"
                      checked={pageIncludeVerseCards}
                      onChange={(e) => setPageIncludeVerseCards(e.target.checked)}
                      className="h-4 w-4 accent-wird-emerald"
                    />
                    <span>إنشاء بطاقات متنوعة لآيات الصفحة (بداية / إكمال / الآية التالية) بجانب بطاقة تسميع الصفحة كاملة</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-wird-text">
                    <input
                      type="checkbox"
                      checked={pageMarkMemorized}
                      onChange={(e) => setPageMarkMemorized(e.target.checked)}
                      className="h-4 w-4 accent-wird-emerald"
                    />
                    <span>تسجيل هذه الصفحة كمحفوظة تلقائياً في سجل الحفظ</span>
                  </label>
                </div>
              </div>
            ) : (
              <>
                <label className="block text-xs">
                  <span className="mb-1 block font-medium text-wird-muted">نمط البطاقة</span>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as CardType)}
                    className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2 text-sm text-wird-text"
                  >
                    {Object.entries(CARD_TYPE_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs">
                    <span className="mb-1 block font-medium text-wird-muted">السورة</span>
                    <select
                      value={newSurah}
                      onChange={(e) => {
                        setNewSurah(Number(e.target.value));
                        setNewVerse(1);
                      }}
                      className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2 text-sm text-wird-text"
                    >
                      {quranMeta.surahs.map((s) => (
                        <option key={s.number} value={s.number}>
                          {toArabicDigits(s.number)}. {s.nameArabic}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="text-xs">
                    <span className="mb-1 block font-medium text-wird-muted">رقم الآية</span>
                    <input
                      type="number"
                      min={1}
                      max={quranMeta.surahs[newSurah - 1]?.ayahCount ?? 286}
                      value={newVerse}
                      onChange={(e) => setNewVerse(Number(e.target.value))}
                      className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2 text-sm text-wird-text"
                    />
                  </label>
                </div>

                {newType === 'full_passage' && (
                  <label className="block text-xs">
                    <span className="mb-1 block font-medium text-wird-muted">إلى الآية رقم</span>
                    <input
                      type="number"
                      min={newVerse}
                      max={quranMeta.surahs[newSurah - 1]?.ayahCount ?? 286}
                      value={newEndVerse}
                      onChange={(e) => setNewEndVerse(Number(e.target.value))}
                      className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2 text-sm text-wird-text"
                    />
                  </label>
                )}

                {newType === 'similar_verses' && (
                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-wird-surfaceAlt/50 p-3">
                    <label className="text-xs">
                      <span className="mb-1 block font-medium text-wird-muted">السورة المقابلة</span>
                      <select
                        value={newCompareSurah}
                        onChange={(e) => setNewCompareSurah(Number(e.target.value))}
                        className="w-full rounded-lg border border-wird-border bg-wird-surface px-2 py-1.5 text-xs text-wird-text"
                      >
                        {quranMeta.surahs.map((s) => (
                          <option key={s.number} value={s.number}>
                            {toArabicDigits(s.number)}. {s.nameArabic}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs">
                      <span className="mb-1 block font-medium text-wird-muted">رقم الآية المقابلة</span>
                      <input
                        type="number"
                        min={1}
                        max={quranMeta.surahs[newCompareSurah - 1]?.ayahCount ?? 286}
                        value={newCompareVerse}
                        onChange={(e) => setNewCompareVerse(Number(e.target.value))}
                        className="w-full rounded-lg border border-wird-border bg-wird-surface px-2 py-1.5 text-xs text-wird-text"
                      />
                    </label>
                  </div>
                )}

                <label className="block text-xs">
                  <span className="mb-1 block font-medium text-wird-muted">ملاحظة شخصية (اختياري)</span>
                  <input
                    type="text"
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="ضابط أو تنبيه مختصر..."
                    className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2 text-sm text-wird-text"
                  />
                </label>
              </>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-xl border border-wird-border px-4 py-2 text-xs font-medium text-wird-muted"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="rounded-xl bg-wird-emerald px-5 py-2 text-xs font-semibold text-white hover:bg-wird-emeraldHover"
              >
                {createMode === 'page' ? 'إنشاء فلاش كاردز الصفحة' : 'إنشاء البطاقة'}
              </button>
            </div>
          </form>
        </div>
      )}

      <QuranAttributionBadge />
    </div>
  );
};
