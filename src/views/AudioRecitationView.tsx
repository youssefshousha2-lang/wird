import React from 'react';
import { useWird } from '../context/WirdContext';
import { TarteelRecitationPanel } from '../components/TarteelRecitationPanel';
import { QuranAttributionBadge } from '../components/QuranAttributionBadge';

/**
 * Dedicated Self-Recitation Test View («اختبر نفسك بالتلاوة — الصفحة الفارغة»).
 * Listen & Repeat playback now lives cleanly inside «المصحف والتلاوة» (QuranLibraryView).
 */
export const AudioRecitationView: React.FC = () => {
  const { audioTarget, setAudioSelection } = useWird();

  return (
    <div className="space-y-4 sm:space-y-5">
      <div>
        <h1 className="text-xl font-bold text-wird-text sm:text-2xl">اختبر نفسك بالتلاوة</h1>
        <p className="mt-0.5 hidden text-xs text-wird-muted sm:block">
          صفحة مصحف فارغة تمتلئ تلقائياً مع تلاوتك مع تلوين الغلطات بالأحمر، وسماع الشيخ، وتقرير التجويد التفصيلي
        </p>
      </div>

      <TarteelRecitationPanel
        initialSurahNumber={audioTarget.surahNumber}
        initialStartVerse={audioTarget.startVerse}
        initialEndVerse={audioTarget.endVerse}
        onSelectionChange={(sel) =>
          setAudioSelection({
            surahNumber: sel.surahNumber,
            startVerse: sel.startVerse,
            endVerse: sel.endVerse,
            mode: 'recite_test',
          })
        }
      />

      <QuranAttributionBadge />
    </div>
  );
};
