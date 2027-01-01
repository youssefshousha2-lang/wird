import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { VERIFIED_MUTASHABIHAT_PAIRS } from '../data/mutashabihat';
import { buildSurahAudioUrl, buildVerseAudioUrl, getReciterById } from '../data/reciters';
import { getSurahMushafPages } from '../services/quranService';
import { computeWbwAudioIndices } from '../services/wordAudioService';
import type { QuranMetaDataset, QuranUthmaniDataset } from '../types/models';

const rootDir = path.resolve(__dirname, '..', '..');
const rawXmlPath = path.join(rootDir, 'data-sources', 'tanzil', 'quran-uthmani.xml');
const uthmaniJsonPath = path.join(rootDir, 'public', 'data', 'quran-uthmani.json');
const metaJsonPath = path.join(rootDir, 'public', 'data', 'quran-meta.json');

function sha256(str: string): string {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

function unescapeXml(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

describe('Verified Tanzil Quran Text Integrity', () => {
  const rawXml = fs.readFileSync(rawXmlPath, 'utf8');
  const uthmani = JSON.parse(fs.readFileSync(uthmaniJsonPath, 'utf8')) as QuranUthmaniDataset;
  const meta = JSON.parse(fs.readFileSync(metaJsonPath, 'utf8')) as QuranMetaDataset;

  it('contains exactly 114 surahs, 6,236 verses, 30 juzs, and 15 sajdas', () => {
    expect(meta.surahs).toHaveLength(114);
    expect(uthmani.surahs).toHaveLength(114);
    expect(meta.juzs).toHaveLength(30);
    expect(meta.sajdas).toHaveLength(15);

    const totalVerses = uthmani.surahs.reduce((sum, s) => sum + s.verses.length, 0);
    expect(totalVerses).toBe(6236);
  });

  it('preserves Tanzil copyright, edition, and SHA-256 checksums verbatim', () => {
    expect(uthmani.source.sourceName).toBe('Tanzil Project');
    expect(uthmani.source.sourceUrl).toBe('https://tanzil.net');
    expect(uthmani.source.license).toContain('Creative Commons Attribution 3.0');
    expect(uthmani.source.rawXmlSha256).toBe(sha256(rawXml));

    const canonical = uthmani.surahs
      .flatMap((s) => s.verses.map((v) => `${s.number}:${v.number}|${v.text}`))
      .join('\n');
    expect(uthmani.source.canonicalVersesSha256).toBe(sha256(canonical));
  });

  it('matches every single verse character-for-character against raw Tanzil XML (zero alteration)', () => {
    const suraRegex = /<sura\s+index="(\d+)"[^>]*>([\s\S]*?)<\/sura>/g;
    let suraMatch: RegExpExecArray | null;
    let checkedVerses = 0;

    while ((suraMatch = suraRegex.exec(rawXml)) !== null) {
      const surahNum = Number(suraMatch[1]);
      const compiledSurah = uthmani.surahs[surahNum - 1];
      expect(compiledSurah.number).toBe(surahNum);

      const ayaRegex = /<aya\s+index="(\d+)"\s+text="([^"]*)"/g;
      let ayaMatch: RegExpExecArray | null;
      while ((ayaMatch = ayaRegex.exec(suraMatch[2])) !== null) {
        const ayaNum = Number(ayaMatch[1]);
        const rawText = unescapeXml(ayaMatch[2]);
        const compiledVerse = compiledSurah.verses[ayaNum - 1];
        expect(compiledVerse.number).toBe(ayaNum);
        expect(compiledVerse.text).toBe(rawText);
        checkedVerses += 1;
      }
    }

    expect(checkedVerses).toBe(6236);
  });

  it('separates Bismillah properly for Al-Fatihah (ayah 1), At-Tawbah (none), and other surahs', () => {
    expect(uthmani.surahs[0].bismillah).toBeNull();
    expect(uthmani.surahs[0].verses[0].text).toContain('بِسْمِ');
    expect(uthmani.surahs[1].bismillah).toBeTruthy();
    expect(uthmani.surahs[1].verses[0].text).toBe('الٓمٓ');
    expect(uthmani.surahs[8].bismillah).toBeNull();
  });

  it('validates all Mutashabihat reference coordinates against real verses in Tanzil', () => {
    for (const pair of VERIFIED_MUTASHABIHAT_PAIRS) {
      const surahA = uthmani.surahs[pair.surahA - 1];
      const surahB = uthmani.surahs[pair.surahB - 1];
      expect(surahA).toBeDefined();
      expect(surahB).toBeDefined();
      expect(surahA.verses[pair.verseA - 1]).toBeDefined();
      expect(surahB.verses[pair.verseB - 1]).toBeDefined();
    }
  });

  it('validates compiled Uthmani Tajweed dataset parity (114 surahs, 6,236 verses, clean markup)', () => {
    const tajweedPath = path.join(rootDir, 'public', 'data', 'quran-tajweed.json');
    const tajweed = JSON.parse(fs.readFileSync(tajweedPath, 'utf8'));
    expect(tajweed.surahs).toHaveLength(114);
    const total = tajweed.surahs.reduce((sum: number, s: { verses: string[] }) => sum + s.verses.length, 0);
    expect(total).toBe(6236);
    expect(tajweed.source.ruleClasses.length).toBeGreaterThanOrEqual(15);

    for (let i = 0; i < 114; i++) {
      expect(tajweed.surahs[i].verses).toHaveLength(meta.surahs[i].ayahCount);
      for (const verseMarkup of tajweed.surahs[i].verses as string[]) {
        const plain = verseMarkup
          .replace(/<tajweed\s+class=["']?[a-z0-9_]+["']?\s*>/gi, '')
          .replace(/<\/tajweed>/gi, '');
        expect(plain).not.toMatch(/[<>]/);
      }
    }
  });

  it('groups Surah Al-Mulk (67) into exact Madani Mushaf pages (562, 563, 564)', () => {
    const pages = getSurahMushafPages(uthmani, 67);
    expect(pages).toEqual([
      { page: 562, surahNumber: 67, startVerse: 1, endVerse: 12, verseCount: 12 },
      { page: 563, surahNumber: 67, startVerse: 13, endVerse: 26, verseCount: 14 },
      { page: 564, surahNumber: 67, startVerse: 27, endVerse: 30, verseCount: 4 },
    ]);
  });

  it('validates offline Tafsir Al-Muyassar parity (114 surahs, 6,236 non-empty entries)', () => {
    const tafsirPath = path.join(rootDir, 'public', 'data', 'quran-tafsir-muyassar.json');
    const tafsir = JSON.parse(fs.readFileSync(tafsirPath, 'utf8'));
    expect(tafsir.surahs).toHaveLength(114);
    let total = 0;
    for (let i = 0; i < 114; i++) {
      expect(tafsir.surahs[i].verses).toHaveLength(meta.surahs[i].ayahCount);
      for (const entry of tafsir.surahs[i].verses as string[]) {
        expect(entry.length).toBeGreaterThan(5);
        total += 1;
      }
    }
    expect(total).toBe(6236);
  });

  it('computes exact Quran.com WBW audio indices skipping standalone waqf marks (2:2, 2:5, 67:2)', () => {
    // 2:2 has standalone waqf marks at token 5 & 7 -> spoken words are 1,2,3,4,6,8,9
    expect(computeWbwAudioIndices(uthmani.surahs[1].verses[1].text)).toEqual([1, 2, 3, 4, 6, 8, 9]);
    // 2:5 has standalone waqf mark at token 6 -> spoken words are 1,2,3,4,5,7,8,9
    expect(computeWbwAudioIndices(uthmani.surahs[1].verses[4].text)).toEqual([1, 2, 3, 4, 5, 7, 8, 9]);
    // 67:2 has standalone waqf mark at token 9 -> spoken words are 1..8, 10, 11, 12
    expect(computeWbwAudioIndices(uthmani.surahs[66].verses[1].text)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12]);
  });

  it('validates Sheikh Ahmed Mohamed Amer millisecond ayah timings for all 6,236 verses', () => {
    const timingsPath = path.join(rootDir, 'public', 'data', 'ahmed-amer-timings.json');
    const timings = JSON.parse(fs.readFileSync(timingsPath, 'utf8'));
    expect(timings.surahs).toHaveLength(114);
    let timedCount = 0;
    for (let i = 0; i < 114; i++) {
      expect(timings.surahs[i]).toHaveLength(meta.surahs[i].ayahCount);
      for (const pair of timings.surahs[i] as Array<[number, number]>) {
        expect(Array.isArray(pair)).toBe(true);
        expect(pair[1]).toBeGreaterThan(pair[0]);
        timedCount += 1;
      }
    }
    expect(timedCount).toBe(6236);
  });

  it('validates Sheikh Muhammad Al-Luhaidan timings (6,236/6,236) and Yasser Al-Dosari / Al-Hudhaify ayah-by-ayah URLs', () => {
    const timingsPath = path.join(rootDir, 'public', 'data', 'muhammad-luhaidan-timings.json');
    const timings = JSON.parse(fs.readFileSync(timingsPath, 'utf8'));
    expect(timings.surahs).toHaveLength(114);
    let timedCount = 0;
    for (let i = 0; i < 114; i++) {
      expect(timings.surahs[i]).toHaveLength(meta.surahs[i].ayahCount);
      for (const pair of timings.surahs[i] as Array<[number, number]>) {
        expect(Array.isArray(pair)).toBe(true);
        expect(pair[1]).toBeGreaterThan(pair[0]);
        timedCount += 1;
      }
    }
    expect(timedCount).toBe(6236);

    expect(getReciterById('luhaidan').granularity).toBe('timed_surah');
    expect(buildSurahAudioUrl('luhaidan', 78)).toBe(
      'https://cdn.mp3quran.net/audio/muhammad-luhaidan/r1/078.mp3'
    );
    expect(getReciterById('yasser_dosari').granularity).toBe('ayah');
    expect(buildVerseAudioUrl('yasser_dosari', 78, 1)).toBe(
      'https://everyayah.com/data/Yasser_Ad-Dussary_128kbps/078001.mp3'
    );
    expect(getReciterById('hudhaify').granularity).toBe('ayah');
    expect(buildVerseAudioUrl('hudhaify', 67, 1)).toBe(
      'https://everyayah.com/data/Hudhaify_128kbps/067001.mp3'
    );
  });

  it('validates Sheikh Badr Al-Turki, Ahmad Talib (6,236/6,236 each), Muhammad Ayyub & Ali Jaber', () => {
    for (const file of ['badr-turki-timings.json', 'ahmad-talib-timings.json']) {
      const timingsPath = path.join(rootDir, 'public', 'data', file);
      const timings = JSON.parse(fs.readFileSync(timingsPath, 'utf8'));
      expect(timings.surahs).toHaveLength(114);
      let timedCount = 0;
      for (let i = 0; i < 114; i++) {
        expect(timings.surahs[i]).toHaveLength(meta.surahs[i].ayahCount);
        for (const pair of timings.surahs[i] as Array<[number, number]>) {
          expect(Array.isArray(pair)).toBe(true);
          expect(pair[1]).toBeGreaterThan(pair[0]);
          timedCount += 1;
        }
      }
      expect(timedCount).toBe(6236);
    }

    expect(buildSurahAudioUrl('badr_turki', 78)).toBe(
      'https://cdn.mp3quran.net/audio/badr-turki/r1/078.mp3'
    );
    expect(buildSurahAudioUrl('ahmad_talib', 78)).toBe(
      'https://cdn.mp3quran.net/audio/ahmad-humaid/r1/078.mp3'
    );
    expect(buildVerseAudioUrl('muhammad_ayyub', 78, 1)).toBe(
      'https://everyayah.com/data/Muhammad_Ayyoub_128kbps/078001.mp3'
    );
    expect(buildVerseAudioUrl('ali_jaber', 78, 1)).toBe(
      'https://everyayah.com/data/Ali_Jaber_64kbps/078001.mp3'
    );
  });
});
