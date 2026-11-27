export type MusicSource = 'youtube' | 'youtube-music';
export type PlaybackStatus = 'playing' | 'paused';

export interface RoomPlaybackState {
  roomId: string;
  videoId: string | null;
  title: string;
  channelTitle: string;
  thumbnail: string;
  durationSec: number;
  source: MusicSource;
  status: PlaybackStatus;
  position: number;
  startedAt: number | null;
  updatedAt: number;
  updatedBy: string;
  currentQueueItemId: string | null;
  version: number;
}

export interface MusicQueueItem {
  id: string;
  videoId: string;
  title: string;
  thumbnail: string;
  channelTitle: string;
  durationSec: number;
  source: MusicSource;
  addedByUid: string;
  addedByName: string;
  addedAt: number;
  order: number;
}

export interface RoomMemberPresence {
  uid: string;
  displayName: string;
  photoURL: string;
  status: 'online' | 'offline';
  joinedAt: number;
  lastSeenAt: number;
}

export interface AuthoritativeMusicRoom {
  roomId: string;
  name: string;
  type: 'music' | 'study';
  joinCode: string;
  ownerId: string;
  memberIds: string[];
  playback: RoomPlaybackState;
  queue: MusicQueueItem[];
  members: Record<string, RoomMemberPresence>;
  processedCommandIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface TrackPayload {
  videoId: string;
  title: string;
  thumbnail: string;
  channelTitle: string;
  durationSec: number;
  source: MusicSource;
}

export type MusicCommand =
  | { type: 'PLAY'; commandId: string; position?: number }
  | { type: 'PAUSE'; commandId: string; position?: number }
  | { type: 'SEEK'; commandId: string; position: number }
  | { type: 'PLAY_TRACK'; commandId: string; track: TrackPayload; queueItemId?: string | null }
  | { type: 'NEXT'; commandId: string; expectedVersion?: number }
  | { type: 'PREVIOUS'; commandId: string; expectedVersion?: number }
  | { type: 'TRACK_ENDED'; commandId: string; videoId: string; expectedVersion: number }
  | { type: 'QUEUE_ADD'; commandId: string; itemId?: string; track: TrackPayload; playIfIdle?: boolean }
  | { type: 'QUEUE_REMOVE'; commandId: string; itemId: string }
  | { type: 'QUEUE_REORDER'; commandId: string; fromIndex: number; toIndex: number };

export interface CommandActor {
  uid: string;
  displayName: string;
}

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export function isValidYouTubeVideoId(videoId: string): boolean {
  return YOUTUBE_ID_REGEX.test(videoId);
}

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (YOUTUBE_ID_REGEX.test(trimmed)) return trimmed;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const allowedHosts = new Set([
      'youtube.com',
      'www.youtube.com',
      'm.youtube.com',
      'music.youtube.com',
      'youtu.be',
      'www.youtu.be',
    ]);
    if (!allowedHosts.has(host)) return null;

    if (host.endsWith('youtu.be')) {
      const seg = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
      return YOUTUBE_ID_REGEX.test(seg) ? seg : null;
    }

    const vParam = parsed.searchParams.get('v');
    if (vParam && YOUTUBE_ID_REGEX.test(vParam)) return vParam;

    const parts = parsed.pathname.split('/').filter(Boolean);
    if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && parts[1]) {
      return YOUTUBE_ID_REGEX.test(parts[1]) ? parts[1] : null;
    }
  } catch {
    return null;
  }
  return null;
}

export function parseIsoDurationToSeconds(iso: string | undefined | null): number {
  if (!iso || typeof iso !== 'string') return 0;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return 0;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  return hours * 3600 + minutes * 60 + seconds;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function computeExpectedPosition(playback: RoomPlaybackState, serverNow: number): number {
  if (!playback.videoId) return 0;
  const base = Math.max(0, Number.isFinite(playback.position) ? playback.position : 0);
  if (playback.status !== 'playing' || playback.startedAt === null) {
    return clampPosition(base, playback.durationSec);
  }
  const elapsedSec = Math.max(0, (serverNow - playback.startedAt) / 1000);
  return clampPosition(base + elapsedSec, playback.durationSec);
}

function clampPosition(pos: number, durationSec: number): number {
  if (!Number.isFinite(pos) || pos < 0) return 0;
  if (durationSec > 0) return Math.min(pos, durationSec);
  return pos;
}

export function shouldSeekForDrift(
  localPosition: number,
  expectedPosition: number,
  thresholdSeconds = 1.6
): boolean {
  if (!Number.isFinite(localPosition) || !Number.isFinite(expectedPosition)) return false;
  return Math.abs(localPosition - expectedPosition) > thresholdSeconds;
}

export function shouldAcceptStateVersion(
  localVersion: number,
  incomingVersion: number,
  isReconnectSync = false
): boolean {
  if (isReconnectSync) return incomingVersion >= localVersion;
  return incomingVersion > localVersion;
}

export function createInitialPlayback(roomId: string, ownerId: string, now = Date.now()): RoomPlaybackState {
  return {
    roomId,
    videoId: null,
    title: '',
    channelTitle: '',
    thumbnail: '',
    durationSec: 0,
    source: 'youtube',
    status: 'paused',
    position: 0,
    startedAt: null,
    updatedAt: now,
    updatedBy: ownerId,
    currentQueueItemId: null,
    version: 0,
  };
}

export function generateJoinCode(length = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function normalizeQueueOrder(queue: MusicQueueItem[]): MusicQueueItem[] {
  return queue.map((item, idx) => ({ ...item, order: idx }));
}

function recordCommandId(existing: string[], commandId: string): string[] {
  const next = [...existing, commandId];
  return next.length > 200 ? next.slice(next.length - 200) : next;
}

export interface CommandApplyResult {
  changed: boolean;
  duplicate: boolean;
  room: AuthoritativeMusicRoom;
  reason?: string;
}

export function applyAuthoritativeCommand(
  room: AuthoritativeMusicRoom,
  command: MusicCommand,
  actor: CommandActor,
  serverNow: number
): CommandApplyResult {
  if (!command.commandId || room.processedCommandIds.includes(command.commandId)) {
    return { changed: false, duplicate: true, room, reason: 'Duplicate command ignored' };
  }

  const processed = recordCommandId(room.processedCommandIds, command.commandId);
  const pb = room.playback;
  const sortedQueue = [...room.queue].sort((a, b) => a.order - b.order);

  const nextVersion = pb.version + 1;

  switch (command.type) {
    case 'PLAY': {
      if (!pb.videoId) {
        if (sortedQueue.length === 0) {
          return { changed: false, duplicate: false, room, reason: 'No track loaded' };
        }
        const first = sortedQueue[0];
        return {
          changed: true,
          duplicate: false,
          room: {
            ...room,
            updatedAt: serverNow,
            processedCommandIds: processed,
            playback: {
              ...pb,
              videoId: first.videoId,
              title: first.title,
              channelTitle: first.channelTitle,
              thumbnail: first.thumbnail,
              durationSec: first.durationSec,
              source: first.source,
              status: 'playing',
              position: 0,
              startedAt: serverNow,
              updatedAt: serverNow,
              updatedBy: actor.uid,
              currentQueueItemId: first.id,
              version: nextVersion,
            },
          },
        };
      }
      const startPos =
        typeof command.position === 'number' && Number.isFinite(command.position)
          ? clampPosition(command.position, pb.durationSec)
          : computeExpectedPosition(pb, serverNow);
      return {
        changed: true,
        duplicate: false,
        room: {
          ...room,
          updatedAt: serverNow,
          processedCommandIds: processed,
          playback: {
            ...pb,
            status: 'playing',
            position: startPos,
            startedAt: serverNow,
            updatedAt: serverNow,
            updatedBy: actor.uid,
            version: nextVersion,
          },
        },
      };
    }

    case 'PAUSE': {
      if (!pb.videoId) {
        return { changed: false, duplicate: false, room, reason: 'No track loaded' };
      }
      const pausedPos =
        typeof command.position === 'number' && Number.isFinite(command.position)
          ? clampPosition(command.position, pb.durationSec)
          : computeExpectedPosition(pb, serverNow);
      return {
        changed: true,
        duplicate: false,
        room: {
          ...room,
          updatedAt: serverNow,
          processedCommandIds: processed,
          playback: {
            ...pb,
            status: 'paused',
            position: pausedPos,
            startedAt: null,
            updatedAt: serverNow,
            updatedBy: actor.uid,
            version: nextVersion,
          },
        },
      };
    }

    case 'SEEK': {
      if (!pb.videoId) {
        return { changed: false, duplicate: false, room, reason: 'No track loaded' };
      }
      const targetPos = clampPosition(command.position, pb.durationSec);
      return {
        changed: true,
        duplicate: false,
        room: {
          ...room,
          updatedAt: serverNow,
          processedCommandIds: processed,
          playback: {
            ...pb,
            position: targetPos,
            startedAt: pb.status === 'playing' ? serverNow : null,
            updatedAt: serverNow,
            updatedBy: actor.uid,
            version: nextVersion,
          },
        },
      };
    }

    case 'PLAY_TRACK': {
      if (!isValidYouTubeVideoId(command.track.videoId)) {
        return { changed: false, duplicate: false, room, reason: 'Invalid video ID' };
      }
      const matchedQueue = command.queueItemId
        ? sortedQueue.find((q) => q.id === command.queueItemId)
        : sortedQueue.find((q) => q.videoId === command.track.videoId);

      let nextQueue = sortedQueue;
      let queueItemId = matchedQueue?.id ?? null;

      if (!matchedQueue) {
        const createdId = `qi_${serverNow.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
        const newItem: MusicQueueItem = {
          id: createdId,
          videoId: command.track.videoId,
          title: command.track.title.slice(0, 200),
          thumbnail: command.track.thumbnail.slice(0, 500),
          channelTitle: command.track.channelTitle.slice(0, 120),
          durationSec: Math.max(0, Math.round(command.track.durationSec || 0)),
          source: command.track.source,
          addedByUid: actor.uid,
          addedByName: actor.displayName.slice(0, 80),
          addedAt: serverNow,
          order: sortedQueue.length,
        };
        nextQueue = normalizeQueueOrder([...sortedQueue, newItem]);
        queueItemId = createdId;
      }

      return {
        changed: true,
        duplicate: false,
        room: {
          ...room,
          updatedAt: serverNow,
          processedCommandIds: processed,
          queue: nextQueue,
          playback: {
            ...pb,
            videoId: command.track.videoId,
            title: command.track.title.slice(0, 200),
            channelTitle: command.track.channelTitle.slice(0, 120),
            thumbnail: command.track.thumbnail.slice(0, 500),
            durationSec: Math.max(0, Math.round(command.track.durationSec || 0)),
            source: command.track.source,
            status: 'playing',
            position: 0,
            startedAt: serverNow,
            updatedAt: serverNow,
            updatedBy: actor.uid,
            currentQueueItemId: queueItemId,
            version: nextVersion,
          },
        },
      };
    }

    case 'TRACK_ENDED': {
      // Prevent simultaneous double-skips when multiple devices report ENDED for the same track
      if (pb.videoId !== command.videoId || pb.version !== command.expectedVersion) {
        return { changed: false, duplicate: true, room, reason: 'Stale TRACK_ENDED ignored' };
      }
      return advanceQueue(room, sortedQueue, 1, actor, serverNow, processed);
    }

    case 'NEXT': {
      if (typeof command.expectedVersion === 'number' && command.expectedVersion < pb.version) {
        return { changed: false, duplicate: false, room, reason: 'Stale NEXT ignored' };
      }
      return advanceQueue(room, sortedQueue, 1, actor, serverNow, processed);
    }

    case 'PREVIOUS': {
      if (typeof command.expectedVersion === 'number' && command.expectedVersion < pb.version) {
        return { changed: false, duplicate: false, room, reason: 'Stale PREVIOUS ignored' };
      }
      const currentPos = computeExpectedPosition(pb, serverNow);
      if (pb.videoId && currentPos > 4) {
        return {
          changed: true,
          duplicate: false,
          room: {
            ...room,
            updatedAt: serverNow,
            processedCommandIds: processed,
            playback: {
              ...pb,
              position: 0,
              startedAt: pb.status === 'playing' ? serverNow : null,
              updatedAt: serverNow,
              updatedBy: actor.uid,
              version: nextVersion,
            },
          },
        };
      }
      return advanceQueue(room, sortedQueue, -1, actor, serverNow, processed);
    }

    case 'QUEUE_ADD': {
      if (!isValidYouTubeVideoId(command.track.videoId)) {
        return { changed: false, duplicate: false, room, reason: 'Invalid video ID' };
      }
      const itemId =
        command.itemId && /^[a-zA-Z0-9_-]{1,128}$/.test(command.itemId)
          ? command.itemId
          : `qi_${serverNow.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

      if (sortedQueue.some((item) => item.id === itemId)) {
        return { changed: false, duplicate: true, room, reason: 'Queue item already exists' };
      }

      const newItem: MusicQueueItem = {
        id: itemId,
        videoId: command.track.videoId,
        title: command.track.title.slice(0, 200),
        thumbnail: command.track.thumbnail.slice(0, 500),
        channelTitle: command.track.channelTitle.slice(0, 120),
        durationSec: Math.max(0, Math.round(command.track.durationSec || 0)),
        source: command.track.source,
        addedByUid: actor.uid,
        addedByName: actor.displayName.slice(0, 80),
        addedAt: serverNow,
        order: sortedQueue.length,
      };
      const nextQueue = normalizeQueueOrder([...sortedQueue, newItem]);
      const shouldAutoLoad = !pb.videoId && command.playIfIdle !== false;

      return {
        changed: true,
        duplicate: false,
        room: {
          ...room,
          updatedAt: serverNow,
          processedCommandIds: processed,
          queue: nextQueue,
          playback: shouldAutoLoad
            ? {
                ...pb,
                videoId: newItem.videoId,
                title: newItem.title,
                channelTitle: newItem.channelTitle,
                thumbnail: newItem.thumbnail,
                durationSec: newItem.durationSec,
                source: newItem.source,
                status: 'playing',
                position: 0,
                startedAt: serverNow,
                updatedAt: serverNow,
                updatedBy: actor.uid,
                currentQueueItemId: newItem.id,
                version: nextVersion,
              }
            : {
                ...pb,
                updatedAt: serverNow,
                updatedBy: actor.uid,
                version: nextVersion,
              },
        },
      };
    }

    case 'QUEUE_REMOVE': {
      const idx = sortedQueue.findIndex((q) => q.id === command.itemId);
      if (idx === -1) {
        return { changed: false, duplicate: false, room, reason: 'Queue item not found' };
      }
      const nextQueue = normalizeQueueOrder(sortedQueue.filter((q) => q.id !== command.itemId));
      const removedCurrent = pb.currentQueueItemId === command.itemId;

      if (!removedCurrent) {
        return {
          changed: true,
          duplicate: false,
          room: {
            ...room,
            updatedAt: serverNow,
            processedCommandIds: processed,
            queue: nextQueue,
            playback: {
              ...pb,
              updatedAt: serverNow,
              updatedBy: actor.uid,
              version: nextVersion,
            },
          },
        };
      }

      const fallback = nextQueue[idx] ?? nextQueue[0] ?? null;
      return {
        changed: true,
        duplicate: false,
        room: {
          ...room,
          updatedAt: serverNow,
          processedCommandIds: processed,
          queue: nextQueue,
          playback: fallback
            ? {
                ...pb,
                videoId: fallback.videoId,
                title: fallback.title,
                channelTitle: fallback.channelTitle,
                thumbnail: fallback.thumbnail,
                durationSec: fallback.durationSec,
                source: fallback.source,
                status: pb.status,
                position: 0,
                startedAt: pb.status === 'playing' ? serverNow : null,
                updatedAt: serverNow,
                updatedBy: actor.uid,
                currentQueueItemId: fallback.id,
                version: nextVersion,
              }
            : {
                ...createInitialPlayback(room.roomId, actor.uid, serverNow),
                version: nextVersion,
              },
        },
      };
    }

    case 'QUEUE_REORDER': {
      const { fromIndex, toIndex } = command;
      if (
        !Number.isInteger(fromIndex) ||
        !Number.isInteger(toIndex) ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= sortedQueue.length ||
        toIndex >= sortedQueue.length ||
        fromIndex === toIndex
      ) {
        return { changed: false, duplicate: false, room, reason: 'Invalid reorder indices' };
      }
      const copy = [...sortedQueue];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, moved);
      const nextQueue = normalizeQueueOrder(copy);
      return {
        changed: true,
        duplicate: false,
        room: {
          ...room,
          updatedAt: serverNow,
          processedCommandIds: processed,
          queue: nextQueue,
          playback: {
            ...pb,
            updatedAt: serverNow,
            updatedBy: actor.uid,
            version: nextVersion,
          },
        },
      };
    }
  }
}

function advanceQueue(
  room: AuthoritativeMusicRoom,
  sortedQueue: MusicQueueItem[],
  delta: 1 | -1,
  actor: CommandActor,
  serverNow: number,
  processed: string[]
): CommandApplyResult {
  const pb = room.playback;
  const nextVersion = pb.version + 1;

  if (sortedQueue.length === 0) {
    return {
      changed: true,
      duplicate: false,
      room: {
        ...room,
        updatedAt: serverNow,
        processedCommandIds: processed,
        playback: {
          ...pb,
          status: 'paused',
          position: 0,
          startedAt: null,
          updatedAt: serverNow,
          updatedBy: actor.uid,
          version: nextVersion,
        },
      },
    };
  }

  let curIdx = sortedQueue.findIndex((q) => q.id === pb.currentQueueItemId);
  if (curIdx === -1 && pb.videoId) {
    curIdx = sortedQueue.findIndex((q) => q.videoId === pb.videoId);
  }

  let targetIdx = curIdx === -1 ? 0 : curIdx + delta;
  if (targetIdx < 0) targetIdx = 0;

  if (targetIdx >= sortedQueue.length) {
    // End of queue reached: pause cleanly at end
    return {
      changed: true,
      duplicate: false,
      room: {
        ...room,
        updatedAt: serverNow,
        processedCommandIds: processed,
        playback: {
          ...pb,
          status: 'paused',
          position: 0,
          startedAt: null,
          updatedAt: serverNow,
          updatedBy: actor.uid,
          version: nextVersion,
        },
      },
    };
  }

  const nextTrack = sortedQueue[targetIdx];
  return {
    changed: true,
    duplicate: false,
    room: {
      ...room,
      updatedAt: serverNow,
      processedCommandIds: processed,
      playback: {
        ...pb,
        videoId: nextTrack.videoId,
        title: nextTrack.title,
        channelTitle: nextTrack.channelTitle,
        thumbnail: nextTrack.thumbnail,
        durationSec: nextTrack.durationSec,
        source: nextTrack.source,
        status: 'playing',
        position: 0,
        startedAt: serverNow,
        updatedAt: serverNow,
        updatedBy: actor.uid,
        currentQueueItemId: nextTrack.id,
        version: nextVersion,
      },
    },
  };
}

export interface RoomSyncEligibility {
  roomId: string;
  memberIds: string[];
  hasPendingWrites?: boolean;
}

/**
 * Returns true only when the room document has been confirmed by the Firestore
 * server (not a local optimistic pending write from an in-flight batch) and the
 * signed-in user is explicitly listed in `memberIds`.
 *
 * Calling subcollection listeners or presence writes before server confirmation
 * causes Firestore security rules to reject them with permission-denied.
 */
export function isRoomReadyForSync(
  room: RoomSyncEligibility | null | undefined,
  uid: string | null | undefined
): boolean {
  if (!room || !room.roomId || !uid) return false;
  if (room.hasPendingWrites) return false;
  return Array.isArray(room.memberIds) && room.memberIds.includes(uid);
}

const YOUTUBE_PLAYLIST_ID_REGEX = /^[a-zA-Z0-9_-]{10,64}$/;

/**
 * Extracts a YouTube or YouTube Music playlist ID (`list=...` or raw ID).
 */
export function extractYouTubePlaylistId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (
    YOUTUBE_PLAYLIST_ID_REGEX.test(trimmed) &&
    (trimmed.startsWith('PL') ||
      trimmed.startsWith('OLAK') ||
      trimmed.startsWith('RD') ||
      trimmed.startsWith('UU') ||
      trimmed.startsWith('LL') ||
      trimmed.startsWith('FL'))
  ) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const allowedHosts = new Set([
      'youtube.com',
      'www.youtube.com',
      'm.youtube.com',
      'music.youtube.com',
      'youtu.be',
      'www.youtu.be',
    ]);
    if (!allowedHosts.has(host)) return null;
    const listParam = parsed.searchParams.get('list');
    if (listParam && YOUTUBE_PLAYLIST_ID_REGEX.test(listParam)) {
      return listParam;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Determines whether a YouTube video entry is likely a music track
 * (YouTube Music categoryId === "10" or official artist/topic channels).
 */
export function isLikelyMusicVideo(
  categoryId?: string | null,
  channelTitle?: string | null,
  title?: string | null
): boolean {
  if (categoryId === '10') return true;
  const ch = (channelTitle || '').toLowerCase();
  if (ch.endsWith(' - topic') || ch.includes('vevo') || ch.includes('records') || ch.includes('music')) {
    return true;
  }
  const t = (title || '').toLowerCase();
  return (
    t.includes('official audio') ||
    t.includes('official music video') ||
    t.includes('(lyrics)') ||
    t.includes('feat.')
  );
}


