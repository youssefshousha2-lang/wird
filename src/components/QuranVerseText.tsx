import React, { useMemo } from 'react';
import { useWird } from '../context/WirdContext';
import { getTajweedVerseMarkup, toArabicDigits } from '../services/quranService';

export interface TajweedRuleInfo {
  cssClass: string;
  labelArabic: string;
  groupId: string;
}

export const TAJWEED_RULE_MAP: Record<string, TajweedRuleInfo> = {
  ghunnah: { cssClass: 'tj-ghunnah', labelArabic: 'غنة (حركتان)', groupId: 'ghunnah' },
  idgham_ghunnah: { cssClass: 'tj-idgham-ghunnah', labelArabic: 'إدغام بغنة', groupId: 'ghunnah' },
  idgham_shafawi: { cssClass: 'tj-idgham-ghunnah', labelArabic: 'إدغام شفوي بغنة', groupId: 'ghunnah' },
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

interface QuranVerseTextProps {
  surahNumber: number;
  verseNumber: number;
  plainText: string;
  showEndMark?: boolean;
  forceTajweed?: boolean;
}

export const QuranVerseText: React.FC<QuranVerseTextProps> = ({
  surahNumber,
  verseNumber,
  plainText,
  showEndMark = true,
  forceTajweed,
}) => {
  const { settings, quranTajweed } = useWird();
  const useTajweed = forceTajweed ?? settings.tajweedMode;

  const tajweedMarkup = useMemo(() => {
    if (!useTajweed || !quranTajweed) return undefined;
    return getTajweedVerseMarkup(quranTajweed, surahNumber, verseNumber);
  }, [quranTajweed, surahNumber, useTajweed, verseNumber]);

  const segments = useMemo(() => {
    if (!tajweedMarkup) return null;
    return parseTajweedMarkup(tajweedMarkup);
  }, [tajweedMarkup]);

  return (
    <>
      {segments
        ? segments.map((seg, idx) => {
            if (!seg.ruleClass) {
              return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
            }
            const info = TAJWEED_RULE_MAP[seg.ruleClass];
            return (
              <span
                key={idx}
                className={info?.cssClass ?? ''}
                title={info?.labelArabic}
              >
                {seg.text}
              </span>
            );
          })
        : plainText}
      {showEndMark && (
        <span className="ayah-end-mark" aria-hidden="true">
          ﴿{toArabicDigits(verseNumber)}﴾
        </span>
      )}
    </>
  );
};
