import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BookOpenText,
  Check,
  Eye,
  NotebookPen,
  RotateCcw,
  Save,
} from 'lucide-react';
import { useWird } from '../context/WirdContext';
import {
  getVerse,
  getVerseRange,
  toArabicDigits,
} from '../services/quranService';
import { formatIntervalArabic, previewNextIntervals } from '../services/srsEngine';
import { VerseAudioMiniPlayer } from './VerseAudioMiniPlayer';
import { QuranVerseText } from './QuranVerseText';
import { TajweedControls } from './TajweedControls';
import { VerseTafsirBox } from './VerseTafsirBox';
import type { CardType, ErrorCategory, Flashcard, RecallRating } from '../types/models';

export const CARD_TYPE_META: Record<
  CardType,
  { label: string; promptInstruction: string; badgeClass: string }
> = {
  verse_beginning: {
    label: 'بداية الآية',
    promptInstruction: 'استحضر بقية الآية الكريمة من ذاكرتك قبل إظهار النص.',
    badgeClass: 'bg-wird-emeraldSoft text-wird-emerald',
  },
  continue_verse: {
    label: 'أكمل الآية',
    promptInstruction: 'اقرأ المقطع التالي ثم أكمل الآية غيباً حتى ختامها.',
    badgeClass: 'bg-wird-emeraldSoft text-wird-emerald',
  },
  next_verse: {
    label: 'الآية التالية',
    promptInstruction: 'اقرأ الآية المعروضة ثم استرجع الآية التي تليها مباشرةً من ذاكرتك.',
    badgeClass: 'bg-wird-goldSoft text-wird-gold',
  },
  random_recall: {
    label: 'استرجاع عشوائي',
    promptInstruction: 'استحضر نص الآية الكريمة بناءً على اسم السورة ورقم الآية فقط.',
    badgeClass: 'bg-wird-surfaceAlt text-wird-text',
  },
  similar_verses: {
    label: 'المتشابهات',
    promptInstruction: 'قارن بين الموضعين المتشابهين وحدّد مواضع الاختلاف بدقة قبل الكشف.',
    badgeClass: 'bg-wird-amberSoft text-wird-amber',
  },
  full_passage: {
    label: 'تسميع مقطع كامل',
    promptInstruction: 'اتلُ المقطع المحدد غيباً بصوتك أو في نفسك، ثم اكشف المصحف للمطابقة.',
    badgeClass: 'bg-wird-goldSoft text-wird-gold',
  },
};

interface FlashcardItemProps {
  card: Flashcard;
  positionLabel?: string;
  onRate: (rating: RecallRating, note?: string) => Promise<void> | void;
  onPrev?: () => void;
  onNext?: () => void;
  canPrev?: boolean;
  canNext?: boolean;
  showRecurringErrorAction?: boolean;
}

export const FlashcardItem: React.FC<FlashcardItemProps> = ({
  card,
  positionLabel,
  onRate,
  onPrev,
  onNext,
  canPrev = false,
  canNext = false,
  showRecurringErrorAction = true,
}) => {
  const {
    quranMeta,
    quranUthmani,
    settings,
    updateFlashcardNote,
    addOrIncrementErrorNote,
    openInLibrary,
  } = useWird();

  const [revealed, setRevealed] = useState(false);
  const [showTafsir, setShowTafsir] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState(card.personalNote ?? '');
  const [noteSavedFeedback, setNoteSavedFeedback] = useState(false);
  const [errorLoggedFeedback, setErrorLoggedFeedback] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reset reveal state whenever card changes — NEVER leak answer early!
  useEffect(() => {
    setRevealed(false);
    setShowTafsir(false);
    setNoteDraft(card.personalNote ?? '');
    setNoteSavedFeedback(false);
    setErrorLoggedFeedback(false);
    setNoteOpen(false);
  }, [card.id, card.personalNote]);

  const surahMeta = quranMeta?.surahs[card.surahNumber - 1];
  const compareSurahMeta = card.compareSurahNumber
    ? quranMeta?.surahs[card.compareSurahNumber - 1]
    : undefined;

  const primaryVerse = useMemo(
    () => (quranUthmani ? getVerse(quranUthmani, card.surahNumber, card.verseNumber) : undefined),
    [card.surahNumber, card.verseNumber, quranUthmani]
  );

  const nextVerseObj = useMemo(() => {
    if (!quranUthmani || card.cardType !== 'next_verse') return undefined;
    return getVerse(quranUthmani, card.surahNumber, card.verseNumber + 1);
  }, [card.cardType, card.surahNumber, card.verseNumber, quranUthmani]);

  const compareVerseObj = useMemo(() => {
    if (!quranUthmani || !card.compareSurahNumber || !card.compareVerseNumber) return undefined;
    return getVerse(quranUthmani, card.compareSurahNumber, card.compareVerseNumber);
  }, [card.compareSurahNumber, card.compareVerseNumber, quranUthmani]);

  const passageVerses = useMemo(() => {
    if (!quranUthmani || card.cardType !== 'full_passage') return [];
    const end = card.endVerseNumber ?? Math.min(surahMeta?.ayahCount ?? card.verseNumber, card.verseNumber + 4);
    return getVerseRange(quranUthmani, card.surahNumber, card.verseNumber, end);
  }, [card.cardType, card.endVerseNumber, card.surahNumber, card.verseNumber, quranUthmani, surahMeta]);

  const schedulePreview = useMemo(() => previewNextIntervals(card), [card]);
  const typeMeta = CARD_TYPE_META[card.cardType];

  const fontSizeClass =
    settings.quranFontSize === 'xlarge'
      ? 'quran-size-xlarge'
      : settings.quranFontSize === 'normal'
      ? 'quran-size-normal'
      : 'quran-size-large';

  const handleRate = async (rating: RecallRating) => {
    setIsSubmitting(true);
    try {
      await onRate(rating, noteDraft !== (card.personalNote ?? '') ? noteDraft : undefined);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveNote = async () => {
    await updateFlashcardNote(card.id, noteDraft);
    setNoteSavedFeedback(true);
    setTimeout(() => setNoteSavedFeedback(false), 2000);
  };

  const handleMarkRecurringError = async () => {
    const category: ErrorCategory =
      card.cardType === 'similar_verses'
        ? 'similar_verses'
        : card.cardType === 'verse_beginning'
        ? 'confusing_beginning'
        : 'frequently_forgotten';

    await addOrIncrementErrorNote({
      surahNumber: card.surahNumber,
      verseNumber: card.verseNumber,
      compareSurahNumber: card.compareSurahNumber,
      compareVerseNumber: card.compareVerseNumber,
      category,
      note:
        noteDraft.trim() ||
        `تعثّر متكرر في بطاقة «${typeMeta.label}» — سورة ${surahMeta?.nameArabic ?? ''} الآية ${card.verseNumber}`,
      summary: `تسجيل خطأ متكرر من بطاقة ${typeMeta.label}`,
    });
    setErrorLoggedFeedback(true);
  };

  if (!surahMeta || !primaryVerse) {
    return null;
  }

  const endVerseForAudio =
    card.cardType === 'full_passage'
      ? card.endVerseNumber ?? card.verseNumber
      : card.cardType === 'next_verse' && nextVerseObj
      ? nextVerseObj.number
      : card.verseNumber;

  return (
    <div className="wird-card overflow-hidden">
      {/* Top Card Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-wird-border bg-wird-surfaceAlt/50 px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${typeMeta.badgeClass}`}>
            {typeMeta.label}
          </span>
          <span className="text-xs font-semibold text-wird-text">
            سورة {surahMeta.nameArabic} — الآية {toArabicDigits(card.verseNumber)}
            {card.cardType === 'full_passage' && card.endVerseNumber
              ? ` إلى ${toArabicDigits(card.endVerseNumber)}`
              : ''}
          </span>
          {card.mistakeCount > 0 && (
            <span className="rounded-full bg-wird-dangerSoft px-2 py-0.5 text-[11px] font-medium text-wird-danger">
              أخطاء سابقة: {toArabicDigits(card.mistakeCount)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-wird-muted">
          <TajweedControls compact />
          {positionLabel && <span className="font-medium text-wird-text">{positionLabel}</span>}
          <span className="hidden sm:inline">
            • الفاصل الحالي: {formatIntervalArabic(card.intervalDays)}
          </span>
        </div>
      </div>

      {/* Prompt Body */}
      <div className="space-y-5 p-5 sm:p-7">
        <p className="text-xs font-medium text-wird-muted">{typeMeta.promptInstruction}</p>

        {/* Prompt Surface (STRICT: Never exposes the target answer before Reveal! Full Tajweed support on all prompts) */}
        <div className="rounded-2xl border border-wird-border bg-wird-bg/80 p-5 sm:p-7">
          {card.cardType === 'verse_beginning' && (
            <div className="text-center">
              <p className={`quran-text ${fontSizeClass} text-wird-text`}>
                <QuranVerseText
                  surahNumber={card.surahNumber}
                  verseNumber={primaryVerse.number}
                  plainText={primaryVerse.text}
                  sliceMode="beginning"
                  showEndMark={false}
                />
                <span className="mx-2 inline-block text-wird-gold">...</span>
              </p>
              <p className="mt-2 text-xs text-wird-muted">أكمل الآية كاملة من حفظك</p>
            </div>
          )}

          {card.cardType === 'continue_verse' && (
            <div className="text-center">
              <p className={`quran-text ${fontSizeClass} text-wird-text`}>
                <QuranVerseText
                  surahNumber={card.surahNumber}
                  verseNumber={primaryVerse.number}
                  plainText={primaryVerse.text}
                  sliceMode="fragment"
                  showEndMark={false}
                />
                <span className="mx-2 inline-block text-wird-gold">...</span>
              </p>
              <p className="mt-2 text-xs text-wird-muted">أكمل الجزء المتبقي من الآية</p>
            </div>
          )}

          {card.cardType === 'next_verse' && (
            <div className="space-y-3 text-center">
              <p className="text-xs font-semibold text-wird-emerald">
                الآية {toArabicDigits(primaryVerse.number)}:
              </p>
              <p className={`quran-text ${fontSizeClass} text-wird-text`}>
                <QuranVerseText
                  surahNumber={card.surahNumber}
                  verseNumber={primaryVerse.number}
                  plainText={primaryVerse.text}
                />
              </p>
              <div className="gold-hairline mx-auto my-3 max-w-xs" />
              <p className="text-sm font-semibold text-wird-gold">
                ما الآية التالية (رقم {toArabicDigits(primaryVerse.number + 1)})؟
              </p>
            </div>
          )}

          {card.cardType === 'random_recall' && (
            <div className="py-4 text-center">
              <p className="text-xs font-medium text-wird-muted">استرجع غيباً:</p>
              <p className="mt-2 text-2xl font-bold text-wird-emerald sm:text-3xl">
                سورة {surahMeta.nameArabic} — الآية {toArabicDigits(card.verseNumber)}
              </p>
              <p className="mt-2 text-xs text-wird-muted">
                الجزء {toArabicDigits(primaryVerse.juz)} • صفحة {toArabicDigits(primaryVerse.page)}
              </p>
            </div>
          )}

          {card.cardType === 'similar_verses' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-wird-emerald/30 bg-wird-surface p-4 text-center">
                  <span className="rounded-full bg-wird-emeraldSoft px-2.5 py-0.5 text-[11px] font-semibold text-wird-emerald">
                    الموضع الأول
                  </span>
                  <p className="mt-2 text-base font-bold text-wird-text">
                    سورة {surahMeta.nameArabic} — آية {toArabicDigits(card.verseNumber)}
                  </p>
                  <p className="quran-text mt-2 text-lg text-wird-text">
                    <QuranVerseText
                      surahNumber={card.surahNumber}
                      verseNumber={primaryVerse.number}
                      plainText={primaryVerse.text}
                      sliceMode="beginning"
                      showEndMark={false}
                    />{' '}
                    <span className="text-wird-gold">...</span>
                  </p>
                </div>
                <div className="rounded-xl border border-wird-gold/40 bg-wird-surface p-4 text-center">
                  <span className="rounded-full bg-wird-goldSoft px-2.5 py-0.5 text-[11px] font-semibold text-wird-gold">
                    الموضع المقابل
                  </span>
                  <p className="mt-2 text-base font-bold text-wird-text">
                    سورة {compareSurahMeta?.nameArabic ?? ''} — آية{' '}
                    {toArabicDigits(card.compareVerseNumber ?? 1)}
                  </p>
                  <p className="quran-text mt-2 text-lg text-wird-text">
                    {compareVerseObj && card.compareSurahNumber ? (
                      <>
                        <QuranVerseText
                          surahNumber={card.compareSurahNumber}
                          verseNumber={compareVerseObj.number}
                          plainText={compareVerseObj.text}
                          sliceMode="beginning"
                          showEndMark={false}
                        />{' '}
                        <span className="text-wird-gold">...</span>
                      </>
                    ) : (
                      '...'
                    )}
                  </p>
                </div>
              </div>
              <p className="text-center text-xs text-wird-muted">
                اذكر الفرق اللفظي بين الموضعين واستحضر الآيتين كاملتين قبل الكشف.
              </p>
            </div>
          )}

          {card.cardType === 'full_passage' && (
            <div className="py-4 text-center">
              <p className="text-xs font-medium text-wird-muted">اتلُ المقطع التالي من الذاكرة:</p>
              <p className="mt-2 text-2xl font-bold text-wird-emerald sm:text-3xl">
                سورة {surahMeta.nameArabic}
              </p>
              <p className="mt-1 text-sm font-semibold text-wird-gold">
                من الآية {toArabicDigits(card.verseNumber)} إلى الآية{' '}
                {toArabicDigits(card.endVerseNumber ?? card.verseNumber)} (
                {toArabicDigits(passageVerses.length)} آيات • صفحة {toArabicDigits(primaryVerse.page)})
              </p>
              {card.personalNote && (
                <p className="mt-2 text-xs font-medium text-wird-text">{card.personalNote}</p>
              )}
              <p className="mt-2 text-xs text-wird-muted">
                أكمل تلاوة المقطع ثم اضغط «إظهار الإجابة» للتحقق من النص الموثّق.
              </p>
            </div>
          )}
        </div>

        {/* Optional Audio Player (Listen before attempting recall OR after reveal) */}
        <VerseAudioMiniPlayer
          surahNumber={card.surahNumber}
          startVerse={card.cardType === 'next_verse' && revealed && nextVerseObj ? nextVerseObj.number : card.verseNumber}
          endVerse={revealed ? endVerseForAudio : card.verseNumber}
          label={
            revealed
              ? 'استمع لتثبيت النطق والضبط'
              : 'الاستماع قبل محاولة الاسترجاع (اختياري)'
          }
        />

        {/* STRICT ACTIVE RECALL: Reveal Button before showing verified answer */}
        {!revealed ? (
          <div className="pt-1 text-center">
            <button
              type="button"
              onClick={() => setRevealed(true)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-wird-emerald px-6 py-3.5 text-sm font-bold text-white shadow-calm transition hover:bg-wird-emeraldHover sm:w-auto sm:min-w-[260px]"
            >
              <Eye className="h-4 w-4" />
              <span>إظهار الإجابة للتحقق</span>
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Verified Answer Reveal Box */}
            <div className="rounded-2xl border-2 border-wird-emerald/35 bg-wird-emeraldSoft/35 p-5 sm:p-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-wird-emerald">
                  النص القرآني الموثّق <span className="font-normal text-wird-muted">(اضغط أي كلمة لسماع نطقها)</span>
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTafsir((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      showTafsir
                        ? 'border-wird-gold bg-wird-goldSoft text-wird-gold'
                        : 'border-wird-border bg-wird-surface text-wird-text hover:border-wird-gold'
                    }`}
                  >
                    <BookOpenText className="h-3.5 w-3.5" />
                    <span>{showTafsir ? 'إخفاء التفسير' : 'التفسير الميسّر'}</span>
                  </button>
                  <TajweedControls compact />
                  <button
                    type="button"
                    onClick={() => openInLibrary(card.surahNumber, card.verseNumber)}
                    className="inline-flex items-center gap-1 text-wird-muted hover:text-wird-emerald"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>عرض في المصحف</span>
                  </button>
                </div>
              </div>

              {/* Render appropriate verified answer */}
              {card.cardType === 'next_verse' && nextVerseObj ? (
                <p className={`quran-text ${fontSizeClass} text-wird-text`}>
                  <QuranVerseText
                    surahNumber={card.surahNumber}
                    verseNumber={nextVerseObj.number}
                    plainText={nextVerseObj.text}
                  />
                </p>
              ) : card.cardType === 'full_passage' ? (
                <div className="space-y-3">
                  <p className={`quran-text ${fontSizeClass} text-wird-text`}>
                    {passageVerses.map((v) => (
                      <React.Fragment key={v.number}>
                        <QuranVerseText
                          surahNumber={card.surahNumber}
                          verseNumber={v.number}
                          plainText={v.text}
                        />{' '}
                      </React.Fragment>
                    ))}
                  </p>
                </div>
              ) : card.cardType === 'similar_verses' && compareVerseObj && card.compareSurahNumber ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-wird-border bg-wird-surface p-4">
                    <p className="mb-1.5 text-xs font-semibold text-wird-emerald">
                      سورة {surahMeta.nameArabic} — الآية {toArabicDigits(primaryVerse.number)}
                    </p>
                    <p className={`quran-text ${fontSizeClass} text-wird-text`}>
                      <QuranVerseText
                        surahNumber={card.surahNumber}
                        verseNumber={primaryVerse.number}
                        plainText={primaryVerse.text}
                        diffAgainstText={compareVerseObj.text}
                        diffHighlightClass="rounded bg-wird-goldSoft/80 px-1 underline decoration-wird-gold decoration-2 underline-offset-8"
                      />
                    </p>
                  </div>

                  <div className="rounded-xl border border-wird-border bg-wird-surface p-4">
                    <p className="mb-1.5 text-xs font-semibold text-wird-gold">
                      سورة {compareSurahMeta?.nameArabic ?? ''} — الآية {toArabicDigits(compareVerseObj.number)}
                    </p>
                    <p className={`quran-text ${fontSizeClass} text-wird-text`}>
                      <QuranVerseText
                        surahNumber={card.compareSurahNumber}
                        verseNumber={compareVerseObj.number}
                        plainText={compareVerseObj.text}
                        diffAgainstText={primaryVerse.text}
                        diffHighlightClass="rounded bg-wird-amberSoft/80 px-1 underline decoration-wird-amber decoration-2 underline-offset-8"
                      />
                    </p>
                  </div>

                  {card.personalNote && (
                    <p className="rounded-lg bg-wird-surfaceAlt px-3.5 py-2 text-xs text-wird-text">
                      <strong className="text-wird-gold">ضابط التفريق: </strong>
                      {card.personalNote}
                    </p>
                  )}
                </div>
              ) : (
                <p className={`quran-text ${fontSizeClass} text-wird-text`}>
                  <QuranVerseText
                    surahNumber={card.surahNumber}
                    verseNumber={primaryVerse.number}
                    plainText={primaryVerse.text}
                  />
                </p>
              )}

              {/* Verified Tafsir Al-Muyassar inside revealed flashcard */}
              {showTafsir && (
                <>
                  {card.cardType === 'next_verse' && nextVerseObj ? (
                    <VerseTafsirBox
                      surahNumber={card.surahNumber}
                      startVerse={nextVerseObj.number}
                      compact
                    />
                  ) : card.cardType === 'full_passage' ? (
                    <VerseTafsirBox
                      surahNumber={card.surahNumber}
                      startVerse={card.verseNumber}
                      endVerse={card.endVerseNumber ?? card.verseNumber}
                      compact
                    />
                  ) : card.cardType === 'similar_verses' && card.compareSurahNumber && card.compareVerseNumber ? (
                    <div className="space-y-2">
                      <VerseTafsirBox
                        surahNumber={card.surahNumber}
                        startVerse={card.verseNumber}
                        compact
                      />
                      <VerseTafsirBox
                        surahNumber={card.compareSurahNumber}
                        startVerse={card.compareVerseNumber}
                        compact
                      />
                    </div>
                  ) : (
                    <VerseTafsirBox
                      surahNumber={card.surahNumber}
                      startVerse={card.verseNumber}
                      compact
                    />
                  )}
                </>
              )}
            </div>

            {/* Spaced Repetition Rating Buttons with Transparent Intervals */}
            <div>
              <p className="mb-2.5 text-center text-xs font-semibold text-wird-muted">
                قيّم جودة استرجاعك لتحديد موعد المراجعة القادمة تلقائياً:
              </p>
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleRate('again')}
                  className="flex flex-col items-center rounded-xl border border-wird-danger/35 bg-wird-dangerSoft px-3 py-3 text-wird-danger transition hover:bg-wird-danger hover:text-white disabled:opacity-50"
                >
                  <RotateCcw className="mb-1 h-4 w-4" />
                  <span className="text-sm font-bold">إعادة</span>
                  <span className="mt-0.5 text-[11px] opacity-85">{schedulePreview.again.label}</span>
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleRate('hard')}
                  className="flex flex-col items-center rounded-xl border border-wird-amber/35 bg-wird-amberSoft px-3 py-3 text-wird-amber transition hover:bg-wird-amber hover:text-white disabled:opacity-50"
                >
                  <AlertTriangle className="mb-1 h-4 w-4" />
                  <span className="text-sm font-bold">صعب</span>
                  <span className="mt-0.5 text-[11px] opacity-85">بعد {schedulePreview.hard.label}</span>
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleRate('easy')}
                  className="flex flex-col items-center rounded-xl border border-wird-emerald/35 bg-wird-emeraldSoft px-3 py-3 text-wird-emerald transition hover:bg-wird-emerald hover:text-white disabled:opacity-50"
                >
                  <Check className="mb-1 h-4 w-4" />
                  <span className="text-sm font-bold">سهل</span>
                  <span className="mt-0.5 text-[11px] opacity-85">بعد {schedulePreview.easy.label}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Bottom Utility Row: Personal Note, Recurring Error, Prev/Next */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-wird-border/70 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setNoteOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-wird-border px-3 py-1.5 text-xs font-medium text-wird-muted hover:border-wird-emerald hover:text-wird-text"
            >
              <NotebookPen className="h-3.5 w-3.5" />
              <span>{card.personalNote ? 'تعديل الملاحظة الشخصية' : 'إضافة ملاحظة شخصية'}</span>
            </button>

            {showRecurringErrorAction && (
              <button
                type="button"
                onClick={handleMarkRecurringError}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  errorLoggedFeedback
                    ? 'border-wird-emerald bg-wird-emeraldSoft text-wird-emerald'
                    : 'border-wird-border text-wird-amber hover:border-wird-amber hover:bg-wird-amberSoft/50'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>{errorLoggedFeedback ? 'سُجّل في دفتر الأخطاء ✓' : 'تسجيل خطأ متكرر'}</span>
              </button>
            )}
          </div>

          {(onPrev || onNext) && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!canPrev}
                onClick={onPrev}
                className="inline-flex items-center gap-1 rounded-lg border border-wird-border px-3 py-1.5 text-xs font-medium text-wird-text transition hover:border-wird-emerald disabled:opacity-40"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                <span>السابق</span>
              </button>
              <button
                type="button"
                disabled={!canNext}
                onClick={onNext}
                className="inline-flex items-center gap-1 rounded-lg border border-wird-border px-3 py-1.5 text-xs font-medium text-wird-text transition hover:border-wird-emerald disabled:opacity-40"
              >
                <span>التالي</span>
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Collapsible Personal Note Editor */}
        {noteOpen && (
          <div className="rounded-xl border border-wird-border bg-wird-surfaceAlt/50 p-3.5">
            <label className="mb-1.5 block text-xs font-medium text-wird-muted">
              ملاحظة شخصية تُحفظ تلقائياً مع هذه البطاقة:
            </label>
            <textarea
              rows={2}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="مثال: اربط نهاية الآية بلفظ السورة..."
              className="w-full rounded-lg border border-wird-border bg-wird-surface p-2.5 text-xs text-wird-text focus:border-wird-emerald focus:outline-none"
            />
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[11px] text-wird-emerald">
                {noteSavedFeedback ? 'تم حفظ الملاحظة ✓' : ''}
              </span>
              <button
                type="button"
                onClick={handleSaveNote}
                className="inline-flex items-center gap-1 rounded-lg bg-wird-emerald px-3 py-1.5 text-xs font-semibold text-white hover:bg-wird-emeraldHover"
              >
                <Save className="h-3.5 w-3.5" />
                <span>حفظ الملاحظة</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
