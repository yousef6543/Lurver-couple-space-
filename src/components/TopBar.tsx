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
  Search,
  Settings,
  Sparkles,
} from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import { useAuth } from '../context/AuthContext';
import { useOverlayNotes } from '../context/OverlayNotesContext';
import { useWallpaper } from '../context/WallpaperContext';
import { formatScratchpadTimestamp, getGreeting } from '../utils/spaceLogic';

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
  } = useSpace();
  const { user, pairStatus, reopenPairingScreen, logout } = useAuth();
  const { setTrayOpen } = useOverlayNotes();
  const { activeWallpaper, setPickerOpen } = useWallpaper();

  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const now = new Date();
  const formattedDate = now.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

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
    ? `${getGreeting(now)}, ${activeDisplayName} & ${pairedPartnerName}`
    : `${getGreeting(now)}, ${activeDisplayName}`;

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
          aria-label="Think together planner"
          title="Deep Thinking Planner"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-semibold bg-black/25 hover:bg-black/38 border border-white/30 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-colors"
        >
          <Sparkles className="w-4 h-4" />
          <span className="hidden sm:inline">Think together</span>
        </button>

        <button
          type="button"
          data-testid="topbar-wallpaper-btn"
          onClick={() => {
            setMenuOpen(false);
            setNotifOpen(false);
            setPickerOpen(true);
          }}
          aria-label="Change background wallpaper"
          title={`Wallpaper: ${activeWallpaper.name}`}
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
              ? `Shared notifications (${unreadNotificationCount} unread)`
              : 'Shared activity updates'
          }
          title="Partner notifications & recent activity"
          className="relative w-9 h-9 rounded-full flex items-center justify-center bg-black/25 hover:bg-black/38 border border-white/30 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-colors"
        >
          <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
          {unreadNotificationCount > 0 ? (
            <span
              data-testid="topbar-unread-badge"
              className="min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-extrabold leading-[18px] text-center bg-[#e11d48] text-white border border-white absolute -top-1 -right-1 tabular-nums"
            >
              {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
            </span>
          ) : state.activities.length > 0 ? (
            <span className="w-2.5 h-2.5 rounded-full border-[1.5px] border-white bg-[#ffe5e8] absolute top-1.5 right-1.5" />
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
          className="inline-flex items-center gap-1.5 pl-3.5 pr-2.5 py-1.5 rounded-full font-semibold text-sm sm:text-[15px] bg-black/25 hover:bg-black/38 border border-white/30 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-colors"
        >
          <span className="max-w-[120px] truncate">{activeDisplayName}</span>
          <Lock className="w-3 h-3 opacity-85 shrink-0" aria-hidden="true" />
          <ChevronDown className="w-4 h-4 shrink-0" />
        </button>

        {/* Notifications & Activity Popover */}
        {notifOpen && (
          <div
            data-testid="topbar-notifications-popover"
            className="glass-popover absolute right-0 top-12 w-96 max-w-[calc(100vw-2rem)] rounded-[22px] p-3 z-[60] text-left whitespace-normal [text-shadow:none]"
            style={{ color: 'var(--ink)' }}
          >
            <div className="flex items-center justify-between gap-2 px-2 pb-2 border-b" style={{ borderColor: 'var(--line)' }}>
              <div>
                <span className="font-extrabold text-sm">Partner notifications</span>
                <p className="text-[11px] font-semibold" style={{ color: 'var(--mut)' }}>
                  Health & Care + Floating Notes live feed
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
                  <span>Mark read</span>
                </button>
              )}
            </div>

            {browserNotifPermission === 'default' && (
              <div
                className="mt-2 px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2"
                style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
              >
                <span className="text-[11px] font-semibold" style={{ color: 'var(--mut)' }}>
                  Get instant alerts when your partner updates Health & Care
                </span>
                <button
                  type="button"
                  onClick={() => void requestBrowserNotifications()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold shrink-0"
                  style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                >
                  <BellRing className="w-3 h-3" />
                  <span>Enable</span>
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
                          if (notif.category === 'health') {
                            openHealthHub(notif.hub ?? 'period');
                          } else {
                            setTrayOpen(true);
                          }
                        }}
                        className="w-full text-left px-2.5 py-2.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 transition-colors flex items-start gap-2.5"
                      >
                        <span
                          className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                          style={{
                            background: isUnread ? 'var(--acc)' : 'transparent',
                            border: isUnread ? 'none' : '1px solid var(--line)',
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-bold leading-snug">{notif.headline}</p>
                          <p className="text-xs mt-0.5 line-clamp-2" style={{ color: 'var(--mut)' }}>
                            {notif.detail}
                          </p>
                          <p className="text-[10px] font-semibold mt-1" style={{ color: 'var(--mut)' }}>
                            {notif.category === 'health'
                              ? notif.hub === 'cancer'
                                ? 'Cancer Care'
                                : 'Period & Cycle'
                              : 'Floating Note'}{' '}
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
                      setView(act.targetView);
                      setNotifOpen(false);
                    }}
                    className="w-full text-left px-2 py-2.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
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

        {/* Locked Account & Appearance Menu (NO partner account switching) */}
        {menuOpen && (
          <div
            data-testid="topbar-account-menu"
            className="glass-popover absolute right-0 top-12 min-w-[255px] rounded-[22px] p-2 z-[60] text-left [text-shadow:none]"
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
                  ? `Paired 1-to-1 with ${pairStatus.partner.displayName}`
                  : 'Not paired with a partner yet'}
              </p>
            </div>

            {!pairStatus?.paired && (
              <button
                type="button"
                onClick={() => {
                  reopenPairingScreen();
                  setMenuOpen(false);
                }}
                className="flex items-center gap-2 w-full px-3.5 py-2.5 mb-1 rounded-xl text-left text-sm font-bold transition-colors"
                style={{ background: 'var(--soft)', color: 'var(--acc)' }}
              >
                <HeartHandshake className="w-4 h-4 shrink-0" />
                <span>Pair with partner (1-to-1)</span>
              </button>
            )}

            <p className="px-3 pt-1.5 pb-1 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
              Appearance theme
            </p>
            <button
              type="button"
              onClick={() => {
                setThemeMode('light');
                setMenuOpen(false);
              }}
              className="flex items-center justify-between w-full px-3.5 py-2 rounded-xl text-left text-sm font-semibold hover:bg-[var(--soft)]"
            >
              <span>☀️ Light theme</span>
              {theme === 'light' && <span className="text-xs font-extrabold" style={{ color: 'var(--acc)' }}>Active</span>}
            </button>
            <button
              type="button"
              onClick={() => {
                setThemeMode('dark');
                setMenuOpen(false);
              }}
              className="flex items-center justify-between w-full px-3.5 py-2 rounded-xl text-left text-sm font-semibold hover:bg-[var(--soft)]"
            >
              <span>🌙 Dark theme</span>
              {theme === 'dark' && <span className="text-xs font-extrabold" style={{ color: 'var(--acc)' }}>Active</span>}
            </button>
            <button
              type="button"
              data-testid="menu-wallpaper-btn"
              onClick={() => {
                setPickerOpen(true);
                setMenuOpen(false);
              }}
              className="flex items-center justify-between gap-2 w-full px-3.5 py-2 rounded-xl text-left text-sm font-semibold hover:bg-[var(--soft)]"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <ImageIcon className="w-4 h-4 shrink-0" style={{ color: 'var(--acc)' }} />
                <span className="truncate">Background wallpaper</span>
              </span>
              <span className="text-[11px] font-bold truncate max-w-[85px]" style={{ color: 'var(--mut)' }}>
                {activeWallpaper.name}
              </span>
            </button>

            <div className="my-1.5 border-t" style={{ borderColor: 'var(--line)' }} />

            <button
              type="button"
              onClick={() => {
                setSettingsOpen(true);
                setMenuOpen(false);
              }}
              className="flex items-center gap-2 w-full px-3.5 py-2.5 rounded-xl text-left text-sm font-semibold hover:bg-[var(--soft)]"
            >
              <Settings className="w-4 h-4" />
              <span>Pairing, settings &amp; backup</span>
            </button>

            <button
              type="button"
              data-testid="topbar-signout-btn"
              onClick={() => {
                void logout();
                setMenuOpen(false);
              }}
              className="flex items-center gap-2 w-full px-3.5 py-2.5 rounded-xl text-left text-sm font-semibold hover:bg-[var(--soft)]"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign out</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
