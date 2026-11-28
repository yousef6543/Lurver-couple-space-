import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppSessionUser } from '../context/AuthContext';
import {
  createInitialPlayback,
  isRoomReadyForSync,
  shouldAcceptStateVersion,
  type MusicCommand,
  type MusicQueueItem,
  type RoomMemberPresence,
  type RoomPlaybackState,
} from '../utils/musicSyncLogic';
import { auth } from '../firebase';
import {
  addQueueItemToFirestore,
  persistPlaybackToFirestore,
  persistQueueOrderToFirestore,
  removeQueueItemFromFirestore,
  subscribeRoomDetails,
  updateMemberPresence,
  type FirestoreRoomSummary,
} from '../services/musicRoomFirestore';

export type SyncConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline';

interface UseMusicRoomSyncArgs {
  room: FirestoreRoomSummary | null;
  user: AppSessionUser | null;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  onNotify?: (msg: string) => void;
}

export function useMusicRoomSync({ room, user, getIdToken, onNotify }: UseMusicRoomSyncArgs) {
  const [playback, setPlayback] = useState<RoomPlaybackState>(() =>
    room ? room.playback : createInitialPlayback('', '')
  );
  const [queue, setQueue] = useState<MusicQueueItem[]>([]);
  const [members, setMembers] = useState<RoomMemberPresence[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<SyncConnectionStatus>('offline');
  const [rttMs, setRttMs] = useState<number | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const clockOffsetRef = useRef<number>(0); // serverNow - localNow
  const latestVersionRef = useRef<number>(-1);
  const lastPersistedVersionRef = useRef<number>(-1);
  const pendingCommandsRef = useRef<MusicCommand[]>([]);
  const roomRef = useRef<FirestoreRoomSummary | null>(room);
  const queueRef = useRef<MusicQueueItem[]>([]);
  const userRef = useRef<AppSessionUser | null>(user);

  roomRef.current = room;
  queueRef.current = queue;
  userRef.current = user;

  const isConfirmedMember = isRoomReadyForSync(room, user?.uid);
  const getServerNow = useCallback(() => Date.now() + clockOffsetRef.current, []);

  // Reset version tracking when switching rooms
  useEffect(() => {
    const initialVersion = room ? room.playback.version : -1;
    latestVersionRef.current = initialVersion;
    lastPersistedVersionRef.current = initialVersion;
    setPlayback(room ? room.playback : createInitialPlayback('', ''));
    setQueue([]);
    setMembers([]);
    setSyncError(null);
  }, [room?.roomId]);

  // 1. Firestore real-time subscription (only attach for Firebase Google users when Firestore DB is enabled)
  useEffect(() => {
    if (!room?.roomId || !user || user.isGuest || !isConfirmedMember) return;
    if (!auth.currentUser || auth.currentUser.uid !== user.uid) return;
    const roomId = room.roomId;

    void updateMemberPresence(roomId, user, 'online').catch(() => {
      // Non-fatal; WebSocket still tracks live presence
    });

    const unsub = subscribeRoomDetails(roomId, {
      onRoom: (fsRoom) => {
        if (!fsRoom) return;
        if (shouldAcceptStateVersion(latestVersionRef.current, fsRoom.playback.version, true)) {
          latestVersionRef.current = fsRoom.playback.version;
          setPlayback(fsRoom.playback);
        }
      },
      onMembers: (fsMembers) => {
        setMembers((prev) => {
          // Merge Firestore members with live WebSocket online status if newer
          const byId = new Map<string, RoomMemberPresence>();
          for (const m of fsMembers) byId.set(m.uid, m);
          for (const m of prev) {
            const existing = byId.get(m.uid);
            if (!existing || m.lastSeenAt > existing.lastSeenAt) {
              byId.set(m.uid, m);
            }
          }
          return Array.from(byId.values());
        });
      },
      onQueue: (fsQueue) => {
        setQueue((prev) => (prev.length === 0 ? fsQueue : prev));
      },
      onError: (err) => {
        setSyncError(err.message);
      },
    });

    const onBeforeUnload = () => {
      if (auth.currentUser?.uid === user.uid) {
        void updateMemberPresence(roomId, user, 'offline').catch(() => {});
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      unsub();
      if (auth.currentUser?.uid === user.uid) {
        void updateMemberPresence(roomId, user, 'offline').catch(() => {});
      }
    };
  }, [room?.roomId, user, isConfirmedMember]);

  // 2. Authoritative WebSocket real-time sync engine with auto-reconnect & clock calibration
  useEffect(() => {
    if (!room?.roomId || !user) {
      setConnectionStatus('offline');
      return;
    }
    if (!isConfirmedMember) {
      setConnectionStatus('connecting');
      return;
    }

    let cancelled = false;
    let reconnectAttempt = 0;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;

    const connect = async () => {
      if (cancelled) return;
      setConnectionStatus(reconnectAttempt === 0 ? 'connecting' : 'reconnecting');

      let token: string | null = null;
      try {
        token = await getIdToken(reconnectAttempt > 0);
      } catch {
        token = null;
      }

      if (!token || cancelled) {
        setConnectionStatus('offline');
        setSyncError('Sign in with Google or continue as a guest to connect to live sync.');
        return;
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/music?token=${encodeURIComponent(token)}`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) {
          ws.close();
          return;
        }
        reconnectAttempt = 0;
        setSyncError(null);
        // Immediate clock calibration ping
        ws.send(JSON.stringify({ type: 'PING', clientSentAt: Date.now() }));
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'PING', clientSentAt: Date.now() }));
          }
        }, 25000);
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }

        if (msg.type === 'PONG' && typeof msg.serverNow === 'number' && typeof msg.clientSentAt === 'number') {
          const now = Date.now();
          const rtt = Math.max(0, now - msg.clientSentAt);
          setRttMs(rtt);
          clockOffsetRef.current = msg.serverNow + rtt / 2 - now;
          return;
        }

        if (msg.type === 'AUTH_OK') {
          const curRoom = roomRef.current;
          if (!curRoom) return;
          ws.send(
            JSON.stringify({
              type: 'JOIN_ROOM',
              roomId: curRoom.roomId,
              joinCode: curRoom.joinCode,
              bootstrap: {
                roomId: curRoom.roomId,
                name: curRoom.name,
                type: curRoom.type,
                joinCode: curRoom.joinCode,
                ownerId: curRoom.ownerId,
                memberIds: curRoom.memberIds,
                playback: curRoom.playback,
                queue: queueRef.current,
                createdAt: curRoom.createdAt,
              },
            })
          );
          return;
        }

        if (msg.type === 'ROOM_SYNC' || msg.type === 'ROOM_STATE' || msg.type === 'MEMBER_PRESENCE') {
          setConnectionStatus('connected');
          const serverRoom = msg.room as {
            playback?: RoomPlaybackState;
            queue?: MusicQueueItem[];
            members?: RoomMemberPresence[];
          };

          if (typeof msg.serverNow === 'number') {
            // Gentle clock offset update if no ping completed yet
            if (clockOffsetRef.current === 0) {
              clockOffsetRef.current = msg.serverNow - Date.now();
            }
          }

          if (serverRoom?.members) {
            setMembers(serverRoom.members);
          }

          const isFullSync = msg.type === 'ROOM_SYNC';
          if (serverRoom?.playback) {
            if (
              shouldAcceptStateVersion(
                latestVersionRef.current,
                serverRoom.playback.version,
                isFullSync
              )
            ) {
              latestVersionRef.current = serverRoom.playback.version;
              setPlayback(serverRoom.playback);
              if (Array.isArray(serverRoom.queue)) {
                setQueue(serverRoom.queue);
              }
            }
          }

          // Flush any queued offline commands on reconnect
          if (isFullSync && pendingCommandsRef.current.length > 0 && ws.readyState === WebSocket.OPEN) {
            const toFlush = [...pendingCommandsRef.current];
            pendingCommandsRef.current = [];
            for (const cmd of toFlush) {
              ws.send(JSON.stringify({ type: 'COMMAND', roomId: room.roomId, command: cmd }));
            }
          }
          return;
        }

        if (msg.type === 'ERROR') {
          const errText = typeof msg.error === 'string' ? msg.error : 'Sync error';
          setSyncError(errText);
          onNotify?.(errText);
        }
      };

      ws.onclose = () => {
        if (pingTimer) {
          window.clearInterval(pingTimer);
          pingTimer = null;
        }
        if (cancelled) return;
        setConnectionStatus('reconnecting');
        const delay = Math.min(15000, 1000 * Math.pow(2, reconnectAttempt));
        reconnectAttempt += 1;
        reconnectTimer = window.setTimeout(() => {
          void connect();
        }, delay);
      };

      ws.onerror = () => {
        // Handled cleanly by onclose reconnect loop
      };
    };

    void connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (pingTimer) window.clearInterval(pingTimer);
      if (wsRef.current) {
        try {
          if (wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: 'LEAVE_ROOM' }));
          }
          wsRef.current.close();
        } catch {
          // Ignore
        }
        wsRef.current = null;
      }
    };
  }, [room?.roomId, user, isConfirmedMember, getIdToken, onNotify]);

  // Persist confirmed playback changes back to Firestore when the acting user triggered them
  useEffect(() => {
    const curRoom = roomRef.current;
    const curUser = userRef.current;
    if (!curRoom || !curUser || !isRoomReadyForSync(curRoom, curUser.uid)) return;
    if (playback.version <= 0 || playback.version <= lastPersistedVersionRef.current) return;
    if (playback.updatedBy !== curUser.uid) return;
    lastPersistedVersionRef.current = playback.version;
    void persistPlaybackToFirestore(curRoom.roomId, curUser, playback).catch(() => {
      // Non-fatal if rules reject stale version
    });
  }, [playback]);

  // Send authoritative command over WebSocket (and mirror queue mutations to Firestore for durability)
  const sendCommand = useCallback((command: MusicCommand) => {
    const curRoom = roomRef.current;
    const curUser = userRef.current;
    if (!curRoom || !curUser) return;

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'COMMAND', roomId: curRoom.roomId, command }));
    } else {
      pendingCommandsRef.current.push(command);
      onNotify?.('Reconnecting — command queued');
    }

    // Mirror durable queue changes to Firestore so reloads always restore full queue
    if (command.type === 'QUEUE_ADD') {
      const id = command.itemId || `qi_${Date.now().toString(36)}`;
      const item: MusicQueueItem = {
        id,
        videoId: command.track.videoId,
        title: command.track.title,
        thumbnail: command.track.thumbnail,
        channelTitle: command.track.channelTitle,
        durationSec: command.track.durationSec,
        source: command.track.source,
        addedByUid: curUser.uid,
        addedByName: curUser.displayName || curUser.email?.split('@')[0] || 'Member',
        addedAt: Date.now(),
        order: queueRef.current.length,
      };
      void addQueueItemToFirestore(curRoom.roomId, curUser, item).catch(() => {});
    } else if (command.type === 'QUEUE_REMOVE') {
      void removeQueueItemFromFirestore(curRoom.roomId, command.itemId).catch(() => {});
    } else if (command.type === 'QUEUE_REORDER') {
      const sorted = [...queueRef.current].sort((a, b) => a.order - b.order);
      if (
        command.fromIndex >= 0 &&
        command.toIndex >= 0 &&
        command.fromIndex < sorted.length &&
        command.toIndex < sorted.length
      ) {
        const copy = [...sorted];
        const [moved] = copy.splice(command.fromIndex, 1);
        copy.splice(command.toIndex, 0, moved);
        void persistQueueOrderToFirestore(curRoom.roomId, copy).catch(() => {});
      }
    }
  }, [onNotify]);

  return {
    playback,
    queue,
    members,
    connectionStatus,
    rttMs,
    syncError,
    getServerNow,
    sendCommand,
  };
}
