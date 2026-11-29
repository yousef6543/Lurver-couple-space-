import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  ChevronDown,
  HeartHandshake,
  Image as ImageIcon,
  Lock,
  LogOut,
  Palette,
  Search,
  Settings,
  Sparkles,
} from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useOverlayNotes } from '../context/OverlayNotesContext';
import { useWallpaper } from '../context/WallpaperContext';
import { useAppearance } from '../context/AppearanceContext';
import { formatScratchpadTimestamp } from '../utils/spaceLogic';
import { LanguageSwitcher } from './LanguageSwitcher';
import { PWAInstallButton } from './PWAInstallButton';

export function TopBar({ subtitle }: { subtitle?: string }) {
  const {
    activePartner,
    activeDisplayName,
    pairedPartnerName,
    theme,
    setThemeMode,
    setSearchOpen,
    setSettingsOpen,
    openPlanner,
    openHealthHub,
    notifications,
    unreadNotificationCount,
    markNotificationsRead,
    browserNotifPermission,
    requestBrowserNotifications,
    state,
    setView,
    prayersEnabled,
  } = useSpace();
  const { user, pairStatus, reopenPairingScreen, logout } = useAuth();
  const { t, meta } = useLanguage();
  const { setTrayOpen } = useOverlayNotes();
  const { activeWallpaper, setPickerOpen } = useWallpaper();
  const { openAppearanceStudio, updateSettings } = useAppearance();

  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const now = new Date();
  const formattedDate = now.toLocaleDateString(meta.localeTag, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const hour = now.getHours();
  const greeting =
    hour < 12 ? t('greeting.morning') : hour < 18 ? t('greeting.afternoon') : t('greeting.evening');

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setNotifOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  const defaultHeading = pairStatus?.paired
    ? `${greeting}, ${activeDisplayName} & ${pairedPartnerName}`
    : `${greeting}, ${activeDisplayName}`;

  return (
    <header className="relative z-50 flex flex-wrap items-start justify-between gap-4 text-white [text-shadow:0_1px_14px_rgba(0,0,0,0.32)]">
      <div>
        <small className="text-[15px] sm:text-[16px] font-medium block">{formattedDate}</small>
        <h1 className="text-[26px] sm:text-[34px] lg:text-[42px] font-extrabold tracking-[-0.02em] leading-[1.1] mt-1.5">
          {subtitle || defaultHeading}
        </h1>
      </div>

      <div ref={wrapRef} className="flex items-center gap-2 sm:gap-2.5 relative pt-1 whitespace-nowrap">
        <button
          type="button"
          onClick={() => openPlanner()}
          aria-label={t('topbar.thinkTogether')}
          title={t('topbar.thinkTogether')}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-semibold bg-black/25 hover:bg-black/38 border border-white/30 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-colors"
        >
          <Sparkles className="w-4 h-4" />
          <span className="hidden sm:inline">{t('topbar.thinkTogether')}</span>
        </button>

        <LanguageSwitcher variant="compact" testId="topbar-language-btn" />

        <button
          type="button"
          data-testid="topbar-appearance-btn"
          onClick={() => {
            setMenuOpen(false);
            setNotifOpen(false);
            openAppearanceStudio('appearance');
          }}
          aria-label="Appearance, Glass & Motion Studio"
          title="Appearance, Glass & Motion Studio"
          className="w-9 h-9 rounded-full flex items-center justify-center bg-black/25 hover:bg-black/38 border border-white/30 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-colors"
        >
          <Palette className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        <button
          type="button"
          data-testid="topbar-wallpaper-btn"
          onClick={() => {
            setMenuOpen(false);
            setNotifOpen(false);
            setPickerOpen(true);
          }}
          aria-label={t('topbar.wallpaper')}
          title={`${t('topbar.wallpaper')}: ${activeWallpaper.name}`}
          className="w-9 h-9 rounded-full flex items-center justify-center bg-black/25 hover:bg-black/38 border border-white/30 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-colors"
        >
          <ImageIcon className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label="Search shared space"
          title="Search (Ctrl+K)"
          className="w-9 h-9 rounded-full flex items-center justify-center bg-black/25 hover:bg-black/38 border border-white/30 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-colors"
        >
          <Search className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        <button
          type="button"
          data-testid="topbar-notifications-btn"
          onClick={(e) => {
            e.stopPropagation();
            setNotifOpen((o) => !o);
            setMenuOpen(false);
          }}
          aria-label={
            unreadNotificationCount > 0
              ? `${t('topbar.notifications')} (${unreadNotificationCount})`
              : t('topbar.notifications')
          }
          title={t('topbar.notifications')}
          className="relative w-9 h-9 rounded-full flex items-center justify-center bg-black/25 hover:bg-black/38 border border-white/30 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-colors"
        >
          <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
          {unreadNotificationCount > 0 ? (
            <span
              data-testid="topbar-unread-badge"
              className="min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-extrabold leading-[18px] text-center bg-[#e11d48] text-white border border-white absolute -top-1 -end-1 tabular-nums"
            >
              {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
            </span>
          ) : state.activities.length > 0 ? (
            <span className="w-2.5 h-2.5 rounded-full border-[1.5px] border-white bg-[#ffe5e8] absolute top-1.5 end-1.5" />
          ) : null}
        </button>

        <button
          type="button"
          data-testid="topbar-partner-btn"
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((o) => !o);
            setNotifOpen(false);
          }}
          className="inline-flex items-center gap-1.5 ps-3.5 pe-2.5 py-1.5 rounded-full font-semibold text-sm sm:text-[15px] bg-black/25 hover:bg-black/38 border border-white/30 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-colors"
        >
          <span className="max-w-[120px] truncate">{activeDisplayName}</span>
          <Lock className="w-3 h-3 opacity-85 shrink-0" aria-hidden="true" />
          <ChevronDown className="w-4 h-4 shrink-0" />
        </button>

        {/* Notifications & Activity Popover */}
        {notifOpen && (
          <div
            data-testid="topbar-notifications-popover"
            className="glass-popover absolute end-0 top-12 w-96 max-w-[calc(100vw-2rem)] rounded-[22px] p-3 z-[60] text-start whitespace-normal [text-shadow:none]"
            style={{ color: 'var(--ink)' }}
          >
            <div className="flex items-center justify-between gap-2 px-2 pb-2 border-b" style={{ borderColor: 'var(--line)' }}>
              <div>
                <span className="font-extrabold text-sm">{t('topbar.notifications')}</span>
                <p className="text-[11px] font-semibold" style={{ color: 'var(--mut)' }}>
                  {t('topbar.notifFeedSub')}
                </p>
              </div>
              {unreadNotificationCount > 0 && (
                <button
                  type="button"
                  onClick={() => markNotificationsRead()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold"
                  style={{ background: 'var(--soft)', color: 'var(--acc)' }}
                >
                  <CheckCheck className="w-3 h-3" />
                  <span>{t('topbar.markRead')}</span>
                </button>
              )}
            </div>

            {browserNotifPermission === 'default' && (
              <div
                className="mt-2 px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2"
                style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
              >
                <span className="text-[11px] font-semibold" style={{ color: 'var(--mut)' }}>
                  {t('topbar.enableAlerts')}
                </span>
                <button
                  type="button"
                  onClick={() => void requestBrowserNotifications()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold shrink-0"
                  style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                >
                  <BellRing className="w-3 h-3" />
                  <span>{t('common.enable')}</span>
                </button>
              </div>
            )}

            <div className="max-h-80 overflow-y-auto divide-y mt-1.5" style={{ borderColor: 'var(--line)' }}>
              {notifications.length > 0 && (
                <>
                  {notifications.slice(0, 12).map((notif) => {
                    const isUnread = !notif.readBy?.[activePartner];
                    return (
                      <button
                        key={notif.id}
                        type="button"
                        onClick={() => {
                          markNotificationsRead([notif.id]);
                          setNotifOpen(false);
                          if (notif.category === 'prayer') {
                            if (prayersEnabled) {
                              setView('prayers');
                            } else {
                              setSettingsOpen(true);
                            }
                          } else if (notif.category === 'health') {
                            openHealthHub(notif.hub ?? 'period');
                          } else {
                            setTrayOpen(true);
                          }
                        }}
                        className="w-full text-start px-2.5 py-2.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 transition-colors flex items-start gap-2.5"
                      >
                        <span
                          className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                          style={{
                            background: isUnread
                              ? notif.category === 'prayer'
                                ? '#0d7c66'
                                : 'var(--acc)'
                              : 'transparent',
                            border: isUnread ? 'none' : '1px solid var(--line)',
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-bold leading-snug">{notif.headline}</p>
                          <p className="text-xs mt-0.5 line-clamp-2" style={{ color: 'var(--mut)' }}>
                            {notif.detail}
                          </p>
                          <p className="text-[10px] font-semibold mt-1" style={{ color: 'var(--mut)' }}>
                            {notif.category === 'prayer'
                              ? t('notif.prayerReminder')
                              : notif.category === 'health'
                                ? notif.hub === 'cancer'
                                  ? 'Cancer Care'
                                  : 'Period & Cycle'
                                : t('notif.floatingNote')}{' '}
                            · {formatScratchpadTimestamp(notif.createdAt)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </>
              )}

              {notifications.length === 0 &&
                state.activities.slice(0, 6).map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => {
                      if (act.targetView === 'prayers' && !prayersEnabled) {
                        setSettingsOpen(true);
                      } else {
                        setView(act.targetView);
                      }
                      setNotifOpen(false);
                    }}
                    className="w-full text-start px-2 py-2.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                  >
                    <p className="text-sm font-bold leading-snug">{act.headline}</p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--mut)' }}>
                      {act.detail}
                    </p>
                  </button>
                ))}
            </div>
          </div>
        )}

        {/* Locked Account & Appearance Menu */}
        {menuOpen && (
          <div
            data-testid="topbar-account-menu"
            className="glass-popover absolute end-0 top-12 min-w-[255px] rounded-[22px] p-2 z-[60] text-start [text-shadow:none]"
            style={{ color: 'var(--ink)' }}
          >
            <div
              className="px-3 py-2.5 mb-1.5 rounded-2xl border text-xs space-y-1"
              style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
            >
              <p className="font-extrabold flex items-center gap-1.5">
                <Lock className="w-3 h-3 shrink-0" style={{ color: 'var(--acc)' }} />
                <span className="truncate">{activeDisplayName}</span>
              </p>
              <p className="text-[11px] truncate" style={{ color: 'var(--mut)' }}>
                {user?.email || 'Private account locked'}
              </p>
              <p className="text-[11px] font-bold pt-1 border-t" style={{ borderColor: 'var(--line)', color: 'var(--acc)' }}>
                {pairStatus?.paired && pairStatus.partner
                  ? t('topbar.pairedWith', { name: pairStatus.partner.displayName })
                  : t('topbar.notPairedYet')}
              </p>
            </div>

            {!pairStatus?.paired && (
              <button
                type="button"
                onClick={() => {
                  reopenPairingScreen();
                  setMenuOpen(false);
                }}
                className="flex items-center gap-2 w-full px-3.5 py-2.5 mb-1 rounded-xl text-start text-sm font-bold transition-colors"
                style={{ background: 'var(--soft)', color: 'var(--acc)' }}
              >
                <HeartHandshake className="w-4 h-4 shrink-0" />
                <span>{t('topbar.pairOneToOne')}</span>
              </button>
            )}

            <p className="px-3 pt-1.5 pb-1 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
              {t('topbar.appearance')}
            </p>
            <button
              type="button"
              onClick={() => {
                updateSettings({ themeMode: 'light' });
                setMenuOpen(false);
              }}
              className="flex items-center justify-between w-full px-3.5 py-2 rounded-xl text-start text-sm font-semibold hover:bg-[var(--soft)]"
            >
              <span>☀️ {t('theme.light')}</span>
              {theme === 'light' && <span className="text-xs font-extrabold" style={{ color: 'var(--acc)' }}>{t('common.active')}</span>}
            </button>
            <button
              type="button"
              onClick={() => {
                updateSettings({ themeMode: 'dark' });
                setMenuOpen(false);
              }}
              className="flex items-center justify-between w-full px-3.5 py-2 rounded-xl text-start text-sm font-semibold hover:bg-[var(--soft)]"
            >
              <span>🌙 {t('theme.dark')}</span>
              {theme === 'dark' && <span className="text-xs font-extrabold" style={{ color: 'var(--acc)' }}>{t('common.active')}</span>}
            </button>
            <button
              type="button"
              data-testid="menu-wallpaper-btn"
              onClick={() => {
                setPickerOpen(true);
                setMenuOpen(false);
              }}
              className="flex items-center justify-between gap-2 w-full px-3.5 py-2 rounded-xl text-start text-sm font-semibold hover:bg-[var(--soft)]"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <ImageIcon className="w-4 h-4 shrink-0" style={{ color: 'var(--acc)' }} />
                <span className="truncate">{t('topbar.wallpaper')}</span>
              </span>
              <span className="text-[11px] font-bold truncate max-w-[85px]" style={{ color: 'var(--mut)' }}>
                {activeWallpaper.name}
              </span>
            </button>
            <button
              type="button"
              data-testid="menu-appearance-studio-btn"
              onClick={() => {
                openAppearanceStudio('appearance');
                setMenuOpen(false);
              }}
              className="flex items-center justify-between gap-2 w-full px-3.5 py-2 rounded-xl text-start text-sm font-semibold hover:bg-[var(--soft)]"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Palette className="w-4 h-4 shrink-0" style={{ color: 'var(--acc)' }} />
                <span className="truncate">Glass, Fonts &amp; Motion</span>
              </span>
            </button>

            <div className="my-1.5 border-t" style={{ borderColor: 'var(--line)' }} />

            <div className="px-2 py-1">
              <PWAInstallButton compact />
            </div>

            <button
              type="button"
              data-testid="menu-settings-btn"
              onClick={() => {
                setSettingsOpen(true);
                setMenuOpen(false);
              }}
              className="flex items-center gap-2 w-full px-3.5 py-2.5 rounded-xl text-start text-sm font-semibold hover:bg-[var(--soft)]"
            >
              <Settings className="w-4 h-4" />
              <span>{t('topbar.settings')}</span>
            </button>

            <button
              type="button"
              data-testid="topbar-signout-btn"
              onClick={() => {
                void logout();
                setMenuOpen(false);
              }}
              className="flex items-center gap-2 w-full px-3.5 py-2.5 rounded-xl text-start text-sm font-semibold hover:bg-[var(--soft)]"
            >
              <LogOut className="w-4 h-4" />
              <span>{t('common.signOut')}</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
