import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  EyeOff,
  GripHorizontal,
  Headphones,
  ListMusic,
  Maximize2,
  MessageSquarePlus,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Video,
  Wifi,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSpace } from '../context/SpaceContext';
import { useMusicRoom } from '../context/MusicRoomContext';
import { useAudioRemix } from '../context/AudioRemixContext';
import { useAppearance } from '../context/AppearanceContext';
import {
  deriveMusicBarState,
  shouldMountFloatingYouTubePlayer,
} from '../utils/musicBarLogic';
import {
  clampFloatingPosition,
  detectEdgeHideOnDrag,
  getDefaultFloatingPosition,
  normalizeStoredFloatingPos,
  type FloatingPlayerPos,
} from '../utils/floatingPlayerLogic';
import { formatDuration } from '../utils/musicSyncLogic';
import { describeActiveRemix } from '../utils/audioRemixLogic';
import { YouTubePlayer } from './YouTubePlayer';
import { StandaloneYouTubeDeck } from './StandaloneYouTubeDeck';

const FLOATING_POS_STORAGE_KEY = 'ss-floating-yt-pos-v2';

export function PersistentMusicBar() {
  const { user } = useAuth();
  const { view, roomSubTab, openRooms, showToast, shareSongToChat } = useSpace();
  const { settings: appSettings } = useAppearance();
  const {
    activeRoom,
    playback,
    queue,
    connectionStatus,
    currentSec,
    durationSec,
    getServerNow,
    handleProgressTick,
    handlePlayPause,
    handleSkipNext,
    handleSkipPrev,
    handleUserPlay,
    handleUserPause,
    handleTrackEnded,
  } = useMusicRoom();
  const {
    remix,
    remixActive,
    setRemixModalOpen,
    activeLocalTrack,
    localIsPlaying,
    localCurrentSec,
    localDurationSec,
    toggleLocalPlayPause,
    standaloneTrack,
    standaloneQueue,
    standaloneIsPlaying,
    standaloneCurrentSec,
    standaloneDurationSec,
    dispatchStandaloneCommand,
    playStandaloneNext,
    playStandalonePrev,
    musicOnly,
    toggleMusicOnly,
    floatingHidden,
    setFloatingHidden,
    floatingEdge,
    setFloatingEdge,
  } = useAudioRemix();

  const isMusicRoomVisible = view === 'rooms' && roomSubTab === 'music';

  const roomBar = deriveMusicBarState({
    isSignedIn: Boolean(user),
    activeRoomName: activeRoom?.name ?? null,
    playback,
    queue,
    currentSec,
    durationSec,
  });

  const usingLocal = Boolean(activeLocalTrack);
  const usingStandalone = !usingLocal && !roomBar.hasTrack && Boolean(standaloneTrack?.videoId);

  const effectiveStandaloneDuration = standaloneDurationSec || standaloneTrack?.durationSec || 0;
  const standaloneProgressPercent =
    usingStandalone && effectiveStandaloneDuration > 0
      ? Math.max(0, Math.min(100, (standaloneCurrentSec / effectiveStandaloneDuration) * 100))
      : 0;

  const progressPercent = usingLocal
    ? localDurationSec > 0
      ? Math.min(100, (localCurrentSec / localDurationSec) * 100)
      : 0
    : usingStandalone
      ? standaloneProgressPercent
      : roomBar.progressPercent;

  const songTitle = usingLocal
    ? activeLocalTrack!.title
    : usingStandalone
      ? standaloneTrack!.title
      : roomBar.songTitle;
  const subtitle = usingLocal
    ? `${activeLocalTrack!.artist}${remixActive ? ` · ${describeActiveRemix(remix)}` : ''}`
    : usingStandalone
      ? `${standaloneTrack!.artist} · YouTube Music${remixActive ? ` · ${describeActiveRemix(remix)}` : ''}`
      : roomBar.subtitle;
  const isPlaying = usingLocal
    ? localIsPlaying
    : usingStandalone
      ? standaloneIsPlaying
      : roomBar.isPlaying;
  const hasTrack = usingLocal || usingStandalone || roomBar.hasTrack;
  const canPlayPause = usingLocal || usingStandalone || roomBar.canPlayPause;
  const canSkipPrev = usingLocal ? false : usingStandalone ? standaloneQueue.length > 1 : roomBar.canSkipPrev;
  const canSkipNext = usingLocal ? false : usingStandalone ? standaloneQueue.length > 1 : roomBar.canSkipNext;
  const elapsedLabel = usingLocal
    ? formatDuration(localCurrentSec)
    : usingStandalone
      ? formatDuration(standaloneCurrentSec)
      : roomBar.elapsedLabel;
  const durationLabel = usingLocal
    ? formatDuration(localDurationSec)
    : usingStandalone
      ? formatDuration(effectiveStandaloneDuration)
      : roomBar.durationLabel;
  const barThumbnail = usingLocal
    ? null
    : usingStandalone
      ? standaloneTrack?.thumbnail || null
      : roomBar.hasTrack && playback.thumbnail
        ? playback.thumbnail
        : null;

  const floatingSource = shouldMountFloatingYouTubePlayer({
    isMusicRoomVisible,
    usingLocal,
    activeRoomId: activeRoom?.roomId ?? null,
    roomVideoId: playback.videoId,
    standaloneVideoId: standaloneTrack?.videoId ?? null,
  });

  // Draggable floating window coordinates & edge drag state
  const floatBoxRef = useRef<HTMLDivElement | null>(null);
  const [floatPos, setFloatPos] = useState<FloatingPlayerPos>(() => {
    if (typeof window === 'undefined') return { x: 16, y: 120 };
    try {
      const saved = normalizeStoredFloatingPos(
        JSON.parse(localStorage.getItem(FLOATING_POS_STORAGE_KEY) || 'null')
      );
      if (saved) {
        return clampFloatingPosition(saved, 272, 200, window.innerWidth, window.innerHeight);
      }
    } catch {
      // Ignore
    }
    return getDefaultFloatingPosition(window.innerWidth, window.innerHeight, 272, 200);
  });
  const [isDragging, setIsDragging] = useState(false);
  const [dragHidePreview, setDragHidePreview] = useState<'left' | 'right' | 'bottom' | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startPointerX: number;
    startPointerY: number;
    startBoxX: number;
    startBoxY: number;
    rawX: number;
    rawY: number;
  } | null>(null);

  // Re-clamp floating player on window resize
  useEffect(() => {
    const handleResize = () => {
      const boxW = floatBoxRef.current?.offsetWidth || 272;
      const boxH = floatBoxRef.current?.offsetHeight || 200;
      setFloatPos((prev) =>
        clampFloatingPosition(prev, boxW, boxH, window.innerWidth, window.innerHeight)
      );
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleHeaderPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).closest('button')) return;
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      dragStateRef.current = {
        pointerId: e.pointerId,
        startPointerX: e.clientX,
        startPointerY: e.clientY,
        startBoxX: floatPos.x,
        startBoxY: floatPos.y,
        rawX: floatPos.x,
        rawY: floatPos.y,
      };
      setIsDragging(true);
    },
    [floatPos]
  );

  const handleHeaderPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st || e.pointerId !== st.pointerId) return;
    const dx = e.clientX - st.startPointerX;
    const dy = e.clientY - st.startPointerY;
    const rawX = st.startBoxX + dx;
    const rawY = st.startBoxY + dy;
    st.rawX = rawX;
    st.rawY = rawY;

    const boxW = floatBoxRef.current?.offsetWidth || 272;
    const boxH = floatBoxRef.current?.offsetHeight || 200;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const edgeCheck = detectEdgeHideOnDrag({ x: rawX, y: rawY }, boxW, boxH, vw, vh);
    setDragHidePreview(edgeCheck.edge);

    // Allow partial overshoot while dragging to visually signal drag-to-hide
    const clampedX = Math.max(-52, Math.min(vw - boxW + 52, rawX));
    const clampedY = Math.max(10, Math.min(vh - boxH - 12, rawY));
    setFloatPos({ x: Math.round(clampedX), y: Math.round(clampedY) });
  }, []);

  const handleHeaderPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const st = dragStateRef.current;
      if (!st || e.pointerId !== st.pointerId) return;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      dragStateRef.current = null;
      setIsDragging(false);

      const boxW = floatBoxRef.current?.offsetWidth || 272;
      const boxH = floatBoxRef.current?.offsetHeight || 200;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      const edgeCheck = detectEdgeHideOnDrag(
        { x: st.rawX, y: st.rawY },
        boxW,
        boxH,
        vw,
        vh
      );
      setDragHidePreview(null);

      if (edgeCheck.shouldHide && edgeCheck.edge) {
        setFloatingEdge(edgeCheck.edge);
        setFloatingHidden(true);
        const restored = getDefaultFloatingPosition(vw, vh, boxW, boxH);
        setFloatPos(restored);
        showToast('Video window tucked away — audio keeps playing');
        return;
      }

      const clamped = clampFloatingPosition({ x: st.rawX, y: st.rawY }, boxW, boxH, vw, vh);
      setFloatPos(clamped);
      try {
        localStorage.setItem(FLOATING_POS_STORAGE_KEY, JSON.stringify(clamped));
      } catch {
        // Ignore
      }
    },
    [setFloatingEdge, setFloatingHidden, showToast]
  );

  const handleMainPlayPause = () => {
    if (usingLocal) {
      toggleLocalPlayPause();
    } else if (usingStandalone) {
      dispatchStandaloneCommand({ type: 'toggle' });
    } else {
      handlePlayPause();
    }
  };

  const handleMainPrev = () => {
    if (usingStandalone) {
      playStandalonePrev();
    } else {
      handleSkipPrev();
    }
  };

  const handleMainNext = () => {
    if (usingStandalone) {
      playStandaloneNext();
    } else {
      handleSkipNext();
    }
  };

  const floatingTitle =
    floatingSource === 'room'
      ? activeRoom?.name || 'Music Room'
      : standaloneTrack?.title || 'YouTube Music';

  return (
    <>
      {/* Draggable & Drag-to-Hide Floating YouTube Window when outside Music Hub.
          When tucked/hidden, keep the player mounted at minimal opacity in-viewport so YouTube audio never suspends. */}
      {floatingSource && (
        <>
          <div
            ref={floatBoxRef}
            data-testid="floating-youtube-window"
            aria-label="Docked music video player"
            className={`glass-bar fixed z-40 rounded-[22px] overflow-hidden ${
              musicOnly ? 'w-[224px] sm:w-[244px]' : 'w-[248px] sm:w-[276px]'
            } ${isDragging ? 'shadow-2xl scale-[1.01]' : 'transition-[opacity,transform] duration-200'} ${
              floatingHidden ? 'opacity-[0.01] pointer-events-none' : 'opacity-100'
            }`}
            style={{
              left: floatingHidden ? 16 : floatPos.x,
              top: floatingHidden ? undefined : floatPos.y,
              bottom: floatingHidden ? 92 : undefined,
              borderColor: dragHidePreview ? 'var(--acc)' : undefined,
            }}
          >
            {/* Draggable Header Bar */}
            <div
              data-testid="floating-youtube-drag-handle"
              onPointerDown={handleHeaderPointerDown}
              onPointerMove={handleHeaderPointerMove}
              onPointerUp={handleHeaderPointerUp}
              onPointerCancel={handleHeaderPointerUp}
              className="flex items-center justify-between gap-1.5 px-2.5 py-2 border-b cursor-grab active:cursor-grabbing touch-none select-none"
              style={{ borderColor: 'var(--line)' }}
              title="Drag to move anywhere · Drag to screen edge to hide"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <GripHorizontal className="w-3.5 h-3.5 shrink-0 opacity-60" />
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ background: isPlaying ? 'var(--ok)' : 'var(--mut)' }}
                />
                <span className="text-[11px] font-bold truncate" style={{ color: 'var(--ink)' }}>
                  {dragHidePreview ? 'Release to hide' : floatingTitle}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-testid="floating-music-only-btn"
                  onClick={toggleMusicOnly}
                  aria-label={musicOnly ? 'Show YouTube video' : 'Switch to Music Only'}
                  title={musicOnly ? 'Show Video' : 'Music Only (audio focus)'}
                  className="w-6 h-6 rounded-full grid place-items-center border"
                  style={{
                    background: musicOnly ? 'var(--acc)' : 'var(--soft)',
                    color: musicOnly ? 'var(--acc-ink)' : 'var(--ink)',
                    borderColor: 'var(--line)',
                  }}
                >
                  {musicOnly ? <Video className="w-3 h-3" /> : <Headphones className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  data-testid="floating-hide-btn"
                  onClick={() => {
                    setFloatingEdge('right');
                    setFloatingHidden(true);
                  }}
                  aria-label="Hide floating video window"
                  title="Hide window (audio keeps playing)"
                  className="w-6 h-6 rounded-full grid place-items-center border"
                  style={{
                    background: 'var(--hero)',
                    color: 'var(--mut)',
                    borderColor: 'var(--line)',
                  }}
                >
                  <EyeOff className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => openRooms('music')}
                  aria-label="Expand Music Hub"
                  title="Open full Music Hub"
                  className="w-6 h-6 rounded-full grid place-items-center border"
                  style={{
                    background: 'var(--soft)',
                    color: 'var(--ink)',
                    borderColor: 'var(--line)',
                  }}
                >
                  <Maximize2 className="w-3 h-3" />
                </button>
              </div>
            </div>

            <div className="p-1.5">
              {floatingSource === 'room' ? (
                <YouTubePlayer
                  compact
                  playback={playback}
                  getServerNow={getServerNow}
                  onUserPlay={handleUserPlay}
                  onUserPause={handleUserPause}
                  onTrackEnded={handleTrackEnded}
                  onProgressTick={handleProgressTick}
                  onSkipNext={handleSkipNext}
                />
              ) : (
                standaloneTrack && (
                  <StandaloneYouTubeDeck
                    compact
                    track={standaloneTrack}
                    hasPrev={standaloneQueue.length > 1}
                    hasNext={standaloneQueue.length > 1}
                    onPrev={playStandalonePrev}
                    onNext={playStandaloneNext}
                    onOpenTogether={() => openRooms('music')}
                    inRoom={Boolean(activeRoom)}
                  />
                )
              )}
            </div>
          </div>

          {/* Tucked Edge Restore Pill when floating window is hidden */}
          {floatingHidden && (
            <button
              type="button"
              data-testid="floating-restore-pill"
              onClick={() => setFloatingHidden(false)}
              className={`glass-bar fixed z-40 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-extrabold border shadow-lg transition-transform hover:scale-105 ${
                floatingEdge === 'left'
                  ? 'left-3 top-[84px] rounded-full'
                  : floatingEdge === 'bottom'
                    ? 'left-3 bottom-[96px] rounded-full'
                    : 'right-3 top-[84px] rounded-full'
              }`}
              style={{ borderColor: 'var(--acc)', color: 'var(--ink)' }}
              aria-label="Show floating YouTube window"
            >
              <span
                className="w-2 h-2 rounded-full animate-pulse"
                style={{ background: isPlaying ? 'var(--ok)' : 'var(--acc)' }}
              />
              {musicOnly ? <Headphones className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
              <span>Show Player</span>
            </button>
          )}
        </>
      )}

      {/* Persistent Global Music Playback Control Bar */}
      <aside
        aria-label="Music playback controls"
        data-testid="persistent-music-bar"
        className="glass-bar dock-music-bar fixed bottom-2.5 inset-x-2.5 sm:inset-x-4 z-40 rounded-[26px] overflow-hidden transition-all"
        style={
          appSettings.miniPlayerTakesCoverColor && hasTrack
            ? {
                backgroundImage:
                  'linear-gradient(90deg, var(--soft) 0%, var(--side) 55%, var(--side) 100%)',
              }
            : undefined
        }
      >
        {/* Top slim progress indicator */}
        <div className="w-full h-[2.5px] overflow-hidden" style={{ background: 'rgba(255,255,255,0.14)' }}>
          <div
            className="h-full transition-[width] duration-300"
            style={{ width: `${progressPercent}%`, background: 'var(--acc)' }}
          />
        </div>

        <div className="max-w-[1600px] mx-auto px-3.5 sm:px-5 lg:px-6 h-[66px] sm:h-[70px] flex sm:grid sm:grid-cols-[1fr_auto_1fr] items-center justify-between gap-2.5 sm:gap-4">
          {/* Left: Track Artwork + Song Title & Subtitle */}
          <button
            type="button"
            onClick={() => openRooms('music')}
            aria-label={
              hasTrack ? `Now playing: ${songTitle}. Open Music Hub` : 'Open Music Hub'
            }
            className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 text-left group rounded-xl py-1 pr-2 transition-opacity hover:opacity-90"
          >
            <div
              className="relative w-11 h-11 rounded-xl overflow-hidden shrink-0 flex items-center justify-center border"
              style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
            >
              {barThumbnail ? (
                <img
                  src={barThumbnail}
                  alt={songTitle}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Music2 className="w-5 h-5" style={{ color: 'var(--acc)' }} />
              )}
              {(isPlaying || usingStandalone) && (
                <span
                  className="absolute bottom-1 right-1 w-2.5 h-2.5 rounded-full ring-2"
                  style={{ background: 'var(--ok)', boxShadow: '0 0 0 2px var(--card-solid)' }}
                />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <p
                  data-testid="music-bar-title"
                  className="text-sm sm:text-[15px] font-extrabold leading-tight truncate"
                  style={{ color: 'var(--ink)' }}
                >
                  {songTitle}
                </p>
                {(isPlaying || usingStandalone) && (
                  <span
                    className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 border"
                    style={{ background: 'var(--soft)', color: 'var(--ink)', borderColor: 'var(--line)' }}
                  >
                    {musicOnly ? 'Music Only' : usingStandalone ? 'YouTube Music' : 'Playing'}
                  </span>
                )}
              </div>
              <p className="text-xs truncate mt-0.5" style={{ color: 'var(--mut)' }}>
                {subtitle}
              </p>
            </div>
          </button>

          {/* Center: Previous / Play-Pause / Skip Next Transport Controls */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleMainPrev}
              disabled={!canSkipPrev}
              aria-label="Previous song"
              title={canSkipPrev ? 'Previous song' : 'Play from a playlist or queue to skip'}
              className="w-9 h-9 rounded-full flex items-center justify-center border transition-transform active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: 'var(--wall)', color: 'var(--ink)', borderColor: 'var(--line)' }}
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleMainPlayPause}
              disabled={!canPlayPause}
              aria-label={isPlaying ? 'Pause music' : 'Play music'}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center shadow-md transition-transform active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
            >
              {isPlaying ? (
                <Pause className="w-5 h-5" />
              ) : (
                <Play className="w-5 h-5 translate-x-[1px]" />
              )}
            </button>

            <button
              type="button"
              onClick={handleMainNext}
              disabled={!canSkipNext}
              aria-label="Next song"
              title={
                roomBar.upNextTitle
                  ? `Skip to: ${roomBar.upNextTitle}`
                  : canSkipNext
                    ? 'Next song'
                    : 'Play from a playlist or queue to skip'
              }
              className="w-9 h-9 rounded-full flex items-center justify-center border transition-transform active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: 'var(--wall)', color: 'var(--ink)', borderColor: 'var(--line)' }}
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          {/* Right: Music Only toggle, Remix Shortcut, Time Readout, Live Sync & Music Hub Shortcut */}
          <div className="hidden sm:flex items-center justify-end gap-2 shrink-0 min-w-[200px] md:min-w-[290px]">
            {hasTrack && (
              <span
                className="text-xs font-semibold tabular-nums whitespace-nowrap"
                style={{ color: 'var(--ink)' }}
              >
                {elapsedLabel} / {durationLabel}
              </span>
            )}

            {activeRoom && connectionStatus === 'connected' && !usingLocal && !usingStandalone && (
              <span
                className="hidden lg:inline-flex items-center gap-1 text-xs font-bold whitespace-nowrap"
                style={{ color: 'var(--ok)' }}
                title="Real-time Music Room sync connected"
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>Live</span>
              </span>
            )}

            {hasTrack && !usingLocal && (
              <button
                type="button"
                onClick={toggleMusicOnly}
                title={musicOnly ? 'Show YouTube Video' : 'Music Only (hide video)'}
                aria-label={musicOnly ? 'Show YouTube Video' : 'Music Only mode'}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-full text-xs font-extrabold whitespace-nowrap border transition-colors"
                style={{
                  background: musicOnly ? 'var(--acc)' : 'var(--hero)',
                  color: musicOnly ? 'var(--acc-ink)' : 'var(--ink)',
                  borderColor: musicOnly ? 'var(--acc)' : 'var(--line)',
                }}
              >
                <Headphones className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden lg:inline">{musicOnly ? 'Music Only' : 'Video'}</span>
              </button>
            )}

            {hasTrack && (
              <button
                type="button"
                data-testid="music-bar-share-chat-btn"
                onClick={() => {
                  const vid = usingStandalone
                    ? standaloneTrack?.videoId
                    : !usingLocal
                      ? playback.videoId ?? undefined
                      : undefined;
                  const artist = usingLocal
                    ? activeLocalTrack!.artist
                    : usingStandalone
                      ? standaloneTrack!.artist
                      : playback.channelTitle || 'YouTube';
                  shareSongToChat({ title: songTitle, artist, videoId: vid });
                }}
                aria-label="Share current song to Couple Chat"
                title="Share current song to Couple Chat"
                className="w-9 h-9 rounded-full grid place-items-center border transition-colors hover:bg-[var(--soft)] shrink-0"
                style={{ background: 'var(--hero)', color: 'var(--ink)', borderColor: 'var(--line)' }}
              >
                <MessageSquarePlus className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              data-testid="music-bar-remix-btn"
              onClick={() => setRemixModalOpen(true)}
              aria-label="Open Audio Remix Studio"
              title="Audio Remix (Speed, Pitch, Reverb, Bass Boost, 8D & 3D)"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-extrabold whitespace-nowrap border transition-colors"
              style={{
                background: remixActive ? 'var(--acc)' : 'var(--soft)',
                color: remixActive ? 'var(--acc-ink)' : 'var(--acc)',
                borderColor: remixActive ? 'var(--acc)' : 'var(--line)',
              }}
            >
              <AudioLines className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">{remixActive ? describeActiveRemix(remix) : 'Remix'}</span>
            </button>

            <button
              type="button"
              onClick={() => openRooms('music')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap border transition-colors"
              style={{
                background: isMusicRoomVisible ? 'var(--soft)' : 'var(--wall)',
                color: 'var(--ink)',
                borderColor: 'var(--line)',
              }}
            >
              <ListMusic className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isMusicRoomVisible
                  ? 'Music Hub'
                  : queue.length > 0
                    ? `Queue (${queue.length})`
                    : 'Music Hub'}
              </span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
