/**
 * Verbatim Tanzil Quran Data Compiler
 *
 * Parses the official untouched Tanzil XML files:
 *   - data-sources/tanzil/quran-uthmani.xml (Tanzil Quran Text - Uthmani, Version 1.1)
 *   - data-sources/tanzil/quran-simple-clean.xml (Search index only; never displayed as Mushaf text)
 *   - data-sources/tanzil/quran-data.xml (Official Tanzil structural metadata)
 *
 * STRICT RULE:
 *   Every Quranic verse string is extracted verbatim from Tanzil XML without
 *   any paraphrasing, rewriting, normalization, or modification.
 *   Copyright (C) 2007-2026 Tanzil Project — Creative Commons Attribution 3.0.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const rawDir = path.join(rootDir, 'data-sources', 'tanzil');
const outDir = path.join(rootDir, 'public', 'data');

fs.mkdirSync(outDir, { recursive: true });

function sha256(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

function unescapeXmlAttr(str) {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function parseAttributes(attrString) {
  const attrs = {};
  const attrRegex = /(\w+)="([^"]*)"/g;
  let match;
  while ((match = attrRegex.exec(attrString)) !== null) {
    attrs[match[1]] = unescapeXmlAttr(match[2]);
  }
  return attrs;
}

function parseQuranTextXml(xmlContent) {
  const surahs = [];
  const suraRegex = /<sura\s+([^>]+)>([\s\S]*?)<\/sura>/g;
  let suraMatch;
  while ((suraMatch = suraRegex.exec(xmlContent)) !== null) {
    const suraAttrs = parseAttributes(suraMatch[1]);
    const suraNumber = Number(suraAttrs.index);
    const body = suraMatch[2];
    const ayahs = [];
    let bismillah = null;

    const ayaRegex = /<aya\s+([^>]+?)\s*\/>/g;
    let ayaMatch;
    while ((ayaMatch = ayaRegex.exec(body)) !== null) {
      const ayaAttrs = parseAttributes(ayaMatch[1]);
      if (ayaAttrs.bismillah && !bismillah) {
        bismillah = ayaAttrs.bismillah;
      }
      ayahs.push({
        number: Number(ayaAttrs.index),
        text: ayaAttrs.text, // Verbatim Tanzil text
      });
    }

    surahs.push({
      number: suraNumber,
      name: suraAttrs.name,
      bismillah,
      ayahs,
    });
  }
  return surahs;
}

function parseMetadataXml(xmlContent) {
  const extractSection = (tagName) => {
    const regex = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`);
    const match = regex.exec(xmlContent);
    return match ? match[1] : '';
  };

  const parseSelfClosing = (section, tagName) => {
    const list = [];
    const regex = new RegExp(`<${tagName}\\s+([^>]+?)\\s*\\/>`, 'g');
    let m;
    while ((m = regex.exec(section)) !== null) {
      list.push(parseAttributes(m[1]));
    }
    return list;
  };

  const suras = parseSelfClosing(extractSection('suras'), 'sura').map((s) => ({
    number: Number(s.index),
    ayahCount: Number(s.ayas),
    startGlobalIndex: Number(s.start),
    nameArabic: s.name,
    nameTransliteration: s.tname,
    nameEnglish: s.ename,
    revelationType: s.type === 'Medinan' ? 'Medinan' : 'Meccan',
    revelationOrder: Number(s.order),
    rukus: Number(s.rukus),
  }));

  const juzs = parseSelfClosing(extractSection('juzs'), 'juz').map((j) => ({
    index: Number(j.index),
    startSurah: Number(j.sura),
    startAyah: Number(j.aya),
  }));

  const pages = parseSelfClosing(extractSection('pages'), 'page').map((p) => ({
    index: Number(p.index),
    startSurah: Number(p.sura),
    startAyah: Number(p.aya),
  }));

  const sajdas = parseSelfClosing(extractSection('sajdas'), 'sajda').map((sj) => ({
    index: Number(sj.index),
    surah: Number(sj.sura),
    ayah: Number(sj.aya),
    type: sj.type,
  }));

  return { suras, juzs, pages, sajdas };
}

function buildVerseLocatorLookup(markers, suras) {
  // Given start markers (juz or page), compute end coordinates for each marker
  const suraAyahCounts = new Map(suras.map((s) => [s.number, s.ayahCount]));
  const enriched = markers.map((marker, idx) => {
    const next = markers[idx + 1];
    let endSurah;
    let endAyah;
    if (!next) {
      endSurah = 114;
      endAyah = suraAyahCounts.get(114);
    } else if (next.startAyah > 1) {
      endSurah = next.startSurah;
      endAyah = next.startAyah - 1;
    } else {
      endSurah = next.startSurah - 1;
      endAyah = suraAyahCounts.get(endSurah);
    }
    return {
      ...marker,
      endSurah,
      endAyah,
    };
  });
  return enriched;
}

function main() {
  const uthmaniXmlPath = path.join(rawDir, 'quran-uthmani.xml');
  const simpleCleanXmlPath = path.join(rawDir, 'quran-simple-clean.xml');
  const metaXmlPath = path.join(rawDir, 'quran-data.xml');

  const uthmaniXml = fs.readFileSync(uthmaniXmlPath, 'utf8');
  const simpleCleanXml = fs.readFileSync(simpleCleanXmlPath, 'utf8');
  const metaXml = fs.readFileSync(metaXmlPath, 'utf8');

  const uthmaniSurahs = parseQuranTextXml(uthmaniXml);
  const simpleCleanSurahs = parseQuranTextXml(simpleCleanXml);
  const metadata = parseMetadataXml(metaXml);

  if (uthmaniSurahs.length !== 114 || metadata.suras.length !== 114) {
    throw new Error(`Expected 114 surahs, got uthmani=${uthmaniSurahs.length}, meta=${metadata.suras.length}`);
  }

  let totalAyahs = 0;
  let globalAyahCounter = 0;

  const juzRanges = buildVerseLocatorLookup(metadata.juzs, metadata.suras);
  const pageRanges = buildVerseLocatorLookup(metadata.pages, metadata.suras);

  function findIndexInRanges(ranges, surahNum, ayahNum) {
    // Binary search since ranges are sorted by (startSurah, startAyah)
    let lo = 0;
    let hi = ranges.length - 1;
    let best = ranges[0].index;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const r = ranges[mid];
      if (r.startSurah < surahNum || (r.startSurah === surahNum && r.startAyah <= ayahNum)) {
        best = r.index;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return best;
  }

  const sajdahSet = new Map(metadata.sajdas.map((s) => [`${s.surah}:${s.ayah}`, s.type]));

  const compiledSurahs = uthmaniSurahs.map((sura, sIdx) => {
    const meta = metadata.suras[sIdx];
    const simpleSura = simpleCleanSurahs[sIdx];
    if (meta.number !== sura.number) {
      throw new Error(`Surah index mismatch at ${sIdx}`);
    }
    if (sura.ayahs.length !== meta.ayahCount) {
      throw new Error(`Ayah count mismatch for surah ${sura.number}: ${sura.ayahs.length} vs ${meta.ayahCount}`);
    }

    const juzSet = new Set();
    const verses = sura.ayahs.map((ayah, aIdx) => {
      globalAyahCounter += 1;
      totalAyahs += 1;
      const juz = findIndexInRanges(juzRanges, sura.number, ayah.number);
      const page = findIndexInRanges(pageRanges, sura.number, ayah.number);
      juzSet.add(juz);
      const sajdah = sajdahSet.get(`${sura.number}:${ayah.number}`) ?? null;
      return {
        number: ayah.number,
        globalNumber: globalAyahCounter,
        text: ayah.text, // Verbatim untouched Tanzil Uthmani text
        juz,
        page,
        ...(sajdah ? { sajdah } : {}),
      };
    });

    const searchVerses = simpleSura.ayahs.map((a) => a.text);

    return {
      meta: {
        ...meta,
        bismillah: sura.bismillah,
        juzNumbers: Array.from(juzSet).sort((a, b) => a - b),
      },
      uthmani: {
        number: sura.number,
        bismillah: sura.bismillah,
        verses,
      },
      search: {
        number: sura.number,
        verses: searchVerses,
      },
    };
  });

  if (totalAyahs !== 6236) {
    throw new Error(`Expected 6236 total ayahs, got ${totalAyahs}`);
  }

  // Compute canonical digest of all 6236 verbatim Uthmani verses for runtime/test integrity verification
  const canonicalTextPayload = compiledSurahs
    .flatMap((s) => s.uthmani.verses.map((v) => `${s.uthmani.number}:${v.number}|${v.text}`))
    .join('\n');

  const sourceInfo = {
    sourceName: 'Tanzil Project',
    sourceUrl: 'https://tanzil.net',
    updatesUrl: 'https://tanzil.net/updates/',
    edition: 'Tanzil Quran Text (Uthmani, Version 1.1)',
    editionId: 'tanzil-uthmani-v1.1',
    license: 'Creative Commons Attribution 3.0 Unported (CC BY 3.0)',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
    copyright: 'Copyright (C) 2007-2026 Tanzil Project',
    termsSummary:
      'Verbatim untouched copy of the Tanzil Uthmani Quran text. Changing the Quranic text is strictly prohibited.',
    totalSurahs: 114,
    totalVerses: totalAyahs,
    rawXmlSha256: sha256(uthmaniXml),
    canonicalVersesSha256: sha256(canonicalTextPayload),
    compiledAt: new Date().toISOString(),
  };

  // Output 1: Metadata (lightweight, loaded immediately on app boot)
  const metaOutput = {
    source: sourceInfo,
    surahs: compiledSurahs.map((s) => s.meta),
    juzs: juzRanges,
    sajdas: metadata.sajdas,
  };
  fs.writeFileSync(path.join(outDir, 'quran-meta.json'), JSON.stringify(metaOutput), 'utf8');

  // Output 2: Full verbatim Uthmani text
  const uthmaniOutput = {
    source: sourceInfo,
    surahs: compiledSurahs.map((s) => s.uthmani),
  };
  fs.writeFileSync(path.join(outDir, 'quran-uthmani.json'), JSON.stringify(uthmaniOutput), 'utf8');

  // Output 3: Diacritic-free Tanzil Simple-Clean search index (ONLY for search matching, never rendered as display text)
  const searchOutput = {
    source: {
      sourceName: 'Tanzil Project',
      sourceUrl: 'https://tanzil.net',
      edition: 'Tanzil Quran Text (Simple Clean, Version 1.1) — Search Index Only',
      license: 'Creative Commons Attribution 3.0 Unported (CC BY 3.0)',
      copyright: 'Copyright (C) 2007-2026 Tanzil Project',
    },
    surahs: compiledSurahs.map((s) => s.search),
  };
  fs.writeFileSync(path.join(outDir, 'quran-search.json'), JSON.stringify(searchOutput), 'utf8');

  console.log('✓ Compiled verified Tanzil Quran dataset successfully:');
  console.log(`  - Surahs: ${sourceInfo.totalSurahs}`);
  console.log(`  - Verses: ${sourceInfo.totalVerses}`);
  console.log(`  - Raw XML SHA-256: ${sourceInfo.rawXmlSha256}`);
  console.log(`  - Canonical Verses SHA-256: ${sourceInfo.canonicalVersesSha256}`);
}

main();
