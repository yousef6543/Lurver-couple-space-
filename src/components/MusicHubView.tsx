import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AudioLines,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Compass,
  Disc3,
  Heart,
  Home,
  Library,
  Link2,
  ListMusic,
  Loader2,
  Moon,
  Music2,
  Palette,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Users,
  Youtube,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMusicRoom } from '../context/MusicRoomContext';
import { useAudioRemix } from '../context/AudioRemixContext';
import { useAppearance } from '../context/AppearanceContext';
import { useSpace } from '../context/SpaceContext';
import { extractYouTubePlaylistId, formatDuration } from '../utils/musicSyncLogic';
import { describeActiveRemix } from '../utils/audioRemixLogic';
import {
  formatSleepTimer,
  type HubTrack,
  type UserPlaylist,
} from '../utils/musicLibraryLogic';
import {
  fetchLikedSongs,
  fetchMyPlaylists,
  fetchPlaylistTracks,
  type YouTubePlaylistSummary,
} from '../services/youtubeLibrary';
import { GoogleIconSvg } from './YouTubeLibraryBrowser';
import { MusicRoomView } from './MusicRoomView';
import { StandaloneYouTubeDeck } from './StandaloneYouTubeDeck';
import { YouTubePlayer } from './YouTubePlayer';
import { CozyAmbientDesk } from './CozyAmbientDesk';

type MusicHubTab = 'home' | 'explore' | 'library' | 'together';
type ExploreFilter = 'for_you' | 'moods' | 'genres' | 'new_releases';
type LibraryDetailView = 'overview' | 'liked' | 'youtube' | 'replay';

const HOME_MOODS = ['All', 'Chill', 'Acoustic', 'Lo-fi', 'Pop', 'Arabic', 'Indie', 'Focus'] as const;

interface ExploreStation {
  id: string;
  title: string;
  subtitle: string;
  query: string;
  gradient: string;
  category: ExploreFilter;
}

const EXPLORE_STATIONS: ExploreStation[] = [
  {
    id: 'st-chill',
    title: 'Midnight Chill',
    subtitle: 'Lo-fi beats & warm synths',
    query: 'lofi chill midnight instrumental mix',
    gradient: 'linear-gradient(135deg, #2b1d4e 0%, #5b2a86 100%)',
    category: 'moods',
  },
  {
    id: 'st-focus',
    title: 'Deep Focus',
    subtitle: 'Ambient piano & rain',
    query: 'deep focus ambient piano study music',
    gradient: 'linear-gradient(135deg, #13384a 0%, #1d6f85 100%)',
    category: 'moods',
  },
  {
    id: 'st-couple',
    title: 'Couple Evening',
    subtitle: 'Soft acoustic & R&B ballads',
    query: 'soft acoustic romantic r&b songs',
    gradient: 'linear-gradient(135deg, #5a182e 0%, #b82c4e 100%)',
    category: 'for_you',
  },
  {
    id: 'st-sunrise',
    title: 'Sunrise Energy',
    subtitle: 'Upbeat indie pop & feel-good',
    query: 'upbeat indie pop feel good morning hits',
    gradient: 'linear-gradient(135deg, #7a3412 0%, #d97706 100%)',
    category: 'moods',
  },
  {
    id: 'st-arabic',
    title: 'Arabic Acoustics',
    subtitle: 'Oud, Fairouz & Levant classics',
    query: 'arabic chill oud acoustic music',
    gradient: 'linear-gradient(135deg, #0e4a3d 0%, #1f8a6e 100%)',
    category: 'genres',
  },
  {
    id: 'st-jazz',
    title: 'Rainy Café Jazz',
    subtitle: 'Smooth saxophone & piano',
    query: 'rainy night smooth jazz cafe piano',
    gradient: 'linear-gradient(135deg, #2f2546 0%, #5a4887 100%)',
    category: 'genres',
  },
  {
    id: 'st-hits',
    title: "Today's Global Hits",
    subtitle: 'Fresh chart-toppers on YouTube Music',
    query: 'top global pop hits official audio 2026',
    gradient: 'linear-gradient(135deg, #6b1d45 0%, #c93b82 100%)',
    category: 'new_releases',
  },
  {
    id: 'st-drive',
    title: 'Late Night Drive',
    subtitle: 'Synthwave & atmospheric R&B',
    query: 'late night drive synthwave chill r&b',
    gradient: 'linear-gradient(135deg, #162447 0%, #1f4068 100%)',
    category: 'for_you',
  },
  {
    id: 'st-new',
    title: 'Fresh Releases',
    subtitle: 'New music videos & official audio',
    query: 'new music releases official audio this week',
    gradient: 'linear-gradient(135deg, #1f3b2c 0%, #3d6b52 100%)',
    category: 'new_releases',
  },
];

interface RawServerYouTubeItem {
  videoId: string;
  title: string;
  channelTitle?: string;
  thumbnail?: string;
  durationSec?: number;
}

function mapServerItemsToHubTracks(items: RawServerYouTubeItem[]): HubTrack[] {
  return items
    .filter((it) => Boolean(it && it.videoId))
    .map((item) => ({
      id: `yt_${item.videoId}`,
      videoId: item.videoId,
      title: item.title || 'YouTube Track',
      artist: item.channelTitle || 'YouTube Music',
      thumbnail: item.thumbnail || `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`,
      durationSec: Number(item.durationSec) || 0,
    }));
}

export function MusicHubView() {
  const { getIdToken, youtubeAccessToken, connectYouTubeLibrary, clearYouTubeAccessToken } = useAuth();
  const { showToast, shareSongToChat } = useSpace();
  const { openAppearanceStudio } = useAppearance();
  const {
    activeRoom,
    playback,
    queue,
    currentSec,
    durationSec,
    getServerNow,
    handlePlayPause,
    handleSkipNext,
    handleSkipPrev,
    handleSeekCommit,
    handleUserPlay,
    handleUserPause,
    handleTrackEnded,
    handleProgressTick,
    handleAddToQueue,
  } = useMusicRoom();
  const {
    remix,
    remixActive,
    setRemixModalOpen,
    playHubTrack,
    standaloneTrack,
    standaloneQueue,
    setStandaloneQueue,
    playStandaloneNext,
    playStandalonePrev,
    library,
    stats,
    isLiked,
    toggleLike,
    createPlaylist,
    deletePlaylist,
    sleepTimerSecLeft,
    setSleepTimerMinutes,
  } = useAudioRemix();

  const [hubTab, setHubTab] = useState<MusicHubTab>('home');
  const [homeMood, setHomeMood] = useState<(typeof HOME_MOODS)[number]>('All');
  const [exploreFilter, setExploreFilter] = useState<ExploreFilter>('for_you');
  const [libraryView, setLibraryView] = useState<LibraryDetailView>('overview');

  // Live YouTube / YouTube Music feeds
  const [homeTracks, setHomeTracks] = useState<HubTrack[]>([]);
  const [homeLoading, setHomeLoading] = useState(true);
  const [homeError, setHomeError] = useState<string | null>(null);

  const [exploreTracks, setExploreTracks] = useState<HubTrack[]>([]);
  const [exploreLoading, setExploreLoading] = useState(false);
  const [exploreError, setExploreError] = useState<string | null>(null);

  // Live YouTube search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchSource, setSearchSource] = useState<'youtube-music' | 'youtube'>('youtube-music');
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchResults, setSearchResults] = useState<HubTrack[]>([]);
  const [searchLabel, setSearchLabel] = useState<string | null>(null);

  // Connected personal YouTube Account Library state (via Google OAuth)
  const [ytConnecting, setYtConnecting] = useState(false);
  const [ytLikedTracks, setYtLikedTracks] = useState<HubTrack[]>([]);
  const [ytPlaylists, setYtPlaylists] = useState<YouTubePlaylistSummary[]>([]);
  const [ytLoading, setYtLoading] = useState(false);
  const [ytOpenedPlaylist, setYtOpenedPlaylist] = useState<{ title: string; tracks: HubTrack[] } | null>(null);

  // Playlist creation & YouTube URL import state
  const [newPlaylistOpen, setNewPlaylistOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [importLinkOpen, setImportLinkOpen] = useState(false);
  const [importLinkValue, setImportLinkValue] = useState('');
  const [importingPlaylist, setImportingPlaylist] = useState(false);
  const [expandedPlaylistId, setExpandedPlaylistId] = useState<string | null>(null);

  // Standalone sequential timer menu state (queue synced in AudioRemixContext)
  const [sleepMenuOpen, setSleepMenuOpen] = useState(false);
  const [ambientPanelOpen, setAmbientPanelOpen] = useState(false);

  // Helper: authenticated fetch against our YouTube server routes
  const ytApiFetch = useCallback(
    async <T,>(url: string): Promise<T> => {
      const token = await getIdToken();
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(url, { headers });
      const data = (await res.json().catch(() => ({}))) as T & { error?: string };
      if (!res.ok) {
        throw new Error(data?.error || `YouTube request failed (${res.status})`);
      }
      return data;
    },
    [getIdToken]
  );

  // Auto-load real YouTube Music Home feed whenever mood changes
  const loadHomeFeed = useCallback(
    async (mood: (typeof HOME_MOODS)[number]) => {
      setHomeLoading(true);
      setHomeError(null);
      try {
        const data = await ytApiFetch<{ items?: RawServerYouTubeItem[] }>(
          `/api/youtube/home?mood=${encodeURIComponent(mood)}`
        );
        const mapped = mapServerItemsToHubTracks(data.items || []);
        setHomeTracks(mapped);
      } catch (err) {
        setHomeError(err instanceof Error ? err.message : 'Could not load YouTube Music Home right now.');
      } finally {
        setHomeLoading(false);
      }
    },
    [ytApiFetch]
  );

  useEffect(() => {
    void loadHomeFeed(homeMood);
  }, [homeMood, loadHomeFeed]);

  // Auto-load real YouTube Music Explore feed when Explore tab or filter changes
  const loadExploreFeed = useCallback(
    async (filter: ExploreFilter) => {
      setExploreLoading(true);
      setExploreError(null);
      try {
        const data = await ytApiFetch<{ items?: RawServerYouTubeItem[] }>(
          `/api/youtube/explore?filter=${encodeURIComponent(filter)}`
        );
        const mapped = mapServerItemsToHubTracks(data.items || []);
        setExploreTracks(mapped);
      } catch (err) {
        setExploreError(err instanceof Error ? err.message : 'Could not load Explore tracks right now.');
      } finally {
        setExploreLoading(false);
      }
    },
    [ytApiFetch]
  );

  useEffect(() => {
    if (hubTab === 'explore') {
      void loadExploreFeed(exploreFilter);
    }
  }, [hubTab, exploreFilter, loadExploreFeed]);

  // Load personal YouTube OAuth Library when connected & user opens YouTube drawer
  const loadPersonalYouTubeLibrary = useCallback(
    async (token: string) => {
      setYtLoading(true);
      try {
        const [likedRes, plRes] = await Promise.all([
          fetchLikedSongs(token),
          fetchMyPlaylists(token),
        ]);
        setYtLikedTracks(
          likedRes.tracks.map((t) => ({
            id: `yt_${t.videoId}`,
            videoId: t.videoId,
            title: t.title,
            artist: t.channelTitle,
            thumbnail: t.thumbnail,
            durationSec: t.durationSec,
          }))
        );
        setYtPlaylists(plRes.playlists);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not load your YouTube Library';
        if (msg.toLowerCase().includes('expired')) {
          clearYouTubeAccessToken();
        }
        showToast(msg);
      } finally {
        setYtLoading(false);
      }
    },
    [clearYouTubeAccessToken, showToast]
  );

  useEffect(() => {
    if (hubTab === 'library' && libraryView === 'youtube' && youtubeAccessToken) {
      void loadPersonalYouTubeLibrary(youtubeAccessToken);
    }
  }, [hubTab, libraryView, youtubeAccessToken, loadPersonalYouTubeLibrary]);

  const handleConnectYouTubeAccount = async () => {
    setYtConnecting(true);
    try {
      const token = await connectYouTubeLibrary();
      if (token) {
        setLibraryView('youtube');
        await loadPersonalYouTubeLibrary(token);
        showToast('Connected your YouTube & YouTube Music library!');
      }
    } finally {
      setYtConnecting(false);
    }
  };

  const handleOpenPersonalYouTubePlaylist = async (pl: YouTubePlaylistSummary) => {
    if (!youtubeAccessToken) return;
    setYtLoading(true);
    try {
      const res = await fetchPlaylistTracks(youtubeAccessToken, pl.id);
      const tracks: HubTrack[] = res.tracks.map((t) => ({
        id: `yt_${t.videoId}`,
        videoId: t.videoId,
        title: t.title,
        artist: t.channelTitle,
        thumbnail: t.thumbnail,
        durationSec: t.durationSec,
      }));
      setYtOpenedPlaylist({ title: pl.title, tracks });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not open YouTube playlist');
    } finally {
      setYtLoading(false);
    }
  };

  // Play track + update standalone queue for Next / Previous
  const playTrackFromList = useCallback(
    (track: HubTrack, list: HubTrack[]) => {
      if (list.length > 0) {
        setStandaloneQueue(list);
      }
      playHubTrack(track);
    },
    [playHubTrack, setStandaloneQueue]
  );

  // Live YouTube & YouTube Music Search
  const runLiveSearch = async (query: string, label?: string, autoPlayFirst = false) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearchBusy(true);
    setSearchLabel(label || `YouTube Music results for “${trimmed}”`);
    try {
      const data = await ytApiFetch<{ items?: RawServerYouTubeItem[] }>(
        `/api/youtube/search?q=${encodeURIComponent(trimmed)}&source=${encodeURIComponent(searchSource)}`
      );
      const mapped = mapServerItemsToHubTracks(data.items || []);
      setSearchResults(mapped);
      if (mapped.length === 0) {
        showToast('No playable YouTube tracks found for that search.');
      } else if (autoPlayFirst) {
        playTrackFromList(mapped[0], mapped);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not search YouTube right now.');
      setSearchResults([]);
    } finally {
      setSearchBusy(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLiveSearch(searchQuery);
  };

  const handleCreatePlaylistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    createPlaylist(newPlaylistName.trim());
    setNewPlaylistName('');
    setNewPlaylistOpen(false);
  };

  // Real YouTube / YouTube Music Playlist URL import (loads REAL tracks via /api/youtube/playlist!)
  const handleImportYouTubePlaylistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = importLinkValue.trim();
    const playlistId = extractYouTubePlaylistId(raw);
    if (!playlistId) {
      showToast('Paste a valid YouTube or YouTube Music playlist URL containing list=...');
      return;
    }
    setImportingPlaylist(true);
    try {
      const data = await ytApiFetch<{
        playlist?: { title?: string; channelTitle?: string; description?: string };
        tracks?: RawServerYouTubeItem[];
      }>(`/api/youtube/playlist?id=${encodeURIComponent(playlistId)}`);
      const tracks = mapServerItemsToHubTracks(data.tracks || []);
      if (tracks.length === 0) {
        showToast('No public playable tracks were found in that YouTube playlist.');
        return;
      }
      const title = data.playlist?.title || `YouTube Playlist (${playlistId.slice(0, 8)})`;
      const desc = data.playlist?.channelTitle
        ? `YouTube · ${data.playlist.channelTitle}`
        : 'Imported from YouTube Music';
      createPlaylist(title, desc, tracks, raw);
      setImportLinkValue('');
      setImportLinkOpen(false);
      showToast(`Imported “${title}” with ${tracks.length} YouTube tracks!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not import YouTube playlist.');
    } finally {
      setImportingPlaylist(false);
    }
  };

  // Standalone queue prev/next navigation delegated to AudioRemixContext
  const handleStandaloneNext = playStandaloneNext;
  const handleStandalonePrev = playStandalonePrev;

  const filteredStations = useMemo(() => {
    if (exploreFilter === 'for_you') return EXPLORE_STATIONS;
    return EXPLORE_STATIONS.filter((m) => m.category === exploreFilter);
  }, [exploreFilter]);

  // Speed dial = first 9 live YouTube Music tracks; Quick picks = remaining tracks
  const speedDialTracks = useMemo(() => homeTracks.slice(0, 9), [homeTracks]);
  const quickPickTracks = useMemo(
    () => (homeTracks.length > 9 ? homeTracks.slice(9, 17) : homeTracks.slice(0, 6)),
    [homeTracks]
  );

  // Reusable YouTube Track Row Renderer
  const renderTrackRow = (track: HubTrack, list: HubTrack[], keyPrefix: string) => {
    const liked = isLiked(track.id);
    const isCurrent =
      (playback.videoId && playback.videoId === track.videoId) ||
      (!playback.videoId && standaloneTrack?.videoId === track.videoId);

    return (
      <div
        key={`${keyPrefix}_${track.id}`}
        className="py-2.5 flex items-center justify-between gap-3"
      >
        <button
          type="button"
          onClick={() => playTrackFromList(track, list)}
          className="flex items-center gap-3 min-w-0 flex-1 text-left group"
        >
          <div
            className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border grid place-items-center relative"
            style={{
              background: 'var(--hero)',
              borderColor: isCurrent ? 'var(--acc)' : 'var(--line)',
            }}
          >
            {track.thumbnail ? (
              <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
            ) : (
              <Music2 className="w-5 h-5" style={{ color: 'var(--acc)' }} />
            )}
          </div>
          <div className="min-w-0">
            <p
              className="text-sm font-bold truncate group-hover:underline"
              style={{ color: isCurrent ? 'var(--acc)' : 'var(--ink)' }}
            >
              {track.title}
            </p>
            <p className="text-xs truncate" style={{ color: 'var(--mut)' }}>
              {track.artist}
              {track.durationSec > 0 ? ` · ${formatDuration(track.durationSec)}` : ''}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => toggleLike(track)}
            aria-label={liked ? `Unlike ${track.title}` : `Like ${track.title}`}
            className="w-8 h-8 rounded-full grid place-items-center border"
            style={{
              background: liked ? 'var(--soft)' : 'var(--hero)',
              borderColor: 'var(--line)',
              color: liked ? 'var(--acc)' : 'var(--mut)',
            }}
          >
            <Heart className="w-3.5 h-3.5" fill={liked ? 'currentColor' : 'none'} />
          </button>
          {track.videoId && activeRoom && (
            <button
              type="button"
              onClick={() =>
                handleAddToQueue({
                  videoId: track.videoId!,
                  title: track.title,
                  channelTitle: track.artist,
                  thumbnail: track.thumbnail,
                  durationSec: track.durationSec,
                  source: 'youtube-music',
                })
              }
              aria-label={`Add ${track.title} to room queue`}
              className="w-8 h-8 rounded-full grid place-items-center border"
              style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              shareSongToChat({
                title: track.title,
                artist: track.artist,
                videoId: track.videoId,
              })
            }
            aria-label={`Share ${track.title} to Couple Chat`}
            title="Share song to Couple Chat"
            className="w-8 h-8 rounded-full grid place-items-center border"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--mut)' }}
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => playTrackFromList(track, list)}
            aria-label={`Play ${track.title}`}
            className="w-8 h-8 rounded-full grid place-items-center"
            style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
          >
            <Play className="w-3.5 h-3.5 translate-x-[0.5px]" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div data-testid="music-hub-view" className="space-y-4">
      {/* Top YouTube Music Hub Header & Sub-Navigation */}
      <div className="surface-card p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'home', label: 'Home', icon: Home },
              { id: 'explore', label: 'Explore', icon: Compass },
              { id: 'library', label: 'Library', icon: Library },
              { id: 'together', label: 'Listen Together', icon: Users },
            ] as Array<{ id: MusicHubTab; label: string; icon: React.ComponentType<{ className?: string }> }>
          ).map(({ id, label, icon: Icon }) => {
            const active = hubTab === id;
            return (
              <button
                key={id}
                type="button"
                data-testid={`music-hub-tab-${id}`}
                onClick={() => {
                  setHubTab(id);
                  setSearchResults([]);
                  setSearchLabel(null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-extrabold transition-colors border"
                style={{
                  background: active ? 'var(--acc)' : 'var(--hero)',
                  color: active ? 'var(--acc-ink)' : 'var(--ink)',
                  borderColor: active ? 'var(--acc)' : 'var(--line)',
                }}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Live YouTube / YouTube Music Search + Studio Shortcuts */}
        <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 sm:w-72 min-w-[200px]">
            <Search
              className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--mut)' }}
            />
            <input
              type="text"
              data-testid="music-hub-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search YouTube & YouTube Music…"
              aria-label="Search YouTube and YouTube Music"
              className="w-full pl-9 pr-3 py-2 rounded-full text-xs font-semibold border"
              style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
          </form>

          <button
            type="button"
            onClick={() => setSearchSource((s) => (s === 'youtube-music' ? 'youtube' : 'youtube-music'))}
            title="Switch search between YouTube Music and YouTube Videos"
            className="inline-flex items-center gap-1 px-3 py-2 rounded-full text-[11px] font-extrabold border shrink-0"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <Youtube className="w-3.5 h-3.5 text-red-500" />
            <span>{searchSource === 'youtube-music' ? 'YT Music' : 'YouTube'}</span>
          </button>

          <button
            type="button"
            data-testid="music-hub-remix-btn"
            onClick={() => setRemixModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold border shrink-0"
            style={{
              background: remixActive ? 'var(--acc)' : 'var(--soft)',
              color: remixActive ? 'var(--acc-ink)' : 'var(--acc)',
              borderColor: remixActive ? 'var(--acc)' : 'var(--line)',
            }}
          >
            <AudioLines className="w-3.5 h-3.5" />
            <span>{remixActive ? describeActiveRemix(remix) : 'Remix'}</span>
          </button>

          <button
            type="button"
            data-testid="music-hub-ambient-btn"
            onClick={() => setAmbientPanelOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-extrabold border shrink-0"
            style={{
              background: ambientPanelOpen ? 'var(--acc)' : 'var(--hero)',
              color: ambientPanelOpen ? 'var(--acc-ink)' : 'var(--ink)',
              borderColor: ambientPanelOpen ? 'var(--acc)' : 'var(--line)',
            }}
            title="Layer rain, fireplace, café & ocean ambient sounds underneath your music"
          >
            <CloudRain className="w-3.5 h-3.5" />
            <span>Ambient</span>
          </button>

          <button
            type="button"
            data-testid="music-hub-appearance-btn"
            onClick={() => openAppearanceStudio('appearance')}
            aria-label="Appearance & Glass Studio"
            title="Appearance, Glass & Motion Studio"
            className="w-9 h-9 rounded-full grid place-items-center border shrink-0"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--acc)' }}
          >
            <Palette className="w-4 h-4" />
          </button>
        </div>
      </div>

      {ambientPanelOpen && <CozyAmbientDesk compact />}

      {/* Listen Together mounts the full synchronized MusicRoomView */}
      {hubTab === 'together' ? (
        <MusicRoomView />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[1.55fr_1fr] gap-4 items-start">
          {/* LEFT PANE: Live YouTube & YouTube Music Home / Explore / Library */}
          <div className="space-y-4 min-w-0">
            {/* Live Search Results Strip */}
            {(searchBusy || searchResults.length > 0) && (
              <section data-testid="music-hub-search-results" className="surface-card p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {searchBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" style={{ color: 'var(--acc)' }} />
                    ) : (
                      <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--acc)' }} />
                    )}
                    <h3 className="text-sm sm:text-base font-extrabold truncate">
                      {searchBusy ? 'Searching YouTube Music…' : searchLabel}
                    </h3>
                  </div>
                  {searchResults.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchResults([]);
                        setSearchLabel(null);
                      }}
                      className="text-xs font-bold px-2.5 py-1 rounded-full border"
                      style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
                    >
                      Clear
                    </button>
                  )}
                </div>

                {searchResults.length > 0 && (
                  <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                    {searchResults.slice(0, 10).map((track) => renderTrackRow(track, searchResults, 'search'))}
                  </div>
                )}
              </section>
            )}

            {/* HOME TAB */}
            {hubTab === 'home' && (
              <>
                {/* Mood Filter Strip + Real YouTube Music Speed Dial 3x3 */}
                <section className="surface-card p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--acc)' }}>
                        YouTube Music
                      </p>
                      <h3 className="text-lg font-extrabold">Speed dial</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadHomeFeed(homeMood)}
                      disabled={homeLoading}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border"
                      style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--mut)' }}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${homeLoading ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                  </div>

                  {/* Mood Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {HOME_MOODS.map((mood) => {
                      const active = homeMood === mood;
                      return (
                        <button
                          key={mood}
                          type="button"
                          data-testid={`home-mood-${mood.toLowerCase()}`}
                          onClick={() => setHomeMood(mood)}
                          className="px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition-colors"
                          style={{
                            background: active ? 'var(--acc)' : 'var(--hero)',
                            color: active ? 'var(--acc-ink)' : 'var(--ink)',
                            borderColor: active ? 'var(--acc)' : 'var(--line)',
                          }}
                        >
                          {mood}
                        </button>
                      );
                    })}
                  </div>

                  {homeLoading ? (
                    <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                      {Array.from({ length: 9 }).map((_, idx) => (
                        <div
                          key={idx}
                          className="aspect-square rounded-2xl animate-pulse border"
                          style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                        />
                      ))}
                    </div>
                  ) : homeError ? (
                    <div
                      className="p-4 rounded-2xl border text-xs flex items-center justify-between gap-3"
                      style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                    >
                      <span style={{ color: 'var(--mut)' }}>{homeError}</span>
                      <button
                        type="button"
                        onClick={() => void loadHomeFeed(homeMood)}
                        className="px-3 py-1.5 rounded-full font-extrabold shrink-0"
                        style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                      >
                        Try again
                      </button>
                    </div>
                  ) : (
                    <div data-testid="speed-dial-grid" className="grid grid-cols-3 gap-2.5 sm:gap-3">
                      {speedDialTracks.map((track) => (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => playTrackFromList(track, homeTracks)}
                          className="group relative aspect-square rounded-2xl overflow-hidden text-left border transition-transform hover:scale-[1.02]"
                          style={{ background: '#111216', borderColor: 'var(--line)' }}
                        >
                          <img
                            src={track.thumbnail}
                            alt={track.title}
                            className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/15" />
                          <div className="relative h-full p-2.5 sm:p-3 flex flex-col justify-between">
                            <span className="w-8 h-8 rounded-full bg-black/45 grid place-items-center text-white">
                              <Play className="w-3.5 h-3.5 translate-x-[0.5px]" />
                            </span>
                            <div className="text-white [text-shadow:0_1px_8px_rgba(0,0,0,0.75)]">
                              <p className="text-xs sm:text-sm font-extrabold leading-tight line-clamp-2">
                                {track.title}
                              </p>
                              <p className="text-[10px] sm:text-[11px] opacity-85 line-clamp-1 mt-0.5">
                                {track.artist}
                              </p>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                {/* Listen Again (Played History) */}
                {library.history.length > 0 && (
                  <section className="surface-card p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-extrabold">Listen again</h3>
                      <button
                        type="button"
                        onClick={() => {
                          setHubTab('library');
                          setLibraryView('replay');
                        }}
                        className="text-xs font-extrabold px-3 py-1 rounded-full border"
                        style={{ borderColor: 'var(--line)', color: 'var(--acc)' }}
                      >
                        Full history
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {library.history.slice(0, 6).map((track) => (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => playTrackFromList(track, library.history)}
                          className="flex items-center gap-3 p-2.5 rounded-2xl border text-left transition-colors hover:bg-[var(--soft)]"
                          style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                        >
                          <div
                            className="w-11 h-11 rounded-xl overflow-hidden shrink-0 grid place-items-center border"
                            style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                          >
                            {track.thumbnail ? (
                              <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                            ) : (
                              <Disc3 className="w-5 h-5" style={{ color: 'var(--acc)' }} />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold truncate">{track.title}</p>
                            <p className="text-xs truncate" style={{ color: 'var(--mut)' }}>
                              {track.artist}
                            </p>
                          </div>
                          <Play className="w-4 h-4 shrink-0" style={{ color: 'var(--acc)' }} />
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Quick Picks (Live YouTube Music tracks) */}
                <section className="surface-card p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--acc)' }}>
                        Start radio from a song
                      </p>
                      <h3 className="text-lg font-extrabold">Quick picks</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setHubTab('explore')}
                      className="text-xs font-extrabold px-3 py-1 rounded-full border"
                      style={{ borderColor: 'var(--line)', color: 'var(--acc)' }}
                    >
                      Explore all
                    </button>
                  </div>

                  {homeLoading ? (
                    <div className="py-6 flex items-center justify-center gap-2 text-xs font-semibold" style={{ color: 'var(--mut)' }}>
                      <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--acc)' }} />
                      <span>Loading YouTube Music picks…</span>
                    </div>
                  ) : (
                    <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                      {quickPickTracks.map((track) => renderTrackRow(track, homeTracks, 'quick'))}
                    </div>
                  )}
                </section>
              </>
            )}

            {/* EXPLORE TAB */}
            {hubTab === 'explore' && (
              <div className="space-y-4">
                <section className="surface-card p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--acc)' }}>
                        YouTube Music Discovery
                      </p>
                      <h3 className="text-lg font-extrabold">Explore</h3>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'for_you', label: 'For you' },
                          { id: 'moods', label: 'Moods' },
                          { id: 'genres', label: 'Genres' },
                          { id: 'new_releases', label: 'New releases' },
                        ] as Array<{ id: ExploreFilter; label: string }>
                      ).map((chip) => {
                        const active = exploreFilter === chip.id;
                        return (
                          <button
                            key={chip.id}
                            type="button"
                            data-testid={`explore-filter-${chip.id}`}
                            onClick={() => setExploreFilter(chip.id)}
                            className="px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition-colors"
                            style={{
                              background: active ? 'var(--acc)' : 'var(--hero)',
                              color: active ? 'var(--acc-ink)' : 'var(--ink)',
                              borderColor: active ? 'var(--acc)' : 'var(--line)',
                            }}
                          >
                            {chip.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Mood / Genre Quick Stations */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {filteredStations.map((station) => (
                      <button
                        key={station.id}
                        type="button"
                        onClick={() => void runLiveSearch(station.query, station.title, true)}
                        className="rounded-2xl p-4 text-left border flex flex-col justify-between min-h-[112px] transition-transform hover:scale-[1.015]"
                        style={{
                          background: station.gradient,
                          borderColor: 'rgba(255,255,255,0.20)',
                        }}
                      >
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-black/35 text-white w-fit">
                          {station.category.replace('_', ' ')}
                        </span>
                        <div className="text-white [text-shadow:0_1px_10px_rgba(0,0,0,0.45)]">
                          <p className="text-base font-extrabold">{station.title}</p>
                          <p className="text-xs opacity-90 mt-0.5">{station.subtitle}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>

                {/* Live Playable YouTube Music Explore Tracks */}
                <section data-testid="explore-live-tracks" className="surface-card p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-base font-extrabold capitalize">
                      {exploreFilter.replace('_', ' ')} on YouTube Music
                    </h4>
                    <button
                      type="button"
                      onClick={() => void loadExploreFeed(exploreFilter)}
                      disabled={exploreLoading}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border"
                      style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${exploreLoading ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                  </div>

                  {exploreLoading ? (
                    <div className="py-8 flex items-center justify-center gap-2 text-xs font-semibold" style={{ color: 'var(--mut)' }}>
                      <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--acc)' }} />
                      <span>Loading YouTube Music tracks…</span>
                    </div>
                  ) : exploreError ? (
                    <p className="text-xs py-4" style={{ color: 'var(--mut)' }}>
                      {exploreError}
                    </p>
                  ) : (
                    <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                      {exploreTracks.map((track) => renderTrackRow(track, exploreTracks, 'explore'))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* LIBRARY TAB */}
            {hubTab === 'library' && (
              <div className="space-y-4">
                {/* Your Listening Experience Real Stats */}
                <section className="surface-card p-5 space-y-3.5">
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--acc)' }}>
                      Your Listening Experience
                    </p>
                    <h3 className="text-lg font-extrabold">Listening stats</h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div
                      className="p-4 rounded-2xl border space-y-1"
                      style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                    >
                      <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                        Minutes listened
                      </p>
                      <p
                        data-testid="library-minutes-listened"
                        className="text-3xl font-extrabold tabular-nums"
                        style={{ color: 'var(--acc)' }}
                      >
                        {stats.minutesListened}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        {stats.totalTracksPlayed} plays tracked since {library.memberSinceIso}
                      </p>
                    </div>

                    <div
                      className="p-4 rounded-2xl border space-y-1"
                      style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                    >
                      <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                        Top song
                      </p>
                      <p className="text-base font-extrabold truncate">
                        {stats.topSong ? stats.topSong.track.title : 'Start playing YouTube Music'}
                      </p>
                      <p className="text-xs truncate" style={{ color: 'var(--mut)' }}>
                        {stats.topSong
                          ? `${stats.topSong.track.artist} · ${stats.topSong.plays} play${stats.topSong.plays > 1 ? 's' : ''}`
                          : 'Your most-played YouTube track appears here automatically'}
                      </p>
                    </div>
                  </div>

                  {/* Quick Library Action Tiles — 100% YouTube Music Native */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setLibraryView(libraryView === 'liked' ? 'overview' : 'liked')}
                      className="p-3 rounded-2xl border text-left space-y-1.5 transition-colors"
                      style={{
                        background: libraryView === 'liked' ? 'var(--soft)' : 'var(--hero)',
                        borderColor: libraryView === 'liked' ? 'var(--acc)' : 'var(--line)',
                      }}
                    >
                      <Heart className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                      <p className="text-xs font-extrabold">Liked</p>
                      <p className="text-[11px] tabular-nums" style={{ color: 'var(--mut)' }}>
                        {library.likedTracks.length} songs
                      </p>
                    </button>

                    <button
                      type="button"
                      data-testid="library-youtube-account-btn"
                      onClick={() => setLibraryView(libraryView === 'youtube' ? 'overview' : 'youtube')}
                      className="p-3 rounded-2xl border text-left space-y-1.5 transition-colors"
                      style={{
                        background: libraryView === 'youtube' ? 'var(--soft)' : 'var(--hero)',
                        borderColor: libraryView === 'youtube' ? 'var(--acc)' : 'var(--line)',
                      }}
                    >
                      <Youtube className="w-4 h-4 text-red-500" />
                      <p className="text-xs font-extrabold">YouTube</p>
                      <p className="text-[11px]" style={{ color: 'var(--mut)' }}>
                        {youtubeAccessToken ? 'Connected' : 'Sign in'}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setLibraryView(libraryView === 'replay' ? 'overview' : 'replay')}
                      className="p-3 rounded-2xl border text-left space-y-1.5 transition-colors"
                      style={{
                        background: libraryView === 'replay' ? 'var(--soft)' : 'var(--hero)',
                        borderColor: libraryView === 'replay' ? 'var(--acc)' : 'var(--line)',
                      }}
                    >
                      <RotateCcw className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                      <p className="text-xs font-extrabold">Replay</p>
                      <p className="text-[11px] tabular-nums" style={{ color: 'var(--mut)' }}>
                        {library.history.length} recent
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => void runLiveSearch('chill radio non stop mix youtube music', 'YouTube Music Radio', true)}
                      className="p-3 rounded-2xl border text-left space-y-1.5 transition-colors hover:bg-[var(--soft)]"
                      style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                    >
                      <Radio className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                      <p className="text-xs font-extrabold">Radio</p>
                      <p className="text-[11px]" style={{ color: 'var(--mut)' }}>
                        Instant mix
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setHubTab('together')}
                      className="p-3 rounded-2xl border text-left space-y-1.5 transition-colors hover:bg-[var(--soft)]"
                      style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                    >
                      <Users className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                      <p className="text-xs font-extrabold">Together</p>
                      <p className="text-[11px]" style={{ color: 'var(--mut)' }}>
                        Sync room
                      </p>
                    </button>
                  </div>
                </section>

                {/* Active Library Detail Drawer (Liked / YouTube Account / Replay) */}
                {libraryView !== 'overview' && (
                  <section className="surface-card p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-base font-extrabold">
                        {libraryView === 'youtube'
                          ? 'Your YouTube & YouTube Music Account'
                          : libraryView === 'liked'
                            ? 'Liked songs'
                            : 'Replay history'}
                      </h4>
                      <button
                        type="button"
                        onClick={() => {
                          setLibraryView('overview');
                          setYtOpenedPlaylist(null);
                        }}
                        className="text-xs font-bold px-2.5 py-1 rounded-full border"
                        style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
                      >
                        Done
                      </button>
                    </div>

                    {libraryView === 'youtube' ? (
                      !youtubeAccessToken ? (
                        <div
                          className="p-4 rounded-2xl border space-y-3"
                          style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                        >
                          <p className="text-xs leading-relaxed" style={{ color: 'var(--mut)' }}>
                            Connect your Google / YouTube account (read-only) to browse and play your personal YouTube Music Liked Songs and Playlists right here.
                          </p>
                          <button
                            type="button"
                            onClick={() => void handleConnectYouTubeAccount()}
                            disabled={ytConnecting}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-extrabold border"
                            style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                          >
                            <GoogleIconSvg className="w-4 h-4" />
                            <span>{ytConnecting ? 'Connecting YouTube…' : 'Connect YouTube Account'}</span>
                          </button>
                        </div>
                      ) : ytLoading ? (
                        <div className="py-6 flex items-center justify-center gap-2 text-xs font-semibold" style={{ color: 'var(--mut)' }}>
                          <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--acc)' }} />
                          <span>Loading your YouTube Library…</span>
                        </div>
                      ) : ytOpenedPlaylist ? (
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-extrabold">{ytOpenedPlaylist.title}</p>
                            <button
                              type="button"
                              onClick={() => setYtOpenedPlaylist(null)}
                              className="text-xs font-bold px-2.5 py-1 rounded-full border"
                              style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
                            >
                              Back to playlists
                            </button>
                          </div>
                          <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                            {ytOpenedPlaylist.tracks.map((track) =>
                              renderTrackRow(track, ytOpenedPlaylist.tracks, 'ytpl')
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {ytPlaylists.length > 0 && (
                            <div className="space-y-2">
                              <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                                Your YouTube Playlists
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {ytPlaylists.map((pl) => (
                                  <button
                                    key={pl.id}
                                    type="button"
                                    onClick={() => void handleOpenPersonalYouTubePlaylist(pl)}
                                    className="flex items-center gap-3 p-2.5 rounded-2xl border text-left hover:bg-[var(--soft)]"
                                    style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                                  >
                                    <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0 bg-black/20">
                                      {pl.thumbnail && (
                                        <img src={pl.thumbnail} alt={pl.title} className="w-full h-full object-cover" />
                                      )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs font-bold truncate">{pl.title}</p>
                                      <p className="text-[11px]" style={{ color: 'var(--mut)' }}>
                                        {pl.itemCount} tracks
                                      </p>
                                    </div>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          {ytLikedTracks.length > 0 && (
                            <div className="space-y-1">
                              <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                                YouTube Liked Music
                              </p>
                              <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                                {ytLikedTracks.slice(0, 12).map((track) =>
                                  renderTrackRow(track, ytLikedTracks, 'ytliked')
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    ) : (
                      (() => {
                        const items = libraryView === 'liked' ? library.likedTracks : library.history;
                        if (items.length === 0) {
                          return (
                            <p className="text-xs py-3" style={{ color: 'var(--mut)' }}>
                              Nothing here yet — play or like YouTube Music tracks to build your collection.
                            </p>
                          );
                        }
                        return (
                          <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                            {items.map((track) => renderTrackRow(track, items, libraryView))}
                          </div>
                        );
                      })()
                    )}
                  </section>
                )}

                {/* Playlists Section — Create or Import Real YouTube Playlists */}
                <section className="surface-card p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-lg font-extrabold">Playlists</h3>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        data-testid="new-playlist-btn"
                        onClick={() => {
                          setNewPlaylistOpen((v) => !v);
                          setImportLinkOpen(false);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold"
                        style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>New playlist</span>
                      </button>
                      <button
                        type="button"
                        data-testid="import-playlist-btn"
                        onClick={() => {
                          setImportLinkOpen((v) => !v);
                          setNewPlaylistOpen(false);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold border"
                        style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Import YouTube playlist</span>
                      </button>
                    </div>
                  </div>

                  {newPlaylistOpen && (
                    <form onSubmit={handleCreatePlaylistSubmit} className="flex gap-2">
                      <input
                        type="text"
                        value={newPlaylistName}
                        onChange={(e) => setNewPlaylistName(e.target.value)}
                        placeholder="Playlist title (e.g. Road Trip Vibes)…"
                        aria-label="New playlist title"
                        className="flex-1 px-3.5 py-2 rounded-full text-xs font-semibold border"
                        style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-full text-xs font-extrabold"
                        style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                      >
                        Create
                      </button>
                    </form>
                  )}

                  {importLinkOpen && (
                    <form onSubmit={handleImportYouTubePlaylistSubmit} className="flex gap-2">
                      <input
                        type="url"
                        value={importLinkValue}
                        onChange={(e) => setImportLinkValue(e.target.value)}
                        placeholder="Paste YouTube or YouTube Music playlist URL (list=...)…"
                        aria-label="YouTube playlist link"
                        disabled={importingPlaylist}
                        className="flex-1 px-3.5 py-2 rounded-full text-xs font-semibold border"
                        style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                      />
                      <button
                        type="submit"
                        disabled={importingPlaylist}
                        className="px-4 py-2 rounded-full text-xs font-extrabold disabled:opacity-60"
                        style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                      >
                        {importingPlaylist ? 'Importing…' : 'Import'}
                      </button>
                    </form>
                  )}

                  {library.playlists.length === 0 ? (
                    <p className="text-xs py-2" style={{ color: 'var(--mut)' }}>
                      No playlists yet. Create one or import any public YouTube / YouTube Music playlist link to load all its songs.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {library.playlists.map((pl: UserPlaylist) => {
                        const expanded = expandedPlaylistId === pl.id;
                        return (
                          <div
                            key={pl.id}
                            className="rounded-2xl border overflow-hidden"
                            style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                          >
                            <div className="p-3.5 flex items-center justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => setExpandedPlaylistId(expanded ? null : pl.id)}
                                className="flex items-center gap-3 min-w-0 flex-1 text-left"
                              >
                                <span
                                  className="w-10 h-10 rounded-xl grid place-items-center shrink-0 overflow-hidden"
                                  style={{ background: 'var(--soft)', color: 'var(--acc)' }}
                                >
                                  {pl.tracks[0]?.thumbnail ? (
                                    <img
                                      src={pl.tracks[0].thumbnail}
                                      alt={pl.name}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <ListMusic className="w-5 h-5" />
                                  )}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="text-sm font-extrabold truncate">{pl.name}</p>
                                  <p className="text-xs truncate" style={{ color: 'var(--mut)' }}>
                                    {pl.tracks.length} song{pl.tracks.length === 1 ? '' : 's'}
                                    {pl.description ? ` · ${pl.description}` : ''}
                                  </p>
                                </div>
                                {pl.tracks.length > 0 &&
                                  (expanded ? (
                                    <ChevronUp className="w-4 h-4 shrink-0" style={{ color: 'var(--mut)' }} />
                                  ) : (
                                    <ChevronDown className="w-4 h-4 shrink-0" style={{ color: 'var(--mut)' }} />
                                  ))}
                              </button>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {pl.tracks.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => playTrackFromList(pl.tracks[0], pl.tracks)}
                                    aria-label={`Play ${pl.name}`}
                                    className="w-8 h-8 rounded-full grid place-items-center"
                                    style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                                  >
                                    <Play className="w-3.5 h-3.5 translate-x-[0.5px]" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => deletePlaylist(pl.id)}
                                  aria-label={`Delete playlist ${pl.name}`}
                                  className="w-8 h-8 rounded-full grid place-items-center border"
                                  style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {expanded && pl.tracks.length > 0 && (
                              <div className="px-3.5 pb-2 border-t divide-y" style={{ borderColor: 'var(--line)' }}>
                                {pl.tracks.map((track) => renderTrackRow(track, pl.tracks, pl.id))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>

          {/* RIGHT PANE: Split-Pane Now Playing YouTube Deck */}
          <aside
            data-testid="music-hub-now-playing"
            className="surface-card p-5 space-y-4 xl:sticky xl:top-20"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Disc3 className="w-4 h-4 shrink-0" style={{ color: 'var(--acc)' }} />
                <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--acc)' }}>
                  Now Playing
                </span>
              </div>
              <span
                className="px-2.5 py-1 rounded-full text-[11px] font-bold border truncate"
                style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--mut)' }}
              >
                {playback.videoId && activeRoom
                  ? `Synced · ${activeRoom.name}`
                  : standaloneTrack
                    ? 'YouTube Music'
                    : 'Ready'}
              </span>
            </div>

            {playback.videoId ? (
              /* Synchronized Listen Together Room Deck with Live YouTube Player */
              <div className="space-y-4">
                <YouTubePlayer
                  playback={playback}
                  getServerNow={getServerNow}
                  onUserPlay={handleUserPlay}
                  onUserPause={handleUserPause}
                  onTrackEnded={handleTrackEnded}
                  onProgressTick={handleProgressTick}
                  onSkipNext={handleSkipNext}
                />

                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p data-testid="now-playing-title" className="text-base font-extrabold leading-snug truncate">
                      {playback.title || 'Synchronized Track'}
                    </p>
                    <p className="text-xs font-semibold truncate mt-0.5" style={{ color: 'var(--mut)' }}>
                      {playback.channelTitle || activeRoom?.name || 'Listen Together'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        shareSongToChat({
                          title: playback.title || 'Synchronized Track',
                          artist: playback.channelTitle || 'YouTube Music',
                          videoId: playback.videoId || undefined,
                        })
                      }
                      aria-label="Share current song to Couple Chat"
                      title="Share to Couple Chat"
                      className="w-9 h-9 rounded-full grid place-items-center border shrink-0"
                      style={{
                        background: 'var(--hero)',
                        borderColor: 'var(--line)',
                        color: 'var(--ink)',
                      }}
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        toggleLike({
                          id: `yt_${playback.videoId}`,
                          videoId: playback.videoId!,
                          title: playback.title || 'Synchronized Track',
                          artist: playback.channelTitle || 'YouTube Music',
                          thumbnail: playback.thumbnail || '',
                          durationSec: durationSec || playback.durationSec || 0,
                        })
                      }
                      aria-label="Toggle liked song"
                      className="w-9 h-9 rounded-full grid place-items-center border shrink-0"
                      style={{
                        background: isLiked(`yt_${playback.videoId}`) ? 'var(--soft)' : 'var(--hero)',
                        borderColor: 'var(--line)',
                        color: isLiked(`yt_${playback.videoId}`) ? 'var(--acc)' : 'var(--mut)',
                      }}
                    >
                      <Heart
                        className="w-4 h-4"
                        fill={isLiked(`yt_${playback.videoId}`) ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, Math.floor(durationSec || playback.durationSec || 1))}
                    value={Math.min(
                      Math.floor(currentSec),
                      Math.max(1, Math.floor(durationSec || playback.durationSec || 1))
                    )}
                    onChange={(e) => handleSeekCommit(Number(e.target.value))}
                    aria-label="Seek room playback"
                    className="w-full accent-[var(--acc)]"
                  />
                  <div className="flex items-center justify-between text-[11px] font-bold tabular-nums" style={{ color: 'var(--mut)' }}>
                    <span>{formatDuration(currentSec)}</span>
                    <span>{formatDuration(durationSec || playback.durationSec || 0)}</span>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-4">
                  <button
                    type="button"
                    onClick={handleSkipPrev}
                    aria-label="Previous track"
                    className="w-10 h-10 rounded-full grid place-items-center border"
                    style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    data-testid="now-playing-toggle-btn"
                    onClick={handlePlayPause}
                    aria-label={playback.status === 'playing' ? 'Pause' : 'Play'}
                    className="w-13 h-13 rounded-full grid place-items-center shadow-lg"
                    style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                  >
                    {playback.status === 'playing' ? (
                      <Pause className="w-6 h-6" />
                    ) : (
                      <Play className="w-6 h-6 translate-x-[1px]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleSkipNext}
                    aria-label="Next track"
                    className="w-10 h-10 rounded-full grid place-items-center border"
                    style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                </div>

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
                      <span className="truncate">
                        {sleepTimerSecLeft > 0 ? formatSleepTimer(sleepTimerSecLeft) : 'Sleep'}
                      </span>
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
                    onClick={() => setHubTab('together')}
                    className="px-2.5 py-2 rounded-xl border text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5"
                    style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  >
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Queue ({queue.length})</span>
                  </button>
                </div>
              </div>
            ) : standaloneTrack && standaloneTrack.videoId ? (
              /* Standalone Playable YouTube IFrame Deck */
              <StandaloneYouTubeDeck
                track={standaloneTrack}
                hasPrev={standaloneQueue.length > 1}
                hasNext={standaloneQueue.length > 1}
                onPrev={handleStandalonePrev}
                onNext={handleStandaloneNext}
                onOpenTogether={() => setHubTab('together')}
                inRoom={Boolean(activeRoom)}
              />
            ) : (
              /* Ready / Empty Now Playing State — 100% YouTube Music focused */
              <div className="py-8 text-center space-y-3.5">
                <div
                  className="w-16 h-16 mx-auto rounded-2xl grid place-items-center"
                  style={{ background: 'var(--soft)', color: 'var(--acc)' }}
                >
                  <Youtube className="w-8 h-8 text-red-500" />
                </div>
                <div className="space-y-1">
                  <p className="text-base font-extrabold">Tap any song to play</p>
                  <p className="text-xs max-w-xs mx-auto leading-relaxed" style={{ color: 'var(--mut)' }}>
                    Pick a song from Speed dial, Explore, or search YouTube &amp; YouTube Music to stream right here — or jump into Listen Together to sync with your partner.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  {homeTracks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => playTrackFromList(homeTracks[0], homeTracks)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold"
                      style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                    >
                      <Play className="w-3.5 h-3.5 translate-x-[0.5px]" />
                      <span>Play top pick</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setHubTab('together')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold border"
                    style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Listen Together</span>
                  </button>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
