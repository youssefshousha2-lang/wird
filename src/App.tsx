import React from 'react';
import { useWird } from './context/WirdContext';
import { AppShell } from './components/AppShell';
import { WirdLogoMark } from './components/WirdLogoMark';
import { OnboardingWizard } from './components/OnboardingWizard';
import { DashboardView } from './views/DashboardView';
import { DailySessionView } from './views/DailySessionView';
import { StudyPlannerView } from './views/StudyPlannerView';
import { FlashcardsView } from './views/FlashcardsView';
import { QuranLibraryView } from './views/QuranLibraryView';
import { ErrorNotebookView } from './views/ErrorNotebookView';
import { AudioRecitationView } from './views/AudioRecitationView';
import { ProgressAnalyticsView } from './views/ProgressAnalyticsView';
import { SettingsView } from './views/SettingsView';

export const App: React.FC = () => {
  const { isLoading, loadError, user, activeView } = useWird();

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-wird-bg px-4 text-center">
        <div className="animate-pulse">
          <WirdLogoMark size="lg" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-wird-emerald">وِرد — WIRD</h1>
        <p className="mt-1 text-xs text-wird-muted">جارٍ تحميل المصحف الموثّق وبيانات مراجعتك...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-wird-bg px-4 text-center">
        <div className="wird-card max-w-md p-6">
          <h1 className="text-lg font-bold text-wird-danger">تعذّر تهيئة التطبيق</h1>
          <p className="mt-2 text-xs text-wird-muted">{loadError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-xl bg-wird-emerald px-5 py-2 text-xs font-semibold text-white"
          >
            إعادة المحاولة
          </button>
        </div>
      </div>
    );
  }

  if (!user || !user.onboardingCompleted) {
    return <OnboardingWizard />;
  }

  const renderView = () => {
    switch (activeView) {
      case 'dashboard':
        return <DashboardView />;
      case 'session':
        return <DailySessionView />;
      case 'planner':
        return <StudyPlannerView />;
      case 'flashcards':
        return <FlashcardsView />;
      case 'library':
        return <QuranLibraryView />;
      case 'errors':
        return <ErrorNotebookView />;
      case 'audio':
        return <AudioRecitationView />;
      case 'progress':
        return <ProgressAnalyticsView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return <AppShell>{renderView()}</AppShell>;
};

export default App;
