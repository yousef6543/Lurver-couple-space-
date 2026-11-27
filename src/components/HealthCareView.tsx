import React, { useState } from 'react';
import { CalendarHeart, HeartHandshake } from 'lucide-react';
import { TopBar } from './TopBar';
import { PeriodCareTab } from './PeriodCareTab';
import { CancerCareTab } from './CancerCareTab';

type HealthHubTab = 'period' | 'cancer';

export function HealthCareView() {
  const [activeHub, setActiveHub] = useState<HealthHubTab>('period');

  return (
    <div className="max-w-[1160px] mx-auto space-y-5">
      <TopBar subtitle="Health & Care" />

      {/* Top Hub Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div
          role="tablist"
          aria-label="Health and Care hubs"
          className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-[22px] border"
          style={{ background: 'var(--card)', borderColor: 'var(--line)' }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeHub === 'period'}
            onClick={() => setActiveHub('period')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[16px] text-sm font-extrabold transition-colors min-h-[44px]"
            style={{
              background: activeHub === 'period' ? 'var(--acc)' : 'transparent',
              color: activeHub === 'period' ? 'var(--card)' : 'var(--ink)',
            }}
          >
            <CalendarHeart className="w-4 h-4" />
            <span>Period & Cycle</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeHub === 'cancer'}
            onClick={() => setActiveHub('cancer')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[16px] text-sm font-extrabold transition-colors min-h-[44px]"
            style={{
              background: activeHub === 'cancer' ? 'var(--acc)' : 'transparent',
              color: activeHub === 'cancer' ? 'var(--card)' : 'var(--ink)',
            }}
          >
            <HeartHandshake className="w-4 h-4" />
            <span>Cancer Care & Support</span>
          </button>
        </div>

        <p className="text-xs font-semibold px-3.5 py-1.5 rounded-full bg-black/35 text-white/95 backdrop-blur-sm self-start sm:self-auto">
          Private partner care space · synced live between Syasya & Yousef
        </p>
      </div>

      {activeHub === 'period' ? <PeriodCareTab /> : <CancerCareTab />}
    </div>
  );
}
