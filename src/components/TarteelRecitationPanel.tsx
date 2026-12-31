import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpenText,
  CheckCircle2,
  Eye,
  HelpCircle,
  Info,
  Mic,
  MicOff,
  NotebookPen,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { useWird } from '../context/WirdContext';
import {
  getSurahMushafPages,
  getTajweedVerseMarkup,
  getVerseRange,
  loadQuranSearchIndex,
  toArabicDigits,
} from '../services/quranService';
import {
  advanceRecitationCursor,
  normalizeRecitationWord,
} from '../services/recitationMatcher';
import {
  buildWordAudioKey,
  playSingleWordAudio,
  subscribeWordAudio,
} from '../services/wordAudioService';
import {
  RenderTajweedSegments,
  splitTajweedIntoWords,
  type TajweedWordToken,
} from './QuranVerseText';
import { TajweedControls } from './TajweedControls';
import { VerseAudioMiniPlayer } from './VerseAudioMiniPlayer';
import { VerseTafsirBox } from './VerseTafsirBox';
import type { QuranSearchDataset } from '../types/models';

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as
    | (new () => BrowserSpeechRecognition)
    | null;
}

interface FlattenedMushafWord {
  globalIndex: number;
  verseNumber: number;
  wordIndexInVerse: number;
  isLastInVerse: boolean;
  token: TajweedWordToken;
  matchNorm: string;
}

interface TarteelRecitationPanelProps {
  initialSurahNumber?: number;
  initialStartVerse?: number;
  initialEndVerse?: number;
  lockSelection?: boolean;
  onPassageCompleted?: (summary: {
    surahNumber: number;
    startVerse: number;
    endVerse: number;
    totalWords: number;
    hintsUsed: number;
  }) => void;
}

export const TarteelRecitationPanel: React.FC<TarteelRecitationPanelProps> = ({
  initialSurahNumber = 67,
  initialStartVerse = 1,
  initialEndVerse = 12,
  lockSelection = false,
  onPassageCompleted,
}) => {
  const {
    quranMeta,
    quranUthmani,
    quranTajweed,
    settings,
    addOrIncrementErrorNote,
  } = useWird();

  const [surahNum, setSurahNum] = useState(initialSurahNumber);
  const [startVerse, setStartVerse] = useState(initialStartVerse);
  const [endVerse, setEndVerse] = useState(initialEndVerse);

  useEffect(() => {
    setSurahNum(initialSurahNumber);
    setStartVerse(initialStartVerse);
    setEndVerse(initialEndVerse);
  }, [initialEndVerse, initialStartVerse, initialSurahNumber]);

  const [searchDataset, setSearchDataset] = useState<QuranSearchDataset | null>(null);
  const [revealedCount, setRevealedCount] = useState(0);
  const [hintIndices, setHintIndices] = useState<Set<number>>(new Set());
  const [isListening, setIsListening] = useState(false);
  const [heardText, setHeardText] = useState('');
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [errorLoggedToast, setErrorLoggedToast] = useState<string | null>(null);
  const [showAudioHelper, setShowAudioHelper] = useState(false);
  const [showTafsirHelper, setShowTafsirHelper] = useState(false);
  const [activeWordKey, setActiveWordKey] = useState<string | null>(null);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const shouldKeepListeningRef = useRef(false);
  const cursorRef = useRef(0);
  const expectedNormsRef = useRef<string[]>([]);

  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);

  useEffect(() => subscribeWordAudio((key) => setActiveWordKey(key)), []);

  useEffect(() => {
    let active = true;
    loadQuranSearchIndex()
      .then((d) => {
        if (active) setSearchDataset(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const surahMeta = quranMeta?.surahs[surahNum - 1];
  const surahPages = useMemo(
    () => (quranUthmani ? getSurahMushafPages(quranUthmani, surahNum) : []),
    [quranUthmani, surahNum]
  );

  const passageVerses = useMemo(() => {
    if (!quranUthmani || !surahMeta) return [];
    const s = Math.max(1, Math.min(surahMeta.ayahCount, startVerse));
    const e = Math.max(s, Math.min(surahMeta.ayahCount, endVerse));
    return getVerseRange(quranUthmani, surahNum, s, e);
  }, [endVerse, quranUthmani, startVerse, surahMeta, surahNum]);

  // Build flat spoken word stream (excluding standalone waqf marks so user never has to "recite" a pause symbol)
  const words = useMemo<FlattenedMushafWord[]>(() => {
    const list: FlattenedMushafWord[] = [];
    let globalIdx = 0;

    for (const verse of passageVerses) {
      const tajweedMarkup =
        settings.tajweedMode && quranTajweed
          ? getTajweedVerseMarkup(quranTajweed, surahNum, verse.number)
          : undefined;
      const displayTokens = splitTajweedIntoWords(verse.text, tajweedMarkup).filter(
        (t) => t.wbwAudioIndex !== null
      );
      const cleanVerseStr = searchDataset?.surahs[surahNum - 1]?.verses[verse.number - 1];
      const cleanWords = cleanVerseStr ? cleanVerseStr.trim().split(/\s+/) : [];

      displayTokens.forEach((tok, wIdx) => {
        const cleanCandidate =
          cleanWords.length === displayTokens.length ? cleanWords[wIdx] : tok.plain;
        list.push({
          globalIndex: globalIdx,
          verseNumber: verse.number,
          wordIndexInVerse: wIdx,
          isLastInVerse: wIdx === displayTokens.length - 1,
          token: tok,
          matchNorm: normalizeRecitationWord(cleanCandidate),
        });
        globalIdx += 1;
      });
    }
    return list;
  }, [passageVerses, quranTajweed, searchDataset, settings.tajweedMode, surahNum]);

  useEffect(() => {
    expectedNormsRef.current = words.map((w) => w.matchNorm);
  }, [words]);

  useEffect(() => {
    cursorRef.current = revealedCount;
  }, [revealedCount]);

  const stopListening = useCallback(() => {
    shouldKeepListeningRef.current = false;
    setIsListening(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
  }, []);

  useEffect(() => {
    stopListening();
    setRevealedCount(0);
    setHintIndices(new Set());
    setHeardText('');
    setSpeechError(null);
  }, [surahNum, startVerse, endVerse, stopListening]);

  useEffect(() => {
    return () => {
      stopListening();
    };
  }, [stopListening]);

  const startListening = () => {
    setSpeechError(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechError(
        'المتصفح الحالي لا يدعم التعرّف الصوتي المباشر (Web Speech API). استخدم Microsoft Edge أو Google Chrome، أو استخدم زر «تلميح كلمة» أو مفتاح المسافة.'
      );
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = 'ar-SA';
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event) => {
        let combined = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          combined += ' ' + (event.results[i]?.[0]?.transcript ?? '');
        }
        const trimmed = combined.trim();
        if (!trimmed) return;
        setHeardText(trimmed);

        const step = advanceRecitationCursor(
          expectedNormsRef.current,
          cursorRef.current,
          trimmed,
          4
        );
        if (step.advancedBy > 0) {
          cursorRef.current = step.newCursor;
          setRevealedCount(step.newCursor);
          if (step.newCursor >= expectedNormsRef.current.length) {
            stopListening();
          }
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setSpeechError('لم يُمنح إذن الميكروفون. اسمح للمتصفح بالوصول إلى الميكروفون ثم حاول مجدداً.');
          stopListening();
        } else if (ev.error === 'network') {
          setSpeechError('يحتاج التعرّف الصوتي المباشر في المتصفح إلى اتصال بالإنترنت — يمكنك المتابعة بزر «تلميح كلمة».');
          stopListening();
        } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
          setSpeechError(`توقف الاستماع مؤقتاً (${ev.error}). يمكنك الضغط لإعادة البدء.`);
        }
      };

      rec.onend = () => {
        if (shouldKeepListeningRef.current && cursorRef.current < expectedNormsRef.current.length) {
          try {
            rec.start();
          } catch {
            setIsListening(false);
          }
        } else {
          setIsListening(false);
        }
      };

      recognitionRef.current = rec;
      shouldKeepListeningRef.current = true;
      rec.start();
      setIsListening(true);
    } catch {
      setSpeechError('تعذّر بدء الاستماع من الميكروفون. تأكد من توصيل الميكروفون وإذن المتصفح.');
      stopListening();
    }
  };

  const revealNextWord = useCallback((asHint: boolean) => {
    setRevealedCount((prev) => {
      if (prev >= expectedNormsRef.current.length) return prev;
      if (asHint) {
        setHintIndices((h) => new Set(h).add(prev));
      }
      const next = prev + 1;
      cursorRef.current = next;
      return next;
    });
  }, []);

  const revealCurrentVerse = () => {
    if (revealedCount >= words.length) return;
    const currentVerseNum = words[revealedCount].verseNumber;
    let endIdx = revealedCount;
    while (endIdx < words.length && words[endIdx].verseNumber === currentVerseNum) {
      endIdx += 1;
    }
    setHintIndices((prev) => {
      const next = new Set(prev);
      for (let i = revealedCount; i < endIdx; i++) next.add(i);
      return next;
    });
    cursorRef.current = endIdx;
    setRevealedCount(endIdx);
  };

  const revealAllWords = () => {
    stopListening();
    cursorRef.current = words.length;
    setRevealedCount(words.length);
  };

  const resetBlankPage = () => {
    stopListening();
    cursorRef.current = 0;
    setRevealedCount(0);
    setHintIndices(new Set());
    setHeardText('');
    setSpeechError(null);
  };

  // Keyboard shortcut: Space reveals next word as a forgotten/hinted word in red
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        revealNextWord(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [revealNextWord]);

  const currentVerseNumber =
    words[Math.min(revealedCount, Math.max(0, words.length - 1))]?.verseNumber ?? startVerse;

  const isCompleted = words.length > 0 && revealedCount >= words.length;
  const progressPct = words.length > 0 ? Math.round((revealedCount / words.length) * 100) : 0;

  const forgottenWordsList = useMemo(
    () => words.filter((w) => w.globalIndex < revealedCount && hintIndices.has(w.globalIndex)),
    [hintIndices, revealedCount, words]
  );

  const handleLogCurrentVerseError = async () => {
    if (!surahMeta) return;
    await addOrIncrementErrorNote({
      surahNumber: surahNum,
      verseNumber: currentVerseNumber,
      category: 'frequently_forgotten',
      note: `توقف أثناء اختبار التلاوة على الصفحة الفارغة — سورة ${surahMeta.nameArabic} الآية ${currentVerseNumber}`,
      summary: 'تسجيل توقف من اختبار التلاوة التفاعلي',
    });
    setErrorLoggedToast(`تم تسجيل الآية ${toArabicDigits(currentVerseNumber)} في دفتر الأخطاء ✓`);
    setTimeout(() => setErrorLoggedToast(null), 3000);
  };

  const handleSaveAllForgottenToNotebook = async () => {
    if (!surahMeta || forgottenWordsList.length === 0) return;
    const byVerse = new Map<number, string[]>();
    for (const fw of forgottenWordsList) {
      const arr = byVerse.get(fw.verseNumber) ?? [];
      arr.push(fw.token.plain);
      byVerse.set(fw.verseNumber, arr);
    }
    for (const [vNum, wList] of byVerse.entries()) {
      await addOrIncrementErrorNote({
        surahNumber: surahNum,
        verseNumber: vNum,
        category: 'frequently_forgotten',
        note: `كلمات منسية أثناء التسميع (مُعلَّمة بالأحمر): ${wList.join(' — ')}`,
        summary: `تلميح ${wList.length} كلمة أثناء اختبار التلاوة`,
      });
    }
    setErrorLoggedToast(
      `تم حفظ ${toArabicDigits(forgottenWordsList.length)} كلمة منسية في دفتر الأخطاء (${toArabicDigits(byVerse.size)} آية) ✓`
    );
    setTimeout(() => setErrorLoggedToast(null), 3500);
  };

  const fontSizeClass =
    settings.quranFontSize === 'xlarge'
      ? 'quran-size-xlarge'
      : settings.quranFontSize === 'normal'
      ? 'quran-size-normal'
      : 'quran-size-large';

  const versesGrouped = useMemo(() => {
    const map = new Map<number, FlattenedMushafWord[]>();
    for (const w of words) {
      const arr = map.get(w.verseNumber) ?? [];
      arr.push(w);
      map.set(w.verseNumber, arr);
    }
    return Array.from(map.entries());
  }, [words]);

  if (!quranMeta || !quranUthmani || !surahMeta) return null;

  return (
    <div className="space-y-5">
      {/* Selector Bar */}
      {!lockSelection && (
        <section className="wird-card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-wird-text">
                <Sparkles className="h-4 w-4 text-wird-gold" />
                <span>اختبر نفسك بالتلاوة — الصفحة الفارغة (على طريقة ترتيل)</span>
              </h2>
              <p className="mt-0.5 text-xs text-wird-muted">
                تبدأ الصفحة فارغة، وتمتلئ مع تلاوتك؛ الكلمات التي تطلب تلميحاً لها تُعلَّم{' '}
                <strong className="text-[#c81e1e] dark:text-[#f87171]">باللون الأحمر</strong> واضغط أي كلمة ظاهرة لسماع
                نطقها منفردةً
              </p>
            </div>
            <TajweedControls />
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <label className="text-xs sm:col-span-2">
              <span className="mb-1 block font-medium text-wird-muted">السورة</span>
              <select
                value={surahNum}
                onChange={(e) => {
                  const nextS = Number(e.target.value);
                  const pages = getSurahMushafPages(quranUthmani, nextS);
                  const firstPage = pages[0];
                  setSurahNum(nextS);
                  setStartVerse(firstPage?.startVerse ?? 1);
                  setEndVerse(firstPage?.endVerse ?? (quranMeta.surahs[nextS - 1]?.ayahCount ?? 1));
                }}
                className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2 text-sm text-wird-text"
              >
                {quranMeta.surahs.map((s) => (
                  <option key={s.number} value={s.number}>
                    {toArabicDigits(s.number)}. سورة {s.nameArabic} ({toArabicDigits(s.ayahCount)} آية)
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
                value={startVerse}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(surahMeta.ayahCount, Number(e.target.value) || 1));
                  setStartVerse(v);
                  if (v > endVerse) setEndVerse(v);
                }}
                className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2 text-sm text-wird-text"
              />
            </label>

            <label className="text-xs">
              <span className="mb-1 block font-medium text-wird-muted">إلى الآية</span>
              <input
                type="number"
                min={startVerse}
                max={surahMeta.ayahCount}
                value={endVerse}
                onChange={(e) => {
                  const v = Math.max(startVerse, Math.min(surahMeta.ayahCount, Number(e.target.value) || startVerse));
                  setEndVerse(v);
                }}
                className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2 text-sm text-wird-text"
              />
            </label>
          </div>

          {surahPages.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-medium text-wird-muted">اختيار سريع بالصفحة:</span>
              {surahPages.map((pg) => {
                const isSelected = startVerse === pg.startVerse && endVerse === pg.endVerse;
                return (
                  <button
                    key={pg.page}
                    type="button"
                    onClick={() => {
                      setStartVerse(pg.startVerse);
                      setEndVerse(pg.endVerse);
                    }}
                    className={`rounded-full border px-3 py-1 font-medium transition ${
                      isSelected
                        ? 'border-wird-emerald bg-wird-emerald text-white'
                        : 'border-wird-border bg-wird-surface text-wird-text hover:border-wird-emerald/50'
                    }`}
                  >
                    صفحة {toArabicDigits(pg.page)} ({toArabicDigits(pg.startVerse)}–{toArabicDigits(pg.endVerse)})
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setStartVerse(1);
                  setEndVerse(surahMeta.ayahCount);
                }}
                className={`rounded-full border px-3 py-1 font-medium transition ${
                  startVerse === 1 && endVerse === surahMeta.ayahCount
                    ? 'border-wird-emerald bg-wird-emerald text-white'
                    : 'border-wird-border bg-wird-surface text-wird-muted hover:text-wird-text'
                }`}
              >
                السورة كاملة
              </button>
            </div>
          )}
        </section>
      )}

      {/* Control Dock */}
      <section className="wird-card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {!isListening ? (
              <button
                type="button"
                onClick={startListening}
                disabled={isCompleted}
                className="inline-flex items-center gap-2 rounded-xl bg-wird-emerald px-5 py-3 text-sm font-bold text-white shadow-calm transition hover:bg-wird-emeraldHover disabled:opacity-50"
              >
                <Mic className="h-4 w-4" />
                <span>{revealedCount > 0 ? 'استئناف التلاوة بالمايك' : 'ابدأ التلاوة بصوتك'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopListening}
                className="inline-flex items-center gap-2 rounded-xl bg-wird-danger px-5 py-3 text-sm font-bold text-white shadow-calm"
              >
                <span className="h-2.5 w-2.5 animate-ping rounded-full bg-white" />
                <MicOff className="h-4 w-4" />
                <span>إيقاف الميكروفون (جاري الاستماع...)</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => revealNextWord(true)}
              disabled={isCompleted}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs font-semibold text-[#c81e1e] transition hover:bg-red-500/20 disabled:opacity-40 dark:text-[#f87171]"
              title="يكشف الكلمة التالية ويُعلّمها بالأحمر لأنك نسيتها (أو اضغط Space)"
            >
              <HelpCircle className="h-4 w-4" />
              <span>تلميح كلمة (تُعلَّم بالأحمر)</span>
            </button>

            <button
              type="button"
              onClick={revealCurrentVerse}
              disabled={isCompleted}
              className="inline-flex items-center gap-1.5 rounded-xl border border-wird-border bg-wird-surface px-3 py-2.5 text-xs font-medium text-wird-text hover:border-wird-emerald disabled:opacity-40"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>كشف الآية الحالية</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowTafsirHelper((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                showTafsirHelper
                  ? 'border-wird-gold bg-wird-goldSoft text-wird-gold'
                  : 'border-wird-border text-wird-muted hover:border-wird-gold hover:text-wird-text'
              }`}
            >
              <BookOpenText className="h-3.5 w-3.5" />
              <span>تفسير الآية</span>
            </button>
            <button
              type="button"
              onClick={handleLogCurrentVerseError}
              className="inline-flex items-center gap-1 rounded-xl border border-wird-border px-3 py-2 text-xs font-medium text-wird-amber hover:border-wird-amber hover:bg-wird-amberSoft/40"
              title="تسجيل الآية الحالية في دفتر الأخطاء"
            >
              <NotebookPen className="h-3.5 w-3.5" />
              <span>تسجيل توقف</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAudioHelper((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl border border-wird-border px-3 py-2 text-xs font-medium text-wird-muted hover:text-wird-emerald"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>سماع الآية</span>
            </button>
            <button
              type="button"
              onClick={revealAllWords}
              className="rounded-xl border border-wird-border px-3 py-2 text-xs font-medium text-wird-muted hover:text-wird-text"
            >
              كشف الكل
            </button>
            <button
              type="button"
              onClick={resetBlankPage}
              className="inline-flex items-center gap-1 rounded-xl border border-wird-border px-3 py-2 text-xs font-medium text-wird-muted hover:border-wird-emerald hover:text-wird-emerald"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>إفراغ الصفحة</span>
            </button>
          </div>
        </div>

        {/* Live Progress Bar */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-wird-emerald">
              التقدّم: {toArabicDigits(revealedCount)} / {toArabicDigits(words.length)} كلمة (
              {toArabicDigits(progressPct)}٪)
            </span>
            <span className="text-wird-muted">
              الآية الحالية: {toArabicDigits(currentVerseNumber)} •{' '}
              <span className={hintIndices.size > 0 ? 'font-bold text-[#c81e1e] dark:text-[#f87171]' : ''}>
                كلمات منسية (أحمر): {toArabicDigits(hintIndices.size)}
              </span>
              {!speechSupported && ' • استخدم «تلميح كلمة» أو Space'}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-wird-surfaceAlt">
            <div
              className="h-full rounded-full bg-wird-emerald transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          {isListening && (
            <div className="rounded-xl bg-wird-emeraldSoft/55 px-3.5 py-2 text-xs text-wird-emerald">
              <span className="font-bold">الميكروفون يستمع الآن: </span>
              <span className="text-wird-text">
                {heardText ? `«${heardText}»` : 'ابدأ بتلاوة الآية الأولى بصوت واضح...'}
              </span>
            </div>
          )}
          {speechError && (
            <div className="flex items-center gap-2 rounded-xl bg-wird-amberSoft/70 px-3.5 py-2 text-xs text-wird-amber">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{speechError}</span>
            </div>
          )}
          {errorLoggedToast && (
            <p className="text-xs font-semibold text-wird-emerald">{errorLoggedToast}</p>
          )}
        </div>

        {showAudioHelper && (
          <VerseAudioMiniPlayer
            surahNumber={surahNum}
            startVerse={currentVerseNumber}
            label={`الاستماع للآية ${toArabicDigits(currentVerseNumber)} لتذكّرها`}
          />
        )}

        {showTafsirHelper && (
          <VerseTafsirBox
            surahNumber={surahNum}
            startVerse={currentVerseNumber}
            compact
          />
        )}
      </section>

      {/* THE BLANK MUSHAF PAGE THAT FILLS AS YOU RECITE */}
      <section className="wird-card relative overflow-hidden border-2 border-wird-border bg-wird-bg p-6 shadow-calm sm:p-9">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-wird-border pb-3 text-xs">
          <span className="font-bold text-wird-emerald">سورة {surahMeta.nameArabic}</span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-wird-muted">اضغط أي كلمة ظاهرة لسماع نطقها منفردةً 🔊</span>
            <span className="rounded-full bg-wird-goldSoft px-3 py-0.5 font-semibold text-wird-gold">
              الآيات {toArabicDigits(startVerse)} – {toArabicDigits(endVerse)}
              {passageVerses[0] ? ` • صفحة ${toArabicDigits(passageVerses[0].page)}` : ''}
            </span>
          </div>
        </div>

        {surahMeta.bismillah && startVerse === 1 && (
          <p className="quran-text mb-6 text-center text-2xl text-wird-emerald">
            {surahMeta.bismillah}
          </p>
        )}

        <div className={`quran-text ${fontSizeClass} min-h-[260px] text-justify leading-[2.55] text-wird-text`}>
          {versesGrouped.map(([vNum, vWords]) => {
            const verseComplete = vWords.every((w) => w.globalIndex < revealedCount);
            return (
              <React.Fragment key={vNum}>
                {vWords.map((w) => {
                  const isRevealed = w.globalIndex < revealedCount;
                  const isNextCursor = w.globalIndex === revealedCount;
                  const wasHinted = hintIndices.has(w.globalIndex);
                  const wbwIdx = w.token.wbwAudioIndex;
                  const wKey = wbwIdx !== null ? buildWordAudioKey(surahNum, vNum, wbwIdx) : null;
                  const isPlayingWord = Boolean(wKey && activeWordKey === wKey);

                  if (isRevealed) {
                    return (
                      <React.Fragment key={w.globalIndex}>
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            if (wbwIdx !== null) {
                              playSingleWordAudio(surahNum, vNum, wbwIdx, settings.playbackSpeed);
                            }
                          }}
                          onKeyDown={(e) => {
                            if ((e.key === 'Enter' || e.key === ' ') && wbwIdx !== null) {
                              e.preventDefault();
                              playSingleWordAudio(surahNum, vNum, wbwIdx, settings.playbackSpeed);
                            }
                          }}
                          className={`word-reveal-anim quran-word-btn ${
                            wasHinted ? 'word-forgotten-red' : ''
                          } ${isPlayingWord ? 'quran-word-playing' : ''}`}
                          title={
                            wasHinted
                              ? 'كلمة منسية (مُعلَّمة بالأحمر) — اضغط لسماع نطقها فقط'
                              : 'اضغط لسماع نطق هذه الكلمة فقط'
                          }
                        >
                          <RenderTajweedSegments segments={w.token.segments} />
                        </span>{' '}
                      </React.Fragment>
                    );
                  }

                  const slotWidthCh = Math.max(2.6, Math.min(7.5, w.matchNorm.length * 0.95));
                  return (
                    <React.Fragment key={w.globalIndex}>
                      <button
                        type="button"
                        onClick={() => {
                          if (isNextCursor) revealNextWord(true);
                        }}
                        style={{ minWidth: `${slotWidthCh}ch` }}
                        className={`mx-0.5 inline-block h-[1.15em] rounded-md align-middle transition ${
                          isNextCursor
                            ? 'cursor-pointer border-b-2 border-wird-emerald bg-wird-emeraldSoft/45 hover:bg-wird-emeraldSoft'
                            : 'cursor-default border-b border-dashed border-wird-border/75 bg-wird-surfaceAlt/45'
                        }`}
                        aria-label={isNextCursor ? 'اضغط لكشف الكلمة التالية وتحديدها بالأحمر' : 'كلمة مخفية'}
                        title={
                          isNextCursor
                            ? 'الكلمة المطلوبة الآن — اتلُها بصوتك أو اضغط لتلميحها بالأحمر'
                            : undefined
                        }
                      />{' '}
                    </React.Fragment>
                  );
                })}
                <span
                  className={`ayah-end-mark ${verseComplete ? '' : 'opacity-45'}`}
                  aria-label={`نهاية الآية ${vNum}`}
                >
                  ﴿{toArabicDigits(vNum)}﴾
                </span>{' '}
              </React.Fragment>
            );
          })}
        </div>

        {/* Forgotten / Hinted Red Words Summary Box */}
        {forgottenWordsList.length > 0 && (
          <div className="mt-6 rounded-2xl border border-red-500/35 bg-red-500/5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-[#c81e1e] dark:text-[#f87171]">
                  الكلمات المنسية في هذا التسميع ({toArabicDigits(forgottenWordsList.length)} كلمة مُعلَّمة بالأحمر)
                </p>
                <p className="text-[11px] text-wird-muted">
                  اضغط على أي كلمة منسية لسماع نطقها منفردةً، أو احفظها مباشرة في دفتر الأخطاء
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveAllForgottenToNotebook}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#c81e1e] px-3.5 py-2 text-xs font-semibold text-white transition hover:opacity-90 dark:bg-red-500/80"
              >
                <NotebookPen className="h-3.5 w-3.5" />
                <span>حفظ المنسية في دفتر الأخطاء</span>
              </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {forgottenWordsList.map((fw) => (
                <button
                  key={fw.globalIndex}
                  type="button"
                  onClick={() => {
                    if (fw.token.wbwAudioIndex !== null) {
                      playSingleWordAudio(surahNum, fw.verseNumber, fw.token.wbwAudioIndex, settings.playbackSpeed);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/35 bg-wird-surface px-3 py-1.5 transition hover:border-red-500"
                  title="اضغط لسماع نطق الكلمة فقط"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[#c81e1e] dark:text-[#f87171]" />
                  <span className="quran-text text-lg leading-none text-[#c81e1e] dark:text-[#f87171]">
                    {fw.token.plain}
                  </span>
                  <span className="text-[10px] text-wird-muted">
                    (آية {toArabicDigits(fw.verseNumber)})
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Completion Banner */}
        {isCompleted && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-wird-emerald/35 bg-wird-emeraldSoft/70 p-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-7 w-7 shrink-0 text-wird-emerald" />
              <div>
                <p className="text-sm font-bold text-wird-emerald">
                  ما شاء الله! أتممت تسميع المقطع بالكامل
                </p>
                <p className="text-xs text-wird-muted">
                  إجمالي الكلمات: {toArabicDigits(words.length)} • كلمات منسية (بالأحمر):{' '}
                  {toArabicDigits(hintIndices.size)}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={resetBlankPage}
                className="rounded-xl border border-wird-emerald/40 bg-wird-surface px-4 py-2 text-xs font-semibold text-wird-emerald hover:bg-wird-emerald hover:text-white"
              >
                إعادة التسميع مجدداً
              </button>
              {onPassageCompleted && (
                <button
                  type="button"
                  onClick={() =>
                    onPassageCompleted({
                      surahNumber: surahNum,
                      startVerse,
                      endVerse,
                      totalWords: words.length,
                      hintsUsed: hintIndices.size,
                    })
                  }
                  className="rounded-xl bg-wird-emerald px-5 py-2 text-xs font-bold text-white hover:bg-wird-emeraldHover"
                >
                  اعتماد إتمام المقطع
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Honest Assistive Tool Notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-wird-gold/30 bg-wird-goldSoft/35 p-3.5 text-xs leading-relaxed text-wird-muted">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-wird-gold" />
        <p>
          <strong className="text-wird-text">ملاحظة منهجية:</strong> المطابقة الصوتية هنا أداة مساعدة لإظهار الكلمات
          على الصفحة الفارغة أثناء التسميع الذاتي ومراجعة الحفظ، ولا تُغني عن التلقي والمشافهة على معلم متقن لضبط
          أحكام التجويد وصحة القراءة.
        </p>
      </div>
    </div>
  );
};
