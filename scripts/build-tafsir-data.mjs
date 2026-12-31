/**
 * Verified Tafsir Al-Muyassar Compiler
 *
 * Compiles the official King Fahd Quran Printing Complex Tafsir Al-Muyassar
 * (from data-sources/tafsir/ar-muyassar-raw.json via AlQuran.cloud ar.muyassar)
 * into public/data/quran-tafsir-muyassar.json for instant offline use in
 * both WIRD.exe and the Mobile PWA.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const rawPath = path.join(rootDir, 'data-sources', 'tafsir', 'ar-muyassar-raw.json');
const metaPath = path.join(rootDir, 'public', 'data', 'quran-meta.json');
const outPath = path.join(rootDir, 'public', 'data', 'quran-tafsir-muyassar.json');

function sha256(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

function main() {
  const rawStr = fs.readFileSync(rawPath, 'utf8');
  const raw = JSON.parse(rawStr);
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

  const rawSurahs = raw?.data?.surahs;
  if (!Array.isArray(rawSurahs) || rawSurahs.length !== 114) {
    throw new Error(`Expected 114 surahs in Tafsir Al-Muyassar, got ${rawSurahs?.length}`);
  }

  let totalVerses = 0;
  const surahs = rawSurahs.map((s, idx) => {
    const expectedCount = meta.surahs[idx].ayahCount;
    if (s.number !== idx + 1) {
      throw new Error(`Surah number mismatch at index ${idx}: got ${s.number}`);
    }
    if (!Array.isArray(s.ayahs) || s.ayahs.length !== expectedCount) {
      throw new Error(`Surah ${s.number} ayah count mismatch: ${s.ayahs?.length} vs ${expectedCount}`);
    }
    const verses = s.ayahs.map((a, aIdx) => {
      if (a.numberInSurah !== aIdx + 1) {
        throw new Error(`Out-of-order ayah at ${s.number}:${aIdx + 1}`);
      }
      totalVerses += 1;
      return String(a.text ?? '').trim();
    });
    return {
      number: s.number,
      verses,
    };
  });

  if (totalVerses !== 6236) {
    throw new Error(`Expected 6236 tafsir entries, got ${totalVerses}`);
  }

  const output = {
    source: {
      id: 'ar.muyassar',
      nameArabic: 'التفسير الميسّر',
      publisherArabic: 'مجمع الملك فهد لطباعة المصحف الشريف',
      sourceName: 'AlQuran.cloud (ar.muyassar)',
      sourceUrl: 'https://alquran.cloud',
      totalSurahs: 114,
      totalVerses,
      rawSha256: sha256(rawStr),
      compiledAt: new Date().toISOString(),
    },
    surahs,
  };

  fs.writeFileSync(outPath, JSON.stringify(output), 'utf8');
  console.log('✓ Compiled verified Tafsir Al-Muyassar dataset successfully:');
  console.log(`  - Surahs: ${output.source.totalSurahs}, Verses: ${output.source.totalVerses}`);
  console.log(`  - Output size: ${fs.statSync(outPath).size} bytes`);
}

main();
