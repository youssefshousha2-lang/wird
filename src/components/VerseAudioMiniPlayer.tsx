import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Repeat, Volume2, AlertCircle } from 'lucide-react';
import { buildSurahAudioUrl, buildVerseAudioUrl, getReciterById } from '../data/reciters';
import {
  getAyahTimeWindow,
  loadAyahTimings,
  playAudioSegment,
} from '../services/ayahTimingService';
import { useWird } from '../context/WirdContext';
import { toArabicDigits } from '../services/quranService';

interface VerseAudioMiniPlayerProps {
  surahNumber: number;
  startVerse: number;
  endVerse?: number;
  label?: string;
  compact?: boolean;
}

export const VerseAudioMiniPlayer: React.FC<VerseAudioMiniPlayerProps> = ({
  surahNumber,
  startVerse,
  endVerse,
  label,
  compact = false,
}) => {
  const { settings } = useWird();
  const finalEndVerse = Math.max(startVerse, endVerse ?? startVerse);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cancelSegmentRef = useRef<(() => void) | null>(null);
  const repeatRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentVerse, setCurrentVerse] = useState(startVerse);
  const [repeat, setRepeat] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const reciter = getReciterById(settings.preferredReciterId);

  useEffect(() => {
    repeatRef.current = repeat;
  }, [repeat]);

  const cleanupPlayback = () => {
    if (cancelSegmentRef.current) {
      cancelSegmentRef.current();
      cancelSegmentRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
  };

  useEffect(() => {
    cleanupPlayback();
    setIsPlaying(false);
    setCurrentVerse(startVerse);
    setErrorMsg(null);
  }, [surahNumber, startVerse, finalEndVerse, settings.preferredReciterId]);

  useEffect(() => {
    return () => {
      cleanupPlayback();
      audioRef.current = null;
    };
  }, []);

  const playVerse = async (verseNum: number) => {
    cleanupPlayback();
    setErrorMsg(null);
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    const audio = audioRef.current;
    setCurrentVerse(verseNum);

    // Timed-surah reciter (e.g., Sheikh Ahmed Mohamed Amer — exact millisecond ayah-by-ayah seeking!)
    if (reciter.granularity === 'timed_surah' && reciter.timingsPath) {
      try {
        const timings = await loadAyahTimings(reciter.timingsPath);
        const win = getAyahTimeWindow(timings, surahNumber, verseNum);
        const surahUrl = buildSurahAudioUrl(reciter.id, surahNumber);

        if (win) {
          cancelSegmentRef.current = playAudioSegment({
            audio,
            url: surahUrl,
            window: win,
            playbackSpeed: settings.playbackSpeed || 1,
            onStarted: () => setIsPlaying(true),
            onWindowEnd: () => {
              if (verseNum < finalEndVerse) {
                playVerse(verseNum + 1);
              } else if (repeatRef.current) {
                playVerse(startVerse);
              } else {
                setIsPlaying(false);
                setCurrentVerse(startVerse);
              }
            },
            onError: () => {
              setIsPlaying(false);
              setErrorMsg('تعذّر تشغيل التلاوة الصوتية حالياً (تحقق من الاتصال بالإنترنت).');
            },
          });
          return;
        }
      } catch {
        setIsPlaying(false);
        setErrorMsg('تعذّر تحميل توقيتات الآيات لهذا القارئ.');
        return;
      }
    }

    // Standard ayah-by-ayah reciter (EveryAyah)
    const url = buildVerseAudioUrl(reciter.id, surahNumber, verseNum);
    audio.src = url;
    audio.playbackRate = settings.playbackSpeed || 1;
    audio.onended = () => {
      if (verseNum < finalEndVerse) {
        playVerse(verseNum + 1);
      } else if (repeatRef.current) {
        playVerse(startVerse);
      } else {
        setIsPlaying(false);
        setCurrentVerse(startVerse);
      }
    };
    audio.onerror = () => {
      setIsPlaying(false);
      setErrorMsg('تعذّر تشغيل التلاوة الصوتية حالياً (تحقق من الاتصال بالإنترنت).');
    };
    audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => {
        setIsPlaying(false);
        setErrorMsg('لم يتمكن المتصفح من تشغيل الصوت — اضغط مجدداً للمحاولة.');
      });
  };

  const togglePlay = () => {
    if (isPlaying) {
      cleanupPlayback();
      setIsPlaying(false);
      return;
    }
    playVerse(currentVerse);
  };

  if (compact) {
    return (
      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          onClick={togglePlay}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            isPlaying
              ? 'border-wird-emerald bg-wird-emerald text-white'
              : 'border-wird-border bg-wird-surface text-wird-text hover:border-wird-emerald hover:text-wird-emerald'
          }`}
          title={`استماع للآية بصوت ${reciter.nameArabic}`}
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span>{label ?? (isPlaying ? 'إيقاف' : 'استماع')}</span>
        </button>
        <button
          type="button"
          onClick={() => setRepeat((r) => !r)}
          className={`rounded-lg border p-1.5 transition ${
            repeat
              ? 'border-wird-gold bg-wird-goldSoft text-wird-gold'
              : 'border-wird-border text-wird-muted hover:text-wird-text'
          }`}
          title="تكرار الآية"
          aria-label="تكرار الآية"
        >
          <Repeat className="h-3.5 w-3.5" />
        </button>
        {errorMsg && (
          <span className="text-[11px] text-wird-danger" title={errorMsg}>
            <AlertCircle className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-wird-border bg-wird-surfaceAlt/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={togglePlay}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-wird-emerald text-white transition hover:bg-wird-emeraldHover"
            aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل التلاوة'}
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-wird-text">
              <Volume2 className="h-3.5 w-3.5 text-wird-emerald" />
              <span>{label ?? reciter.nameArabic}</span>
            </div>
            <p className="text-[11px] text-wird-muted">
              {finalEndVerse > startVerse
                ? `${reciter.nameArabic} • الآيات ${toArabicDigits(startVerse)} – ${toArabicDigits(finalEndVerse)} • الحالية: ${toArabicDigits(currentVerse)}`
                : `${reciter.nameArabic} • الآية ${toArabicDigits(startVerse)} • السرعة ${settings.playbackSpeed}x`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setRepeat((r) => !r)}
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            repeat
              ? 'border-wird-gold bg-wird-goldSoft text-wird-gold'
              : 'border-wird-border bg-wird-surface text-wird-muted hover:text-wird-text'
          }`}
        >
          <Repeat className="h-3.5 w-3.5" />
          <span>{repeat ? 'التكرار مفعّل' : 'تكرار'}</span>
        </button>
      </div>
      {errorMsg && <p className="mt-2 text-xs text-wird-danger">{errorMsg}</p>}
    </div>
  );
};
