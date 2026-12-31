import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  CalendarClock,
  Check,
  CheckCircle2,
  FlaskConical,
  PlayCircle,
  Search,
  Sparkles,
} from 'lucide-react';
import { useWird } from '../context/WirdContext';
import { QuranAttributionBadge } from './QuranAttributionBadge';
import { WirdLogoMark } from './WirdLogoMark';
import { toArabicDigits } from '../services/quranService';
import type { MemorizationStatus } from '../types/models';

interface SelectedSurahDraft {
  surahNumber: number;
  startVerse: number;
  endVerse: number;
  memorizationStatus: MemorizationStatus;
}

const GOAL_OPTIONS = [15, 20, 30, 45, 60];

export const OnboardingWizard: React.FC = () => {
  const { quranMeta, completeOnboarding, loadDemoData } = useWird();
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [userName, setUserName] = useState('');
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(30);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMap, setSelectedMap] = useState<Record<number, SelectedSurahDraft>>({});
  const [isSaving, setIsSaving] = useState(false);

  const surahs = quranMeta?.surahs ?? [];

  const filteredSurahs = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return surahs;
    return surahs.filter(
      (s) =>
        s.nameArabic.includes(q) ||
        String(s.number) === q ||
        s.nameTransliteration.toLowerCase().includes(q.toLowerCase())
    );
  }, [searchQuery, surahs]);

  const selectedList = useMemo(
    () => Object.values(selectedMap).sort((a, b) => a.surahNumber - b.surahNumber),
    [selectedMap]
  );

  const totalSelectedVerses = useMemo(
    () => selectedList.reduce((acc, s) => acc + (s.endVerse - s.startVerse + 1), 0),
    [selectedList]
  );

  const toggleSurah = (surahNumber: number, ayahCount: number) => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[surahNumber]) {
        delete next[surahNumber];
      } else {
        next[surahNumber] = {
          surahNumber,
          startVerse: 1,
          endVerse: ayahCount,
          memorizationStatus: 'memorized',
        };
      }
      return next;
    });
  };

  const applyPresetRange = (fromSurah: number, toSurah: number, status: MemorizationStatus = 'memorized') => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      for (const s of surahs) {
        if (s.number >= fromSurah && s.number <= toSurah) {
          next[s.number] = {
            surahNumber: s.number,
            startVerse: 1,
            endVerse: s.ayahCount,
            memorizationStatus: status,
          };
        }
      }
      return next;
    });
  };

  const isFullQuranSelected = surahs.length > 0 && selectedList.length === surahs.length;

  const selectFullQuran = (status: MemorizationStatus = 'memorized') => {
    const next: Record<number, SelectedSurahDraft> = {};
    for (const s of surahs) {
      next[s.number] = {
        surahNumber: s.number,
        startVerse: 1,
        endVerse: s.ayahCount,
        memorizationStatus: status,
      };
    }
    setSelectedMap(next);
  };

  const updateDraftRange = (
    surahNumber: number,
    ayahCount: number,
    field: 'startVerse' | 'endVerse' | 'memorizationStatus',
    value: number | MemorizationStatus
  ) => {
    setSelectedMap((prev) => {
      const cur = prev[surahNumber];
      if (!cur) return prev;
      if (field === 'memorizationStatus') {
        return { ...prev, [surahNumber]: { ...cur, memorizationStatus: value as MemorizationStatus } };
      }
      const num = Math.max(1, Math.min(ayahCount, Number(value) || 1));
      const startVerse = field === 'startVerse' ? Math.min(num, cur.endVerse) : cur.startVerse;
      const endVerse = field === 'endVerse' ? Math.max(num, cur.startVerse) : cur.endVerse;
      return { ...prev, [surahNumber]: { ...cur, startVerse, endVerse } };
    });
  };

  // Phase split preview matching srsEngine logic
  const warmupMin = Math.max(2, Math.round(dailyGoalMinutes * (5 / 30)));
  const errorMin = Math.max(2, Math.round(dailyGoalMinutes * (5 / 30)));
  const recitationMin = Math.max(2, Math.round(dailyGoalMinutes * (5 / 30)));
  const activeMin = Math.max(4, dailyGoalMinutes - warmupMin - errorMin - recitationMin);

  const handleFinish = async (startSessionImmediately: boolean) => {
    setIsSaving(true);
    try {
      await completeOnboarding({
        name: userName.trim() || 'حافظ القرآن',
        dailyGoalMinutes,
        initialPassages: selectedList,
        startSessionImmediately,
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="safe-top-page min-h-screen bg-wird-bg px-4 pb-10 sm:px-6 lg:py-12">
      <div className="mx-auto max-w-3xl">
        {/* Header Brand & Stepper */}
        <div className="mb-8 text-center">
          <div className="mb-3 flex justify-center">
            <WirdLogoMark size="lg" />
          </div>
          <h1 className="text-2xl font-bold text-wird-emerald sm:text-3xl">وِرد — WIRD</h1>
          <p className="mt-1 text-sm text-wird-muted">
            مراجعة وتثبيت حفظ القرآن الكريم بالاسترجاع النشط والتكرار المتباعد
          </p>

          {/* 5-step progress indicator */}
          <div className="mx-auto mt-6 flex max-w-md items-center justify-between gap-2">
            {[1, 2, 3, 4, 5].map((num) => (
              <div key={num} className="flex flex-1 items-center gap-2">
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition ${
                    step > num
                      ? 'bg-wird-emerald text-white'
                      : step === num
                      ? 'border-2 border-wird-emerald bg-wird-emeraldSoft text-wird-emerald'
                      : 'border border-wird-border bg-wird-surface text-wird-muted'
                  }`}
                >
                  {step > num ? <Check className="h-3.5 w-3.5" /> : toArabicDigits(num)}
                </div>
                {num < 5 && (
                  <div
                    className={`h-0.5 flex-1 rounded-full ${
                      step > num ? 'bg-wird-emerald' : 'bg-wird-border'
                    }`}
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Step Content Card */}
        <div className="wird-card p-6 sm:p-8">
          {/* STEP 1: Welcome */}
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-wird-emeraldSoft px-3 py-1 text-xs font-medium text-wird-emerald">
                  <Sparkles className="h-3.5 w-3.5" />
                  الخطوة ١ من ٥ — مرحباً بك في وِرد
                </span>
                <h2 className="mt-3 text-xl font-bold text-wird-text sm:text-2xl">
                  منهج هادئ ومُركّز لتثبيت ما حفظته من القرآن الكريم
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-wird-muted">
                  صُمّم تطبيق <strong className="text-wird-text">وِرد</strong> لتحويل مراجعتك اليومية إلى عادة راسخة
                  ومثمرة — سواء كنت تحفظ سوراً وأجزاءً محددة أو{' '}
                  <strong className="text-wird-text">حافظاً للقرآن الكريم كاملاً</strong> وتريد برنامجاً منظّماً
                  لتثبيته ومراجعته. يختبر التطبيق ذاكرتك بالاسترجاع النشط، ويجدول الآيات بالتكرار المتباعد الشفاف،
                  ويرصد المتشابهات وأخطاء الحفظ والتجويد.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-wird-border bg-wird-surfaceAlt/50 p-4">
                  <p className="text-sm font-semibold text-wird-emerald">استرجاع نشط</p>
                  <p className="mt-1 text-xs leading-relaxed text-wird-muted">
                    ٦ أنماط بطاقات (بداية الآية، الإكمال، الآية التالية، المتشابهات، وتسميع المقاطع) دون كشف الإجابة مسبقاً.
                  </p>
                </div>
                <div className="rounded-xl border border-wird-border bg-wird-surfaceAlt/50 p-4">
                  <p className="text-sm font-semibold text-wird-emerald">جلسة يومية مُوجّهة</p>
                  <p className="mt-1 text-xs leading-relaxed text-wird-muted">
                    خطة مرنة بمدة ٣٠ دقيقة افتراضياً: إحماء، استرجاع نشط، مراجعة الأخطاء، وتلاوة متصلة.
                  </p>
                </div>
                <div className="rounded-xl border border-wird-border bg-wird-surfaceAlt/50 p-4">
                  <p className="text-sm font-semibold text-wird-emerald">نص قرآني موثّق</p>
                  <p className="mt-1 text-xs leading-relaxed text-wird-muted">
                    كامل المصحف بالرسم العثماني حرفياً من مشروع تنزيل (Tanzil v1.1) مع حفظ تلقائي محلي على جهازك.
                  </p>
                </div>
              </div>

              {/* Quick Entry Choice: Custom Selection OR Full Quran Hafiz */}
              <div className="rounded-2xl border border-wird-emerald/25 bg-wird-emeraldSoft/35 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-bold text-wird-emerald">
                      هل أنت حافظ للقرآن الكريم كاملاً (١١٤ سورة)؟
                    </p>
                    <p className="mt-0.5 text-xs text-wird-muted">
                      يمكنك تحديد المصحف كاملاً (٦٬٢٣٦ آية) بضغطة واحدة والانتقال مباشرةً لاختيار وقتك اليومي.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      selectFullQuran('memorized');
                      setStep(3);
                    }}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-wird-emerald bg-wird-surface px-4 py-2.5 text-xs font-bold text-wird-emerald shadow-sm transition hover:bg-wird-emerald hover:text-white"
                  >
                    <BookOpenCheck className="h-4 w-4" />
                    <span>نعم، حافظ القرآن كاملاً</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-wird-emerald px-6 py-3 text-sm font-semibold text-white transition hover:bg-wird-emeraldHover"
                >
                  <span>ابدأ واختَر محفوظك يدوياً</span>
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={loadDemoData}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-wird-border bg-wird-surface px-4 py-3 text-xs font-medium text-wird-muted transition hover:border-wird-gold hover:text-wird-text"
                >
                  <FlaskConical className="h-4 w-4 text-wird-gold" />
                  <span>معاينة التطبيق ببيانات تجريبية</span>
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Select Memorized Surahs & Verse Ranges */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-wird-emeraldSoft px-3 py-1 text-xs font-medium text-wird-emerald">
                  <BookOpenCheck className="h-3.5 w-3.5" />
                  الخطوة ٢ من ٥ — تحديد محفوظك الحالي
                </span>
                <h2 className="mt-2.5 text-xl font-bold text-wird-text">
                  اختر السور أو نطاقات الآيات التي حفظتها سابقاً
                </h2>
                <p className="mt-1 text-xs text-wird-muted">
                  يمكنك اختيار سور كاملة أو تعديل نطاق الآيات لكل سورة الآن، كما يمكنك التعديل في أي وقت من قسم المصحف.
                </p>
              </div>

              {/* Featured Full-Quran Hafiz Toggle Banner */}
              <div
                className={`rounded-2xl border p-4 transition ${
                  isFullQuranSelected
                    ? 'border-wird-emerald bg-wird-emeraldSoft/60'
                    : 'border-wird-gold/40 bg-wird-goldSoft/30'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-wird-text">
                      {isFullQuranSelected
                        ? 'ما شاء الله! تم تحديد كامل القرآن الكريم (١١٤ سورة • ٦٬٢٣٦ آية)'
                        : 'حافظ القرآن الكريم كاملاً؟'}
                    </p>
                    <p className="mt-0.5 text-xs text-wird-muted">
                      {isFullQuranSelected
                        ? 'يمكنك اختيار حالة المراجعة للمصحف كاملاً أدناه أو تخصيص أي سورة على حدة.'
                        : 'اختر المصحف كاملاً بضغطة واحدة بدلاً من تحديد السور واحدةً تلو الأخرى.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!isFullQuranSelected ? (
                      <button
                        type="button"
                        onClick={() => selectFullQuran('memorized')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-wird-emerald px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-wird-emeraldHover"
                      >
                        <Check className="h-4 w-4" />
                        <span>حافظ القرآن كاملاً (١١٤ سورة)</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => selectFullQuran('memorized')}
                          className="rounded-lg border border-wird-emerald bg-wird-emerald px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          محفوظ للمراجعة الدورية
                        </button>
                        <button
                          type="button"
                          onClick={() => selectFullQuran('needs_revision')}
                          className="rounded-lg border border-wird-amber/40 bg-wird-surface px-3 py-1.5 text-xs font-semibold text-wird-amber hover:bg-wird-amberSoft"
                        >
                          يحتاج تثبيت ومراجعة مكثّفة
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Quick Presets */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => applyPresetRange(1, 1)}
                  className="rounded-lg border border-wird-border bg-wird-surfaceAlt px-3 py-1.5 text-xs font-medium text-wird-text hover:border-wird-emerald"
                >
                  + سورة الفاتحة
                </button>
                <button
                  type="button"
                  onClick={() => applyPresetRange(78, 114)}
                  className="rounded-lg border border-wird-border bg-wird-surfaceAlt px-3 py-1.5 text-xs font-medium text-wird-text hover:border-wird-emerald"
                >
                  + جزء عمّ كاملاً (٧٨ – ١١٤)
                </button>
                <button
                  type="button"
                  onClick={() => applyPresetRange(67, 77)}
                  className="rounded-lg border border-wird-border bg-wird-surfaceAlt px-3 py-1.5 text-xs font-medium text-wird-text hover:border-wird-emerald"
                >
                  + جزء تبارك (٦٧ – ٧٧)
                </button>
                <button
                  type="button"
                  onClick={() => applyPresetRange(105, 114)}
                  className="rounded-lg border border-wird-border bg-wird-surfaceAlt px-3 py-1.5 text-xs font-medium text-wird-text hover:border-wird-emerald"
                >
                  + قصار السور (الفيل – الناس)
                </button>
                {selectedList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedMap({})}
                    className="rounded-lg border border-wird-danger/30 px-3 py-1.5 text-xs font-medium text-wird-danger hover:bg-wird-dangerSoft"
                  >
                    مسح الاختيار ({toArabicDigits(selectedList.length)})
                  </button>
                )}
              </div>

              {/* Search */}
              <div className="relative">
                <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-wird-muted" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث باسم السورة أو رقمها (مثال: الملك، البقرة، ٦٧)..."
                  className="w-full rounded-xl border border-wird-border bg-wird-bg py-2.5 pl-4 pr-10 text-sm text-wird-text placeholder:text-wird-muted focus:border-wird-emerald focus:outline-none"
                />
              </div>

              {/* Summary Strip */}
              <div className="flex items-center justify-between rounded-xl bg-wird-emeraldSoft/70 px-4 py-2.5 text-xs">
                <span className="font-medium text-wird-emerald">
                  المختار حالياً: {toArabicDigits(selectedList.length)} سورة ({toArabicDigits(totalSelectedVerses)} آية)
                </span>
                <span className="text-wird-muted">اضغط على السورة لاختيارها أو تعديل نطاقها</span>
              </div>

              {/* Surahs List */}
              <div className="max-h-72 space-y-2 overflow-y-auto pl-1">
                {filteredSurahs.map((surah) => {
                  const draft = selectedMap[surah.number];
                  const isSelected = Boolean(draft);
                  return (
                    <div
                      key={surah.number}
                      className={`rounded-xl border p-3 transition ${
                        isSelected
                          ? 'border-wird-emerald bg-wird-emeraldSoft/35'
                          : 'border-wird-border bg-wird-surface hover:border-wird-emerald/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => toggleSurah(surah.number, surah.ayahCount)}
                          className="flex flex-1 items-center gap-3 text-right"
                        >
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${
                              isSelected
                                ? 'bg-wird-emerald text-white'
                                : 'bg-wird-surfaceAlt text-wird-muted'
                            }`}
                          >
                            {isSelected ? <Check className="h-4 w-4" /> : toArabicDigits(surah.number)}
                          </span>
                          <div>
                            <p className="text-sm font-semibold text-wird-text">سورة {surah.nameArabic}</p>
                            <p className="text-[11px] text-wird-muted">
                              {toArabicDigits(surah.ayahCount)} آية •{' '}
                              {surah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'}
                            </p>
                          </div>
                        </button>

                        {isSelected && draft && (
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <label className="flex items-center gap-1 text-wird-muted">
                              <span>من</span>
                              <input
                                type="number"
                                min={1}
                                max={surah.ayahCount}
                                value={draft.startVerse}
                                onChange={(e) =>
                                  updateDraftRange(surah.number, surah.ayahCount, 'startVerse', Number(e.target.value))
                                }
                                className="w-14 rounded-lg border border-wird-border bg-wird-surface px-2 py-1 text-center text-wird-text"
                              />
                            </label>
                            <label className="flex items-center gap-1 text-wird-muted">
                              <span>إلى</span>
                              <input
                                type="number"
                                min={1}
                                max={surah.ayahCount}
                                value={draft.endVerse}
                                onChange={(e) =>
                                  updateDraftRange(surah.number, surah.ayahCount, 'endVerse', Number(e.target.value))
                                }
                                className="w-14 rounded-lg border border-wird-border bg-wird-surface px-2 py-1 text-center text-wird-text"
                              />
                            </label>
                            <select
                              value={draft.memorizationStatus}
                              onChange={(e) =>
                                updateDraftRange(
                                  surah.number,
                                  surah.ayahCount,
                                  'memorizationStatus',
                                  e.target.value as MemorizationStatus
                                )
                              }
                              className="rounded-lg border border-wird-border bg-wird-surface px-2 py-1 text-wird-text"
                            >
                              <option value="memorized">محفوظة</option>
                              <option value="needs_revision">تحتاج مراجعة</option>
                              <option value="memorizing">قيد الحفظ</option>
                            </select>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-wird-border px-4 py-2.5 text-sm font-medium text-wird-muted hover:text-wird-text"
                >
                  <ArrowRight className="h-4 w-4" />
                  <span>السابق</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-2 rounded-xl bg-wird-emerald px-6 py-2.5 text-sm font-semibold text-white hover:bg-wird-emeraldHover"
                >
                  <span>التالي</span>
                  <ArrowLeft className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Daily Study Goal & Name */}
          {step === 3 && (
            <div className="space-y-6">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-wird-emeraldSoft px-3 py-1 text-xs font-medium text-wird-emerald">
                  <CalendarClock className="h-3.5 w-3.5" />
                  الخطوة ٣ من ٥ — الهدف اليومي
                </span>
                <h2 className="mt-2.5 text-xl font-bold text-wird-text">كم دقيقة تودّ تخصيصها لوِردك اليومي؟</h2>
                <p className="mt-1 text-xs text-wird-muted">
                  المدة الافتراضية الموصى بها هي ٣٠ دقيقة يومياً لبناء عادة ثابتة ومستدامة.
                </p>
                {isFullQuranSelected && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-wird-emerald/30 bg-wird-emeraldSoft/50 px-3.5 py-2 text-xs text-wird-emerald">
                    <span className="font-semibold">
                      ✓ تم اختيار كامل القرآن الكريم (١١٤ سورة • ٦٬٢٣٦ آية) لبرنامج مراجعتك
                    </span>
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="font-bold underline"
                    >
                      تعديل السور
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-wird-text" htmlFor="onboarding-name">
                  الاسم (اختياري للترحيب)
                </label>
                <input
                  id="onboarding-name"
                  type="text"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="مثال: يوسف"
                  className="w-full rounded-xl border border-wird-border bg-wird-bg px-4 py-2.5 text-sm text-wird-text focus:border-wird-emerald focus:outline-none"
                />
              </div>

              <div>
                <p className="mb-2.5 text-sm font-medium text-wird-text">اختر مدة المراجعة اليومية:</p>
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                  {GOAL_OPTIONS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setDailyGoalMinutes(mins)}
                      className={`rounded-xl border px-3 py-3 text-center transition ${
                        dailyGoalMinutes === mins
                          ? 'border-wird-emerald bg-wird-emerald text-white shadow-calm'
                          : 'border-wird-border bg-wird-surface text-wird-text hover:border-wird-emerald/50'
                      }`}
                    >
                      <span className="block text-lg font-bold">{toArabicDigits(mins)}</span>
                      <span className="text-[11px] opacity-85">
                        {mins === 30 ? 'دقيقة (موصى به)' : 'دقيقة'}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="mt-4">
                  <input
                    type="range"
                    min={10}
                    max={90}
                    step={5}
                    value={dailyGoalMinutes}
                    onChange={(e) => setDailyGoalMinutes(Number(e.target.value))}
                    className="w-full accent-wird-emerald"
                  />
                  <div className="mt-1 flex justify-between text-[11px] text-wird-muted">
                    <span>١٠ دقائق</span>
                    <span className="font-semibold text-wird-emerald">
                      الهدف المختار: {toArabicDigits(dailyGoalMinutes)} دقيقة يومياً
                    </span>
                    <span>٩٠ دقيقة</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-wird-border px-4 py-2.5 text-sm font-medium text-wird-muted hover:text-wird-text"
                >
                  <ArrowRight className="h-4 w-4" />
                  <span>السابق</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="inline-flex items-center gap-2 rounded-xl bg-wird-emerald px-6 py-2.5 text-sm font-semibold text-white hover:bg-wird-emeraldHover"
                >
                  <span>إنشاء خطة المراجعة الأولى</span>
                  <ArrowLeft className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: Generated First Revision Plan */}
          {step === 4 && (
            <div className="space-y-6">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-wird-emeraldSoft px-3 py-1 text-xs font-medium text-wird-emerald">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  الخطوة ٤ من ٥ — خطة وِردك اليومية الجاهزة
                </span>
                <h2 className="mt-2.5 text-xl font-bold text-wird-text">
                  تم تجهيز برنامج مراجعة يومي لمدة {toArabicDigits(dailyGoalMinutes)} دقيقة
                </h2>
                <p className="mt-1 text-xs text-wird-muted">
                  تتوزع جلستك تلقائياً إلى أربع مراحل متوازنة تتكيف مع أدائك بمرور الأيام:
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-wird-border bg-wird-surfaceAlt/50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-wird-text">أ. الإحماء</span>
                    <span className="rounded-full bg-wird-emeraldSoft px-2.5 py-0.5 text-xs font-semibold text-wird-emerald">
                      {toArabicDigits(warmupMin)} دقائق
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-wird-muted">
                    استحضار سريع لآيات سبقت مراجعتها مع أولوية للمواضع الصعبة.
                  </p>
                </div>

                <div className="rounded-xl border border-wird-emerald/40 bg-wird-emeraldSoft/40 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-wird-emerald">ب. الاسترجاع النشط</span>
                    <span className="rounded-full bg-wird-emerald px-2.5 py-0.5 text-xs font-semibold text-white">
                      {toArabicDigits(activeMin)} دقيقة
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-wird-muted">
                    اختبار الحفظ من الذاكرة عبر البطاقات المتنوعة (إكمال الآية، الآية التالية، المتشابهات).
                  </p>
                </div>

                <div className="rounded-xl border border-wird-border bg-wird-surfaceAlt/50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-wird-text">ج. مراجعة الأخطاء</span>
                    <span className="rounded-full bg-wird-amberSoft px-2.5 py-0.5 text-xs font-semibold text-wird-amber">
                      {toArabicDigits(errorMin)} دقائق
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-wird-muted">
                    العودة إلى الآيات التي ترددت فيها وتوثيق الملاحظات في دفتر الأخطاء.
                  </p>
                </div>

                <div className="rounded-xl border border-wird-border bg-wird-surfaceAlt/50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-wird-text">د. التلاوة المتصلة</span>
                    <span className="rounded-full bg-wird-goldSoft px-2.5 py-0.5 text-xs font-semibold text-wird-gold">
                      {toArabicDigits(recitationMin)} دقائق
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-wird-muted">
                    قراءة متصلة وهادئة لمقطع من محفوظك بالرسم العثماني الموثّق مع إمكانية الاستماع.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-wird-border bg-wird-surface p-4 text-xs text-wird-muted">
                {selectedList.length > 0 ? (
                  <p>
                    سيتم إنشاء بطاقات الاسترجاع النشط تلقائياً لـ{' '}
                    <strong className="text-wird-text">{toArabicDigits(selectedList.length)} سورة</strong> (
                    <strong className="text-wird-text">{toArabicDigits(totalSelectedVerses)} آية</strong>) مع جدولة
                    شفافة بالتكرار المتباعد يمكنك تعديلها في أي وقت.
                  </p>
                ) : (
                  <p>
                    لم تختر سوراً بعد — لا بأس! يمكنك إكمال الإعداد وتحديد السور التي تراجعها لاحقاً من{' '}
                    <strong className="text-wird-text">قسم المصحف والحفظ</strong>.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-wird-border px-4 py-2.5 text-sm font-medium text-wird-muted hover:text-wird-text"
                >
                  <ArrowRight className="h-4 w-4" />
                  <span>تعديل الهدف</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStep(5)}
                  className="inline-flex items-center gap-2 rounded-xl bg-wird-emerald px-6 py-2.5 text-sm font-semibold text-white hover:bg-wird-emeraldHover"
                >
                  <span>متابعة للبدء</span>
                  <ArrowLeft className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 5: Launch First Session */}
          {step === 5 && (
            <div className="space-y-6 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-wird-emeraldSoft text-wird-emerald">
                <PlayCircle className="h-9 w-9" />
              </div>
              <div>
                <span className="inline-flex rounded-full bg-wird-goldSoft px-3 py-1 text-xs font-medium text-wird-gold">
                  الخطوة ٥ من ٥ — كل شيء جاهز
                </span>
                <h2 className="mt-3 text-2xl font-bold text-wird-text">
                  أهلاً بك{userName.trim() ? ` يا ${userName.trim()}` : ''} في وِردك اليومي
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-wird-muted">
                  يُحفظ تقدّمك تلقائياً على جهازك في قاعدة بيانات محلية، ولن تفقد سجل مراجعتك عند إغلاق المتصفح.
                </p>
              </div>

              <div className="flex flex-col justify-center gap-3 pt-2 sm:flex-row">
                {selectedList.length > 0 && (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleFinish(true)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-wird-emerald px-7 py-3.5 text-sm font-semibold text-white shadow-calm transition hover:bg-wird-emeraldHover disabled:opacity-60"
                  >
                    <PlayCircle className="h-5 w-5" />
                    <span>{isSaving ? 'جارٍ التجهيز...' : 'ابدأ أول جلسة مراجعة الآن'}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleFinish(false)}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold transition disabled:opacity-60 ${
                    selectedList.length === 0
                      ? 'bg-wird-emerald text-white hover:bg-wird-emeraldHover'
                      : 'border border-wird-border bg-wird-surface text-wird-text hover:border-wird-emerald'
                  }`}
                >
                  <span>الانتقال إلى لوحة التحكم</span>
                </button>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="text-xs text-wird-muted hover:text-wird-text hover:underline"
                >
                  العودة لمراجعة الخطة
                </button>
              </div>
            </div>
          )}
        </div>

        <QuranAttributionBadge />
      </div>
    </div>
  );
};
