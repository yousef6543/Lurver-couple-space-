import React from 'react';
import { BellRing, CalendarHeart, HeartHandshake, HeartPulse } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSpace } from '../context/SpaceContext';
import { TopBar } from './TopBar';
import { GeneralHealthTab } from './GeneralHealthTab';
import { PeriodCareTab } from './PeriodCareTab';
import { CancerCareTab } from './CancerCareTab';

export function HealthCareView() {
  const { canAccessCancerCare } = useAuth();
  const {
    healthHub,
    setHealthHub,
    browserNotifPermission,
    requestBrowserNotifications,
  } = useSpace();

  const effectiveHub = healthHub === 'cancer' && !canAccessCancerCare ? 'general' : healthHub;

  return (
    <div className="max-w-[1160px] mx-auto space-y-5" data-testid="health-care-view">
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
            data-testid="health-tab-general"
            aria-selected={effectiveHub === 'general'}
            onClick={() => setHealthHub('general')}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-extrabold transition-all min-h-[44px] ${
              effectiveHub === 'general' ? 'shadow-md' : 'glass-pill'
            }`}
            style={{
              background: effectiveHub === 'general' ? 'var(--acc)' : undefined,
              color: effectiveHub === 'general' ? 'var(--acc-ink)' : 'var(--ink)',
            }}
          >
            <HeartPulse className="w-4 h-4" />
            <span>Health &amp; Wellness</span>
          </button>

          <button
            type="button"
            role="tab"
            data-testid="health-tab-period"
            aria-selected={effectiveHub === 'period'}
            onClick={() => setHealthHub('period')}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-extrabold transition-all min-h-[44px] ${
              effectiveHub === 'period' ? 'shadow-md' : 'glass-pill'
            }`}
            style={{
              background: effectiveHub === 'period' ? 'var(--acc)' : undefined,
              color: effectiveHub === 'period' ? 'var(--acc-ink)' : 'var(--ink)',
            }}
          >
            <CalendarHeart className="w-4 h-4" />
            <span>Period &amp; Cycle</span>
          </button>

          {canAccessCancerCare && (
            <button
              type="button"
              role="tab"
              data-testid="health-tab-cancer"
              aria-selected={effectiveHub === 'cancer'}
              onClick={() => setHealthHub('cancer')}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-extrabold transition-all min-h-[44px] ${
                effectiveHub === 'cancer' ? 'shadow-md' : 'glass-pill'
              }`}
              style={{
                background: effectiveHub === 'cancer' ? 'var(--acc)' : undefined,
                color: effectiveHub === 'cancer' ? 'var(--acc-ink)' : 'var(--ink)',
              }}
            >
              <HeartHandshake className="w-4 h-4" />
              <span>Cancer Care &amp; Support</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <p
            className="glass-pill text-xs font-semibold px-4 py-2 rounded-full"
            style={{ color: 'var(--ink)' }}
          >
            Optional &amp; private · you choose what to share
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

      {effectiveHub === 'general' ? (
        <GeneralHealthTab />
      ) : effectiveHub === 'period' ? (
        <PeriodCareTab />
      ) : (
        <CancerCareTab />
      )}
    </div>
  );
}
