import React, { useEffect, useRef, useState } from 'react';
import { Film, Pause, Play, Search, Sparkles, Video } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSpace } from '../context/SpaceContext';
import {
  COUPLE_LIVE_EVENT_DOM_EVENT,
  type CoupleLiveEventMessage,
} from '../services/coupleSyncClient';
import { createEmptyCinemaState } from '../utils/creativeSpaceLogic';
import { loadYouTubeIframeApi } from '../utils/youtubeIframeLoader';
import type { YTPlayerInstance } from './YouTubePlayer';

interface FloatingReaction {
  id: string;
  emoji: string;
  actorName: string;
  leftPct: number;
}

const CINEMA_REACTIONS = ['❤️', '😂', '😮', '🔥', '🥹', '👏', '🍿', '✨'] as const;

function parseYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    if (url.hostname.includes('youtu.be')) {
      const id = url.pathname.replace('/', '').slice(0, 11);
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    const v = url.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
    const parts = url.pathname.split('/').filter(Boolean);
    const idx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
    if (idx >= 0 && parts[idx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[idx + 1])) {
      return parts[idx + 1];
    }
  } catch {
    // Not a URL
  }
  return null;
}

export function MiniCinemaView() {
  const { getIdToken } = useAuth();
  const {
    state,
    activePartner,
    activeDisplayName,
    sendLiveEvent,
    updateCinemaState,
    showToast,
  } = useSpace();

  const cinema = state.cinemaState ?? createEmptyCinemaState();
  const [queryInput, setQueryInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<Array<{ videoId: string; title: string; channel: string; thumbnail: string }>>([]);
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const loadedIdRef = useRef<string | null>(null);
  const [apiReady, setApiReady] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);

  useEffect(() => {
    let active = true;
    loadYouTubeIframeApi()
      .then(() => {
        if (active) setApiReady(true);
      })
      .catch(() => {
        // Ignore
      });
    return () => {
      active = false;
    };
  }, []);

  // Mount YouTube player for Cinema
  useEffect(() => {
    if (!apiReady || !containerRef.current || !window.YT?.Player) return;
    const node = document.createElement('div');
    node.className = 'w-full h-full';
    containerRef.current.innerHTML = '';
    containerRef.current.appendChild(node);

    const player = new window.YT.Player(node, {
      videoId: cinema.videoId || undefined,
      playerVars: {
        autoplay: 0,
        controls: 1,
        rel: 0,
        playsinline: 1,
        enablejsapi: 1,
        origin: window.location.origin,
      },
      events: {
        onReady: (e) => {
          playerRef.current = e.target;
          loadedIdRef.current = cinema.videoId;
          setPlayerReady(true);
        },
      },
    });
    playerRef.current = player;

    return () => {
      try {
        player.destroy();
      } catch {
        // Ignore
      }
      playerRef.current = null;
      loadedIdRef.current = null;
      setPlayerReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiReady]);

  // Sync cinema video & playback status across partners
  useEffect(() => {
    const p = playerRef.current;
    if (!playerReady || !p || !cinema.videoId) return;
    const elapsed =
      cinema.status === 'playing' && cinema.startedAt
        ? cinema.positionSec + Math.max(0, (Date.now() - cinema.startedAt) / 1000)
        : cinema.positionSec;

    if (loadedIdRef.current !== cinema.videoId) {
      loadedIdRef.current = cinema.videoId;
      if (cinema.status === 'playing') {
        p.loadVideoById({ videoId: cinema.videoId, startSeconds: elapsed });
      } else {
        p.cueVideoById({ videoId: cinema.videoId, startSeconds: elapsed });
      }
      return;
    }

    const cur = p.getCurrentTime?.() ?? 0;
    if (Math.abs(cur - elapsed) > 2.2) {
      p.seekTo(elapsed, true);
    }
    if (cinema.status === 'playing') {
      p.playVideo();
    } else {
      p.pauseVideo();
    }
  }, [playerReady, cinema.videoId, cinema.status, cinema.positionSec, cinema.startedAt]);

  // Subscribe to live floating reactions over /ws/couple
  useEffect(() => {
    const onLiveEvent = (e: Event) => {
      const msg = (e as CustomEvent<CoupleLiveEventMessage>).detail;
      if (!msg || msg.eventType !== 'CINEMA_REACTION') return;
      const emoji = typeof msg.payload?.emoji === 'string' ? msg.payload.emoji : '❤️';
      const item: FloatingReaction = {
        id: `${msg.sentAt}_${Math.random().toString(36).slice(2, 6)}`,
        emoji,
        actorName: msg.actorName || msg.actor,
        leftPct: 12 + Math.round(Math.random() * 76),
      };
      setFloatingReactions((prev) => [...prev.slice(-14), item]);
      window.setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((r) => r.id !== item.id));
      }, 2400);
    };
    window.addEventListener(COUPLE_LIVE_EVENT_DOM_EVENT, onLiveEvent);
    return () => window.removeEventListener(COUPLE_LIVE_EVENT_DOM_EVENT, onLiveEvent);
  }, []);

  const handleLoadOrSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = queryInput.trim();
    if (!raw) return;
    const directId = parseYouTubeVideoId(raw);
    if (directId) {
      updateCinemaState(() => ({
        videoId: directId,
        title: 'Shared Watch-Together Video',
        channelTitle: 'YouTube',
        status: 'playing',
        positionSec: 0,
        startedAt: Date.now(),
        updatedAt: Date.now(),
        updatedBy: activePartner,
      }));
      setQueryInput('');
      setResults([]);
      showToast('Loaded video into Mini Cinema');
      return;
    }

    setSearching(true);
    try {
      const token = await getIdToken().catch(() => null);
      const resp = await fetch(`/api/youtube/search?q=${encodeURIComponent(raw)}&source=youtube`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!resp.ok) throw new Error('Search failed');
      const data = (await resp.json()) as {
        items?: Array<{ videoId: string; title: string; channel: string; thumbnail: string }>;
      };
      setResults((data.items || []).slice(0, 6));
    } catch {
      showToast('Could not search YouTube right now');
    } finally {
      setSearching(false);
    }
  };

  const handleSelectVideo = (vid: { videoId: string; title: string; channel: string }) => {
    updateCinemaState(() => ({
      videoId: vid.videoId,
      title: vid.title,
      channelTitle: vid.channel,
      status: 'playing',
      positionSec: 0,
      startedAt: Date.now(),
      updatedAt: Date.now(),
      updatedBy: activePartner,
    }));
    setResults([]);
    showToast(`Now watching “${vid.title}” together`);
  };

  const handleToggleSyncPlay = () => {
    if (!cinema.videoId) return;
    const cur = playerRef.current?.getCurrentTime?.() ?? cinema.positionSec;
    const nextStatus = cinema.status === 'playing' ? 'paused' : 'playing';
    updateCinemaState((prev) => ({
      ...prev,
      status: nextStatus,
      positionSec: cur,
      startedAt: nextStatus === 'playing' ? Date.now() : null,
      updatedAt: Date.now(),
      updatedBy: activePartner,
    }));
  };

  const handleSendReaction = (emoji: string) => {
    sendLiveEvent('CINEMA_REACTION', { emoji, sender: activeDisplayName });
  };

  return (
    <div data-testid="mini-cinema-view" className="space-y-4">
      {/* Search / Paste YouTube URL bar */}
      <form onSubmit={handleLoadOrSearch} className="surface-card p-4 flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-2 flex-1 min-w-[220px]">
          <Film className="w-4 h-4 shrink-0" style={{ color: 'var(--acc)' }} />
          <input
            type="text"
            data-testid="cinema-search-input"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Paste a YouTube video link or search a movie clip, vlog, or lecture…"
            aria-label="Search or paste YouTube video for Mini Cinema"
            className="flex-1 min-w-0 px-3 py-2 rounded-xl border text-sm bg-transparent"
            style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
          />
        </div>
        <button
          type="submit"
          disabled={searching}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold"
          style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
        >
          <Search className="w-3.5 h-3.5" />
          <span>{searching ? 'Searching…' : 'Load / Search'}</span>
        </button>
      </form>

      {/* Search Results Strip */}
      {results.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {results.map((item) => (
            <button
              key={item.videoId}
              type="button"
              onClick={() => handleSelectVideo(item)}
              className="surface-card p-3 flex items-center gap-3 text-left hover:scale-[1.01] transition-transform"
            >
              <img
                src={item.thumbnail}
                alt={item.title}
                className="w-20 h-14 rounded-xl object-cover shrink-0 bg-black/20"
              />
              <div className="min-w-0">
                <p className="text-xs font-extrabold line-clamp-2 leading-snug">{item.title}</p>
                <p className="text-[11px] font-semibold truncate mt-0.5" style={{ color: 'var(--mut)' }}>
                  {item.channel}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Cinema Screen with Floating Live Reactions Layer */}
      <div className="surface-card p-4 sm:p-5 space-y-4">
        <div
          className="relative w-full aspect-video rounded-[22px] overflow-hidden border"
          style={{ background: '#0c0c10', borderColor: 'var(--line)' }}
        >
          <div
            ref={containerRef}
            className="w-full h-full"
            style={{ display: cinema.videoId ? 'block' : 'none' }}
          />

          {!cinema.videoId && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-2.5" style={{ background: 'var(--hero)' }}>
              <div
                className="w-14 h-14 rounded-2xl grid place-items-center"
                style={{ background: 'var(--soft)', color: 'var(--acc)' }}
              >
                <Video className="w-7 h-7" />
              </div>
              <p className="text-lg font-extrabold">Watch-Together Mini Cinema</p>
              <p className="text-xs sm:text-sm max-w-md" style={{ color: 'var(--mut)' }}>
                Paste any YouTube movie clip, travel vlog, or lecture above to sync playback and float live emoji reactions across the screen.
              </p>
            </div>
          )}

          {/* Live Floating Emoji Reactions Overlay */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none overflow-hidden z-20"
          >
            {floatingReactions.map((r) => (
              <div
                key={r.id}
                data-testid="cinema-floating-reaction"
                className="absolute bottom-4 flex flex-col items-center animate-bounce"
                style={{
                  left: `${r.leftPct}%`,
                  transform: 'translateX(-50%)',
                  animation: 'cinemaFloatUp 2.3s ease-out forwards',
                }}
              >
                <span className="text-3xl drop-shadow-md">{r.emoji}</span>
                <span className="text-[10px] font-extrabold text-white bg-black/55 px-1.5 py-0.5 rounded-full">
                  {r.actorName}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Sync Playback Controls & Live Emoji Reaction Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleToggleSyncPlay}
              disabled={!cinema.videoId}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold disabled:opacity-40 shrink-0"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
            >
              {cinema.status === 'playing' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{cinema.status === 'playing' ? 'Sync Pause' : 'Sync Play'}</span>
            </button>
            <div className="min-w-0">
              <p className="text-sm font-extrabold truncate">
                {cinema.title || 'No video loaded yet'}
              </p>
              <p className="text-[11px] font-semibold truncate" style={{ color: 'var(--mut)' }}>
                {cinema.videoId ? `Synced for both partners · ${cinema.channelTitle}` : 'Pick a video above to start'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Send live cinema reaction">
            <span className="text-[11px] font-bold mr-1 inline-flex items-center gap-1" style={{ color: 'var(--mut)' }}>
              <Sparkles className="w-3 h-3" style={{ color: 'var(--acc)' }} />
              <span>React live:</span>
            </span>
            {CINEMA_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                data-testid={`cinema-react-${emoji}`}
                onClick={() => handleSendReaction(emoji)}
                aria-label={`Send ${emoji} reaction`}
                className="w-9 h-9 rounded-full border text-base grid place-items-center transition-transform hover:scale-110 active:scale-95"
                style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      </div>

      <style>{`
        @keyframes cinemaFloatUp {
          0% { transform: translate(-50%, 0) scale(0.8); opacity: 0; }
          15% { opacity: 1; }
          100% { transform: translate(-50%, -260px) scale(1.25); opacity: 0; }
        }
      `}</style>
    </div>
  );
}
