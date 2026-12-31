import React from 'react';
import { BookOpenText } from 'lucide-react';
import { useWird } from '../context/WirdContext';
import { getTafsirForVerse, toArabicDigits } from '../services/quranService';

interface VerseTafsirBoxProps {
  surahNumber: number;
  startVerse: number;
  endVerse?: number;
  compact?: boolean;
}

export const VerseTafsirBox: React.FC<VerseTafsirBoxProps> = ({
  surahNumber,
  startVerse,
  endVerse,
  compact = false,
}) => {
  const { quranTafsir, quranMeta } = useWird();
  const finalEnd = Math.max(startVerse, endVerse ?? startVerse);
  const surahName = quranMeta?.surahs[surahNumber - 1]?.nameArabic ?? '';

  if (!quranTafsir) {
    return (
      <div className="mt-3 rounded-xl border border-wird-border bg-wird-surfaceAlt/50 p-3 text-xs text-wird-muted">
        جارٍ تحميل التفسير الميسّر...
      </div>
    );
  }

  const entries: Array<{ verse: number; text: string }> = [];
  for (let v = startVerse; v <= finalEnd; v++) {
    const t = getTafsirForVerse(quranTafsir, surahNumber, v);
    if (t) entries.push({ verse: v, text: t });
  }

  if (entries.length === 0) return null;

  return (
    <div
      className={`rounded-xl border border-wird-gold/30 bg-wird-goldSoft/35 text-right ${
        compact ? 'mt-2.5 p-3' : 'mt-3.5 p-4'
      }`}
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-bold text-wird-gold">
          <BookOpenText className="h-3.5 w-3.5" />
          <span>
            {quranTafsir.source.nameArabic}
            {entries.length > 1
              ? ` — سورة ${surahName} (${toArabicDigits(startVerse)}–${toArabicDigits(finalEnd)})`
              : ` — الآية ${toArabicDigits(startVerse)}`}
          </span>
        </span>
        <span className="text-[10px] text-wird-muted">{quranTafsir.source.publisherArabic}</span>
      </div>

      <div className="space-y-2 text-xs leading-relaxed text-wird-text sm:text-sm sm:leading-7">
        {entries.map((entry) => (
          <p key={entry.verse}>
            {entries.length > 1 && (
              <span className="ml-1.5 inline-block font-bold text-wird-emerald">
                ﴿{toArabicDigits(entry.verse)}﴾
              </span>
            )}
            {entry.text}
          </p>
        ))}
      </div>
    </div>
  );
};
