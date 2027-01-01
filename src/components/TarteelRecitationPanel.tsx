import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpenText,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  Headphones,
  HelpCircle,
  Info,
  Layers,
  Mic,
  MicOff,
  NotebookPen,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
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
  getTajweedVerseMarkup,
  getVerseRange,
  loadQuranSearchIndex,
  toArabicDigits,
} from '../services/quranService';
import {
  normalizeRecitationWord,
  pickBestAlternativeTranscript,
} from '../services/recitationMatcher';
import {
  detectTimingTajweedSlip,
  extractPrimaryTajweedRulesForMistake,
  extractWordTajweedRules,
  formatTajweedReportText,
  groupTajweedMistakesByRule,
  type TajweedIssueSource,
  type TajweedMistakeRecord,
  type WordTajweedOccurrence,
} from '../services/tajweedAnalyzer';
import {
  getSpeechRecognitionCtor,
  PersistentSpeechController,
  type BrowserSpeechRecognitionEvent,
  type MicStatusState,
} from '../services/persistentSpeechController';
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

interface FlattenedMushafWord {
  globalIndex: number;
  verseNumber: number;
  wordIndexInVerse: number;
  isLastInVerse: boolean;
  /** Visual token (plain or color-coded depending on settings.tajweedMode) */
  token: TajweedWordToken;
  /** Always contains verified Tajweed rule markup for exact Tajweed analysis even when display mode is plain */
  tajweedToken: TajweedWordToken;
  matchNorm: string;
}

interface TarteelRecitationPanelProps {
  initialSurahNumber?: number;
  initialStartVerse?: number;
  initialEndVerse?: number;
  lockSelection?: boolean;
  onSelectionChange?: (selection: {
    surahNumber: number;
    startVerse: number;
    endVerse: number;
  }) => void;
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
  onSelectionChange,
  onPassageCompleted,
}) => {
  const {
    quranMeta,
    quranUthmani,
    quranTajweed,
    settings,
    updateSettings,
    addOrIncrementErrorNote,
    createCustomFlashcard,
    openFlashcardsWithFilter,
  } = useWird();

  const [surahNum, setSurahNum] = useState(initialSurahNumber);
  const [startVerse, setStartVerse] = useState(initialStartVerse);
  const [endVerse, setEndVerse] = useState(initialEndVerse);

  // Only sync from parent if parent actually passed a DIFFERENT explicit selection
  const prevPropsRef = useRef({
    s: initialSurahNumber,
    a: initialStartVerse,
    b: initialEndVerse,
  });
  useEffect(() => {
    const prev = prevPropsRef.current;
    if (
      prev.s !== initialSurahNumber ||
      prev.a !== initialStartVerse ||
      prev.b !== initialEndVerse
    ) {
      prevPropsRef.current = {
        s: initialSurahNumber,
        a: initialStartVerse,
        b: initialEndVerse,
      };
      setSurahNum(initialSurahNumber);
      setStartVerse(initialStartVerse);
      setEndVerse(initialEndVerse);
    }
  }, [initialEndVerse, initialStartVerse, initialSurahNumber]);

  const applySelection = (nextSurah: number, nextStart: number, nextEnd: number) => {
    prevPropsRef.current = { s: nextSurah, a: nextStart, b: nextEnd };
    setSurahNum(nextSurah);
    setStartVerse(nextStart);
    setEndVerse(nextEnd);
    onSelectionChange?.({ surahNumber: nextSurah, startVerse: nextStart, endVerse: nextEnd });
  };

  const [searchDataset, setSearchDataset] = useState<QuranSearchDataset | null>(null);
  const [revealedCount, setRevealedCount] = useState(0);
  // Tracks BOTH hinted words AND skipped/confused words/ayahs marked in clear RED!
  const [errorIndices, setErrorIndices] = useState<Set<number>>(new Set());
  const [micStatus, setMicStatus] = useState<MicStatusState>('idle');
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [heardText, setHeardText] = useState('');
  const [speechError, setSpeechError] = useState<string | null>(null);
  const isListening = micStatus !== 'idle';
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [showAudioHelper, setShowAudioHelper] = useState(false);
  const [showTafsirHelper, setShowTafsirHelper] = useState(false);
  const [showTajweedInspector, setShowTajweedInspector] = useState(false);
  const [mobileSelectorOpen, setMobileSelectorOpen] = useState(false);
  const [mobileExtraToolsOpen, setMobileExtraToolsOpen] = useState(false);
  const [highSensitivity, setHighSensitivity] = useState(true);
  const [activeWordKey, setActiveWordKey] = useState<string | null>(null);
  const [sheikhRepeatCount, setSheikhRepeatCount] = useState<number>(1);
  const [sheikhRepeatPassage, setSheikhRepeatPassage] = useState<boolean>(false);
  const [tajweedMistakes, setTajweedMistakes] = useState<TajweedMistakeRecord[]>([]);
  const [liveTajweedAlert, setLiveTajweedAlert] = useState<TajweedMistakeRecord | null>(null);

  const reciter = getReciterById(settings.preferredReciterId);

  const sheikhPlayer = useSheikhAyahPlayer({
    surahNumber: surahNum,
    startVerse,
    endVerse,
    reciterId: settings.preferredReciterId,
    playbackSpeed: settings.playbackSpeed || 1,
    verseRepeatCount: sheikhRepeatCount,
    repeatPassage: sheikhRepeatPassage,
  });

  const speechCtrlRef = useRef<PersistentSpeechController | null>(null);
  const lastWordAdvanceTimeRef = useRef<number>(0);
  const slotTokensRef = useRef<Map<number, string[]>>(new Map());
  const cursorRef = useRef(0);
  const expectedNormsRef = useRef<string[]>([]);
  const expectedVerseNumsRef = useRef<number[]>([]);
  const wordsRef = useRef<FlattenedMushafWord[]>([]);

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

  const words = useMemo<FlattenedMushafWord[]>(() => {
    const list: FlattenedMushafWord[] = [];
    let globalIdx = 0;

    for (const verse of passageVerses) {
      const verifiedTajweedMarkup = quranTajweed
        ? getTajweedVerseMarkup(quranTajweed, surahNum, verse.number)
        : undefined;
      const tajweedTokens = splitTajweedIntoWords(verse.text, verifiedTajweedMarkup).filter(
        (t) => t.wbwAudioIndex !== null
      );
      const displayTokens = settings.tajweedMode
        ? tajweedTokens
        : splitTajweedIntoWords(verse.text, undefined).filter((t) => t.wbwAudioIndex !== null);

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
          tajweedToken: tajweedTokens[wIdx] ?? tok,
          matchNorm: normalizeRecitationWord(cleanCandidate),
        });
        globalIdx += 1;
      });
    }
    return list;
  }, [passageVerses, quranTajweed, searchDataset, settings.tajweedMode, surahNum]);

  useEffect(() => {
    expectedNormsRef.current = words.map((w) => w.matchNorm);
    expectedVerseNumsRef.current = words.map((w) => w.verseNumber);
    wordsRef.current = words;
  }, [words]);

  const recordTajweedMistake = useCallback(
    (
      word: FlattenedMushafWord,
      occ: WordTajweedOccurrence,
      source: TajweedIssueSource,
      reasonArabic: string,
      showLiveBanner = true
    ) => {
      const recId = `tj-${surahNum}-${word.verseNumber}-${word.globalIndex}-${occ.rule.ruleClass}`;
      const record: TajweedMistakeRecord = {
        id: recId,
        surahNumber: surahNum,
        verseNumber: word.verseNumber,
        globalWordIndex: word.globalIndex,
        wordPlain: word.token.plain,
        wbwAudioIndex: word.token.wbwAudioIndex,
        ruleClass: occ.rule.ruleClass,
        ruleNameArabic: occ.rule.nameArabic,
        cssColorVar: occ.rule.cssColorVar,
        explanationArabic: occ.rule.explanationArabic,
        matchedLetters: occ.matchedLetters,
        source,
        reasonArabic,
      };
      setTajweedMistakes((prev) => {
        if (prev.some((p) => p.id === recId)) return prev;
        return [...prev, record];
      });
      if (showLiveBanner) {
        setLiveTajweedAlert(record);
      }
    },
    [surahNum]
  );

  useEffect(() => {
    cursorRef.current = revealedCount;
  }, [revealedCount]);

  const showToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 3500);
  };

  const stopListening = useCallback(() => {
    slotTokensRef.current.clear();
    speechCtrlRef.current?.stop();
    setMicStatus('idle');
    setMicNotice(null);
  }, []);

  useEffect(() => {
    stopListening();
    setRevealedCount(0);
    setErrorIndices(new Set());
    setTajweedMistakes([]);
    setLiveTajweedAlert(null);
    setHeardText('');
    setSpeechError(null);
  }, [surahNum, startVerse, endVerse, stopListening]);

  useEffect(() => {
    return () => {
      stopListening();
    };
  }, [stopListening]);

  const handleSpeechResult = useCallback(
    (event: BrowserSpeechRecognitionEvent) => {
      const startIdx = Math.max(0, event.resultIndex);
      let latestDisplay = '';

      for (let i = startIdx; i < event.results.length; i++) {
        const resultObj = event.results[i];
        const altCount = Math.max(1, resultObj?.length ?? 1);
        const alternatives: string[] = [];
        for (let a = 0; a < altCount; a++) {
          const t = (resultObj?.[a]?.transcript ?? '').trim();
          if (t && !alternatives.includes(t)) alternatives.push(t);
        }
        if (alternatives.length === 0) continue;

        const prevSlotTokens = slotTokensRef.current.get(i) ?? [];
        const prevCursor = cursorRef.current;

        // Evaluate all top ASR alternatives (maxAlternatives = 5) with high phonetic sensitivity on hard words!
        const picked = pickBestAlternativeTranscript(
          alternatives,
          prevSlotTokens,
          expectedNormsRef.current,
          prevCursor,
          {
            localLookahead: 3,
            ayahJumpLookahead: 24,
            verseNumbers: expectedVerseNumsRef.current,
            isInterim: !resultObj.isFinal,
            highSensitivity,
          }
        );

        latestDisplay = picked.transcript;
        slotTokensRef.current.set(i, picked.currentSlotTokens);

        if (picked.deltaTokens.length === 0) continue;
        const step = picked.step;

        const nowMs = Date.now();

        if (step.advancedBy > 0) {
          // Assistive Tajweed timing check on smooth single-word advance (Madd / Ghunnah pacing)
          if (step.advancedBy === 1 && step.skippedIndices.length === 0) {
            const wordObj = wordsRef.current[prevCursor];
            const elapsedMs = nowMs - lastWordAdvanceTimeRef.current;
            if (wordObj) {
              const timingSlip = detectTimingTajweedSlip(wordObj.tajweedToken, elapsedMs);
              if (timingSlip) {
                recordTajweedMistake(
                  wordObj,
                  timingSlip,
                  'timing_assist',
                  `رصد صوتي مساعد: مرور سريع على موضع «${timingSlip.rule.nameArabic}» — تحقّق من استيفاء مقدار الحكم`,
                  true
                );
              }
            }
          }

          lastWordAdvanceTimeRef.current = nowMs;
          cursorRef.current = step.newCursor;
          setRevealedCount(step.newCursor);

          if (step.skippedIndices.length > 0) {
            setErrorIndices((prev) => {
              const next = new Set(prev);
              for (const idx of step.skippedIndices) next.add(idx);
              return next;
            });
            // Identify exact Tajweed rules on skipped/confused words
            for (const skippedIdx of step.skippedIndices) {
              const skippedWord = wordsRef.current[skippedIdx];
              if (!skippedWord) continue;
              const primaryRules = extractPrimaryTajweedRulesForMistake(skippedWord.tajweedToken);
              for (const occ of primaryRules) {
                recordTajweedMistake(
                  skippedWord,
                  occ,
                  'word_mistake',
                  `كلمة متخطّاة/ملتبسة تحتوي على حكم «${occ.rule.nameArabic}»`,
                  true
                );
              }
            }
          }

          if (step.newCursor >= expectedNormsRef.current.length) {
            stopListening();
            break;
          }
        } else if (step.stumbledAtCursor && resultObj.isFinal) {
          // User stumbled on the current expected word -> highlight exact Tajweed rule inside it if present
          const stuckWord = wordsRef.current[prevCursor];
          if (stuckWord) {
            const primaryRules = extractPrimaryTajweedRulesForMistake(stuckWord.tajweedToken);
            if (primaryRules[0]) {
              recordTajweedMistake(
                stuckWord,
                primaryRules[0],
                'word_mistake',
                `توقّف أو اختلاف نطق عند موضع «${primaryRules[0].rule.nameArabic}»`,
                true
              );
            }
          }
        }
      }

      if (latestDisplay) {
        setHeardText(latestDisplay);
      }
    },
    [highSensitivity, recordTajweedMistake, stopListening]
  );

  // Keep latest result handler ref so persistent controller never needs re-creation mid-recitation
  const handleSpeechResultRef = useRef(handleSpeechResult);
  useEffect(() => {
    handleSpeechResultRef.current = handleSpeechResult;
  }, [handleSpeechResult]);

  const startListening = () => {
    setSpeechError(null);
    setMicNotice(null);
    slotTokensRef.current.clear();
    lastWordAdvanceTimeRef.current = Date.now();

    if (!speechCtrlRef.current) {
      speechCtrlRef.current = new PersistentSpeechController({
        lang: 'ar-SA',
        maxConsecutiveFailures: 10,
        stallTimeoutMs: 20000,
        restartDelayMs: 320,
        onStatusChange: (st) => setMicStatus(st),
        onNewSessionStart: () => {
          slotTokensRef.current.clear();
          lastWordAdvanceTimeRef.current = Date.now();
        },
        onResult: (ev) => handleSpeechResultRef.current(ev),
        onFatalError: (msg) => setSpeechError(msg),
        onTransientNotice: (notice) => setMicNotice(notice),
      });
    }

    speechCtrlRef.current.start();
  };

  const revealNextWord = useCallback(
    (markAsError: boolean) => {
      setRevealedCount((prev) => {
        if (prev >= expectedNormsRef.current.length) return prev;
        if (markAsError) {
          setErrorIndices((h) => new Set(h).add(prev));
          const wObj = wordsRef.current[prev];
          if (wObj) {
            const primary = extractPrimaryTajweedRulesForMistake(wObj.tajweedToken);
            if (primary[0]) {
              recordTajweedMistake(
                wObj,
                primary[0],
                'word_mistake',
                `كلمة احتجت تلميحاً فيها وتحتوي على «${primary[0].rule.nameArabic}»`,
                false
              );
            }
          }
        }
        const next = prev + 1;
        cursorRef.current = next;
        return next;
      });
    },
    [recordTajweedMistake]
  );

  const revealCurrentVerse = () => {
    if (revealedCount >= words.length) return;
    const currentVerseNum = words[revealedCount].verseNumber;
    let endIdx = revealedCount;
    while (endIdx < words.length && words[endIdx].verseNumber === currentVerseNum) {
      endIdx += 1;
    }
    setErrorIndices((prev) => {
      const next = new Set(prev);
      for (let i = revealedCount; i < endIdx; i++) next.add(i);
      return next;
    });
    for (let i = revealedCount; i < endIdx; i++) {
      const wObj = words[i];
      if (!wObj) continue;
      const primary = extractPrimaryTajweedRulesForMistake(wObj.tajweedToken);
      if (primary[0]) {
        recordTajweedMistake(
          wObj,
          primary[0],
          'word_mistake',
          `آية مكشوفة بالكامل — تحتوي هذه الكلمة على «${primary[0].rule.nameArabic}»`,
          false
        );
      }
    }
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
    setErrorIndices(new Set());
    setTajweedMistakes([]);
    setLiveTajweedAlert(null);
    setHeardText('');
    setSpeechError(null);
  };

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

  // Group ALL forgotten/skipped/confused RED words by Ayah for clean mistake collection at the end!
  const mistakesByAyah = useMemo(() => {
    const map = new Map<number, FlattenedMushafWord[]>();
    for (const w of words) {
      if (w.globalIndex < revealedCount && errorIndices.has(w.globalIndex)) {
        const arr = map.get(w.verseNumber) ?? [];
        arr.push(w);
        map.set(w.verseNumber, arr);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [errorIndices, revealedCount, words]);

  const totalMistakeWords = useMemo(
    () => mistakesByAyah.reduce((sum, [, arr]) => sum + arr.length, 0),
    [mistakesByAyah]
  );

  const accuracyPct =
    revealedCount > 0
      ? Math.max(0, Math.round(((revealedCount - totalMistakeWords) / revealedCount) * 100))
      : 100;

  const groupedTajweedMistakes = useMemo(
    () => groupTajweedMistakesByRule(tajweedMistakes),
    [tajweedMistakes]
  );

  const currentVerseTajweedBreakdown = useMemo(() => {
    const vWords = words.filter((w) => w.verseNumber === currentVerseNumber);
    return vWords
      .map((w) => ({
        word: w,
        rules: extractWordTajweedRules(w.tajweedToken),
      }))
      .filter((entry) => entry.rules.length > 0);
  }, [currentVerseNumber, words]);

  const handleSaveTajweedMistakesToNotebook = async () => {
    if (!surahMeta || tajweedMistakes.length === 0) return;
    // Group by ayah so each ayah note lists every exact Tajweed rule clearly
    const byVerse = new Map<number, TajweedMistakeRecord[]>();
    for (const m of tajweedMistakes) {
      const list = byVerse.get(m.verseNumber) ?? [];
      list.push(m);
      byVerse.set(m.verseNumber, list);
    }
    for (const [vNum, items] of byVerse.entries()) {
      const summaryLines = items
        .map((i) => `${i.ruleNameArabic} في «${i.wordPlain}»`)
        .join(' • ');
      await addOrIncrementErrorNote({
        surahNumber: surahNum,
        verseNumber: vNum,
        category: 'personal_note',
        note: `أخطاء وتنبيهات تجويد في سورة ${surahMeta.nameArabic} آية ${vNum}: ${summaryLines}`,
        summary: `تجميع ${items.length} موضع تجويد (${Array.from(new Set(items.map((x) => x.ruleNameArabic))).join('، ')})`,
      });
    }
    showToast(
      `تم حفظ ${toArabicDigits(tajweedMistakes.length)} خطأ/تنبيه تجويد بالتفصيل في دفتر الأخطاء ✓`
    );
  };

  const handleCopyTajweedReport = async () => {
    if (!surahMeta || tajweedMistakes.length === 0) return;
    try {
      await navigator.clipboard.writeText(
        formatTajweedReportText(surahMeta.nameArabic, tajweedMistakes)
      );
      showToast('تم نسخ تقرير أخطاء التجويد إلى الحافظة ✓');
    } catch {
      showToast('يمكنك حفظ أخطاء التجويد مباشرة في دفتر الأخطاء.');
    }
  };

  const handleSaveAllMistakesToNotebook = async () => {
    if (!surahMeta || mistakesByAyah.length === 0) return;
    for (const [vNum, wList] of mistakesByAyah) {
      await addOrIncrementErrorNote({
        surahNumber: surahNum,
        verseNumber: vNum,
        category: 'frequently_forgotten',
        note: `غلطات وتوقفات التسميع في سورة ${surahMeta.nameArabic} آية ${vNum}: ${wList.map((w) => w.token.plain).join(' — ')}`,
        summary: `تجميع ${wList.length} كلمة مغلوطة/منسية من اختبار التلاوة`,
      });
    }
    showToast(
      `تم تجميع وحفظ غلطات ${toArabicDigits(mistakesByAyah.length)} آية (${toArabicDigits(totalMistakeWords)} كلمة) في دفتر الأخطاء ✓`
    );
  };

  const handleCreateFlashcardsForMistakeAyahs = async () => {
    if (!surahMeta || mistakesByAyah.length === 0) return;
    for (const [vNum, wList] of mistakesByAyah) {
      await createCustomFlashcard({
        surahNumber: surahNum,
        verseNumber: vNum,
        cardType: 'verse_beginning',
        personalNote: `آية بها غلطات في التسميع: ${wList.map((w) => w.token.plain).join(' — ')}`,
      });
    }
    showToast(`تم إنشاء ${toArabicDigits(mistakesByAyah.length)} بطاقة فلاش كارد للآيات المغلوطة ✓`);
  };

  const handleCopyMistakesSummary = async () => {
    if (!surahMeta || mistakesByAyah.length === 0) return;
    const lines = [
      `ملخص غلطات التسميع — سورة ${surahMeta.nameArabic} (الآيات ${startVerse}–${endVerse})`,
      `نسبة الإتقان: ${accuracyPct}% • عدد الكلمات المغلوطة/المنسية: ${totalMistakeWords}`,
      ...mistakesByAyah.map(
        ([vNum, wList]) => `- الآية ${vNum}: ${wList.map((w) => w.token.plain).join(' ، ')}`
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast('تم نسخ ملخّص الغلطات إلى الحافظة ✓');
    } catch {
      showToast('يمكنك حفظ الغلطات مباشرة في دفتر الأخطاء بضغطة زر.');
    }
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
    <div className="space-y-4 sm:space-y-5">
      {/* Selector Bar (sleek 1-line summary on Mobile so Blank Page + Mic sit right at the top!) */}
      {!lockSelection && (
        <section className="wird-card space-y-3 p-3.5 sm:space-y-3.5 sm:p-5">
          {/* Mobile 1-Line Compact Header */}
          <div className="flex items-center justify-between gap-2 sm:hidden">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-wird-emerald">
                سورة {surahMeta.nameArabic} ({toArabicDigits(startVerse)}–{toArabicDigits(endVerse)})
              </p>
              <p className="text-[11px] text-wird-muted">
                {highSensitivity ? 'حساسية عالية للكلمات الصعبة ✓' : 'حساسية متوازنة'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMobileSelectorOpen((v) => !v)}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-wird-border bg-wird-surfaceAlt/70 px-3 py-1.5 text-xs font-semibold text-wird-text"
            >
              <span>تغيير السورة</span>
              {mobileSelectorOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>

          <div className={`${mobileSelectorOpen ? 'block' : 'hidden'} space-y-3.5 sm:block`}>
            <div className="hidden flex-wrap items-center justify-between gap-2 sm:flex">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-wird-text">
                  <Sparkles className="h-4 w-4 text-wird-gold" />
                  <span>اختبر نفسك بالتلاوة — الصفحة الفارغة</span>
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-wird-muted">
                  اتلُ بصوتك بسلاسة؛ لو تخطّيت كلمة أو انتقلت للآية التالية يُكمل معك تلقائياً ويُعلّم ما نسيته{' '}
                  <strong className="text-[#c81e1e] dark:text-[#f87171]">بالأحمر</strong> لتجميع كل غلطاتك في النهاية.
                </p>
              </div>
              <TajweedControls />
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <label className="col-span-2 text-xs">
                <span className="mb-1 block font-medium text-wird-muted">السورة</span>
                <select
                  value={surahNum}
                  onChange={(e) => {
                    const nextS = Number(e.target.value);
                    const pages = getSurahMushafPages(quranUthmani, nextS);
                    const firstPage = pages[0];
                    applySelection(
                      nextS,
                      firstPage?.startVerse ?? 1,
                      firstPage?.endVerse ?? (quranMeta.surahs[nextS - 1]?.ayahCount ?? 1)
                    );
                  }}
                  className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2.5 text-sm text-wird-text"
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
                    applySelection(surahNum, v, Math.max(v, endVerse));
                  }}
                  className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2.5 text-sm text-wird-text"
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
                    const v = Math.max(
                      startVerse,
                      Math.min(surahMeta.ayahCount, Number(e.target.value) || startVerse)
                    );
                    applySelection(surahNum, startVerse, v);
                  }}
                  className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2.5 text-sm text-wird-text"
                />
              </label>
            </div>

            {surahPages.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-medium text-wird-muted">الصفحة:</span>
                {surahPages.slice(0, 6).map((pg) => {
                  const isSelected = startVerse === pg.startVerse && endVerse === pg.endVerse;
                  return (
                    <button
                      key={pg.page}
                      type="button"
                      onClick={() => applySelection(surahNum, pg.startVerse, pg.endVerse)}
                      className={`rounded-full border px-3 py-1.5 font-medium transition ${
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
                  onClick={() => applySelection(surahNum, 1, surahMeta.ayahCount)}
                  className={`rounded-full border px-3 py-1.5 font-medium transition ${
                    startVerse === 1 && endVerse === surahMeta.ayahCount
                      ? 'border-wird-emerald bg-wird-emerald text-white'
                      : 'border-wird-border bg-wird-surface text-wird-muted hover:text-wird-text'
                  }`}
                >
                  السورة كاملة
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Mobile-First Ergonomic Control Dock */}
      <section className="wird-card space-y-3.5 p-4 sm:p-5">
        {/* Primary Action Row */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          {!isListening ? (
            <button
              type="button"
              onClick={startListening}
              disabled={isCompleted}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-wird-emerald px-5 py-3 text-sm font-bold text-white shadow-calm transition hover:bg-wird-emeraldHover disabled:opacity-50 sm:w-auto"
            >
              <Mic className="h-4 w-4" />
              <span>{revealedCount > 0 ? 'استئناف التلاوة بالمايك' : 'ابدأ التلاوة بصوتك'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopListening}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-wird-danger px-5 py-3 text-sm font-bold text-white shadow-calm sm:w-auto"
            >
              <span className="h-2.5 w-2.5 animate-ping rounded-full bg-white" />
              <MicOff className="h-4 w-4" />
              <span>إيقاف الميكروفون (جاري الاستماع...)</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <button
              type="button"
              onClick={() => revealNextWord(true)}
              disabled={isCompleted}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-[#c81e1e] transition hover:bg-red-500/20 disabled:opacity-40 dark:text-[#f87171]"
              title="يكشف الكلمة التالية ويُعلّمها بالأحمر (أو اضغط Space)"
            >
              <HelpCircle className="h-4 w-4 shrink-0" />
              <span>تلميح كلمة</span>
            </button>

            <button
              type="button"
              onClick={revealCurrentVerse}
              disabled={isCompleted}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-wird-border bg-wird-surface px-3 py-2 text-xs font-medium text-wird-text hover:border-wird-emerald disabled:opacity-40"
            >
              <Eye className="h-3.5 w-3.5 shrink-0" />
              <span>كشف الآية</span>
            </button>
          </div>
        </div>

        {/* Secondary Utility Row (simplified on mobile: Sheikh Play + Expandable Extra Tools!) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => sheikhPlayer.toggleSingleAyah(currentVerseNumber)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              sheikhPlayer.isPlaying
                ? 'border-wird-emerald bg-wird-emerald text-white shadow-sm'
                : 'border-wird-emerald/40 bg-wird-emeraldSoft/60 text-wird-emerald hover:bg-wird-emerald hover:text-white'
            }`}
            title={`سماع الشيخ ${reciter.nameArabic} أثناء التسميع`}
          >
            {sheikhPlayer.isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>إيقاف الشيخ ({toArabicDigits(sheikhPlayer.activeVerse)})</span>
              </>
            ) : (
              <>
                <Headphones className="h-3.5 w-3.5" />
                <span>سماع الشيخ (آية {toArabicDigits(currentVerseNumber)})</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileExtraToolsOpen((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-medium sm:hidden ${
              mobileExtraToolsOpen
                ? 'border-wird-emerald bg-wird-emeraldSoft text-wird-emerald'
                : 'border-wird-border text-wird-muted'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>أدوات إضافية</span>
            {mobileExtraToolsOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          <div className={`${mobileExtraToolsOpen ? 'flex' : 'hidden'} flex-wrap items-center gap-1.5 sm:flex`}>
            <button
              type="button"
              onClick={() => setShowAudioHelper((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                showAudioHelper
                  ? 'border-wird-emerald bg-wird-emeraldSoft text-wird-emerald'
                  : 'border-wird-border text-wird-muted hover:border-wird-emerald hover:text-wird-emerald'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>خيارات الشيخ</span>
            </button>
            <button
              type="button"
              onClick={() => setShowTajweedInspector((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                showTajweedInspector
                  ? 'border-wird-emerald bg-wird-emeraldSoft text-wird-emerald'
                  : 'border-wird-border text-wird-muted hover:border-wird-emerald hover:text-wird-emerald'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                أحكام التجويد
                {tajweedMistakes.length > 0 ? ` (${toArabicDigits(tajweedMistakes.length)})` : ''}
              </span>
            </button>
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
              onClick={() => setHighSensitivity((v) => !v)}
              className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                highSensitivity
                  ? 'border-wird-emerald/40 bg-wird-emeraldSoft/50 text-wird-emerald'
                  : 'border-wird-border text-wird-muted'
              }`}
              title="تسمح بفهم الكلمات القرآنية الصعبة والتقارب الصوتي دون تعليق"
            >
              {highSensitivity ? 'حساسية عالية ✓' : 'حساسية عادية'}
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
              <span>إفراغ</span>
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
              الآية {toArabicDigits(currentVerseNumber)} •{' '}
              <span className={totalMistakeWords > 0 ? 'font-bold text-[#c81e1e] dark:text-[#f87171]' : ''}>
                غلطات/منسية: {toArabicDigits(totalMistakeWords)} ({toArabicDigits(mistakesByAyah.length)} آية)
              </span>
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
              <span className="font-bold">
                {micStatus === 'reconnecting' ? 'إعادة وصل تلقائية: ' : 'يستمع الآن (متواصل): '}
              </span>
              <span className="text-wird-text">
                {micNotice
                  ? micNotice
                  : heardText
                  ? `«${heardText}»`
                  : 'ابدأ بتلاوة الآية الأولى بصوت واضح...'}
              </span>
            </div>
          )}
          {!speechSupported && !speechError && (
            <div className="flex items-center gap-2 rounded-xl bg-wird-surfaceAlt px-3.5 py-2 text-xs text-wird-muted">
              <AlertTriangle className="h-4 w-4 shrink-0 text-wird-amber" />
              <span>التعرف الصوتي غير مدعوم في هذا المتصفح — يمكنك استخدام أزرار التلميح وكشف الآية للتسميع اليدوي.</span>
            </div>
          )}
          {speechError && (
            <div className="flex items-center gap-2 rounded-xl bg-wird-amberSoft/70 px-3.5 py-2 text-xs text-wird-amber">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{speechError}</span>
            </div>
          )}
          {actionToast && <p className="text-xs font-semibold text-wird-emerald">{actionToast}</p>}
          {liveTajweedAlert && (
            <div className="flex items-start justify-between gap-2 rounded-xl border border-wird-border bg-wird-surfaceAlt/80 px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-1.5 font-bold text-wird-text">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: liveTajweedAlert.cssColorVar }}
                  />
                  <span>تنبيه تجويد (مساعد):</span>
                  <span style={{ color: liveTajweedAlert.cssColorVar }}>
                    {liveTajweedAlert.ruleNameArabic}
                  </span>
                  <span className="font-normal text-wird-muted">
                    — آية {toArabicDigits(liveTajweedAlert.verseNumber)} • «{liveTajweedAlert.wordPlain}»
                  </span>
                </p>
                <p className="mt-0.5 text-[11px] text-wird-muted">
                  {liveTajweedAlert.explanationArabic}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLiveTajweedAlert(null)}
                className="shrink-0 rounded-lg p-1 text-wird-muted hover:text-wird-text"
                aria-label="إغلاق تنبيه التجويد"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Exact Tajweed Inspector for Current Ayah (shows EVERY Tajweed rule + 1-tap log!) */}
        {showTajweedInspector && (
          <div className="space-y-3 rounded-2xl border border-wird-emerald/25 bg-wird-surfaceAlt/55 p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-wird-text">
                  أحكام التجويد في الآية {toArabicDigits(currentVerseNumber)} (اضغط على أي حكم لتسجيل خطأ فيه)
                </p>
                <p className="text-[11px] text-wird-muted">
                  يعرض لك الأحكام الموثّقة كلمةً بكلمة لمعرفة نوع الحكم الذي أخطأت فيه بالضبط وتجميعه في التقرير.
                </p>
              </div>
            </div>

            {currentVerseTajweedBreakdown.length === 0 ? (
              <p className="text-xs text-wird-muted">
                لا توجد أحكام تجويد بارزة مسجّلة على هذه الآية.
              </p>
            ) : (
              <div className="space-y-2">
                {currentVerseTajweedBreakdown.map(({ word, rules }) => (
                  <div
                    key={word.globalIndex}
                    className="rounded-xl border border-wird-border bg-wird-surface p-2.5"
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (word.token.wbwAudioIndex !== null) {
                            playSingleWordAudio(
                              surahNum,
                              word.verseNumber,
                              word.token.wbwAudioIndex,
                              settings.playbackSpeed
                            );
                          }
                        }}
                        className="inline-flex items-center gap-1.5 text-right hover:opacity-80"
                        title="اضغط لسماع نطق هذه الكلمة"
                      >
                        <Volume2 className="h-3.5 w-3.5 text-wird-emerald" />
                        <span className="quran-text text-xl leading-none text-wird-text">
                          <RenderTajweedSegments segments={word.tajweedToken.segments} />
                        </span>
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {rules.map((occ) => {
                        const recId = `tj-${surahNum}-${word.verseNumber}-${word.globalIndex}-${occ.rule.ruleClass}`;
                        const alreadyLogged = tajweedMistakes.some((m) => m.id === recId);
                        return (
                          <button
                            key={occ.rule.ruleClass}
                            type="button"
                            onClick={() => {
                              if (alreadyLogged) {
                                setTajweedMistakes((prev) => prev.filter((m) => m.id !== recId));
                              } else {
                                recordTajweedMistake(
                                  word,
                                  occ,
                                  'self_logged',
                                  `خطأ تجويد مُسجَّل في «${occ.rule.nameArabic}»`,
                                  false
                                );
                                showToast(`تم تسجيل خطأ تجويد: ${occ.rule.nameArabic} ✓`);
                              }
                            }}
                            title={occ.rule.explanationArabic}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                              alreadyLogged
                                ? 'border-red-500/50 bg-red-500/10 text-[#c81e1e] dark:text-[#f87171]'
                                : 'border-wird-border bg-wird-bg text-wird-text hover:border-wird-emerald'
                            }`}
                          >
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: occ.rule.cssColorVar }}
                            />
                            <span>{occ.rule.nameArabic}</span>
                            {alreadyLogged ? <span>✓ مسجّل</span> : <span className="opacity-65">+ خطأ</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Live Sheikh Audio Bar During Recitation (choose Sheikh, play passage/ayah, repeat 1x/2x/3x/5x/∞, speed 0.75x..2x) */}
        {(showAudioHelper || sheikhPlayer.isPlaying || sheikhPlayer.audioError) && (
          <div className="space-y-3 rounded-2xl border border-wird-emerald/25 bg-wird-surfaceAlt/65 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => sheikhPlayer.togglePassagePlay(currentVerseNumber)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-wird-emerald text-white shadow-sm transition hover:bg-wird-emeraldHover"
                  aria-label={sheikhPlayer.isPlaying ? 'إيقاف صوت الشيخ' : 'تشغيل تلاوة الشيخ للمقطع'}
                  title="تشغيل المقطع كاملاً بصوت الشيخ"
                >
                  {sheikhPlayer.isPlaying ? (
                    <Pause className="h-4 w-4" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                </button>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-wird-text">
                    <Headphones className="h-3.5 w-3.5 text-wird-emerald" />
                    <span className="truncate">{reciter.nameArabic}</span>
                  </p>
                  <p className="text-[11px] text-wird-muted">
                    {sheikhPlayer.isPlaying
                      ? `يقرأ الآن الآية ${toArabicDigits(sheikhPlayer.activeVerse)} • السرعة ${settings.playbackSpeed}x`
                      : `اضغط ▶ لتلاوة المقطع، أو اضغط رقم أي آية ﴿١﴾ لسماعها منفردةً`}
                  </p>
                </div>
              </div>

              <select
                aria-label="اختيار القارئ أثناء التسميع"
                value={settings.preferredReciterId}
                onChange={(e) => updateSettings({ preferredReciterId: e.target.value })}
                className="rounded-xl border border-wird-border bg-wird-surface px-2.5 py-1.5 text-xs text-wird-text outline-none focus:border-wird-emerald"
              >
                {VERIFIED_RECITERS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nameArabic}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-wird-border bg-wird-surface px-2 py-1">
                <span className="text-[11px] text-wird-muted">تكرار الآية:</span>
                {VERSE_REPEAT_OPTIONS.map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setSheikhRepeatCount(cnt)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      sheikhRepeatCount === cnt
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
                onClick={() => setSheikhRepeatPassage((r) => !r)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  sheikhRepeatPassage
                    ? 'border-wird-gold bg-wird-goldSoft text-wird-gold'
                    : 'border-wird-border bg-wird-surface text-wird-muted hover:text-wird-text'
                }`}
              >
                <Repeat className="h-3.5 w-3.5" />
                <span>تكرار المقطع</span>
              </button>

              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-wird-border bg-wird-surface px-2 py-1">
                <span className="text-[11px] text-wird-muted">السرعة:</span>
                {PLAYBACK_SPEEDS.map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => updateSettings({ playbackSpeed: spd })}
                    className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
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
            </div>

            {sheikhPlayer.audioError && (
              <p className="text-xs text-wird-danger">{sheikhPlayer.audioError}</p>
            )}
          </div>
        )}

        {showTafsirHelper && (
          <VerseTafsirBox surahNumber={surahNum} startVerse={currentVerseNumber} compact />
        )}
      </section>

      {/* THE BLANK MUSHAF PAGE */}
      <section className="wird-card relative overflow-hidden border-2 border-wird-border bg-wird-bg p-5 shadow-calm sm:p-9">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-wird-border pb-3 text-xs">
          <span className="font-bold text-wird-emerald">سورة {surahMeta.nameArabic}</span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-wird-muted">
              اضغط الكلمة لنطقها 🔊 • اضغط رقم الآية ﴿١﴾ لسماعها بصوت الشيخ
            </span>
            <span className="rounded-full bg-wird-goldSoft px-3 py-0.5 font-semibold text-wird-gold">
              الآيات {toArabicDigits(startVerse)} – {toArabicDigits(endVerse)}
              {passageVerses[0] ? ` • ص ${toArabicDigits(passageVerses[0].page)}` : ''}
            </span>
          </div>
        </div>

        {surahMeta.bismillah && startVerse === 1 && (
          <p className="quran-text mb-6 text-center text-2xl text-wird-emerald">
            {surahMeta.bismillah}
          </p>
        )}

        <div className={`quran-text ${fontSizeClass} min-h-[240px] text-justify leading-[2.55] text-wird-text`}>
          {versesGrouped.map(([vNum, vWords]) => {
            const verseComplete = vWords.every((w) => w.globalIndex < revealedCount);
            const verseHasErrors = vWords.some(
              (w) => w.globalIndex < revealedCount && errorIndices.has(w.globalIndex)
            );
            const isSheikhReadingVerse = sheikhPlayer.isPlaying && sheikhPlayer.activeVerse === vNum;
            return (
              <span
                key={vNum}
                className={`inline transition ${isSheikhReadingVerse ? 'ayah-inline-playing' : ''}`}
              >
                {vWords.map((w) => {
                  const isRevealed = w.globalIndex < revealedCount;
                  const isNextCursor = w.globalIndex === revealedCount;
                  const isMarkedRed = errorIndices.has(w.globalIndex);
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
                            isMarkedRed ? 'word-forgotten-red' : ''
                          } ${isPlayingWord ? 'quran-word-playing' : ''}`}
                          title={
                            isMarkedRed
                              ? 'كلمة منسية / متخطّاة (مُعلَّمة بالأحمر) — اضغط لسماع نطقها فقط'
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
                        aria-label={isNextCursor ? 'اضغط لتلميح الكلمة التالية بالأحمر' : 'كلمة مخفية'}
                      />{' '}
                    </React.Fragment>
                  );
                })}
                <button
                  type="button"
                  onClick={() => sheikhPlayer.toggleSingleAyah(vNum)}
                  className={`ayah-end-mark ayah-end-mark-btn ${
                    isSheikhReadingVerse
                      ? 'ayah-end-mark-playing'
                      : verseHasErrors
                      ? '!text-[#c81e1e] dark:!text-[#f87171]'
                      : verseComplete
                      ? ''
                      : 'opacity-70 hover:opacity-100'
                  }`}
                  title={
                    isSheikhReadingVerse
                      ? `إيقاف تلاوة الآية ${toArabicDigits(vNum)}`
                      : `اضغط لسماع الآية ${toArabicDigits(vNum)} بصوت ${reciter.nameArabic}`
                  }
                  aria-label={
                    isSheikhReadingVerse
                      ? `إيقاف تلاوة الآية ${toArabicDigits(vNum)}`
                      : `سماع الآية ${toArabicDigits(vNum)} بصوت الشيخ`
                  }
                >
                  ﴿{toArabicDigits(vNum)}﴾
                </button>{' '}
              </span>
            );
          })}
        </div>

        {/* COMPREHENSIVE END-OF-RECITATION MISTAKES COLLECTOR */}
        {mistakesByAyah.length > 0 && (
          <div className="mt-6 space-y-4 rounded-2xl border border-red-500/35 bg-red-500/5 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#c81e1e] dark:text-[#f87171]">
                  تجميع الغلطات والكلمات المنسية ({toArabicDigits(mistakesByAyah.length)} آية •{' '}
                  {toArabicDigits(totalMistakeWords)} كلمة)
                </h3>
                <p className="mt-0.5 text-[11px] text-wird-muted">
                  نسبة الإتقان حتى الآن: <strong className="text-wird-text">{toArabicDigits(accuracyPct)}٪</strong> —
                  اضغط على أي كلمة حمراء لسماع نطقها منفردةً 🔊
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={handleSaveAllMistakesToNotebook}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#c81e1e] px-3 py-2 text-xs font-semibold text-white transition hover:opacity-90 dark:bg-red-500/85"
                >
                  <NotebookPen className="h-3.5 w-3.5" />
                  <span>حفظ الكل في دفتر الأخطاء</span>
                </button>
                <button
                  type="button"
                  onClick={handleCreateFlashcardsForMistakeAyahs}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-wird-emerald/40 bg-wird-surface px-3 py-2 text-xs font-semibold text-wird-emerald hover:bg-wird-emeraldSoft"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>تحويلها لفلاش كاردز</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyMistakesSummary}
                  className="inline-flex items-center gap-1 rounded-xl border border-wird-border bg-wird-surface px-2.5 py-2 text-xs font-medium text-wird-muted hover:text-wird-text"
                  title="نسخ قائمة الغلطات"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>نسخ</span>
                </button>
              </div>
            </div>

            {/* Grouped per-Ayah Mistake Breakdown */}
            <div className="space-y-2.5">
              {mistakesByAyah.map(([vNum, wList]) => {
                const fullVerseWordsCount = words.filter((w) => w.verseNumber === vNum).length;
                const fullAyahSkipped = wList.length >= fullVerseWordsCount;
                return (
                  <div
                    key={vNum}
                    className="rounded-xl border border-red-500/25 bg-wird-surface p-3"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#c81e1e] dark:text-[#f87171]">
                          سورة {surahMeta.nameArabic} — الآية {toArabicDigits(vNum)}
                        </span>
                        {fullAyahSkipped && (
                          <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-bold text-[#c81e1e] dark:text-[#f87171]">
                            آية متخطّاة / ملتبسة بالكامل
                          </span>
                        )}
                      </div>
                      <VerseAudioMiniPlayer
                        surahNumber={surahNum}
                        startVerse={vNum}
                        compact
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {wList.map((fw) => {
                        const wordRules = extractPrimaryTajweedRulesForMistake(fw.tajweedToken);
                        return (
                          <button
                            key={fw.globalIndex}
                            type="button"
                            onClick={() => {
                              if (fw.token.wbwAudioIndex !== null) {
                                playSingleWordAudio(
                                  surahNum,
                                  fw.verseNumber,
                                  fw.token.wbwAudioIndex,
                                  settings.playbackSpeed
                                );
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/5 px-2.5 py-1 transition hover:border-red-500"
                            title="اضغط لسماع نطق هذه الكلمة فقط"
                          >
                            <Volume2 className="h-3 w-3 text-[#c81e1e] dark:text-[#f87171]" />
                            <span className="quran-text text-base leading-none text-[#c81e1e] dark:text-[#f87171]">
                              {fw.token.plain}
                            </span>
                            {wordRules[0] && (
                              <span
                                className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-white"
                                style={{ backgroundColor: wordRules[0].rule.cssColorVar }}
                              >
                                {wordRules[0].rule.nameArabic}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {actionToast && actionToast.includes('بطاقة فلاش كارد') && (
              <button
                type="button"
                onClick={() => openFlashcardsWithFilter('due')}
                className="text-xs font-bold text-wird-emerald underline"
              >
                افتح بطاقات المراجعة الآن ←
              </button>
            )}
          </div>
        )}

        {/* EXACT TAJWEED MISTAKES REPORT (GROUPED BY SPECIFIC TAJWEED RULE!) */}
        {groupedTajweedMistakes.length > 0 && (
          <div className="mt-5 space-y-3.5 rounded-2xl border border-wird-gold/40 bg-wird-goldSoft/25 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-wird-text">
                  <Sparkles className="h-4 w-4 text-wird-gold" />
                  <span>
                    تقرير أخطاء وتنبيهات التجويد بالتحديد ({toArabicDigits(tajweedMistakes.length)} موضع •{' '}
                    {toArabicDigits(groupedTajweedMistakes.length)} حكم)
                  </span>
                </h3>
                <p className="mt-0.5 text-[11px] text-wird-muted">
                  يعرض لك نوع حكم التجويد الدقيق في كل كلمة أخطأت فيها أو رُصد فيها تنبيه مساعد أثناء التسميع.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={handleSaveTajweedMistakesToNotebook}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-wird-emerald px-3 py-2 text-xs font-semibold text-white hover:bg-wird-emeraldHover"
                >
                  <NotebookPen className="h-3.5 w-3.5" />
                  <span>حفظ أخطاء التجويد في دفتر الأخطاء</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyTajweedReport}
                  className="inline-flex items-center gap-1 rounded-xl border border-wird-border bg-wird-surface px-2.5 py-2 text-xs font-medium text-wird-muted hover:text-wird-text"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>نسخ</span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {groupedTajweedMistakes.map((group) => (
                <div
                  key={group.ruleClass}
                  className="rounded-xl border border-wird-border bg-wird-surface p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: group.cssColorVar }}
                      />
                      <span
                        className="text-xs font-bold"
                        style={{ color: group.cssColorVar }}
                      >
                        {group.ruleNameArabic}
                      </span>
                      <span className="rounded-full bg-wird-surfaceAlt px-2 py-0.5 text-[10px] font-semibold text-wird-muted">
                        {toArabicDigits(group.items.length)}{' '}
                        {group.items.length === 1 ? 'موضع' : 'مواضع'}
                      </span>
                    </div>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-wird-muted">
                    {group.explanationArabic}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {group.items.map((item) => (
                      <div
                        key={item.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-wird-border bg-wird-bg px-2.5 py-1 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (item.wbwAudioIndex !== null) {
                              playSingleWordAudio(
                                surahNum,
                                item.verseNumber,
                                item.wbwAudioIndex,
                                settings.playbackSpeed
                              );
                            }
                          }}
                          className="inline-flex items-center gap-1 hover:opacity-80"
                          title="اضغط لسماع نطق هذه الكلمة"
                        >
                          <Volume2
                            className="h-3 w-3 shrink-0"
                            style={{ color: item.cssColorVar }}
                          />
                          <span className="quran-text text-base leading-none text-wird-text">
                            {item.wordPlain}
                          </span>
                        </button>
                        <span className="text-[10px] text-wird-muted">
                          (آية {toArabicDigits(item.verseNumber)})
                        </span>
                        <span className="rounded bg-wird-surfaceAlt px-1.5 py-0.5 text-[9px] text-wird-muted">
                          {item.source === 'timing_assist'
                            ? 'سرعة مد/غنة'
                            : item.source === 'self_logged'
                            ? 'مسجّل ذاتياً'
                            : 'كلمة مغلوطة'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setTajweedMistakes((prev) => prev.filter((x) => x.id !== item.id))
                          }
                          className="text-wird-muted hover:text-wird-danger"
                          aria-label="إزالة من تقرير التجويد"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <p className="text-[11px] leading-relaxed text-wird-muted">
              <strong>تنبيه أمانة:</strong> تحليل التجويد الآلي أداة مساعدة تقديرية لتنبيهك لمواضع الأحكام
              الموثّقة وسرعة المدود والغُنن، ولا يُغني عن التلقي والمشافهة على معلم متقن لاعتماد صحة
              التجويد.
            </p>
          </div>
        )}

        {/* Completion Banner */}
        {isCompleted && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-wird-emerald/35 bg-wird-emeraldSoft/70 p-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-7 w-7 shrink-0 text-wird-emerald" />
              <div>
                <p className="text-sm font-bold text-wird-emerald">
                  ما شاء الله! أتممت تسميع المقطع (نسبة الإتقان: {toArabicDigits(accuracyPct)}٪)
                </p>
                <p className="text-xs text-wird-muted">
                  إجمالي الكلمات: {toArabicDigits(words.length)} • غلطات/منسية بالأحمر:{' '}
                  {toArabicDigits(totalMistakeWords)} ({toArabicDigits(mistakesByAyah.length)} آية)
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {mistakesByAyah.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const firstErrV = mistakesByAyah[0][0];
                    const lastErrV = mistakesByAyah[mistakesByAyah.length - 1][0];
                    applySelection(surahNum, firstErrV, lastErrV);
                  }}
                  className="rounded-xl border border-red-500/40 bg-wird-surface px-4 py-2 text-xs font-semibold text-[#c81e1e] hover:bg-red-500/10 dark:text-[#f87171]"
                >
                  إعادة تسميع نطاق الغلطات فقط
                </button>
              )}
              <button
                type="button"
                onClick={resetBlankPage}
                className="rounded-xl border border-wird-emerald/40 bg-wird-surface px-4 py-2 text-xs font-semibold text-wird-emerald hover:bg-wird-emerald hover:text-white"
              >
                إعادة المقطع كاملاً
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
                      hintsUsed: totalMistakeWords,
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
          ورصد التوقفات أثناء التسميع الذاتي ومراجعة الحفظ، ولا تُغني عن التلقي والمشافهة على معلم متقن لضبط أحكام
          التجويد وصحة القراءة.
        </p>
      </div>
    </div>
  );
};
