import React, { useMemo } from 'react';
import { useWird } from '../context/WirdContext';
import {
  getTajweedVerseMarkup,
  normalizeArabicQuery,
  toArabicDigits,
} from '../services/quranService';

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
}

/**
 * Safely parses verified Quran.com <tajweed class=...> markup into typed segments
 * without ever using dangerouslySetInnerHTML.
 */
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
 * Splits a Tajweed-annotated verse into word-level tokens while preserving exact
 * per-character Tajweed tags across word boundaries!
 * Used for:
 *  - Verbatim word-sliced flashcard prompts (verse_beginning, continue_verse) WITH Tajweed colors
 *  - Similar-verse diff highlighting WITH Tajweed colors preserved
 *  - Tarteel-style word-by-word live recitation reveal WITH Tajweed colors!
 */
export function splitTajweedIntoWords(
  plainFallback: string,
  tajweedMarkup?: string
): TajweedWordToken[] {
  if (!tajweedMarkup) {
    return plainFallback
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => ({ plain: w, segments: [{ text: w }] }));
  }

  const segments = parseTajweedMarkup(tajweedMarkup);
  const words: TajweedWordToken[] = [];
  let curSegments: TajweedSegment[] = [];
  let curPlain = '';

  const flush = () => {
    if (curPlain.length > 0) {
      words.push({ plain: curPlain, segments: curSegments });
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
  /** Optional slice mode for flashcard prompts while still rendering full Tajweed colors */
  sliceMode?: 'beginning' | 'fragment';
  /** Optional comparison verse text for Mutashabihat word-diff highlighting while keeping Tajweed colors */
  diffAgainstText?: string;
  diffHighlightClass?: string;
}

export const QuranVerseText: React.FC<QuranVerseTextProps> = ({
  surahNumber,
  verseNumber,
  plainText,
  showEndMark = true,
  forceTajweed,
  sliceMode,
  diffAgainstText,
  diffHighlightClass = 'rounded bg-wird-goldSoft/80 px-1 underline decoration-wird-gold decoration-2 underline-offset-8',
}) => {
  const { settings, quranTajweed } = useWird();
  const useTajweed = forceTajweed ?? settings.tajweedMode;

  const tajweedMarkup = useMemo(() => {
    if (!useTajweed || !quranTajweed) return undefined;
    return getTajweedVerseMarkup(quranTajweed, surahNumber, verseNumber);
  }, [quranTajweed, surahNumber, useTajweed, verseNumber]);

  const wordTokens = useMemo(() => {
    if (!sliceMode && !diffAgainstText) return null;
    const all = splitTajweedIntoWords(plainText, tajweedMarkup);
    if (!sliceMode) return all;
    if (all.length <= 2) return all.slice(0, 1);
    if (sliceMode === 'beginning') {
      const count = all.length <= 4 ? 1 : all.length <= 8 ? 2 : 3;
      return all.slice(0, count);
    }
    const count = Math.max(2, Math.min(all.length - 1, Math.floor(all.length * 0.45)));
    return all.slice(0, count);
  }, [diffAgainstText, plainText, sliceMode, tajweedMarkup]);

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

  const fullSegments = useMemo(() => {
    if (wordTokens || !tajweedMarkup) return null;
    return parseTajweedMarkup(tajweedMarkup);
  }, [tajweedMarkup, wordTokens]);

  if (wordTokens) {
    return (
      <>
        {wordTokens.map((tok, i) => {
          const isDiff = diffCompareSet ? !diffCompareSet.has(normalizeArabicQuery(tok.plain)) : false;
          return (
            <React.Fragment key={i}>
              <span className={isDiff ? diffHighlightClass : undefined}>
                <RenderTajweedSegments segments={tok.segments} />
              </span>
              {i < wordTokens.length - 1 ? ' ' : ''}
            </React.Fragment>
          );
        })}
        {showEndMark && (
          <span className="ayah-end-mark" aria-hidden="true">
            ﴿{toArabicDigits(verseNumber)}﴾
          </span>
        )}
      </>
    );
  }

  return (
    <>
      {fullSegments ? <RenderTajweedSegments segments={fullSegments} /> : plainText}
      {showEndMark && (
        <span className="ayah-end-mark" aria-hidden="true">
          ﴿{toArabicDigits(verseNumber)}﴾
        </span>
      )}
    </>
  );
};
