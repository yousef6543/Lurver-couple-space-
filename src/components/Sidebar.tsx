import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  Clock,
  Gem,
  Heart,
  HeartHandshake,
  HeartPulse,
  Home,
  MessageSquare,
  MoonStar,
  Send,
} from 'lucide-react';
import { useSpace, type AppView } from '../context/SpaceContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { fetchTelegramUnreadSummary } from '../services/telegramClient';
import { PWAInstallButton } from './PWAInstallButton';

export function Sidebar() {
  const { view, setView, activeDisplayName, pairedPartnerName, prayersEnabled } = useSpace();
  const { user, pairStatus, reopenPairingScreen, getIdToken } = useAuth();
  const { t } = useLanguage();
  const [tgUnreadCount, setTgUnreadCount] = useState(0);

  useEffect(() => {
    if (!user || user.isGuest) {
      setTgUnreadCount(0);
      return;
    }
    let active = true;
    const loadUnread = async () => {
      const summary = await fetchTelegramUnreadSummary(getIdToken);
      if (active) {
        setTgUnreadCount(summary.connected ? summary.unreadTotal : 0);
      }
    };
    void loadUnread();
    const iv = window.setInterval(() => void loadUnread(), 30_000);
    return () => {
      active = false;
      window.clearInterval(iv);
    };
  }, [user, getIdToken, view]);

  const navItems: Array<{ id: AppView; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'home', label: t('nav.home'), icon: Home },
    { id: 'chat', label: t('nav.chat'), icon: MessageSquare },
    { id: 'telegram', label: 'Telegram', icon: Send, badge: tgUnreadCount > 0 ? tgUnreadCount : undefined },
    { id: 'tasks', label: t('nav.tasks'), icon: Check },
    { id: 'calendar', label: t('nav.calendar'), icon: Calendar },
    { id: 'rooms', label: t('nav.rooms'), icon: Clock },
    { id: 'money', label: t('nav.money'), icon: Gem },
    { id: 'memories', label: t('nav.memories'), icon: Heart },
    { id: 'health', label: t('nav.health'), icon: HeartPulse },
  ];

  // Strictly opt-in: Muslim Prayers navigation item NEVER appears unless explicitly enabled by the user.
  if (prayersEnabled) {
    navItems.push({ id: 'prayers', label: t('nav.prayers'), icon: MoonStar });
  }

  const brandTitle = pairStatus?.paired
    ? `${activeDisplayName} × ${pairedPartnerName}`
    : t('sidebar.soloSpace', { name: activeDisplayName });

  return (
    <aside
      data-testid="primary-sidebar"
      className="glass-bar shrink-0 mx-2.5 mt-2.5 rounded-[24px] lg:mx-0 lg:mt-0 lg:rounded-none lg:border-y-0 lg:border-s-0 lg:sticky lg:top-0 lg:h-screen flex flex-col px-4 py-3 lg:px-[22px] lg:pt-[34px] lg:pb-[104px]"
    >
      <div className="flex items-center justify-between lg:block">
        <div>
          <strong className="block text-[20px] lg:text-[22px] font-extrabold tracking-tight leading-tight truncate">
            {brandTitle}
          </strong>
          <small
            className="block text-[11px] lg:text-[12px] tracking-[0.08em] uppercase font-semibold"
            style={{ color: 'var(--mut)' }}
          >
            {pairStatus?.paired ? t('sidebar.pairedSpace') : t('sidebar.waitingToPair')}
          </small>
        </div>
      </div>

      <nav
        aria-label="Primary navigation"
        className="flex lg:flex-col gap-0.5 sm:gap-1 lg:gap-1.5 mt-2.5 lg:mt-10 overflow-x-auto lg:overflow-y-auto pb-0.5 lg:pb-2 -mx-1 px-1 lg:mx-0 lg:px-0"
      >
        {navItems.map(({ id, label, icon: Icon, badge }) => {
          const active = view === id;
          return (
            <button
              key={id}
              type="button"
              data-testid={`nav-item-${id}`}
              onClick={() => setView(id)}
              aria-current={active ? 'page' : undefined}
              className="dock-nav-btn flex items-center gap-1.5 lg:gap-3.5 px-2 py-1.5 lg:px-[18px] lg:py-[12px] rounded-full lg:rounded-[18px] text-[12px] lg:text-[15px] font-semibold text-start whitespace-nowrap shrink-0 transition-all border"
              style={{
                background: active ? 'var(--soft)' : 'transparent',
                color: 'var(--ink)',
                borderColor: active ? 'var(--line)' : 'transparent',
                boxShadow: active ? 'inset 0 1px 0 rgba(255,255,255,0.28)' : 'none',
              }}
            >
              <Icon className="w-3.5 h-3.5 lg:w-5 lg:h-5 shrink-0" />
              <span className="flex-1">{label}</span>
              {typeof badge === 'number' && badge > 0 && (
                <span
                  data-testid={`nav-badge-${id}`}
                  className="min-w-[20px] h-[20px] px-1.5 rounded-full text-[10px] font-extrabold leading-[20px] text-center tabular-nums"
                  style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                >
                  {badge > 99 ? '99+' : badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div
        className="hidden lg:grid gap-2.5 mt-auto pt-[18px] border-t text-sm font-medium"
        style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
      >
        <PWAInstallButton />
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full inline-block shrink-0" style={{ background: 'var(--ok)' }} />
          <span className="truncate">{t('sidebar.signedIn', { name: activeDisplayName })}</span>
        </div>
        {pairStatus?.paired && pairStatus.partner ? (
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full inline-block shrink-0" style={{ background: 'var(--acc)' }} />
            <span className="truncate">{t('sidebar.paired', { name: pairStatus.partner.displayName })}</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={reopenPairingScreen}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-extrabold border transition-colors"
            style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--acc)' }}
          >
            <HeartHandshake className="w-3.5 h-3.5 shrink-0" />
            <span>{t('sidebar.pairBtn')}</span>
          </button>
        )}
        {user?.email && (
          <div className="pt-2 border-t text-xs truncate" style={{ borderColor: 'var(--line)' }}>
            {user.email}
          </div>
        )}
      </div>
    </aside>
  );
}
