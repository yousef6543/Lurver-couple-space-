import React from 'react';
import { BellRing, CalendarHeart, HeartHandshake } from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import { TopBar } from './TopBar';
import { PeriodCareTab } from './PeriodCareTab';
import { CancerCareTab } from './CancerCareTab';

export function HealthCareView() {
  const {
    healthHub,
    setHealthHub,
    browserNotifPermission,
    requestBrowserNotifications,
  } = useSpace();

  return (
    <div className="max-w-[1160px] mx-auto space-y-5">
      <TopBar subtitle="Health & Care" />

      {/* Top Hub Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div
          role="tablist"
          aria-label="Health and Care hubs"
          className="inline-flex flex-wrap items-center gap-2.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={healthHub === 'period'}
            onClick={() => setHealthHub('period')}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-extrabold transition-all min-h-[44px] ${
              healthHub === 'period' ? 'shadow-md' : 'glass-pill'
            }`}
            style={{
              background: healthHub === 'period' ? 'var(--acc)' : undefined,
              color: healthHub === 'period' ? 'var(--acc-ink)' : 'var(--ink)',
            }}
          >
            <CalendarHeart className="w-4 h-4" />
            <span>Period & Cycle</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={healthHub === 'cancer'}
            onClick={() => setHealthHub('cancer')}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-extrabold transition-all min-h-[44px] ${
              healthHub === 'cancer' ? 'shadow-md' : 'glass-pill'
            }`}
            style={{
              background: healthHub === 'cancer' ? 'var(--acc)' : undefined,
              color: healthHub === 'cancer' ? 'var(--acc-ink)' : 'var(--ink)',
            }}
          >
            <HeartHandshake className="w-4 h-4" />
            <span>Cancer Care & Support</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <p
            className="glass-pill text-xs font-semibold px-4 py-2 rounded-full"
            style={{ color: 'var(--ink)' }}
          >
            Live sync & instant partner alerts active
          </p>
          {browserNotifPermission === 'default' && (
            <button
              type="button"
              onClick={() => void requestBrowserNotifications()}
              className="glass-pill inline-flex items-center gap-1.5 text-xs font-extrabold px-3.5 py-1.5 rounded-full min-h-[34px]"
              style={{ color: 'var(--acc)' }}
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>Enable device alerts</span>
            </button>
          )}
        </div>
      </div>

      {healthHub === 'period' ? <PeriodCareTab /> : <CancerCareTab />}
    </div>
  );
}
