import React from 'react';
import { BellRing, HeartPulse, StickyNote, X } from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import { useOverlayNotes } from '../context/OverlayNotesContext';

export function LiveNotificationBanner() {
  const {
    liveAlertBanner,
    dismissLiveAlertBanner,
    markNotificationsRead,
    openHealthHub,
  } = useSpace();
  const { setTrayOpen } = useOverlayNotes();

  if (!liveAlertBanner) return null;

  const isHealth = liveAlertBanner.category === 'health';

  const handleOpen = () => {
    markNotificationsRead([liveAlertBanner.id]);
    dismissLiveAlertBanner();
    if (isHealth) {
      openHealthHub(liveAlertBanner.hub ?? 'period');
    } else {
      setTrayOpen(true);
    }
  };

  return (
    <aside
      role="status"
      aria-live="polite"
      data-testid="live-partner-notification"
      className="glass-popover fixed top-4 right-4 z-[75] w-[min(370px,calc(100vw-2rem))] rounded-[24px] p-4"
      style={{
        color: 'var(--ink)',
        borderColor: 'var(--acc)',
      }}
    >
      <div className="flex items-start gap-3">
        <div
          className="w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 border"
          style={{ background: 'var(--soft)', color: 'var(--acc)', borderColor: 'var(--line)' }}
        >
          {isHealth ? <HeartPulse className="w-5 h-5" /> : <StickyNote className="w-5 h-5" />}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.07em]" style={{ color: 'var(--acc)' }}>
            <BellRing className="w-3.5 h-3.5" />
            <span>{isHealth ? 'Health & Care Update' : 'New Floating Note'}</span>
          </div>
          <p className="text-sm font-extrabold leading-snug mt-0.5">{liveAlertBanner.headline}</p>
          <p className="text-xs mt-0.5 leading-relaxed line-clamp-2" style={{ color: 'var(--mut)' }}>
            {liveAlertBanner.detail}
          </p>
          <div className="flex items-center gap-2 mt-2.5">
            <button
              type="button"
              onClick={handleOpen}
              className="px-3.5 py-1.5 rounded-full text-xs font-extrabold min-h-[34px]"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
            >
              {isHealth ? 'Open Health & Care' : 'View Notes'}
            </button>
            <button
              type="button"
              onClick={() => {
                markNotificationsRead([liveAlertBanner.id]);
                dismissLiveAlertBanner();
              }}
              className="px-3 py-1.5 rounded-[12px] text-xs font-bold border min-h-[34px]"
              style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
            >
              Dismiss
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={dismissLiveAlertBanner}
          aria-label="Close live notification"
          className="p-1.5 rounded-full hover:bg-black/5"
          style={{ color: 'var(--mut)' }}
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}
