export type RemixPresetId =
  | 'normal'
  | 'slowed_reverb'
  | 'nightcore'
  | 'sped_up'
  | 'daycore'
  | 'vaporwave'
  | 'bass_boosted'
  | '8d'
  | '3d';

export type ReverbRoomId =
  | 'off'
  | 'small_room'
  | 'room'
  | 'large_room'
  | 'hall'
  | 'large_hall'
  | 'plate';

export type EightDSpeedId = 'off' | 'slow' | 'medium' | 'fast';
export type ThreeDSoundId = 'off' | 'subtle' | 'wide' | 'immersive';

export interface RemixSettings {
  presetId: RemixPresetId | 'custom';
  speed: number; // 0.50 .. 2.00
  pitchSemitones: number; // -12 .. +12
  linkPitchToSpeed: boolean;
  reverb: ReverbRoomId;
  bassBoost: number; // 0 .. 100 (%)
  eightD: EightDSpeedId;
  threeD: ThreeDSoundId;
}

export interface RemixPresetDefinition {
  id: RemixPresetId;
  label: string;
  settings: Omit<RemixSettings, 'presetId'>;
}

export const REVERB_ROOMS: Array<{
  id: ReverbRoomId;
  label: string;
  seconds: number;
  decay: number;
  wetMix: number;
}> = [
  { id: 'off', label: 'Off', seconds: 0, decay: 0, wetMix: 0 },
  { id: 'small_room', label: 'Small room', seconds: 0.9, decay: 2.2, wetMix: 0.22 },
  { id: 'room', label: 'Room', seconds: 1.5, decay: 2.5, wetMix: 0.30 },
  { id: 'large_room', label: 'Large room', seconds: 2.2, decay: 2.8, wetMix: 0.36 },
  { id: 'hall', label: 'Hall', seconds: 3.1, decay: 3.0, wetMix: 0.42 },
  { id: 'large_hall', label: 'Large hall', seconds: 4.2, decay: 3.3, wetMix: 0.50 },
  { id: 'plate', label: 'Plate', seconds: 2.4, decay: 1.9, wetMix: 0.38 },
];

export const EIGHT_D_OPTIONS: Array<{ id: EightDSpeedId; label: string; periodSec: number }> = [
  { id: 'off', label: 'Off', periodSec: 0 },
  { id: 'slow', label: 'Slow', periodSec: 12 },
  { id: 'medium', label: 'Medium', periodSec: 7.5 },
  { id: 'fast', label: 'Fast', periodSec: 4 },
];

export const THREE_D_OPTIONS: Array<{
  id: ThreeDSoundId;
  label: string;
  radius: number;
  elevationAmp: number;
  periodSec: number;
}> = [
  { id: 'off', label: 'Off', radius: 0, elevationAmp: 0, periodSec: 0 },
  { id: 'subtle', label: 'Subtle', radius: 1.4, elevationAmp: 0.4, periodSec: 14 },
  { id: 'wide', label: 'Wide', radius: 2.6, elevationAmp: 1.0, periodSec: 10 },
  { id: 'immersive', label: 'Immersive', radius: 3.8, elevationAmp: 1.8, periodSec: 7.5 },
];

export const DEFAULT_REMIX_SETTINGS: RemixSettings = {
  presetId: 'normal',
  speed: 1.0,
  pitchSemitones: 0,
  linkPitchToSpeed: true,
  reverb: 'off',
  bassBoost: 0,
  eightD: 'off',
  threeD: 'off',
};

export const REMIX_PRESETS: RemixPresetDefinition[] = [
  {
    id: 'normal',
    label: 'Normal',
    settings: {
      speed: 1.0,
      pitchSemitones: 0,
      linkPitchToSpeed: true,
      reverb: 'off',
      bassBoost: 0,
      eightD: 'off',
      threeD: 'off',
    },
  },
  {
    id: 'slowed_reverb',
    label: 'Slowed + reverb',
    settings: {
      speed: 0.82,
      pitchSemitones: -3,
      linkPitchToSpeed: true,
      reverb: 'large_hall',
      bassBoost: 18,
      eightD: 'off',
      threeD: 'off',
    },
  },
  {
    id: 'nightcore',
    label: 'Nightcore',
    settings: {
      speed: 1.25,
      pitchSemitones: 4,
      linkPitchToSpeed: true,
      reverb: 'small_room',
      bassBoost: 10,
      eightD: 'off',
      threeD: 'off',
    },
  },
  {
    id: 'sped_up',
    label: 'Sped up',
    settings: {
      speed: 1.2,
      pitchSemitones: 0,
      linkPitchToSpeed: false,
      reverb: 'off',
      bassBoost: 8,
      eightD: 'off',
      threeD: 'off',
    },
  },
  {
    id: 'daycore',
    label: 'Daycore',
    settings: {
      speed: 0.85,
      pitchSemitones: -3,
      linkPitchToSpeed: true,
      reverb: 'hall',
      bassBoost: 12,
      eightD: 'off',
      threeD: 'off',
    },
  },
  {
    id: 'vaporwave',
    label: 'Vaporwave',
    settings: {
      speed: 0.76,
      pitchSemitones: -5,
      linkPitchToSpeed: true,
      reverb: 'plate',
      bassBoost: 24,
      eightD: 'slow',
      threeD: 'subtle',
    },
  },
  {
    id: 'bass_boosted',
    label: 'Bass boosted',
    settings: {
      speed: 1.0,
      pitchSemitones: 0,
      linkPitchToSpeed: true,
      reverb: 'small_room',
      bassBoost: 75,
      eightD: 'off',
      threeD: 'off',
    },
  },
  {
    id: '8d',
    label: '8D',
    settings: {
      speed: 1.0,
      pitchSemitones: 0,
      linkPitchToSpeed: true,
      reverb: 'large_room',
      bassBoost: 15,
      eightD: 'medium',
      threeD: 'off',
    },
  },
  {
    id: '3d',
    label: '3D',
    settings: {
      speed: 1.0,
      pitchSemitones: 0,
      linkPitchToSpeed: true,
      reverb: 'hall',
      bassBoost: 12,
      eightD: 'off',
      threeD: 'immersive',
    },
  },
];

export function clampRemixSpeed(speed: number): number {
  if (!Number.isFinite(speed)) return 1.0;
  return Math.max(0.5, Math.min(2.0, Math.round(speed * 100) / 100));
}

export function clampRemixPitch(semitones: number): number {
  if (!Number.isFinite(semitones)) return 0;
  return Math.max(-12, Math.min(12, Math.round(semitones)));
}

export function clampBassBoost(percent: number): number {
  if (!Number.isFinite(percent)) return 0;
  return Math.max(0, Math.min(100, Math.round(percent)));
}

/**
 * When "Link pitch to speed" is enabled (turntable mode),
 * changing speed maps logarithmically to semitones: 12 * log2(speed).
 */
export function computeLinkedPitchSemitones(speed: number): number {
  const safe = clampRemixSpeed(speed);
  return clampRemixPitch(Math.round(12 * Math.log2(safe)));
}

/**
 * Inverse helper: when "Link pitch to speed" is enabled and user drags Pitch,
 * speed follows 2^(semitones / 12).
 */
export function computeLinkedSpeedFromPitch(semitones: number): number {
  const safe = clampRemixPitch(semitones);
  return clampRemixSpeed(Math.pow(2, safe / 12));
}

export function applyRemixPreset(presetId: RemixPresetId): RemixSettings {
  const found = REMIX_PRESETS.find((p) => p.id === presetId) ?? REMIX_PRESETS[0];
  return {
    presetId: found.id,
    ...found.settings,
  };
}

export function isRemixActive(settings: RemixSettings): boolean {
  return (
    Math.abs(settings.speed - 1.0) >= 0.01 ||
    settings.pitchSemitones !== 0 ||
    settings.reverb !== 'off' ||
    settings.bassBoost > 0 ||
    settings.eightD !== 'off' ||
    settings.threeD !== 'off'
  );
}

export function describeActiveRemix(settings: RemixSettings): string {
  if (!isRemixActive(settings)) return 'Normal';
  if (settings.presetId !== 'custom') {
    const found = REMIX_PRESETS.find((p) => p.id === settings.presetId);
    if (found) return found.label;
  }
  const tags: string[] = [];
  if (Math.abs(settings.speed - 1.0) >= 0.01) tags.push(`${settings.speed.toFixed(2)}×`);
  if (settings.reverb !== 'off') tags.push('Reverb');
  if (settings.bassBoost > 0) tags.push(`Bass +${settings.bassBoost}%`);
  if (settings.eightD !== 'off') tags.push('8D');
  if (settings.threeD !== 'off') tags.push('3D');
  return tags.length > 0 ? tags.slice(0, 3).join(' · ') : 'Custom';
}

export function bassBoostPercentToDb(percent: number): number {
  const clamped = clampBassBoost(percent);
  return Math.round((clamped / 100) * 14 * 10) / 10; // 0 dB .. 14 dB lowshelf gain
}

/**
 * Snap requested playback speed to the closest YouTube IFrame supported rate.
 */
export function snapYouTubePlaybackRate(speed: number): number {
  const ytRates = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  const clamped = clampRemixSpeed(speed);
  let closest = 1;
  let minDiff = Infinity;
  for (const r of ytRates) {
    const d = Math.abs(r - clamped);
    if (d < minDiff) {
      minDiff = d;
      closest = r;
    }
  }
  return closest;
}
