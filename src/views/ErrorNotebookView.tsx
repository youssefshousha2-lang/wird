import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  BookOpenText,
  CheckCircle2,
  Eye,
  History,
  NotebookPen,
  PlayCircle,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useWird } from '../context/WirdContext';
import { getVerse, toArabicDigits } from '../services/quranService';
import { VerseAudioMiniPlayer } from '../components/VerseAudioMiniPlayer';
import { QuranVerseText } from '../components/QuranVerseText';
import { TajweedControls } from '../components/TajweedControls';
import { VerseTafsirBox } from '../components/VerseTafsirBox';
import { QuranAttributionBadge } from '../components/QuranAttributionBadge';
import type { ErrorCategory, ErrorNote } from '../types/models';

const CATEGORY_META: Record<ErrorCategory, { label: string; badge: string }> = {
  frequently_forgotten: { label: 'آيات كثيرة النسيان', badge: 'bg-wird-dangerSoft text-wird-danger' },
  confusing_beginning: { label: 'بدايات آيات مُلتبسة', badge: 'bg-wird-amberSoft text-wird-amber' },
  similar_verses: { label: 'آيات متشابهة', badge: 'bg-wird-goldSoft text-wird-gold' },
  personal_note: { label: 'ملاحظة شخصية', badge: 'bg-wird-emeraldSoft text-wird-emerald' },
};

export const ErrorNotebookView: React.FC = () => {
  const {
    quranMeta,
    quranUthmani,
    errorNotes,
    addOrIncrementErrorNote,
    updateErrorNote,
    removeErrorNote,
    openInLibrary,
  } = useWird();

  const [categoryFilter, setCategoryFilter] = useState<'all' | ErrorCategory>('all');
  const [showResolved, setShowResolved] = useState(false);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [expandedTafsirIds, setExpandedTafsirIds] = useState<Set<string>>(new Set());

  const toggleNoteTafsir = (id: string) => {
    setExpandedTafsirIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Add new Error Note Modal
  const [addOpen, setAddOpen] = useState(false);
  const [surahNum, setSurahNum] = useState(67);
  const [verseNum, setVerseNum] = useState(1);
  const [compareSurahNum, setCompareSurahNum] = useState<number>(36);
  const [compareVerseNum, setCompareVerseNum] = useState<number>(48);
  const [category, setCategory] = useState<ErrorCategory>('frequently_forgotten');
  const [noteText, setNoteText] = useState('');

  // Quick Active Recall Drill for Notebook Entries
  const [drillMode, setDrillMode] = useState(false);
  const [drillIndex, setDrillIndex] = useState(0);
  const [drillRevealed, setDrillRevealed] = useState(false);

  const filteredNotes = useMemo(() => {
    return errorNotes.filter((n) => {
      if (!showResolved && n.resolved) return false;
      if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
      return true;
    });
  }, [categoryFilter, errorNotes, showResolved]);

  const activeDrillNotes = useMemo(() => errorNotes.filter((n) => !n.resolved), [errorNotes]);

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quranMeta) return;
    const maxV = quranMeta.surahs[surahNum - 1]?.ayahCount ?? 1;
    await addOrIncrementErrorNote({
      surahNumber: surahNum,
      verseNumber: Math.max(1, Math.min(maxV, verseNum)),
      compareSurahNumber: category === 'similar_verses' ? compareSurahNum : undefined,
      compareVerseNumber: category === 'similar_verses' ? compareVerseNum : undefined,
      category,
      note: noteText.trim() || 'موضع يحتاج مراجعة متكررة.',
    });
    setAddOpen(false);
    setNoteText('');
  };

  const handleMarkReviewedInDrill = async (note: ErrorNote, outcome: 'correct' | 'mistake') => {
    const nowIso = new Date().toISOString();
    const updated: ErrorNote = {
      ...note,
      mistakeCount: outcome === 'mistake' ? note.mistakeCount + 1 : note.mistakeCount,
      history: [
        {
          timestamp: nowIso,
          action: outcome === 'correct' ? 'reviewed_correct' : 'mistake_logged',
          summary:
            outcome === 'correct'
              ? 'استرجاع صحيح أثناء مراجعة دفتر الأخطاء'
              : 'تعثّر مجدد أثناء مراجعة دفتر الأخطاء',
        },
        ...note.history,
      ],
    };
    await updateErrorNote(updated);
    setDrillRevealed(false);
    if (drillIndex < activeDrillNotes.length - 1) {
      setDrillIndex((i) => i + 1);
    } else {
      setDrillMode(false);
      setDrillIndex(0);
    }
  };

  const toggleResolved = async (note: ErrorNote) => {
    const nowIso = new Date().toISOString();
    await updateErrorNote({
      ...note,
      resolved: !note.resolved,
      history: [
        {
          timestamp: nowIso,
          action: note.resolved ? 'mistake_logged' : 'reviewed_correct',
          summary: note.resolved ? 'إعادة فتح الموضع للمراجعة' : 'تمييز الموضع كمُتقَن ومثبّت',
        },
        ...note.history,
      ],
    });
  };

  if (!quranMeta || !quranUthmani) return null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-wird-text">دفتر الأخطاء والمتشابهات</h1>
          <p className="mt-0.5 text-xs text-wird-muted">
            توثيق الآيات كثيرة النسيان وبدايات الآيات الملتبسة والمتشابهات مع سجل التصحيح المستمر
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <TajweedControls compact />
          {activeDrillNotes.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setDrillMode((m) => !m);
                setDrillIndex(0);
                setDrillRevealed(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-wird-emerald bg-wird-emeraldSoft px-3.5 py-2 text-xs font-semibold text-wird-emerald hover:bg-wird-emerald hover:text-white"
            >
              <PlayCircle className="h-4 w-4" />
              <span>{drillMode ? 'إغلاق التمرين' : `مراجعة الدفتر (${toArabicDigits(activeDrillNotes.length)})`}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-wird-emerald px-4 py-2 text-xs font-semibold text-white hover:bg-wird-emeraldHover"
          >
            <Plus className="h-4 w-4" />
            <span>إضافة موضع</span>
          </button>
        </div>
      </div>

      {/* Interactive Active Recall Drill for Error Notebook */}
      {drillMode && activeDrillNotes[drillIndex] && (() => {
        const current = activeDrillNotes[drillIndex];
        const sMeta = quranMeta.surahs[current.surahNumber - 1];
        const verse = getVerse(quranUthmani, current.surahNumber, current.verseNumber);
        const cmpVerse =
          current.compareSurahNumber && current.compareVerseNumber
            ? getVerse(quranUthmani, current.compareSurahNumber, current.compareVerseNumber)
            : undefined;
        return (
          <section className="wird-card border-2 border-wird-amber/40 p-6">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-wird-amber">
                تمرين دفتر الأخطاء ({toArabicDigits(drillIndex + 1)} / {toArabicDigits(activeDrillNotes.length)})
              </span>
              <span className={`rounded-full px-2.5 py-0.5 font-semibold ${CATEGORY_META[current.category].badge}`}>
                {CATEGORY_META[current.category].label}
              </span>
            </div>

            <div className="mt-4 rounded-xl bg-wird-bg p-5 text-center">
              <p className="text-lg font-bold text-wird-emerald">
                سورة {sMeta?.nameArabic} — الآية {toArabicDigits(current.verseNumber)}
              </p>
              <p className="mt-2 text-xs text-wird-muted">
                <strong>تذكيرك الشخصي:</strong> {current.note}
              </p>
              <p className="mt-3 text-xs text-wird-gold">استحضر الآية غيباً ثم اضغط لإظهار النص الموثّق</p>
            </div>

            {!drillRevealed ? (
              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={() => setDrillRevealed(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-wird-emerald px-6 py-2.5 text-sm font-semibold text-white hover:bg-wird-emeraldHover"
                >
                  <Eye className="h-4 w-4" />
                  <span>إظهار النص للتحقق</span>
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {verse && (
                  <div className="rounded-xl border border-wird-emerald/30 bg-wird-emeraldSoft/35 p-4">
                    <p className="quran-text quran-size-large text-wird-text">
                      <QuranVerseText
                        surahNumber={current.surahNumber}
                        verseNumber={verse.number}
                        plainText={verse.text}
                      />
                    </p>
                  </div>
                )}
                {cmpVerse && current.compareSurahNumber && (
                  <div className="rounded-xl border border-wird-gold/30 bg-wird-goldSoft/35 p-4">
                    <p className="mb-1 text-xs font-semibold text-wird-gold">
                      الموضع المقابل: سورة {quranMeta.surahs[current.compareSurahNumber - 1]?.nameArabic} — الآية{' '}
                      {toArabicDigits(cmpVerse.number)}
                    </p>
                    <p className="quran-text quran-size-normal text-wird-text">
                      <QuranVerseText
                        surahNumber={current.compareSurahNumber}
                        verseNumber={cmpVerse.number}
                        plainText={cmpVerse.text}
                      />
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleMarkReviewedInDrill(current, 'mistake')}
                    className="rounded-xl bg-wird-dangerSoft px-5 py-2.5 text-xs font-bold text-wird-danger hover:bg-wird-danger hover:text-white"
                  >
                    ما زالت تحتاج تثبيتاً (+١ خطأ)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMarkReviewedInDrill(current, 'correct')}
                    className="rounded-xl bg-wird-emerald px-5 py-2.5 text-xs font-bold text-white hover:bg-wird-emeraldHover"
                  >
                    أحسنت الاسترجاع — التالي
                  </button>
                </div>
              </div>
            )}
          </section>
        );
      })()}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
              categoryFilter === 'all'
                ? 'border-wird-emerald bg-wird-emerald text-white'
                : 'border-wird-border bg-wird-surface text-wird-muted'
            }`}
          >
            الكل ({toArabicDigits(errorNotes.filter((n) => showResolved || !n.resolved).length)})
          </button>
          {(Object.entries(CATEGORY_META) as Array<[ErrorCategory, { label: string; badge: string }]>).map(
            ([key, val]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCategoryFilter(key)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
                  categoryFilter === key
                    ? 'border-wird-emerald bg-wird-emerald text-white'
                    : 'border-wird-border bg-wird-surface text-wird-muted'
                }`}
              >
                {val.label}
              </button>
            )
          )}
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-wird-muted">
          <input
            type="checkbox"
            checked={showResolved}
            onChange={(e) => setShowResolved(e.target.checked)}
            className="rounded accent-wird-emerald"
          />
          <span>عرض المواضع المُتقَنة</span>
        </label>
      </div>

      {/* Notes List */}
      {filteredNotes.length === 0 ? (
        <div className="wird-card p-10 text-center">
          <NotebookPen className="mx-auto h-10 w-10 text-wird-muted opacity-40" />
          <h2 className="mt-3 text-base font-bold text-wird-text">دفتر الأخطاء فارغ حالياً</h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-wird-muted">
            سجّل هنا أي آية تنساها كثيراً أو يلتبس عليك مطلعها أو تتشابه مع سورة أخرى، لتعود إليها تلقائياً في جلساتك
            اليومية.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredNotes.map((note) => {
            const sMeta = quranMeta.surahs[note.surahNumber - 1];
            const verse = getVerse(quranUthmani, note.surahNumber, note.verseNumber);
            const cmpSurah = note.compareSurahNumber ? quranMeta.surahs[note.compareSurahNumber - 1] : null;
            const cmpVerse =
              note.compareSurahNumber && note.compareVerseNumber
                ? getVerse(quranUthmani, note.compareSurahNumber, note.compareVerseNumber)
                : null;

            return (
              <article
                key={note.id}
                className={`wird-card p-5 ${note.resolved ? 'opacity-70' : ''}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${CATEGORY_META[note.category].badge}`}>
                      {CATEGORY_META[note.category].label}
                    </span>
                    <button
                      type="button"
                      onClick={() => openInLibrary(note.surahNumber, note.verseNumber)}
                      className="text-sm font-bold text-wird-emerald hover:underline"
                    >
                      سورة {sMeta?.nameArabic} — الآية {toArabicDigits(note.verseNumber)}
                    </button>
                    <span className="inline-flex items-center gap-1 rounded-full bg-wird-surfaceAlt px-2 py-0.5 text-[11px] text-wird-muted">
                      <AlertTriangle className="h-3 w-3 text-wird-amber" />
                      تكرار الخطأ: {toArabicDigits(note.mistakeCount)}
                    </span>
                    {note.resolved && (
                      <span className="rounded-full bg-wird-emeraldSoft px-2 py-0.5 text-[11px] font-semibold text-wird-emerald">
                        مثبّت ✓
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <VerseAudioMiniPlayer
                      surahNumber={note.surahNumber}
                      startVerse={note.verseNumber}
                      compact
                    />
                    <button
                      type="button"
                      onClick={() => toggleNoteTafsir(note.id)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                        expandedTafsirIds.has(note.id)
                          ? 'border-wird-gold bg-wird-goldSoft text-wird-gold'
                          : 'border-wird-border text-wird-muted hover:border-wird-gold hover:text-wird-text'
                      }`}
                    >
                      <BookOpenText className="h-3.5 w-3.5" />
                      <span>تفسير</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleResolved(note)}
                      className="rounded-lg border border-wird-border px-2.5 py-1.5 text-xs font-medium text-wird-text hover:border-wird-emerald"
                    >
                      {note.resolved ? 'إعادة فتح' : 'تم الإتقان'}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeErrorNote(note.id)}
                      className="rounded-lg border border-wird-border p-1.5 text-wird-muted hover:text-wird-danger"
                      aria-label="حذف"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Verbatim Quranic Text (with full Tajweed + Mutashabihat diff support) */}
                {verse && (
                  <div className="mt-3 rounded-xl bg-wird-bg p-4">
                    {cmpVerse && cmpSurah && note.compareSurahNumber ? (
                      <div className="space-y-3">
                        <p className="quran-text quran-size-normal text-wird-text">
                          <QuranVerseText
                            surahNumber={note.surahNumber}
                            verseNumber={verse.number}
                            plainText={verse.text}
                            diffAgainstText={cmpVerse.text}
                            diffHighlightClass="rounded bg-wird-goldSoft/80 px-1 underline decoration-wird-gold decoration-2 underline-offset-8"
                          />
                        </p>
                        <div className="gold-hairline" />
                        <p className="text-[11px] font-semibold text-wird-gold">
                          المتشابه: سورة {cmpSurah.nameArabic} — الآية {toArabicDigits(cmpVerse.number)}
                        </p>
                        <p className="quran-text quran-size-normal text-wird-text">
                          <QuranVerseText
                            surahNumber={note.compareSurahNumber}
                            verseNumber={cmpVerse.number}
                            plainText={cmpVerse.text}
                            diffAgainstText={verse.text}
                            diffHighlightClass="rounded bg-wird-amberSoft/80 px-1 underline decoration-wird-amber decoration-2 underline-offset-8"
                          />
                        </p>
                      </div>
                    ) : (
                      <p className="quran-text quran-size-normal text-wird-text">
                        <QuranVerseText
                          surahNumber={note.surahNumber}
                          verseNumber={verse.number}
                          plainText={verse.text}
                        />
                      </p>
                    )}
                  </div>
                )}

                {/* User Personal Note */}
                <p className="mt-3 text-sm leading-relaxed text-wird-text">{note.note}</p>

                {expandedTafsirIds.has(note.id) && (
                  <div className="space-y-2">
                    <VerseTafsirBox
                      surahNumber={note.surahNumber}
                      startVerse={note.verseNumber}
                      compact
                    />
                    {note.compareSurahNumber && note.compareVerseNumber && (
                      <VerseTafsirBox
                        surahNumber={note.compareSurahNumber}
                        startVerse={note.compareVerseNumber}
                        compact
                      />
                    )}
                  </div>
                )}

                {/* Mistake & Correction History Toggle */}
                <div className="mt-3 flex items-center justify-between border-t border-wird-border/60 pt-3 text-xs text-wird-muted">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedHistoryId((id) => (id === note.id ? null : note.id))
                    }
                    className="inline-flex items-center gap-1.5 font-medium text-wird-emerald hover:underline"
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>سجل الأخطاء والتصحيح ({toArabicDigits(note.history.length)})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openInLibrary(note.surahNumber, note.verseNumber)}
                    className="inline-flex items-center gap-1 hover:text-wird-emerald"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>عرض في المصحف</span>
                  </button>
                </div>

                {expandedHistoryId === note.id && (
                  <ul className="mt-3 space-y-1.5 rounded-xl bg-wird-surfaceAlt/50 p-3 text-xs">
                    {note.history.map((h, i) => (
                      <li key={i} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-wird-text">
                          {h.action === 'reviewed_correct' ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-wird-emerald" />
                          ) : (
                            <AlertTriangle className="h-3.5 w-3.5 text-wird-amber" />
                          )}
                          <span>{h.summary}</span>
                        </span>
                        <span className="text-[11px] text-wird-muted">
                          {new Date(h.timestamp).toLocaleDateString('ar-EG')}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Add Error Note Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <form onSubmit={handleAddNote} className="wird-card w-full max-w-md space-y-4 p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-wird-text">إضافة موضع إلى دفتر الأخطاء</h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-lg p-1 text-wird-muted hover:text-wird-text"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <label className="block text-xs">
              <span className="mb-1 block font-medium text-wird-muted">التصنيف</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ErrorCategory)}
                className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2 text-sm text-wird-text"
              >
                {Object.entries(CATEGORY_META).map(([k, v]) => (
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
                  value={surahNum}
                  onChange={(e) => {
                    setSurahNum(Number(e.target.value));
                    setVerseNum(1);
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
                  max={quranMeta.surahs[surahNum - 1]?.ayahCount ?? 286}
                  value={verseNum}
                  onChange={(e) => setVerseNum(Number(e.target.value))}
                  className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2 text-sm text-wird-text"
                />
              </label>
            </div>

            {category === 'similar_verses' && (
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-wird-surfaceAlt/60 p-3">
                <label className="text-xs">
                  <span className="mb-1 block font-medium text-wird-muted">السورة المتشابهة</span>
                  <select
                    value={compareSurahNum}
                    onChange={(e) => setCompareSurahNum(Number(e.target.value))}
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
                  <span className="mb-1 block font-medium text-wird-muted">رقم الآية المتشابهة</span>
                  <input
                    type="number"
                    min={1}
                    max={quranMeta.surahs[compareSurahNum - 1]?.ayahCount ?? 286}
                    value={compareVerseNum}
                    onChange={(e) => setCompareVerseNum(Number(e.target.value))}
                    className="w-full rounded-lg border border-wird-border bg-wird-surface px-2 py-1.5 text-xs text-wird-text"
                  />
                </label>
              </div>
            )}

            <label className="block text-xs">
              <span className="mb-1 block font-medium text-wird-muted">الملاحظة أو سبب الخطأ</span>
              <textarea
                rows={3}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="اكتب ملاحظتك لتثبيت الموضع وتفادي الالتباس..."
                className="w-full rounded-xl border border-wird-border bg-wird-bg p-3 text-sm text-wird-text focus:border-wird-emerald focus:outline-none"
              />
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-xl border border-wird-border px-4 py-2 text-xs font-medium text-wird-muted"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="rounded-xl bg-wird-emerald px-5 py-2 text-xs font-semibold text-white hover:bg-wird-emeraldHover"
              >
                حفظ في الدفتر
              </button>
            </div>
          </form>
        </div>
      )}

      <QuranAttributionBadge />
    </div>
  );
};
