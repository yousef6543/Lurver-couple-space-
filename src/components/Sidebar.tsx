import React from 'react';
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
} from 'lucide-react';
import { useSpace, type AppView } from '../context/SpaceContext';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'tasks', label: 'Tasks', icon: Check },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'rooms', label: 'Rooms', icon: Clock },
  { id: 'money', label: 'Money', icon: Gem },
  { id: 'memories', label: 'Memories', icon: Heart },
  { id: 'health', label: 'Health & Care', icon: HeartPulse },
];

export function Sidebar() {
  const { view, setView, activeDisplayName, pairedPartnerName } = useSpace();
  const { user, pairStatus, reopenPairingScreen } = useAuth();

  const brandTitle = pairStatus?.paired
    ? `${activeDisplayName} × ${pairedPartnerName}`
    : `${activeDisplayName}’s Space`;

  return (
    <aside
      data-testid="primary-sidebar"
      className="glass-bar shrink-0 mx-2.5 mt-2.5 rounded-[24px] lg:mx-0 lg:mt-0 lg:rounded-none lg:border-y-0 lg:border-l-0 lg:sticky lg:top-0 lg:h-screen flex flex-col px-4 py-3 lg:px-[22px] lg:pt-[34px] lg:pb-[104px]"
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
            {pairStatus?.paired ? '1-to-1 Paired Space' : 'Waiting to pair'}
          </small>
        </div>
      </div>

      <nav
        aria-label="Primary navigation"
        className="flex lg:flex-col gap-0.5 sm:gap-1 lg:gap-1.5 mt-2.5 lg:mt-14 overflow-x-auto lg:overflow-visible pb-0.5 lg:pb-0 -mx-1 px-1 lg:mx-0 lg:px-0"
      >
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = view === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              aria-current={active ? 'page' : undefined}
              className="flex items-center gap-1.5 lg:gap-3.5 px-2 py-1.5 lg:px-[18px] lg:py-[13px] rounded-full lg:rounded-[18px] text-[12px] lg:text-[15px] font-semibold text-left whitespace-nowrap shrink-0 transition-all border"
              style={{
                background: active ? 'var(--soft)' : 'transparent',
                color: 'var(--ink)',
                borderColor: active ? 'var(--line)' : 'transparent',
                boxShadow: active ? 'inset 0 1px 0 rgba(255,255,255,0.28)' : 'none',
              }}
            >
              <Icon className="w-3.5 h-3.5 lg:w-5 lg:h-5 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      <div
        className="hidden lg:grid gap-2.5 mt-auto pt-[18px] border-t text-sm font-medium"
        style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
      >
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full inline-block shrink-0" style={{ background: 'var(--ok)' }} />
          <span className="truncate">{activeDisplayName} · signed in</span>
        </div>
        {pairStatus?.paired && pairStatus.partner ? (
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full inline-block shrink-0" style={{ background: 'var(--acc)' }} />
            <span className="truncate">{pairStatus.partner.displayName} · paired</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={reopenPairingScreen}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-extrabold border transition-colors"
            style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--acc)' }}
          >
            <HeartHandshake className="w-3.5 h-3.5 shrink-0" />
            <span>Pair 1-to-1 with partner</span>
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
