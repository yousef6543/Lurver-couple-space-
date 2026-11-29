import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Headphones, RefreshCw, SkipForward, Video, Volume2, VolumeX } from 'lucide-react';
import {
  computeExpectedPosition,
  shouldSeekForDrift,
  type RoomPlaybackState,
} from '../utils/musicSyncLogic';
import { useAuth } from '../context/AuthContext';
import { useAudioRemix } from '../context/AudioRemixContext';
import { snapYouTubePlaybackRate } from '../utils/audioRemixLogic';
import { loadYouTubeIframeApi } from '../utils/youtubeIframeLoader';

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
  const { remix, musicOnly, setMusicOnly } = useAudioRemix();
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

  const { getIdToken } = useAuth();
  const loadedVideoIdRef = useRef<string | null>(null);
  const fallbackTriedRef = useRef<Set<string>>(new Set());
  const suppressEventsUntilRef = useRef<number>(0);
  const playbackRef = useRef(playback);
  playbackRef.current = playback;
  const getIdTokenRef = useRef(getIdToken);
  getIdTokenRef.current = getIdToken;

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
          const pb = playbackRef.current;
          if ((e.data === 101 || e.data === 150) && pb.videoId && !fallbackTriedRef.current.has(pb.videoId)) {
            const origId = pb.videoId;
            fallbackTriedRef.current.add(origId);
            setPlayerError('Upload blocks embedding — searching for an embeddable audio version…');
            void (async () => {
              try {
                const token = await getIdTokenRef.current().catch(() => null);
                const qs = new URLSearchParams({
                  title: pb.title || origId,
                  artist: pb.channelTitle || '',
                  excludeVideoId: origId,
                });
                const resp = await fetch(`/api/youtube/embed-fallback?${qs.toString()}`, {
                  headers: token ? { Authorization: `Bearer ${token}` } : {},
                });
                if (resp.ok) {
                  const data = (await resp.json()) as { item?: { videoId?: string } };
                  const altId = data.item?.videoId;
                  if (altId && altId !== origId && playerRef.current) {
                    loadedVideoIdRef.current = altId;
                    setPlayerError(null);
                    const startPos = computeExpectedPosition(playbackRef.current, getServerNow());
                    suppressEventsUntilRef.current = Date.now() + 1400;
                    playerRef.current.loadVideoById({ videoId: altId, startSeconds: startPos });
                    return;
                  }
                }
              } catch {
                // Fall through to error message
              }
              setPlayerError(describeYouTubeError(e.data));
            })();
            return;
          }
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
      {!compact && (
        <div className="flex items-center justify-between gap-2 px-1">
          <div
            className="inline-flex items-center p-0.5 rounded-full border"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
            role="group"
            aria-label="YouTube display mode"
          >
            <button
              type="button"
              onClick={() => setMusicOnly(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold transition-colors"
              style={{
                background: !musicOnly ? 'var(--acc)' : 'transparent',
                color: !musicOnly ? 'var(--acc-ink)' : 'var(--mut)',
              }}
            >
              <Video className="w-3.5 h-3.5" />
              <span>Video</span>
            </button>
            <button
              type="button"
              data-testid="yt-music-only-toggle"
              onClick={() => setMusicOnly(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold transition-colors"
              style={{
                background: musicOnly ? 'var(--acc)' : 'transparent',
                color: musicOnly ? 'var(--acc-ink)' : 'var(--mut)',
              }}
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>Music Only</span>
            </button>
          </div>
          {musicOnly && playback.videoId && (
            <span className="text-[11px] font-bold" style={{ color: 'var(--mut)' }}>
              Audio active · Video hidden
            </span>
          )}
        </div>
      )}

      {/* Official visible YouTube IFrame Player (or Music-Only audio cover over active stream) */}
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

        {/* Music Only overlay keeps iframe live in DOM so audio plays continuously */}
        {playback.videoId && musicOnly && (
          <div
            data-testid="yt-music-only-overlay"
            className="absolute inset-0 z-10 flex flex-col items-center justify-center p-3 text-center overflow-hidden"
            style={{ background: 'linear-gradient(145deg, #12121a 0%, #1d1429 60%, #0d1624 100%)' }}
          >
            {playback.thumbnail && (
              <img
                src={playback.thumbnail}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover opacity-25 blur-xl scale-110 pointer-events-none"
              />
            )}
            <div className="relative z-10 flex flex-col items-center gap-2 max-w-full px-2">
              <div
                className={`${compact ? 'w-12 h-12 rounded-xl' : 'w-20 h-20 rounded-2xl'} overflow-hidden border shadow-xl shrink-0 relative`}
                style={{ borderColor: 'rgba(255,255,255,0.2)' }}
              >
                {playback.thumbnail ? (
                  <img
                    src={playback.thumbnail}
                    alt={playback.title || 'Music Only artwork'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full grid place-items-center bg-black/50 text-white">
                    <Headphones className="w-6 h-6" />
                  </div>
                )}
              </div>
              <div className="min-w-0 max-w-full text-white">
                <p className={`${compact ? 'text-[11px]' : 'text-sm'} font-extrabold truncate`}>
                  {playback.title || 'Music Only'}
                </p>
                {!compact && (
                  <p className="text-[11px] opacity-80 truncate">
                    {playback.channelTitle || 'Audio-only mode'}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1 h-3" aria-hidden="true">
                {[0, 1, 2, 3].map((bar) => (
                  <span
                    key={bar}
                    className={`w-1 rounded-full ${playback.status === 'playing' ? 'animate-pulse' : 'opacity-40'}`}
                    style={{
                      height: playback.status === 'playing' ? `${8 + ((bar * 5) % 9)}px` : '4px',
                      background: 'var(--acc)',
                    }}
                  />
                ))}
                <span className="ml-1.5 text-[10px] font-extrabold uppercase tracking-wider text-white/80">
                  {playback.status === 'playing' ? 'Audio On' : 'Paused'}
                </span>
              </div>
            </div>
          </div>
        )}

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
