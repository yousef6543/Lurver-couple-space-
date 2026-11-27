import React, { useEffect, useRef, useState } from 'react';
import { Bell, ChevronDown, LogIn, LogOut, Search, Settings, Sparkles } from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import { useAuth } from '../context/AuthContext';
import { getGreeting } from '../utils/spaceLogic';

export function TopBar({ subtitle }: { subtitle?: string }) {
  const {
    activePartner,
    setThemeMode,
    setSearchOpen,
    setSettingsOpen,
    openPlanner,
    state,
    setView,
  } = useSpace();
  const { user, signInWithGoogle, logout } = useAuth();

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

  return (
    <header className="relative z-50 flex flex-wrap items-start justify-between gap-4 text-white [text-shadow:0_1px_14px_rgba(0,0,0,0.32)]">
      <div>
        <small className="text-[15px] sm:text-[16px] font-medium block">{formattedDate}</small>
        <h1 className="text-[26px] sm:text-[34px] lg:text-[42px] font-extrabold tracking-[-0.02em] leading-[1.1] mt-1.5">
          {subtitle || `${getGreeting(now)}, Syasya & Yousef`}
        </h1>
      </div>

      <div ref={wrapRef} className="flex items-center gap-2 sm:gap-3 relative pt-1 whitespace-nowrap">
        <button
          type="button"
          onClick={() => openPlanner()}
          aria-label="Think together planner"
          title="Deep Thinking Planner"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-semibold bg-black/30 hover:bg-black/45 border border-white/15 backdrop-blur-sm transition-colors"
        >
          <Sparkles className="w-4 h-4" />
          <span className="hidden sm:inline">Think together</span>
        </button>

        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label="Search shared space"
          title="Search (Ctrl+K)"
          className="w-9 h-9 rounded-full flex items-center justify-center bg-black/30 hover:bg-black/45 border border-white/15 backdrop-blur-sm transition-colors"
        >
          <Search className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setNotifOpen((o) => !o);
            setMenuOpen(false);
          }}
          aria-label="Shared activity updates"
          title="Recent activity"
          className="relative w-9 h-9 rounded-full flex items-center justify-center bg-black/30 hover:bg-black/45 border border-white/15 backdrop-blur-sm transition-colors"
        >
          <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
          {state.activities.length > 0 && (
            <span className="w-2.5 h-2.5 rounded-full border-[1.5px] border-white bg-[#ffe5e8] absolute top-1.5 right-1.5" />
          )}
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen((o) => !o);
            setNotifOpen(false);
          }}
          className="inline-flex items-center gap-1.5 pl-3.5 pr-2.5 py-1.5 rounded-full font-semibold text-sm sm:text-[15px] bg-black/30 hover:bg-black/45 border border-white/15 backdrop-blur-sm transition-colors"
        >
          <span>{activePartner}</span>
          <ChevronDown className="w-4 h-4" />
        </button>

        {/* Activity Popover */}
        {notifOpen && (
          <div
            className="absolute right-0 top-12 w-80 max-w-[calc(100vw-2rem)] rounded-2xl p-3 shadow-2xl z-[60] border text-left whitespace-normal [text-shadow:none]"
            style={{ background: 'var(--card)', color: 'var(--ink)', borderColor: 'var(--line)' }}
          >
            <div className="flex items-center justify-between px-2 pb-2 border-b" style={{ borderColor: 'var(--line)' }}>
              <span className="font-extrabold text-sm">Recent shared activity</span>
              <span className="text-xs font-semibold" style={{ color: 'var(--mut)' }}>
                {state.activities.length} updates
              </span>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y mt-1" style={{ borderColor: 'var(--line)' }}>
              {state.activities.slice(0, 6).map((act) => (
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

        {/* User / Theme Switcher & Account Menu */}
        {menuOpen && (
          <div
            className="absolute right-0 top-12 min-w-[210px] rounded-2xl p-1.5 shadow-2xl z-[60] border text-left [text-shadow:none]"
            style={{ background: 'var(--card)', color: 'var(--ink)', borderColor: 'var(--line)' }}
          >
            <p className="px-3 pt-1.5 pb-1 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
              Switch space theme
            </p>
            <button
              type="button"
              onClick={() => {
                setThemeMode('light');
                setMenuOpen(false);
              }}
              className="block w-full px-3.5 py-2.5 rounded-xl text-left text-sm font-semibold hover:bg-[var(--soft)]"
            >
              🍓 Syasya (Light)
            </button>
            <button
              type="button"
              onClick={() => {
                setThemeMode('dark');
                setMenuOpen(false);
              }}
              className="block w-full px-3.5 py-2.5 rounded-xl text-left text-sm font-semibold hover:bg-[var(--soft)]"
            >
              🌵 Yousef (Dark)
            </button>

            <div className="my-1.5 border-t" style={{ borderColor: 'var(--line)' }} />

            {user ? (
              <button
                type="button"
                onClick={() => {
                  void logout();
                  setMenuOpen(false);
                }}
                className="flex items-center gap-2 w-full px-3.5 py-2.5 rounded-xl text-left text-sm font-semibold hover:bg-[var(--soft)]"
              >
                <LogOut className="w-4 h-4" />
                <span>{user.isGuest ? 'Exit guest mode' : 'Sign out Google'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  void signInWithGoogle();
                  setMenuOpen(false);
                }}
                className="flex items-center gap-2 w-full px-3.5 py-2.5 rounded-xl text-left text-sm font-semibold hover:bg-[var(--soft)]"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign in with Google</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setSettingsOpen(true);
                setMenuOpen(false);
              }}
              className="flex items-center gap-2 w-full px-3.5 py-2.5 rounded-xl text-left text-sm font-semibold hover:bg-[var(--soft)]"
            >
              <Settings className="w-4 h-4" />
              <span>Space settings & backup</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
