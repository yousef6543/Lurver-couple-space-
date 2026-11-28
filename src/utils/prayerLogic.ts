import type { PartnerName } from './spaceLogic.ts';

export type FivePrayerId = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type PrayerSlotId = FivePrayerId | 'sunrise' | 'qiyam';

export type PrayerCalculationMethodId =
  | 'MWL'
  | 'JAKIM'
  | 'EGYPT'
  | 'MAKKAH'
  | 'ISNA'
  | 'KARACHI';

export type AsrJuristicMethod = 'shafi' | 'hanafi';

export type PrayerWidgetStyleId = 'none' | 'compact' | 'progress' | 'ring' | 'list' | 'strip';

export type AdhanSoundId = 'makkah' | 'madinah' | 'mishary' | 'soft_chime' | 'silent' | 'custom';

export interface PrayerCityPreset {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  utcOffsetHours: number;
  tzLabel: string;
  defaultMethod: PrayerCalculationMethodId;
}

export const PRAYER_CITY_PRESETS: readonly PrayerCityPreset[] = [
  { id: 'kuala_lumpur', name: 'Kuala Lumpur', country: 'Malaysia', lat: 3.139, lon: 101.6869, utcOffsetHours: 8, tzLabel: 'Malaysia Time (GMT +08:00)', defaultMethod: 'JAKIM' },
  { id: 'cairo', name: 'Cairo', country: 'Egypt', lat: 30.0444, lon: 31.2357, utcOffsetHours: 2, tzLabel: 'Eastern European Time (GMT +02:00)', defaultMethod: 'EGYPT' },
  { id: 'makkah', name: 'Makkah', country: 'Saudi Arabia', lat: 21.4225, lon: 39.8262, utcOffsetHours: 3, tzLabel: 'Arabian Standard Time (GMT +03:00)', defaultMethod: 'MAKKAH' },
  { id: 'madinah', name: 'Madinah', country: 'Saudi Arabia', lat: 24.4672, lon: 39.6112, utcOffsetHours: 3, tzLabel: 'Arabian Standard Time (GMT +03:00)', defaultMethod: 'MAKKAH' },
  { id: 'riyadh', name: 'Riyadh', country: 'Saudi Arabia', lat: 24.7136, lon: 46.6753, utcOffsetHours: 3, tzLabel: 'Arabian Standard Time (GMT +03:00)', defaultMethod: 'MAKKAH' },
  { id: 'dubai', name: 'Dubai', country: 'UAE', lat: 25.2048, lon: 55.2708, utcOffsetHours: 4, tzLabel: 'Gulf Standard Time (GMT +04:00)', defaultMethod: 'MAKKAH' },
  { id: 'jakarta', name: 'Jakarta', country: 'Indonesia', lat: -6.2088, lon: 106.8456, utcOffsetHours: 7, tzLabel: 'Western Indonesia Time (GMT +07:00)', defaultMethod: 'JAKIM' },
  { id: 'singapore', name: 'Singapore', country: 'Singapore', lat: 1.3521, lon: 103.8198, utcOffsetHours: 8, tzLabel: 'Singapore Time (GMT +08:00)', defaultMethod: 'JAKIM' },
  { id: 'istanbul', name: 'Istanbul', country: 'Turkey', lat: 41.0082, lon: 28.9784, utcOffsetHours: 3, tzLabel: 'Turkey Time (GMT +03:00)', defaultMethod: 'MWL' },
  { id: 'berlin', name: 'Berlin', country: 'Germany', lat: 52.52, lon: 13.405, utcOffsetHours: 1, tzLabel: 'Central European Time (GMT +01:00)', defaultMethod: 'MWL' },
  { id: 'paris', name: 'Paris', country: 'France', lat: 48.8566, lon: 2.3522, utcOffsetHours: 1, tzLabel: 'Central European Time (GMT +01:00)', defaultMethod: 'MWL' },
  { id: 'london', name: 'London', country: 'United Kingdom', lat: 51.5074, lon: -0.1278, utcOffsetHours: 0, tzLabel: 'Greenwich Mean Time (GMT +00:00)', defaultMethod: 'MWL' },
  { id: 'moscow', name: 'Moscow', country: 'Russia', lat: 55.7558, lon: 37.6173, utcOffsetHours: 3, tzLabel: 'Moscow Standard Time (GMT +03:00)', defaultMethod: 'MWL' },
  { id: 'new_york', name: 'New York', country: 'USA', lat: 40.7128, lon: -74.006, utcOffsetHours: -5, tzLabel: 'Eastern Standard Time (GMT -05:00)', defaultMethod: 'ISNA' },
] as const;

export const PRAYER_METHODS: Record<
  PrayerCalculationMethodId,
  { name: string; fajrAngle: number; ishaAngle?: number; ishaMinutesAfterMaghrib?: number }
> = {
  MWL: { name: 'Muslim World League', fajrAngle: 18, ishaAngle: 17 },
  JAKIM: { name: 'JAKIM (Malaysia / SG)', fajrAngle: 20, ishaAngle: 18 },
  EGYPT: { name: 'Egyptian General Authority', fajrAngle: 19.5, ishaAngle: 17.5 },
  MAKKAH: { name: 'Umm Al-Qura (Makkah)', fajrAngle: 18.5, ishaMinutesAfterMaghrib: 90 },
  ISNA: { name: 'ISNA (North America)', fajrAngle: 15, ishaAngle: 15 },
  KARACHI: { name: 'Univ. of Islamic Sciences, Karachi', fajrAngle: 18, ishaAngle: 18 },
};

export interface PrayerLocationConfig {
  cityId: string;
  label: string;
  country: string;
  lat: number;
  lon: number;
  utcOffsetHours: number;
  autoTimezone: boolean;
  tzLabel: string;
  method: PrayerCalculationMethodId;
  asrMethod: AsrJuristicMethod;
}

export interface PrayerNotificationRule {
  enabled: boolean;
  customizeWeekdays: boolean;
  /** 7 booleans for Sun (0) .. Sat (6) */
  weekdays: [boolean, boolean, boolean, boolean, boolean, boolean, boolean];
  adhanSound: AdhanSoundId;
  customSoundName?: string;
  reminderEnabled: boolean;
  reminderMinutesBefore: number;
  snoozeEnabled: boolean;
  snoozeMinutes: number;
  dndEnabled: boolean;
  /** Manual adjustment in minutes (-60..+60) */
  offsetMinutes: number;
}

export type PrayerNotificationMap = Record<PrayerSlotId, PrayerNotificationRule>;

export interface PrayerDayRecord {
  completed: Partial<Record<FivePrayerId, number>>;
}

export interface PrayerReminderLog {
  id: string;
  prayerId: FivePrayerId;
  fromSlot: PartnerName;
  fromName: string;
  message: string;
  createdAt: number;
}

export interface SharedPrayersState {
  bySlot: Partial<Record<PartnerName, Record<string, PrayerDayRecord>>>;
  reminders: PrayerReminderLog[];
  tasbihBySlot?: Partial<Record<PartnerName, { phraseId: string; count: number; target: number }>>;
}

export const FIVE_PRAYERS_ORDER: readonly FivePrayerId[] = [
  'fajr',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
] as const;

export const ALL_PRAYER_SLOTS_ORDER: readonly PrayerSlotId[] = [
  'fajr',
  'sunrise',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
  'qiyam',
] as const;

export function createDefaultNotificationRule(slot: PrayerSlotId): PrayerNotificationRule {
  const isMainFive = slot !== 'sunrise' && slot !== 'qiyam';
  return {
    enabled: isMainFive,
    customizeWeekdays: slot === 'dhuhr',
    weekdays: isMainFive
      ? [true, true, true, true, true, true, true]
      : [false, false, false, false, false, false, false],
    adhanSound: isMainFive ? 'makkah' : 'soft_chime',
    reminderEnabled: isMainFive,
    reminderMinutesBefore: 15,
    snoozeEnabled: true,
    snoozeMinutes: 15,
    dndEnabled: false,
    offsetMinutes: 0,
  };
}

export function createDefaultNotificationMap(): PrayerNotificationMap {
  return {
    fajr: createDefaultNotificationRule('fajr'),
    sunrise: createDefaultNotificationRule('sunrise'),
    dhuhr: createDefaultNotificationRule('dhuhr'),
    asr: createDefaultNotificationRule('asr'),
    maghrib: createDefaultNotificationRule('maghrib'),
    isha: createDefaultNotificationRule('isha'),
    qiyam: createDefaultNotificationRule('qiyam'),
  };
}

export function createEmptyPrayersState(): SharedPrayersState {
  return {
    bySlot: {},
    reminders: [],
    tasbihBySlot: {},
  };
}

export function getDefaultLocationForCurrency(currency?: string | null): PrayerLocationConfig {
  const code = String(currency || 'USD').toUpperCase();
  const cityId =
    code === 'MYR'
      ? 'kuala_lumpur'
      : code === 'EGP'
        ? 'cairo'
        : code === 'SAR'
          ? 'makkah'
          : code === 'AED'
            ? 'dubai'
            : code === 'IDR'
              ? 'jakarta'
              : code === 'SGD'
                ? 'singapore'
                : code === 'TRY'
                  ? 'istanbul'
                  : code === 'GBP'
                    ? 'london'
                    : code === 'EUR'
                      ? 'berlin'
                      : 'makkah';
  const preset = PRAYER_CITY_PRESETS.find((c) => c.id === cityId) ?? PRAYER_CITY_PRESETS[0];
  return {
    cityId: preset.id,
    label: preset.name,
    country: preset.country,
    lat: preset.lat,
    lon: preset.lon,
    utcOffsetHours: preset.utcOffsetHours,
    autoTimezone: false,
    tzLabel: preset.tzLabel,
    method: preset.defaultMethod,
    asrMethod: 'shafi',
  };
}

// ============================================================================
// ASTRONOMICAL PRAYER TIME CALCULATION
// ============================================================================

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

function sinDeg(d: number): number {
  return Math.sin(d * D2R);
}
function cosDeg(d: number): number {
  return Math.cos(d * D2R);
}
function tanDeg(d: number): number {
  return Math.tan(d * D2R);
}
function asinDeg(x: number): number {
  return Math.asin(Math.max(-1, Math.min(1, x))) * R2D;
}
function acosDeg(x: number): number {
  return Math.acos(Math.max(-1, Math.min(1, x))) * R2D;
}
function atan2Deg(y: number, x: number): number {
  return Math.atan2(y, x) * R2D;
}
function acotDeg(x: number): number {
  return Math.atan(1 / x) * R2D;
}
function fixAngle(a: number): number {
  return a - 360 * Math.floor(a / 360);
}
function fixHour(h: number): number {
  return h - 24 * Math.floor(h / 24);
}

function julianDate(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5;
}

function sunPosition(jd: number): { decl: number; eqt: number } {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * sinDeg(g) + 0.02 * sinDeg(2 * g));
  const e = 23.439 - 0.00000036 * D;
  const RA = atan2Deg(cosDeg(e) * sinDeg(L), cosDeg(L)) / 15;
  const eqt = q / 15 - fixHour(RA);
  const decl = asinDeg(sinDeg(e) * sinDeg(L));
  return { decl, eqt };
}

export interface DailyPrayerTimes {
  fajr: number; // minutes since local midnight (0..1439)
  sunrise: number;
  dhuhr: number;
  asr: number;
  maghrib: number;
  isha: number;
  qiyam: number; // last third of the night (0..1439)
}

function clampMinutes(hours: number): number {
  const fixed = fixHour(hours);
  return Math.round(fixed * 60) % 1440;
}

function shiftMinutes(minutes: number, offset: number): number {
  return (((Math.round(minutes + offset)) % 1440) + 1440) % 1440;
}

/**
 * Computes accurate solar prayer times (in local minutes since 00:00) including
 * Qiyam (last third of the night) and optional per-slot manual minute offsets.
 */
export function calculateDailyPrayerTimes(params: {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  lat: number;
  lon: number;
  utcOffsetHours: number;
  method?: PrayerCalculationMethodId;
  asrMethod?: AsrJuristicMethod;
  offsets?: Partial<Record<PrayerSlotId, number>>;
}): DailyPrayerTimes {
  const { year, month, day, lat, lon, utcOffsetHours } = params;
  const methodCfg = PRAYER_METHODS[params.method ?? 'MWL'] ?? PRAYER_METHODS.MWL;
  const asrFactor = params.asrMethod === 'hanafi' ? 2 : 1;

  const baseJd = julianDate(year, month, day) - lon / (15 * 24);

  const midDay = (t: number) => {
    const { eqt } = sunPosition(baseJd + t);
    return fixHour(12 - eqt);
  };

  const sunAngleTime = (angle: number, t: number, ccw: boolean) => {
    const { decl } = sunPosition(baseJd + t);
    const noon = midDay(t);
    const numerator = -sinDeg(angle) - sinDeg(lat) * sinDeg(decl);
    const denominator = cosDeg(lat) * cosDeg(decl);
    const cosH = denominator === 0 ? 0 : numerator / denominator;
    const clampedCos = Math.max(-0.999, Math.min(0.999, cosH));
    const H = acosDeg(clampedCos) / 15;
    return noon + (ccw ? -H : H);
  };

  const asrTime = (t: number) => {
    const { decl } = sunPosition(baseJd + t);
    const noon = midDay(t);
    const alt = acotDeg(asrFactor + tanDeg(Math.abs(lat - decl)));
    const numerator = sinDeg(alt) - sinDeg(lat) * sinDeg(decl);
    const denominator = cosDeg(lat) * cosDeg(decl);
    const cosH = denominator === 0 ? 0 : numerator / denominator;
    const clampedCos = Math.max(-0.999, Math.min(0.999, cosH));
    return noon + acosDeg(clampedCos) / 15;
  };

  let times = {
    fajr: 5 / 24,
    sunrise: 6 / 24,
    dhuhr: 12 / 24,
    asr: 13 / 24,
    maghrib: 18 / 24,
    isha: 18 / 24,
  };

  for (let pass = 0; pass < 2; pass++) {
    const fajrH = sunAngleTime(methodCfg.fajrAngle, times.fajr, true);
    const sunriseH = sunAngleTime(0.833, times.sunrise, true);
    const dhuhrH = midDay(times.dhuhr) + 1 / 60;
    const asrH = asrTime(times.asr);
    const maghribH = sunAngleTime(0.833, times.maghrib, false);
    const ishaH =
      methodCfg.ishaMinutesAfterMaghrib !== undefined
        ? maghribH + methodCfg.ishaMinutesAfterMaghrib / 60
        : sunAngleTime(methodCfg.ishaAngle ?? 17, times.isha, false);

    times = {
      fajr: fajrH / 24,
      sunrise: sunriseH / 24,
      dhuhr: dhuhrH / 24,
      asr: asrH / 24,
      maghrib: maghribH / 24,
      isha: ishaH / 24,
    };
  }

  const tzAdjust = utcOffsetHours - lon / 15;
  const rawFajr = clampMinutes(times.fajr * 24 + tzAdjust);
  const rawSunrise = clampMinutes(times.sunrise * 24 + tzAdjust);
  const rawDhuhr = clampMinutes(times.dhuhr * 24 + tzAdjust);
  const rawAsr = clampMinutes(times.asr * 24 + tzAdjust);
  const rawMaghrib = clampMinutes(times.maghrib * 24 + tzAdjust);
  const rawIsha = clampMinutes(times.isha * 24 + tzAdjust);

  // Last third of the night (between Maghrib and next Fajr)
  const nightDuration = (1440 - rawMaghrib) + rawFajr;
  const rawQiyam = (rawMaghrib + Math.round((nightDuration * 2) / 3)) % 1440;

  const off = params.offsets ?? {};
  return {
    fajr: shiftMinutes(rawFajr, off.fajr ?? 0),
    sunrise: shiftMinutes(rawSunrise, off.sunrise ?? 0),
    dhuhr: shiftMinutes(rawDhuhr, off.dhuhr ?? 0),
    asr: shiftMinutes(rawAsr, off.asr ?? 0),
    maghrib: shiftMinutes(rawMaghrib, off.maghrib ?? 0),
    isha: shiftMinutes(rawIsha, off.isha ?? 0),
    qiyam: shiftMinutes(rawQiyam, off.qiyam ?? 0),
  };
}

export function formatMinutesClock(totalMinutes: number, use24h = false): string {
  const safe = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(safe / 60);
  const m = safe % 60;
  const mm = String(m).padStart(2, '0');
  if (use24h) {
    return `${String(h24).padStart(2, '0')}:${mm}`;
  }
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mm} ${suffix}`;
}

export function computeNextPrayerState(
  times: DailyPrayerTimes,
  nowMinutesWithSec: number
): {
  currentPrayer: FivePrayerId;
  nextPrayer: FivePrayerId;
  previousEvent: PrayerSlotId;
  previousEventTime: number;
  nextPrayerTime: number;
  secondsUntilNext: number;
  progressPercent: number;
  isTomorrowFajr: boolean;
} {
  const orderedFive: Array<{ id: FivePrayerId; min: number }> = [
    { id: 'fajr', min: times.fajr },
    { id: 'dhuhr', min: times.dhuhr },
    { id: 'asr', min: times.asr },
    { id: 'maghrib', min: times.maghrib },
    { id: 'isha', min: times.isha },
  ];

  // Include sunrise & qiyam for accurate "Previous event" readout like the reference dial
  const allEvents: Array<{ id: PrayerSlotId; min: number }> = (
    [
      { id: 'qiyam', min: times.qiyam },
      { id: 'fajr', min: times.fajr },
      { id: 'sunrise', min: times.sunrise },
      { id: 'dhuhr', min: times.dhuhr },
      { id: 'asr', min: times.asr },
      { id: 'maghrib', min: times.maghrib },
      { id: 'isha', min: times.isha },
    ] as Array<{ id: PrayerSlotId; min: number }>
  ).sort((a, b) => a.min - b.min);

  let previousEvent: PrayerSlotId = allEvents[allEvents.length - 1].id;
  let previousEventTime = allEvents[allEvents.length - 1].min;
  for (let i = 0; i < allEvents.length; i++) {
    if (allEvents[i].min <= nowMinutesWithSec) {
      previousEvent = allEvents[i].id;
      previousEventTime = allEvents[i].min;
    }
  }

  for (let i = 0; i < orderedFive.length; i++) {
    if (nowMinutesWithSec < orderedFive[i].min) {
      const prevIdx = i === 0 ? orderedFive.length - 1 : i - 1;
      const diffSec = Math.max(0, Math.round((orderedFive[i].min - nowMinutesWithSec) * 60));
      const spanMin =
        previousEventTime <= orderedFive[i].min
          ? Math.max(1, orderedFive[i].min - previousEventTime)
          : Math.max(1, 1440 - previousEventTime + orderedFive[i].min);
      const elapsedMin =
        previousEventTime <= nowMinutesWithSec
          ? nowMinutesWithSec - previousEventTime
          : 1440 - previousEventTime + nowMinutesWithSec;
      const progressPercent = Math.max(0, Math.min(100, Math.round((elapsedMin / spanMin) * 100)));

      return {
        currentPrayer: orderedFive[prevIdx].id,
        nextPrayer: orderedFive[i].id,
        previousEvent,
        previousEventTime,
        nextPrayerTime: orderedFive[i].min,
        secondsUntilNext: diffSec,
        progressPercent,
        isTomorrowFajr: false,
      };
    }
  }

  const remainingMin = 1440 - nowMinutesWithSec + times.fajr;
  const spanMin = Math.max(1, 1440 - times.isha + times.fajr);
  const elapsedMin = Math.max(0, nowMinutesWithSec - times.isha);
  return {
    currentPrayer: 'isha',
    nextPrayer: 'fajr',
    previousEvent: 'isha',
    previousEventTime: times.isha,
    nextPrayerTime: times.fajr,
    secondsUntilNext: Math.max(0, Math.round(remainingMin * 60)),
    progressPercent: Math.max(0, Math.min(100, Math.round((elapsedMin / spanMin) * 100))),
    isTomorrowFajr: true,
  };
}

/**
 * Maps local minutes (0..1440) onto the 24-hour solar dial where:
 * 12:00 (noon) is at top (0°), 18:00 is right (90°), 00:00 (midnight) is bottom (180°), 06:00 is left (270°).
 */
export function minutesToSolarDialDegrees(minutes: number): number {
  const safe = ((minutes % 1440) + 1440) % 1440;
  return ((safe / 1440) * 360 + 180) % 360;
}

export function formatCountdownHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Calculates Qibla bearing in degrees clockwise from True North (0°..359°)
 * toward the Kaaba in Makkah (21.422487° N, 39.826206° E).
 */
export function calculateQiblaBearing(lat: number, lon: number): number {
  const kaabaLat = 21.422487;
  const kaabaLon = 39.826206;
  const dLon = (kaabaLon - lon) * D2R;
  const y = Math.sin(dLon);
  const x = Math.cos(lat * D2R) * Math.tan(kaabaLat * D2R) - Math.sin(lat * D2R) * Math.cos(dLon);
  const deg = (Math.atan2(y, x) * R2D + 360) % 360;
  return Math.round(deg);
}

/**
 * Calculates great-circle distance in kilometers from (lat, lon) to the Kaaba in Makkah.
 */
export function calculateDistanceToKaabaKm(lat: number, lon: number): number {
  const kaabaLat = 21.422487;
  const kaabaLon = 39.826206;
  const R = 6371;
  const dLat = (kaabaLat - lat) * D2R;
  const dLon = (kaabaLon - lon) * D2R;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat * D2R) * Math.cos(kaabaLat * D2R) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function bearingToCardinal(deg: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 22.5) % 16;
  return dirs[idx];
}

// ============================================================================
// REAL-TIME ISLAMIC (HIJRI) CALENDAR & UPCOMING EVENTS
// ============================================================================

export type IslamicOccasionKey =
  | 'jumuah'
  | 'ramadan_start'
  | 'ramadan'
  | 'laylatul_qadr'
  | 'eid_fitr'
  | 'arafah'
  | 'eid_adha'
  | 'ashura'
  | 'white_days'
  | 'islamic_new_year';

export interface HijriDateInfo {
  formatted: string;
  day: number;
  month: number; // 1..12
  year: number;
  monthName: string;
  occasionKey: IslamicOccasionKey | null;
}

export interface HijriCalendarCell {
  isoDate: string;
  gregorianDay: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  hijri: HijriDateInfo;
  hasEventDot: boolean;
}

export interface UpcomingIslamicEvent {
  occasionKey: IslamicOccasionKey;
  daysUntil: number;
  gregorianDate: Date;
  isoDate: string;
  hijriFormatted: string;
}

const HIJRI_MONTHS_EN = [
  'Muharram',
  'Safar',
  'Rabi al-Awwal',
  'Rabi al-Thani',
  'Jumada al-Ula',
  'Jumada al-Akhirah',
  'Rajab',
  'Sha’ban',
  'Ramadan',
  'Shawwal',
  'Dhu al-Qi’dah',
  'Dhu al-Hijjah',
];

export function gregorianToHijriTabular(date: Date): { day: number; month: number; year: number } {
  const jd = Math.floor(
    julianDate(date.getFullYear(), date.getMonth() + 1, date.getDate()) + 0.5
  );
  const l = jd - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  const l2 = l - 10631 * n + 354;
  const j =
    Math.floor((10985 - l2) / 5316) * Math.floor((50 * l2) / 17719) +
    Math.floor(l2 / 5670) * Math.floor((43 * l2) / 15238);
  const l3 =
    l2 -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29;
  const month = Math.floor((24 * l3) / 709);
  const day = l3 - Math.floor((709 * month) / 24);
  const year = 30 * n + j - 30;
  return { day, month, year };
}

export function getRealTimeHijriDate(date: Date, localeTag = 'en-US'): HijriDateInfo {
  const fallback = gregorianToHijriTabular(date);
  let day = fallback.day;
  let month = fallback.month;
  let year = fallback.year;
  let monthName = HIJRI_MONTHS_EN[Math.max(0, Math.min(11, month - 1))] || 'Muharram';
  let formatted = `${monthName} ${day}, ${year} AH`;

  try {
    const enParts = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    }).formatToParts(date);
    const dPart = Number(enParts.find((p) => p.type === 'day')?.value);
    const mPart = Number(enParts.find((p) => p.type === 'month')?.value);
    const yPart = Number(enParts.find((p) => p.type === 'year')?.value);
    if (Number.isFinite(dPart) && Number.isFinite(mPart) && Number.isFinite(yPart) && yPart > 1300) {
      day = dPart;
      month = mPart;
      year = yPart;
    }

    const localized = new Intl.DateTimeFormat(`${localeTag}-u-ca-islamic-umalqura`, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const parts = localized.formatToParts(date);
    const locMonth = parts.find((p) => p.type === 'month')?.value;
    if (locMonth) monthName = locMonth;
    formatted = localized.format(date);
  } catch {
    // Use tabular fallback cleanly
  }

  let occasionKey: IslamicOccasionKey | null = null;
  if (month === 9 && day === 1) {
    occasionKey = 'ramadan_start';
  } else if (month === 9 && day === 27) {
    occasionKey = 'laylatul_qadr';
  } else if (month === 9) {
    occasionKey = 'ramadan';
  } else if (month === 10 && day >= 1 && day <= 3) {
    occasionKey = 'eid_fitr';
  } else if (month === 12 && day === 9) {
    occasionKey = 'arafah';
  } else if (month === 12 && day >= 10 && day <= 13) {
    occasionKey = 'eid_adha';
  } else if (month === 1 && day === 1) {
    occasionKey = 'islamic_new_year';
  } else if (month === 1 && day === 10) {
    occasionKey = 'ashura';
  } else if (day >= 13 && day <= 15) {
    occasionKey = 'white_days';
  } else if (date.getDay() === 5) {
    occasionKey = 'jumuah';
  }

  return {
    formatted,
    day,
    month,
    year,
    monthName,
    occasionKey,
  };
}

function toIsoLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildHijriMonthGrid(
  year: number,
  monthZeroBased: number,
  today: Date = new Date(),
  localeTag = 'en-US'
): HijriCalendarCell[] {
  const firstOfMonth = new Date(year, monthZeroBased, 1);
  const startDow = firstOfMonth.getDay(); // 0=Sun
  const gridStart = new Date(year, monthZeroBased, 1 - startDow);
  const todayIso = toIsoLocal(today);

  const cells: HijriCalendarCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const isoDate = toIsoLocal(d);
    const hijri = getRealTimeHijriDate(d, localeTag);
    const hasEventDot = Boolean(
      hijri.occasionKey && hijri.occasionKey !== 'jumuah' && hijri.occasionKey !== 'ramadan'
    ) || hijri.day === 1 || (hijri.day >= 13 && hijri.day <= 15);
    cells.push({
      isoDate,
      gregorianDay: d.getDate(),
      inCurrentMonth: d.getMonth() === monthZeroBased,
      isToday: isoDate === todayIso,
      hijri,
      hasEventDot,
    });
  }
  return cells;
}

/**
 * Scans forward up to 360 days from `fromDate` to find upcoming Islamic events
 * (Ayyam al-Bid, Ramadan, Laylatul Qadr, Eid al-Fitr, Arafah, Eid al-Adha, Islamic New Year, Ashura).
 */
export function getUpcomingIslamicEvents(
  fromDate: Date,
  localeTag = 'en-US',
  limit = 5
): UpcomingIslamicEvent[] {
  const results: UpcomingIslamicEvent[] = [];
  const seen = new Set<string>();
  const base = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());

  for (let offset = 1; offset <= 360 && results.length < limit; offset++) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset);
    const hijri = getRealTimeHijriDate(d, localeTag);
    let key: IslamicOccasionKey | null = null;

    if (hijri.month === 9 && hijri.day === 1) key = 'ramadan_start';
    else if (hijri.month === 9 && hijri.day === 27) key = 'laylatul_qadr';
    else if (hijri.month === 10 && hijri.day === 1) key = 'eid_fitr';
    else if (hijri.month === 12 && hijri.day === 9) key = 'arafah';
    else if (hijri.month === 12 && hijri.day === 10) key = 'eid_adha';
    else if (hijri.month === 1 && hijri.day === 1) key = 'islamic_new_year';
    else if (hijri.month === 1 && hijri.day === 10) key = 'ashura';
    else if (hijri.day === 13 && !seen.has('white_days')) key = 'white_days';

    if (key && !seen.has(key)) {
      seen.add(key);
      results.push({
        occasionKey: key,
        daysUntil: offset,
        gregorianDate: d,
        isoDate: toIsoLocal(d),
        hijriFormatted: hijri.formatted,
      });
    }
  }
  return results;
}

export function countCompletedPrayersForDate(
  state: SharedPrayersState | undefined,
  slot: PartnerName,
  isoDate: string
): number {
  const rec = state?.bySlot?.[slot]?.[isoDate]?.completed;
  if (!rec) return 0;
  return FIVE_PRAYERS_ORDER.reduce((acc, id) => (rec[id] ? acc + 1 : acc), 0);
}

export function togglePrayerCompletion(
  prev: SharedPrayersState | undefined,
  slot: PartnerName,
  isoDate: string,
  prayerId: FivePrayerId,
  now = Date.now()
): { next: SharedPrayersState; completedNow: boolean } {
  const base = prev ?? createEmptyPrayersState();
  const slotMap = { ...(base.bySlot?.[slot] ?? {}) };
  const dayRec = { completed: { ...(slotMap[isoDate]?.completed ?? {}) } };
  let completedNow = false;
  if (dayRec.completed[prayerId]) {
    delete dayRec.completed[prayerId];
    completedNow = false;
  } else {
    dayRec.completed[prayerId] = now;
    completedNow = true;
  }
  slotMap[isoDate] = dayRec;

  const sortedDates = Object.keys(slotMap).sort((a, b) => b.localeCompare(a)).slice(0, 45);
  const prunedSlotMap: Record<string, PrayerDayRecord> = {};
  for (const d of sortedDates) prunedSlotMap[d] = slotMap[d];

  return {
    completedNow,
    next: {
      ...base,
      bySlot: {
        ...(base.bySlot ?? {}),
        [slot]: prunedSlotMap,
      },
    },
  };
}

export function appendPrayerReminder(
  prev: SharedPrayersState | undefined,
  reminder: Omit<PrayerReminderLog, 'id' | 'createdAt'>,
  now = Date.now()
): { next: SharedPrayersState; entry: PrayerReminderLog } {
  const base = prev ?? createEmptyPrayersState();
  const entry: PrayerReminderLog = {
    ...reminder,
    id: `prem_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    message: reminder.message.trim().slice(0, 180),
    createdAt: now,
  };
  return {
    entry,
    next: {
      ...base,
      reminders: [entry, ...(base.reminders ?? [])].slice(0, 30),
    },
  };
}
