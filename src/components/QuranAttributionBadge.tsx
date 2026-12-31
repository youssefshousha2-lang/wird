import React, { useState } from 'react';
import { ShieldCheck, ExternalLink, X } from 'lucide-react';
import { useWird } from '../context/WirdContext';
import { toArabicDigits } from '../services/quranService';

export const QuranAttributionBadge: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { quranMeta } = useWird();
  const [open, setOpen] = useState(false);

  if (!quranMeta) return null;
  const { source } = quranMeta;

  return (
    <>
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-wird-border bg-wird-surfaceAlt/60 px-3.5 py-2 text-xs text-wird-muted ${
          compact ? '' : 'mt-6'
        }`}
      >
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-wird-emerald" />
          <span>
            النص القرآني الموثّق:{' '}
            <strong className="font-medium text-wird-text">
              مشروع تنزيل (Tanzil Project) — الرسم العثماني (الإصدار ١.١)
            </strong>
          </span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="font-medium text-wird-emerald hover:underline"
          >
            بيانات التوثيق والترخيص
          </button>
          <a
            href={source.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-wird-gold hover:underline"
          >
            <span>tanzil.net</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="توثيق النص القرآني"
        >
          <div className="wird-card max-h-[85vh] w-full max-w-lg overflow-y-auto p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-wird-emeraldSoft text-wird-emerald">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-wird-text">توثيق وسلامة النص القرآني</h3>
                  <p className="text-xs text-wird-muted">نسخة حرفية مطابقة غير معدّلة من مشروع تنزيل</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-wird-muted hover:bg-wird-surfaceAlt hover:text-wird-text"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="gold-hairline my-4" />

            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-wird-muted">المصدر</dt>
                <dd className="font-medium text-wird-text">{source.sourceName}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-wird-muted">الطبعة / الإصدار</dt>
                <dd className="font-medium text-wird-text" dir="ltr">
                  {source.edition}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-wird-muted">العدد الكلي</dt>
                <dd className="font-medium text-wird-text">
                  {toArabicDigits(source.totalSurahs)} سورة — {toArabicDigits(source.totalVerses)} آية
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-wird-muted">الترخيص</dt>
                <dd>
                  <a
                    href={source.licenseUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-wird-emerald hover:underline"
                    dir="ltr"
                  >
                    {source.license}
                  </a>
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-wird-muted">حقوق النشر</dt>
                <dd className="text-xs text-wird-text" dir="ltr">
                  {source.copyright}
                </dd>
              </div>
              <div className="rounded-xl bg-wird-surfaceAlt p-3">
                <p className="mb-1 text-xs font-medium text-wird-muted">بصمة التحقق (SHA-256 للنص العثماني):</p>
                <code className="block break-all text-[11px] text-wird-text" dir="ltr">
                  {source.canonicalVersesSha256}
                </code>
              </div>
              <p className="text-xs leading-relaxed text-wird-muted">
                يُعرض النص القرآني في تطبيق وِرد حرفياً كما ورد في ملفات مشروع تنزيل الرسمية دون أي تعديل أو إعادة صياغة
                أو توليد آلي. لمتابعة التحديثات الرسمية للنص يُرجى زيارة{' '}
                <a
                  href={source.updatesUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-wird-emerald underline"
                >
                  tanzil.net/updates
                </a>
                .
              </p>
            </dl>
          </div>
        </div>
      )}
    </>
  );
};
