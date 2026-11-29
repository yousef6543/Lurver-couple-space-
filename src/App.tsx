import React from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { SpaceProvider, useSpace } from './context/SpaceContext';
import { AppearanceProvider } from './context/AppearanceContext';
import { MusicRoomProvider } from './context/MusicRoomContext';
import { AudioRemixProvider } from './context/AudioRemixContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Sidebar } from './components/Sidebar';
import { HomeView } from './components/HomeView';
import { ChatView } from './components/ChatView';
import { TelegramView } from './components/TelegramView';
import { TasksView } from './components/TasksView';
import { CalendarView } from './components/CalendarView';
import { RoomsHubView } from './components/RoomsHubView';
import { MoneyView } from './components/MoneyView';
import { MemoriesView } from './components/MemoriesView';
import { HealthCareView } from './components/HealthCareView';
import { PrayersView } from './components/PrayersView';
import { DeepPlannerModal } from './components/DeepPlannerModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { SettingsModal } from './components/SettingsModal';
import { AppearanceStudioModal } from './components/AppearanceStudioModal';
import { RemixStudioModal } from './components/RemixStudioModal';
import { PersistentMusicBar } from './components/PersistentMusicBar';
import { OverlayNotesProvider } from './context/OverlayNotesContext';
import { OverlayNotesLayer } from './components/OverlayNotesLayer';
import { LiveNotificationBanner } from './components/LiveNotificationBanner';
import { AuthGateView } from './components/AuthGateView';
import { PairingGateView } from './components/PairingGateView';
import { WallpaperProvider } from './context/WallpaperContext';
import { BackgroundWallpaper } from './components/BackgroundWallpaper';
import { WallpaperPickerModal } from './components/WallpaperPickerModal';
import { HeartbeatRippleOverlay } from './components/HeartbeatRippleOverlay';
import { OfflineIndicator } from './components/OfflineIndicator';
import { usePartnerReminders } from './hooks/usePartnerReminders';

function AppShell() {
  const { view, prayersEnabled, toastMessage } = useSpace();
  usePartnerReminders();
  const isFullViewportView = view === 'chat' || view === 'telegram';

  return (
    <>
      <BackgroundWallpaper />
      <div className="frosted-top-edge" aria-hidden="true" />
      <div
        className={
          isFullViewportView
            ? 'flex flex-col lg:grid lg:grid-cols-[250px_1fr] h-dvh overflow-hidden'
            : 'flex flex-col lg:grid lg:grid-cols-[250px_1fr] min-h-dvh'
        }
      >
        <Sidebar />

        <main
          className={
            isFullViewportView
              ? 'flex-1 min-h-0 flex flex-col px-2.5 pt-2.5 sm:px-4 sm:pt-4 lg:px-[18px] lg:pt-[18px] pb-[148px] min-w-0'
              : 'flex-1 px-3.5 pt-4 pb-[152px] sm:px-6 lg:px-[34px] lg:pt-[30px] lg:pb-[156px] min-w-0'
          }
        >
          <div
            key={view}
            className={
              isFullViewportView
                ? 'page-transition-stage flex-1 min-h-0 flex flex-col'
                : 'page-transition-stage'
            }
          >
            {view === 'home' && <HomeView />}
            {view === 'chat' && <ChatView />}
            {view === 'telegram' && <TelegramView />}
            {view === 'tasks' && <TasksView />}
            {view === 'calendar' && <CalendarView />}
            {view === 'rooms' && <RoomsHubView />}
            {view === 'money' && <MoneyView />}
            {view === 'memories' && <MemoriesView />}
            {view === 'health' && <HealthCareView />}
            {view === 'prayers' && prayersEnabled && <PrayersView />}
          </div>
        </main>
      </div>

      <OverlayNotesLayer />
      <LiveNotificationBanner />
      <HeartbeatRippleOverlay />
      <OfflineIndicator />
      <PersistentMusicBar />
      <DeepPlannerModal />
      <GlobalSearchModal />
      <SettingsModal />
      <AppearanceStudioModal />
      <RemixStudioModal />
      <WallpaperPickerModal />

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
  const { t } = useLanguage();

  if (loading) {
    return (
      <div className="relative min-h-screen w-full flex items-center justify-center p-6">
        <BackgroundWallpaper />
        <div className="surface-card relative z-10 px-7 py-5 text-center">
          <p className="text-sm font-extrabold" style={{ color: 'var(--ink)' }}>
            {t('common.loadingSpace')}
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
      <LanguageProvider>
        <AuthProvider>
          <SpaceProvider>
            <AppearanceProvider>
              <WallpaperProvider>
                <MusicRoomProvider>
                  <AudioRemixProvider>
                    <OverlayNotesProvider>
                      <AuthenticatedAppGate />
                    </OverlayNotesProvider>
                  </AudioRemixProvider>
                </MusicRoomProvider>
              </WallpaperProvider>
            </AppearanceProvider>
          </SpaceProvider>
        </AuthProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
