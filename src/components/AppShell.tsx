import React, { useState } from 'react';
import {
  LayoutDashboard,
  PlayCircle,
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
} from 'lucide-react';
import { useWird } from '../context/WirdContext';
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
  { id: 'flashcards', label: 'بطاقات الاسترجاع', shortLabel: 'البطاقات', icon: Layers },
  { id: 'library', label: 'المصحف والحفظ', shortLabel: 'المصحف', icon: BookOpen },
  { id: 'errors', label: 'دفتر الأخطاء', shortLabel: 'الأخطاء', icon: NotebookPen },
  { id: 'audio', label: 'التلاوة والتسجيل', shortLabel: 'الصوتيات', icon: Headphones },
  { id: 'progress', label: 'تقدّم الحفظ', shortLabel: 'التقدّم', icon: BarChart3 },
  { id: 'settings', label: 'الإعدادات والنسخ', shortLabel: 'الإعدادات', icon: Settings },
];

const MOBILE_PRIMARY_NAV: AppView[] = ['dashboard', 'session', 'flashcards', 'library', 'errors'];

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

  return (
    <div className="min-h-screen bg-wird-bg text-wird-text">
      {/* Clearly labeled Demo Mode banner */}
      {user?.isDemoMode && (
        <div className="border-b border-wird-gold/30 bg-wird-goldSoft px-4 py-2 text-xs text-wird-text">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 shrink-0 text-wird-gold" />
              <span>
                <strong>بيانات تجريبية للمعاينة:</strong> هذه بيانات توضيحية محفوظة محلياً (باستخدام نص تنزيل القرآني
                الموثّق) لتجربة ميزات وِرد.
              </span>
            </div>
            <button
              type="button"
              onClick={resetAllData}
              className="rounded-lg border border-wird-gold/40 bg-wird-surface px-2.5 py-1 font-medium text-wird-text transition hover:border-wird-emerald hover:text-wird-emerald"
            >
              ابدأ بحسابي الشخصي النظيف
            </button>
          </div>
        </div>
      )}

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

          <div className="border-t border-wird-border p-4">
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
          {/* Mobile / Tablet Header */}
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-wird-border bg-wird-surface/95 px-4 py-3 backdrop-blur lg:hidden">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="rounded-xl border border-wird-border p-2 text-wird-text"
                aria-label="فتح القائمة"
              >
                <Menu className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => navigate('dashboard')}
                className="flex items-center gap-2"
              >
                <WirdLogoMark size="sm" />
                <span className="text-lg font-bold text-wird-emerald">وِرد</span>
              </button>
            </div>
            <div className="flex items-center gap-2">
              {lastSavedAt && (
                <span className="hidden items-center gap-1 rounded-full bg-wird-emeraldSoft px-2.5 py-1 text-[11px] font-medium text-wird-emerald sm:inline-flex">
                  <CheckCircle2 className="h-3 w-3" />
                  محفوظ تلقائياً
                </span>
              )}
              <button
                type="button"
                onClick={toggleTheme}
                className="rounded-xl border border-wird-border p-2 text-wird-muted"
                aria-label="تبديل المظهر"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </header>

          {/* Mobile Slide-Over Drawer */}
          {drawerOpen && (
            <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
              <div className="w-72 max-w-[85vw] bg-wird-surface p-5 shadow-elevated">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <WirdLogoMark size="sm" />
                    <span className="text-lg font-bold text-wird-emerald">وِرد — WIRD</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="rounded-lg p-1.5 text-wird-muted"
                    aria-label="إغلاق القائمة"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <nav className="space-y-1">
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(item.id)}
                        className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                          isActive
                            ? 'bg-wird-emerald text-white'
                            : 'text-wird-muted hover:bg-wird-surfaceAlt hover:text-wird-text'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon className="h-4 w-4" />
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
                className="flex-1 bg-black/40 backdrop-blur-[2px]"
                onClick={() => setDrawerOpen(false)}
              />
            </div>
          )}

          {/* Page Content */}
          <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
            {children}
          </main>

          {/* Mobile Bottom Navigation */}
          <nav
            className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-wird-border bg-wird-surface/95 px-2 py-1.5 backdrop-blur lg:hidden"
            aria-label="التنقل السريع"
          >
            {NAV_ITEMS.filter((n) => MOBILE_PRIMARY_NAV.includes(n.id)).map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition ${
                    isActive ? 'text-wird-emerald' : 'text-wird-muted'
                  }`}
                >
                  <Icon className={`h-5 w-5 ${isActive ? 'stroke-[2.3]' : ''}`} />
                  <span>{item.shortLabel}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </div>
  );
};
