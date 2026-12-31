import React, { useState } from 'react';
import { Info, Sparkles, X } from 'lucide-react';
import { useWird } from '../context/WirdContext';

export const TAJWEED_LEGEND_ITEMS = [
  { label: 'غنة (حركتان)', sample: 'نّ / مّ', cssVar: 'var(--tj-ghunnah)' },
  { label: 'إدغام بغنة', sample: 'مَن يَعمل', cssVar: 'var(--tj-idgham-ghunnah)' },
  { label: 'إخفاء حقيقي وشفوي', sample: 'مِن قَبل', cssVar: 'var(--tj-ikhafa)' },
  { label: 'إقلاب', sample: 'مِنۢ بَعد', cssVar: 'var(--tj-iqlab)' },
  { label: 'قلقلة', sample: 'ق ط ب ج د', cssVar: 'var(--tj-qalaqah)' },
  { label: 'مد طبيعي (حركتان)', sample: 'ـٰ', cssVar: 'var(--tj-madd-normal)' },
  { label: 'مد واجب / جائز (٤–٥)', sample: 'سَوَآءٌ', cssVar: 'var(--tj-madd-long)' },
  { label: 'مد لازم (٦ حركات)', sample: 'ٱلضَّآلِّينَ', cssVar: 'var(--tj-madd-necessary)' },
  { label: 'إدغام بلا غنة / حرف صامت', sample: 'ٱل / مِن رَّبّ', cssVar: 'var(--tj-silent)' },
];

export const TajweedControls: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { settings, updateSettings, tajweedLoading } = useWird();
  const [legendOpen, setLegendOpen] = useState(false);

  const toggle = () => {
    updateSettings({ tajweedMode: !settings.tajweedMode });
  };

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={toggle}
        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
          settings.tajweedMode
            ? 'border-wird-emerald bg-wird-emerald text-white shadow-sm'
            : 'border-wird-border bg-wird-surface text-wird-text hover:border-wird-emerald/60'
        }`}
        aria-pressed={settings.tajweedMode}
        title="تبديل إظهار ألوان أحكام التجويد"
      >
        <Sparkles className="h-3.5 w-3.5" />
        <span>
          {tajweedLoading
            ? 'جارٍ تحميل التجويد...'
            : settings.tajweedMode
            ? 'وضع التجويد: مفعّل'
            : 'وضع التجويد: عادي'}
        </span>
      </button>

      {settings.tajweedMode && !compact && (
        <button
          type="button"
          onClick={() => setLegendOpen((v) => !v)}
          className="inline-flex items-center gap-1 rounded-xl border border-wird-border bg-wird-surface px-2.5 py-1.5 text-xs font-medium text-wird-muted hover:border-wird-gold hover:text-wird-text"
        >
          <Info className="h-3.5 w-3.5 text-wird-gold" />
          <span>دليل الألوان</span>
        </button>
      )}

      {settings.tajweedMode && legendOpen && (
        <div className="mt-2 w-full rounded-xl border border-wird-border bg-wird-surfaceAlt/70 p-3.5">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-bold text-wird-text">
              دليل ألوان مصحف التجويد (٩ ألوان متفرّقة وواضحة لكل حكم)
            </span>
            <button
              type="button"
              onClick={() => setLegendOpen(false)}
              className="rounded p-0.5 text-wird-muted hover:text-wird-text"
              aria-label="إغلاق الدليل"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-3">
            {TAJWEED_LEGEND_ITEMS.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-2 rounded-lg bg-wird-surface px-2.5 py-1.5"
              >
                <span className="flex items-center gap-2 truncate">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full ring-1 ring-black/10"
                    style={{ backgroundColor: item.cssVar }}
                  />
                  <span className="truncate font-medium text-wird-text">{item.label}</span>
                </span>
                <span
                  className="quran-text shrink-0 text-sm font-bold leading-none"
                  style={{ color: item.cssVar }}
                >
                  {item.sample}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-wird-muted">
            تلميح: مرّر المؤشر على أي حرف ملوّن داخل الآية في أي صفحة أو بطاقة لمعرفة اسم الحكم التجويدي.
          </p>
        </div>
      )}
    </div>
  );
};
