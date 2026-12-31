import React, { useEffect, useMemo, useState } from 'react';
import { useWird } from '../context/WirdContext';
import {
  getTajweedVerseMarkup,
  normalizeArabicQuery,
  toArabicDigits,
} from '../services/quranService';
import {
  buildWordAudioKey,
  computeWbwAudioIndices,
  isStandaloneWaqfToken,
  playSingleWordAudio,
  subscribeWordAudio,
} from '../services/wordAudioService';

export interface TajweedRuleInfo {
  cssClass: string;
  labelArabic: string;
  groupId: string;
}

export const TAJWEED_RULE_MAP: Record<string, TajweedRuleInfo> = {
  ghunnah: { cssClass: 'tj-ghunnah', labelArabic: 'غنة (حركتان)', groupId: 'ghunnah' },
  idgham_ghunnah: { cssClass: 'tj-idgham-ghunnah', labelArabic: 'إدغام بغنة', groupId: 'idgham_ghunnah' },
  idgham_shafawi: { cssClass: 'tj-idgham-ghunnah', labelArabic: 'إدغام شفوي بغنة', groupId: 'idgham_ghunnah' },
  ikhafa: { cssClass: 'tj-ikhafa', labelArabic: 'إخفاء حقيقي', groupId: 'ikhafa' },
  ikhafa_shafawi: { cssClass: 'tj-ikhafa', labelArabic: 'إخفاء شفوي', groupId: 'ikhafa' },
  iqlab: { cssClass: 'tj-iqlab', labelArabic: 'إقلاب', groupId: 'iqlab' },
  qalaqah: { cssClass: 'tj-qalaqah', labelArabic: 'قلقلة', groupId: 'qalaqah' },
  madda_normal: { cssClass: 'tj-madd-normal', labelArabic: 'مد طبيعي (حركتان)', groupId: 'madd_normal' },
  madda_permissible: { cssClass: 'tj-madd-long', labelArabic: 'مد جائز (٢–٤–٦ حركات)', groupId: 'madd_long' },
  madda_obligatory: { cssClass: 'tj-madd-long', labelArabic: 'مد واجب متصل (٤–٥ حركات)', groupId: 'madd_long' },
  madda_necessary: { cssClass: 'tj-madd-necessary', labelArabic: 'مد لازم (٦ حركات)', groupId: 'madd_necessary' },
  idgham_wo_ghunnah: { cssClass: 'tj-silent', labelArabic: 'إدغام بلا غنة', groupId: 'silent' },
  idgham_mutajanisayn: { cssClass: 'tj-silent', labelArabic: 'إدغام متجانسين', groupId: 'silent' },
  idgham_mutaqaribayn: { cssClass: 'tj-silent', labelArabic: 'إدغام متقاربين', groupId: 'silent' },
  ham_wasl: { cssClass: 'tj-silent', labelArabic: 'همزة وصل', groupId: 'silent' },
  laam_shamsiyah: { cssClass: 'tj-silent', labelArabic: 'لام شمسية مدغمة', groupId: 'silent' },
  slnt: { cssClass: 'tj-silent', labelArabic: 'حرف صامت لا يُنطق', groupId: 'silent' },
};

export interface TajweedSegment {
  text: string;
  ruleClass?: string;
}

export interface TajweedWordToken {
  plain: string;
  segments: TajweedSegment[];
  /** Exact 1-based Quran.com WBW audio index, or null for standalone waqf marks */
  wbwAudioIndex: number | null;
}

export function parseTajweedMarkup(markup: string): TajweedSegment[] {
  const segments: TajweedSegment[] = [];
  const regex = /<tajweed\s+class=["']?([a-z0-9_]+)["']?\s*>([\s\S]*?)<\/tajweed>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(markup)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: markup.slice(lastIndex, match.index) });
    }
    segments.push({ text: match[2], ruleClass: match[1] });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < markup.length) {
    segments.push({ text: markup.slice(lastIndex) });
  }

  return segments;
}

/**
 * Splits a verse into word-level tokens with exact Tajweed tags AND exact 1-based
 * Quran.com Word-by-Word audio index aligned with Tanzil Uthmani standalone waqf marks!
 */
export function splitTajweedIntoWords(
  plainFallback: string,
  tajweedMarkup?: string
): TajweedWordToken[] {
  const wbwIndices = computeWbwAudioIndices(plainFallback);

  if (!tajweedMarkup) {
    const rawTokens = plainFallback.trim().split(/\s+/).filter(Boolean);
    return rawTokens.map((w, idx) => ({
      plain: w,
      segments: [{ text: w }],
      wbwAudioIndex: isStandaloneWaqfToken(w) ? null : idx + 1,
    }));
  }

  const segments = parseTajweedMarkup(tajweedMarkup);
  const words: TajweedWordToken[] = [];
  let curSegments: TajweedSegment[] = [];
  let curPlain = '';
  let spokenCounter = 0;

  const flush = () => {
    if (curPlain.length > 0) {
      const isWaqf = isStandaloneWaqfToken(curPlain);
      const wbwAudioIndex = isWaqf ? null : wbwIndices[spokenCounter] ?? spokenCounter + 1;
      if (!isWaqf) spokenCounter += 1;
      words.push({ plain: curPlain, segments: curSegments, wbwAudioIndex });
      curSegments = [];
      curPlain = '';
    }
  };

  for (const seg of segments) {
    const parts = seg.text.split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        flush();
      } else {
        curSegments.push(seg.ruleClass ? { text: part, ruleClass: seg.ruleClass } : { text: part });
        curPlain += part;
      }
    }
  }
  flush();
  return words;
}

export const RenderTajweedSegments: React.FC<{ segments: TajweedSegment[] }> = ({ segments }) => (
  <>
    {segments.map((seg, idx) => {
      if (!seg.ruleClass) {
        return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
      }
      const info = TAJWEED_RULE_MAP[seg.ruleClass];
      return (
        <span key={idx} className={info?.cssClass ?? ''} title={info?.labelArabic}>
          {seg.text}
        </span>
      );
    })}
  </>
);

interface QuranVerseTextProps {
  surahNumber: number;
  verseNumber: number;
  plainText: string;
  showEndMark?: boolean;
  forceTajweed?: boolean;
  /** Enable click-to-pronounce single word audio (default true) */
  interactiveWords?: boolean;
  /** Optional slice mode for flashcard prompts while still rendering full Tajweed colors */
  sliceMode?: 'beginning' | 'fragment';
  /** Optional comparison verse text for Mutashabihat word-diff highlighting while keeping Tajweed colors */
  diffAgainstText?: string;
  diffHighlightClass?: string;
  /** Optional click handler on the verse end medallion ﴿١﴾ to hear that exact ayah from the Sheikh */
  onAyahNumberClick?: (verseNumber: number) => void;
  /** Highlights the verse end medallion when this ayah is currently being recited by the Sheikh */
  isAyahPlaying?: boolean;
}

export const QuranVerseText: React.FC<QuranVerseTextProps> = ({
  surahNumber,
  verseNumber,
  plainText,
  showEndMark = true,
  forceTajweed,
  interactiveWords = true,
  sliceMode,
  diffAgainstText,
  diffHighlightClass = 'rounded bg-wird-goldSoft/80 px-1 underline decoration-wird-gold decoration-2 underline-offset-8',
  onAyahNumberClick,
  isAyahPlaying = false,
}) => {
  const { settings, quranTajweed } = useWird();
  const useTajweed = forceTajweed ?? settings.tajweedMode;

  const [activeAudioKey, setActiveAudioKey] = useState<string | null>(null);

  useEffect(() => {
    if (!interactiveWords) return;
    return subscribeWordAudio((key) => setActiveAudioKey(key));
  }, [interactiveWords]);

  const tajweedMarkup = useMemo(() => {
    if (!useTajweed || !quranTajweed) return undefined;
    return getTajweedVerseMarkup(quranTajweed, surahNumber, verseNumber);
  }, [quranTajweed, surahNumber, useTajweed, verseNumber]);

  const wordTokens = useMemo(() => {
    const all = splitTajweedIntoWords(plainText, tajweedMarkup);
    if (!sliceMode) return all;
    // Slice only spoken words for flashcard prompts
    const spoken = all.filter((t) => t.wbwAudioIndex !== null);
    if (spoken.length <= 2) return spoken.slice(0, 1);
    if (sliceMode === 'beginning') {
      const count = spoken.length <= 4 ? 1 : spoken.length <= 8 ? 2 : 3;
      return spoken.slice(0, count);
    }
    const count = Math.max(2, Math.min(spoken.length - 1, Math.floor(spoken.length * 0.45)));
    return spoken.slice(0, count);
  }, [plainText, sliceMode, tajweedMarkup]);

  const diffCompareSet = useMemo(() => {
    if (!diffAgainstText) return null;
    return new Set(
      diffAgainstText
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map(normalizeArabicQuery)
    );
  }, [diffAgainstText]);

  return (
    <>
      {wordTokens.map((tok, i) => {
        const isDiff = diffCompareSet ? !diffCompareSet.has(normalizeArabicQuery(tok.plain)) : false;
        const canSpeak = interactiveWords && tok.wbwAudioIndex !== null;
        const wKey =
          tok.wbwAudioIndex !== null
            ? buildWordAudioKey(surahNumber, verseNumber, tok.wbwAudioIndex)
            : null;
        const isPlaying = Boolean(wKey && activeAudioKey === wKey);

        if (canSpeak && tok.wbwAudioIndex !== null) {
          const idxForClick = tok.wbwAudioIndex;
          return (
            <React.Fragment key={i}>
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  playSingleWordAudio(surahNumber, verseNumber, idxForClick, settings.playbackSpeed);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    playSingleWordAudio(surahNumber, verseNumber, idxForClick, settings.playbackSpeed);
                  }
                }}
                title="اضغط لسماع نطق هذه الكلمة فقط"
                className={`quran-word-btn ${isDiff ? diffHighlightClass : ''} ${
                  isPlaying ? 'quran-word-playing' : ''
                }`}
              >
                <RenderTajweedSegments segments={tok.segments} />
              </span>
              {i < wordTokens.length - 1 ? ' ' : ''}
            </React.Fragment>
          );
        }

        return (
          <React.Fragment key={i}>
            <span className={isDiff ? diffHighlightClass : undefined}>
              <RenderTajweedSegments segments={tok.segments} />
            </span>
            {i < wordTokens.length - 1 ? ' ' : ''}
          </React.Fragment>
        );
      })}
      {showEndMark &&
        (onAyahNumberClick ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAyahNumberClick(verseNumber);
            }}
            className={`ayah-end-mark ayah-end-mark-btn ${isAyahPlaying ? 'ayah-end-mark-playing' : ''}`}
            title={
              isAyahPlaying
                ? `إيقاف تلاوة الآية ${toArabicDigits(verseNumber)}`
                : `اضغط لسماع الآية ${toArabicDigits(verseNumber)} بصوت الشيخ`
            }
            aria-label={
              isAyahPlaying
                ? `إيقاف تلاوة الآية ${toArabicDigits(verseNumber)}`
                : `سماع الآية ${toArabicDigits(verseNumber)} بصوت الشيخ`
            }
          >
            ﴿{toArabicDigits(verseNumber)}﴾
          </button>
        ) : (
          <span className="ayah-end-mark" aria-hidden="true">
            ﴿{toArabicDigits(verseNumber)}﴾
          </span>
        ))}
    </>
  );
};
