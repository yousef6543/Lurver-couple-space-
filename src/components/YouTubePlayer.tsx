import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, RefreshCw, SkipForward, Volume2, VolumeX } from 'lucide-react';
import {
  computeExpectedPosition,
  shouldSeekForDrift,
  type RoomPlaybackState,
} from '../utils/musicSyncLogic';
import { useAudioRemix } from '../context/AudioRemixContext';
import { snapYouTubePlaybackRate } from '../utils/audioRemixLogic';

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
            onError?: (event: { data: number; target: YTPlayerInstance }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface YTPlayerInstance {
  loadVideoById: (opts: { videoId: string; startSeconds?: number }) => void;
  cueVideoById: (opts: { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setPlaybackRate?: (suggestedRate: number) => void;
  destroy: () => void;
}

const LOCAL_VOL_KEY = 'ss-music-local-volume';

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      resolve();
    };
    if (!existing) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => reject(new Error('Failed to load YouTube IFrame Player API'));
      document.head.appendChild(tag);
    }
  });
  return ytApiPromise;
}

function describeYouTubeError(code: number): string {
  switch (code) {
    case 2:
      return 'Invalid YouTube video ID.';
    case 5:
      return 'Your browser could not play this video stream.';
    case 100:
      return 'This video was removed or marked private on YouTube.';
    case 101:
    case 150:
      return 'The video owner disabled playback on embedded players.';
    default:
      return `YouTube playback error (code ${code}).`;
  }
}

interface YouTubePlayerProps {
  compact?: boolean;
  playback: RoomPlaybackState;
  getServerNow: () => number;
  onUserPlay: (currentPos: number) => void;
  onUserPause: (currentPos: number) => void;
  onTrackEnded: (videoId: string, version: number) => void;
  onProgressTick: (currentSec: number, durationSec: number) => void;
  onSkipNext: () => void;
}

export function YouTubePlayer({
  compact = false,
  playback,
  getServerNow,
  onUserPlay,
  onUserPause,
  onTrackEnded,
  onProgressTick,
  onSkipNext,
}: YouTubePlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const { remix } = useAudioRemix();
  const [apiReady, setApiReady] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  // Device-local volume (NEVER synchronized)
  const [localVolume, setLocalVolume] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(LOCAL_VOL_KEY));
      if (Number.isFinite(saved) && saved >= 0 && saved <= 100) return saved;
    } catch {
      // Ignore
    }
    return 80;
  });
  const [localMuted, setLocalMuted] = useState(false);

  const loadedVideoIdRef = useRef<string | null>(null);
  const suppressEventsUntilRef = useRef<number>(0);
  const playbackRef = useRef(playback);
  playbackRef.current = playback;

  const callbacksRef = useRef({ onUserPlay, onUserPause, onTrackEnded, onProgressTick });
  callbacksRef.current = { onUserPlay, onUserPause, onTrackEnded, onProgressTick };

  // Load official YouTube IFrame API once
  useEffect(() => {
    let active = true;
    loadYouTubeIframeApi()
      .then(() => {
        if (active) setApiReady(true);
      })
      .catch((err) => {
        if (active) setPlayerError(err instanceof Error ? err.message : 'Unable to load YouTube player.');
      });
    return () => {
      active = false;
    };
  }, []);

  // Mount official YouTube IFrame Player
  useEffect(() => {
    if (!apiReady || !containerRef.current || !window.YT?.Player) return;

    const mountNode = document.createElement('div');
    mountNode.className = 'w-full h-full';
    containerRef.current.innerHTML = '';
    containerRef.current.appendChild(mountNode);

    const player = new window.YT.Player(mountNode, {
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
          e.target.setVolume(localVolume);
          if (localMuted) e.target.mute();
          setPlayerReady(true);
        },
        onStateChange: (e) => {
          const YTState = window.YT?.PlayerState;
          if (!YTState) return;
          const pb = playbackRef.current;

          if (e.data === YTState.PLAYING) {
            setAutoplayBlocked(false);
            setPlayerError(null);
          }

          if (e.data === YTState.ENDED && pb.videoId) {
            callbacksRef.current.onTrackEnded(pb.videoId, pb.version);
            return;
          }

          // Ignore state echoes triggered by our own remote synchronization calls
          if (Date.now() < suppressEventsUntilRef.current) return;
          if (!pb.videoId) return;

          const pos = e.target.getCurrentTime?.() ?? 0;
          if (e.data === YTState.PLAYING && pb.status !== 'playing') {
            callbacksRef.current.onUserPlay(pos);
          } else if (e.data === YTState.PAUSED && pb.status === 'playing') {
            callbacksRef.current.onUserPause(pos);
          }
        },
        onError: (e) => {
          setPlayerError(describeYouTubeError(e.data));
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
      loadedVideoIdRef.current = null;
      setPlayerReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiReady]);

  // Apply authoritative playback state to YouTube player
  useEffect(() => {
    const player = playerRef.current;
    if (!playerReady || !player) return;

    if (!playback.videoId) {
      loadedVideoIdRef.current = null;
      setPlayerError(null);
      setAutoplayBlocked(false);
      try {
        suppressEventsUntilRef.current = Date.now() + 900;
        player.pauseVideo();
      } catch {
        // Ignore
      }
      return;
    }

    const expectedPos = computeExpectedPosition(playback, getServerNow());
    suppressEventsUntilRef.current = Date.now() + 1400;

    if (loadedVideoIdRef.current !== playback.videoId) {
      loadedVideoIdRef.current = playback.videoId;
      setPlayerError(null);
      if (playback.status === 'playing') {
        player.loadVideoById({ videoId: playback.videoId, startSeconds: expectedPos });
      } else {
        player.cueVideoById({ videoId: playback.videoId, startSeconds: expectedPos });
      }
    } else {
      const currentPos = player.getCurrentTime?.() ?? 0;
      if (shouldSeekForDrift(currentPos, expectedPos, 1.6)) {
        player.seekTo(expectedPos, true);
      }
      const ytState = player.getPlayerState?.();
      const YTState = window.YT?.PlayerState;
      if (playback.status === 'playing' && ytState !== YTState?.PLAYING && ytState !== YTState?.BUFFERING) {
        player.playVideo();
      } else if (playback.status === 'paused' && ytState === YTState?.PLAYING) {
        player.pauseVideo();
      }
    }

    // Detect browser autoplay block if remote playback started without user gesture on this device
    if (playback.status === 'playing') {
      const checkTimer = window.setTimeout(() => {
        const p = playerRef.current;
        const YTState = window.YT?.PlayerState;
        if (!p || !YTState || playbackRef.current.status !== 'playing') return;
        const st = p.getPlayerState?.();
        if (st === YTState.UNSTARTED || st === YTState.CUED || st === YTState.PAUSED) {
          setAutoplayBlocked(true);
        }
      }, 1600);
      return () => window.clearTimeout(checkTimer);
    } else {
      setAutoplayBlocked(false);
    }
  }, [
    playerReady,
    playback.videoId,
    playback.status,
    playback.position,
    playback.startedAt,
    playback.version,
    getServerNow,
  ]);

  // Sync Remix Studio playback speed to YouTube IFrame player
  useEffect(() => {
    const player = playerRef.current;
    if (!playerReady || !player || !playback.videoId) return;
    try {
      player.setPlaybackRate?.(snapYouTubePlaybackRate(remix.speed));
    } catch {
      // Ignore if current video does not expose playback rate control
    }
  }, [playerReady, playback.videoId, remix.speed]);

  // Continuous progress reporting & gentle drift check every 1s / 3s
  useEffect(() => {
    if (!playerReady) return;
    let ticks = 0;
    const iv = window.setInterval(() => {
      const player = playerRef.current;
      const pb = playbackRef.current;
      if (!player || !pb.videoId) {
        callbacksRef.current.onProgressTick(0, 0);
        return;
      }
      const cur = player.getCurrentTime?.() ?? computeExpectedPosition(pb, getServerNow());
      const dur = player.getDuration?.() || pb.durationSec || 0;
      callbacksRef.current.onProgressTick(cur, dur);

      ticks += 1;
      if (ticks % 3 === 0 && pb.status === 'playing') {
        const ytState = player.getPlayerState?.();
        const YTState = window.YT?.PlayerState;
        if (ytState === YTState?.PLAYING) {
          const expected = computeExpectedPosition(pb, getServerNow());
          if (shouldSeekForDrift(cur, expected, 2.0)) {
            suppressEventsUntilRef.current = Date.now() + 1200;
            player.seekTo(expected, true);
          }
        }
      }
    }, 500);

    return () => window.clearInterval(iv);
  }, [playerReady, getServerNow]);

  // Device-local volume handlers
  const handleVolumeChange = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVol)));
    setLocalVolume(clamped);
    try {
      localStorage.setItem(LOCAL_VOL_KEY, String(clamped));
    } catch {
      // Ignore
    }
    const p = playerRef.current;
    if (p) {
      p.setVolume(clamped);
      if (clamped > 0 && localMuted) {
        p.unMute();
        setLocalMuted(false);
      }
    }
  };

  const toggleMute = () => {
    const p = playerRef.current;
    if (!p) return;
    if (localMuted) {
      p.unMute();
      p.setVolume(localVolume || 60);
      setLocalMuted(false);
    } else {
      p.mute();
      setLocalMuted(true);
    }
  };

  const handleManualSyncUnlock = () => {
    const p = playerRef.current;
    if (!p || !playback.videoId) return;
    const expected = computeExpectedPosition(playback, getServerNow());
    suppressEventsUntilRef.current = Date.now() + 1200;
    p.seekTo(expected, true);
    p.playVideo();
    setAutoplayBlocked(false);
  };

  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      {/* Official visible YouTube IFrame Player (unobstructed, policy compliant) */}
      <div
        className={`relative w-full aspect-video overflow-hidden border ${
          compact ? 'min-h-[126px] rounded-xl' : 'min-h-[220px] rounded-[20px]'
        }`}
        style={{ background: '#0c0c0e', borderColor: 'var(--line)' }}
      >
        <div
          ref={containerRef}
          className="w-full h-full"
          style={{ display: playback.videoId ? 'block' : 'none' }}
        />

        {!playback.videoId && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-2" style={{ background: 'var(--hero)' }}>
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center text-2xl font-extrabold"
              style={{ background: 'var(--soft)', color: 'var(--acc)' }}
            >
              ♫
            </div>
            <p className="text-lg font-bold">No song playing yet</p>
            <p className="text-sm max-w-sm" style={{ color: 'var(--mut)' }}>
              Search YouTube or paste a YouTube / YouTube Music link to start listening together in real time.
            </p>
          </div>
        )}
      </div>

      {/* Autoplay unlock banner (below player, never covering YouTube controls) */}
      {autoplayBlocked && playback.videoId && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border"
          style={{ background: 'var(--warm)', borderColor: 'var(--line)' }}
        >
          <span className="text-sm font-semibold">
            Your browser paused audio until you tap once to join live playback.
          </span>
          <button
            type="button"
            onClick={handleManualSyncUnlock}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold whitespace-nowrap"
            style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
          >
            <RefreshCw className="w-4 h-4" />
            Sync & Play Audio
          </button>
        </div>
      )}

      {/* Unavailable / non-embeddable video error banner */}
      {playerError && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border"
          style={{ background: 'var(--hero)', borderColor: 'var(--danger)' }}
          role="alert"
        >
          <div className="flex items-center gap-2.5 text-sm font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" style={{ color: 'var(--danger)' }} />
            <span>{playerError}</span>
          </div>
          <button
            type="button"
            onClick={onSkipNext}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap"
            style={{ background: 'var(--soft)', color: 'var(--acc)' }}
          >
            <SkipForward className="w-3.5 h-3.5" />
            Skip to next
          </button>
        </div>
      )}

      {/* Local-only volume bar (never synced across devices) */}
      {!compact && (
        <div className="flex items-center justify-between gap-3 px-1">
          <span className="text-xs font-semibold" style={{ color: 'var(--mut)' }}>
            Local device volume (not synced)
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={localMuted ? 'Unmute local audio' : 'Mute local audio'}
              className="w-8 h-8 rounded-full flex items-center justify-center"
              style={{ background: 'var(--hero)', color: 'var(--acc)' }}
            >
              {localMuted || localVolume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={localMuted ? 0 : localVolume}
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              aria-label="Local volume"
              className="w-24 sm:w-32 accent-[var(--acc)]"
            />
            <span className="text-xs font-semibold tabular-nums w-8 text-right" style={{ color: 'var(--mut)' }}>
              {localMuted ? '0%' : `${localVolume}%`}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
