import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { useSpace } from './SpaceContext';
import { useMusicRoom } from './MusicRoomContext';
import { useAppearance } from './AppearanceContext';
import {
  DEFAULT_REMIX_SETTINGS,
  applyRemixPreset,
  clampBassBoost,
  clampRemixPitch,
  clampRemixSpeed,
  computeLinkedPitchSemitones,
  computeLinkedSpeedFromPitch,
  isRemixActive,
  type EightDSpeedId,
  type RemixPresetId,
  type RemixSettings,
  type ReverbRoomId,
  type ThreeDSoundId,
} from '../utils/audioRemixLogic';
import { audioRemixEngine } from '../utils/audioRemixEngine';
import {
  INITIAL_MUSIC_LIBRARY_STATE,
  addListeningSeconds,
  addTrackToPlaylist,
  createUserPlaylist,
  deleteUserPlaylist,
  getListeningStats,
  isTrackLiked,
  recordTrackPlay,
  toggleLikedTrack,
  type HubTrack,
  type MusicLibraryState,
} from '../utils/musicLibraryLogic';

const REMIX_STORAGE_KEY = 'ss-audio-remix-v1';
const LIBRARY_STORAGE_PREFIX = 'ss-music-lib-v1:';
const MUSIC_ONLY_STORAGE_KEY = 'ss-music-only-v1';

export type StandaloneControlCommand =
  | { type: 'play'; seq: number }
  | { type: 'pause'; seq: number }
  | { type: 'toggle'; seq: number }
  | { type: 'seek'; sec: number; seq: number };

interface AudioRemixContextValue {
  // Remix DSP state
  remix: RemixSettings;
  remixActive: boolean;
  remixModalOpen: boolean;
  setRemixModalOpen: (open: boolean) => void;
  selectPreset: (presetId: RemixPresetId) => void;
  setSpeed: (speed: number) => void;
  setPitch: (semitones: number) => void;
  setLinkPitchToSpeed: (linked: boolean) => void;
  setReverb: (room: ReverbRoomId) => void;
  setBassBoost: (percent: number) => void;
  setEightD: (mode: EightDSpeedId) => void;
  setThreeD: (mode: ThreeDSoundId) => void;
  resetRemix: () => void;

  // Local / Direct Audio DSP Player state
  localTracks: HubTrack[];
  activeLocalTrack: HubTrack | null;
  localIsPlaying: boolean;
  localCurrentSec: number;
  localDurationSec: number;
  localVolume: number; // 0..100
  setLocalVolume: (vol: number) => void;
  importLocalAudioFiles: (files: FileList | File[]) => void;
  playLocalTrack: (track: HubTrack) => void;
  toggleLocalPlayPause: () => void;
  seekLocalTrack: (sec: number) => void;
  stopLocalTrack: () => void;

  // Unified Hub Playback helper (plays local directly with full Web Audio DSP, or YouTube via room/standalone)
  playHubTrack: (track: HubTrack) => void;
  standaloneTrack: HubTrack | null;
  setStandaloneTrack: (track: HubTrack | null) => void;
  standaloneQueue: HubTrack[];
  setStandaloneQueue: (tracks: HubTrack[]) => void;
  standaloneIsPlaying: boolean;
  setStandaloneIsPlaying: (playing: boolean) => void;
  standaloneCurrentSec: number;
  setStandaloneCurrentSec: (sec: number) => void;
  standaloneDurationSec: number;
  setStandaloneDurationSec: (sec: number) => void;
  standaloneCommand: StandaloneControlCommand | null;
  dispatchStandaloneCommand: (cmd: { type: 'play' | 'pause' | 'toggle' | 'seek'; sec?: number }) => void;
  playStandaloneNext: () => void;
  playStandalonePrev: () => void;

  // Music Only (audio-focused overlay) & Floating Window visibility
  musicOnly: boolean;
  setMusicOnly: (v: boolean) => void;
  toggleMusicOnly: () => void;
  floatingHidden: boolean;
  setFloatingHidden: (v: boolean) => void;
  floatingEdge: 'left' | 'right' | 'bottom';
  setFloatingEdge: (edge: 'left' | 'right' | 'bottom') => void;

  // Library, Likes, Playlists, Listening Stats
  library: MusicLibraryState;
  stats: ReturnType<typeof getListeningStats>;
  isLiked: (trackId: string) => boolean;
  toggleLike: (track: HubTrack) => void;
  createPlaylist: (name: string, description?: string, tracks?: HubTrack[], sourceUrl?: string) => void;
  addToPlaylist: (playlistId: string, track: HubTrack) => void;
  deletePlaylist: (playlistId: string) => void;
  recordStandaloneSeconds: (seconds: number) => void;

  // Sleep Timer & Expanded Player Drawer
  sleepTimerSecLeft: number;
  setSleepTimerMinutes: (minutes: number) => void;
  expandedPlayerOpen: boolean;
  setExpandedPlayerOpen: (open: boolean) => void;
}

const AudioRemixContext = createContext<AudioRemixContextValue | null>(null);

function loadStoredLibrary(uid: string | undefined): MusicLibraryState {
  try {
    const raw = localStorage.getItem(`${LIBRARY_STORAGE_PREFIX}${uid || 'guest'}`);
    if (!raw) return { ...INITIAL_MUSIC_LIBRARY_STATE };
    const parsed = JSON.parse(raw) as Partial<MusicLibraryState>;
    return {
      likedTracks: Array.isArray(parsed.likedTracks) ? parsed.likedTracks : [],
      history: Array.isArray(parsed.history) ? parsed.history : [],
      playCounts: parsed.playCounts && typeof parsed.playCounts === 'object' ? parsed.playCounts : {},
      playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
      totalSecondsListened: Number(parsed.totalSecondsListened) || 0,
      memberSinceIso: parsed.memberSinceIso || INITIAL_MUSIC_LIBRARY_STATE.memberSinceIso,
    };
  } catch {
    return { ...INITIAL_MUSIC_LIBRARY_STATE };
  }
}

export function AudioRemixProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { showToast } = useSpace();
  const { activeRoom, playback, handlePlayNow, handlePlayPause } = useMusicRoom();
  const { setArtworkColorHex, extractColorFromImageUrl, haptic } = useAppearance();

  const [remix, setRemix] = useState<RemixSettings>(() => {
    try {
      const raw = localStorage.getItem(REMIX_STORAGE_KEY);
      if (raw) return { ...DEFAULT_REMIX_SETTINGS, ...JSON.parse(raw) };
    } catch {
      // Ignore
    }
    return { ...DEFAULT_REMIX_SETTINGS };
  });

  const [remixModalOpen, setRemixModalOpen] = useState(false);
  const [expandedPlayerOpen, setExpandedPlayerOpen] = useState(false);

  // Local HTML5 audio element state (full Web Audio API DSP)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [localTracks, setLocalTracks] = useState<HubTrack[]>([]);
  const [activeLocalTrack, setActiveLocalTrack] = useState<HubTrack | null>(null);
  const [localIsPlaying, setLocalIsPlaying] = useState(false);
  const [localCurrentSec, setLocalCurrentSec] = useState(0);
  const [localDurationSec, setLocalDurationSec] = useState(0);
  const [localVolume, setLocalVolumeState] = useState(85);
  const [standaloneTrack, setStandaloneTrack] = useState<HubTrack | null>(null);
  const [standaloneQueue, setStandaloneQueue] = useState<HubTrack[]>([]);
  const [standaloneIsPlaying, setStandaloneIsPlaying] = useState(false);
  const [standaloneCurrentSec, setStandaloneCurrentSec] = useState(0);
  const [standaloneDurationSec, setStandaloneDurationSec] = useState(0);
  const [standaloneCommand, setStandaloneCommand] = useState<StandaloneControlCommand | null>(null);
  const commandSeqRef = useRef(0);

  const [musicOnly, setMusicOnlyState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MUSIC_ONLY_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [floatingHidden, setFloatingHidden] = useState(false);
  const [floatingEdge, setFloatingEdge] = useState<'left' | 'right' | 'bottom'>('right');

  // Library & stats
  const [library, setLibrary] = useState<MusicLibraryState>(() => loadStoredLibrary(user?.uid));

  // Sleep timer
  const [sleepTimerSecLeft, setSleepTimerSecLeft] = useState(0);

  const setMusicOnly = useCallback((next: boolean) => {
    setMusicOnlyState(next);
    try {
      localStorage.setItem(MUSIC_ONLY_STORAGE_KEY, String(next));
    } catch {
      // Ignore
    }
  }, []);

  const toggleMusicOnly = useCallback(() => {
    setMusicOnlyState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MUSIC_ONLY_STORAGE_KEY, String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const dispatchStandaloneCommand = useCallback(
    (cmd: { type: 'play' | 'pause' | 'toggle' | 'seek'; sec?: number }) => {
      commandSeqRef.current += 1;
      if (cmd.type === 'seek') {
        setStandaloneCommand({ type: 'seek', sec: cmd.sec ?? 0, seq: commandSeqRef.current });
      } else {
        setStandaloneCommand({ type: cmd.type, seq: commandSeqRef.current });
      }
    },
    []
  );

  // Reload library per user
  useEffect(() => {
    setLibrary(loadStoredLibrary(user?.uid));
  }, [user?.uid]);

  // Persist remix settings & apply live to DSP engine
  useEffect(() => {
    try {
      localStorage.setItem(REMIX_STORAGE_KEY, JSON.stringify(remix));
    } catch {
      // Ignore
    }
    audioRemixEngine.applySettings(remix);
  }, [remix]);

  // Persist library
  useEffect(() => {
    try {
      localStorage.setItem(`${LIBRARY_STORAGE_PREFIX}${user?.uid || 'guest'}`, JSON.stringify(library));
    } catch {
      // Ignore
    }
  }, [library, user?.uid]);

  // Create persistent hidden HTMLAudioElement once for local tracks / direct streams
  useEffect(() => {
    const el = new Audio();
    el.crossOrigin = 'anonymous';
    el.preload = 'metadata';
    audioRef.current = el;

    const onTimeUpdate = () => {
      setLocalCurrentSec(el.currentTime || 0);
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setLocalDurationSec(el.duration);
      }
    };
    const onPlay = () => setLocalIsPlaying(true);
    const onPause = () => setLocalIsPlaying(false);
    const onEnded = () => setLocalIsPlaying(false);

    el.addEventListener('timeupdate', onTimeUpdate);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    el.addEventListener('ended', onEnded);

    return () => {
      el.pause();
      el.removeEventListener('timeupdate', onTimeUpdate);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('ended', onEnded);
    };
  }, []);

  // Track real listening time every 5 seconds while either local audio or YouTube room is playing
  useEffect(() => {
    const isAnythingPlaying = localIsPlaying || playback.status === 'playing';
    if (!isAnythingPlaying) return;
    const iv = window.setInterval(() => {
      setLibrary((prev) => addListeningSeconds(prev, 5));
    }, 5000);
    return () => window.clearInterval(iv);
  }, [localIsPlaying, playback.status]);

  // Sync dynamic artwork color extraction whenever active track changes
  useEffect(() => {
    if (activeLocalTrack?.accentHex) {
      setArtworkColorHex(activeLocalTrack.accentHex);
    } else if (playback.thumbnail) {
      extractColorFromImageUrl(playback.thumbnail);
    } else if (standaloneTrack?.accentHex) {
      setArtworkColorHex(standaloneTrack.accentHex);
    } else if (standaloneTrack?.thumbnail) {
      extractColorFromImageUrl(standaloneTrack.thumbnail);
    }
  }, [activeLocalTrack, playback.thumbnail, standaloneTrack, setArtworkColorHex, extractColorFromImageUrl]);

  // Record MusicRoom playback into listening history automatically
  const lastRecordedVideoRef = useRef<string | null>(null);
  useEffect(() => {
    if (!playback.videoId || playback.videoId === lastRecordedVideoRef.current) return;
    lastRecordedVideoRef.current = playback.videoId;
    const hubTrack: HubTrack = {
      id: `yt_${playback.videoId}`,
      videoId: playback.videoId,
      title: playback.title || 'Untitled track',
      artist: playback.channelTitle || 'YouTube Music',
      thumbnail: playback.thumbnail || '',
      durationSec: playback.durationSec || 0,
    };
    setLibrary((prev) => recordTrackPlay(prev, hubTrack));
  }, [playback.videoId, playback.title, playback.channelTitle, playback.thumbnail, playback.durationSec]);

  // Sleep timer countdown
  useEffect(() => {
    if (sleepTimerSecLeft <= 0) return;
    const iv = window.setInterval(() => {
      setSleepTimerSecLeft((prev) => {
        if (prev <= 1) {
          // Pause playback when sleep timer hits zero
          if (audioRef.current && !audioRef.current.paused) {
            audioRef.current.pause();
          }
          if (playback.status === 'playing') {
            handlePlayPause();
          }
          showToast('Sleep timer finished — music paused');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(iv);
  }, [sleepTimerSecLeft, playback.status, handlePlayPause, showToast]);

  const setSleepTimerMinutes = useCallback(
    (minutes: number) => {
      if (minutes <= 0) {
        setSleepTimerSecLeft(0);
        showToast('Sleep timer turned off');
      } else {
        setSleepTimerSecLeft(minutes * 60);
        showToast(`Sleep timer set for ${minutes} min`);
      }
      haptic('toggle');
    },
    [showToast, haptic]
  );

  // Remix mutators
  const selectPreset = useCallback(
    (presetId: RemixPresetId) => {
      setRemix(applyRemixPreset(presetId));
      haptic('tap');
    },
    [haptic]
  );

  const setSpeed = useCallback((speed: number) => {
    const clamped = clampRemixSpeed(speed);
    setRemix((prev) => ({
      ...prev,
      presetId: 'custom',
      speed: clamped,
      pitchSemitones: prev.linkPitchToSpeed ? computeLinkedPitchSemitones(clamped) : prev.pitchSemitones,
    }));
  }, []);

  const setPitch = useCallback((semitones: number) => {
    const clamped = clampRemixPitch(semitones);
    setRemix((prev) => ({
      ...prev,
      presetId: 'custom',
      pitchSemitones: clamped,
      speed: prev.linkPitchToSpeed ? computeLinkedSpeedFromPitch(clamped) : prev.speed,
    }));
  }, []);

  const setLinkPitchToSpeed = useCallback(
    (linked: boolean) => {
      setRemix((prev) => ({
        ...prev,
        presetId: 'custom',
        linkPitchToSpeed: linked,
        pitchSemitones: linked ? computeLinkedPitchSemitones(prev.speed) : prev.pitchSemitones,
      }));
      haptic('toggle');
    },
    [haptic]
  );

  const setReverb = useCallback(
    (reverb: ReverbRoomId) => {
      setRemix((prev) => ({ ...prev, presetId: 'custom', reverb }));
      haptic('tap');
    },
    [haptic]
  );

  const setBassBoost = useCallback((percent: number) => {
    setRemix((prev) => ({ ...prev, presetId: 'custom', bassBoost: clampBassBoost(percent) }));
  }, []);

  const setEightD = useCallback(
    (eightD: EightDSpeedId) => {
      setRemix((prev) => ({ ...prev, presetId: 'custom', eightD }));
      haptic('tap');
    },
    [haptic]
  );

  const setThreeD = useCallback(
    (threeD: ThreeDSoundId) => {
      setRemix((prev) => ({ ...prev, presetId: 'custom', threeD }));
      haptic('tap');
    },
    [haptic]
  );

  const resetRemix = useCallback(() => {
    setRemix({ ...DEFAULT_REMIX_SETTINGS });
    haptic('heavy');
  }, [haptic]);

  // Local audio helpers
  const setLocalVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(vol)));
    setLocalVolumeState(clamped);
    audioRemixEngine.setVolume(clamped / 100);
  }, []);

  const playLocalTrack = useCallback(
    (track: HubTrack) => {
      const el = audioRef.current;
      if (!el || !track.audioUrl) return;
      audioRemixEngine.attach(el);
      audioRemixEngine.resume();
      audioRemixEngine.setVolume(localVolume / 100);

      if (el.src !== track.audioUrl) {
        el.src = track.audioUrl;
      }
      setActiveLocalTrack(track);
      setStandaloneTrack(null);
      setLibrary((prev) => recordTrackPlay(prev, track));
      audioRemixEngine.applySettings(remix);
      el.play().catch(() => {
        showToast('Tap play to start local audio');
      });
    },
    [localVolume, remix, showToast]
  );

  const toggleLocalPlayPause = useCallback(() => {
    const el = audioRef.current;
    if (!el || !activeLocalTrack) return;
    audioRemixEngine.resume();
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [activeLocalTrack]);

  const seekLocalTrack = useCallback((sec: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, sec);
    setLocalCurrentSec(sec);
  }, []);

  const stopLocalTrack = useCallback(() => {
    const el = audioRef.current;
    if (el) el.pause();
    setActiveLocalTrack(null);
    setLocalIsPlaying(false);
    setLocalCurrentSec(0);
    setLocalDurationSec(0);
  }, []);

  const importLocalAudioFiles = useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files).filter((f) => f.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|webm)$/i.test(f.name));
      if (list.length === 0) {
        showToast('Choose MP3, WAV, M4A, OGG, or FLAC audio files');
        return;
      }
      const created: HubTrack[] = list.map((file, idx) => {
        const blobUrl = URL.createObjectURL(file);
        const cleanTitle = file.name.replace(/\.[^.]+$/, '');
        return {
          id: `local_${Date.now().toString(36)}_${idx}`,
          audioUrl: blobUrl,
          isLocal: true,
          title: cleanTitle,
          artist: 'On this device · Full DSP Remix',
          thumbnail: '',
          durationSec: 0,
          accentHex: '#a84fd4',
          addedAt: Date.now(),
        };
      });
      setLocalTracks((prev) => [...created, ...prev]);
      playLocalTrack(created[0]);
      showToast(`Loaded ${created.length} local track${created.length > 1 ? 's' : ''} with full Remix DSP`);
    },
    [playLocalTrack, showToast]
  );

  const playHubTrack = useCallback(
    (track: HubTrack) => {
      if (track.audioUrl) {
        playLocalTrack(track);
        return;
      }
      // Stop local audio if switching to YouTube track
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
      setActiveLocalTrack(null);
      setLibrary((prev) => recordTrackPlay(prev, track));

      if (track.videoId && activeRoom) {
        handlePlayNow({
          videoId: track.videoId,
          title: track.title,
          channelTitle: track.artist,
          thumbnail: track.thumbnail,
          durationSec: track.durationSec,
          source: 'youtube',
        });
        setStandaloneTrack(null);
        setStandaloneIsPlaying(false);
      } else {
        setStandaloneCurrentSec(0);
        setStandaloneDurationSec(track.durationSec || 0);
        setStandaloneTrack(track);
      }
    },
    [activeRoom, handlePlayNow, playLocalTrack]
  );

  const playStandaloneNext = useCallback(() => {
    if (standaloneQueue.length === 0 || !standaloneTrack) return;
    const idx = standaloneQueue.findIndex((t) => t.videoId === standaloneTrack.videoId);
    const nextIdx = idx >= 0 ? (idx + 1) % standaloneQueue.length : 0;
    const next = standaloneQueue[nextIdx];
    if (next) playHubTrack(next);
  }, [standaloneQueue, standaloneTrack, playHubTrack]);

  const playStandalonePrev = useCallback(() => {
    if (standaloneQueue.length === 0 || !standaloneTrack) return;
    const idx = standaloneQueue.findIndex((t) => t.videoId === standaloneTrack.videoId);
    const prevIdx = idx > 0 ? idx - 1 : Math.max(0, standaloneQueue.length - 1);
    const prev = standaloneQueue[prevIdx];
    if (prev) playHubTrack(prev);
  }, [standaloneQueue, standaloneTrack, playHubTrack]);

  // Library actions
  const isLiked = useCallback((trackId: string) => isTrackLiked(library, trackId), [library]);

  const toggleLike = useCallback(
    (track: HubTrack) => {
      const wasLiked = isTrackLiked(library, track.id);
      setLibrary((prev) => toggleLikedTrack(prev, track));
      showToast(wasLiked ? `Removed “${track.title}” from Liked` : `Added “${track.title}” to Liked`);
      haptic('tap');
    },
    [library, showToast, haptic]
  );

  const createPlaylist = useCallback(
    (name: string, description = '', tracks: HubTrack[] = [], sourceUrl?: string) => {
      if (!name.trim()) return;
      setLibrary((prev) => createUserPlaylist(prev, name, description, tracks, sourceUrl));
      showToast(`Created playlist “${name.trim()}”`);
      haptic('toggle');
    },
    [showToast, haptic]
  );

  const addToPlaylist = useCallback(
    (playlistId: string, track: HubTrack) => {
      setLibrary((prev) => addTrackToPlaylist(prev, playlistId, track));
      showToast(`Added “${track.title}” to playlist`);
      haptic('tap');
    },
    [showToast, haptic]
  );

  const deletePlaylist = useCallback(
    (playlistId: string) => {
      setLibrary((prev) => deleteUserPlaylist(prev, playlistId));
      showToast('Playlist deleted');
    },
    [showToast]
  );

  const recordStandaloneSeconds = useCallback((seconds: number) => {
    if (seconds > 0) {
      setLibrary((prev) => addListeningSeconds(prev, seconds));
    }
  }, []);

  const stats = useMemo(() => getListeningStats(library), [library]);
  const remixActive = useMemo(() => isRemixActive(remix), [remix]);

  return (
    <AudioRemixContext.Provider
      value={{
        remix,
        remixActive,
        remixModalOpen,
        setRemixModalOpen,
        selectPreset,
        setSpeed,
        setPitch,
        setLinkPitchToSpeed,
        setReverb,
        setBassBoost,
        setEightD,
        setThreeD,
        resetRemix,
        localTracks,
        activeLocalTrack,
        localIsPlaying,
        localCurrentSec,
        localDurationSec,
        localVolume,
        setLocalVolume,
        importLocalAudioFiles,
        playLocalTrack,
        toggleLocalPlayPause,
        seekLocalTrack,
        stopLocalTrack,
        playHubTrack,
        standaloneTrack,
        setStandaloneTrack,
        standaloneQueue,
        setStandaloneQueue,
        standaloneIsPlaying,
        setStandaloneIsPlaying,
        standaloneCurrentSec,
        setStandaloneCurrentSec,
        standaloneDurationSec,
        setStandaloneDurationSec,
        standaloneCommand,
        dispatchStandaloneCommand,
        playStandaloneNext,
        playStandalonePrev,
        musicOnly,
        setMusicOnly,
        toggleMusicOnly,
        floatingHidden,
        setFloatingHidden,
        floatingEdge,
        setFloatingEdge,
        library,
        stats,
        isLiked,
        toggleLike,
        createPlaylist,
        addToPlaylist,
        deletePlaylist,
        recordStandaloneSeconds,
        sleepTimerSecLeft,
        setSleepTimerMinutes,
        expandedPlayerOpen,
        setExpandedPlayerOpen,
      }}
    >
      {children}
    </AudioRemixContext.Provider>
  );
}

export function useAudioRemix(): AudioRemixContextValue {
  const ctx = useContext(AudioRemixContext);
  if (!ctx) throw new Error('useAudioRemix must be used inside AudioRemixProvider');
  return ctx;
}
