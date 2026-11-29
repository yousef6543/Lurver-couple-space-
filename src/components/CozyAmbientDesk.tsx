import React, { useEffect, useState } from 'react';
import {
  CloudRain,
  Coffee,
  Flame,
  Moon,
  Sparkles,
  Sun,
  Trees,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from 'lucide-react';
import { ambientAudio, type AmbientLayerId } from '../utils/ambientAudio';
import { useSpace } from '../context/SpaceContext';
import {
  formatTimeInTimezone,
  getSkyBackdropGradient,
  type WeatherConditionKind,
} from '../utils/creativeSpaceLogic';

interface LayerMeta {
  kind: AmbientLayerId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const LAYERS: LayerMeta[] = [
  { kind: 'rain', label: 'Soft Rain', icon: CloudRain },
  { kind: 'fireplace', label: 'Fireplace', icon: Flame },
  { kind: 'cafe', label: 'Café Chatter', icon: Coffee },
  { kind: 'ocean', label: 'Ocean Waves', icon: Waves },
  { kind: 'crickets', label: 'Night Crickets', icon: Trees },
  { kind: 'brown', label: 'Warm Focus Noise', icon: Volume2 },
  { kind: 'wind', label: 'Window Breeze', icon: Wind },
];

const COZY_PRESETS: Array<{
  id: string;
  label: string;
  mix: Partial<Record<AmbientLayerId, number>>;
}> = [
  { id: 'rainy-cafe', label: 'Rainy Café', mix: { rain: 0.48, cafe: 0.36, fireplace: 0.16 } },
  { id: 'midnight-hearth', label: 'Midnight Hearth', mix: { fireplace: 0.55, crickets: 0.28, wind: 0.18 } },
  { id: 'coastal-study', label: 'Coastal Study', mix: { ocean: 0.45, brown: 0.25, wind: 0.2 } },
];

export function CozyAmbientDesk({ compact = false }: { compact?: boolean }) {
  const { state, activePartner, peerPartner, activeDisplayName, pairedPartnerName } = useSpace();
  const [volumes, setVolumes] = useState<Partial<Record<AmbientLayerId, number>>>(() =>
    ambientAudio.getActiveLayers()
  );
  const [clockTick, setClockTick] = useState(() => Date.now());

  useEffect(() => {
    const iv = window.setInterval(() => setClockTick(Date.now()), 30_000);
    return () => window.clearInterval(iv);
  }, []);

  const handleLayerSlider = (kind: AmbientLayerId, nextVol: number) => {
    ambientAudio.setLayerVolume(kind, nextVol);
    setVolumes({ ...ambientAudio.getActiveLayers() });
  };

  const applyPreset = (mix: Partial<Record<AmbientLayerId, number>>) => {
    ambientAudio.stop();
    for (const [k, v] of Object.entries(mix)) {
      if (typeof v === 'number' && v > 0) {
        ambientAudio.setLayerVolume(k as AmbientLayerId, v);
      }
    }
    setVolumes({ ...ambientAudio.getActiveLayers() });
  };

  const stopAllLayers = () => {
    ambientAudio.stop();
    setVolumes({});
  };

  const activeCount = Object.values(volumes).filter((v) => (v ?? 0) > 0.01).length;

  const myMood = state.moodStatuses?.[activePartner];
  const partnerMood = state.moodStatuses?.[peerPartner];
  const myTz = myMood?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const partnerTz = partnerMood?.timezone || 'UTC';

  const mySkyKind: WeatherConditionKind = myMood?.weatherKind || 'clear';
  const partnerSkyKind: WeatherConditionKind = partnerMood?.weatherKind || 'partly-cloudy';
  const myIsDay = myMood?.isDay !== false;
  const partnerIsDay = partnerMood?.isDay !== false;

  return (
    <section
      data-testid="cozy-ambient-desk"
      className={`surface-card ${compact ? 'p-4 space-y-4' : 'p-5 sm:p-6 space-y-5'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] flex items-center gap-1.5" style={{ color: 'var(--mut)' }}>
            <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--acc)' }} />
            <span>Cozy Ambient Desk</span>
          </p>
          <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--mut)' }}>
            Layer calming sounds underneath your music or study timer
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {COZY_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset.mix)}
              className="px-2.5 py-1 rounded-xl text-[11px] font-extrabold border transition-colors hover:bg-[var(--soft)]"
              style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            >
              {preset.label}
            </button>
          ))}
          {activeCount > 0 && (
            <button
              type="button"
              onClick={stopAllLayers}
              aria-label="Mute all ambient layers"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-extrabold border"
              style={{ background: 'var(--soft)', borderColor: 'var(--acc)', color: 'var(--acc)' }}
            >
              <VolumeX className="w-3 h-3" />
              <span>Silence</span>
            </button>
          )}
        </div>
      </div>

      {/* Dual Partner Live Sky & Clock Window */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {[
          {
            label: activeDisplayName,
            city: myMood?.city || 'Your Sky',
            tz: myTz,
            temp: myMood?.temperatureC,
            kind: mySkyKind,
            isDay: myIsDay,
          },
          {
            label: pairedPartnerName,
            city: partnerMood?.city || 'Partner Sky',
            tz: partnerTz,
            temp: partnerMood?.temperatureC,
            kind: partnerSkyKind,
            isDay: partnerIsDay,
          },
        ].map((pane, idx) => (
          <div
            key={idx}
            className="relative overflow-hidden rounded-2xl p-4 text-white border border-white/15 flex items-center justify-between gap-3"
            style={{ background: getSkyBackdropGradient(pane.kind, pane.isDay) }}
          >
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-white/80 truncate">
                {pane.label} · {pane.city}
              </p>
              <p className="text-2xl font-extrabold tabular-nums mt-0.5 leading-tight">
                {formatTimeInTimezone(pane.tz, new Date(clockTick))}
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="inline-flex items-center gap-1.5">
                {pane.isDay ? <Sun className="w-4 h-4 text-amber-200" /> : <Moon className="w-4 h-4 text-indigo-200" />}
                <span className="text-lg font-extrabold tabular-nums">
                  {typeof pane.temp === 'number' ? `${pane.temp}°` : '—'}
                </span>
              </div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/75 mt-0.5">
                {pane.isDay ? 'Daylight' : 'Night Sky'}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Multi-Layer Soundscape Mixer */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {LAYERS.map(({ kind, label, icon: Icon }) => {
          const vol = volumes[kind] ?? 0;
          const active = vol > 0.01;
          return (
            <div
              key={kind}
              className="rounded-2xl border p-3 space-y-2 transition-colors"
              style={{
                background: active ? 'var(--soft)' : 'var(--hero)',
                borderColor: active ? 'var(--acc)' : 'var(--line)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleLayerSlider(kind, active ? 0 : 0.45)}
                  className="inline-flex items-center gap-2 text-xs font-extrabold text-left min-w-0"
                  style={{ color: active ? 'var(--acc)' : 'var(--ink)' }}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
                <span className="text-[11px] font-bold tabular-nums shrink-0" style={{ color: 'var(--mut)' }}>
                  {Math.round(vol * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(vol * 100)}
                onChange={(e) => handleLayerSlider(kind, Number(e.target.value) / 100)}
                aria-label={`${label} ambient volume`}
                className="w-full accent-[var(--acc)]"
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}
