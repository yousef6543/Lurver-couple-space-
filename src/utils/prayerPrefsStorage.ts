import {
  createDefaultNotificationMap,
  getDefaultLocationForCurrency,
  type AdhanSoundId,
  type PrayerLocationConfig,
  type PrayerNotificationMap,
  type PrayerSlotId,
  type PrayerWidgetStyleId,
} from './prayerLogic';

export interface LocalPrayerPrefs {
  location: PrayerLocationConfig;
  notifications: PrayerNotificationMap;
  widgetStyle: PrayerWidgetStyleId;
  use24h: boolean;
}

const PREFS_KEY_PREFIX = 'ss-prayer-prefs-v1-';
const PREFS_EVENT = 'ss-prayer-prefs-updated';

export function loadLocalPrayerPrefs(uid: string | null | undefined, currency?: string | null): LocalPrayerPrefs {
  const defaultLoc = getDefaultLocationForCurrency(currency);
  const defaults: LocalPrayerPrefs = {
    location: defaultLoc,
    notifications: createDefaultNotificationMap(),
    widgetStyle: 'progress',
    use24h: false,
  };
  if (!uid || typeof window === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(`${PREFS_KEY_PREFIX}${uid}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<LocalPrayerPrefs>;
    return {
      location: { ...defaultLoc, ...(parsed.location ?? {}) },
      notifications: {
        ...createDefaultNotificationMap(),
        ...(parsed.notifications ?? {}),
      },
      widgetStyle: parsed.widgetStyle ?? defaults.widgetStyle,
      use24h: Boolean(parsed.use24h),
    };
  } catch {
    return defaults;
  }
}

export function saveLocalPrayerPrefs(uid: string | null | undefined, prefs: LocalPrayerPrefs): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${PREFS_KEY_PREFIX}${uid}`, JSON.stringify(prefs));
    window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: { uid, prefs } }));
  } catch {
    // Ignore storage quota errors
  }
}

export function subscribeLocalPrayerPrefs(
  uid: string | null | undefined,
  cb: (prefs: LocalPrayerPrefs) => void
): () => void {
  if (!uid || typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const detail = (ev as CustomEvent<{ uid?: string; prefs?: LocalPrayerPrefs }>).detail;
    if (detail?.uid === uid && detail.prefs) {
      cb(detail.prefs);
    }
  };
  window.addEventListener(PREFS_EVENT, handler);
  return () => window.removeEventListener(PREFS_EVENT, handler);
}

export function extractOffsetsMap(notifs: PrayerNotificationMap): Partial<Record<PrayerSlotId, number>> {
  return {
    fajr: notifs.fajr?.offsetMinutes ?? 0,
    sunrise: notifs.sunrise?.offsetMinutes ?? 0,
    dhuhr: notifs.dhuhr?.offsetMinutes ?? 0,
    asr: notifs.asr?.offsetMinutes ?? 0,
    maghrib: notifs.maghrib?.offsetMinutes ?? 0,
    isha: notifs.isha?.offsetMinutes ?? 0,
    qiyam: notifs.qiyam?.offsetMinutes ?? 0,
  };
}

let activeCustomAudioUrl: string | null = null;
let activeCustomAudioEl: HTMLAudioElement | null = null;

export function setCustomAdhanFile(file: File): string {
  if (activeCustomAudioUrl) {
    URL.revokeObjectURL(activeCustomAudioUrl);
  }
  activeCustomAudioUrl = URL.createObjectURL(file);
  return file.name;
}

/**
 * Plays a gentle synthesized Adhan-inspired maqam chime or the user's imported audio file.
 */
export function previewPrayerSound(sound: AdhanSoundId): void {
  if (sound === 'silent' || typeof window === 'undefined') return;

  if (activeCustomAudioEl) {
    activeCustomAudioEl.pause();
    activeCustomAudioEl = null;
  }

  if (sound === 'custom' && activeCustomAudioUrl) {
    try {
      const audio = new Audio(activeCustomAudioUrl);
      audio.volume = 0.7;
      activeCustomAudioEl = audio;
      void audio.play().catch(() => undefined);
      return;
    } catch {
      // Fallback to gentle chime
    }
  }

  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notesBySound: Record<Exclude<AdhanSoundId, 'silent' | 'custom'>, number[]> = {
      makkah: [293.66, 329.63, 392.0, 440.0, 392.0],
      madinah: [261.63, 311.13, 349.23, 392.0, 349.23],
      mishary: [329.63, 392.0, 440.0, 493.88, 440.0],
      soft_chime: [523.25, 659.25, 783.99],
    };
    const freqs = notesBySound[sound === 'custom' ? 'soft_chime' : sound] ?? notesBySound.soft_chime;
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.24;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.46);
    });
  } catch {
    // Ignore audio context autoplay errors
  }
}
