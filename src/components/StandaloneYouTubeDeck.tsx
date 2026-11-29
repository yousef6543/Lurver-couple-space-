import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AudioLines,
  Headphones,
  Heart,
  Moon,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Users,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useAudioRemix } from '../context/AudioRemixContext';
import { describeActiveRemix, snapYouTubePlaybackRate } from '../utils/audioRemixLogic';
import { formatDuration } from '../utils/musicSyncLogic';
import { formatSleepTimer, type HubTrack } from '../utils/musicLibraryLogic';
import { loadYouTubeIframeApi } from '../utils/youtubeIframeLoader';
import type { YTPlayerInstance } from './YouTubePlayer';

const STANDALONE_VOL_KEY = 'ss-music-local-volume';

interface StandaloneYouTubeDeckProps {
  track: HubTrack;
  compact?: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onOpenTogether: () => void;
  inRoom: boolean;
}

export function StandaloneYouTubeDeck({
  track,
  compact = false,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onOpenTogether,
  inRoom,
}: StandaloneYouTubeDeckProps) {
  const {
    remix,
    remixActive,
    setRemixModalOpen,
    isLiked,
    toggleLike,
    sleepTimerSecLeft,
    setSleepTimerMinutes,
    recordStandaloneSeconds,
    musicOnly,
    setMusicOnly,
    standaloneCurrentSec,
    setStandaloneIsPlaying,
    setStandaloneCurrentSec,
    setStandaloneDurationSec,
    standaloneCommand,
  } = useAudioRemix();

  const { getIdToken } = useAuth();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const loadedVideoIdRef = useRef<string | null>(null);
  const fallbackAttemptedForRef = useRef<Set<string>>(new Set());
  const trackRef = useRef(track);
  trackRef.current = track;
  const getIdTokenRef = useRef(getIdToken);
  getIdTokenRef.current = getIdToken;
  const initialStartSecRef = useRef<number>(
    standaloneCurrentSec > 1 && (!track.durationSec || standaloneCurrentSec < track.durationSec - 2)
      ? Math.floor(standaloneCurrentSec)
      : 0
  );
  const onNextRef = useRef(onNext);
  onNextRef.current = onNext;
  const hasNextRef = useRef(hasNext);
  hasNextRef.current = hasNext;

  const [apiReady, setApiReady] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(initialStartSecRef.current);
  const [durationSec, setDurationSec] = useState(track.durationSec || 0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sleepMenuOpen, setSleepMenuOpen] = useState(false);
  const handledCmdSeqRef = useRef<number>(standaloneCommand?.seq ?? 0);

  const [volume, setVolume] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(STANDALONE_VOL_KEY));
      if (Number.isFinite(saved) && saved >= 0 && saved <= 100) return saved;
    } catch {
      // Ignore
    }
    return 85;
  });
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    let active = true;
    loadYouTubeIframeApi()
      .then(() => {
        if (active) setApiReady(true);
      })
      .catch(() => {
        if (active) setErrorMsg('Could not load YouTube player.');
      });
    return () => {
      active = false;
    };
  }, []);

  // Mount YouTube IFrame Player once when API is ready
  useEffect(() => {
    if (!apiReady || !containerRef.current || !window.YT?.Player) return;

    const mountNode = document.createElement('div');
    mountNode.className = 'w-full h-full';
    containerRef.current.innerHTML = '';
    containerRef.current.appendChild(mountNode);

    const startSeconds = initialStartSecRef.current;

    const player = new window.YT.Player(mountNode, {
      videoId: track.videoId,
      playerVars: {
        autoplay: 1,
        controls: 1,
        rel: 0,
        playsinline: 1,
        enablejsapi: 1,
        start: startSeconds,
        origin: window.location.origin,
      },
      events: {
        onReady: (e) => {
          playerRef.current = e.target;
          loadedVideoIdRef.current = track.videoId || null;
          e.target.setVolume(volume);
          if (muted) e.target.mute();
          if (startSeconds > 1) {
            e.target.seekTo(startSeconds, true);
          }
          try {
            e.target.setPlaybackRate?.(snapYouTubePlaybackRate(remix.speed));
          } catch {
            // Ignore
          }
          setPlayerReady(true);
        },
        onStateChange: (e) => {
          const YTState = window.YT?.PlayerState;
          if (!YTState) return;
          if (e.data === YTState.PLAYING) {
            setIsPlaying(true);
            setStandaloneIsPlaying(true);
            setErrorMsg(null);
          } else if (e.data === YTState.PAUSED) {
            setIsPlaying(false);
            setStandaloneIsPlaying(false);
          } else if (e.data === YTState.ENDED) {
            setIsPlaying(false);
            setStandaloneIsPlaying(false);
            onNextRef.current();
          }
        },
        onError: (e) => {
          setIsPlaying(false);
          setStandaloneIsPlaying(false);
          if (e.data === 101 || e.data === 150) {
            const currentTrack = trackRef.current;
            const origId = currentTrack.videoId || '';
            if (origId && !fallbackAttemptedForRef.current.has(origId)) {
              fallbackAttemptedForRef.current.add(origId);
              setErrorMsg('Original upload blocks embedding — finding an embeddable audio version…');
              void (async () => {
                try {
                  const token = await getIdTokenRef.current().catch(() => null);
                  const qs = new URLSearchParams({
                    title: currentTrack.title,
                    artist: currentTrack.artist,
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
                      setErrorMsg(null);
                      playerRef.current.loadVideoById({ videoId: altId, startSeconds: 0 });
                      return;
                    }
                  }
                } catch {
                  // Fall through to skip
                }
                setErrorMsg(
                  hasNextRef.current
                    ? 'Embed disabled on this upload — skipping to next playable track…'
                    : 'Uploader disabled embed playback for this track — try another result.'
                );
                if (hasNextRef.current) {
                  window.setTimeout(() => onNextRef.current(), 1400);
                }
              })();
              return;
            }
            setErrorMsg(
              hasNextRef.current
                ? 'Embed disabled on this upload — skipping to next playable track…'
                : 'Uploader disabled embed playback for this track — try another result.'
            );
            if (hasNextRef.current) {
              window.setTimeout(() => {
                onNextRef.current();
              }, 1600);
            }
          } else {
            setErrorMsg('This YouTube track could not be played here. Try another song.');
          }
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

  // Load new video whenever track.videoId changes
  useEffect(() => {
    const player = playerRef.current;
    if (!playerReady || !player || !track.videoId) return;
    setErrorMsg(null);
    if (loadedVideoIdRef.current !== track.videoId) {
      loadedVideoIdRef.current = track.videoId;
      initialStartSecRef.current = 0;
      setCurrentSec(0);
      setDurationSec(track.durationSec || 0);
      setStandaloneCurrentSec(0);
      setStandaloneDurationSec(track.durationSec || 0);
      player.loadVideoById({ videoId: track.videoId, startSeconds: 0 });
      try {
        player.setPlaybackRate?.(snapYouTubePlaybackRate(remix.speed));
      } catch {
        // Ignore
      }
    }
  }, [playerReady, track.videoId, track.durationSec, remix.speed, setStandaloneCurrentSec, setStandaloneDurationSec]);

  // Apply remix speed live
  useEffect(() => {
    const player = playerRef.current;
    if (!playerReady || !player) return;
    try {
      player.setPlaybackRate?.(snapYouTubePlaybackRate(remix.speed));
    } catch {
      // Ignore
    }
  }, [playerReady, remix.speed]);

  // Execute external play/pause/seek commands from PersistentMusicBar
  useEffect(() => {
    if (!standaloneCommand || standaloneCommand.seq === handledCmdSeqRef.current) return;
    handledCmdSeqRef.current = standaloneCommand.seq;
    const p = playerRef.current;
    if (!p || !playerReady) return;
    if (standaloneCommand.type === 'play') {
      p.playVideo();
    } else if (standaloneCommand.type === 'pause') {
      p.pauseVideo();
    } else if (standaloneCommand.type === 'toggle') {
      if (isPlaying) p.pauseVideo();
      else p.playVideo();
    } else if (standaloneCommand.type === 'seek') {
      p.seekTo(standaloneCommand.sec, true);
      setCurrentSec(standaloneCommand.sec);
      setStandaloneCurrentSec(standaloneCommand.sec);
    }
  }, [standaloneCommand, playerReady, isPlaying, setStandaloneCurrentSec]);

  // Progress & listening time tracking
  useEffect(() => {
    if (!playerReady) return;
    let tickCount = 0;
    const iv = window.setInterval(() => {
      const p = playerRef.current;
      if (!p) return;
      const cur = p.getCurrentTime?.() ?? 0;
      const dur = p.getDuration?.() || track.durationSec || 0;
      setCurrentSec(cur);
      setStandaloneCurrentSec(cur);
      if (dur > 0) {
        setDurationSec(dur);
        setStandaloneDurationSec(dur);
      }
      tickCount += 1;
      if (isPlaying && tickCount % 10 === 0) {
        recordStandaloneSeconds(5);
      }
    }, 500);
    return () => window.clearInterval(iv);
  }, [playerReady, isPlaying, track.durationSec, recordStandaloneSeconds, setStandaloneCurrentSec, setStandaloneDurationSec]);

  // Pause automatically if sleep timer expires
  const prevSleepRef = useRef(sleepTimerSecLeft);
  useEffect(() => {
    if (prevSleepRef.current > 0 && sleepTimerSecLeft === 0 && isPlaying) {
      playerRef.current?.pauseVideo();
    }
    prevSleepRef.current = sleepTimerSecLeft;
  }, [sleepTimerSecLeft, isPlaying]);

  const handleTogglePlay = () => {
    const p = playerRef.current;
    if (!p) return;
    if (isPlaying) {
      p.pauseVideo();
    } else {
      p.playVideo();
    }
  };

  const handleSeek = (sec: number) => {
    const p = playerRef.current;
    if (!p) return;
    p.seekTo(sec, true);
    setCurrentSec(sec);
    setStandaloneCurrentSec(sec);
  };

  const handleVolumeChange = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVol)));
    setVolume(clamped);
    try {
      localStorage.setItem(STANDALONE_VOL_KEY, String(clamped));
    } catch {
      // Ignore
    }
    const p = playerRef.current;
    if (p) {
      p.setVolume(clamped);
      if (clamped > 0 && muted) {
        p.unMute();
        setMuted(false);
      }
    }
  };

  const handleToggleMute = () => {
    const p = playerRef.current;
    if (!p) return;
    if (muted) {
      p.unMute();
      p.setVolume(volume || 70);
      setMuted(false);
    } else {
      p.mute();
      setMuted(true);
    }
  };

  const liked = isLiked(track.id);

  return (
    <div className={compact ? 'space-y-2' : 'space-y-4'}>
      {!compact && (
        <div className="flex items-center justify-between gap-2">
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
              data-testid="standalone-music-only-toggle"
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
          {musicOnly && (
            <span className="text-[11px] font-bold" style={{ color: 'var(--mut)' }}>
              Audio active · Video hidden
            </span>
          )}
        </div>
      )}

      {/* Official visible YouTube IFrame Player with Music-Only overlay */}
      <div
        className={`relative w-full aspect-video overflow-hidden border ${
          compact ? 'min-h-[126px] rounded-xl' : 'rounded-2xl'
        }`}
        style={{ background: '#0c0c0e', borderColor: 'var(--line)' }}
      >
        <div ref={containerRef} className="w-full h-full" />

        {musicOnly && (
          <div
            data-testid="standalone-music-only-overlay"
            className="absolute inset-0 z-10 flex flex-col items-center justify-center p-3 text-center overflow-hidden"
            style={{ background: 'linear-gradient(145deg, #12121a 0%, #1d1429 60%, #0d1624 100%)' }}
          >
            {track.thumbnail && (
              <img
                src={track.thumbnail}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover opacity-25 blur-xl scale-110 pointer-events-none"
              />
            )}
            <div className="relative z-10 flex flex-col items-center gap-2 max-w-full px-2">
              <div
                className={`${compact ? 'w-12 h-12 rounded-xl' : 'w-20 h-20 rounded-2xl'} overflow-hidden border shadow-xl shrink-0`}
                style={{ borderColor: 'rgba(255,255,255,0.2)' }}
              >
                {track.thumbnail ? (
                  <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full grid place-items-center bg-black/50 text-white">
                    <Headphones className="w-6 h-6" />
                  </div>
                )}
              </div>
              <div className="min-w-0 max-w-full text-white">
                <p className={`${compact ? 'text-[11px]' : 'text-sm'} font-extrabold truncate`}>
                  {track.title}
                </p>
                {!compact && (
                  <p className="text-[11px] opacity-80 truncate">{track.artist}</p>
                )}
              </div>
              <div className="flex items-center gap-1 h-3" aria-hidden="true">
                {[0, 1, 2, 3].map((bar) => (
                  <span
                    key={bar}
                    className={`w-1 rounded-full ${isPlaying ? 'animate-pulse' : 'opacity-40'}`}
                    style={{
                      height: isPlaying ? `${8 + ((bar * 5) % 9)}px` : '4px',
                      background: 'var(--acc)',
                    }}
                  />
                ))}
                <span className="ml-1.5 text-[10px] font-extrabold uppercase tracking-wider text-white/80">
                  {isPlaying ? 'Music Only' : 'Paused'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className={`rounded-xl border flex items-center justify-between gap-2 font-semibold ${
            compact ? 'px-2 py-1 text-[10px]' : 'px-3 py-2 text-xs'
          }`}
          style={{ background: 'var(--hero)', borderColor: 'var(--danger)' }}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <AlertCircle className={`${compact ? 'w-3 h-3' : 'w-4 h-4'} shrink-0`} style={{ color: 'var(--danger)' }} />
            <span className="truncate">{errorMsg}</span>
          </span>
          {hasNext && (
            <button
              type="button"
              onClick={onNext}
              className={`rounded-full font-extrabold shrink-0 ${compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'}`}
              style={{ background: 'var(--soft)', color: 'var(--acc)' }}
            >
              Next
            </button>
          )}
        </div>
      )}

      {!compact && (
        <>
          {/* Track Title + Like */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p data-testid="now-playing-title" className="text-base font-extrabold leading-snug truncate">
                {track.title}
              </p>
              <p className="text-xs font-semibold truncate mt-0.5" style={{ color: 'var(--mut)' }}>
                {track.artist}
              </p>
            </div>
            <button
              type="button"
              onClick={() => toggleLike(track)}
              aria-label={liked ? 'Remove from liked songs' : 'Add to liked songs'}
              className="w-9 h-9 rounded-full grid place-items-center border shrink-0"
              style={{
                background: liked ? 'var(--soft)' : 'var(--hero)',
                borderColor: 'var(--line)',
                color: liked ? 'var(--acc)' : 'var(--mut)',
              }}
            >
              <Heart className="w-4 h-4" fill={liked ? 'currentColor' : 'none'} />
            </button>
          </div>

          {/* Scrub bar */}
          <div className="space-y-1">
            <input
              type="range"
              min={0}
              max={Math.max(1, Math.floor(durationSec))}
              value={Math.min(Math.floor(currentSec), Math.max(1, Math.floor(durationSec)))}
              onChange={(e) => handleSeek(Number(e.target.value))}
              aria-label="Seek track position"
              className="w-full accent-[var(--acc)]"
            />
            <div className="flex items-center justify-between text-[11px] font-bold tabular-nums" style={{ color: 'var(--mut)' }}>
              <span>{formatDuration(currentSec)}</span>
              <span>{durationSec > 0 ? formatDuration(durationSec) : '--:--'}</span>
            </div>
          </div>

          {/* Transport Controls */}
          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={onPrev}
              disabled={!hasPrev}
              aria-label="Previous track"
              className="w-10 h-10 rounded-full grid place-items-center border disabled:opacity-40"
              style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              data-testid="now-playing-toggle-btn"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-13 h-13 rounded-full grid place-items-center shadow-lg transition-transform active:scale-95"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
            >
              {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 translate-x-[1px]" />}
            </button>

            <button
              type="button"
              onClick={onNext}
              disabled={!hasNext}
              aria-label="Next track"
              className="w-10 h-10 rounded-full grid place-items-center border disabled:opacity-40"
              style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          {/* Volume Control */}
          <div className="flex items-center gap-2.5 px-1">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="w-7 h-7 rounded-full grid place-items-center"
              style={{ color: 'var(--mut)' }}
            >
              {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={muted ? 0 : volume}
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              aria-label="Volume"
              className="flex-1 accent-[var(--acc)]"
            />
            <span className="text-[11px] font-bold tabular-nums w-8 text-right" style={{ color: 'var(--mut)' }}>
              {muted ? '0%' : `${volume}%`}
            </span>
          </div>

          {/* Quick Action Row: Remix / Sleep Timer / Listen Together */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setRemixModalOpen(true)}
              className="px-2.5 py-2 rounded-xl border text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5"
              style={{
                background: remixActive ? 'var(--soft)' : 'var(--hero)',
                borderColor: remixActive ? 'var(--acc)' : 'var(--line)',
                color: remixActive ? 'var(--acc)' : 'var(--ink)',
              }}
            >
              <AudioLines className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{remixActive ? describeActiveRemix(remix) : 'Remix'}</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setSleepMenuOpen((v) => !v)}
                className="w-full px-2.5 py-2 rounded-xl border text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5"
                style={{
                  background: sleepTimerSecLeft > 0 ? 'var(--soft)' : 'var(--hero)',
                  borderColor: sleepTimerSecLeft > 0 ? 'var(--acc)' : 'var(--line)',
                  color: sleepTimerSecLeft > 0 ? 'var(--acc)' : 'var(--ink)',
                }}
              >
                <Moon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{sleepTimerSecLeft > 0 ? formatSleepTimer(sleepTimerSecLeft) : 'Sleep'}</span>
              </button>

              {sleepMenuOpen && (
                <div
                  className="glass-popover absolute bottom-full mb-2 right-0 w-44 rounded-2xl p-2 z-30 space-y-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  {[15, 30, 45, 60, 0].map((min) => (
                    <button
                      key={min}
                      type="button"
                      onClick={() => {
                        setSleepTimerMinutes(min);
                        setSleepMenuOpen(false);
                      }}
                      className="w-full text-left px-3 py-1.5 rounded-xl text-xs font-bold hover:bg-[var(--soft)]"
                    >
                      {min === 0 ? 'Turn off timer' : `${min} minutes`}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenTogether}
              className="px-2.5 py-2 rounded-xl border text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5"
              style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{inRoom ? 'Sync Room' : 'Together'}</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
