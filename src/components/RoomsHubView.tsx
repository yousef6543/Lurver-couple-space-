import React, { useEffect, useState } from 'react';
import {
  Clock,
  Music2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import { ambientAudio, type AmbientTrackId } from '../utils/ambientAudio';
import {
  aggregateWeeklyStudyMinutes,
  formatClockSeconds,
  formatMinutesCompact,
} from '../utils/spaceLogic';
import { TopBar } from './TopBar';
import { MusicRoomView } from './MusicRoomView';

export function RoomsHubView() {
  const {
    roomSubTab,
    setRoomSubTab,
    studySecondsLeft,
    studyTotalSeconds,
    studyRunning,
    studyMode,
    studyLabel,
    setStudyLabel,
    startPauseStudy,
    resetStudy,
    selectStudyPreset,
    logStudySession,
    state,
    activePartner,
    openPlanner,
  } = useSpace();

  const [ambientTrack, setAmbientTrack] = useState<AmbientTrackId>(ambientAudio.getTrack());
  const [ambientVol, setAmbientVol] = useState(0.35);
  const [customMinutes, setCustomMinutes] = useState(30);
  const [manualMins, setManualMins] = useState(25);
  const [manualTitle, setManualTitle] = useState('');

  const weeklyMins = aggregateWeeklyStudyMinutes(state.studySessions);
  const progressPct =
    studyTotalSeconds > 0
      ? Math.min(100, Math.round(((studyTotalSeconds - studySecondsLeft) / studyTotalSeconds) * 100))
      : 0;

  useEffect(() => {
    return () => {
      // Keep ambient running while switching tabs inside app, only stop if user turns off
    };
  }, []);

  const handleAmbientSelect = (track: AmbientTrackId) => {
    setAmbientTrack(track);
    if (track === 'off') ambientAudio.stop();
    else ambientAudio.start(track, ambientVol);
  };

  const handleAmbientVol = (v: number) => {
    setAmbientVol(v);
    ambientAudio.setVolume(v);
  };

  const handleManualLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualMins < 1) return;
    logStudySession({
      title: manualTitle.trim() || 'Shared focus block',
      minutes: manualMins,
      mode: 'custom',
      participant: activePartner,
    });
    setManualTitle('');
  };

  return (
    <div className="space-y-[18px]">
      <TopBar subtitle="Shared Rooms" />

      {/* Room Type Selector inside the existing Rooms Section */}
      <section className="surface-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setRoomSubTab('study')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full font-bold text-sm whitespace-nowrap transition-colors"
            style={{
              background: roomSubTab === 'study' ? 'var(--soft)' : 'var(--hero)',
              color: roomSubTab === 'study' ? 'var(--acc)' : 'var(--ink)',
            }}
          >
            <Clock className="w-4 h-4" />
            <span>Study Room</span>
          </button>
          <button
            type="button"
            onClick={() => setRoomSubTab('music')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full font-bold text-sm whitespace-nowrap transition-colors"
            style={{
              background: roomSubTab === 'music' ? 'var(--soft)' : 'var(--hero)',
              color: roomSubTab === 'music' ? 'var(--acc)' : 'var(--ink)',
            }}
          >
            <Music2 className="w-4 h-4" />
            <span>Music Room</span>
          </button>
        </div>

        <p className="text-xs sm:text-sm font-medium" style={{ color: 'var(--mut)' }}>
          {roomSubTab === 'music'
            ? 'Real-time synchronized listening room · YouTube & YouTube Music'
            : 'Calm Pomodoro & Deep Work studio · Ambient soundscapes'}
        </p>
      </section>

      {roomSubTab === 'music' ? (
        <MusicRoomView />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-[18px] items-start">
          {/* Study Timer Main Card */}
          <section className="surface-warm p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold">Study room</h2>
                <p className="text-sm mt-1" style={{ color: 'var(--mut)' }}>
                  Focus quietly side-by-side across time zones.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openPlanner('study')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap"
                style={{ background: 'var(--card)', color: 'var(--acc)' }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Build study plan
              </button>
            </div>

            {/* Mode Presets */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => selectStudyPreset('pomodoro', 25)}
                className="px-4 py-2 rounded-full text-sm font-bold"
                style={{
                  background: studyMode === 'pomodoro' ? 'var(--soft)' : 'var(--card)',
                  color: studyMode === 'pomodoro' ? 'var(--acc)' : 'var(--ink)',
                }}
              >
                Pomodoro · 25m
              </button>
              <button
                type="button"
                onClick={() => selectStudyPreset('deep', 50)}
                className="px-4 py-2 rounded-full text-sm font-bold"
                style={{
                  background: studyMode === 'deep' ? 'var(--soft)' : 'var(--card)',
                  color: studyMode === 'deep' ? 'var(--acc)' : 'var(--ink)',
                }}
              >
                Deep work · 50m
              </button>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full" style={{ background: 'var(--card)' }}>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(Math.max(5, Math.min(120, Number(e.target.value) || 25)))}
                  aria-label="Custom study minutes"
                  className="w-12 text-center text-sm font-bold tabular-nums bg-transparent border-0 outline-none"
                />
                <button
                  type="button"
                  onClick={() => selectStudyPreset('custom', customMinutes)}
                  className="px-3 py-1 rounded-full text-xs font-bold"
                  style={{ background: 'var(--soft)', color: 'var(--acc)' }}
                >
                  Set min
                </button>
              </div>
            </div>

            {/* Focus Label Input */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--mut)' }}>
                Current focus topic
              </label>
              <input
                type="text"
                value={studyLabel}
                onChange={(e) => setStudyLabel(e.target.value)}
                maxLength={80}
                placeholder="What are you both working on?"
                className="w-full px-4 py-2.5 rounded-2xl border text-base font-semibold"
                style={{ background: 'var(--card)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              />
            </div>

            {/* Clock Readout & Progress */}
            <div className="py-2 space-y-3">
              <div className="flex items-baseline gap-5 flex-wrap">
                <strong
                  className="text-[58px] sm:text-[72px] font-extrabold tracking-[-0.03em] leading-none tabular-nums"
                  style={{ color: 'var(--acc)' }}
                >
                  {formatClockSeconds(studySecondsLeft)}
                </strong>
                <span className="text-base font-semibold" style={{ color: 'var(--mut)' }}>
                  {studyRunning ? 'Focusing now' : progressPct > 0 ? 'Paused' : 'Ready'}
                </span>
              </div>

              <div className="w-full h-2.5 rounded-full overflow-hidden" style={{ background: 'var(--card)' }}>
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${progressPct}%`, background: 'var(--acc)' }}
                />
              </div>
            </div>

            {/* Controls */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={startPauseStudy}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full font-bold text-base"
                style={{ background: 'var(--soft)', color: 'var(--acc)' }}
              >
                {studyRunning ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                <span>{studyRunning ? 'Pause' : 'Start session'}</span>
              </button>
              <button
                type="button"
                onClick={resetStudy}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-full font-bold text-sm"
                style={{ background: 'var(--card)', color: 'var(--ink)' }}
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset</span>
              </button>
            </div>

            {/* Ambient Soundscapes */}
            <div className="pt-5 border-t space-y-3" style={{ borderColor: 'var(--line)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-bold">
                  <Volume2 className="w-4 h-4" style={{ color: 'var(--acc)' }} />
                  Ambient soundscape
                </span>
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={ambientVol}
                  onChange={(e) => handleAmbientVol(Number(e.target.value))}
                  aria-label="Ambient volume"
                  className="w-28 accent-[var(--acc)]"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['off', 'Silent'],
                    ['rain', 'Soft rain'],
                    ['brown', 'Warm brown noise'],
                    ['wind', 'Calm breeze'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleAmbientSelect(id)}
                    className="px-4 py-2 rounded-full text-xs font-bold"
                    style={{
                      background: ambientTrack === id ? 'var(--acc)' : 'var(--card)',
                      color: ambientTrack === id ? 'var(--acc-ink)' : 'var(--ink)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Weekly Focus Stats & Session History */}
          <div className="space-y-[18px]">
            <section className="surface-card p-6 space-y-3">
              <small className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                This week together
              </small>
              <div className="flex items-baseline justify-between gap-2">
                <strong className="text-4xl font-extrabold tabular-nums" style={{ color: 'var(--acc)' }}>
                  {formatMinutesCompact(weeklyMins)}
                </strong>
                <span className="text-sm" style={{ color: 'var(--mut)' }}>
                  {state.studySessions.length} sessions logged
                </span>
              </div>

              <form onSubmit={handleManualLog} className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--line)' }}>
                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                  Log offline study block
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                    placeholder="Topic (e.g. Algorithms review)"
                    className="flex-1 min-w-0 px-3.5 py-2 rounded-full text-sm border"
                    style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
                  />
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={manualMins}
                    onChange={(e) => setManualMins(Number(e.target.value) || 25)}
                    aria-label="Minutes"
                    className="w-16 px-2.5 py-2 rounded-full text-sm text-center tabular-nums border"
                    style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-full shrink-0"
                    style={{ background: 'var(--soft)', color: 'var(--acc)' }}
                    aria-label="Log study session"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </form>
            </section>

            <section className="surface-card p-6 space-y-3">
              <h3 className="text-lg font-extrabold">Recent focus sessions</h3>
              {state.studySessions.length === 0 ? (
                <p className="text-sm" style={{ color: 'var(--mut)' }}>
                  Completed timers appear here automatically.
                </p>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                  {state.studySessions.slice(0, 6).map((s) => (
                    <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold text-sm truncate">{s.title}</p>
                        <p className="text-xs" style={{ color: 'var(--mut)' }}>
                          {s.participant} · {s.mode}
                        </p>
                      </div>
                      <span
                        className="px-3 py-1 rounded-full text-xs font-bold tabular-nums shrink-0"
                        style={{ background: 'var(--hero)', color: 'var(--acc)' }}
                      >
                        {s.minutes}m
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
