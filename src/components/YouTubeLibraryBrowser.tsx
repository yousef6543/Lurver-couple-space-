import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Heart,
  Home,
  ListMusic,
  ListPlus,
  ListVideo,
  Music2,
  Play,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  extractYouTubePlaylistId,
  extractYouTubeVideoId,
  formatDuration,
  type MusicSource,
  type TrackPayload,
} from '../utils/musicSyncLogic';
import {
  fetchHomeMusicTracks,
  fetchLikedSongs,
  fetchMyPlaylists,
  fetchPlaylistTracks,
  searchYouTubeWithAccessToken,
  YouTubeApiError,
  type YouTubeLibraryTrack,
  type YouTubePlaylistSummary,
} from '../services/youtubeLibrary';

export type DiscoveryTab = 'home' | 'library' | 'playlists' | 'search';

const MOOD_CHIPS = ['All', 'Chill', 'Acoustic', 'Lo-fi', 'Pop', 'Arabic', 'Indie', 'Focus'] as const;

interface YouTubeLibraryBrowserProps {
  youtubeApiConfigured: boolean | null;
  onAddToQueue: (track: TrackPayload) => void;
  onPlayNow: (track: TrackPayload) => void;
  onQueueMany: (tracks: TrackPayload[], playFirst: boolean, label: string) => void;
}

export function GoogleIconSvg({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      version="1.1"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      className={className}
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
      <path fill="none" d="M0 0h48v48H0z" />
    </svg>
  );
}

function toPayload(t: {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnail: string;
  durationSec: number;
  source: MusicSource;
}): TrackPayload {
  return {
    videoId: t.videoId,
    title: t.title,
    channelTitle: t.channelTitle,
    thumbnail: t.thumbnail,
    durationSec: t.durationSec,
    source: t.source,
  };
}

export function YouTubeLibraryBrowser({
  youtubeApiConfigured,
  onAddToQueue,
  onPlayNow,
  onQueueMany,
}: YouTubeLibraryBrowserProps) {
  const {
    user,
    authError,
    youtubeAccessToken,
    connectYouTubeLibrary,
    clearYouTubeAccessToken,
    getIdToken,
  } = useAuth();

  const [tab, setTab] = useState<DiscoveryTab>('home');
  const [connecting, setConnecting] = useState(false);

  // Home state
  const [selectedMood, setSelectedMood] = useState<(typeof MOOD_CHIPS)[number]>('All');
  const [homeTracks, setHomeTracks] = useState<YouTubeLibraryTrack[]>([]);
  const [homeNote, setHomeNote] = useState('');
  const [homeLoading, setHomeLoading] = useState(false);
  const [homeError, setHomeError] = useState<string | null>(null);

  // Liked Songs / Library state
  const [likedTracks, setLikedTracks] = useState<YouTubeLibraryTrack[]>([]);
  const [likedNextPage, setLikedNextPage] = useState<string | null>(null);
  const [likedLoading, setLikedLoading] = useState(false);
  const [likedError, setLikedError] = useState<string | null>(null);
  const [musicOnlyFilter, setMusicOnlyFilter] = useState(true);
  const [libraryFilterText, setLibraryFilterText] = useState('');

  // Playlists state
  const [playlists, setPlaylists] = useState<YouTubePlaylistSummary[]>([]);
  const [playlistsNextPage, setPlaylistsNextPage] = useState<string | null>(null);
  const [playlistsLoading, setPlaylistsLoading] = useState(false);
  const [playlistsError, setPlaylistsError] = useState<string | null>(null);
  const [playlistUrlInput, setPlaylistUrlInput] = useState('');

  // Active open playlist state
  const [openPlaylist, setOpenPlaylist] = useState<YouTubePlaylistSummary | null>(null);
  const [playlistTracks, setPlaylistTracks] = useState<YouTubeLibraryTrack[]>([]);
  const [playlistNextPage, setPlaylistNextPage] = useState<string | null>(null);
  const [playlistSkipped, setPlaylistSkipped] = useState(0);
  const [playlistTracksLoading, setPlaylistTracksLoading] = useState(false);
  const [playlistTracksError, setPlaylistTracksError] = useState<string | null>(null);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'youtube' | 'youtube-music'>('all');
  const [searchResults, setSearchResults] = useState<YouTubeLibraryTrack[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchSourceNote, setSearchSourceNote] = useState('');
  const searchCacheRef = useRef<Map<string, { items: YouTubeLibraryTrack[]; note: string }>>(new Map());
  const homeCacheRef = useRef<Map<string, { items: YouTubeLibraryTrack[]; note: string }>>(new Map());

  const handleApiError = useCallback(
    (err: unknown, setter: (msg: string) => void) => {
      if (err instanceof YouTubeApiError) {
        if (err.code === 'TOKEN_EXPIRED') {
          clearYouTubeAccessToken();
        }
        setter(err.message);
        return;
      }
      setter(err instanceof Error ? err.message : 'Unable to reach YouTube right now.');
    },
    [clearYouTubeAccessToken]
  );

  const handleConnectClick = async () => {
    setConnecting(true);
    try {
      await connectYouTubeLibrary();
    } finally {
      setConnecting(false);
    }
  };

  // Load Home mood shelf via user YouTube OAuth token OR server-side YouTube Data API v3 key
  const loadHomeShelf = useCallback(
    async (mood: string, force = false) => {
      if (!user) return;
      const cacheKey = `${youtubeAccessToken ? 'oauth' : 'srv'}::${mood}`;
      if (!force) {
        const cached = homeCacheRef.current.get(cacheKey);
        if (cached) {
          setHomeTracks(cached.items);
          setHomeNote(cached.note);
          setHomeError(null);
          return;
        }
      }
      setHomeLoading(true);
      setHomeError(null);
      try {
        if (youtubeAccessToken) {
          const res = await fetchHomeMusicTracks(youtubeAccessToken, mood);
          homeCacheRef.current.set(cacheKey, { items: res.tracks, note: res.sourceNote });
          setHomeTracks(res.tracks);
          setHomeNote(res.sourceNote);
          return;
        }

        const token = await getIdToken();
        if (!token) return;
        const resp = await fetch(`/api/youtube/home?mood=${encodeURIComponent(mood)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await resp.json();
        if (!resp.ok) {
          setHomeTracks([]);
          setHomeError(
            data.code === 'YOUTUBE_API_KEY_MISSING'
              ? 'Add YOUTUBE_API_KEY in server Secrets (or connect your YouTube Library) to load Music Home songs.'
              : data.error || 'Could not load Music Home right now.'
          );
          return;
        }
        const items: YouTubeLibraryTrack[] = Array.isArray(data.items)
          ? data.items.map((it: YouTubeLibraryTrack) => ({ ...it, isMusic: true }))
          : [];
        const note = typeof data.sourceNote === 'string' ? data.sourceNote : '';
        homeCacheRef.current.set(cacheKey, { items, note });
        setHomeTracks(items);
        setHomeNote(note);
      } catch (err) {
        handleApiError(err, setHomeError);
      } finally {
        setHomeLoading(false);
      }
    },
    [user, youtubeAccessToken, getIdToken, handleApiError]
  );

  const loadPlaylists = useCallback(
    async (pageToken?: string) => {
      if (!youtubeAccessToken) return;
      setPlaylistsLoading(true);
      setPlaylistsError(null);
      try {
        const res = await fetchMyPlaylists(youtubeAccessToken, pageToken);
        setPlaylists((prev) => (pageToken ? [...prev, ...res.playlists] : res.playlists));
        setPlaylistsNextPage(res.nextPageToken);
      } catch (err) {
        handleApiError(err, setPlaylistsError);
      } finally {
        setPlaylistsLoading(false);
      }
    },
    [youtubeAccessToken, handleApiError]
  );

  const loadLiked = useCallback(
    async (pageToken?: string) => {
      if (!youtubeAccessToken) return;
      setLikedLoading(true);
      setLikedError(null);
      try {
        const res = await fetchLikedSongs(youtubeAccessToken, pageToken);
        setLikedTracks((prev) => (pageToken ? [...prev, ...res.tracks] : res.tracks));
        setLikedNextPage(res.nextPageToken);
      } catch (err) {
        handleApiError(err, setLikedError);
      } finally {
        setLikedLoading(false);
      }
    },
    [youtubeAccessToken, handleApiError]
  );

  const openPlaylistBySummary = useCallback(
    async (playlist: YouTubePlaylistSummary, pageToken?: string) => {
      if (!user) return;
      setOpenPlaylist(playlist);
      setTab('playlists');
      setPlaylistTracksLoading(true);
      setPlaylistTracksError(null);
      if (!pageToken) {
        setPlaylistTracks([]);
        setPlaylistSkipped(0);
      }
      try {
        if (youtubeAccessToken) {
          const res = await fetchPlaylistTracks(youtubeAccessToken, playlist.id, pageToken);
          setPlaylistTracks((prev) => (pageToken ? [...prev, ...res.tracks] : res.tracks));
          setPlaylistSkipped((prev) => (pageToken ? prev + res.skippedCount : res.skippedCount));
          setPlaylistNextPage(res.nextPageToken);
          return;
        }

        const token = await getIdToken();
        if (!token) {
          setPlaylistTracksError('Session expired. Please restart guest mode or sign in.');
          return;
        }
        const url = `/api/youtube/playlist?id=${encodeURIComponent(playlist.id)}${
          pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''
        }`;
        const resp = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
        const data = await resp.json();
        if (!resp.ok) {
          setPlaylistTracksError(data.error || 'Could not load this YouTube playlist.');
          return;
        }
        if (data.playlist && !pageToken) {
          setOpenPlaylist({
            id: data.playlist.id || playlist.id,
            title: data.playlist.title || playlist.title,
            description: data.playlist.description || '',
            channelTitle: data.playlist.channelTitle || 'YouTube',
            thumbnail: data.playlist.thumbnail || '',
            itemCount: Number(data.playlist.itemCount || 0),
            privacyStatus: 'public',
          });
        }
        const items: YouTubeLibraryTrack[] = Array.isArray(data.items)
          ? data.items.map((it: YouTubeLibraryTrack) => ({ ...it, isMusic: true }))
          : [];
        setPlaylistTracks((prev) => (pageToken ? [...prev, ...items] : items));
        setPlaylistSkipped((prev) => (pageToken ? prev + Number(data.skippedCount || 0) : Number(data.skippedCount || 0)));
        setPlaylistNextPage(data.nextPageToken || null);
      } catch (err) {
        handleApiError(err, setPlaylistTracksError);
      } finally {
        setPlaylistTracksLoading(false);
      }
    },
    [user, youtubeAccessToken, getIdToken, handleApiError]
  );

  // Hydrate Home feed immediately for both Guests and Google users
  useEffect(() => {
    if (!user) {
      setHomeTracks([]);
      return;
    }
    void loadHomeShelf(selectedMood);
  }, [user, youtubeAccessToken, selectedMood, loadHomeShelf]);

  // Hydrate personal Playlists & Liked Songs when YouTube OAuth token is granted
  useEffect(() => {
    if (!youtubeAccessToken) {
      setPlaylists([]);
      setLikedTracks([]);
      return;
    }
    void loadPlaylists();
    void loadLiked();
  }, [youtubeAccessToken, loadPlaylists, loadLiked]);

  // Debounced Search (uses YouTube OAuth token directly OR falls back to backend proxy / direct URL resolver)
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q || !user) {
      setSearchResults([]);
      setSearchError(null);
      setSearchSourceNote('');
      setSearchLoading(false);
      return;
    }

    const cacheKey = `${youtubeAccessToken ? 'oauth' : 'srv'}::${sourceFilter}::${q.toLowerCase()}`;
    const cached = searchCacheRef.current.get(cacheKey);
    if (cached) {
      setSearchResults(cached.items);
      setSearchSourceNote(cached.note);
      setSearchError(null);
      setSearchLoading(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      setSearchError(null);
      try {
        const directVideoId = extractYouTubeVideoId(q);
        if (directVideoId) {
          const token = await getIdToken();
          if (!token) {
            setSearchError('Please sign in with Google to resolve YouTube links.');
            return;
          }
          const resp = await fetch(`/api/youtube/resolve?input=${encodeURIComponent(q)}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          const data = await resp.json();
          if (cancelled) return;
          if (!resp.ok) {
            setSearchResults([]);
            setSearchError(data.error || 'Could not resolve this YouTube link.');
            return;
          }
          const mapped: YouTubeLibraryTrack[] = data.item
            ? [{ ...data.item, isMusic: true }]
            : [];
          const note = 'Direct YouTube link verified · Played via official YouTube IFrame Player.';
          searchCacheRef.current.set(cacheKey, { items: mapped, note });
          setSearchResults(mapped);
          setSearchSourceNote(note);
          return;
        }

        // Prefer the user's connected YouTube OAuth token for instant official keyword search!
        if (youtubeAccessToken) {
          const res = await searchYouTubeWithAccessToken(youtubeAccessToken, q, sourceFilter);
          if (cancelled) return;
          searchCacheRef.current.set(cacheKey, { items: res.tracks, note: res.sourceNote });
          setSearchResults(res.tracks);
          setSearchSourceNote(res.sourceNote);
          return;
        }

        // Fallback to backend server proxy (uses YOUTUBE_API_KEY if configured)
        const token = await getIdToken();
        if (!token) {
          setSearchError('Please sign in with Google to search music.');
          return;
        }
        const resp = await fetch(
          `/api/youtube/search?q=${encodeURIComponent(q)}&source=${encodeURIComponent(sourceFilter)}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const data = await resp.json();
        if (cancelled) return;
        if (!resp.ok) {
          setSearchResults([]);
          setSearchError(
            data.code === 'YOUTUBE_API_KEY_MISSING'
              ? 'Connect your YouTube account above to search songs & browse playlists immediately, or paste any direct YouTube / YouTube Music link.'
              : data.error || 'Music search failed.'
          );
          return;
        }
        const items: YouTubeLibraryTrack[] = Array.isArray(data.items)
          ? data.items.map((it: YouTubeLibraryTrack) => ({ ...it, isMusic: true }))
          : [];
        const note = data.sourceNote || '';
        searchCacheRef.current.set(cacheKey, { items, note });
        setSearchResults(items);
        setSearchSourceNote(note);
      } catch (err) {
        if (!cancelled) {
          handleApiError(err, setSearchError);
        }
      } finally {
        if (!cancelled) setSearchLoading(false);
      }
    }, 420);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, sourceFilter, user, youtubeAccessToken, getIdToken, handleApiError]);

  const handleLoadPlaylistUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const listId = extractYouTubePlaylistId(playlistUrlInput);
    if (!listId) {
      setPlaylistsError('Paste a valid YouTube or YouTube Music playlist URL (containing ?list=...).');
      return;
    }
    setPlaylistsError(null);
    setPlaylistUrlInput('');
    void openPlaylistBySummary({
      id: listId,
      title: 'Shared YouTube Playlist',
      description: `Playlist ID: ${listId}`,
      channelTitle: 'YouTube',
      thumbnail: '',
      itemCount: 0,
      privacyStatus: 'public',
    });
  };

  const filteredLikedTracks = useMemo(() => {
    const q = libraryFilterText.trim().toLowerCase();
    return likedTracks.filter((t) => {
      if (musicOnlyFilter && !t.isMusic) return false;
      if (!q) return true;
      return t.title.toLowerCase().includes(q) || t.channelTitle.toLowerCase().includes(q);
    });
  }, [likedTracks, musicOnlyFilter, libraryFilterText]);

  const quickPicks = useMemo(() => {
    const musicLiked = likedTracks.filter((t) => t.isMusic);
    return (musicLiked.length > 0 ? musicLiked : likedTracks).slice(0, 6);
  }, [likedTracks]);

  const detectedPlaylistInSearch = useMemo(() => extractYouTubePlaylistId(searchQuery), [searchQuery]);

  const renderConnectBanner = (heading: string, description: string) => (
    <div
      className="rounded-3xl p-6 sm:p-7 border space-y-4"
      style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
    >
      <div className="space-y-1.5 max-w-2xl">
        <div
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider"
          style={{ background: 'var(--soft)', color: 'var(--acc)' }}
        >
          <Sparkles className="w-3.5 h-3.5" />
          YouTube & YouTube Music Library
        </div>
        <h4 className="text-xl font-extrabold">{heading}</h4>
        <p className="text-sm" style={{ color: 'var(--mut)' }}>
          {description}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void handleConnectClick()}
          disabled={connecting}
          className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full font-bold text-sm border shadow-xs transition-transform active:scale-[0.98]"
          style={{
            background: '#ffffff',
            color: '#1f1f1f',
            borderColor: 'rgba(0,0,0,0.14)',
          }}
        >
          <GoogleIconSvg className="w-4 h-4 shrink-0" />
          <span>{connecting ? 'Connecting YouTube…' : 'Connect YouTube Library'}</span>
        </button>
        <span className="text-xs" style={{ color: 'var(--mut)' }}>
          Read-only access · Stored in memory only while this tab is open.
        </span>
      </div>
    </div>
  );

  const renderTrackRow = (track: YouTubeLibraryTrack, index?: number) => (
    <div
      key={`${track.videoId}-${index ?? ''}`}
      className="flex items-center gap-3 p-2.5 rounded-2xl border transition-colors"
      style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
    >
      {typeof index === 'number' && (
        <span className="text-xs font-bold tabular-nums w-5 text-center shrink-0" style={{ color: 'var(--mut)' }}>
          {index + 1}
        </span>
      )}
      <div className="relative w-16 h-11 rounded-xl overflow-hidden shrink-0 bg-black/10">
        <img
          src={track.thumbnail}
          alt={track.title}
          loading="lazy"
          className="w-full h-full object-cover"
        />
        {track.durationSec > 0 && (
          <span className="absolute bottom-0.5 right-0.5 px-1.5 py-0.5 rounded bg-black/75 text-white text-[10px] font-bold tabular-nums leading-none">
            {formatDuration(track.durationSec)}
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold truncate">{track.title}</p>
        <p className="text-xs truncate" style={{ color: 'var(--mut)' }}>
          {track.channelTitle}
          {track.source === 'youtube-music' ? ' · YT Music' : ''}
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => onAddToQueue(toPayload(track))}
          title="Add to shared queue"
          className="px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap"
          style={{ background: 'var(--hero)', color: 'var(--acc)' }}
        >
          + Queue
        </button>
        <button
          type="button"
          onClick={() => onPlayNow(toPayload(track))}
          title="Play now for everyone"
          aria-label={`Play ${track.title} now`}
          className="w-8 h-8 rounded-full flex items-center justify-center"
          style={{ background: 'var(--soft)', color: 'var(--acc)' }}
        >
          <Play className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );

  return (
    <section className="surface-card p-5 sm:p-6 space-y-5">
      {/* Studio Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-full" style={{ background: 'var(--hero)' }}>
          {(
            [
              { id: 'home', label: 'Music Home', icon: Home },
              { id: 'library', label: `Liked Songs${likedTracks.length ? ` (${filteredLikedTracks.length})` : ''}`, icon: Heart },
              { id: 'playlists', label: `Playlists${playlists.length ? ` (${playlists.length})` : ''}`, icon: ListVideo },
              { id: 'search', label: 'Search', icon: Search },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-sm font-bold whitespace-nowrap transition-colors"
                style={{
                  background: active ? 'var(--card)' : 'transparent',
                  color: active ? 'var(--acc)' : 'var(--mut)',
                }}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {youtubeAccessToken ? (
            <button
              type="button"
              onClick={() => {
                void loadHomeShelf(selectedMood, true);
                void loadPlaylists();
                void loadLiked();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold"
              style={{ background: 'var(--hero)', color: 'var(--acc)' }}
              title="Refresh YouTube library"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          ) : user?.isGuest ? (
            <button
              type="button"
              onClick={() => void loadHomeShelf(selectedMood, true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold"
              style={{ background: 'var(--hero)', color: 'var(--acc)' }}
              title="Refresh Music Home"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleConnectClick()}
              disabled={connecting}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold border"
              style={{
                background: '#ffffff',
                color: '#1f1f1f',
                borderColor: 'rgba(0,0,0,0.14)',
              }}
            >
              <GoogleIconSvg className="w-3.5 h-3.5 shrink-0" />
              <span>{connecting ? 'Connecting…' : 'Connect YouTube'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Surface any optional YouTube Library OAuth error cleanly without blocking playback */}
      {authError && (
        <div
          className="px-4 py-3 rounded-2xl text-xs font-semibold border"
          style={{ background: 'var(--hero)', borderColor: 'var(--danger)', color: 'var(--danger)' }}
          role="alert"
        >
          {authError}
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* TAB 1: MUSIC HOME SCREEN (Works for Guests & Google Users!)          */}
      {/* -------------------------------------------------------------------- */}
      {tab === 'home' && (
        <div className="space-y-6">
          {/* Mood / Genre Filter Strip */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {MOOD_CHIPS.map((chip) => {
                  const active = selectedMood === chip;
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setSelectedMood(chip)}
                      className="px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                      style={{
                        background: active ? 'var(--acc)' : 'var(--hero)',
                        color: active ? 'var(--acc-ink)' : 'var(--ink)',
                      }}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>

              {/* Shelf 1: Quick Picks from Your Liked Music */}
              {quickPicks.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-lg font-extrabold">Quick Picks from Your Library</h4>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        Jump straight back into your liked YouTube & YouTube Music songs.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('library')}
                      className="text-xs font-bold px-3 py-1.5 rounded-full"
                      style={{ background: 'var(--hero)', color: 'var(--acc)' }}
                    >
                      See all liked →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {quickPicks.map((t) => renderTrackRow(t))}
                  </div>
                </div>
              )}

              {/* Shelf 2: Your Playlists Preview */}
              {playlists.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-lg font-extrabold">Your Playlists</h4>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        Open any playlist to browse songs or queue the whole list together.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('playlists')}
                      className="text-xs font-bold px-3 py-1.5 rounded-full"
                      style={{ background: 'var(--hero)', color: 'var(--acc)' }}
                    >
                      All playlists ({playlists.length}) →
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {playlists.slice(0, 4).map((pl) => (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => void openPlaylistBySummary(pl)}
                        className="group text-left rounded-2xl overflow-hidden border transition-transform hover:-translate-y-0.5"
                        style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
                      >
                        <div className="relative aspect-video w-full bg-black/10 overflow-hidden">
                          {pl.thumbnail ? (
                            <img
                              src={pl.thumbnail}
                              alt={pl.title}
                              loading="lazy"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <div
                              className="w-full h-full flex items-center justify-center"
                              style={{ background: 'var(--hero)', color: 'var(--acc)' }}
                            >
                              <ListMusic className="w-8 h-8" />
                            </div>
                          )}
                          <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/75 text-white text-[10px] font-bold tabular-nums">
                            {pl.itemCount} songs
                          </span>
                        </div>
                        <div className="p-3">
                          <p className="text-sm font-bold truncate">{pl.title}</p>
                          <p className="text-xs truncate mt-0.5" style={{ color: 'var(--mut)' }}>
                            {pl.channelTitle}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Shelf 3: Popular Music / Mood Mix Cards */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-lg font-extrabold">
                      {selectedMood === 'All' ? 'Popular Music Right Now' : `${selectedMood} Mix`}
                    </h4>
                    {homeNote && (
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        {homeNote}
                      </p>
                    )}
                  </div>
                  {homeTracks.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onQueueMany(
                          homeTracks.slice(0, 8).map(toPayload),
                          false,
                          selectedMood === 'All' ? 'Popular Music' : `${selectedMood} Mix`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold"
                      style={{ background: 'var(--soft)', color: 'var(--acc)' }}
                    >
                      <ListPlus className="w-3.5 h-3.5" />
                      Queue top {Math.min(8, homeTracks.length)}
                    </button>
                  )}
                </div>

                {homeError && (
                  <div
                    className="p-3.5 rounded-2xl text-xs font-semibold border"
                    style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--danger)' }}
                    role="alert"
                  >
                    {homeError}
                  </div>
                )}

                {homeLoading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {[1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className="h-48 rounded-2xl animate-pulse border"
                        style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {homeTracks.map((track) => (
                      <div
                        key={track.videoId}
                        className="rounded-2xl overflow-hidden border flex flex-col justify-between"
                        style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
                      >
                        <div>
                          <div className="relative aspect-video bg-black/10 overflow-hidden">
                            <img
                              src={track.thumbnail}
                              alt={track.title}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                            {track.durationSec > 0 && (
                              <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 text-white text-[10px] font-bold tabular-nums">
                                {formatDuration(track.durationSec)}
                              </span>
                            )}
                          </div>
                          <div className="p-3 pb-2">
                            <p className="text-sm font-bold line-clamp-2 leading-snug">{track.title}</p>
                            <p className="text-xs truncate mt-1" style={{ color: 'var(--mut)' }}>
                              {track.channelTitle}
                            </p>
                          </div>
                        </div>
                        <div className="px-3 pb-3 pt-1 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onPlayNow(toPayload(track))}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-full text-xs font-bold"
                            style={{ background: 'var(--soft)', color: 'var(--acc)' }}
                          >
                            <Play className="w-3.5 h-3.5" />
                            Play
                          </button>
                          <button
                            type="button"
                            onClick={() => onAddToQueue(toPayload(track))}
                            className="flex-1 py-1.5 rounded-full text-xs font-bold"
                            style={{ background: 'var(--hero)', color: 'var(--ink)' }}
                          >
                            + Queue
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {!youtubeAccessToken && (
                <div
                  className="p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold">
                      {user?.isGuest
                        ? 'Want to load your own YouTube Music playlists?'
                        : 'Personalize with your liked songs & playlists'}
                    </p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--mut)' }}>
                      {user?.isGuest
                        ? 'Open the Playlists tab to paste any public YouTube / YouTube Music playlist URL right away — no account needed.'
                        : 'Optional: connect YouTube Library for personal liked songs, or paste any public playlist link in Playlists.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTab('playlists')}
                      className="px-3.5 py-2 rounded-full text-xs font-bold border"
                      style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                    >
                      Open Playlists
                    </button>
                    {!user?.isGuest && (
                      <button
                        type="button"
                        onClick={async () => {
                          setConnecting(true);
                          try {
                            await connectYouTubeLibrary();
                          } finally {
                            setConnecting(false);
                          }
                        }}
                        disabled={connecting}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border disabled:opacity-60"
                        style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--acc)' }}
                      >
                        <GoogleIconSvg className="w-3.5 h-3.5" />
                        {connecting ? 'Connecting…' : 'Connect Library'}
                      </button>
                    )}
                  </div>
                </div>
              )}
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* TAB 2: LIKED SONGS / MY LIBRARY                                      */}
      {/* -------------------------------------------------------------------- */}
      {tab === 'library' && (
        <div className="space-y-4">
          {!youtubeAccessToken ? (
            renderConnectBanner(
              'Browse Your Liked Songs & Library',
              'Connect your YouTube account to view the songs you liked on YouTube and YouTube Music, filter by music tracks, and add them straight to the shared room queue.'
            )
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 p-1 rounded-full" style={{ background: 'var(--hero)' }}>
                  <button
                    type="button"
                    onClick={() => setMusicOnlyFilter(true)}
                    className="px-3 py-1 rounded-full text-xs font-bold"
                    style={{
                      background: musicOnlyFilter ? 'var(--card)' : 'transparent',
                      color: musicOnlyFilter ? 'var(--acc)' : 'var(--mut)',
                    }}
                  >
                    Music Only
                  </button>
                  <button
                    type="button"
                    onClick={() => setMusicOnlyFilter(false)}
                    className="px-3 py-1 rounded-full text-xs font-bold"
                    style={{
                      background: !musicOnlyFilter ? 'var(--card)' : 'transparent',
                      color: !musicOnlyFilter ? 'var(--acc)' : 'var(--mut)',
                    }}
                  >
                    All Liked ({likedTracks.length})
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
                  <input
                    type="search"
                    value={libraryFilterText}
                    onChange={(e) => setLibraryFilterText(e.target.value)}
                    placeholder="Filter liked songs…"
                    className="px-3.5 py-1.5 rounded-full text-xs border min-w-[170px]"
                    style={{ background: 'var(--side)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  />
                  {filteredLikedTracks.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onQueueMany(
                          filteredLikedTracks.slice(0, 10).map(toPayload),
                          false,
                          'Liked Songs'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap"
                      style={{ background: 'var(--soft)', color: 'var(--acc)' }}
                    >
                      <ListPlus className="w-3.5 h-3.5" />
                      Queue top {Math.min(10, filteredLikedTracks.length)}
                    </button>
                  )}
                </div>
              </div>

              {likedError && (
                <div
                  className="p-3 rounded-2xl text-xs font-semibold border"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--danger)' }}
                  role="alert"
                >
                  {likedError}
                </div>
              )}

              {likedLoading && likedTracks.length === 0 ? (
                <p className="text-sm py-6 text-center" style={{ color: 'var(--mut)' }}>
                  Loading your liked songs from YouTube…
                </p>
              ) : filteredLikedTracks.length === 0 ? (
                <div className="p-6 text-center rounded-2xl" style={{ background: 'var(--hero)' }}>
                  <p className="text-sm font-bold">No matching liked songs found.</p>
                  <p className="text-xs mt-1" style={{ color: 'var(--mut)' }}>
                    {musicOnlyFilter
                      ? 'Try switching to "All Liked" above or like a few songs on YouTube / YouTube Music.'
                      : 'Like songs on YouTube or YouTube Music and hit Refresh to see them here.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                  {filteredLikedTracks.map((t, idx) => renderTrackRow(t, idx))}
                </div>
              )}

              {likedNextPage && (
                <div className="text-center pt-1">
                  <button
                    type="button"
                    disabled={likedLoading}
                    onClick={() => void loadLiked(likedNextPage)}
                    className="px-4 py-2 rounded-full text-xs font-bold"
                    style={{ background: 'var(--hero)', color: 'var(--acc)' }}
                  >
                    {likedLoading ? 'Loading more…' : 'Load more liked songs'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* TAB 3: PLAYLISTS & INLINE PLAYLIST TRACK BROWSER                     */}
      {/* -------------------------------------------------------------------- */}
      {tab === 'playlists' && (
        <div className="space-y-4">
          {openPlaylist ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setOpenPlaylist(null);
                    setPlaylistTracks([]);
                    setPlaylistTracksError(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold"
                  style={{ background: 'var(--hero)', color: 'var(--acc)' }}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  All playlists
                </button>

                {playlistTracks.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onQueueMany(
                          playlistTracks.slice(0, 15).map(toPayload),
                          true,
                          openPlaylist.title
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold"
                      style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                    >
                      <Play className="w-3.5 h-3.5" />
                      Play playlist
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onQueueMany(
                          playlistTracks.slice(0, 15).map(toPayload),
                          false,
                          openPlaylist.title
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold"
                      style={{ background: 'var(--soft)', color: 'var(--acc)' }}
                    >
                      <ListPlus className="w-3.5 h-3.5" />
                      Queue all ({Math.min(15, playlistTracks.length)})
                    </button>
                  </div>
                )}
              </div>

              <div
                className="flex flex-wrap items-center gap-4 p-4 rounded-2xl border"
                style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
              >
                {openPlaylist.thumbnail ? (
                  <img
                    src={openPlaylist.thumbnail}
                    alt={openPlaylist.title}
                    className="w-24 h-16 rounded-xl object-cover shrink-0"
                  />
                ) : (
                  <div
                    className="w-24 h-16 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: 'var(--soft)', color: 'var(--acc)' }}
                  >
                    <Music2 className="w-6 h-6" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h4 className="text-lg font-extrabold truncate">{openPlaylist.title}</h4>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--mut)' }}>
                    {openPlaylist.channelTitle} · {playlistTracks.length} playable{' '}
                    {playlistTracks.length === 1 ? 'track' : 'tracks'} loaded
                    {playlistSkipped > 0 ? ` · ${playlistSkipped} unavailable/non-embeddable skipped` : ''}
                  </p>
                </div>
              </div>

              {playlistTracksError && (
                <div
                  className="p-3 rounded-2xl text-xs font-semibold border"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--danger)' }}
                  role="alert"
                >
                  {playlistTracksError}
                </div>
              )}

              {playlistTracksLoading && playlistTracks.length === 0 ? (
                <p className="text-sm py-6 text-center" style={{ color: 'var(--mut)' }}>
                  Loading playlist tracks…
                </p>
              ) : playlistTracks.length === 0 ? (
                <p className="text-sm py-6 text-center" style={{ color: 'var(--mut)' }}>
                  No embeddable tracks found in this playlist.
                </p>
              ) : (
                <div className="space-y-2 max-h-[440px] overflow-y-auto pr-1">
                  {playlistTracks.map((t, idx) => renderTrackRow(t, idx))}
                </div>
              )}

              {playlistNextPage && (
                <div className="text-center">
                  <button
                    type="button"
                    disabled={playlistTracksLoading}
                    onClick={() => void openPlaylistBySummary(openPlaylist, playlistNextPage)}
                    className="px-4 py-2 rounded-full text-xs font-bold"
                    style={{ background: 'var(--hero)', color: 'var(--acc)' }}
                  >
                    {playlistTracksLoading ? 'Loading…' : 'Load more tracks'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Load any public/unlisted YouTube or YT Music playlist by URL */}
              <form onSubmit={handleLoadPlaylistUrl} className="flex flex-wrap sm:flex-nowrap gap-2">
                <input
                  type="text"
                  value={playlistUrlInput}
                  onChange={(e) => setPlaylistUrlInput(e.target.value)}
                  placeholder="Or paste any YouTube / YouTube Music playlist URL (?list=...)…"
                  className="flex-1 min-w-0 px-4 py-2 rounded-full text-xs sm:text-sm border"
                  style={{ background: 'var(--side)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                />
                <button
                  type="submit"
                  disabled={!playlistUrlInput.trim()}
                  className="px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-40"
                  style={{ background: 'var(--soft)', color: 'var(--acc)' }}
                >
                  Open playlist
                </button>
              </form>

              {playlistsError && (
                <div
                  className="p-3 rounded-2xl text-xs font-semibold border"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--danger)' }}
                  role="alert"
                >
                  {playlistsError}
                </div>
              )}

              {!youtubeAccessToken ? (
                renderConnectBanner(
                  'Connect Personal Playlists (Optional)',
                  'Paste any public YouTube or YouTube Music playlist URL above right now — or connect your YouTube account to load your saved personal playlists automatically.'
                )
              ) : playlistsLoading && playlists.length === 0 ? (
                <p className="text-sm py-6 text-center" style={{ color: 'var(--mut)' }}>
                  Loading your YouTube & YouTube Music playlists…
                </p>
              ) : playlists.length === 0 ? (
                <div className="p-6 text-center rounded-2xl" style={{ background: 'var(--hero)' }}>
                  <p className="text-sm font-bold">No custom playlists found on this YouTube account.</p>
                  <p className="text-xs mt-1" style={{ color: 'var(--mut)' }}>
                    Create a playlist on YouTube or YouTube Music, or paste any public playlist link above.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                  {playlists.map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => void openPlaylistBySummary(pl)}
                      className="group text-left rounded-2xl overflow-hidden border transition-transform hover:-translate-y-0.5"
                      style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
                    >
                      <div className="relative aspect-video bg-black/10 overflow-hidden">
                        {pl.thumbnail ? (
                          <img
                            src={pl.thumbnail}
                            alt={pl.title}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div
                            className="w-full h-full flex items-center justify-center"
                            style={{ background: 'var(--hero)', color: 'var(--acc)' }}
                          >
                            <ListMusic className="w-8 h-8" />
                          </div>
                        )}
                        <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/75 text-white text-[10px] font-bold tabular-nums">
                          {pl.itemCount} {pl.itemCount === 1 ? 'track' : 'tracks'}
                        </span>
                      </div>
                      <div className="p-3">
                        <p className="text-sm font-bold truncate">{pl.title}</p>
                        <p className="text-xs truncate mt-0.5" style={{ color: 'var(--mut)' }}>
                          {pl.privacyStatus} · {pl.channelTitle}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {playlistsNextPage && (
                <div className="text-center">
                  <button
                    type="button"
                    disabled={playlistsLoading}
                    onClick={() => void loadPlaylists(playlistsNextPage)}
                    className="px-4 py-2 rounded-full text-xs font-bold"
                    style={{ background: 'var(--hero)', color: 'var(--acc)' }}
                  >
                    {playlistsLoading ? 'Loading…' : 'Load more playlists'}
                  </button>
                </div>
              )}

              <p className="text-[11px]" style={{ color: 'var(--mut)' }}>
                Playlists & liked songs are loaded via official YouTube Data API v3 (read-only) and played via the official YouTube embed. Auto-generated private YouTube Music mixes or uploaded local audio files are not exposed by Google’s public API.
              </p>
            </>
          )}
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* TAB 4: SEARCH YOUTUBE & YOUTUBE MUSIC                                */}
      {/* -------------------------------------------------------------------- */}
      {tab === 'search' && (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-lg font-extrabold">Search YouTube & YouTube Music</h4>
            <div className="flex gap-1 p-1 rounded-full" style={{ background: 'var(--hero)' }}>
              {(
                [
                  ['all', 'All'],
                  ['youtube', 'YouTube'],
                  ['youtube-music', 'YT Music'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSourceFilter(key)}
                  className="px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-colors"
                  style={{
                    background: sourceFilter === key ? 'var(--card)' : 'transparent',
                    color: sourceFilter === key ? 'var(--acc)' : 'var(--mut)',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--mut)' }}
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                youtubeAccessToken || youtubeApiConfigured
                  ? 'Search any song, artist, live session, or paste a YouTube URL…'
                  : 'Paste any YouTube / YouTube Music URL, or connect YouTube above for search…'
              }
              className="w-full pl-10 pr-4 py-2.5 rounded-full text-sm border"
              style={{ background: 'var(--side)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
          </div>

          {detectedPlaylistInSearch && (youtubeAccessToken || youtubeApiConfigured) && (
            <div
              className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl border"
              style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
            >
              <span className="text-xs font-semibold">
                Playlist link detected! Open it to browse and queue all tracks.
              </span>
              <button
                type="button"
                onClick={() =>
                  void openPlaylistBySummary({
                    id: detectedPlaylistInSearch,
                    title: 'YouTube Playlist',
                    description: '',
                    channelTitle: 'YouTube',
                    thumbnail: '',
                    itemCount: 0,
                    privacyStatus: 'public',
                  })
                }
                className="px-3 py-1.5 rounded-full text-xs font-bold"
                style={{ background: 'var(--soft)', color: 'var(--acc)' }}
              >
                Open playlist →
              </button>
            </div>
          )}

          {searchLoading && (
            <p className="text-sm py-2" style={{ color: 'var(--mut)' }}>
              Searching official YouTube catalog…
            </p>
          )}

          {searchError && (
            <div
              className="p-3 rounded-2xl text-xs font-semibold border"
              style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--danger)' }}
              role="alert"
            >
              {searchError}
            </div>
          )}

          {searchSourceNote && !searchError && searchResults.length > 0 && (
            <p className="text-[11px]" style={{ color: 'var(--mut)' }}>
              {searchSourceNote}
            </p>
          )}

          {searchResults.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
              {searchResults.map((item) => renderTrackRow(item))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
