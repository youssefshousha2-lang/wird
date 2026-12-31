import React, { useState } from 'react';
import {
  LayoutDashboard,
  PlayCircle,
  CalendarRange,
  Layers,
  BookOpen,
  NotebookPen,
  Headphones,
  BarChart3,
  Settings,
  Sun,
  Moon,
  Menu,
  X,
  CheckCircle2,
  FlaskConical,
  MoreHorizontal,
  Sparkles,
} from 'lucide-react';
import { useWird } from '../context/WirdContext';
import { COLOR_THEMES } from '../data/colorThemes';
import { WirdLogoMark } from './WirdLogoMark';
import type { AppView } from '../types/models';

interface NavItem {
  id: AppView;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'الرئيسية', shortLabel: 'الرئيسية', icon: LayoutDashboard },
  { id: 'session', label: 'وِرد اليوم', shortLabel: 'الوِرد', icon: PlayCircle },
  { id: 'planner', label: 'مخطط الحفظ والمراجعة', shortLabel: 'الخطط', icon: CalendarRange },
  { id: 'flashcards', label: 'بطاقات الاسترجاع', shortLabel: 'البطاقات', icon: Layers },
  { id: 'library', label: 'المصحف والحفظ', shortLabel: 'المصحف', icon: BookOpen },
  { id: 'errors', label: 'دفتر الأخطاء', shortLabel: 'الأخطاء', icon: NotebookPen },
  { id: 'audio', label: 'التلاوة والتسميع', shortLabel: 'التسميع', icon: Headphones },
  { id: 'progress', label: 'تقدّم الحفظ', shortLabel: 'التقدّم', icon: BarChart3 },
  { id: 'settings', label: 'الإعدادات والنسخ', shortLabel: 'الإعدادات', icon: Settings },
];

// Bottom thumb-zone tabs on iPhone/Mobile (5th slot opens full "المزيد" sheet with Dark Mode, Flashcards, Errors, Progress, Settings!)
const MOBILE_PRIMARY_TABS: AppView[] = ['dashboard', 'session', 'audio', 'library'];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeView,
    setActiveView,
    user,
    settings,
    updateSettings,
    lastSavedAt,
    errorNotes,
    activeSession,
    resetAllData,
  } = useWird();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const unresolvedErrorsCount = errorNotes.filter((n) => !n.resolved).length;
  const isDark =
    settings.theme === 'dark' ||
    (settings.theme === 'system' &&
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('dark'));

  const toggleTheme = () => {
    updateSettings({ theme: isDark ? 'light' : 'dark' });
  };

  const navigate = (view: AppView) => {
    setActiveView(view);
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isSecondaryActive = !MOBILE_PRIMARY_TABS.includes(activeView);
  const currentNavItem = NAV_ITEMS.find((i) => i.id === activeView);

  return (
    <div className="min-h-screen bg-wird-bg text-wird-text">
      <div className="mx-auto flex min-h-screen max-w-[1440px]">
        {/* Desktop Right-Side Sidebar (Natural RTL Start) */}
        <aside className="hidden w-64 shrink-0 flex-col border-l border-wird-border bg-wird-surface/90 lg:flex">
          <div className="p-6">
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="flex items-center gap-3 text-right"
            >
              <WirdLogoMark size="md" />
              <div>
                <div className="flex items-baseline gap-2">
                  <span className="text-xl font-bold tracking-tight text-wird-emerald">وِرد</span>
                  <span className="text-[11px] font-medium tracking-widest text-wird-gold">WIRD</span>
                </div>
                <p className="text-[11px] text-wird-muted">رفيق تثبيت الحفظ والمراجعة</p>
              </div>
            </button>
          </div>

          <div className="gold-hairline mx-5 mb-3" />

          <nav className="flex-1 space-y-1 px-3 py-2" aria-label="القائمة الرئيسية">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-wird-emerald text-white shadow-calm'
                      : 'text-wird-muted hover:bg-wird-surfaceAlt hover:text-wird-text'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className={`h-[18px] w-[18px] ${isActive ? 'text-white' : 'text-wird-emerald'}`} />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'errors' && unresolvedErrorsCount > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        isActive ? 'bg-white/20 text-white' : 'bg-wird-amberSoft text-wird-amber'
                      }`}
                    >
                      {unresolvedErrorsCount}
                    </span>
                  )}
                  {item.id === 'session' && activeSession && (
                    <span
                      className={`h-2 w-2 rounded-full ${isActive ? 'bg-wird-gold' : 'bg-wird-emerald'}`}
                      title="جلسة قيد التنفيذ"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="space-y-2.5 border-t border-wird-border p-4">
            {/* Quick Color Theme Swatches */}
            <div className="flex items-center justify-between gap-1.5 rounded-xl bg-wird-surfaceAlt/60 px-3 py-2">
              <span className="text-[11px] font-medium text-wird-muted">سمة اللون:</span>
              <div className="flex items-center gap-1.5">
                {COLOR_THEMES.map((ct) => {
                  const active = (settings.colorTheme ?? 'emerald') === ct.id;
                  return (
                    <button
                      key={ct.id}
                      type="button"
                      onClick={() => updateSettings({ colorTheme: ct.id })}
                      className={`h-5 w-5 rounded-full border transition ${
                        active
                          ? 'scale-110 border-wird-gold ring-2 ring-wird-gold/45'
                          : 'border-black/20 opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: isDark ? ct.swatchDark : ct.swatchLight }}
                      title={ct.nameArabic}
                      aria-label={`سمة ${ct.nameArabic}`}
                    />
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl bg-wird-surfaceAlt/70 px-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-wird-text">{user?.name ?? 'المستخدم'}</p>
                <p className="flex items-center gap-1 text-[11px] text-wird-muted">
                  <CheckCircle2 className="h-3 w-3 text-wird-emerald" />
                  <span>{lastSavedAt ? 'حفظ تلقائي محلي' : 'تخزين محلي آمن'}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className="rounded-lg border border-wird-border bg-wird-surface p-2 text-wird-muted transition hover:text-wird-emerald"
                title={isDark ? 'الوضع النهاري' : 'الوضع الليلي'}
                aria-label={isDark ? 'الوضع النهاري' : 'الوضع الليلي'}
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* iPhone / Mobile Safe-Area Top Header (ALWAYS sits cleanly below the iPhone notch & Dynamic Island) */}
          <header className="safe-top-header sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-wird-border bg-wird-surface/95 pb-3 backdrop-blur-md lg:hidden">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-wird-border bg-wird-surfaceAlt/60 text-wird-text active:scale-95"
                aria-label="فتح القائمة"
              >
                <Menu className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => navigate('dashboard')}
                className="flex min-w-0 items-center gap-2 text-right"
              >
                <WirdLogoMark size="sm" />
                <div className="min-w-0">
                  <span className="block truncate text-base font-bold leading-tight text-wird-emerald">
                    وِرد
                  </span>
                  <span className="block truncate text-[11px] leading-tight text-wird-muted">
                    {currentNavItem?.label ?? 'الرئيسية'}
                  </span>
                </div>
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-wird-border bg-wird-surfaceAlt/70 px-3 text-xs font-semibold text-wird-text active:scale-95"
                aria-label={isDark ? 'تبديل للوضع النهاري' : 'تبديل للوضع الليلي'}
              >
                {isDark ? (
                  <>
                    <Sun className="h-4 w-4 text-wird-gold" />
                    <span>نهاري</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-4 w-4 text-wird-emerald" />
                    <span>ليلي</span>
                  </>
                )}
              </button>
            </div>
          </header>

          {/* Clearly labeled Demo Mode banner (placed BELOW header so it never interferes with iPhone notch!) */}
          {user?.isDemoMode && (
            <div className="border-b border-wird-gold/30 bg-wird-goldSoft px-4 py-2 text-xs text-wird-text">
              <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FlaskConical className="h-4 w-4 shrink-0 text-wird-gold" />
                  <span>
                    <strong>بيانات تجريبية للمعاينة:</strong> بيانات توضيحية محفوظة محلياً لتجربة وِرد.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={resetAllData}
                  className="rounded-lg border border-wird-gold/40 bg-wird-surface px-2.5 py-1 font-medium text-wird-text transition hover:border-wird-emerald hover:text-wird-emerald"
                >
                  ابدأ بحسابي النظيف
                </button>
              </div>
            </div>
          )}

          {/* iPhone / Mobile Safe-Area Slide-Over Drawer (Full navigation + 1-tap Dark Mode & Tajweed controls!) */}
          {drawerOpen && (
            <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
              <div className="safe-drawer flex w-80 max-w-[86vw] flex-col overflow-y-auto bg-wird-surface px-5 shadow-elevated">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <WirdLogoMark size="sm" />
                    <div>
                      <span className="block text-base font-bold text-wird-emerald">وِرد — WIRD</span>
                      <span className="block text-[11px] text-wird-muted">{user?.name ?? 'المستخدم'}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-wird-border text-wird-muted"
                    aria-label="إغلاق القائمة"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Quick Mobile Toggles inside Drawer (thumb-friendly Dark Mode + Tajweed!) */}
                <div className="mb-4 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-wird-border bg-wird-surfaceAlt/70 px-3 text-xs font-semibold text-wird-text"
                  >
                    {isDark ? <Sun className="h-4 w-4 text-wird-gold" /> : <Moon className="h-4 w-4 text-wird-emerald" />}
                    <span>{isDark ? 'الوضع النهاري' : 'الوضع الليلي'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ tajweedMode: !settings.tajweedMode })}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                      settings.tajweedMode
                        ? 'border-wird-emerald bg-wird-emerald text-white'
                        : 'border-wird-border bg-wird-surfaceAlt/70 text-wird-text'
                    }`}
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>{settings.tajweedMode ? 'التجويد: مفعّل' : 'التجويد: عادي'}</span>
                  </button>
                </div>

                {/* Quick Color Theme Swatches inside Mobile Drawer */}
                <div className="mb-4 rounded-xl border border-wird-border bg-wird-surfaceAlt/60 p-2.5">
                  <p className="mb-2 text-[11px] font-semibold text-wird-muted">سمة اللون</p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {COLOR_THEMES.map((ct) => {
                      const active = (settings.colorTheme ?? 'emerald') === ct.id;
                      const shortName =
                        ct.id === 'emerald'
                          ? 'أخضر'
                          : ct.id === 'blue'
                          ? 'أزرق'
                          : ct.id === 'crimson'
                          ? 'أحمر'
                          : 'أسود';
                      return (
                        <button
                          key={ct.id}
                          type="button"
                          onClick={() => updateSettings({ colorTheme: ct.id })}
                          className={`flex flex-col items-center gap-1 rounded-lg border py-1.5 text-[11px] font-semibold transition ${
                            active
                              ? 'border-wird-emerald bg-wird-surface text-wird-emerald shadow-sm'
                              : 'border-transparent text-wird-muted hover:bg-wird-surface/60'
                          }`}
                        >
                          <span
                            className="h-5 w-5 rounded-full border border-black/20"
                            style={{ backgroundColor: isDark ? ct.swatchDark : ct.swatchLight }}
                          />
                          <span>{shortName}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="gold-hairline mb-3" />

                <nav className="flex-1 space-y-1">
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(item.id)}
                        className={`flex min-h-[46px] w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                          isActive
                            ? 'bg-wird-emerald text-white'
                            : 'text-wird-muted hover:bg-wird-surfaceAlt hover:text-wird-text'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon className="h-5 w-5" />
                          <span>{item.label}</span>
                        </span>
                        {item.id === 'errors' && unresolvedErrorsCount > 0 && (
                          <span className="rounded-full bg-wird-amberSoft px-2 py-0.5 text-[11px] font-semibold text-wird-amber">
                            {unresolvedErrorsCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>
              <button
                type="button"
                aria-label="إغلاق الخلفية"
                className="flex-1 bg-black/45 backdrop-blur-[2px]"
                onClick={() => setDrawerOpen(false)}
              />
            </div>
          )}

          {/* Page Content */}
          <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-4 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
            {children}
          </main>

          {/* iPhone / Mobile Thumb-Zone Bottom Navigation (with safe-area inset above Home Indicator) */}
          <nav
            className="safe-bottom-nav fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-wird-border bg-wird-surface/95 pt-1.5 backdrop-blur-md lg:hidden"
            aria-label="التنقل السريع"
          >
            {MOBILE_PRIMARY_TABS.map((tabId) => {
              const item = NAV_ITEMS.find((n) => n.id === tabId)!;
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-medium transition active:scale-95 ${
                    isActive ? 'text-wird-emerald' : 'text-wird-muted'
                  }`}
                >
                  <Icon className={`h-5 w-5 ${isActive ? 'stroke-[2.3]' : ''}`} />
                  <span>{item.shortLabel}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className={`relative flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-medium transition active:scale-95 ${
                isSecondaryActive ? 'text-wird-emerald' : 'text-wird-muted'
              }`}
              aria-label="المزيد من الأقسام والإعدادات"
            >
              <MoreHorizontal className="h-5 w-5" />
              <span>المزيد</span>
              {unresolvedErrorsCount > 0 && (
                <span className="absolute top-1 h-2 w-2 rounded-full bg-wird-amber" />
              )}
            </button>
          </nav>
        </div>
      </div>
    </div>
  );
};
