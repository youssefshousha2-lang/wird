import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Headphones,
  Info,
  Mic,
  Pause,
  Play,
  Repeat,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useWird } from '../context/WirdContext';
import {
  buildSurahAudioUrl,
  buildVerseAudioUrl,
  getReciterById,
  VERIFIED_RECITERS,
} from '../data/reciters';
import { getVerseRange, toArabicDigits } from '../services/quranService';
import { QuranVerseText } from '../components/QuranVerseText';
import { TajweedControls } from '../components/TajweedControls';
import { TarteelRecitationPanel } from '../components/TarteelRecitationPanel';
import { QuranAttributionBadge } from '../components/QuranAttributionBadge';

const SPEEDS = [0.75, 1, 1.25];
const VERSE_REPEAT_OPTIONS = [1, 3, 5, 0]; // 0 means infinite single-verse loop

function formatAudioClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const AudioRecitationView: React.FC = () => {
  const { quranMeta, quranUthmani, settings, updateSettings, audioTarget } = useWird();

  const [studioMode, setStudioMode] = useState<'recite_test' | 'listen'>(
    audioTarget?.mode ?? 'recite_test'
  );
  const [surahNum, setSurahNum] = useState(audioTarget?.surahNumber ?? 67);
  const [startVerse, setStartVerse] = useState(audioTarget?.startVerse ?? 1);
  const [endVerse, setEndVerse] = useState(audioTarget?.endVerse ?? 12);

  const [isPlaying, setIsPlaying] = useState(false);
  const [activeVerse, setActiveVerse] = useState(startVerse);
  const [verseRepeatCount, setVerseRepeatCount] = useState<number>(1);
  const [repeatPassage, setRepeatPassage] = useState<boolean>(false);
  const [hideTextForRecall, setHideTextForRecall] = useState<boolean>(
    settings.listenBeforeRecallDefault
  );
  const [audioError, setAudioError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Voice recording for personal self-review
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [recordingError, setRecordingError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (audioTarget) {
      setSurahNum(audioTarget.surahNumber);
      setStartVerse(audioTarget.startVerse);
      setEndVerse(audioTarget.endVerse);
      setActiveVerse(audioTarget.startVerse);
      if (audioTarget.mode) {
        setStudioMode(audioTarget.mode);
      }
    }
  }, [audioTarget]);

  const surahMeta = quranMeta?.surahs[surahNum - 1];
  const reciter = getReciterById(settings.preferredReciterId);
  const isSurahLevel = reciter.granularity === 'surah';

  const passageVerses = useMemo(() => {
    if (!quranUthmani || !surahMeta) return [];
    const s = Math.max(1, Math.min(surahMeta.ayahCount, startVerse));
    const e = Math.max(s, Math.min(surahMeta.ayahCount, endVerse));
    return getVerseRange(quranUthmani, surahNum, s, e);
  }, [endVerse, quranUthmani, startVerse, surahMeta, surahNum]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (recordedAudioUrl) URL.revokeObjectURL(recordedAudioUrl);
    };
  }, [recordedAudioUrl]);

  const stopPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  };

  const attachAudioListeners = (audio: HTMLAudioElement) => {
    audio.ontimeupdate = () => setCurrentTime(audio.currentTime || 0);
    audio.onloadedmetadata = () => setDuration(audio.duration || 0);
    audio.ondurationchange = () => setDuration(audio.duration || 0);
  };

  const playSurahFull = () => {
    setAudioError(null);
    if (!audioRef.current) audioRef.current = new Audio();
    const audio = audioRef.current;
    attachAudioListeners(audio);

    const url = buildSurahAudioUrl(settings.preferredReciterId, surahNum);
    if (audio.src !== url) {
      audio.src = url;
      setCurrentTime(0);
    }
    audio.playbackRate = settings.playbackSpeed || 1;
    audio.onended = () => {
      if (repeatPassage) {
        audio.currentTime = 0;
        audio.play().catch(() => setIsPlaying(false));
      } else {
        setIsPlaying(false);
      }
    };
    audio.onerror = () => {
      setIsPlaying(false);
      setAudioError('تعذّر تحميل التلاوة الصوتية. تأكد من الاتصال بالإنترنت أو جرّب قارئاً آخر.');
    };
    audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => {
        setIsPlaying(false);
        setAudioError('لم يسمح المتصفح بالتشغيل التلقائي — اضغط زر التشغيل للمتابعة.');
      });
  };

  const playFromVerse = (verseNumber: number, repeatIteration = 1) => {
    if (isSurahLevel) {
      playSurahFull();
      return;
    }
    setAudioError(null);
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    const audio = audioRef.current;
    attachAudioListeners(audio);

    const url = buildVerseAudioUrl(settings.preferredReciterId, surahNum, verseNumber);
    audio.src = url;
    audio.playbackRate = settings.playbackSpeed || 1;
    setActiveVerse(verseNumber);

    audio.onended = () => {
      if (verseRepeatCount === 0) {
        playFromVerse(verseNumber, repeatIteration + 1);
        return;
      }
      if (repeatIteration < verseRepeatCount) {
        playFromVerse(verseNumber, repeatIteration + 1);
        return;
      }
      const safeEnd = Math.min(surahMeta?.ayahCount ?? endVerse, Math.max(startVerse, endVerse));
      if (verseNumber < safeEnd) {
        playFromVerse(verseNumber + 1, 1);
      } else if (repeatPassage) {
        playFromVerse(startVerse, 1);
      } else {
        setIsPlaying(false);
        setActiveVerse(startVerse);
      }
    };

    audio.onerror = () => {
      setIsPlaying(false);
      setAudioError('تعذّر تحميل ملف التلاوة من الخادم. تأكد من اتصالك بالإنترنت أو جرّب قارئاً آخر.');
    };

    audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => {
        setIsPlaying(false);
        setAudioError('لم يسمح المتصفح بالتشغيل التلقائي — اضغط زر التشغيل للمتابعة.');
      });
  };

  const togglePlay = () => {
    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      return;
    }
    if (isSurahLevel) {
      playSurahFull();
      return;
    }
    const targetV =
      activeVerse >= startVerse && activeVerse <= endVerse ? activeVerse : startVerse;
    playFromVerse(targetV, 1);
  };

  const handleSeek = (val: number) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = val;
    setCurrentTime(val);
  };

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = settings.playbackSpeed || 1;
    }
  }, [settings.playbackSpeed]);

  // Personal Voice Recording using browser MediaRecorder API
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
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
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

  const fontSizeClass =
    settings.quranFontSize === 'xlarge'
      ? 'quran-size-xlarge'
      : settings.quranFontSize === 'normal'
      ? 'quran-size-normal'
      : 'quran-size-large';

  if (!quranMeta || !quranUthmani || !surahMeta) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-wird-text">التلاوة والتسميع التفاعلي</h1>
          <p className="mt-0.5 text-xs text-wird-muted">
            اختبر حفظك على صفحة مصحف فارغة تمتلئ تلقائياً مع تلاوتك، أو استمع للتلاوات الموثّقة مع التكرار
          </p>
        </div>

        {/* Mode Switcher: Blank-Page Tarteel Test vs Audio Listening Studio */}
        <div className="inline-flex rounded-xl border border-wird-border bg-wird-surface p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              stopPlayback();
              setStudioMode('recite_test');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 transition ${
              studioMode === 'recite_test'
                ? 'bg-wird-emerald text-white shadow-sm'
                : 'text-wird-muted hover:text-wird-text'
            }`}
          >
            <Mic className="h-3.5 w-3.5" />
            <span>اختبر نفسك (صفحة فارغة)</span>
          </button>
          <button
            type="button"
            onClick={() => setStudioMode('listen')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 transition ${
              studioMode === 'listen'
                ? 'bg-wird-emerald text-white shadow-sm'
                : 'text-wird-muted hover:text-wird-text'
            }`}
          >
            <Headphones className="h-3.5 w-3.5" />
            <span>الاستماع والتكرار</span>
          </button>
        </div>
      </div>

      {studioMode === 'recite_test' ? (
        <>
          <TarteelRecitationPanel
            initialSurahNumber={surahNum}
            initialStartVerse={startVerse}
            initialEndVerse={endVerse}
          />
          <QuranAttributionBadge />
        </>
      ) : (
        <>
          <div className="flex justify-end">
            <TajweedControls />
          </div>

      {/* Controls Card */}
      <section className="wird-card space-y-5 p-5 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-4">
          <label className="text-xs sm:col-span-2">
            <span className="mb-1 block font-medium text-wird-muted">السورة</span>
            <select
              value={surahNum}
              onChange={(e) => {
                stopPlayback();
                const nextS = Number(e.target.value);
                const maxV = quranMeta.surahs[nextS - 1]?.ayahCount ?? 1;
                setSurahNum(nextS);
                setStartVerse(1);
                setEndVerse(Math.min(maxV, 10));
                setActiveVerse(1);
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
                stopPlayback();
                const v = Math.max(1, Math.min(surahMeta.ayahCount, Number(e.target.value) || 1));
                setStartVerse(v);
                if (v > endVerse) setEndVerse(v);
                setActiveVerse(v);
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
                stopPlayback();
                const v = Math.max(startVerse, Math.min(surahMeta.ayahCount, Number(e.target.value) || startVerse));
                setEndVerse(v);
              }}
              className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2 text-sm text-wird-text"
            />
          </label>
        </div>

        {/* Reciter Picker */}
        <div>
          <p className="mb-2 text-xs font-medium text-wird-muted">اختر القارئ المعتمد:</p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {VERIFIED_RECITERS.map((r) => {
              const selected = r.id === settings.preferredReciterId;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    stopPlayback();
                    updateSettings({ preferredReciterId: r.id });
                  }}
                  className={`rounded-xl border p-3 text-right transition ${
                    selected
                      ? 'border-wird-emerald bg-wird-emeraldSoft/60'
                      : 'border-wird-border bg-wird-surface hover:border-wird-emerald/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className={`text-xs font-bold ${selected ? 'text-wird-emerald' : 'text-wird-text'}`}>
                      {r.nameArabic}
                    </p>
                    <span className="shrink-0 rounded-full bg-wird-surfaceAlt px-2 py-0.5 text-[10px] text-wird-muted">
                      {r.granularity === 'surah' ? 'سورة كاملة' : 'آية بآية'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-wird-muted">{r.styleArabic}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Playback Transport & Repeat Controls */}
        <div className="space-y-3 rounded-2xl border border-wird-border bg-wird-surfaceAlt/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={togglePlay}
                className="flex h-12 w-12 items-center justify-center rounded-full bg-wird-emerald text-white shadow-calm transition hover:bg-wird-emeraldHover"
                aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل التلاوة'}
              >
                {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
              </button>
              <div>
                <p className="flex items-center gap-1.5 text-sm font-bold text-wird-text">
                  <Headphones className="h-4 w-4 text-wird-emerald" />
                  <span>{reciter.nameArabic}</span>
                </p>
                <p className="text-xs text-wird-muted">
                  {isSurahLevel
                    ? `سورة ${surahMeta.nameArabic} كاملة • المصدر: ${reciter.sourceName}`
                    : `سورة ${surahMeta.nameArabic} • الآية الحالية: ${toArabicDigits(activeVerse)} (النطاق ${toArabicDigits(startVerse)} – ${toArabicDigits(endVerse)})`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {/* Repeat Single Verse (only for ayah-by-ayah reciters) */}
              {!isSurahLevel && (
                <div className="flex items-center gap-1 rounded-xl border border-wird-border bg-wird-surface px-2.5 py-1.5">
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
              )}

              {/* Repeat Whole Passage / Surah */}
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
                <span>{isSurahLevel ? 'تكرار السورة' : 'تكرار المقطع'}</span>
              </button>

              {/* Playback Speed */}
              <div className="flex items-center gap-1 rounded-xl border border-wird-border bg-wird-surface px-2.5 py-1.5">
                <span className="text-wird-muted">السرعة:</span>
                {SPEEDS.map((spd) => (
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

              {/* Listen before recall toggle */}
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
          </div>

          {/* Interactive Seek Bar (especially helpful for Sheikh Ahmed Mohamed Amer full-surah recitation) */}
          {duration > 0 && (
            <div className="flex items-center gap-3 pt-1" dir="ltr">
              <span className="w-11 text-right text-[11px] text-wird-muted">
                {formatAudioClock(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={duration}
                step={0.5}
                value={Math.min(currentTime, duration)}
                onChange={(e) => handleSeek(Number(e.target.value))}
                className="flex-1 accent-wird-emerald"
                aria-label="تقديم أو تأخير التلاوة"
              />
              <span className="w-11 text-left text-[11px] text-wird-muted">
                {formatAudioClock(duration)}
              </span>
            </div>
          )}
        </div>

        {audioError && (
          <div className="flex items-center gap-2 rounded-xl bg-wird-dangerSoft px-4 py-2.5 text-xs text-wird-danger">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{audioError}</span>
          </div>
        )}
      </section>

      {/* Passage Text Display (with optional Hide for Auditory Active Recall) */}
      <section className="wird-card p-5 sm:p-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-wird-emerald">
            سورة {surahMeta.nameArabic} — الآيات {toArabicDigits(startVerse)} إلى {toArabicDigits(endVerse)}
          </h2>
          <span className="text-xs text-wird-muted">
            {isSurahLevel
              ? 'اضغط على أي آية أو زر التشغيل لسماع تلاوة السورة بصوت الشيخ'
              : 'اضغط على أي آية للتشغيل منها مباشرة'}
          </span>
        </div>

        {hideTextForRecall ? (
          <div className="rounded-2xl border border-dashed border-wird-border bg-wird-bg p-8 text-center">
            <Volume2 className="mx-auto h-9 w-9 text-wird-emerald opacity-75" />
            <p className="mt-3 text-sm font-bold text-wird-text">وضع الاستماع قبل الاسترجاع مفعّل</p>
            <p className="mx-auto mt-1 max-w-md text-xs text-wird-muted">
              استمع للتلاوة واختبر استحضارك للمقطع من الذاكرة، ثم اكشف النص الموثّق للتحقق.
            </p>
            <button
              type="button"
              onClick={() => setHideTextForRecall(false)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-wird-emerald px-5 py-2 text-xs font-semibold text-white hover:bg-wird-emeraldHover"
            >
              <Eye className="h-4 w-4" />
              <span>إظهار النص الموثّق</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {passageVerses.map((v) => {
              const isCurrent = !isSurahLevel && v.number === activeVerse && isPlaying;
              return (
                <button
                  key={v.number}
                  type="button"
                  onClick={() => playFromVerse(v.number, 1)}
                  className={`block w-full rounded-xl border p-4 text-right transition ${
                    isCurrent
                      ? 'border-wird-emerald bg-wird-emeraldSoft/55'
                      : 'border-wird-border/60 bg-wird-bg/60 hover:border-wird-emerald/40'
                  }`}
                >
                  <p className={`quran-text ${fontSizeClass} text-wird-text`}>
                    <QuranVerseText
                      surahNumber={surahMeta.number}
                      verseNumber={v.number}
                      plainText={v.text}
                    />
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Personal Voice Recording for Self-Review */}
      <section className="wird-card space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-wird-text">
              <Mic className="h-4 w-4 text-wird-emerald" />
              <span>تسجيل صوتك للمراجعة الذاتية (اختياري)</span>
            </h2>
            <p className="mt-0.5 text-xs text-wird-muted">
              سجّل تلاوتك محلياً في المتصفح ثم قارنها بنفسك مع النص العثماني الموثّق وصوت القارئ. لا يُرفع التسجيل إلى
              أي خادم.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!isRecording ? (
              <button
                type="button"
                onClick={startVoiceRecording}
                className="inline-flex items-center gap-2 rounded-xl bg-wird-emerald px-4 py-2.5 text-xs font-semibold text-white hover:bg-wird-emeraldHover"
              >
                <Mic className="h-4 w-4" />
                <span>بدء التسجيل</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopVoiceRecording}
                className="inline-flex items-center gap-2 rounded-xl bg-wird-danger px-4 py-2.5 text-xs font-semibold text-white"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>إيقاف ({toArabicDigits(recordingSeconds)} ث)</span>
              </button>
            )}
          </div>
        </div>

        {recordingError && <p className="text-xs text-wird-danger">{recordingError}</p>}

        {recordedAudioUrl && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-wird-border bg-wird-surfaceAlt/50 p-3.5">
            <audio controls src={recordedAudioUrl} className="h-10 max-w-full flex-1" />
            <button
              type="button"
              onClick={clearRecording}
              className="inline-flex items-center gap-1 rounded-lg border border-wird-border px-3 py-2 text-xs font-medium text-wird-danger hover:bg-wird-dangerSoft"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>مسح التسجيل</span>
            </button>
          </div>
        )}

        {/* Explicit Honest Disclaimer regarding Tajweed & Automated Recognition */}
        <div className="flex items-start gap-2.5 rounded-xl border border-wird-gold/30 bg-wird-goldSoft/40 p-3.5 text-xs leading-relaxed text-wird-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-wird-gold" />
          <p>
            <strong className="text-wird-text">تنبيه منهجي مهم:</strong> ميزة التسجيل الصوتي هنا أداة مساعدة للمراجعة
            الشخصية فقط. لا يدّعي التطبيق أن التعرّف الصوتي الآلي قادر على اعتماد صحة التلاوة أو إجازة أحكام التجويد؛
            ويبقى التلقي والمشافهة على معلم متقن هو المرجع المعتمد لضبط الأداء والتجويد.
          </p>
        </div>
      </section>

      <QuranAttributionBadge />
        </>
      )}
    </div>
  );
};
