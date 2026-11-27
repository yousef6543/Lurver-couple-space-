import React from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SpaceProvider, useSpace } from './context/SpaceContext';
import { MusicRoomProvider } from './context/MusicRoomContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Sidebar } from './components/Sidebar';
import { HomeView } from './components/HomeView';
import { ChatView } from './components/ChatView';
import { TasksView } from './components/TasksView';
import { CalendarView } from './components/CalendarView';
import { RoomsHubView } from './components/RoomsHubView';
import { MoneyView } from './components/MoneyView';
import { MemoriesView } from './components/MemoriesView';
import { HealthCareView } from './components/HealthCareView';
import { DeepPlannerModal } from './components/DeepPlannerModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { SettingsModal } from './components/SettingsModal';
import { PersistentMusicBar } from './components/PersistentMusicBar';
import { OverlayNotesProvider } from './context/OverlayNotesContext';
import { OverlayNotesLayer } from './components/OverlayNotesLayer';
import { LiveNotificationBanner } from './components/LiveNotificationBanner';
import { AuthGateView } from './components/AuthGateView';
import { PairingGateView } from './components/PairingGateView';

function AppShell() {
  const { view, toastMessage } = useSpace();

  return (
    <>
      <div className="space-bg" aria-hidden="true" />
      <div className="grid grid-cols-1 lg:grid-cols-[250px_1fr] min-h-screen">
        <Sidebar />

        <main
          className={
            view === 'chat'
              ? 'p-3 sm:p-4 lg:p-[18px] pb-[100px] lg:pb-[104px] min-w-0'
              : 'px-3.5 pt-4 pb-[112px] sm:px-6 lg:px-[34px] lg:pt-[30px] lg:pb-[118px] min-w-0'
          }
        >
          {view === 'home' && <HomeView />}
          {view === 'chat' && <ChatView />}
          {view === 'tasks' && <TasksView />}
          {view === 'calendar' && <CalendarView />}
          {view === 'rooms' && <RoomsHubView />}
          {view === 'money' && <MoneyView />}
          {view === 'memories' && <MemoriesView />}
          {view === 'health' && <HealthCareView />}
        </main>
      </div>

      <OverlayNotesLayer />
      <LiveNotificationBanner />
      <PersistentMusicBar />
      <DeepPlannerModal />
      <GlobalSearchModal />
      <SettingsModal />

      {toastMessage && (
        <div
          role="status"
          className="glass-popover fixed left-1/2 -translate-x-1/2 bottom-[98px] z-50 px-5 py-3 rounded-full text-sm font-bold whitespace-nowrap"
          style={{ color: 'var(--ink)' }}
        >
          {toastMessage}
        </div>
      )}
    </>
  );
}

function AuthenticatedAppGate() {
  const { user, loading, pairStatus, pairingDismissedForSession } = useAuth();

  if (loading) {
    return (
      <div className="relative min-h-screen w-full flex items-center justify-center p-6">
        <div className="space-bg" aria-hidden="true" />
        <div className="surface-card relative z-10 px-7 py-5 text-center">
          <p className="text-sm font-extrabold" style={{ color: 'var(--ink)' }}>
            Loading your private space…
          </p>
        </div>
      </div>
    );
  }

  // Strict mandatory login gate: unauthenticated visitors cannot access any part of the website.
  if (!user || user.isGuest) {
    return <AuthGateView />;
  }

  // Show 1-to-1 partner pairing screen until paired (or dismissed for current session while waiting).
  if (pairStatus && !pairStatus.paired && !pairingDismissedForSession) {
    return <PairingGateView />;
  }

  return <AppShell />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SpaceProvider>
          <MusicRoomProvider>
            <OverlayNotesProvider>
              <AuthenticatedAppGate />
            </OverlayNotesProvider>
          </MusicRoomProvider>
        </SpaceProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
