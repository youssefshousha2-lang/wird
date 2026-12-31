import React, { useMemo, useState } from 'react';
import { BarChart3, BookOpen, CheckCircle2, ShieldAlert } from 'lucide-react';
import { useWird } from '../context/WirdContext';
import { getLocalDateKey, toArabicDigits } from '../services/quranService';
import { computeSurahMastery } from '../services/srsEngine';
import { QuranAttributionBadge } from '../components/QuranAttributionBadge';
import type { MemorizationStatus } from '../types/models';

const STATUS_LABELS: Record<MemorizationStatus, string> = {
  not_memorized: 'غير محفوظ',
  memorizing: 'قيد الحفظ',
  memorized: 'محفوظ',
  needs_revision: 'يحتاج مراجعة',
};

export const ProgressAnalyticsView: React.FC = () => {
  const { quranMeta, quranUthmani, passages, flashcards, sessions, openInLibrary } = useWird();
  const [levelTab, setLevelTab] = useState<'overview' | 'juz' | 'surah'>('overview');
  const [surahStatusFilter, setSurahStatusFilter] = useState<'memorized_only' | 'all'>('memorized_only');

  // Build verse-level status lookup across all 6,236 verses
  const verseStatusMap = useMemo(() => {
    const map = new Map<string, MemorizationStatus>();
    const priority: Record<MemorizationStatus, number> = {
      not_memorized: 0,
      memorizing: 1,
      needs_revision: 2,
      memorized: 3,
    };
    for (const p of passages) {
      for (let v = p.startVerse; v <= p.endVerse; v++) {
        const key = `${p.surahNumber}:${v}`;
        const prev = map.get(key);
        if (!prev || priority[p.memorizationStatus] >= priority[prev]) {
          map.set(key, p.memorizationStatus);
        }
      }
    }
    return map;
  }, [passages]);

  // Overall status counts
  const overallCounts = useMemo(() => {
    let memorized = 0;
    let memorizing = 0;
    let needsRevision = 0;
    for (const st of verseStatusMap.values()) {
      if (st === 'memorized') memorized += 1;
      else if (st === 'memorizing') memorizing += 1;
      else if (st === 'needs_revision') needsRevision += 1;
    }
    const total = quranMeta?.source.totalVerses ?? 6236;
    return {
      memorized,
      memorizing,
      needsRevision,
      activeTotal: memorized + memorizing + needsRevision,
      total,
    };
  }, [quranMeta, verseStatusMap]);

  // Juz-level progress (all 30 Juz)
  const juzProgress = useMemo(() => {
    if (!quranUthmani) return [];
    const totals = new Array<number>(30).fill(0);
    const covered = new Array<number>(30).fill(0);

    for (const s of quranUthmani.surahs) {
      for (const v of s.verses) {
        const jIdx = v.juz - 1;
        totals[jIdx] += 1;
        const st = verseStatusMap.get(`${s.number}:${v.number}`);
        if (st && st !== 'not_memorized') {
          covered[jIdx] += 1;
        }
      }
    }

    return totals.map((totalVerses, idx) => ({
      juzNumber: idx + 1,
      totalVerses,
      coveredVerses: covered[idx],
      percent: totalVerses > 0 ? Math.round((covered[idx] / totalVerses) * 100) : 0,
    }));
  }, [quranUthmani, verseStatusMap]);

  // Surah-level progress with mastery guardrail
  const surahProgress = useMemo(() => {
    if (!quranMeta) return [];
    return quranMeta.surahs.map((s) => {
      const mastery = computeSurahMastery(s.number, s.ayahCount, passages, flashcards);
      const surahPassages = passages.filter(
        (p) => p.surahNumber === s.number && p.memorizationStatus !== 'not_memorized'
      );
      const primaryStatus: MemorizationStatus =
        surahPassages.find((p) => p.memorizationStatus === 'needs_revision')?.memorizationStatus ??
        surahPassages[0]?.memorizationStatus ??
        'not_memorized';
      return {
        surah: s,
        mastery,
        primaryStatus,
        percent: Math.round((mastery.memorizedVerseCount / s.ayahCount) * 100),
      };
    });
  }, [flashcards, passages, quranMeta]);

  // Last 14 days daily activity series (minutes & cards reviewed)
  const last14Days = useMemo(() => {
    const days: Array<{ key: string; shortLabel: string; minutes: number; cards: number }> = [];
    const now = new Date();
    for (let offset = 13; offset >= 0; offset--) {
      const d = new Date(now.getTime() - offset * 24 * 60 * 60 * 1000);
      const key = getLocalDateKey(d);
      const daySessions = sessions.filter((s) => s.date === key);
      days.push({
        key,
        shortLabel: `${toArabicDigits(d.getDate())}/${toArabicDigits(d.getMonth() + 1)}`,
        minutes: daySessions.reduce((a, s) => a + s.durationMinutes, 0),
        cards: daySessions.reduce((a, s) => a + s.cardsReviewed, 0),
      });
    }
    return days;
  }, [sessions]);

  // Recall Performance Breakdown (Easy / Hard / Again)
  const recallTotals = useMemo(() => {
    const easy = sessions.reduce((a, s) => a + s.correctResponses, 0);
    const hard = sessions.reduce((a, s) => a + s.difficultResponses, 0);
    const again = sessions.reduce((a, s) => a + s.missedResponses, 0);
    return { easy, hard, again, total: easy + hard + again };
  }, [sessions]);

  // Weak vs Stable Passages
  const passageHealth = useMemo(() => {
    const active = passages.filter((p) => p.memorizationStatus !== 'not_memorized');
    let stable = 0;
    let building = 0;
    let weak = 0;
    for (const p of active) {
      const relatedCards = flashcards.filter(
        (c) => c.surahNumber === p.surahNumber && c.verseNumber >= p.startVerse && c.verseNumber <= p.endVerse
      );
      const hasMistakes = relatedCards.some((c) => c.mistakeCount >= 2);
      const avgInterval =
        relatedCards.length > 0
          ? relatedCards.reduce((sum, c) => sum + c.intervalDays, 0) / relatedCards.length
          : 0;

      if (p.memorizationStatus === 'needs_revision' || p.confidenceLevel <= 2 || hasMistakes) {
        weak += 1;
      } else if (avgInterval >= 7 && p.confidenceLevel >= 4) {
        stable += 1;
      } else {
        building += 1;
      }
    }
    return { stable, building, weak, total: active.length };
  }, [flashcards, passages]);

  const maxMinutes = Math.max(30, ...last14Days.map((d) => d.minutes));
  const maxCards = Math.max(10, ...last14Days.map((d) => d.cards));

  const visibleSurahs =
    surahStatusFilter === 'memorized_only'
      ? surahProgress.filter((sp) => sp.mastery.memorizedVerseCount > 0)
      : surahProgress;

  if (!quranMeta) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-wird-text">تقدّم الحفظ وتحليلات المراجعة</h1>
          <p className="mt-0.5 text-xs text-wird-muted">
            مؤشرات عملية لمتابعة خطة المراجعة والآيات التي تحتاج تثبيتاً على مستوى القرآن والأجزاء والسور
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-wird-border bg-wird-surface p-1 text-xs font-medium">
          {(
            [
              { id: 'overview', label: 'النظرة العامة والرسوم' },
              { id: 'juz', label: 'الأجزاء (٣٠)' },
              { id: 'surah', label: 'السور (١١٤)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setLevelTab(tab.id)}
              className={`rounded-lg px-3 py-1.5 transition ${
                levelTab === tab.id ? 'bg-wird-emerald text-white' : 'text-wird-muted hover:text-wird-text'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Overall Quran Progress Banner */}
      <section className="wird-card p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-wird-muted">التغطية الإجمالية للقرآن الكريم</p>
            <p className="mt-1 text-2xl font-bold text-wird-emerald">
              {toArabicDigits(overallCounts.activeTotal)}{' '}
              <span className="text-sm font-normal text-wird-muted">
                من {toArabicDigits(overallCounts.total)} آية (
                {toArabicDigits(((overallCounts.activeTotal / overallCounts.total) * 100).toFixed(1))}٪)
              </span>
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-wird-emerald" />
              محفوظ: <strong>{toArabicDigits(overallCounts.memorized)}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-wird-gold" />
              قيد الحفظ: <strong>{toArabicDigits(overallCounts.memorizing)}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-wird-amber" />
              يحتاج مراجعة: <strong>{toArabicDigits(overallCounts.needsRevision)}</strong>
            </span>
          </div>
        </div>

        {/* Multi-segment progress bar */}
        <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-wird-surfaceAlt">
          <div
            className="bg-wird-emerald transition-all"
            style={{ width: `${(overallCounts.memorized / overallCounts.total) * 100}%` }}
          />
          <div
            className="bg-wird-gold transition-all"
            style={{ width: `${(overallCounts.memorizing / overallCounts.total) * 100}%` }}
          />
          <div
            className="bg-wird-amber transition-all"
            style={{ width: `${(overallCounts.needsRevision / overallCounts.total) * 100}%` }}
          />
        </div>
      </section>

      {/* TAB 1: Overview & 4 Required Charts */}
      {levelTab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Chart 1: Revision Activity Over Time (Minutes, 14 days) */}
          <section className="wird-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-wird-text">نشاط المراجعة خلال آخر ١٤ يوماً</h2>
                <p className="text-[11px] text-wird-muted">عدد الدقائق المسجّلة يومياً</p>
              </div>
              <BarChart3 className="h-4 w-4 text-wird-emerald" />
            </div>

            <div className="h-44 w-full">
              <svg viewBox="0 0 420 155" className="h-full w-full" role="img" aria-label="رسم بياني لنشاط المراجعة اليومي">
                {[0.25, 0.5, 0.75, 1].map((frac) => (
                  <line
                    key={frac}
                    x1="10"
                    x2="410"
                    y1={125 - frac * 105}
                    y2={125 - frac * 105}
                    stroke="currentColor"
                    className="text-wird-border"
                    strokeDasharray="3 3"
                  />
                ))}
                {last14Days.map((day, idx) => {
                  const barH = Math.max(day.minutes > 0 ? 6 : 2, (day.minutes / maxMinutes) * 105);
                  const x = 14 + idx * 28.5;
                  return (
                    <g key={day.key}>
                      <rect
                        x={x}
                        y={125 - barH}
                        width="18"
                        height={barH}
                        rx="4"
                        className={day.minutes > 0 ? 'fill-wird-emerald' : 'fill-wird-surfaceAlt'}
                      >
                        <title>{`${day.key}: ${day.minutes} دقيقة`}</title>
                      </rect>
                      {idx % 2 === 0 && (
                        <text
                          x={x + 9}
                          y="144"
                          textAnchor="middle"
                          className="fill-wird-muted text-[9px]"
                        >
                          {day.shortLabel}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>

          {/* Chart 2: Number of Verses / Cards Reviewed Over Time */}
          <section className="wird-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-wird-text">عدد الآيات والبطاقات المُراجعة</h2>
                <p className="text-[11px] text-wird-muted">توزيع المراجعات اليومية خلال أسبوعين</p>
              </div>
              <span className="rounded-full bg-wird-goldSoft px-2.5 py-0.5 text-[11px] font-semibold text-wird-gold">
                الإجمالي: {toArabicDigits(sessions.reduce((a, s) => a + s.cardsReviewed, 0))}
              </span>
            </div>

            <div className="h-44 w-full">
              <svg viewBox="0 0 420 155" className="h-full w-full" role="img" aria-label="رسم بياني لعدد البطاقات المراجعة">
                <polyline
                  fill="none"
                  stroke="var(--wird-gold)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={last14Days
                    .map((day, idx) => {
                      const x = 22 + idx * 28.5;
                      const y = 125 - (day.cards / maxCards) * 100;
                      return `${x},${y}`;
                    })
                    .join(' ')}
                />
                {last14Days.map((day, idx) => {
                  const x = 22 + idx * 28.5;
                  const y = 125 - (day.cards / maxCards) * 100;
                  return (
                    <g key={day.key}>
                      <circle
                        cx={x}
                        cy={y}
                        r={day.cards > 0 ? 4 : 2.5}
                        fill={day.cards > 0 ? 'var(--wird-gold)' : 'var(--wird-border)'}
                      >
                        <title>{`${day.key}: ${day.cards} بطاقة`}</title>
                      </circle>
                      {idx % 2 === 0 && (
                        <text x={x} y="144" textAnchor="middle" className="fill-wird-muted text-[9px]">
                          {day.shortLabel}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>

          {/* Chart 3: Recall Performance Breakdown */}
          <section className="wird-card p-5">
            <h2 className="text-sm font-bold text-wird-text">أداء الاسترجاع النشط</h2>
            <p className="text-[11px] text-wird-muted">نسبة التقييمات عبر جميع جلسات المراجعة</p>

            {recallTotals.total === 0 ? (
              <p className="mt-6 rounded-xl bg-wird-surfaceAlt/50 p-5 text-center text-xs text-wird-muted">
                أكمل أول جلسة مراجعة ليظهر تحليل أداء الاسترجاع هنا.
              </p>
            ) : (
              <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row">
                {/* Clean SVG Ring */}
                <svg viewBox="0 0 120 120" className="h-32 w-32 shrink-0 -rotate-90">
                  {(() => {
                    const r = 46;
                    const c = 2 * Math.PI * r;
                    const easyLen = (recallTotals.easy / recallTotals.total) * c;
                    const hardLen = (recallTotals.hard / recallTotals.total) * c;
                    const againLen = (recallTotals.again / recallTotals.total) * c;
                    return (
                      <>
                        <circle cx="60" cy="60" r={r} fill="none" stroke="var(--wird-surface-alt)" strokeWidth="14" />
                        <circle
                          cx="60"
                          cy="60"
                          r={r}
                          fill="none"
                          stroke="var(--wird-emerald)"
                          strokeWidth="14"
                          strokeDasharray={`${easyLen} ${c}`}
                          strokeDashoffset={0}
                        />
                        <circle
                          cx="60"
                          cy="60"
                          r={r}
                          fill="none"
                          stroke="var(--wird-amber)"
                          strokeWidth="14"
                          strokeDasharray={`${hardLen} ${c}`}
                          strokeDashoffset={-easyLen}
                        />
                        <circle
                          cx="60"
                          cy="60"
                          r={r}
                          fill="none"
                          stroke="var(--wird-danger)"
                          strokeWidth="14"
                          strokeDasharray={`${againLen} ${c}`}
                          strokeDashoffset={-(easyLen + hardLen)}
                        />
                      </>
                    );
                  })()}
                </svg>

                <div className="w-full flex-1 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between rounded-xl bg-wird-emeraldSoft/60 px-3.5 py-2">
                    <span className="font-semibold text-wird-emerald">استرجاع سهل</span>
                    <span className="font-bold text-wird-emerald">
                      {toArabicDigits(recallTotals.easy)} (
                      {toArabicDigits(Math.round((recallTotals.easy / recallTotals.total) * 100))}٪)
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-wird-amberSoft/60 px-3.5 py-2">
                    <span className="font-semibold text-wird-amber">استرجاع صعب</span>
                    <span className="font-bold text-wird-amber">
                      {toArabicDigits(recallTotals.hard)} (
                      {toArabicDigits(Math.round((recallTotals.hard / recallTotals.total) * 100))}٪)
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-wird-dangerSoft/60 px-3.5 py-2">
                    <span className="font-semibold text-wird-danger">إعادة</span>
                    <span className="font-bold text-wird-danger">
                      {toArabicDigits(recallTotals.again)} (
                      {toArabicDigits(Math.round((recallTotals.again / recallTotals.total) * 100))}٪)
                    </span>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Chart 4: Weak Passages vs Stable Passages */}
          <section className="wird-card p-5">
            <h2 className="text-sm font-bold text-wird-text">توازن المقاطع: الضعيفة مقابل المستقرة</h2>
            <p className="text-[11px] text-wird-muted">
              يُقاس الاستقرار بتكرار الاسترجاع الناجح وتباعد الفواصل الزمنية لا بنجاح واحد عابر
            </p>

            {passageHealth.total === 0 ? (
              <p className="mt-6 rounded-xl bg-wird-surfaceAlt/50 p-5 text-center text-xs text-wird-muted">
                أضف مقاطع محفوظة من المصحف لتظهر المقارنة هنا.
              </p>
            ) : (
              <div className="mt-5 space-y-4">
                {[
                  {
                    label: 'مقاطع مستقرة ومتقنة',
                    count: passageHealth.stable,
                    color: 'bg-wird-emerald',
                    icon: CheckCircle2,
                    textCls: 'text-wird-emerald',
                  },
                  {
                    label: 'مقاطع قيد التثبيت التدريجي',
                    count: passageHealth.building,
                    color: 'bg-wird-gold',
                    icon: BookOpen,
                    textCls: 'text-wird-gold',
                  },
                  {
                    label: 'مقاطع ضعيفة تحتاج عناية',
                    count: passageHealth.weak,
                    color: 'bg-wird-amber',
                    icon: ShieldAlert,
                    textCls: 'text-wird-amber',
                  },
                ].map((row) => {
                  const pct = Math.round((row.count / passageHealth.total) * 100);
                  const Icon = row.icon;
                  return (
                    <div key={row.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 font-medium text-wird-text">
                          <Icon className={`h-3.5 w-3.5 ${row.textCls}`} />
                          <span>{row.label}</span>
                        </span>
                        <span className="font-semibold text-wird-muted">
                          {toArabicDigits(row.count)} مقطع ({toArabicDigits(pct)}٪)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-wird-surfaceAlt">
                        <div className={`h-full rounded-full ${row.color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Juz-Level Progress (All 30 Juz) */}
      {levelTab === 'juz' && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {juzProgress.map((j) => {
            const juzRange = quranMeta.juzs[j.juzNumber - 1];
            return (
              <button
                key={j.juzNumber}
                type="button"
                onClick={() => openInLibrary(juzRange.startSurah, juzRange.startAyah)}
                className="wird-card p-3.5 text-right transition hover:border-wird-emerald"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-wird-emerald">
                    الجزء {toArabicDigits(j.juzNumber)}
                  </span>
                  <span className="text-xs font-semibold text-wird-text">{toArabicDigits(j.percent)}٪</span>
                </div>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-wird-surfaceAlt">
                  <div
                    className="h-full rounded-full bg-wird-emerald"
                    style={{ width: `${j.percent}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-wird-muted">
                  {toArabicDigits(j.coveredVerses)} / {toArabicDigits(j.totalVerses)} آية
                </p>
              </button>
            );
          })}
        </section>
      )}

      {/* TAB 3: Surah-Level Progress */}
      {levelTab === 'surah' && (
        <section className="wird-card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-wird-text">تقدّم الحفظ على مستوى السور</h2>
            <div className="flex gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setSurahStatusFilter('memorized_only')}
                className={`rounded-lg px-3 py-1.5 font-medium ${
                  surahStatusFilter === 'memorized_only'
                    ? 'bg-wird-emerald text-white'
                    : 'bg-wird-surfaceAlt text-wird-muted'
                }`}
              >
                السور المحفوظة فقط
              </button>
              <button
                type="button"
                onClick={() => setSurahStatusFilter('all')}
                className={`rounded-lg px-3 py-1.5 font-medium ${
                  surahStatusFilter === 'all'
                    ? 'bg-wird-emerald text-white'
                    : 'bg-wird-surfaceAlt text-wird-muted'
                }`}
              >
                جميع السور (١١٤)
              </button>
            </div>
          </div>

          {visibleSurahs.length === 0 ? (
            <p className="p-6 text-center text-xs text-wird-muted">
              لا توجد سور مسجّلة بعد — انتقل لقسم المصحف لتحديد محفوظك.
            </p>
          ) : (
            <div className="divide-y divide-wird-border/60">
              {visibleSurahs.map(({ surah, mastery, primaryStatus, percent }) => (
                <div
                  key={surah.number}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-[200px]">
                    <button
                      type="button"
                      onClick={() => openInLibrary(surah.number, 1)}
                      className="text-sm font-bold text-wird-emerald hover:underline"
                    >
                      {toArabicDigits(surah.number)}. سورة {surah.nameArabic}
                    </button>
                    <p className="text-[11px] text-wird-muted">
                      {STATUS_LABELS[primaryStatus]} • {mastery.statusLabelArabic} • متوسط الفاصل:{' '}
                      {toArabicDigits(mastery.averageIntervalDays)} يوم
                    </p>
                  </div>
                  <div className="flex w-full items-center gap-3 sm:w-64">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-wird-surfaceAlt">
                      <div
                        className={`h-full rounded-full ${
                          mastery.isStable ? 'bg-wird-emerald' : 'bg-wird-gold'
                        }`}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <span className="w-16 text-left text-xs font-semibold text-wird-text">
                      {toArabicDigits(mastery.memorizedVerseCount)}/{toArabicDigits(surah.ayahCount)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <QuranAttributionBadge />
    </div>
  );
};
