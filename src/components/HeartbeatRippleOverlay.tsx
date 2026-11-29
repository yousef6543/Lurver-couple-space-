import React, { useEffect, useRef, useState } from 'react';
import { Heart } from 'lucide-react';
import {
  COUPLE_LIVE_EVENT_DOM_EVENT,
  type CoupleLiveEventMessage,
} from '../services/coupleSyncClient';
import { ambientAudio } from '../utils/ambientAudio';

interface ActivePulse {
  id: string;
  senderName: string;
  message: string;
}

export function HeartbeatRippleOverlay() {
  const [pulse, setPulse] = useState<ActivePulse | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const onLiveEvent = (e: Event) => {
      const detail = (e as CustomEvent<CoupleLiveEventMessage>).detail;
      if (!detail || detail.eventType !== 'HEARTBEAT_NUDGE') return;
      const senderName = detail.actorName || detail.actor || 'Your partner';
      const message =
        typeof detail.payload?.message === 'string' && detail.payload.message.trim()
          ? detail.payload.message.trim()
          : 'Thinking of you right now';

      ambientAudio.playHeartbeat();
      setPulse({
        id: `${detail.sentAt}_${Math.random().toString(36).slice(2, 5)}`,
        senderName,
        message,
      });

      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setPulse(null);
        timerRef.current = null;
      }, 4200);
    };

    window.addEventListener(COUPLE_LIVE_EVENT_DOM_EVENT, onLiveEvent);
    return () => {
      window.removeEventListener(COUPLE_LIVE_EVENT_DOM_EVENT, onLiveEvent);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (!pulse) return null;

  return (
    <div
      key={pulse.id}
      data-testid="heartbeat-ripple-overlay"
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[70] pointer-events-none flex items-center justify-center overflow-hidden"
    >
      {/* Concentric soft ambient ripples */}
      <span
        className="absolute w-44 h-44 rounded-full border-2 animate-ping"
        style={{
          borderColor: 'rgba(225, 29, 72, 0.35)',
          animationDuration: '1.8s',
        }}
      />
      <span
        className="absolute w-72 h-72 rounded-full border animate-ping"
        style={{
          borderColor: 'rgba(225, 29, 72, 0.22)',
          animationDuration: '2.4s',
          animationDelay: '220ms',
        }}
      />
      <span
        className="absolute w-[420px] h-[420px] rounded-full border animate-ping"
        style={{
          borderColor: 'rgba(225, 29, 72, 0.14)',
          animationDuration: '3.1s',
          animationDelay: '440ms',
        }}
      />

      {/* Gentle non-blocking center whisper card */}
      <div
        className="glass-popover relative px-6 py-4 rounded-[26px] border flex items-center gap-3.5 shadow-2xl max-w-[90vw]"
        style={{ borderColor: 'rgba(225, 29, 72, 0.35)' }}
      >
        <div
          className="w-11 h-11 rounded-full grid place-items-center shrink-0 animate-pulse"
          style={{ background: 'rgba(225, 29, 72, 0.14)', color: '#e11d48' }}
        >
          <Heart className="w-5 h-5 fill-current" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: '#e11d48' }}>
            Heartbeat from {pulse.senderName}
          </p>
          <p className="text-sm sm:text-base font-bold leading-snug mt-0.5 truncate" style={{ color: 'var(--ink)' }}>
            {pulse.message}
          </p>
        </div>
      </div>
    </div>
  );
}
