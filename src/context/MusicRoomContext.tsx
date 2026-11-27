import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { useSpace } from './SpaceContext';
import {
  createFirestoreMusicRoom,
  joinFirestoreRoomByCode,
  subscribeUserRooms,
  type FirestoreRoomSummary,
} from '../services/musicRoomFirestore';
import { useMusicRoomSync, type SyncConnectionStatus } from '../hooks/useMusicRoomSync';
import type {
  MusicCommand,
  MusicQueueItem,
  RoomMemberPresence,
  RoomPlaybackState,
  TrackPayload,
} from '../utils/musicSyncLogic';

const ACTIVE_ROOM_KEY = 'ss-active-music-room-id';

function makeCommandId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

interface MusicRoomContextValue {
  rooms: FirestoreRoomSummary[];
  roomsLoading: boolean;
  activeRoomId: string;
  setActiveRoomId: (roomId: string) => void;
  activeRoom: FirestoreRoomSummary | null;
  roomActionBusy: boolean;
  roomActionError: string | null;
  setRoomActionError: (err: string | null) => void;
  youtubeConfigured: boolean | null;
  createRoom: (name: string) => Promise<void>;
  joinRoomByCode: (code: string) => Promise<void>;
  // Live synchronized playback state
  playback: RoomPlaybackState;
  queue: MusicQueueItem[];
  members: RoomMemberPresence[];
  connectionStatus: SyncConnectionStatus;
  rttMs: number | null;
  syncError: string | null;
  getServerNow: () => number;
  sendCommand: (command: MusicCommand) => void;
  // Live playback progress
  currentSec: number;
  durationSec: number;
  handleProgressTick: (cur: number, dur: number) => void;
  // Collaborative playback controls (accessible across all views)
  handlePlayPause: () => void;
  handleSkipNext: () => void;
  handleSkipPrev: () => void;
  handleSeekCommit: (targetSec: number) => void;
  handleUserPlay: (pos: number) => void;
  handleUserPause: (pos: number) => void;
  handleTrackEnded: (videoId: string, version: number) => void;
  handleAddToQueue: (track: TrackPayload) => void;
  handlePlayNow: (track: TrackPayload) => void;
  handleQueueMany: (tracks: TrackPayload[], playFirst: boolean, label: string) => void;
  handlePlayQueueItem: (qItemId: string) => void;
  handleReorderQueue: (fromIndex: number, toIndex: number) => void;
  handleRemoveQueueItem: (itemId: string) => void;
}

const MusicRoomContext = createContext<MusicRoomContextValue | null>(null);

export function MusicRoomProvider({ children }: { children: React.ReactNode }) {
  const { user, getIdToken } = useAuth();
  const { showToast } = useSpace();

  const [rooms, setRooms] = useState<FirestoreRoomSummary[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [activeRoomId, setActiveRoomId] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_ROOM_KEY) || '';
    } catch {
      return '';
    }
  });
  const [roomActionBusy, setRoomActionBusy] = useState(false);
  const [roomActionError, setRoomActionError] = useState<string | null>(null);
  const [youtubeConfigured, setYoutubeConfigured] = useState<boolean | null>(null);

  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);

  const activeRoom = rooms.find((r) => r.roomId === activeRoomId) || null;

  // Check server YouTube Data API availability once
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setYoutubeConfigured(Boolean(d.youtubeApiConfigured)))
      .catch(() => setYoutubeConfigured(null));
  }, []);

  // Subscribe to user's Music Rooms once authenticated (persists across all views)
  useEffect(() => {
    if (!user) {
      setRooms([]);
      setCurrentSec(0);
      setDurationSec(0);
      return;
    }
    setRoomsLoading(true);
    const unsub = subscribeUserRooms(
      user,
      getIdToken,
      (list) => {
        const musicRooms = list.filter((r) => r.type === 'music');
        setRooms(musicRooms);
        setRoomsLoading(false);
        const confirmed = musicRooms.filter((r) => !r.hasPendingWrites);
        setActiveRoomId((prev) => {
          if (prev && musicRooms.some((r) => r.roomId === prev)) return prev;
          return confirmed[0]?.roomId || prev || '';
        });
      },
      (err) => {
        setRoomsLoading(false);
        setRoomActionError(err.message);
      }
    );
    return () => unsub();
  }, [user, getIdToken]);

  useEffect(() => {
    try {
      if (activeRoomId) localStorage.setItem(ACTIVE_ROOM_KEY, activeRoomId);
      else localStorage.removeItem(ACTIVE_ROOM_KEY);
    } catch {
      // Ignore storage error
    }
  }, [activeRoomId]);

  const {
    playback,
    queue,
    members,
    connectionStatus,
    rttMs,
    syncError,
    getServerNow,
    sendCommand,
  } = useMusicRoomSync({
    room: activeRoom,
    user,
    getIdToken,
    onNotify: showToast,
  });

  // Reset local progress counters when track clears or changes
  useEffect(() => {
    if (!playback.videoId) {
      setCurrentSec(0);
      setDurationSec(0);
    } else if (playback.durationSec > 0) {
      setDurationSec(playback.durationSec);
    }
  }, [playback.videoId, playback.durationSec]);

  const createRoom = useCallback(
    async (name: string) => {
      if (!user) return;
      setRoomActionBusy(true);
      setRoomActionError(null);
      try {
        const created = await createFirestoreMusicRoom(
          user,
          getIdToken,
          name.trim() || 'Syasya × Yousef Music Room',
          'music'
        );
        setActiveRoomId(created.roomId);
        showToast(`Created room · Code ${created.joinCode}`);
      } catch (err) {
        setRoomActionError(err instanceof Error ? err.message : 'Could not create room.');
        throw err;
      } finally {
        setRoomActionBusy(false);
      }
    },
    [user, getIdToken, showToast]
  );

  const joinRoomByCode = useCallback(
    async (code: string) => {
      if (!user || !code.trim()) return;
      const normalized = code.trim().toUpperCase();
      const alreadyJoined = rooms.find((r) => r.joinCode.toUpperCase() === normalized);
      if (alreadyJoined) {
        setActiveRoomId(alreadyJoined.roomId);
        setRoomActionError(null);
        showToast(`Switched to ${alreadyJoined.name}`);
        return;
      }
      setRoomActionBusy(true);
      setRoomActionError(null);
      try {
        const joinedId = await joinFirestoreRoomByCode(user, getIdToken, normalized);
        setActiveRoomId(joinedId);
        showToast('Joined Music Room');
      } catch (err) {
        setRoomActionError(err instanceof Error ? err.message : 'Could not join room.');
        throw err;
      } finally {
        setRoomActionBusy(false);
      }
    },
    [user, getIdToken, rooms, showToast]
  );

  const handleProgressTick = useCallback((cur: number, dur: number) => {
    setCurrentSec(cur);
    if (dur > 0) setDurationSec(dur);
  }, []);

  const handlePlayPause = useCallback(() => {
    if (playback.status === 'playing') {
      sendCommand({ type: 'PAUSE', commandId: makeCommandId('pause'), position: currentSec });
    } else {
      sendCommand({ type: 'PLAY', commandId: makeCommandId('play'), position: currentSec });
    }
  }, [playback.status, currentSec, sendCommand]);

  const handleSkipNext = useCallback(() => {
    sendCommand({
      type: 'NEXT',
      commandId: makeCommandId('next'),
      expectedVersion: playback.version,
    });
  }, [sendCommand, playback.version]);

  const handleSkipPrev = useCallback(() => {
    sendCommand({
      type: 'PREVIOUS',
      commandId: makeCommandId('prev'),
      expectedVersion: playback.version,
    });
  }, [sendCommand, playback.version]);

  const handleSeekCommit = useCallback(
    (targetSec: number) => {
      setCurrentSec(targetSec);
      sendCommand({ type: 'SEEK', commandId: makeCommandId('seek'), position: targetSec });
    },
    [sendCommand]
  );

  const handleUserPlay = useCallback(
    (pos: number) => {
      sendCommand({ type: 'PLAY', commandId: makeCommandId('ytplay'), position: pos });
    },
    [sendCommand]
  );

  const handleUserPause = useCallback(
    (pos: number) => {
      sendCommand({ type: 'PAUSE', commandId: makeCommandId('ytpause'), position: pos });
    },
    [sendCommand]
  );

  const handleTrackEnded = useCallback(
    (videoId: string, version: number) => {
      sendCommand({
        type: 'TRACK_ENDED',
        commandId: makeCommandId('end'),
        videoId,
        expectedVersion: version,
      });
    },
    [sendCommand]
  );

  const handleAddToQueue = useCallback(
    (track: TrackPayload) => {
      const itemId = `qi_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      sendCommand({
        type: 'QUEUE_ADD',
        commandId: makeCommandId('qadd'),
        itemId,
        track,
        playIfIdle: true,
      });
      showToast(`Queued “${track.title.slice(0, 32)}”`);
    },
    [sendCommand, showToast]
  );

  const handlePlayNow = useCallback(
    (track: TrackPayload) => {
      sendCommand({
        type: 'PLAY_TRACK',
        commandId: makeCommandId('play'),
        track,
      });
    },
    [sendCommand]
  );

  const handleQueueMany = useCallback(
    (tracks: TrackPayload[], playFirst: boolean, label: string) => {
      if (tracks.length === 0) return;
      tracks.forEach((track, idx) => {
        const itemId = `qi_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
        sendCommand({
          type: 'QUEUE_ADD',
          commandId: makeCommandId(`qbulk${idx}`),
          itemId,
          track,
          playIfIdle: idx === 0 && !playFirst,
        });
        if (idx === 0 && playFirst) {
          sendCommand({
            type: 'PLAY_TRACK',
            commandId: makeCommandId('playfirst'),
            queueItemId: itemId,
            track,
          });
        }
      });
      showToast(
        playFirst
          ? `Playing “${label}” (${tracks.length} tracks queued)`
          : `Added ${tracks.length} tracks from “${label}”`
      );
    },
    [sendCommand, showToast]
  );

  const handlePlayQueueItem = useCallback(
    (qItemId: string) => {
      const found = queue.find((q) => q.id === qItemId);
      if (!found) return;
      sendCommand({
        type: 'PLAY_TRACK',
        commandId: makeCommandId('qplay'),
        queueItemId: found.id,
        track: {
          videoId: found.videoId,
          title: found.title,
          channelTitle: found.channelTitle,
          thumbnail: found.thumbnail,
          durationSec: found.durationSec,
          source: found.source,
        },
      });
    },
    [queue, sendCommand]
  );

  const handleReorderQueue = useCallback(
    (fromIndex: number, toIndex: number) => {
      sendCommand({
        type: 'QUEUE_REORDER',
        commandId: makeCommandId('re'),
        fromIndex,
        toIndex,
      });
    },
    [sendCommand]
  );

  const handleRemoveQueueItem = useCallback(
    (itemId: string) => {
      sendCommand({
        type: 'QUEUE_REMOVE',
        commandId: makeCommandId('rm'),
        itemId,
      });
    },
    [sendCommand]
  );

  return (
    <MusicRoomContext.Provider
      value={{
        rooms,
        roomsLoading,
        activeRoomId,
        setActiveRoomId,
        activeRoom,
        roomActionBusy,
        roomActionError,
        setRoomActionError,
        youtubeConfigured,
        createRoom,
        joinRoomByCode,
        playback,
        queue,
        members,
        connectionStatus,
        rttMs,
        syncError,
        getServerNow,
        sendCommand,
        currentSec,
        durationSec,
        handleProgressTick,
        handlePlayPause,
        handleSkipNext,
        handleSkipPrev,
        handleSeekCommit,
        handleUserPlay,
        handleUserPause,
        handleTrackEnded,
        handleAddToQueue,
        handlePlayNow,
        handleQueueMany,
        handlePlayQueueItem,
        handleReorderQueue,
        handleRemoveQueueItem,
      }}
    >
      {children}
    </MusicRoomContext.Provider>
  );
}

export function useMusicRoom(): MusicRoomContextValue {
  const ctx = useContext(MusicRoomContext);
  if (!ctx) throw new Error('useMusicRoom must be used inside MusicRoomProvider');
  return ctx;
}
