import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  createInitialPlayback,
  generateJoinCode,
  isValidYouTubeVideoId,
  type MusicQueueItem,
  type RoomMemberPresence,
  type RoomPlaybackState,
} from '../utils/musicSyncLogic';

export interface SessionUserLike {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  isGuest?: boolean;
}

export interface FirestoreRoomSummary {
  roomId: string;
  name: string;
  type: 'music' | 'study';
  joinCode: string;
  ownerId: string;
  memberIds: string[];
  playback: RoomPlaybackState;
  createdAt: number;
  updatedAt: number;
  hasPendingWrites: boolean;
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function safeDisplayName(user: SessionUserLike): string {
  const base = user.displayName || user.email?.split('@')[0] || 'Member';
  return base.trim().slice(0, 80) || 'Member';
}

function safePhotoUrl(user: SessionUserLike): string {
  return user.photoURL && user.photoURL.startsWith('https://') ? user.photoURL.slice(0, 500) : '';
}

function mapServerRoomToSummary(raw: Record<string, unknown>): FirestoreRoomSummary {
  const pb = (raw.playback || {}) as Record<string, unknown>;
  const roomId = String(raw.roomId || '');
  return {
    roomId,
    name: String(raw.name || 'Shared Music Room'),
    type: raw.type === 'study' ? 'study' : 'music',
    joinCode: String(raw.joinCode || ''),
    ownerId: String(raw.ownerId || ''),
    memberIds: Array.isArray(raw.memberIds) ? raw.memberIds.map(String) : [],
    playback: {
      roomId,
      videoId: typeof pb.videoId === 'string' ? pb.videoId : null,
      title: String(pb.title || ''),
      channelTitle: String(pb.channelTitle || ''),
      thumbnail: String(pb.thumbnail || ''),
      durationSec: Number(pb.durationSec || 0),
      source: pb.source === 'youtube-music' ? 'youtube-music' : 'youtube',
      status: pb.status === 'playing' ? 'playing' : 'paused',
      position: Number(pb.position || 0),
      startedAt: typeof pb.startedAt === 'number' ? pb.startedAt : null,
      updatedAt: Number(pb.updatedAt || 0),
      updatedBy: String(pb.updatedBy || ''),
      currentQueueItemId: typeof pb.currentQueueItemId === 'string' ? pb.currentQueueItemId : null,
      version: Number(pb.version || 0),
    },
    createdAt: toMillis(raw.createdAt),
    updatedAt: toMillis(raw.updatedAt),
    hasPendingWrites: false,
  };
}

// Local listeners notified when rooms are created/joined via REST backend (when Firestore DB is not attached to current project)
const restRoomsRefreshListeners = new Set<() => void>();
function notifyRestRoomsChanged() {
  for (const cb of restRoomsRefreshListeners) cb();
}

function canUseFirestoreForUser(user: SessionUserLike): boolean {
  return Boolean(db && !user.isGuest && auth.currentUser && auth.currentUser.uid === user.uid);
}

export async function upsertUserProfile(user: SessionUserLike, themePreference: 'light' | 'dark'): Promise<void> {
  if (!db || !canUseFirestoreForUser(user)) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: safeDisplayName(user),
        photoURL: safePhotoUrl(user),
        email: (user.email || '').slice(0, 200),
        themePreference,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: safeDisplayName(user),
        photoURL: safePhotoUrl(user),
        themePreference,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createFirestoreMusicRoom(
  user: SessionUserLike,
  getToken: (forceRefresh?: boolean) => Promise<string | null>,
  rawName: string,
  type: 'music' | 'study' = 'music'
): Promise<FirestoreRoomSummary> {
  const name = (rawName.trim() || 'Shared Music Room').slice(0, 80);

  if (!db || !canUseFirestoreForUser(user)) {
    const token = await getToken();
    if (!token) throw new Error('Session expired. Please sign in or restart guest mode.');
    const resp = await fetch('/api/music/rooms', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ name }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error || 'Could not create Music Room.');
    }
    notifyRestRoomsChanged();
    return mapServerRoomToSummary(data.room);
  }

  const roomId = `rm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const joinCode = generateJoinCode(6);
  const now = Date.now();
  const playback = createInitialPlayback(roomId, user.uid, now);

  const roomRef = doc(db, 'rooms', roomId);
  const inviteRef = doc(db, 'roomInvites', joinCode);
  const memberRef = doc(db, 'rooms', roomId, 'members', user.uid);

  const batch = writeBatch(db);
  batch.set(roomRef, {
    roomId,
    name,
    type,
    joinCode,
    ownerId: user.uid,
    memberIds: [user.uid],
    playback: {
      videoId: playback.videoId,
      title: playback.title,
      channelTitle: playback.channelTitle,
      thumbnail: playback.thumbnail,
      durationSec: playback.durationSec,
      source: playback.source,
      status: playback.status,
      position: playback.position,
      startedAt: playback.startedAt,
      updatedAt: playback.updatedAt,
      updatedBy: user.uid,
      currentQueueItemId: playback.currentQueueItemId,
      version: playback.version,
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(inviteRef, {
    joinCode,
    roomId,
    roomName: name,
    roomType: type,
    ownerId: user.uid,
    createdAt: serverTimestamp(),
  });

  batch.set(memberRef, {
    uid: user.uid,
    displayName: safeDisplayName(user),
    photoURL: safePhotoUrl(user),
    status: 'online',
    joinedAt: serverTimestamp(),
    lastSeenAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      roomId,
      name,
      type,
      joinCode,
      ownerId: user.uid,
      memberIds: [user.uid],
      playback,
      createdAt: now,
      updatedAt: now,
      hasPendingWrites: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}`);
  }
}

export async function joinFirestoreRoomByCode(
  user: SessionUserLike,
  getToken: (forceRefresh?: boolean) => Promise<string | null>,
  rawCode: string
): Promise<string> {
  const joinCode = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{6,12}$/.test(joinCode)) {
    throw new Error('Room join code must be 6–12 letters or numbers.');
  }

  if (!db || !canUseFirestoreForUser(user)) {
    const token = await getToken();
    if (!token) throw new Error('Session expired. Please sign in or restart guest mode.');
    const resp = await fetch('/api/music/rooms/join', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ joinCode }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error || 'No room found with that join code.');
    }
    notifyRestRoomsChanged();
    return String(data.room?.roomId || '');
  }

  const invitePath = `roomInvites/${joinCode}`;
  let roomId = '';
  try {
    const inviteSnap = await getDoc(doc(db, 'roomInvites', joinCode));
    if (!inviteSnap.exists()) {
      throw new Error('No room found with that join code.');
    }
    const data = inviteSnap.data();
    roomId = String(data.roomId || '');
  } catch (error) {
    if (error instanceof Error && error.message.includes('No room found')) throw error;
    handleFirestoreError(error, OperationType.GET, invitePath);
  }

  const roomRef = doc(db, 'rooms', roomId);
  const memberRef = doc(db, 'rooms', roomId, 'members', user.uid);

  const batch = writeBatch(db);
  batch.update(roomRef, {
    memberIds: arrayUnion(user.uid),
    updatedAt: serverTimestamp(),
  });
  batch.set(memberRef, {
    uid: user.uid,
    displayName: safeDisplayName(user),
    photoURL: safePhotoUrl(user),
    status: 'online',
    joinedAt: serverTimestamp(),
    lastSeenAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return roomId;
  } catch (error) {
    try {
      const existingSnap = await getDoc(roomRef);
      if (existingSnap.exists()) {
        await updateMemberPresence(roomId, user, 'online');
        return roomId;
      }
    } catch {
      // Throw original permission error with full context
    }
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function updateMemberPresence(
  roomId: string,
  user: SessionUserLike,
  status: 'online' | 'offline'
): Promise<void> {
  if (!db || !canUseFirestoreForUser(user)) return;
  const path = `rooms/${roomId}/members/${user.uid}`;
  const ref = doc(db, 'rooms', roomId, 'members', user.uid);
  try {
    const snap = await getDoc(ref);
    // Re-check auth after await in case signOut() completed while getDoc was in flight
    if (!auth.currentUser || auth.currentUser.uid !== user.uid) return;
    if (snap.exists()) {
      await updateDoc(ref, {
        displayName: safeDisplayName(user),
        photoURL: safePhotoUrl(user),
        status,
        lastSeenAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: user.uid,
        displayName: safeDisplayName(user),
        photoURL: safePhotoUrl(user),
        status,
        joinedAt: serverTimestamp(),
        lastSeenAt: serverTimestamp(),
      });
    }
  } catch (error) {
    // Ignore expected permission cancellation if user signed out mid-flight
    if (!auth.currentUser || auth.currentUser.uid !== user.uid) return;
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistPlaybackToFirestore(
  roomId: string,
  user: SessionUserLike,
  playback: RoomPlaybackState
): Promise<void> {
  if (!db || user.isGuest) return;
  if (!auth.currentUser || auth.currentUser.uid !== user.uid) return;
  const path = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      playback: {
        videoId: playback.videoId && isValidYouTubeVideoId(playback.videoId) ? playback.videoId : null,
        title: (playback.title || '').slice(0, 200),
        channelTitle: (playback.channelTitle || '').slice(0, 120),
        thumbnail:
          playback.thumbnail && playback.thumbnail.startsWith('https://')
            ? playback.thumbnail.slice(0, 500)
            : '',
        durationSec: Math.max(0, Math.min(86400, Number(playback.durationSec) || 0)),
        source: playback.source === 'youtube-music' ? 'youtube-music' : 'youtube',
        status: playback.status === 'playing' ? 'playing' : 'paused',
        position: Math.max(0, Math.min(86400, Number(playback.position) || 0)),
        startedAt: playback.startedAt === null ? null : Math.max(0, Number(playback.startedAt) || 0),
        updatedAt: Math.max(0, Number(playback.updatedAt) || Date.now()),
        updatedBy: user.uid,
        currentQueueItemId: playback.currentQueueItemId || null,
        version: Math.max(0, Math.floor(playback.version)),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addQueueItemToFirestore(
  roomId: string,
  user: SessionUserLike,
  item: MusicQueueItem
): Promise<void> {
  if (!db || !canUseFirestoreForUser(user)) return;
  const path = `rooms/${roomId}/queue/${item.id}`;
  try {
    await setDoc(doc(db, 'rooms', roomId, 'queue', item.id), {
      id: item.id.slice(0, 128),
      videoId: item.videoId,
      title: (item.title.trim() || 'Untitled track').slice(0, 200),
      thumbnail: item.thumbnail.startsWith('https://')
        ? item.thumbnail.slice(0, 500)
        : `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`,
      channelTitle: (item.channelTitle.trim() || 'YouTube').slice(0, 120),
      durationSec: Math.max(0, Math.min(86400, Number(item.durationSec) || 0)),
      source: item.source === 'youtube-music' ? 'youtube-music' : 'youtube',
      addedByUid: user.uid,
      addedByName: safeDisplayName(user),
      addedAt: serverTimestamp(),
      order: Math.max(0, Number(item.order) || 0),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeQueueItemFromFirestore(roomId: string, itemId: string): Promise<void> {
  if (!db || !auth.currentUser) return;
  const path = `rooms/${roomId}/queue/${itemId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'queue', itemId));
  } catch (error) {
    if (!auth.currentUser) return;
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function persistQueueOrderToFirestore(
  roomId: string,
  orderedQueue: MusicQueueItem[]
): Promise<void> {
  const firestore = db;
  if (!firestore || !auth.currentUser) return;
  const path = `rooms/${roomId}/queue`;
  const batch = writeBatch(firestore);
  orderedQueue.forEach((item, index) => {
    batch.update(doc(firestore, 'rooms', roomId, 'queue', item.id), { order: index });
  });
  try {
    await batch.commit();
  } catch (error) {
    if (!auth.currentUser) return;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserRooms(
  user: SessionUserLike,
  getToken: (forceRefresh?: boolean) => Promise<string | null>,
  onRooms: (rooms: FirestoreRoomSummary[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db || !canUseFirestoreForUser(user)) {
    let active = true;
    const fetchRooms = async () => {
      try {
        const token = await getToken();
        if (!token || !active) return;
        const resp = await fetch('/api/music/rooms', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await resp.json();
        if (!active) return;
        if (!resp.ok) {
          onError?.(new Error(data.error || 'Could not load rooms.'));
          return;
        }
        const rooms = Array.isArray(data.rooms)
          ? data.rooms.map((r: Record<string, unknown>) => mapServerRoomToSummary(r))
          : [];
        onRooms(rooms);
      } catch (err) {
        if (active) {
          onError?.(err instanceof Error ? err : new Error(String(err)));
        }
      }
    };

    const listener = () => {
      void fetchRooms();
    };
    restRoomsRefreshListeners.add(listener);
    void fetchRooms();
    const poll = window.setInterval(() => {
      void fetchRooms();
    }, 15000);

    return () => {
      active = false;
      restRoomsRefreshListeners.delete(listener);
      window.clearInterval(poll);
    };
  }

  const q = query(collection(db, 'rooms'), where('memberIds', 'array-contains', user.uid));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const rooms: FirestoreRoomSummary[] = snap.docs
        .map((d): FirestoreRoomSummary => {
          const data = d.data();
          const pending = d.metadata.hasPendingWrites || !data.createdAt;
          return {
            roomId: d.id,
            name: String(data.name || 'Shared Room'),
            type: data.type === 'study' ? 'study' : 'music',
            joinCode: String(data.joinCode || ''),
            ownerId: String(data.ownerId || ''),
            memberIds: Array.isArray(data.memberIds) ? data.memberIds : [],
            playback: {
              roomId: d.id,
              videoId: data.playback?.videoId ?? null,
              title: String(data.playback?.title || ''),
              channelTitle: String(data.playback?.channelTitle || ''),
              thumbnail: String(data.playback?.thumbnail || ''),
              durationSec: Number(data.playback?.durationSec || 0),
              source: data.playback?.source === 'youtube-music' ? 'youtube-music' : 'youtube',
              status: data.playback?.status === 'playing' ? 'playing' : 'paused',
              position: Number(data.playback?.position || 0),
              startedAt: typeof data.playback?.startedAt === 'number' ? data.playback.startedAt : null,
              updatedAt: Number(data.playback?.updatedAt || 0),
              updatedBy: String(data.playback?.updatedBy || ''),
              currentQueueItemId: data.playback?.currentQueueItemId ?? null,
              version: Number(data.playback?.version || 0),
            },
            createdAt: toMillis(data.createdAt),
            updatedAt: toMillis(data.updatedAt),
            hasPendingWrites: pending,
          };
        })
        .sort((a, b) => b.updatedAt - a.updatedAt);
      onRooms(rooms);
    },
    (error) => {
      if (!auth.currentUser) return;
      try {
        handleFirestoreError(error, OperationType.LIST, 'rooms');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeRoomDetails(
  roomId: string,
  handlers: {
    onRoom: (room: FirestoreRoomSummary | null) => void;
    onMembers: (members: RoomMemberPresence[]) => void;
    onQueue: (queue: MusicQueueItem[]) => void;
    onError?: (err: Error) => void;
  }
): () => void {
  if (!db || !auth.currentUser) {
    return () => {};
  }

  const unsubRoom = onSnapshot(
    doc(db, 'rooms', roomId),
    (snap) => {
      if (!snap.exists()) {
        handlers.onRoom(null);
        return;
      }
      const data = snap.data();
      handlers.onRoom({
        roomId: snap.id,
        name: String(data.name || 'Shared Room'),
        type: data.type === 'study' ? 'study' : 'music',
        joinCode: String(data.joinCode || ''),
        ownerId: String(data.ownerId || ''),
        memberIds: Array.isArray(data.memberIds) ? data.memberIds : [],
        playback: {
          roomId: snap.id,
          videoId: data.playback?.videoId ?? null,
          title: String(data.playback?.title || ''),
          channelTitle: String(data.playback?.channelTitle || ''),
          thumbnail: String(data.playback?.thumbnail || ''),
          durationSec: Number(data.playback?.durationSec || 0),
          source: data.playback?.source === 'youtube-music' ? 'youtube-music' : 'youtube',
          status: data.playback?.status === 'playing' ? 'playing' : 'paused',
          position: Number(data.playback?.position || 0),
          startedAt: typeof data.playback?.startedAt === 'number' ? data.playback.startedAt : null,
          updatedAt: Number(data.playback?.updatedAt || 0),
          updatedBy: String(data.playback?.updatedBy || ''),
          currentQueueItemId: data.playback?.currentQueueItemId ?? null,
          version: Number(data.playback?.version || 0),
        },
        createdAt: toMillis(data.createdAt),
        updatedAt: toMillis(data.updatedAt),
        hasPendingWrites: snap.metadata.hasPendingWrites,
      });
    },
    (error) => {
      if (!auth.currentUser) return;
      try {
        handleFirestoreError(error, OperationType.GET, `rooms/${roomId}`);
      } catch (wrapped) {
        handlers.onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const unsubMembers = onSnapshot(
    collection(db, 'rooms', roomId, 'members'),
    (snap) => {
      const members: RoomMemberPresence[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: d.id,
          displayName: String(data.displayName || 'Member'),
          photoURL: String(data.photoURL || ''),
          status: data.status === 'online' ? 'online' : 'offline',
          joinedAt: toMillis(data.joinedAt),
          lastSeenAt: toMillis(data.lastSeenAt),
        };
      });
      handlers.onMembers(members);
    },
    (error) => {
      if (!auth.currentUser) return;
      try {
        handleFirestoreError(error, OperationType.LIST, `rooms/${roomId}/members`);
      } catch (wrapped) {
        handlers.onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const unsubQueue = onSnapshot(
    query(collection(db, 'rooms', roomId, 'queue'), orderBy('order', 'asc')),
    (snap) => {
      const items: MusicQueueItem[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          videoId: String(data.videoId || ''),
          title: String(data.title || 'Untitled'),
          thumbnail: String(data.thumbnail || ''),
          channelTitle: String(data.channelTitle || 'YouTube'),
          durationSec: Number(data.durationSec || 0),
          source: data.source === 'youtube-music' ? 'youtube-music' : 'youtube',
          addedByUid: String(data.addedByUid || ''),
          addedByName: String(data.addedByName || 'Member'),
          addedAt: toMillis(data.addedAt),
          order: Number(data.order || 0),
        };
      });
      handlers.onQueue(items);
    },
    (error) => {
      if (!auth.currentUser) return;
      try {
        handleFirestoreError(error, OperationType.LIST, `rooms/${roomId}/queue`);
      } catch (wrapped) {
        handlers.onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    unsubRoom();
    unsubMembers();
    unsubQueue();
  };
}
