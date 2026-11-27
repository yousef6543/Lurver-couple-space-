import React from 'react';
import {
  Calendar,
  Check,
  Clock,
  Gem,
  Heart,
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
  const { view, setView } = useSpace();
  const { user } = useAuth();

  return (
    <aside
      className="lg:sticky lg:top-0 lg:h-screen flex flex-col px-4 py-3.5 lg:px-[22px] lg:pt-[34px] lg:pb-[92px] border-b lg:border-b-0 lg:border-r"
      style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
    >
      <div className="flex items-center justify-between lg:block">
        <div>
          <strong className="block text-[20px] lg:text-[22px] font-extrabold tracking-tight leading-tight">
            Syasya × Yousef
          </strong>
          <small
            className="block text-[11px] lg:text-[12px] tracking-[0.08em] uppercase font-semibold"
            style={{ color: 'var(--mut)' }}
          >
            Your shared space
          </small>
        </div>
      </div>

      <nav
        aria-label="Primary navigation"
        className="flex lg:flex-col gap-1 lg:gap-1.5 mt-3 lg:mt-14 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0 -mx-1 px-1 lg:mx-0 lg:px-0"
      >
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = view === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              aria-current={active ? 'page' : undefined}
              className="flex items-center gap-1.5 lg:gap-3.5 px-3 py-2 lg:px-[18px] lg:py-[14px] rounded-[16px] lg:rounded-[18px] text-[13px] lg:text-[16px] font-semibold text-left whitespace-nowrap shrink-0 transition-colors"
              style={{
                background: active ? 'var(--soft)' : 'transparent',
                color: active ? 'var(--acc)' : 'var(--ink)',
              }}
            >
              <Icon className="w-4 h-4 lg:w-5 lg:h-5 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      <div
        className="hidden lg:grid gap-3 mt-auto pt-[18px] border-t text-sm font-medium"
        style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
      >
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: 'var(--ok)' }} />
          <span>Syasya · online</span>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: 'var(--ok)' }} />
          <span>Yousef · online</span>
        </div>
        {user && (
          <div className="pt-2 border-t text-xs truncate" style={{ borderColor: 'var(--line)' }}>
            {user.isGuest ? 'Guest' : 'Google'}: {user.displayName || user.email}
          </div>
        )}
      </div>
    </aside>
  );
}
