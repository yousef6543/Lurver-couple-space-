import React, { useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Compass,
  Disc3,
  HardDrive,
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
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Volume2,
} from 'lucide-react';
import { useMusicRoom } from '../context/MusicRoomContext';
import { useAudioRemix } from '../context/AudioRemixContext';
import { useAppearance } from '../context/AppearanceContext';
import { useSpace } from '../context/SpaceContext';
import { formatDuration } from '../utils/musicSyncLogic';
import { describeActiveRemix } from '../utils/audioRemixLogic';
import {
  formatSleepTimer,
  parseExternalPlaylistLink,
  type HubTrack,
} from '../utils/musicLibraryLogic';
import { MusicRoomView } from './MusicRoomView';

type MusicHubTab = 'home' | 'explore' | 'library' | 'together';
type ExploreFilter = 'for_you' | 'moods' | 'genres' | 'new_releases';
type LibraryDetailView = 'overview' | 'liked' | 'local' | 'replay';

interface DiscoveryMix {
  id: string;
  title: string;
  subtitle: string;
  query: string;
  gradient: string;
  accentHex: string;
  category: ExploreFilter;
}

const DISCOVERY_MIXES: DiscoveryMix[] = [
  {
    id: 'mix-chill',
    title: 'Midnight Chill',
    subtitle: 'Lo-fi beats & warm synths',
    query: 'lofi chill midnight instrumental mix',
    gradient: 'linear-gradient(135deg, #2b1d4e 0%, #5b2a86 100%)',
    accentHex: '#a84fd4',
    category: 'moods',
  },
  {
    id: 'mix-focus',
    title: 'Deep Focus Flow',
    subtitle: 'Calm ambient piano & rain',
    query: 'deep focus ambient piano study music',
    gradient: 'linear-gradient(135deg, #13384a 0%, #1d6f85 100%)',
    accentHex: '#1e9696',
    category: 'moods',
  },
  {
    id: 'mix-romantic',
    title: 'Couple Evening',
    subtitle: 'Soft acoustic & R&B ballads',
    query: 'soft acoustic romantic r&b playlist',
    gradient: 'linear-gradient(135deg, #5a182e 0%, #b82c4e 100%)',
    accentHex: '#d43f60',
    category: 'for_you',
  },
  {
    id: 'mix-energy',
    title: 'Sunrise Energy',
    subtitle: 'Upbeat indie pop & feel-good',
    query: 'upbeat indie pop feel good morning hits',
    gradient: 'linear-gradient(135deg, #7a3412 0%, #d97706 100%)',
    accentHex: '#e06b2b',
    category: 'moods',
  },
  {
    id: 'mix-arabic',
    title: 'Arabic Acoustics',
    subtitle: 'Oud, Fairouz & mellow Levant',
    query: 'arabic chill oud acoustic relaxing music',
    gradient: 'linear-gradient(135deg, #0e4a3d 0%, #1f8a6e 100%)',
    accentHex: '#2a9d63',
    category: 'genres',
  },
  {
    id: 'mix-jazz',
    title: 'Rainy Café Jazz',
    subtitle: 'Smooth saxophone & Rhodes',
    query: 'rainy night smooth jazz cafe piano',
    gradient: 'linear-gradient(135deg, #2f2546 0%, #5a4887 100%)',
    accentHex: '#6356d9',
    category: 'genres',
  },
  {
    id: 'mix-hits',
    title: "Today's Global Hits",
    subtitle: 'Fresh chart-toppers right now',
    query: 'top global pop hits official audio 2026',
    gradient: 'linear-gradient(135deg, #6b1d45 0%, #c93b82 100%)',
    accentHex: '#d94892',
    category: 'new_releases',
  },
  {
    id: 'mix-drive',
    title: 'Late Night Drive',
    subtitle: 'Synthwave & atmospheric R&B',
    query: 'late night drive synthwave chill r&b',
    gradient: 'linear-gradient(135deg, #162447 0%, #1f4068 100%)',
    accentHex: '#3474d4',
    category: 'for_you',
  },
  {
    id: 'mix-nasheed',
    title: 'Peaceful Reflections',
    subtitle: 'Calm vocal & gentle acoustics',
    query: 'peaceful calming acoustic instrumental reflections',
    gradient: 'linear-gradient(135deg, #1f3b2c 0%, #3d6b52 100%)',
    accentHex: '#2a9d63',
    category: 'new_releases',
  },
];

export function MusicHubView() {
  const { showToast } = useSpace();
  const { openAppearanceStudio, settings: appSettings } = useAppearance();
  const {
    activeRoom,
    playback,
    queue,
    currentSec,
    durationSec,
    handlePlayPause,
    handleSkipNext,
    handleSkipPrev,
    handleSeekCommit,
    handleAddToQueue,
  } = useMusicRoom();
  const {
    remix,
    remixActive,
    setRemixModalOpen,
    localTracks,
    activeLocalTrack,
    localIsPlaying,
    localCurrentSec,
    localDurationSec,
    localVolume,
    setLocalVolume,
    importLocalAudioFiles,
    toggleLocalPlayPause,
    seekLocalTrack,
    playHubTrack,
    standaloneTrack,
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
  const [exploreFilter, setExploreFilter] = useState<ExploreFilter>('for_you');
  const [libraryView, setLibraryView] = useState<LibraryDetailView>('overview');

  // Search state (real YouTube search endpoint)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchResults, setSearchResults] = useState<HubTrack[]>([]);
  const [searchLabel, setSearchLabel] = useState<string | null>(null);

  // New playlist & import link inline controls
  const [newPlaylistOpen, setNewPlaylistOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [importLinkOpen, setImportLinkOpen] = useState(false);
  const [importLinkValue, setImportLinkValue] = useState('');
  const [sleepMenuOpen, setSleepMenuOpen] = useState(false);

  const localAudioInputRef = useRef<HTMLInputElement | null>(null);

  // Run live YouTube search via existing /api/music/youtube/search backend
  const runLiveSearch = async (query: string, label?: string, autoPlayFirst = false) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearchBusy(true);
    setSearchLabel(label || `Results for “${trimmed}”`);
    try {
      const res = await fetch(`/api/music/youtube/search?q=${encodeURIComponent(trimmed)}`);
      const data = (await res.json()) as {
        items?: Array<{
          videoId: string;
          title: string;
          channelTitle?: string;
          thumbnail?: string;
          durationSec?: number;
        }>;
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.items)) {
        showToast(data.error || 'Could not search YouTube right now');
        setSearchResults([]);
        return;
      }
      const mapped: HubTrack[] = data.items.map((item) => ({
        id: `yt_${item.videoId}`,
        videoId: item.videoId,
        title: item.title,
        artist: item.channelTitle || 'YouTube Music',
        thumbnail: item.thumbnail || '',
        durationSec: item.durationSec || 0,
      }));
      setSearchResults(mapped);
      if (autoPlayFirst && mapped.length > 0) {
        playHubTrack(mapped[0]);
      }
    } catch {
      showToast('Search unavailable — try uploading local audio or joining a Music Room');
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

  const handleImportLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseExternalPlaylistLink(importLinkValue);
    if (parsed.provider === 'unknown') {
      showToast('Paste a valid YouTube Music or Spotify playlist link');
      return;
    }
    const label =
      parsed.provider === 'youtube'
        ? `YouTube Playlist ${parsed.listId ? `(${parsed.listId.slice(0, 8)})` : ''}`
        : `Spotify Mix ${parsed.listId ? `(${parsed.listId.slice(0, 8)})` : ''}`;
    createPlaylist(label.trim(), `Imported from ${parsed.provider}`, [], importLinkValue.trim());
    setImportLinkValue('');
    setImportLinkOpen(false);
  };

  // Unified Now Playing model for the right-hand OpenTune deck
  const nowPlaying = useMemo(() => {
    if (activeLocalTrack) {
      return {
        mode: 'local' as const,
        track: activeLocalTrack,
        isPlaying: localIsPlaying,
        current: localCurrentSec,
        duration: localDurationSec,
        qualityBadge: 'Local · Full DSP',
      };
    }
    if (playback.videoId) {
      return {
        mode: 'room' as const,
        track: {
          id: `yt_${playback.videoId}`,
          videoId: playback.videoId,
          title: playback.title || 'Synchronized Track',
          artist: playback.channelTitle || activeRoom?.name || 'Listen Together',
          thumbnail: playback.thumbnail || '',
          durationSec: durationSec || playback.durationSec || 0,
        } satisfies HubTrack,
        isPlaying: playback.status === 'playing',
        current: currentSec,
        duration: durationSec || playback.durationSec || 0,
        qualityBadge: activeRoom ? `Synced · ${activeRoom.name}` : 'YouTube Audio',
      };
    }
    if (standaloneTrack) {
      return {
        mode: 'standalone' as const,
        track: standaloneTrack,
        isPlaying: false,
        current: 0,
        duration: standaloneTrack.durationSec,
        qualityBadge: 'YouTube Preview',
      };
    }
    return null;
  }, [
    activeLocalTrack,
    localIsPlaying,
    localCurrentSec,
    localDurationSec,
    playback,
    activeRoom,
    currentSec,
    durationSec,
    standaloneTrack,
  ]);

  const filteredExploreMixes = useMemo(() => {
    if (exploreFilter === 'for_you') return DISCOVERY_MIXES;
    return DISCOVERY_MIXES.filter((m) => m.category === exploreFilter);
  }, [exploreFilter]);

  const handleDeckPlayPause = () => {
    if (!nowPlaying) return;
    if (nowPlaying.mode === 'local') {
      toggleLocalPlayPause();
    } else if (nowPlaying.mode === 'room') {
      handlePlayPause();
    } else {
      setHubTab('together');
      showToast('Open Listen Together to start synchronized YouTube playback');
    }
  };

  const handleDeckSeek = (sec: number) => {
    if (!nowPlaying) return;
    if (nowPlaying.mode === 'local') seekLocalTrack(sec);
    else if (nowPlaying.mode === 'room') handleSeekCommit(sec);
  };

  return (
    <div data-testid="music-hub-view" className="space-y-4">
      {/* Top OpenTune Music Header & Sub-Navigation */}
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
                onClick={() => setHubTab(id)}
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

        {/* Search + Studio Shortcuts */}
        <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 sm:w-64 min-w-[180px]">
            <Search
              className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--mut)' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search songs, artists…"
              aria-label="Search music"
              className="w-full pl-9 pr-3 py-2 rounded-full text-xs font-semibold border"
              style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
          </form>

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

      {/* Listen Together mounts the existing full synchronized MusicRoomView untouched */}
      {hubTab === 'together' ? (
        <MusicRoomView />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[1.55fr_1fr] gap-4 items-start">
          {/* LEFT PANE: OpenTune Browse / Explore / Library */}
          <div className="space-y-4 min-w-0">
            {/* Live Search Results Strip (when active) */}
            {(searchBusy || searchResults.length > 0) && (
              <section className="surface-card p-4 sm:p-5 space-y-3">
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
                    {searchResults.slice(0, 8).map((track) => {
                      const liked = isLiked(track.id);
                      return (
                        <div key={track.id} className="py-2.5 flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => playHubTrack(track)}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left group"
                          >
                            <div
                              className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border grid place-items-center"
                              style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                            >
                              {track.thumbnail ? (
                                <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                              ) : (
                                <Music2 className="w-5 h-5" style={{ color: 'var(--acc)' }} />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold truncate group-hover:underline">{track.title}</p>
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
                                    source: 'youtube',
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
                              onClick={() => playHubTrack(track)}
                              aria-label={`Play ${track.title}`}
                              className="w-8 h-8 rounded-full grid place-items-center"
                              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                            >
                              <Play className="w-3.5 h-3.5 translate-x-[0.5px]" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* HOME TAB */}
            {hubTab === 'home' && (
              <>
                {/* Speed Dial 3x3 Grid */}
                <section className="surface-card p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--acc)' }}>
                        Instant launch
                      </p>
                      <h3 className="text-lg font-extrabold">Speed dial</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => localAudioInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold border"
                      style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--acc)' }}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Load local audio (Full DSP)</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                    {DISCOVERY_MIXES.slice(0, 9).map((mix) => (
                      <button
                        key={mix.id}
                        type="button"
                        onClick={() => void runLiveSearch(mix.query, mix.title, true)}
                        className="group relative aspect-[16/10] sm:aspect-square rounded-2xl overflow-hidden p-3 text-left flex flex-col justify-between border transition-transform hover:scale-[1.02]"
                        style={{
                          background: mix.gradient,
                          borderColor: 'rgba(255,255,255,0.18)',
                        }}
                      >
                        <span className="w-8 h-8 rounded-full bg-black/30 backdrop-blur-xs grid place-items-center text-white">
                          <Play className="w-3.5 h-3.5 translate-x-[0.5px]" />
                        </span>
                        <div className="text-white [text-shadow:0_1px_8px_rgba(0,0,0,0.45)]">
                          <p className="text-xs sm:text-sm font-extrabold leading-tight line-clamp-1">
                            {mix.title}
                          </p>
                          <p className="text-[10px] sm:text-[11px] opacity-85 line-clamp-1 mt-0.5">
                            {mix.subtitle}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>

                {/* Listen Again (Real History) & Quick Picks */}
                <section className="surface-card p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-extrabold">
                      {library.history.length > 0 ? 'Listen again' : 'Quick picks'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setHubTab('explore')}
                      className="text-xs font-extrabold px-3 py-1 rounded-full border"
                      style={{ borderColor: 'var(--line)', color: 'var(--acc)' }}
                    >
                      Explore all
                    </button>
                  </div>

                  {library.history.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {library.history.slice(0, 6).map((track) => (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => playHubTrack(track)}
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
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {DISCOVERY_MIXES.slice(0, 4).map((mix) => (
                        <button
                          key={mix.id}
                          type="button"
                          onClick={() => void runLiveSearch(mix.query, mix.title)}
                          className="flex items-center gap-3 p-3 rounded-2xl border text-left transition-colors hover:bg-[var(--soft)]"
                          style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                        >
                          <span
                            className="w-11 h-11 rounded-xl shrink-0 grid place-items-center text-white"
                            style={{ background: mix.gradient }}
                          >
                            <Music2 className="w-5 h-5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold truncate">{mix.title}</p>
                            <p className="text-xs truncate" style={{ color: 'var(--mut)' }}>
                              {mix.subtitle}
                            </p>
                          </div>
                          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--mut)' }} />
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}

            {/* EXPLORE TAB */}
            {hubTab === 'explore' && (
              <section className="surface-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-extrabold">Explore</h3>
                    <p className="text-xs" style={{ color: 'var(--mut)' }}>
                      Tap any mood, genre, or release card to fetch live playable songs
                    </p>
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

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {filteredExploreMixes.map((mix) => (
                    <button
                      key={mix.id}
                      type="button"
                      onClick={() => void runLiveSearch(mix.query, mix.title)}
                      className="rounded-2xl p-4 text-left border flex flex-col justify-between min-h-[124px] transition-transform hover:scale-[1.015]"
                      style={{
                        background: mix.gradient,
                        borderColor: 'rgba(255,255,255,0.20)',
                      }}
                    >
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-black/30 text-white w-fit">
                        {mix.category.replace('_', ' ')}
                      </span>
                      <div className="text-white [text-shadow:0_1px_10px_rgba(0,0,0,0.45)]">
                        <p className="text-base font-extrabold">{mix.title}</p>
                        <p className="text-xs opacity-90 mt-0.5">{mix.subtitle}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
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
                        {stats.topSong ? stats.topSong.track.title : 'Start playing music'}
                      </p>
                      <p className="text-xs truncate" style={{ color: 'var(--mut)' }}>
                        {stats.topSong
                          ? `${stats.topSong.track.artist} · ${stats.topSong.plays} play${stats.topSong.plays > 1 ? 's' : ''}`
                          : 'Your most-played track appears here automatically'}
                      </p>
                    </div>
                  </div>

                  {/* Quick Library Action Tiles */}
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
                      onClick={() => {
                        setLibraryView('local');
                        if (localTracks.length === 0) localAudioInputRef.current?.click();
                      }}
                      className="p-3 rounded-2xl border text-left space-y-1.5 transition-colors"
                      style={{
                        background: libraryView === 'local' ? 'var(--soft)' : 'var(--hero)',
                        borderColor: libraryView === 'local' ? 'var(--acc)' : 'var(--line)',
                      }}
                    >
                      <HardDrive className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                      <p className="text-xs font-extrabold">On device</p>
                      <p className="text-[11px] tabular-nums" style={{ color: 'var(--mut)' }}>
                        {localTracks.length} local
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
                      onClick={() => void runLiveSearch('live chill radio beats non stop', 'Chill Radio', true)}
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

                {/* Active Library Detail Drawer (Liked / Local / Replay) */}
                {libraryView !== 'overview' && (
                  <section className="surface-card p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-base font-extrabold capitalize">
                        {libraryView === 'local'
                          ? 'On this device (Full Web Audio DSP)'
                          : libraryView === 'liked'
                            ? 'Liked songs'
                            : 'Replay history'}
                      </h4>
                      <div className="flex items-center gap-2">
                        {libraryView === 'local' && (
                          <button
                            type="button"
                            onClick={() => localAudioInputRef.current?.click()}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-extrabold"
                            style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>Add files</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setLibraryView('overview')}
                          className="text-xs font-bold px-2.5 py-1 rounded-full border"
                          style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
                        >
                          Done
                        </button>
                      </div>
                    </div>

                    {(() => {
                      const items =
                        libraryView === 'liked'
                          ? library.likedTracks
                          : libraryView === 'local'
                            ? localTracks
                            : library.history;
                      if (items.length === 0) {
                        return (
                          <p className="text-xs py-3" style={{ color: 'var(--mut)' }}>
                            {libraryView === 'local'
                              ? 'Upload MP3, WAV, M4A, or OGG files from your device to play them with live Reverb, Bass Boost, 8D, and 3D spatial sound.'
                              : 'Nothing here yet — play or like tracks to build your collection.'}
                          </p>
                        );
                      }
                      return (
                        <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                          {items.map((track) => (
                            <div key={track.id} className="py-2.5 flex items-center justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => playHubTrack(track)}
                                className="flex items-center gap-3 min-w-0 flex-1 text-left"
                              >
                                <div
                                  className="w-10 h-10 rounded-xl grid place-items-center shrink-0 overflow-hidden border"
                                  style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                                >
                                  {track.thumbnail ? (
                                    <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                                  ) : (
                                    <Music2 className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-sm font-bold truncate">{track.title}</p>
                                  <p className="text-xs truncate" style={{ color: 'var(--mut)' }}>
                                    {track.artist}
                                  </p>
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => playHubTrack(track)}
                                aria-label={`Play ${track.title}`}
                                className="w-8 h-8 rounded-full grid place-items-center shrink-0"
                                style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                              >
                                <Play className="w-3.5 h-3.5 translate-x-[0.5px]" />
                              </button>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </section>
                )}

                {/* Playlists Section */}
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
                        <span>Import playlist</span>
                      </button>
                    </div>
                  </div>

                  {newPlaylistOpen && (
                    <form
                      onSubmit={handleCreatePlaylistSubmit}
                      className="flex flex-wrap sm:flex-nowrap gap-2 p-3 rounded-2xl border"
                      style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                    >
                      <input
                        type="text"
                        data-testid="new-playlist-name-input"
                        value={newPlaylistName}
                        onChange={(e) => setNewPlaylistName(e.target.value)}
                        placeholder="Playlist name (e.g. Road Trip Together)"
                        className="flex-1 min-w-0 px-3.5 py-2 rounded-full text-xs font-semibold border"
                        style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                      />
                      <button
                        type="submit"
                        data-testid="new-playlist-submit-btn"
                        className="px-4 py-2 rounded-full text-xs font-extrabold shrink-0"
                        style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                      >
                        Create
                      </button>
                    </form>
                  )}

                  {importLinkOpen && (
                    <form
                      onSubmit={handleImportLinkSubmit}
                      className="flex flex-wrap sm:flex-nowrap gap-2 p-3 rounded-2xl border"
                      style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                    >
                      <input
                        type="url"
                        value={importLinkValue}
                        onChange={(e) => setImportLinkValue(e.target.value)}
                        placeholder="Paste YouTube Music or Spotify playlist URL..."
                        className="flex-1 min-w-0 px-3.5 py-2 rounded-full text-xs font-semibold border"
                        style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-full text-xs font-extrabold shrink-0"
                        style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                      >
                        Import
                      </button>
                    </form>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {library.playlists.length === 0 ? (
                      <p className="text-xs col-span-full py-2" style={{ color: 'var(--mut)' }}>
                        Create a custom playlist or import a YouTube Music / Spotify link to organize your shared soundtracks.
                      </p>
                    ) : (
                      library.playlists.map((pl) => (
                        <div
                          key={pl.id}
                          className="p-3.5 rounded-2xl border flex items-center justify-between gap-3"
                          style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className="w-10 h-10 rounded-xl grid place-items-center shrink-0"
                              style={{ background: 'var(--soft)', color: 'var(--acc)' }}
                            >
                              <ListMusic className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-extrabold truncate">{pl.name}</p>
                              <p className="text-xs truncate" style={{ color: 'var(--mut)' }}>
                                {pl.tracks.length} tracks{pl.description ? ` · ${pl.description}` : ''}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => deletePlaylist(pl.id)}
                            aria-label={`Delete playlist ${pl.name}`}
                            className="w-8 h-8 rounded-full grid place-items-center shrink-0 border"
                            style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            )}
          </div>

          {/* RIGHT PANE: OpenTune Persistent Split-Pane Now Playing Deck */}
          <aside
            data-testid="music-now-playing-deck"
            className="surface-card p-4 sm:p-5 space-y-3.5 xl:sticky xl:top-5 overflow-hidden relative"
            style={
              appSettings.colorFromArtwork && nowPlaying
                ? {
                    backgroundImage:
                      'linear-gradient(165deg, var(--soft) 0%, var(--card) 58%, var(--hero) 100%)',
                  }
                : undefined
            }
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="px-3 py-1 rounded-full text-[11px] font-extrabold border"
                style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--acc)' }}
              >
                {nowPlaying ? nowPlaying.qualityBadge : 'Now Playing'}
              </span>

              <div className="relative">
                <button
                  type="button"
                  data-testid="sleep-timer-btn"
                  onClick={() => setSleepMenuOpen((v) => !v)}
                  aria-label="Sleep timer"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border"
                  style={{
                    background: sleepTimerSecLeft > 0 ? 'var(--soft)' : 'var(--hero)',
                    borderColor: sleepTimerSecLeft > 0 ? 'var(--acc)' : 'var(--line)',
                    color: sleepTimerSecLeft > 0 ? 'var(--acc)' : 'var(--mut)',
                  }}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span className="tabular-nums">
                    {sleepTimerSecLeft > 0 ? formatSleepTimer(sleepTimerSecLeft) : 'Sleep'}
                  </span>
                </button>
                {sleepMenuOpen && (
                  <div
                    className="glass-popover absolute right-0 top-9 w-40 rounded-2xl p-1.5 z-30 space-y-0.5"
                    style={{ color: 'var(--ink)' }}
                  >
                    {[0, 15, 30, 45, 60].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => {
                          setSleepTimerMinutes(mins);
                          setSleepMenuOpen(false);
                        }}
                        className="w-full text-left px-3 py-1.5 rounded-xl text-xs font-bold hover:bg-[var(--soft)]"
                      >
                        {mins === 0 ? 'Turn off' : `${mins} minutes`}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Artwork Box */}
            <div
              className="aspect-square w-full max-w-[188px] mx-auto rounded-[22px] overflow-hidden border grid place-items-center shadow-lg"
              style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
            >
              {nowPlaying?.track.thumbnail ? (
                <img
                  src={nowPlaying.track.thumbnail}
                  alt={nowPlaying.track.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-center p-4">
                  <div
                    className="w-16 h-16 rounded-full grid place-items-center"
                    style={{ background: 'var(--soft)', color: 'var(--acc)' }}
                  >
                    <Disc3 className={`w-8 h-8 ${nowPlaying?.isPlaying ? 'animate-spin' : ''}`} />
                  </div>
                  <p className="text-[11px] font-bold leading-snug" style={{ color: 'var(--mut)' }}>
                    {nowPlaying ? 'Local Web Audio DSP active' : 'Pick a mix or load audio'}
                  </p>
                </div>
              )}
            </div>

            {/* Title, Artist & Like */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-lg font-extrabold leading-tight truncate">
                  {nowPlaying ? nowPlaying.track.title : 'Nothing playing yet'}
                </h3>
                <p className="text-xs sm:text-sm truncate mt-0.5" style={{ color: 'var(--mut)' }}>
                  {nowPlaying ? nowPlaying.track.artist : 'Choose a Speed dial tile or upload audio'}
                </p>
              </div>
              {nowPlaying && (
                <button
                  type="button"
                  onClick={() => toggleLike(nowPlaying.track)}
                  aria-label={isLiked(nowPlaying.track.id) ? 'Remove from Liked' : 'Add to Liked'}
                  className="w-10 h-10 rounded-full grid place-items-center border shrink-0"
                  style={{
                    background: isLiked(nowPlaying.track.id) ? 'var(--soft)' : 'var(--hero)',
                    borderColor: 'var(--line)',
                    color: isLiked(nowPlaying.track.id) ? 'var(--acc)' : 'var(--mut)',
                  }}
                >
                  <Heart
                    className="w-4 h-4"
                    fill={isLiked(nowPlaying.track.id) ? 'currentColor' : 'none'}
                  />
                </button>
              )}
            </div>

            {/* Scrubber */}
            <div className="space-y-1.5">
              <input
                type="range"
                min={0}
                max={Math.max(1, Math.floor(nowPlaying?.duration || 100))}
                value={Math.min(
                  Math.max(1, Math.floor(nowPlaying?.duration || 100)),
                  Math.floor(nowPlaying?.current || 0)
                )}
                disabled={!nowPlaying || nowPlaying.mode === 'standalone'}
                onChange={(e) => handleDeckSeek(Number(e.target.value))}
                aria-label="Seek track position"
                className="w-full accent-[var(--acc)] disabled:opacity-45"
              />
              <div className="flex items-center justify-between text-[11px] font-bold tabular-nums" style={{ color: 'var(--mut)' }}>
                <span>{formatDuration(nowPlaying?.current || 0)}</span>
                <span>{formatDuration(nowPlaying?.duration || 0)}</span>
              </div>
            </div>

            {/* Main Transport Controls */}
            <div className="flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={handleSkipPrev}
                disabled={!activeRoom}
                aria-label="Previous track"
                className="w-11 h-11 rounded-full grid place-items-center border disabled:opacity-40"
                style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                <SkipBack className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={handleDeckPlayPause}
                disabled={!nowPlaying}
                aria-label={nowPlaying?.isPlaying ? 'Pause' : 'Play'}
                className="w-14 h-14 rounded-full grid place-items-center shadow-lg transition-transform active:scale-95 disabled:opacity-45"
                style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
              >
                {nowPlaying?.isPlaying ? (
                  <Pause className="w-6 h-6" />
                ) : (
                  <Play className="w-6 h-6 translate-x-[1px]" />
                )}
              </button>

              <button
                type="button"
                onClick={handleSkipNext}
                disabled={!activeRoom}
                aria-label="Next track"
                className="w-11 h-11 rounded-full grid place-items-center border disabled:opacity-40"
                style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                <SkipForward className="w-5 h-5" />
              </button>
            </div>

            {/* Volume + Remix DSP Bar */}
            <div className="pt-3 border-t space-y-3" style={{ borderColor: 'var(--line)' }}>
              <div className="flex items-center gap-2.5">
                <Volume2 className="w-4 h-4 shrink-0" style={{ color: 'var(--mut)' }} />
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={localVolume}
                  onChange={(e) => setLocalVolume(Number(e.target.value))}
                  aria-label="Player volume"
                  className="flex-1 accent-[var(--acc)]"
                />
                <span className="text-xs font-bold tabular-nums w-8 text-right" style={{ color: 'var(--mut)' }}>
                  {localVolume}%
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="deck-open-remix-btn"
                  onClick={() => setRemixModalOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl text-xs font-extrabold border"
                  style={{
                    background: remixActive ? 'var(--acc)' : 'var(--soft)',
                    color: remixActive ? 'var(--acc-ink)' : 'var(--acc)',
                    borderColor: remixActive ? 'var(--acc)' : 'var(--line)',
                  }}
                >
                  <AudioLines className="w-3.5 h-3.5" />
                  <span className="truncate">{remixActive ? describeActiveRemix(remix) : 'Remix DSP'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHubTab('together')}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl text-xs font-extrabold border"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Queue ({queue.length})</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Hidden local audio uploader */}
      <input
        ref={localAudioInputRef}
        type="file"
        accept="audio/*"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) importLocalAudioFiles(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}
