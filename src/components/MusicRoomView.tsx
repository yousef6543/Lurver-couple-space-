import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Link2,
  ListMusic,
  LogOut,
  Music2,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Trash2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSpace } from '../context/SpaceContext';
import { useMusicRoom } from '../context/MusicRoomContext';
import { formatDuration } from '../utils/musicSyncLogic';
import { YouTubePlayer } from './YouTubePlayer';
import { GoogleIconSvg, YouTubeLibraryBrowser } from './YouTubeLibraryBrowser';

export function MusicRoomView() {
  const { user, isGuest, loading: authLoading, authError, signInWithGoogle, continueAsGuest, logout } = useAuth();
  const { showToast, activePartner } = useSpace();
  const {
    rooms,
    roomsLoading,
    setActiveRoomId,
    activeRoom,
    roomActionBusy,
    roomActionError,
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
    currentSec,
    durationSec,
    handleProgressTick,
    handlePlayPause,
    handleSkipNext,
    handleSkipPrev,
    handleSeekCommit: commitSeek,
    handleUserPlay,
    handleUserPause,
    handleTrackEnded,
    handleAddToQueue,
    handlePlayNow,
    handleQueueMany,
    handlePlayQueueItem,
    handleReorderQueue,
    handleRemoveQueueItem,
  } = useMusicRoom();

  // Create / Join room inputs
  const [newRoomName, setNewRoomName] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [guestNameInput, setGuestNameInput] = useState<string>(activePartner);
  const [guestBusy, setGuestBusy] = useState(false);

  // Local seek scrubbing state
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubValue, setScrubValue] = useState(0);

  const handleGuestStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuestBusy(true);
    try {
      const started = await continueAsGuest(guestNameInput.trim() || activePartner);
      if (started) {
        showToast(`Listening as ${started.displayName} (no account needed)`);
      }
    } finally {
      setGuestBusy(false);
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createRoom(newRoomName);
      setNewRoomName('');
    } catch {
      // Error surfaced via roomActionError
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCodeInput.trim()) return;
    try {
      await joinRoomByCode(joinCodeInput);
      setJoinCodeInput('');
    } catch {
      // Error surfaced via roomActionError
    }
  };

  const handleCopyCode = () => {
    if (!activeRoom?.joinCode) return;
    try {
      void navigator.clipboard.writeText(activeRoom.joinCode);
      showToast(`Copied invite code ${activeRoom.joinCode}`);
    } catch {
      showToast(`Invite code: ${activeRoom.joinCode}`);
    }
  };

  const handleSeekCommit = (targetSec: number) => {
    setIsScrubbing(false);
    commitSeek(targetSec);
  };

  // ---------------------------------------------------------------------------
  // 1. Google Sign-In Gate (Official Google button style + YouTube Library)
  // ---------------------------------------------------------------------------
  if (authLoading) {
    return (
      <div className="surface-card p-8 text-center">
        <p className="text-base font-semibold" style={{ color: 'var(--mut)' }}>
          Checking your Google session…
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="surface-hero p-7 sm:p-10 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider"
              style={{ background: 'var(--soft)', color: 'var(--acc)' }}
            >
              <Music2 className="w-3.5 h-3.5" />
              Real-time synchronized listening
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Open the Shared Music Room
            </h2>
            <p className="text-base" style={{ color: 'var(--mut)' }}>
              Jump straight in without an account or sign in with Google to browse the Music Home screen, search YouTube & YouTube Music, open public playlists, and listen together in real time.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="surface-card p-5 space-y-1">
            <p className="font-bold">Music Home & Playlists</p>
            <p className="text-sm" style={{ color: 'var(--mut)' }}>
              Explore Popular Music, mood mixes, YouTube search, and public YouTube / YouTube Music playlist links immediately.
            </p>
          </div>
          <div className="surface-card p-5 space-y-1">
            <p className="font-bold">Authoritative Playback Sync</p>
            <p className="text-sm" style={{ color: 'var(--mut)' }}>
              Server-timestamped play, pause, seek, and skip commands keep both devices aligned across Cairo and Kuala Lumpur.
            </p>
          </div>
          <div className="surface-card p-5 space-y-1">
            <p className="font-bold">Official YouTube Player</p>
            <p className="text-sm" style={{ color: 'var(--mut)' }}>
              Both members can queue, reorder, skip, and pause anytime while volume stays private to each device.
            </p>
          </div>
        </div>

        {authError && (
          <div
            className="px-4 py-3 rounded-2xl text-sm font-semibold border"
            style={{ background: 'var(--card)', borderColor: 'var(--danger)', color: 'var(--danger)' }}
            role="alert"
          >
            {authError}
          </div>
        )}

        {/* Option 1: Continue without an account (Guest Mode) */}
        <div className="surface-card p-5 sm:p-6 space-y-3">
          <div>
            <p className="font-extrabold text-base">Use without an account</p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--mut)' }}>
              Pick your display name to create or join live Music Rooms, browse Music Home, search YouTube, and load playlist URLs right away.
            </p>
          </div>
          <form onSubmit={handleGuestStart} className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
            <input
              type="text"
              value={guestNameInput}
              onChange={(e) => setGuestNameInput(e.target.value)}
              maxLength={40}
              aria-label="Your display name"
              placeholder="Your name (e.g. Syasya or Yousef)"
              className="flex-1 min-w-[180px] px-4 py-3 rounded-full text-sm font-semibold border"
              style={{ background: 'var(--side)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
            <button
              type="submit"
              disabled={guestBusy}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full font-bold text-sm sm:text-base whitespace-nowrap shadow-sm transition-transform active:scale-[0.98]"
              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
            >
              <Music2 className="w-4 h-4 shrink-0" />
              <span>{guestBusy ? 'Starting…' : 'Continue without an account'}</span>
            </button>
          </form>
        </div>

        {/* Option 2: Basic Google Sign-In (no restricted YouTube testing block) */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="inline-flex items-center gap-3 px-6 py-3 rounded-full font-bold text-sm sm:text-base whitespace-nowrap border shadow-sm transition-transform active:scale-[0.98]"
            style={{
              background: '#ffffff',
              color: '#1f1f1f',
              borderColor: 'rgba(0,0,0,0.16)',
            }}
          >
            <GoogleIconSvg className="w-5 h-5 shrink-0" />
            <span>Sign in with Google</span>
          </button>
          <span className="text-xs" style={{ color: 'var(--mut)' }}>
            Optional — keeps your rooms tied to your Google profile. Connecting personal YouTube playlists is also optional inside the room.
          </span>
        </div>
      </div>
    );
  }

  const effectiveDuration = durationSec || playback.durationSec || 0;
  const displayedPos = isScrubbing ? scrubValue : Math.min(currentSec, effectiveDuration || currentSec);
  const onlineCount = members.filter((m) => m.status === 'online').length;

  // ---------------------------------------------------------------------------
  // 2. Authenticated Music Room Directory, Synchronized Stage & Music Home
  // ---------------------------------------------------------------------------
  return (
    <div className="space-y-5">
      {/* Room Selector + Create / Join Bar */}
      <div className="surface-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold">Your Shared Music Rooms</h2>
            <p className="text-sm" style={{ color: 'var(--mut)' }}>
              {isGuest ? 'Guest mode · ' : 'Signed in as '}
              <strong style={{ color: 'var(--ink)' }}>{user.displayName || user.email}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isGuest && (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap border"
                style={{
                  background: '#ffffff',
                  color: '#1f1f1f',
                  borderColor: 'rgba(0,0,0,0.14)',
                }}
              >
                <GoogleIconSvg className="w-3.5 h-3.5 shrink-0" />
                <span>Sign in with Google</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap"
              style={{ background: 'var(--hero)', color: 'var(--acc)' }}
            >
              <LogOut className="w-3.5 h-3.5" />
              {isGuest ? 'Exit guest mode' : 'Sign out'}
            </button>
          </div>
        </div>

        {/* Room chips */}
        {roomsLoading ? (
          <p className="text-sm" style={{ color: 'var(--mut)' }}>
            Loading your rooms…
          </p>
        ) : rooms.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {rooms.map((rm) => {
              const selected = rm.roomId === activeRoom?.roomId;
              return (
                <button
                  key={rm.roomId}
                  type="button"
                  onClick={() => setActiveRoomId(rm.roomId)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold transition-colors"
                  style={{
                    background: selected ? 'var(--soft)' : 'var(--hero)',
                    color: selected ? 'var(--acc)' : 'var(--ink)',
                  }}
                >
                  <Music2 className="w-4 h-4 shrink-0" />
                  <span>{rm.name}</span>
                  <span className="text-xs opacity-75 tabular-nums">({rm.joinCode})</span>
                </button>
              );
            })}
          </div>
        ) : null}

        {/* Create or Join forms */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <form onSubmit={handleCreateRoom} className="flex gap-2">
            <input
              type="text"
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              maxLength={80}
              placeholder="New Music Room name (e.g. Cairo ↔ KL Night)"
              className="flex-1 min-w-0 px-4 py-2.5 rounded-full text-sm border"
              style={{ background: 'var(--side)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
            <button
              type="submit"
              disabled={roomActionBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-sm font-bold whitespace-nowrap shrink-0"
              style={{ background: 'var(--soft)', color: 'var(--acc)' }}
            >
              <Plus className="w-4 h-4" />
              Create
            </button>
          </form>

          <form onSubmit={handleJoinRoom} className="flex gap-2">
            <input
              type="text"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
              maxLength={12}
              placeholder="Join with 6-letter code (e.g. SY2026)"
              className="flex-1 min-w-0 px-4 py-2.5 rounded-full text-sm uppercase tracking-wider border"
              style={{ background: 'var(--side)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
            <button
              type="submit"
              disabled={roomActionBusy || !joinCodeInput.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-sm font-bold whitespace-nowrap shrink-0"
              style={{ background: 'var(--hero)', color: 'var(--acc)' }}
            >
              <Link2 className="w-4 h-4" />
              Join
            </button>
          </form>
        </div>

        {roomActionError && (
          <p className="text-sm font-semibold" style={{ color: 'var(--danger)' }} role="alert">
            {roomActionError}
          </p>
        )}
      </div>

      {/* Active Synchronized Music Room */}
      {!activeRoom ? (
        <div className="surface-hero p-8 text-center space-y-2">
          <h3 className="text-xl font-extrabold">Create or join your first Music Room</h3>
          <p className="text-sm max-w-md mx-auto" style={{ color: 'var(--mut)' }}>
            Create a room above and share the 6-character code with your partner to browse your Music Home, playlists, and liked songs together in real time.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Room Header + Presence Strip */}
          <div className="surface-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="text-2xl font-extrabold truncate">{activeRoom.name}</h3>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold tabular-nums"
                    style={{ background: 'var(--hero)', color: 'var(--acc)' }}
                    title="Copy room join code"
                  >
                    <span>Code: {activeRoom.joinCode}</span>
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs mt-1" style={{ color: 'var(--mut)' }}>
                  All room members share equal playback & queue controls · Sync version{' '}
                  <span className="tabular-nums font-semibold">v{playback.version}</span>
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold tabular-nums"
                  style={{
                    background: 'var(--hero)',
                    color: connectionStatus === 'connected' ? 'var(--ok)' : 'var(--warn)',
                  }}
                >
                  {connectionStatus === 'connected' ? (
                    <Wifi className="w-3.5 h-3.5" />
                  ) : (
                    <WifiOff className="w-3.5 h-3.5" />
                  )}
                  {connectionStatus === 'connected'
                    ? `Live sync${rttMs !== null ? ` · ${rttMs}ms` : ''}`
                    : connectionStatus === 'reconnecting'
                      ? 'Reconnecting…'
                      : 'Connecting…'}
                </span>
              </div>
            </div>

            {syncError && (
              <p className="text-xs font-semibold" style={{ color: 'var(--danger)' }} role="alert">
                {syncError}
              </p>
            )}

            {/* Room Members & Real-Time Presence */}
            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t" style={{ borderColor: 'var(--line)' }}>
              <span
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider mr-1"
                style={{ color: 'var(--mut)' }}
              >
                <Users className="w-3.5 h-3.5" />
                Members ({onlineCount} online)
              </span>
              {members.map((m) => (
                <div
                  key={m.uid}
                  className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border text-xs font-semibold"
                  style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
                >
                  {m.photoURL ? (
                    <img
                      src={m.photoURL}
                      alt={m.displayName}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover"
                    />
                  ) : (
                    <span
                      className="w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px]"
                      style={{ background: 'var(--soft)', color: 'var(--acc)' }}
                    >
                      {m.displayName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span>{m.displayName}</span>
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ background: m.status === 'online' ? 'var(--ok)' : 'var(--mut)' }}
                    title={m.status === 'online' ? 'Online' : 'Offline'}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Synchronized Stage: Left = Player & Controls, Right = Shared Queue */}
          <div className="grid grid-cols-1 xl:grid-cols-[1.2fr_1fr] gap-5 items-start">
            {/* Player Card */}
            <div className="surface-card p-5 sm:p-6 space-y-4">
              <YouTubePlayer
                playback={playback}
                getServerNow={getServerNow}
                onUserPlay={handleUserPlay}
                onUserPause={handleUserPause}
                onTrackEnded={handleTrackEnded}
                onProgressTick={handleProgressTick}
                onSkipNext={handleSkipNext}
              />

              {/* Track Info & Synchronized Controls */}
              <div className="pt-2 border-t space-y-4" style={{ borderColor: 'var(--line)' }}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="text-lg font-extrabold truncate">
                      {playback.title || 'Waiting for a track'}
                    </h4>
                    <p className="text-sm truncate" style={{ color: 'var(--mut)' }}>
                      {playback.channelTitle || 'Pick any song from Music Home, Playlists, or Liked Songs below'}
                    </p>
                  </div>
                  {playback.videoId && (
                    <span
                      className="px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap"
                      style={{ background: 'var(--hero)', color: 'var(--acc)' }}
                    >
                      {playback.source === 'youtube-music' ? 'YouTube Music · YouTube Embed' : 'YouTube'}
                    </span>
                  )}
                </div>

                {/* Seek Bar */}
                <div className="space-y-1.5">
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, Math.floor(effectiveDuration))}
                    value={Math.floor(displayedPos)}
                    disabled={!playback.videoId || effectiveDuration <= 0}
                    onMouseDown={() => setIsScrubbing(true)}
                    onTouchStart={() => setIsScrubbing(true)}
                    onChange={(e) => {
                      setIsScrubbing(true);
                      setScrubValue(Number(e.target.value));
                    }}
                    onMouseUp={(e) => handleSeekCommit(Number((e.target as HTMLInputElement).value))}
                    onTouchEnd={(e) => handleSeekCommit(Number((e.target as HTMLInputElement).value))}
                    onKeyUp={(e) => handleSeekCommit(Number((e.target as HTMLInputElement).value))}
                    aria-label="Seek playback position"
                    className="w-full accent-[var(--acc)]"
                  />
                  <div className="flex justify-between text-xs font-semibold tabular-nums" style={{ color: 'var(--mut)' }}>
                    <span>{formatDuration(displayedPos)}</span>
                    <span>{effectiveDuration > 0 ? formatDuration(effectiveDuration) : '--:--'}</span>
                  </div>
                </div>

                {/* Collaborative Transport Controls */}
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleSkipPrev}
                    disabled={!playback.videoId && queue.length === 0}
                    aria-label="Previous track"
                    className="w-11 h-11 rounded-full flex items-center justify-center disabled:opacity-40"
                    style={{ background: 'var(--hero)', color: 'var(--acc)' }}
                  >
                    <SkipBack className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={handlePlayPause}
                    disabled={!playback.videoId && queue.length === 0}
                    aria-label={playback.status === 'playing' ? 'Pause for everyone' : 'Play for everyone'}
                    className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full font-bold text-base disabled:opacity-40 whitespace-nowrap"
                    style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                  >
                    {playback.status === 'playing' ? (
                      <>
                        <Pause className="w-5 h-5" />
                        Pause
                      </>
                    ) : (
                      <>
                        <Play className="w-5 h-5" />
                        Play
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleSkipNext}
                    disabled={queue.length === 0}
                    aria-label="Next track"
                    className="w-11 h-11 rounded-full flex items-center justify-center disabled:opacity-40"
                    style={{ background: 'var(--hero)', color: 'var(--acc)' }}
                  >
                    <SkipForward className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Shared Queue Panel */}
            <div className="surface-card p-5 sm:p-6 space-y-3 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ListMusic className="w-5 h-5" style={{ color: 'var(--acc)' }} />
                  <h4 className="text-lg font-extrabold">Shared Queue</h4>
                </div>
                <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--mut)' }}>
                  {queue.length} {queue.length === 1 ? 'track' : 'tracks'}
                </span>
              </div>

              {queue.length === 0 ? (
                <p className="text-sm py-8 text-center" style={{ color: 'var(--mut)' }}>
                  Your queue is empty. Choose a song or playlist from your Music Home, Liked Songs, or Playlists below.
                </p>
              ) : (
                <div className="space-y-2 max-h-[430px] overflow-y-auto pr-1">
                  {queue.map((qItem, idx) => {
                    const isCurrent =
                      playback.currentQueueItemId === qItem.id ||
                      (!playback.currentQueueItemId && playback.videoId === qItem.videoId);
                    return (
                      <div
                        key={qItem.id}
                        className="flex items-center gap-2.5 p-2.5 rounded-2xl border"
                        style={{
                          background: isCurrent ? 'var(--hero)' : 'var(--side)',
                          borderColor: isCurrent ? 'var(--acc)' : 'var(--line)',
                        }}
                      >
                        <span className="text-xs font-bold tabular-nums w-5 text-center" style={{ color: 'var(--mut)' }}>
                          {idx + 1}
                        </span>
                        <img
                          src={qItem.thumbnail}
                          alt={qItem.title}
                          className="w-12 h-9 rounded-lg object-cover shrink-0 cursor-pointer"
                          onClick={() => handlePlayQueueItem(qItem.id)}
                        />
                        <button
                          type="button"
                          onClick={() => handlePlayQueueItem(qItem.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="text-sm font-bold truncate">{qItem.title}</p>
                          <p className="text-xs truncate" style={{ color: 'var(--mut)' }}>
                            {qItem.channelTitle} · Added by {qItem.addedByName}
                            {qItem.durationSec > 0 ? ` · ${formatDuration(qItem.durationSec)}` : ''}
                          </p>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleReorderQueue(idx, idx - 1)}
                            aria-label="Move up"
                            className="w-7 h-7 rounded-full flex items-center justify-center disabled:opacity-30"
                            style={{ background: 'var(--card)' }}
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === queue.length - 1}
                            onClick={() => handleReorderQueue(idx, idx + 1)}
                            aria-label="Move down"
                            className="w-7 h-7 rounded-full flex items-center justify-center disabled:opacity-30"
                            style={{ background: 'var(--card)' }}
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveQueueItem(qItem.id)}
                            aria-label={`Remove ${qItem.title}`}
                            className="w-7 h-7 rounded-full flex items-center justify-center"
                            style={{ background: 'var(--card)', color: 'var(--danger)' }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Full-Width Music Home, Liked Songs, Playlists & Search Studio */}
          <YouTubeLibraryBrowser
            youtubeApiConfigured={youtubeConfigured}
            onAddToQueue={handleAddToQueue}
            onPlayNow={handlePlayNow}
            onQueueMany={handleQueueMany}
          />
        </div>
      )}
    </div>
  );
}
