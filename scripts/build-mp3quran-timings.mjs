/**
 * Official MP3Quran.net Ayah-Timing Compiler for:
 *  - Sheikh Badr Al-Turki (read=254) -> public/data/badr-turki-timings.json
 *  - Sheikh Ahmad Talib bin Hameed (read=137) -> public/data/ahmad-talib-timings.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const metaPath = path.join(rootDir, 'public', 'data', 'quran-meta.json');

const TARGETS = [
  {
    reciterId: 'badr_turki',
    readId: 254,
    nameArabic: 'الشيخ بدر التركي',
    audioBaseUrl: 'https://cdn.mp3quran.net/audio/badr-turki/r1',
    outFile: 'badr-turki-timings.json',
  },
  {
    reciterId: 'ahmad_talib',
    readId: 137,
    nameArabic: 'الشيخ أحمد بن طالب بن حميد',
    audioBaseUrl: 'https://cdn.mp3quran.net/audio/ahmad-humaid/r1',
    outFile: 'ahmad-talib-timings.json',
  },
];

async function fetchSurahTiming(readId, surahNum, retries = 4) {
  const url = `https://www.mp3quran.net/api/v3/ayat_timing?surah=${surahNum}&read=${readId}`;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url);
      if (res.status === 404) return [];
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!Array.isArray(json)) return [];
      return json;
    } catch (err) {
      if (attempt === retries) return [];
      await new Promise((r) => setTimeout(r, attempt * 600));
    }
  }
  return [];
}

async function compileTarget(meta, target) {
  const surahTimings = new Array(114);
  let nextSurah = 1;
  let totalTimedAyahs = 0;
  let totalTimedSurahs = 0;

  async function worker() {
    while (nextSurah <= 114) {
      const s = nextSurah++;
      const expectedAyahs = meta.surahs[s - 1].ayahCount;
      const rows = await fetchSurahTiming(target.readId, s);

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
      let surahHasAny = false;
      for (let a = 1; a <= expectedAyahs; a++) {
        const pair = byAyah.get(a) ?? null;
        if (pair) {
          totalTimedAyahs += 1;
          surahHasAny = true;
        }
        list.push(pair);
      }
      if (surahHasAny) totalTimedSurahs += 1;
      surahTimings[s - 1] = list;
    }
  }

  await Promise.all(Array.from({ length: 8 }, worker));

  const outPath = path.join(rootDir, 'public', 'data', target.outFile);
  const output = {
    source: {
      reciterId: target.reciterId,
      mp3quranReadId: target.readId,
      reciterNameArabic: target.nameArabic,
      sourceName: 'MP3Quran.net (ayat_timing v3)',
      sourceUrl: 'https://mp3quran.net',
      audioBaseUrl: target.audioBaseUrl,
      totalSurahs: totalTimedSurahs,
      totalTimedAyahs,
      compiledAt: new Date().toISOString(),
    },
    surahs: surahTimings,
  };

  fs.writeFileSync(outPath, JSON.stringify(output), 'utf8');
  console.log(
    `✓ ${target.nameArabic}: ${totalTimedSurahs}/114 surahs, ${totalTimedAyahs}/6236 ayahs (${fs.statSync(outPath).size} bytes)`
  );
}

async function main() {
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  for (const t of TARGETS) {
    await compileTarget(meta, t);
  }

  // Verify HTTP 200 on all 4 new reciters' audio URLs
  const urls = [
    'https://cdn.mp3quran.net/audio/badr-turki/r1/001.mp3',
    'https://cdn.mp3quran.net/audio/badr-turki/r1/078.mp3',
    'https://cdn.mp3quran.net/audio/ahmad-humaid/r1/001.mp3',
    'https://cdn.mp3quran.net/audio/ahmad-humaid/r1/078.mp3',
    'https://everyayah.com/data/Muhammad_Ayyoub_128kbps/001001.mp3',
    'https://everyayah.com/data/Muhammad_Ayyoub_128kbps/078001.mp3',
    'https://everyayah.com/data/Ali_Jaber_64kbps/001001.mp3',
    'https://everyayah.com/data/Ali_Jaber_64kbps/078001.mp3',
  ];
  for (const u of urls) {
    const r = await fetch(u, { method: 'HEAD' });
    console.log(`  HEAD ${r.status} (${r.headers.get('accept-ranges')}) ${u}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
