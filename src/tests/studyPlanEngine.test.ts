import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { QuranMetaDataset, QuranUthmaniDataset } from '../types/models';
import {
  buildStudyPlan,
  calculateDaysFromPagesPerDay,
  getActiveDayForPlan,
  getPlanProgress,
} from '../services/studyPlanEngine';

const DATA_DIR = path.resolve(process.cwd(), 'public', 'data');
const meta = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'quran-meta.json'), 'utf8')) as QuranMetaDataset;
const uthmani = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'quran-uthmani.json'), 'utf8')
) as QuranUthmaniDataset;

describe('Custom Memorization & Revision Study Plan Engine', () => {
  it('splits the full Quran (604 pages, 6,236 verses) into 30 balanced revision days with zero missing verses', () => {
    const plan = buildStudyPlan(uthmani, meta, {
      goal: 'review',
      scopeType: 'full_quran',
      totalDays: 30,
      minutesPerPage: 5,
      startDate: '2026-01-01',
    });

    expect(plan.totalDays).toBe(30);
    expect(plan.totalPages).toBe(604);
    expect(plan.totalVerses).toBe(6236);
    expect(plan.pagesPerDay).toBeCloseTo(20.1, 1);
    expect(plan.dailyMinutes).toBeGreaterThanOrEqual(95);
    expect(plan.dailyMinutes).toBeLessThanOrEqual(105);
    expect(plan.days).toHaveLength(30);
    expect(plan.endDate).toBe('2026-01-30');

    const totalAssignedVerses = plan.days.reduce((sum, d) => sum + d.verseCount, 0);
    expect(totalAssignedVerses).toBe(6236);
    expect(plan.days.every((d) => d.verseCount > 0 && d.segments.length > 0)).toBe(true);
  });

  it('splits Juz 30 (جزء عمّ) into 7 revision days with accurate daily pages & duration', () => {
    const plan = buildStudyPlan(uthmani, meta, {
      goal: 'review',
      scopeType: 'juz',
      startJuz: 30,
      totalDays: 7,
      minutesPerPage: 5,
      startDate: '2026-03-01',
    });

    expect(plan.totalDays).toBe(7);
    expect(plan.startPage).toBe(582);
    expect(plan.endPage).toBe(604);
    expect(plan.totalVerses).toBe(564);
    expect(plan.pagesPerDay).toBeGreaterThan(2.5);
    expect(plan.pagesPerDay).toBeLessThan(4);
    expect(plan.dailyMinutes).toBeGreaterThan(10);
    expect(plan.days.reduce((sum, d) => sum + d.verseCount, 0)).toBe(564);
    expect(plan.days[0].segments[0].surahNumber).toBe(78); // Starts with Surah An-Naba
  });

  it('splits Surah Al-Mulk (67) into 5 memorization days cleanly without duplicating verses', () => {
    const plan = buildStudyPlan(uthmani, meta, {
      goal: 'memorize',
      scopeType: 'surah',
      surahNumber: 67,
      totalDays: 5,
      minutesPerPage: 20,
      startDate: '2026-04-01',
    });

    expect(plan.totalDays).toBe(5);
    expect(plan.totalVerses).toBe(30);
    expect(plan.startPage).toBe(562);
    expect(plan.endPage).toBe(564);
    expect(plan.days.reduce((sum, d) => sum + d.verseCount, 0)).toBe(30);
    // All segments must belong strictly to Surah 67 and be contiguous 1..30
    const seen = new Set<number>();
    for (const d of plan.days) {
      for (const seg of d.segments) {
        expect(seg.surahNumber).toBe(67);
        for (let v = seg.startVerse; v <= seg.endVerse; v++) {
          expect(seen.has(v)).toBe(false);
          seen.add(v);
        }
      }
    }
    expect(seen.size).toBe(30);
  });

  it('supports reverse direction (e.g. Juz 30 starting from Surah An-Nas 114 up to An-Naba 78)', () => {
    const plan = buildStudyPlan(uthmani, meta, {
      goal: 'memorize',
      scopeType: 'juz',
      startJuz: 30,
      direction: 'reverse',
      totalDays: 10,
      startDate: '2026-05-01',
    });

    expect(plan.days[0].segments[0].surahNumber).toBe(114); // An-Nas first
    const lastDay = plan.days[plan.days.length - 1];
    expect(lastDay.segments[lastDay.segments.length - 1].surahNumber).toBe(78); // An-Naba last
    expect(plan.days.reduce((sum, d) => sum + d.verseCount, 0)).toBe(564);
  });

  it('clamps requested days to verse count for short surahs so zero empty days occur', () => {
    const plan = buildStudyPlan(uthmani, meta, {
      goal: 'memorize',
      scopeType: 'surah',
      surahNumber: 112, // Al-Ikhlas (4 verses)
      totalDays: 10,
    });

    expect(plan.totalDays).toBe(4);
    expect(plan.days).toHaveLength(4);
    expect(plan.days.every((d) => d.verseCount === 1)).toBe(true);
  });

  it('computes progress, active day, and pages-per-day conversion accurately', () => {
    expect(calculateDaysFromPagesPerDay(20, 2)).toBe(10);
    expect(calculateDaysFromPagesPerDay(604, 20)).toBe(31);

    const plan = buildStudyPlan(uthmani, meta, {
      goal: 'review',
      scopeType: 'juz_range',
      startJuz: 29,
      endJuz: 30,
      totalDays: 10,
    });

    expect(getActiveDayForPlan(plan)?.dayNumber).toBe(1);
    plan.days[0].completedAt = new Date().toISOString();
    plan.days[1].completedAt = new Date().toISOString();

    const prog = getPlanProgress(plan);
    expect(prog.completedDays).toBe(2);
    expect(prog.percent).toBe(20);
    expect(prog.remainingDays).toBe(8);
    expect(getActiveDayForPlan(plan)?.dayNumber).toBe(3);
  });
});
