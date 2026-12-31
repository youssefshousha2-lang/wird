/**
 * Official MP3Quran.net Ayah-Timing Compiler for Sheikh Ahmed Mohamed Amer (read=203)
 *
 * Fetches millisecond [startMs, endMs] timestamps for all 114 surahs from:
 *   https://www.mp3quran.net/api/v3/ayat_timing?surah={1..114}&read=203
 * and saves a compact offline lookup table to public/data/ahmed-amer-timings.json.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const metaPath = path.join(rootDir, 'public', 'data', 'quran-meta.json');
const outPath = path.join(rootDir, 'public', 'data', 'ahmed-amer-timings.json');

async function fetchSurahTiming(surahNum, retries = 4) {
  const url = `https://www.mp3quran.net/api/v3/ayat_timing?surah=${surahNum}&read=203`;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!Array.isArray(json)) throw new Error('Unexpected response format');
      return json;
    } catch (err) {
      if (attempt === retries) throw new Error(`Surah ${surahNum} failed: ${err.message}`);
      await new Promise((r) => setTimeout(r, attempt * 600));
    }
  }
}

async function main() {
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  const surahTimings = new Array(114);
  let nextSurah = 1;
  let totalTimedAyahs = 0;

  async function worker() {
    while (nextSurah <= 114) {
      const s = nextSurah++;
      const expectedAyahs = meta.surahs[s - 1].ayahCount;
      const rows = await fetchSurahTiming(s);

      // Build 1..expectedAyahs array of [startMs, endMs]
      const byAyah = new Map();
      for (const row of rows) {
        const a = Number(row.ayah);
        const start = Number(row.start_time);
        const end = Number(row.end_time);
        if (a >= 1 && a <= expectedAyahs && Number.isFinite(start) && Number.isFinite(end) && end > start) {
          byAyah.set(a, [Math.round(start), Math.round(end)]);
        }
      }

      const list = [];
      for (let a = 1; a <= expectedAyahs; a++) {
        const pair = byAyah.get(a) ?? null;
        if (pair) totalTimedAyahs += 1;
        list.push(pair);
      }

      surahTimings[s - 1] = list;
    }
  }

  await Promise.all(Array.from({ length: 8 }, worker));

  const output = {
    source: {
      reciterId: 'ahmed_amer',
      mp3quranReadId: 203,
      reciterNameArabic: 'الشيخ أحمد محمد عامر',
      sourceName: 'MP3Quran.net (ayat_timing v3)',
      sourceUrl: 'https://mp3quran.net',
      audioBaseUrl: 'https://cdn.mp3quran.net/audio/ahmad-amer/r1',
      totalSurahs: 114,
      totalTimedAyahs,
      compiledAt: new Date().toISOString(),
    },
    surahs: surahTimings,
  };

  fs.writeFileSync(outPath, JSON.stringify(output), 'utf8');
  console.log('✓ Compiled Sheikh Ahmed Mohamed Amer ayah timings successfully:');
  console.log(`  - Surahs: 114, Timed ayahs: ${totalTimedAyahs} / 6236`);
  console.log(`  - File size: ${fs.statSync(outPath).size} bytes`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
