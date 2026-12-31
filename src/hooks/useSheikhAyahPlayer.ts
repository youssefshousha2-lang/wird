import { useCallback, useEffect, useRef, useState } from 'react';
import { buildSurahAudioUrl, buildVerseAudioUrl, getReciterById } from '../data/reciters';
import {
  getAyahTimeWindow,
  loadAyahTimings,
  playAudioSegment,
} from '../services/ayahTimingService';
import { stopSingleWordAudio } from '../services/wordAudioService';

interface UseSheikhAyahPlayerOptions {
  surahNumber: number;
  startVerse: number;
  endVerse: number;
  reciterId: string;
  playbackSpeed: number;
  verseRepeatCount: number; // 1 | 2 | 3 | 5 | 0 (0 = infinite)
  repeatPassage: boolean;
}

export function useSheikhAyahPlayer({
  surahNumber,
  startVerse,
  endVerse,
  reciterId,
  playbackSpeed,
  verseRepeatCount,
  repeatPassage,
}: UseSheikhAyahPlayerOptions) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeVerse, setActiveVerse] = useState(startVerse);
  const [audioError, setAudioError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cancelSegmentRef = useRef<(() => void) | null>(null);
  const singleOnlyRef = useRef(false);

  const optsRef = useRef({
    surahNumber,
    startVerse,
    endVerse,
    reciterId,
    playbackSpeed,
    verseRepeatCount,
    repeatPassage,
  });

  useEffect(() => {
    optsRef.current = {
      surahNumber,
      startVerse,
      endVerse,
      reciterId,
      playbackSpeed,
      verseRepeatCount,
      repeatPassage,
    };
  }, [surahNumber, startVerse, endVerse, reciterId, playbackSpeed, verseRepeatCount, repeatPassage]);

  const stopPlayback = useCallback(() => {
    if (cancelSegmentRef.current) {
      cancelSegmentRef.current();
      cancelSegmentRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
  }, []);

  // Reset cleanly when surah or reciter changes
  useEffect(() => {
    stopPlayback();
    setActiveVerse(startVerse);
    setAudioError(null);
  }, [surahNumber, reciterId, startVerse, stopPlayback]);

  // Apply playbackSpeed changes dynamically mid-playback
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed || 1;
    }
  }, [playbackSpeed]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (cancelSegmentRef.current) cancelSegmentRef.current();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const playVerseInternal = useCallback(
    async (verseNumber: number, repeatIteration: number, singleAyahOnly: boolean) => {
      if (cancelSegmentRef.current) {
        cancelSegmentRef.current();
        cancelSegmentRef.current = null;
      }
      stopSingleWordAudio();
      setAudioError(null);
      singleOnlyRef.current = singleAyahOnly;

      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;
      const cur = optsRef.current;
      const reciter = getReciterById(cur.reciterId);

      setActiveVerse(verseNumber);

      const handleNext = () => {
        const latest = optsRef.current;
        const vRep = latest.verseRepeatCount;
        if (vRep === 0) {
          void playVerseInternal(verseNumber, repeatIteration + 1, singleOnlyRef.current);
          return;
        }
        if (repeatIteration < vRep) {
          void playVerseInternal(verseNumber, repeatIteration + 1, singleOnlyRef.current);
          return;
        }
        if (singleOnlyRef.current) {
          setIsPlaying(false);
          return;
        }
        const safeEnd = Math.max(latest.startVerse, latest.endVerse);
        if (verseNumber < safeEnd) {
          void playVerseInternal(verseNumber + 1, 1, false);
        } else if (latest.repeatPassage) {
          void playVerseInternal(latest.startVerse, 1, false);
        } else {
          setIsPlaying(false);
          setActiveVerse(latest.startVerse);
        }
      };

      // Timed-surah reciter (Sheikh Ahmed Mohamed Amer — exact millisecond seeking)
      if (reciter.granularity === 'timed_surah' && reciter.timingsPath) {
        try {
          const timings = await loadAyahTimings(reciter.timingsPath);
          const win = getAyahTimeWindow(timings, cur.surahNumber, verseNumber);
          const surahUrl = buildSurahAudioUrl(reciter.id, cur.surahNumber);

          if (win) {
            cancelSegmentRef.current = playAudioSegment({
              audio,
              url: surahUrl,
              window: win,
              playbackSpeed: cur.playbackSpeed || 1,
              onStarted: () => setIsPlaying(true),
              onWindowEnd: handleNext,
              onError: () => {
                setIsPlaying(false);
                setAudioError('تعذّر تحميل التلاوة الصوتية من الخادم. تأكد من الاتصال بالإنترنت.');
              },
            });
            return;
          }
        } catch {
          setIsPlaying(false);
          setAudioError('تعذّر تحميل ملف توقيتات الآيات لهذا القارئ.');
          return;
        }
      }

      // Direct ayah-by-ayah reciter (EveryAyah)
      const url = buildVerseAudioUrl(reciter.id, cur.surahNumber, verseNumber);
      audio.src = url;
      audio.playbackRate = cur.playbackSpeed || 1;
      audio.onended = handleNext;
      audio.onerror = () => {
        setIsPlaying(false);
        setAudioError(
          'تعذّر تحميل ملف التلاوة من الخادم. تأكد من اتصالك بالإنترنت أو جرّب قارئاً آخر.'
        );
      };

      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          setIsPlaying(false);
          setAudioError('لم يسمح المتصفح بالتشغيل التلقائي — اضغط زر التشغيل للمتابعة.');
        });
    },
    []
  );

  /** Play sequentially from `verseNumber` through `endVerse` */
  const playFromVerse = useCallback(
    (verseNumber: number) => {
      void playVerseInternal(verseNumber, 1, false);
    },
    [playVerseInternal]
  );

  /** Play ONLY `verseNumber` (respecting `verseRepeatCount`, or stop if same verse is active) */
  const toggleSingleAyah = useCallback(
    (verseNumber: number) => {
      if (isPlaying && activeVerse === verseNumber) {
        stopPlayback();
        return;
      }
      void playVerseInternal(verseNumber, 1, true);
    },
    [activeVerse, isPlaying, playVerseInternal, stopPlayback]
  );

  /** Toggle continuous passage playback from active verse (or provided fallback verse) */
  const togglePassagePlay = useCallback(
    (fallbackVerse?: number) => {
      if (isPlaying) {
        stopPlayback();
        return;
      }
      const cur = optsRef.current;
      const target =
        fallbackVerse ??
        (activeVerse >= cur.startVerse && activeVerse <= cur.endVerse
          ? activeVerse
          : cur.startVerse);
      void playVerseInternal(target, 1, false);
    },
    [activeVerse, isPlaying, playVerseInternal, stopPlayback]
  );

  return {
    isPlaying,
    activeVerse,
    audioError,
    playFromVerse,
    toggleSingleAyah,
    togglePassagePlay,
    stopPlayback,
  };
}
