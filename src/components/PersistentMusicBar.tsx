import React from 'react';
import {
  AudioLines,
  ListMusic,
  Maximize2,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Wifi,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSpace } from '../context/SpaceContext';
import { useMusicRoom } from '../context/MusicRoomContext';
import { useAudioRemix } from '../context/AudioRemixContext';
import { useAppearance } from '../context/AppearanceContext';
import { deriveMusicBarState, shouldMountMiniPlayer } from '../utils/musicBarLogic';
import { formatDuration } from '../utils/musicSyncLogic';
import { describeActiveRemix } from '../utils/audioRemixLogic';
import { YouTubePlayer } from './YouTubePlayer';

export function PersistentMusicBar() {
  const { user } = useAuth();
  const { view, roomSubTab, openRooms } = useSpace();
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
  const progressPercent = usingLocal
    ? localDurationSec > 0
      ? Math.min(100, (localCurrentSec / localDurationSec) * 100)
      : 0
    : roomBar.progressPercent;

  const songTitle = usingLocal ? activeLocalTrack!.title : roomBar.songTitle;
  const subtitle = usingLocal
    ? `${activeLocalTrack!.artist}${remixActive ? ` · ${describeActiveRemix(remix)}` : ''}`
    : roomBar.subtitle;
  const isPlaying = usingLocal ? localIsPlaying : roomBar.isPlaying;
  const hasTrack = usingLocal || roomBar.hasTrack;
  const canPlayPause = usingLocal || roomBar.canPlayPause;
  const elapsedLabel = usingLocal ? formatDuration(localCurrentSec) : roomBar.elapsedLabel;
  const durationLabel = usingLocal ? formatDuration(localDurationSec) : roomBar.durationLabel;

  const showMiniPlayer =
    !usingLocal &&
    shouldMountMiniPlayer({
      isMusicRoomVisible,
      activeRoomId: activeRoom?.roomId ?? null,
      videoId: playback.videoId,
    });

  return (
    <>
      {/* Policy-compliant visible docked mini-player when listening outside Music Room */}
      {showMiniPlayer && (
        <div
          className="glass-bar fixed right-3 sm:right-5 bottom-[96px] z-40 w-[236px] sm:w-[272px] rounded-[22px] overflow-hidden"
          aria-label="Docked music video player"
        >
          <div
            className="flex items-center justify-between gap-2 px-3 py-2 border-b"
            style={{ borderColor: 'var(--line)' }}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ background: roomBar.isPlaying ? 'var(--ok)' : 'var(--mut)' }}
              />
              <span className="text-[11px] font-bold truncate" style={{ color: 'var(--ink)' }}>
                {activeRoom?.name || 'Music Room'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => openRooms('music')}
              aria-label="Expand Music Room"
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 border"
              style={{ background: 'var(--soft)', color: 'var(--ink)', borderColor: 'var(--line)' }}
            >
              <Maximize2 className="w-3 h-3" />
              <span>Expand</span>
            </button>
          </div>
          <div className="p-1.5">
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
          </div>
        </div>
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
              {!usingLocal && roomBar.hasTrack && playback.thumbnail ? (
                <img
                  src={playback.thumbnail}
                  alt={songTitle}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Music2 className="w-5 h-5" style={{ color: 'var(--acc)' }} />
              )}
              {isPlaying && (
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
                {isPlaying && (
                  <span
                    className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 border"
                    style={{ background: 'var(--soft)', color: 'var(--ink)', borderColor: 'var(--line)' }}
                  >
                    Playing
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
              onClick={handleSkipPrev}
              disabled={usingLocal || !roomBar.canSkipPrev}
              aria-label="Previous song"
              title={roomBar.canSkipPrev ? 'Previous song' : 'Join a Music Room and queue songs to skip'}
              className="w-9 h-9 rounded-full flex items-center justify-center border transition-transform active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: 'var(--wall)', color: 'var(--ink)', borderColor: 'var(--line)' }}
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => (usingLocal ? toggleLocalPlayPause() : handlePlayPause())}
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
              onClick={handleSkipNext}
              disabled={usingLocal || !roomBar.canSkipNext}
              aria-label="Next song"
              title={
                roomBar.upNextTitle
                  ? `Skip to: ${roomBar.upNextTitle}`
                  : roomBar.canSkipNext
                    ? 'Next song'
                    : 'Queue songs in Music Room to skip'
              }
              className="w-9 h-9 rounded-full flex items-center justify-center border transition-transform active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: 'var(--wall)', color: 'var(--ink)', borderColor: 'var(--line)' }}
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          {/* Right: Remix Shortcut, Time Readout, Live Sync & Music Hub Shortcut */}
          <div className="hidden sm:flex items-center justify-end gap-2.5 shrink-0 min-w-[180px] md:min-w-[260px]">
            {hasTrack && (
              <span
                className="text-xs font-semibold tabular-nums whitespace-nowrap"
                style={{ color: 'var(--ink)' }}
              >
                {elapsedLabel} / {durationLabel}
              </span>
            )}

            {activeRoom && connectionStatus === 'connected' && !usingLocal && (
              <span
                className="hidden lg:inline-flex items-center gap-1 text-xs font-bold whitespace-nowrap"
                style={{ color: 'var(--ok)' }}
                title="Real-time Music Room sync connected"
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>Live</span>
              </span>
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
