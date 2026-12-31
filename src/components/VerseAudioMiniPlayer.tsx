import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Repeat, Volume2, AlertCircle } from 'lucide-react';
import { buildSurahAudioUrl, buildVerseAudioUrl, getReciterById } from '../data/reciters';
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
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentVerse, setCurrentVerse] = useState(startVerse);
  const [repeat, setRepeat] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const reciter = getReciterById(settings.preferredReciterId);
  const isSurahLevel = reciter.granularity === 'surah';

  // Stop & reset when target coordinates or reciter change
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentVerse(startVerse);
    setErrorMsg(null);
  }, [surahNumber, startVerse, finalEndVerse, settings.preferredReciterId]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const playAudio = (verseNum: number) => {
    setErrorMsg(null);
    const url = isSurahLevel
      ? buildSurahAudioUrl(settings.preferredReciterId, surahNumber)
      : buildVerseAudioUrl(settings.preferredReciterId, surahNumber, verseNum);

    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    const audio = audioRef.current;
    audio.src = url;
    audio.playbackRate = settings.playbackSpeed || 1;
    audio.onended = () => {
      if (isSurahLevel) {
        if (repeat) {
          audio.currentTime = 0;
          audio.play().catch(() => setIsPlaying(false));
        } else {
          setIsPlaying(false);
        }
        return;
      }
      if (verseNum < finalEndVerse) {
        const nextV = verseNum + 1;
        setCurrentVerse(nextV);
        playAudio(nextV);
      } else if (repeat) {
        setCurrentVerse(startVerse);
        playAudio(startVerse);
      } else {
        setIsPlaying(false);
        setCurrentVerse(startVerse);
      }
    };
    audio.onerror = () => {
      setIsPlaying(false);
      setErrorMsg('تعذّر تشغيل التلاوة الصوتية حالياً (تحقق من الاتصال بالإنترنت).');
    };
    setCurrentVerse(verseNum);
    audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => {
        setIsPlaying(false);
        setErrorMsg('لم يتمكن المتصفح من تشغيل الصوت — اضغط مجدداً للمحاولة.');
      });
  };

  const togglePlay = () => {
    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      return;
    }
    // Resume if paused mid-surah for full-surah reciter
    if (isSurahLevel && audioRef.current && audioRef.current.src && audioRef.current.currentTime > 0) {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => playAudio(startVerse));
      return;
    }
    playAudio(currentVerse);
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
          title={`استماع بصوت ${reciter.nameArabic}`}
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span>{label ?? (isPlaying ? 'إيقاف' : isSurahLevel ? 'استماع للسورة' : 'استماع')}</span>
        </button>
        <button
          type="button"
          onClick={() => setRepeat((r) => !r)}
          className={`rounded-lg border p-1.5 transition ${
            repeat
              ? 'border-wird-gold bg-wird-goldSoft text-wird-gold'
              : 'border-wird-border text-wird-muted hover:text-wird-text'
          }`}
          title={isSurahLevel ? 'تكرار السورة' : 'تكرار الآية'}
          aria-label="تكرار"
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
              {isSurahLevel
                ? `${reciter.nameArabic} • تلاوة السورة كاملة (${reciter.sourceName}) • السرعة ${settings.playbackSpeed}x`
                : finalEndVerse > startVerse
                ? `الآيات ${toArabicDigits(startVerse)} – ${toArabicDigits(finalEndVerse)} • الآية الحالية: ${toArabicDigits(currentVerse)}`
                : `الآية ${toArabicDigits(startVerse)} • السرعة ${settings.playbackSpeed}x`}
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
