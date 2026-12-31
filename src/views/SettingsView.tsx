import React, { useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Cloud,
  Database,
  Download,
  FlaskConical,
  Moon,
  RotateCcw,
  Sun,
  Monitor,
  Upload,
} from 'lucide-react';
import { useWird } from '../context/WirdContext';
import { PLAYBACK_SPEEDS, VERIFIED_RECITERS } from '../data/reciters';
import { COLOR_THEMES } from '../data/colorThemes';
import { getSupabaseEnvStatus } from '../repositories/SupabaseRepository';
import { getVerse } from '../services/quranService';
import { QuranVerseText } from '../components/QuranVerseText';
import { TAJWEED_LEGEND_ITEMS } from '../components/TajweedControls';
import { QuranAttributionBadge } from '../components/QuranAttributionBadge';
import type { BackupPayload, ThemePreference, UserSettings } from '../types/models';

export const SettingsView: React.FC = () => {
  const {
    user,
    settings,
    quranUthmani,
    updateUserProfile,
    updateSettings,
    exportDataBackup,
    importDataBackup,
    loadDemoData,
    resetAllData,
  } = useWird();

  const [nameInput, setNameInput] = useState(user?.name ?? '');
  const [goalInput, setGoalInput] = useState(user?.dailyGoalMinutes ?? 30);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const supabaseStatus = getSupabaseEnvStatus();
  // Use Al-Fatihah 1:7 for live typography + Tajweed preview (contains madd, silent letters, etc.)
  const sampleVerse = quranUthmani ? getVerse(quranUthmani, 1, 7) : undefined;

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateUserProfile({
      name: nameInput.trim() || 'حافظ القرآن',
      dailyGoalMinutes: Math.max(10, Math.min(120, Number(goalInput) || 30)),
    });
    notify('ok', 'تم حفظ الملف الشخصي والهدف اليومي تلقائياً.');
  };

  const handleExportBackup = async () => {
    const payload = await exportDataBackup();
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wird-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify('ok', 'تم تصدير النسخة الاحتياطية بنجاح.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      await importDataBackup(parsed);
      notify('ok', 'تمت استعادة النسخة الاحتياطية بنجاح.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'تعذّر قراءة ملف النسخة الاحتياطية.');
    } finally {
      e.target.value = '';
    }
  };

  const handleReminderToggle = async (enabled: boolean) => {
    if (enabled && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // graceful fallback
      }
    }
    await updateSettings({ reminderEnabled: enabled });
    notify('ok', enabled ? 'تم تفعيل تفضيل التذكير اليومي.' : 'تم إيقاف التذكير اليومي.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-wird-text">الإعدادات والنسخ الاحتياطي</h1>
        <p className="mt-0.5 text-xs text-wird-muted">
          تخصيص مدة الوِرد اليومي، القارئ المفضل، المظهر، والنسخ الاحتياطي لبياناتك المحلية
        </p>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border border-wird-emerald/30 bg-wird-emeraldSoft text-wird-emerald'
              : 'border border-wird-danger/30 bg-wird-dangerSoft text-wird-danger'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Profile & Daily Goal */}
      <form onSubmit={handleSaveProfile} className="wird-card space-y-4 p-5 sm:p-6">
        <h2 className="text-base font-bold text-wird-text">الهدف اليومي والملف الشخصي</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-xs">
            <span className="mb-1.5 block font-medium text-wird-muted">الاسم</span>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="w-full rounded-xl border border-wird-border bg-wird-bg px-3.5 py-2.5 text-sm text-wird-text focus:border-wird-emerald focus:outline-none"
            />
          </label>
          <label className="block text-xs">
            <span className="mb-1.5 block font-medium text-wird-muted">
              مدة المراجعة اليومية بالدقائق (الافتراضي ٣٠ دقيقة)
            </span>
            <input
              type="number"
              min={10}
              max={120}
              value={goalInput}
              onChange={(e) => setGoalInput(Number(e.target.value))}
              className="w-full rounded-xl border border-wird-border bg-wird-bg px-3.5 py-2.5 text-sm text-wird-text focus:border-wird-emerald focus:outline-none"
            />
          </label>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="rounded-xl bg-wird-emerald px-5 py-2 text-xs font-semibold text-white hover:bg-wird-emeraldHover"
          >
            حفظ التغييرات
          </button>
        </div>
      </form>

      {/* Appearance & Quran Typography */}
      <section className="wird-card space-y-5 p-5 sm:p-6">
        <h2 className="text-base font-bold text-wird-text">المظهر وخط المصحف</h2>

        <div>
          <p className="mb-2 text-xs font-medium text-wird-muted">نمط الألوان:</p>
          <div className="grid grid-cols-3 gap-2.5">
            {(
              [
                { id: 'light', label: 'الوضع النهاري', icon: Sun },
                { id: 'dark', label: 'الوضع الليلي', icon: Moon },
                { id: 'system', label: 'حسب الجهاز', icon: Monitor },
              ] as Array<{ id: ThemePreference; label: string; icon: React.ComponentType<{ className?: string }> }>
            ).map((opt) => {
              const Icon = opt.icon;
              const active = settings.theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateSettings({ theme: opt.id })}
                  className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-xs font-semibold transition ${
                    active
                      ? 'border-wird-emerald bg-wird-emerald text-white'
                      : 'border-wird-border bg-wird-surface text-wird-text hover:border-wird-emerald/50'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-wird-muted">سمة اللون المفضّلة:</p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {COLOR_THEMES.map((ct) => {
              const active = (settings.colorTheme ?? 'emerald') === ct.id;
              return (
                <button
                  key={ct.id}
                  type="button"
                  onClick={() => updateSettings({ colorTheme: ct.id })}
                  className={`flex items-center gap-2.5 rounded-xl border p-3 text-right transition ${
                    active
                      ? 'border-wird-emerald bg-wird-emeraldSoft/70 ring-1 ring-wird-emerald/40'
                      : 'border-wird-border bg-wird-surface hover:border-wird-emerald/50'
                  }`}
                >
                  <span
                    className="h-7 w-7 shrink-0 rounded-full border border-black/15 shadow-sm"
                    style={{
                      background: `linear-gradient(135deg, ${ct.swatchLight} 50%, ${ct.swatchDark} 50%)`,
                    }}
                  />
                  <div className="min-w-0">
                    <p className={`truncate text-xs font-bold ${active ? 'text-wird-emerald' : 'text-wird-text'}`}>
                      {ct.nameArabic}
                    </p>
                    <p className="truncate text-[10px] text-wird-muted">{ct.subtitleArabic}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-wird-muted">وضع التجويد الملوّن (مصحف التجويد):</p>
          <div className="grid grid-cols-2 gap-2.5 sm:max-w-md">
            <button
              type="button"
              onClick={() => updateSettings({ tajweedMode: false })}
              className={`rounded-xl border px-4 py-2.5 text-xs font-semibold transition ${
                !settings.tajweedMode
                  ? 'border-wird-emerald bg-wird-emerald text-white'
                  : 'border-wird-border bg-wird-surface text-wird-text hover:border-wird-emerald/50'
              }`}
            >
              نص عثماني عادي (بدون تجويد)
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ tajweedMode: true })}
              className={`rounded-xl border px-4 py-2.5 text-xs font-semibold transition ${
                settings.tajweedMode
                  ? 'border-wird-emerald bg-wird-emerald text-white'
                  : 'border-wird-border bg-wird-surface text-wird-text hover:border-wird-emerald/50'
              }`}
            >
              تجويد ملوّن (بأحكام التجويد)
            </button>
          </div>
          {settings.tajweedMode && (
            <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl border border-wird-border bg-wird-surfaceAlt/50 p-3 text-[11px] sm:grid-cols-4">
              {TAJWEED_LEGEND_ITEMS.map((item) => (
                <div key={item.label} className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.cssVar }}
                  />
                  <span className="truncate text-wird-text">{item.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-wird-muted">حجم خط الآيات القرآنية:</p>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'normal', label: 'متوسط' },
                { id: 'large', label: 'كبير (مريح)' },
                { id: 'xlarge', label: 'كبير جداً' },
              ] as Array<{ id: UserSettings['quranFontSize']; label: string }>
            ).map((sz) => (
              <button
                key={sz.id}
                type="button"
                onClick={() => updateSettings({ quranFontSize: sz.id })}
                className={`rounded-xl border px-4 py-2 text-xs font-semibold ${
                  settings.quranFontSize === sz.id
                    ? 'border-wird-emerald bg-wird-emeraldSoft text-wird-emerald'
                    : 'border-wird-border text-wird-muted'
                }`}
              >
                {sz.label}
              </button>
            ))}
          </div>
          {sampleVerse && (
            <div className="mt-3 rounded-xl border border-wird-border bg-wird-bg p-4 text-center">
              <p
                className={`quran-text ${
                  settings.quranFontSize === 'xlarge'
                    ? 'quran-size-xlarge'
                    : settings.quranFontSize === 'normal'
                    ? 'quran-size-normal'
                    : 'quran-size-large'
                } text-wird-text`}
              >
                <QuranVerseText
                  surahNumber={1}
                  verseNumber={7}
                  plainText={sampleVerse.text}
                />
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Preferred Reciter, Speed & Reminder */}
      <section className="wird-card space-y-5 p-5 sm:p-6">
        <h2 className="text-base font-bold text-wird-text">التلاوة والتذكير اليومي</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-3">
            <label className="block text-xs">
              <span className="mb-1.5 block font-medium text-wird-muted">القارئ الافتراضي</span>
              <select
                value={settings.preferredReciterId}
                onChange={(e) => updateSettings({ preferredReciterId: e.target.value })}
                className="w-full rounded-xl border border-wird-border bg-wird-bg px-3 py-2.5 text-sm text-wird-text"
              >
                {VERIFIED_RECITERS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nameArabic} — {r.styleArabic}
                  </option>
                ))}
              </select>
            </label>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-wird-muted">
                سرعة التلاوة الافتراضية
              </span>
              <div className="flex flex-wrap gap-1.5">
                {PLAYBACK_SPEEDS.map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => updateSettings({ playbackSpeed: spd })}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      settings.playbackSpeed === spd
                        ? 'border-wird-emerald bg-wird-emerald text-white'
                        : 'border-wird-border bg-wird-surface text-wird-muted hover:border-wird-emerald hover:text-wird-text'
                    }`}
                    dir="ltr"
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-wird-border bg-wird-surfaceAlt/50 p-3.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-bold text-wird-text">
                <Bell className="h-4 w-4 text-wird-gold" />
                <span>تذكير الوِرد اليومي</span>
              </span>
              <input
                type="checkbox"
                checked={settings.reminderEnabled}
                onChange={(e) => handleReminderToggle(e.target.checked)}
                className="h-4 w-4 accent-wird-emerald"
              />
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
              <span className="text-wird-muted">الوقت المفضّل:</span>
              <input
                type="time"
                value={settings.reminderTime}
                onChange={(e) => updateSettings({ reminderTime: e.target.value })}
                className="rounded-lg border border-wird-border bg-wird-surface px-2.5 py-1 text-xs text-wird-text"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Backup, Export, Demo Data & Storage Architecture */}
      <section className="wird-card space-y-5 p-5 sm:p-6">
        <h2 className="text-base font-bold text-wird-text">النسخ الاحتياطي والتخزين</h2>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-wird-border bg-wird-surfaceAlt/50 p-4">
            <p className="flex items-center gap-2 text-xs font-bold text-wird-emerald">
              <Database className="h-4 w-4" />
              <span>التخزين المحلي الفوري (IndexedDB)</span>
            </p>
            <p className="mt-1 text-xs leading-relaxed text-wird-muted">
              تُحفظ جميع مقاطعك وبطاقاتك وجلساتك وملاحظاتك تلقائياً على جهازك دون فقدان.
            </p>
          </div>
          <div className="rounded-xl border border-wird-border bg-wird-surfaceAlt/50 p-4">
            <p className="flex items-center gap-2 text-xs font-bold text-wird-gold">
              <Cloud className="h-4 w-4" />
              <span>جاهزية المزامنة السحابية (Supabase)</span>
            </p>
            <p className="mt-1 text-xs leading-relaxed text-wird-muted">
              {supabaseStatus.configured
                ? 'تم رصد متغيرات Supabase البيئية — طبقة المستودع جاهزة للتفعيل.'
                : 'معمارية التخزين مفصولة عبر StorageRepository مع مخطط SQL وسياسات RLS جاهزة لربط Supabase وحسابات المستخدمين مستقبلاً.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-2 rounded-xl bg-wird-emerald px-4 py-2.5 text-xs font-semibold text-white hover:bg-wird-emeraldHover"
          >
            <Download className="h-4 w-4" />
            <span>تصدير نسخة احتياطية (JSON)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-wird-border bg-wird-surface px-4 py-2.5 text-xs font-semibold text-wird-text hover:border-wird-emerald"
          >
            <Upload className="h-4 w-4" />
            <span>استعادة نسخة احتياطية</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={loadDemoData}
            className="inline-flex items-center gap-2 rounded-xl border border-wird-gold/40 bg-wird-goldSoft/60 px-4 py-2.5 text-xs font-semibold text-wird-gold hover:bg-wird-goldSoft"
          >
            <FlaskConical className="h-4 w-4" />
            <span>تحميل بيانات تجريبية للمعاينة</span>
          </button>
        </div>

        {/* Safe Reset with Double Confirmation */}
        <div className="border-t border-wird-border pt-4">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-wird-danger hover:underline"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>مسح جميع البيانات المحلية والبدء من جديد</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-wird-danger/35 bg-wird-dangerSoft p-3.5 text-xs">
              <span className="font-semibold text-wird-danger">
                هل أنت متأكد؟ يُنصح بتصدير نسخة احتياطية أولاً قبل حذف السجل المحلي.
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-lg border border-wird-border bg-wird-surface px-3 py-1.5 font-medium text-wird-text"
                >
                  تراجع
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await resetAllData();
                    setConfirmReset(false);
                  }}
                  className="rounded-lg bg-wird-danger px-3 py-1.5 font-semibold text-white"
                >
                  تأكيد المسح
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <QuranAttributionBadge />
    </div>
  );
};
