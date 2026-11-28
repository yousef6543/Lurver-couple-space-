export interface HubTrack {
  id: string;
  videoId?: string;
  audioUrl?: string; // blob URL or direct audio stream URL
  isLocal?: boolean;
  title: string;
  artist: string;
  thumbnail: string;
  durationSec: number;
  accentHex?: string;
  addedAt?: number;
}

export interface UserPlaylist {
  id: string;
  name: string;
  description?: string;
  sourceUrl?: string;
  tracks: HubTrack[];
  createdAt: number;
}

export interface TrackPlayCount {
  track: HubTrack;
  plays: number;
  lastPlayedAt: number;
}

export interface MusicLibraryState {
  likedTracks: HubTrack[];
  history: HubTrack[];
  playCounts: Record<string, TrackPlayCount>;
  playlists: UserPlaylist[];
  totalSecondsListened: number;
  memberSinceIso: string;
}

export const INITIAL_MUSIC_LIBRARY_STATE: MusicLibraryState = {
  likedTracks: [],
  history: [],
  playCounts: {},
  playlists: [],
  totalSecondsListened: 0,
  memberSinceIso: new Date().toISOString().slice(0, 10),
};

export function toggleLikedTrack(state: MusicLibraryState, track: HubTrack): MusicLibraryState {
  const exists = state.likedTracks.some((t) => t.id === track.id);
  const likedTracks = exists
    ? state.likedTracks.filter((t) => t.id !== track.id)
    : [{ ...track, addedAt: Date.now() }, ...state.likedTracks].slice(0, 200);
  return { ...state, likedTracks };
}

export function isTrackLiked(state: MusicLibraryState, trackId: string): boolean {
  return state.likedTracks.some((t) => t.id === trackId);
}

export function recordTrackPlay(state: MusicLibraryState, track: HubTrack, nowMs = Date.now()): MusicLibraryState {
  const history = [
    { ...track, addedAt: nowMs },
    ...state.history.filter((t) => t.id !== track.id),
  ].slice(0, 60);

  const prev = state.playCounts[track.id];
  const nextCount: TrackPlayCount = {
    track,
    plays: (prev?.plays ?? 0) + 1,
    lastPlayedAt: nowMs,
  };

  return {
    ...state,
    history,
    playCounts: {
      ...state.playCounts,
      [track.id]: nextCount,
    },
  };
}

export function addListeningSeconds(state: MusicLibraryState, seconds: number): MusicLibraryState {
  if (!Number.isFinite(seconds) || seconds <= 0) return state;
  return {
    ...state,
    totalSecondsListened: state.totalSecondsListened + Math.round(seconds),
  };
}

export function getListeningStats(state: MusicLibraryState): {
  minutesListened: number;
  topSong: TrackPlayCount | null;
  totalTracksPlayed: number;
} {
  const entries = Object.values(state.playCounts);
  let topSong: TrackPlayCount | null = null;
  let totalTracksPlayed = 0;
  for (const item of entries) {
    totalTracksPlayed += item.plays;
    if (!topSong || item.plays > topSong.plays || (item.plays === topSong.plays && item.lastPlayedAt > topSong.lastPlayedAt)) {
      topSong = item;
    }
  }
  return {
    minutesListened: Math.floor(state.totalSecondsListened / 60),
    topSong,
    totalTracksPlayed,
  };
}

export function createUserPlaylist(
  state: MusicLibraryState,
  name: string,
  description = '',
  initialTracks: HubTrack[] = [],
  sourceUrl?: string
): MusicLibraryState {
  const cleanName = name.trim();
  if (!cleanName) return state;
  const playlist: UserPlaylist = {
    id: `pl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName.slice(0, 64),
    description: description.trim().slice(0, 140),
    sourceUrl,
    tracks: initialTracks,
    createdAt: Date.now(),
  };
  return {
    ...state,
    playlists: [playlist, ...state.playlists],
  };
}

export function addTrackToPlaylist(
  state: MusicLibraryState,
  playlistId: string,
  track: HubTrack
): MusicLibraryState {
  return {
    ...state,
    playlists: state.playlists.map((pl) => {
      if (pl.id !== playlistId) return pl;
      if (pl.tracks.some((t) => t.id === track.id)) return pl;
      return { ...pl, tracks: [...pl.tracks, track] };
    }),
  };
}

export function deleteUserPlaylist(state: MusicLibraryState, playlistId: string): MusicLibraryState {
  return {
    ...state,
    playlists: state.playlists.filter((pl) => pl.id !== playlistId),
  };
}

export function parseExternalPlaylistLink(url: string): {
  provider: 'youtube' | 'spotify' | 'unknown';
  listId: string | null;
} {
  const raw = url.trim();
  if (!raw) return { provider: 'unknown', listId: null };
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    if (host.includes('youtube.com') || host.includes('youtu.be')) {
      const listId = parsed.searchParams.get('list');
      return { provider: 'youtube', listId };
    }
    if (host.includes('spotify.com')) {
      const match = parsed.pathname.match(/\/playlist\/([a-zA-Z0-9]+)/);
      return { provider: 'spotify', listId: match ? match[1] : null };
    }
  } catch {
    return { provider: 'unknown', listId: null };
  }
  return { provider: 'unknown', listId: null };
}

export function formatSleepTimer(secondsLeft: number): string {
  if (secondsLeft <= 0) return 'Off';
  const mins = Math.floor(secondsLeft / 60);
  const secs = Math.floor(secondsLeft % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
