import type { TajweedWordToken } from '../components/QuranVerseText';
import { toArabicDigits } from './quranService';

export interface DetailedTajweedRule {
  ruleClass: string;
  nameArabic: string;
  shortCategory: string;
  cssClass: string;
  cssColorVar: string;
  explanationArabic: string;
  /** Priority for highlighting the most significant Tajweed rule in a word (higher = more prominent) */
  priority: number;
  /** Optional minimum expected speech duration (ms) for timing-sensitive Madd/Ghunnah assistive alerts */
  minTimingMs?: number;
}

export const TAJWEED_RULES_DETAILED: Record<string, DetailedTajweedRule> = {
  madda_necessary: {
    ruleClass: 'madda_necessary',
    nameArabic: 'مد لازم (٦ حركات)',
    shortCategory: 'المدود',
    cssClass: 'tj-madd-necessary',
    cssColorVar: 'var(--tj-madd-necessary)',
    explanationArabic: 'يُمد لزوماً مقدار ٦ حركات لوقوع سكون أصلي أو حرف مشدّد بعد حرف المد.',
    priority: 10,
    minTimingMs: 780,
  },
  madda_obligatory: {
    ruleClass: 'madda_obligatory',
    nameArabic: 'مد واجب متصل (٤–٥ حركات)',
    shortCategory: 'المدود',
    cssClass: 'tj-madd-long',
    cssColorVar: 'var(--tj-madd-long)',
    explanationArabic: 'يُمد وجوباً ٤ إلى ٥ حركات لالتقاء حرف المد والهمزة في كلمة واحدة.',
    priority: 9,
    minTimingMs: 560,
  },
  madda_permissible: {
    ruleClass: 'madda_permissible',
    nameArabic: 'مد جائز (٢–٤–٦ حركات)',
    shortCategory: 'المدود',
    cssClass: 'tj-madd-long',
    cssColorVar: 'var(--tj-madd-long)',
    explanationArabic: 'مد منفصل أو عارض للسكون؛ يُمد ٤–٥ حركات في المنفصل (بطريق الشاطبية) و٢ أو ٤ أو ٦ عند الوقف.',
    priority: 7,
    minTimingMs: 460,
  },
  iqlab: {
    ruleClass: 'iqlab',
    nameArabic: 'إقلاب (غنة حركتين)',
    shortCategory: 'أحكام النون والتنوين',
    cssClass: 'tj-iqlab',
    cssColorVar: 'var(--tj-iqlab)',
    explanationArabic: 'قلب النون الساكنة أو التنوين ميماً مخفاة عند حرف الباء مع غنة مقدارها حركتان.',
    priority: 9,
    minTimingMs: 280,
  },
  idgham_ghunnah: {
    ruleClass: 'idgham_ghunnah',
    nameArabic: 'إدغام بغنة (حركتان)',
    shortCategory: 'أحكام النون والتنوين',
    cssClass: 'tj-idgham-ghunnah',
    cssColorVar: 'var(--tj-idgham-ghunnah)',
    explanationArabic: 'إدخال النون الساكنة أو التنوين في حروف (ينمو) مع غنة ظاهرة مقدارها حركتان.',
    priority: 8,
    minTimingMs: 280,
  },
  idgham_shafawi: {
    ruleClass: 'idgham_shafawi',
    nameArabic: 'إدغام شفوي بغنة',
    shortCategory: 'أحكام الميم الساكنة',
    cssClass: 'tj-idgham-ghunnah',
    cssColorVar: 'var(--tj-idgham-ghunnah)',
    explanationArabic: 'إدغام الميم الساكنة في الميم المتحركة بعدها مع إظهار الغنة حركتين.',
    priority: 8,
    minTimingMs: 280,
  },
  ikhafa: {
    ruleClass: 'ikhafa',
    nameArabic: 'إخفاء حقيقي (بغنة حركتين)',
    shortCategory: 'أحكام النون والتنوين',
    cssClass: 'tj-ikhafa',
    cssColorVar: 'var(--tj-ikhafa)',
    explanationArabic: 'نطق النون الساكنة أو التنوين بحالة وسط بين الإظهار والإدغام مع غنة حركتين.',
    priority: 8,
    minTimingMs: 260,
  },
  ikhafa_shafawi: {
    ruleClass: 'ikhafa_shafawi',
    nameArabic: 'إخفاء شفوي (بغنة حركتين)',
    shortCategory: 'أحكام الميم الساكنة',
    cssClass: 'tj-ikhafa',
    cssColorVar: 'var(--tj-ikhafa)',
    explanationArabic: 'إخفاء الميم الساكنة عند ملاقاتها لحرف الباء مع إبقاء غنة حركتين.',
    priority: 8,
    minTimingMs: 260,
  },
  qalaqah: {
    ruleClass: 'qalaqah',
    nameArabic: 'قلقلة (قطب جد)',
    shortCategory: 'صفات الحروف',
    cssClass: 'tj-qalaqah',
    cssColorVar: 'var(--tj-qalaqah)',
    explanationArabic: 'اهتزاز خفيف لصوت حرف القلقلة الساكن (ق، ط، ب، ج، د) حتى يُسمع له نبرة واضحة دون تحريكه.',
    priority: 8,
  },
  ghunnah: {
    ruleClass: 'ghunnah',
    nameArabic: 'غنة مشدّدة (حركتان)',
    shortCategory: 'الغنة',
    cssClass: 'tj-ghunnah',
    cssColorVar: 'var(--tj-ghunnah)',
    explanationArabic: 'إخراج صوت الغنة من الخيشوم في النون والميم المشدّدتين بمقدار حركتين كاملتين.',
    priority: 7,
    minTimingMs: 260,
  },
  idgham_wo_ghunnah: {
    ruleClass: 'idgham_wo_ghunnah',
    nameArabic: 'إدغام بلا غنة (ل / ر)',
    shortCategory: 'أحكام النون والتنوين',
    cssClass: 'tj-silent',
    cssColorVar: 'var(--tj-silent)',
    explanationArabic: 'إدغام كامل للنون الساكنة أو التنوين في اللام أو الراء دون غنة.',
    priority: 6,
  },
  idgham_mutajanisayn: {
    ruleClass: 'idgham_mutajanisayn',
    nameArabic: 'إدغام متجانسين',
    shortCategory: 'الإدغام',
    cssClass: 'tj-silent',
    cssColorVar: 'var(--tj-silent)',
    explanationArabic: 'إدغام الحرف الأول الساكن في الثاني المتجانس معه مخرجاً.',
    priority: 6,
  },
  idgham_mutaqaribayn: {
    ruleClass: 'idgham_mutaqaribayn',
    nameArabic: 'إدغام متقاربين',
    shortCategory: 'الإدغام',
    cssClass: 'tj-silent',
    cssColorVar: 'var(--tj-silent)',
    explanationArabic: 'إدغام الحرف الساكن في الحرف المتقارب معه في المخرج والصفة.',
    priority: 6,
  },
  madda_normal: {
    ruleClass: 'madda_normal',
    nameArabic: 'مد طبيعي (حركتان)',
    shortCategory: 'المدود',
    cssClass: 'tj-madd-normal',
    cssColorVar: 'var(--tj-madd-normal)',
    explanationArabic: 'مدّ طبيعي مقداره حركتان دون زيادة أو نقصان.',
    priority: 4,
  },
  laam_shamsiyah: {
    ruleClass: 'laam_shamsiyah',
    nameArabic: 'لام شمسية مدغمة',
    shortCategory: 'اللامات السواكن',
    cssClass: 'tj-silent',
    cssColorVar: 'var(--tj-silent)',
    explanationArabic: 'تُدغم اللام الشمسية في الحرف المشدّد بعدها ولا يُنطق بها.',
    priority: 3,
  },
  ham_wasl: {
    ruleClass: 'ham_wasl',
    nameArabic: 'همزة وصل',
    shortCategory: 'الوصل والوقف',
    cssClass: 'tj-silent',
    cssColorVar: 'var(--tj-silent)',
    explanationArabic: 'تسقط همزة الوصل نطقاً عند وصل الكلام وتثبت عند الابتداء بها فقط.',
    priority: 2,
  },
  slnt: {
    ruleClass: 'slnt',
    nameArabic: 'حرف صامت لا يُنطق',
    shortCategory: 'الرسم العثماني',
    cssClass: 'tj-silent',
    cssColorVar: 'var(--tj-silent)',
    explanationArabic: 'حرف مكتوب في الرسم العثماني لا يُلفظ عند القراءة.',
    priority: 2,
  },
};

export interface WordTajweedOccurrence {
  rule: DetailedTajweedRule;
  matchedLetters: string;
}

/**
 * Extracts all verified Tajweed rules present inside a single Quran word token
 * (always sorted from highest-priority rule to lowest).
 */
export function extractWordTajweedRules(token: TajweedWordToken): WordTajweedOccurrence[] {
  const byClass = new Map<string, { rule: DetailedTajweedRule; parts: string[] }>();

  for (const seg of token.segments) {
    if (!seg.ruleClass) continue;
    const rule = TAJWEED_RULES_DETAILED[seg.ruleClass];
    if (!rule) continue;
    const existing = byClass.get(seg.ruleClass);
    if (existing) {
      existing.parts.push(seg.text);
    } else {
      byClass.set(seg.ruleClass, { rule, parts: [seg.text] });
    }
  }

  return Array.from(byClass.values())
    .map((entry) => ({
      rule: entry.rule,
      matchedLetters: entry.parts.join(''),
    }))
    .sort((a, b) => b.rule.priority - a.rule.priority);
}

export type TajweedIssueSource =
  | 'timing_assist' // Automated pacing alert (e.g., rushed Madd/Ghunnah)
  | 'word_mistake' // Word was skipped, hinted, or stumbled on during recitation
  | 'self_logged'; // User explicitly tapped a Tajweed rule to log a mistake

export interface TajweedMistakeRecord {
  id: string;
  surahNumber: number;
  verseNumber: number;
  globalWordIndex: number;
  wordPlain: string;
  wbwAudioIndex: number | null;
  ruleClass: string;
  ruleNameArabic: string;
  cssColorVar: string;
  explanationArabic: string;
  matchedLetters: string;
  source: TajweedIssueSource;
  reasonArabic: string;
}

/**
 * Checks whether a single word with a timing-sensitive Madd/Ghunnah rule was passed
 * significantly faster than expected during live voice recitation.
 *
 * Guard: ignores durationMs < 45ms (which occurs when ASR delivers a multi-word chunk at once)
 * so this assistive signal never spams false positives!
 */
export function detectTimingTajweedSlip(
  token: TajweedWordToken,
  durationMs: number
): WordTajweedOccurrence | null {
  if (durationMs < 45 || durationMs > 2000) return null;
  const rules = extractWordTajweedRules(token);
  for (const occ of rules) {
    if (occ.rule.minTimingMs && durationMs < occ.rule.minTimingMs) {
      return occ;
    }
  }
  return null;
}

/**
 * Returns the primary high-priority Tajweed rule(s) (excluding trivial silent marks unless
 * no other rules exist) on a word that was missed/stumbled during recitation.
 */
export function extractPrimaryTajweedRulesForMistake(
  token: TajweedWordToken
): WordTajweedOccurrence[] {
  const all = extractWordTajweedRules(token);
  if (all.length === 0) return [];
  const major = all.filter((o) => o.rule.priority >= 6);
  return major.length > 0 ? major.slice(0, 2) : all.slice(0, 1);
}

export interface GroupedTajweedSummary {
  ruleClass: string;
  ruleNameArabic: string;
  cssColorVar: string;
  explanationArabic: string;
  items: TajweedMistakeRecord[];
}

export function groupTajweedMistakesByRule(
  records: TajweedMistakeRecord[]
): GroupedTajweedSummary[] {
  const map = new Map<string, GroupedTajweedSummary>();
  for (const rec of records) {
    const existing = map.get(rec.ruleClass);
    if (existing) {
      existing.items.push(rec);
    } else {
      map.set(rec.ruleClass, {
        ruleClass: rec.ruleClass,
        ruleNameArabic: rec.ruleNameArabic,
        cssColorVar: rec.cssColorVar,
        explanationArabic: rec.explanationArabic,
        items: [rec],
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.items.length - a.items.length);
}

export function formatTajweedReportText(
  surahNameArabic: string,
  records: TajweedMistakeRecord[]
): string {
  const grouped = groupTajweedMistakesByRule(records);
  const lines = grouped.map((g) => {
    const places = g.items
      .map((i) => `آية ${toArabicDigits(i.verseNumber)} «${i.wordPlain}»`)
      .join('، ');
    return `- ${g.ruleNameArabic} (${toArabicDigits(g.items.length)}): ${places}`;
  });
  return `تقرير أخطاء التجويد — سورة ${surahNameArabic}\n${lines.join('\n')}`;
}
