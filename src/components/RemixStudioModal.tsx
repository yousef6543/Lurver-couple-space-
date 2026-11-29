import React from 'react';
import { AudioLines, Headphones, RotateCcw, X } from 'lucide-react';
import { useAudioRemix } from '../context/AudioRemixContext';
import {
  EIGHT_D_OPTIONS,
  REMIX_PRESETS,
  REVERB_ROOMS,
  THREE_D_OPTIONS,
  describeActiveRemix,
} from '../utils/audioRemixLogic';

export function RemixStudioModal() {
  const {
    remix,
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
    activeLocalTrack,
    sleepTimerSecLeft,
    setSleepTimerMinutes,
  } = useAudioRemix();

  if (!remixModalOpen) return null;

  const activeLabel = describeActiveRemix(remix);

  return (
    <div
      className="fixed inset-0 z-[65] bg-black/72 flex items-end sm:items-center justify-center p-2.5 sm:p-4"
      onClick={() => setRemixModalOpen(false)}
    >
      <div
        data-testid="remix-studio-modal"
        className="glass-popover player-opening-sheet w-full max-w-lg max-h-[90vh] rounded-[30px] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Grab Handle */}
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <span className="w-10 h-1 rounded-full opacity-35" style={{ background: 'var(--ink)' }} />
        </div>

        {/* Header */}
        <div className="px-5 pb-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl grid place-items-center shrink-0"
              style={{ background: 'var(--soft)', color: 'var(--acc)' }}
            >
              <AudioLines className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold leading-tight">Remix</h2>
              <p
                data-testid="remix-active-subtitle"
                className="text-xs font-semibold truncate"
                style={{ color: 'var(--mut)' }}
              >
                {activeLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="remix-close-btn"
            onClick={() => setRemixModalOpen(false)}
            aria-label="Close Remix Studio"
            className="w-9 h-9 rounded-full grid place-items-center border"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Controls */}
        <div className="flex-1 overflow-y-auto px-5 py-1.5 space-y-5">
          {/* SECTION 1: Works Everywhere (YouTube, YouTube Music & Uploaded Audio) */}
          <section
            className="rounded-2xl border p-4 space-y-4"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--acc)' }}>
                  YouTube &amp; Streaming Controls
                </p>
                <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--mut)' }}>
                  Works live on YouTube Music, Listen Together rooms, and uploaded audio
                </p>
              </div>
              <span
                className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md border shrink-0"
                style={{ background: 'var(--soft)', borderColor: 'var(--acc)', color: 'var(--acc)' }}
              >
                Active
              </span>
            </div>

            {/* Speed Presets */}
            <div className="flex flex-wrap gap-1.5">
              {REMIX_PRESETS.slice(0, 5).map((preset) => {
                const active = remix.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`remix-preset-${preset.id}`}
                    onClick={() => selectPreset(preset.id)}
                    className="px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors"
                    style={{
                      background: active ? 'var(--soft)' : 'var(--card-solid)',
                      color: active ? 'var(--acc)' : 'var(--ink)',
                      borderColor: active ? 'var(--acc)' : 'var(--line)',
                    }}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Speed Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>Playback Speed</span>
                <span data-testid="remix-speed-value" className="tabular-nums font-extrabold" style={{ color: 'var(--acc)' }}>
                  {remix.speed.toFixed(2)}×
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.01}
                value={remix.speed}
                data-testid="remix-speed-slider"
                onChange={(e) => setSpeed(Number(e.target.value))}
                aria-label="Playback speed"
                className="w-full accent-[var(--acc)]"
              />
            </div>

            {/* Sleep Timer Fade-Out */}
            <div className="space-y-2 pt-1 border-t" style={{ borderColor: 'var(--line)' }}>
              <div className="flex items-center justify-between text-xs font-bold">
                <span>Sleep Timer (Auto-Pause)</span>
                <span className="tabular-nums font-extrabold" style={{ color: sleepTimerSecLeft > 0 ? 'var(--acc)' : 'var(--mut)' }}>
                  {sleepTimerSecLeft > 0
                    ? `${Math.floor(sleepTimerSecLeft / 60)}m ${String(sleepTimerSecLeft % 60).padStart(2, '0')}s left`
                    : 'Off'}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[0, 15, 30, 45, 60].map((mins) => {
                  const isActive = mins === 0 ? sleepTimerSecLeft === 0 : Math.ceil(sleepTimerSecLeft / 60) === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setSleepTimerMinutes(mins)}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors"
                      style={{
                        background: isActive ? 'var(--soft)' : 'var(--card-solid)',
                        color: isActive ? 'var(--acc)' : 'var(--ink)',
                        borderColor: isActive ? 'var(--acc)' : 'var(--line)',
                      }}
                    >
                      {mins === 0 ? 'Off' : `${mins} min`}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* SECTION 2: Full Web Audio DSP (Uploaded Audio Files) */}
          <section
            className="rounded-2xl border p-4 space-y-4 transition-opacity"
            style={{
              background: 'var(--hero)',
              borderColor: activeLocalTrack ? 'var(--acc)' : 'var(--line)',
              opacity: activeLocalTrack ? 1 : 0.78,
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--ink)' }}>
                  <Headphones className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--acc)' }} />
                  <span>Full Audio DSP Studio</span>
                </p>
                <p className="text-xs font-medium mt-0.5 leading-snug" style={{ color: 'var(--mut)' }}>
                  {activeLocalTrack
                    ? `Live Web Audio DSP active on “${activeLocalTrack.title}”`
                    : 'YouTube restricts browser audio routing to speed only. Upload a local song in Library to hear Pitch, Reverb, Bass Boost, 8D & 3D live.'}
                </p>
              </div>
              <span
                className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md border shrink-0"
                style={{
                  background: activeLocalTrack ? 'var(--soft)' : 'var(--wall)',
                  borderColor: activeLocalTrack ? 'var(--acc)' : 'var(--line)',
                  color: activeLocalTrack ? 'var(--acc)' : 'var(--mut)',
                }}
              >
                {activeLocalTrack ? 'DSP Live' : 'Local Audio'}
              </span>
            </div>

            {/* Remaining DSP Presets */}
            <div className="flex flex-wrap gap-1.5">
              {REMIX_PRESETS.slice(5).map((preset) => {
                const active = remix.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`remix-preset-${preset.id}`}
                    onClick={() => selectPreset(preset.id)}
                    className="px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors"
                    style={{
                      background: active ? 'var(--soft)' : 'var(--card-solid)',
                      color: active ? 'var(--acc)' : 'var(--ink)',
                      borderColor: active ? 'var(--acc)' : 'var(--line)',
                    }}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Pitch Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>Pitch</span>
                <span data-testid="remix-pitch-value" className="tabular-nums font-extrabold" style={{ color: 'var(--acc)' }}>
                  {remix.pitchSemitones > 0 ? `+${remix.pitchSemitones}` : remix.pitchSemitones} st
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={12}
                step={1}
                value={remix.pitchSemitones}
                data-testid="remix-pitch-slider"
                onChange={(e) => setPitch(Number(e.target.value))}
                aria-label="Pitch shift in semitones"
                className="w-full accent-[var(--acc)]"
              />
            </div>

            {/* Link pitch to speed toggle */}
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold">Link pitch to speed</p>
                <p className="text-xs" style={{ color: 'var(--mut)' }}>
                  Like a turntable: slower sounds deeper
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={remix.linkPitchToSpeed}
                aria-label="Link pitch to speed"
                data-testid="remix-link-pitch-toggle"
                onClick={() => setLinkPitchToSpeed(!remix.linkPitchToSpeed)}
                className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors border"
                style={{
                  background: remix.linkPitchToSpeed ? 'var(--acc)' : 'var(--wall)',
                  borderColor: remix.linkPitchToSpeed ? 'var(--acc)' : 'var(--line)',
                }}
              >
                <span
                  className="inline-block h-5 w-5 rounded-full transition-transform shadow-sm"
                  style={{
                    background: remix.linkPitchToSpeed ? 'var(--acc-ink)' : 'var(--mut)',
                    transform: remix.linkPitchToSpeed ? 'translateX(22px)' : 'translateX(3px)',
                  }}
                />
              </button>
            </div>

            {/* Reverb */}
            <div className="space-y-2">
              <p className="text-xs font-bold">Reverb</p>
              <div className="flex flex-wrap gap-2">
                {REVERB_ROOMS.map((room) => {
                  const active = remix.reverb === room.id;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      data-testid={`remix-reverb-${room.id}`}
                      onClick={() => setReverb(room.id)}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors"
                      style={{
                        background: active ? 'var(--soft)' : 'var(--card-solid)',
                        color: active ? 'var(--acc)' : 'var(--ink)',
                        borderColor: active ? 'var(--acc)' : 'var(--line)',
                      }}
                    >
                      {room.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bass boost */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>Bass boost</span>
                <span data-testid="remix-bass-value" className="tabular-nums font-extrabold" style={{ color: 'var(--acc)' }}>
                  {remix.bassBoost}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={remix.bassBoost}
                data-testid="remix-bass-slider"
                onChange={(e) => setBassBoost(Number(e.target.value))}
                aria-label="Bass boost percentage"
                className="w-full accent-[var(--acc)]"
              />
            </div>

            {/* 8D audio */}
            <div className="space-y-2">
              <div>
                <p className="text-xs font-bold">8D audio</p>
                <p className="text-[11px]" style={{ color: 'var(--mut)' }}>
                  The sound circles slowly around your head. Best on headphones.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {EIGHT_D_OPTIONS.map((opt) => {
                  const active = remix.eightD === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`remix-8d-${opt.id}`}
                      onClick={() => setEightD(opt.id)}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors"
                      style={{
                        background: active ? 'var(--soft)' : 'var(--card-solid)',
                        color: active ? 'var(--acc)' : 'var(--ink)',
                        borderColor: active ? 'var(--acc)' : 'var(--line)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3D sound */}
            <div className="space-y-2">
              <div>
                <p className="text-xs font-bold">3D sound</p>
                <p className="text-[11px]" style={{ color: 'var(--mut)' }}>
                  The music goes all the way round you: in front, overhead, behind and below. Best on headphones.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {THREE_D_OPTIONS.map((opt) => {
                  const active = remix.threeD === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`remix-3d-${opt.id}`}
                      onClick={() => setThreeD(opt.id)}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors"
                      style={{
                        background: active ? 'var(--soft)' : 'var(--card-solid)',
                        color: active ? 'var(--acc)' : 'var(--ink)',
                        borderColor: active ? 'var(--acc)' : 'var(--line)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        {/* Footer Reset / Done */}
        <div
          className="px-5 py-4 border-t grid grid-cols-2 gap-3 shrink-0"
          style={{ borderColor: 'var(--line)' }}
        >
          <button
            type="button"
            data-testid="remix-reset-btn"
            onClick={resetRemix}
            className="inline-flex items-center justify-center gap-2 py-3 rounded-full text-sm font-extrabold border"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            data-testid="remix-done-btn"
            onClick={() => setRemixModalOpen(false)}
            className="py-3 rounded-full text-sm font-extrabold"
            style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
