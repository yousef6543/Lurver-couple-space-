import { formatDuration, type MusicQueueItem, type RoomPlaybackState } from './musicSyncLogic';

export interface MusicBarDerivedState {
  hasTrack: boolean;
  isPlaying: boolean;
  songTitle: string;
  subtitle: string;
  canPlayPause: boolean;
  canSkipNext: boolean;
  canSkipPrev: boolean;
  progressPercent: number;
  elapsedLabel: string;
  durationLabel: string;
  upNextTitle: string | null;
}

export interface DeriveMusicBarInput {
  isSignedIn: boolean;
  activeRoomName: string | null;
  playback: RoomPlaybackState;
  queue: MusicQueueItem[];
  currentSec: number;
  durationSec: number;
}

/**
 * Pure derivation of all display text, button enabled states, and progress
 * percentage for the persistent cross-view music playback control bar.
 */
export function deriveMusicBarState(input: DeriveMusicBarInput): MusicBarDerivedState {
  const { isSignedIn, activeRoomName, playback, queue, currentSec, durationSec } = input;
  const hasRoom = Boolean(isSignedIn && activeRoomName);
  const hasTrack = Boolean(hasRoom && playback.videoId);
  const isPlaying = Boolean(hasTrack && playback.status === 'playing');

  const effectiveDuration = Math.max(0, durationSec || playback.durationSec || 0);
  const safeCurrent = hasTrack ? Math.max(0, currentSec) : 0;
  const clampedCurrent = effectiveDuration > 0 ? Math.min(safeCurrent, effectiveDuration) : safeCurrent;
  const progressPercent =
    hasTrack && effectiveDuration > 0
      ? Math.max(0, Math.min(100, (clampedCurrent / effectiveDuration) * 100))
      : 0;

  let songTitle = 'No song playing';
  let subtitle = 'Open Music Room to listen together';

  if (hasTrack) {
    songTitle = playback.title?.trim() || 'Untitled track';
    const artist = playback.channelTitle?.trim() || 'YouTube';
    subtitle = activeRoomName ? `${artist} · ${activeRoomName}` : artist;
  } else if (hasRoom && queue.length > 0) {
    songTitle = queue[0].title?.trim() || 'Queue ready';
    subtitle = `${activeRoomName} · Press Play to start (${queue.length} queued)`;
  } else if (hasRoom) {
    songTitle = 'No song playing';
    subtitle = `${activeRoomName} · Pick a song in Music Room`;
  } else if (isSignedIn) {
    songTitle = 'No song playing';
    subtitle = 'Create or join a Music Room to listen together';
  }

  // Find the next track in queue after the currently playing item
  let upNextTitle: string | null = null;
  if (hasRoom && queue.length > 0) {
    const currentIdx = playback.currentQueueItemId
      ? queue.findIndex((q) => q.id === playback.currentQueueItemId)
      : playback.videoId
        ? queue.findIndex((q) => q.videoId === playback.videoId)
        : -1;
    if (currentIdx >= 0 && currentIdx + 1 < queue.length) {
      upNextTitle = queue[currentIdx + 1].title;
    } else if (!hasTrack && queue.length > 0) {
      upNextTitle = queue[0].title;
    }
  }

  return {
    hasTrack,
    isPlaying,
    songTitle,
    subtitle,
    canPlayPause: hasRoom && (hasTrack || queue.length > 0),
    canSkipNext: hasRoom && queue.length > 0,
    canSkipPrev: hasRoom && (hasTrack || queue.length > 0),
    progressPercent,
    elapsedLabel: hasTrack ? formatDuration(clampedCurrent) : '0:00',
    durationLabel: hasTrack && effectiveDuration > 0 ? formatDuration(effectiveDuration) : '--:--',
    upNextTitle,
  };
}

/**
 * Determines whether the docked, visible mini YouTube player should mount.
 * Ensures at most ONE YouTube IFrame Player exists at a time (either the full
 * Music Room stage player or the visible docked mini-player on other views).
 */
export function shouldMountMiniPlayer(args: {
  isMusicRoomVisible: boolean;
  activeRoomId: string | null;
  videoId: string | null;
}): boolean {
  return !args.isMusicRoomVisible && Boolean(args.activeRoomId) && Boolean(args.videoId);
}

export type FloatingPlayerSource = 'room' | 'standalone' | null;

/**
 * Determines which YouTube source (synced Room or standalone YouTube Music)
 * should stay mounted in the draggable floating dock when outside Music Hub.
 */
export function shouldMountFloatingYouTubePlayer(args: {
  isMusicRoomVisible: boolean;
  usingLocal: boolean;
  activeRoomId: string | null;
  roomVideoId: string | null;
  standaloneVideoId: string | null;
}): FloatingPlayerSource {
  if (args.isMusicRoomVisible || args.usingLocal) return null;
  if (args.activeRoomId && args.roomVideoId) return 'room';
  if (args.standaloneVideoId) return 'standalone';
  return null;
}
