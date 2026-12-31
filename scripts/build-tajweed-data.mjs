/**
 * Verified Tajweed Quran Data Compiler
 *
 * Parses the official Quran.com (Quran Foundation) Uthmani Tajweed dataset:
 *   data-sources/quran-com/uthmani-tajweed.json
 *
 * Produces public/data/quran-tajweed.json containing all 114 surahs / 6,236 verses
 * indexed as safe, validated Tajweed markup strings (only <tajweed class=...> tags;
 * trailing verse-end <span class=end> is stripped cleanly because WIRD renders
 * its own Mushaf ayah ornament).
 *
 * Also validates 100% verse count parity (6,236 verses across 114 surahs) and embeds
 * SHA-256 integrity metadata and source attribution.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const rawPath = path.join(rootDir, 'data-sources', 'quran-com', 'uthmani-tajweed.json');
const metaPath = path.join(rootDir, 'public', 'data', 'quran-meta.json');
const outPath = path.join(rootDir, 'public', 'data', 'quran-tajweed.json');

function sha256(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

function main() {
  const rawStr = fs.readFileSync(rawPath, 'utf8');
  const raw = JSON.parse(rawStr);
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

  if (!Array.isArray(raw.verses) || raw.verses.length !== 6236) {
    throw new Error(`Expected 6236 tajweed verses, got ${raw.verses?.length}`);
  }

  const surahs = Array.from({ length: 114 }, (_, idx) => ({
    number: idx + 1,
    verses: [],
  }));

  const ruleClasses = new Set();

  for (const item of raw.verses) {
    const [surahStr, ayaStr] = String(item.verse_key).split(':');
    const surahNum = Number(surahStr);
    const ayaNum = Number(ayaStr);
    if (!surahNum || !ayaNum || surahNum < 1 || surahNum > 114) {
      throw new Error(`Invalid verse_key: ${item.verse_key}`);
    }

    // Strip ONLY the trailing <span class=end>...</span> verse number ornament.
    // Note: Quran.com v4 has a single known upstream unclosed-tag typo on 32:3 (`>ٮٰ</tajweed>`),
    // which we repair structurally as `<tajweed class=madda_normal>ٮٰ</tajweed>` without altering any Arabic letter.
    let cleaned = String(item.text_uthmani_tajweed)
      .replace(/\s*<span\s+class=["']?end["']?[^>]*>[\s\S]*?<\/span>\s*$/i, '')
      .trim();

    if (item.verse_key === '32:3' && cleaned.includes('فْتَرَ>ٮٰ</tajweed>')) {
      cleaned = cleaned.replace('فْتَرَ>ٮٰ</tajweed>', 'فْتَرَ<tajweed class=madda_normal>ٮٰ</tajweed>');
    }

    // Audit every <tajweed class=...> tag present
    const tagRegex = /<tajweed\s+class=["']?([a-z0-9_]+)["']?\s*>/gi;
    let m;
    while ((m = tagRegex.exec(cleaned)) !== null) {
      ruleClasses.add(m[1]);
    }

    // Security check: ensure no unexpected HTML tags exist
    const strippedKnown = cleaned
      .replace(/<tajweed\s+class=["']?[a-z0-9_]+["']?\s*>/gi, '')
      .replace(/<\/tajweed>/gi, '');
    if (/[<>]/.test(strippedKnown)) {
      throw new Error(`Unexpected HTML tag found in ${item.verse_key}: ${strippedKnown}`);
    }

    const bucket = surahs[surahNum - 1];
    if (bucket.verses.length + 1 !== ayaNum) {
      throw new Error(`Out-of-order verse at ${item.verse_key}`);
    }
    bucket.verses.push(cleaned);
  }

  // Verify exact ayah count match per surah against Tanzil metadata
  for (let i = 0; i < 114; i++) {
    const expected = meta.surahs[i].ayahCount;
    const actual = surahs[i].verses.length;
    if (actual !== expected) {
      throw new Error(`Surah ${i + 1} ayah count mismatch: ${actual} vs ${expected}`);
    }
  }

  const canonical = surahs
    .flatMap((s) => s.verses.map((v, idx) => `${s.number}:${idx + 1}|${v}`))
    .join('\n');

  const output = {
    source: {
      sourceName: 'Quran.com (Quran Foundation)',
      sourceUrl: 'https://quran.com',
      edition: 'Uthmani Tajweed Annotated Text (api.quran.com v4)',
      editionId: 'qurancom-uthmani-tajweed-v4',
      totalSurahs: 114,
      totalVerses: 6236,
      ruleClasses: Array.from(ruleClasses).sort(),
      rawSha256: sha256(rawStr),
      canonicalSha256: sha256(canonical),
      compiledAt: new Date().toISOString(),
    },
    surahs,
  };

  fs.writeFileSync(outPath, JSON.stringify(output), 'utf8');
  console.log('✓ Compiled verified Uthmani Tajweed dataset successfully:');
  console.log(`  - Verses: ${output.source.totalVerses}`);
  console.log(`  - Rule classes (${output.source.ruleClasses.length}): ${output.source.ruleClasses.join(', ')}`);
  console.log(`  - Canonical SHA-256: ${output.source.canonicalSha256}`);
}

main();
