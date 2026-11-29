import type { PartnerName } from './spaceLogic.ts';

// ---------------------------------------------------------------------------
// 1. Weather & Sky Window Domain Logic (Open-Meteo WMO codes)
// ---------------------------------------------------------------------------
export type WeatherConditionKind =
  | 'clear'
  | 'partly-cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'storm';

export interface WeatherSnapshot {
  city: string;
  country?: string;
  latitude: number;
  longitude: number;
  temperatureC: number;
  feelsLikeC: number;
  humidity: number;
  windKmh: number;
  weatherCode: number;
  conditionLabel: string;
  conditionKind: WeatherConditionKind;
  isDay: boolean;
  timezone: string;
  highC?: number;
  lowC?: number;
  updatedAt: number;
}

export function describeWmoWeatherCode(code: number): {
  label: string;
  kind: WeatherConditionKind;
} {
  if (code === 0) return { label: 'Clear sky', kind: 'clear' };
  if (code === 1 || code === 2) return { label: 'Partly cloudy', kind: 'partly-cloudy' };
  if (code === 3) return { label: 'Overcast', kind: 'cloudy' };
  if (code === 45 || code === 48) return { label: 'Misty fog', kind: 'fog' };
  if (code >= 51 && code <= 57) return { label: 'Light drizzle', kind: 'drizzle' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label: 'Rain showers', kind: 'rain' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: 'Snowfall', kind: 'snow' };
  if (code >= 95) return { label: 'Thunderstorm', kind: 'storm' };
  return { label: 'Calm sky', kind: 'partly-cloudy' };
}

export function getSkyBackdropGradient(kind: WeatherConditionKind, isDay: boolean): string {
  if (!isDay) {
    if (kind === 'storm' || kind === 'rain') {
      return 'linear-gradient(135deg, rgba(15,23,42,0.88) 0%, rgba(30,41,59,0.82) 55%, rgba(49,46,129,0.72) 100%)';
    }
    return 'linear-gradient(135deg, rgba(15,23,42,0.84) 0%, rgba(28,39,66,0.78) 55%, rgba(55,48,107,0.68) 100%)';
  }
  switch (kind) {
    case 'clear':
      return 'linear-gradient(135deg, rgba(14,116,144,0.72) 0%, rgba(56,189,248,0.52) 55%, rgba(251,191,36,0.34) 100%)';
    case 'partly-cloudy':
      return 'linear-gradient(135deg, rgba(30,64,115,0.68) 0%, rgba(59,130,176,0.52) 60%, rgba(148,163,184,0.42) 100%)';
    case 'rain':
    case 'drizzle':
      return 'linear-gradient(135deg, rgba(30,41,59,0.78) 0%, rgba(51,65,85,0.66) 55%, rgba(71,85,105,0.56) 100%)';
    case 'storm':
      return 'linear-gradient(135deg, rgba(17,24,39,0.88) 0%, rgba(55,48,107,0.72) 100%)';
    case 'snow':
      return 'linear-gradient(135deg, rgba(71,85,105,0.65) 0%, rgba(148,163,184,0.55) 100%)';
    default:
      return 'linear-gradient(135deg, rgba(39,52,73,0.72) 0%, rgba(71,85,105,0.58) 100%)';
  }
}

export function formatTimeInTimezone(timezone: string, now: Date = new Date()): string {
  try {
    return now.toLocaleTimeString('en-US', {
      timeZone: timezone,
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
}

// ---------------------------------------------------------------------------
// 2. Couple Mood & Status Check-in + Partner Sky Sync
// ---------------------------------------------------------------------------
export type PartnerMoodId =
  | 'studying'
  | 'free_to_call'
  | 'resting'
  | 'praying'
  | 'listening'
  | 'missing_you'
  | 'working'
  | 'cozy';

export interface PartnerMoodPreset {
  id: PartnerMoodId;
  emoji: string;
  label: string;
  tint: string;
}

export const PARTNER_MOOD_PRESETS: PartnerMoodPreset[] = [
  { id: 'free_to_call', emoji: '📞', label: 'Free to call', tint: '#16a34a' },
  { id: 'studying', emoji: '📚', label: 'Studying', tint: '#2563eb' },
  { id: 'listening', emoji: '🎧', label: 'Listening to music', tint: '#9333ea' },
  { id: 'resting', emoji: '🌙', label: 'Resting', tint: '#4f46e5' },
  { id: 'praying', emoji: '🤲', label: 'Praying', tint: '#0d9488' },
  { id: 'missing_you', emoji: '💗', label: 'Missing you', tint: '#e11d48' },
  { id: 'working', emoji: '💻', label: 'Working', tint: '#d97706' },
  { id: 'cozy', emoji: '☕', label: 'Cozy break', tint: '#b45309' },
];

export interface PartnerMoodStatus {
  moodId: PartnerMoodId;
  customNote: string;
  updatedAt: number;
  city?: string;
  timezone?: string;
  temperatureC?: number;
  weatherKind?: WeatherConditionKind;
  isDay?: boolean;
}

export type SharedMoodMap = Partial<Record<PartnerName, PartnerMoodStatus>>;

export function getMoodPreset(moodId?: string): PartnerMoodPreset {
  return PARTNER_MOOD_PRESETS.find((m) => m.id === moodId) || PARTNER_MOOD_PRESETS[0];
}

// ---------------------------------------------------------------------------
// 3. Time-Capsule Letters ("Open When...")
// ---------------------------------------------------------------------------
export type CapsuleTriggerType = 'date' | 'anniversary' | 'mood';

export interface TimeCapsuleLetter {
  id: string;
  author: PartnerName;
  title: string;
  body: string;
  triggerType: CapsuleTriggerType;
  unlockDate?: string; // YYYY-MM-DD when triggerType === 'date'
  moodTrigger?: string; // e.g. "Open when you miss me"
  photoDataUrl?: string;
  voiceDataUrl?: string;
  voiceDurationSec?: number;
  envelopeTint: string;
  openedAt?: number | null;
  openedBy?: PartnerName | null;
  createdAt: number;
}

export const CAPSULE_MOOD_TRIGGERS = [
  'Open when you miss me',
  'Open after a hard exam',
  'Open when you need a smile',
  'Open on a sleepless night',
  'Open when you feel proud of yourself',
  'Open before our next trip',
] as const;

export const CAPSULE_ENVELOPE_TINTS = [
  '#e11d48',
  '#7c3aed',
  '#0d9488',
  '#d97706',
  '#2563eb',
  '#be185d',
] as const;

export function evaluateCapsuleLock(
  capsule: TimeCapsuleLetter,
  anniversaryDate: string,
  now: Date = new Date()
): { unlocked: boolean; reason: string; daysRemaining: number } {
  if (capsule.openedAt) {
    return { unlocked: true, reason: 'Opened', daysRemaining: 0 };
  }
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  if (capsule.triggerType === 'mood') {
    return {
      unlocked: true,
      reason: capsule.moodTrigger || 'Open whenever the moment feels right',
      daysRemaining: 0,
    };
  }

  if (capsule.triggerType === 'anniversary') {
    if (!anniversaryDate || anniversaryDate.length < 10) {
      return { unlocked: true, reason: 'Set an anniversary date or open now', daysRemaining: 0 };
    }
    const mmdd = anniversaryDate.slice(5, 10);
    const currentMmdd = todayStr.slice(5, 10);
    if (mmdd === currentMmdd) {
      return { unlocked: true, reason: 'Happy Anniversary — ready to unseal!', daysRemaining: 0 };
    }
    const [m, d] = mmdd.split('-').map(Number);
    let nextAnniv = new Date(now.getFullYear(), (m || 1) - 1, d || 1);
    if (nextAnniv.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) {
      nextAnniv = new Date(now.getFullYear() + 1, (m || 1) - 1, d || 1);
    }
    const diffDays = Math.max(
      1,
      Math.ceil(
        (nextAnniv.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
          86400000
      )
    );
    return {
      unlocked: false,
      reason: `Unlocks on anniversary (${diffDays}d left)`,
      daysRemaining: diffDays,
    };
  }

  // Date trigger
  const target = (capsule.unlockDate || '').trim();
  if (!target || todayStr >= target) {
    return { unlocked: true, reason: 'Ready to unseal', daysRemaining: 0 };
  }
  const targetDate = new Date(`${target}T00:00:00`);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.max(1, Math.ceil((targetDate.getTime() - todayStart.getTime()) / 86400000));
  return {
    unlocked: false,
    reason: `Locked until ${target} (${diffDays}d left)`,
    daysRemaining: diffDays,
  };
}

// ---------------------------------------------------------------------------
// 4. Daily Couple Question & Gratitude Streak
// ---------------------------------------------------------------------------
export interface DailyQuestionEntry {
  date: string; // YYYY-MM-DD
  prompt: string;
  category: 'Deep' | 'Playful' | 'Gratitude' | 'Dreams';
  answers: Partial<Record<PartnerName, { text: string; answeredAt: number }>>;
}

export interface GratitudeNoteItem {
  id: string;
  date: string;
  author: PartnerName;
  text: string;
  createdAt: number;
}

export interface SharedDailyQuestionsState {
  entries: DailyQuestionEntry[];
  gratitudeNotes: GratitudeNoteItem[];
}

export const DAILY_COUPLE_PROMPTS: Array<{
  prompt: string;
  category: DailyQuestionEntry['category'];
}> = [
  { prompt: 'What small moment today made you think of me?', category: 'Gratitude' },
  { prompt: 'If we could teleport anywhere for dinner tonight, where are we sitting?', category: 'Playful' },
  { prompt: 'What is one thing you appreciate about how we handle tough days together?', category: 'Deep' },
  { prompt: 'Which song instantly reminds you of us right now?', category: 'Playful' },
  { prompt: 'Describe a cozy Sunday morning in our future home.', category: 'Dreams' },
  { prompt: 'What is something I did recently that made you feel truly cared for?', category: 'Gratitude' },
  { prompt: 'If we opened a tiny café together, what would our signature drink be called?', category: 'Playful' },
  { prompt: 'What is one dream you want us to cheer each other on for this year?', category: 'Dreams' },
  { prompt: 'Which memory of ours would you replay in slow motion if you could?', category: 'Deep' },
  { prompt: 'Name one tiny habit of mine you secretly find endearing.', category: 'Playful' },
  { prompt: 'What helps you feel most calm when life gets loud?', category: 'Deep' },
  { prompt: 'What is a new skill or hobby you would love for us to learn side-by-side?', category: 'Dreams' },
  { prompt: 'What are you most grateful for in your life today?', category: 'Gratitude' },
  { prompt: 'Pick our next movie genre and our dream snack combo for a cozy watch party.', category: 'Playful' },
  { prompt: 'When did you last feel genuinely proud of yourself?', category: 'Deep' },
  { prompt: 'If we wrote a postcard to ourselves 5 years from now, what would it say?', category: 'Dreams' },
  { prompt: 'What is one kind thing you want to do for yourself this week?', category: 'Gratitude' },
  { prompt: 'Which season feels the most like "us" and why?', category: 'Deep' },
  { prompt: 'What is the funniest inside joke or moment we share?', category: 'Playful' },
  { prompt: 'What place on our bucket list should we plan first?', category: 'Dreams' },
];

export function getPromptForIsoDate(isoDate: string): {
  prompt: string;
  category: DailyQuestionEntry['category'];
} {
  let hash = 0;
  for (let i = 0; i < isoDate.length; i++) {
    hash = (hash * 31 + isoDate.charCodeAt(i)) >>> 0;
  }
  return DAILY_COUPLE_PROMPTS[hash % DAILY_COUPLE_PROMPTS.length];
}

export function isDailyEntryRevealed(entry: DailyQuestionEntry | undefined): boolean {
  if (!entry) return false;
  return Boolean(entry.answers.Syasya?.text.trim() && entry.answers.Yousef?.text.trim());
}

export function computeDailyStreak(entries: DailyQuestionEntry[], todayIso: string): number {
  const completedDates = new Set(
    entries
      .filter((e) => Boolean(e.answers.Syasya?.text.trim() || e.answers.Yousef?.text.trim()))
      .map((e) => e.date)
  );
  if (completedDates.size === 0) return 0;

  const parseIso = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  };
  const fmt = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

  let cursor = parseIso(todayIso);
  if (!completedDates.has(todayIso)) {
    // Allow streak to continue if yesterday was completed
    cursor.setDate(cursor.getDate() - 1);
    if (!completedDates.has(fmt(cursor))) return 0;
  }

  let streak = 0;
  while (completedDates.has(fmt(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

// ---------------------------------------------------------------------------
// 5. Couple Decision Spinner & Date-Night Deck
// ---------------------------------------------------------------------------
export type WheelCategoryId = 'watch' | 'eat' | 'study' | 'date';

export interface WheelOptionItem {
  id: string;
  label: string;
  addedBy: PartnerName | 'Both';
  color: string;
}

export interface SharedDecisionWheelState {
  activeCategory: WheelCategoryId;
  optionsByCategory: Record<WheelCategoryId, WheelOptionItem[]>;
  lastSpin?: {
    id: string;
    category: WheelCategoryId;
    winnerLabel: string;
    targetAngle: number;
    spunBy: PartnerName;
    spunAt: number;
  } | null;
}

export const WHEEL_SLICE_COLORS = [
  '#e11d48',
  '#2563eb',
  '#0d9488',
  '#d97706',
  '#7c3aed',
  '#db2777',
  '#059669',
  '#4f46e5',
] as const;

export function createDefaultDecisionWheelState(): SharedDecisionWheelState {
  return {
    activeCategory: 'date',
    optionsByCategory: {
      date: [
        { id: 'd1', label: 'Cozy Movie + Tea', addedBy: 'Both', color: WHEEL_SLICE_COLORS[0] },
        { id: 'd2', label: 'Cook Same Meal on Call', addedBy: 'Both', color: WHEEL_SLICE_COLORS[1] },
        { id: 'd3', label: 'Pictionary Battle', addedBy: 'Both', color: WHEEL_SLICE_COLORS[2] },
        { id: 'd4', label: 'Playlist Swap Night', addedBy: 'Both', color: WHEEL_SLICE_COLORS[3] },
        { id: 'd5', label: 'Dream Trip Planning', addedBy: 'Both', color: WHEEL_SLICE_COLORS[4] },
        { id: 'd6', label: 'Late-Night Q&A Walk', addedBy: 'Both', color: WHEEL_SLICE_COLORS[5] },
      ],
      watch: [
        { id: 'w1', label: 'Studio Ghibli Comfort', addedBy: 'Both', color: WHEEL_SLICE_COLORS[0] },
        { id: 'w2', label: 'Travel Vlog Episode', addedBy: 'Both', color: WHEEL_SLICE_COLORS[1] },
        { id: 'w3', label: 'Comedy Special', addedBy: 'Both', color: WHEEL_SLICE_COLORS[2] },
        { id: 'w4', label: 'Mystery Thriller', addedBy: 'Both', color: WHEEL_SLICE_COLORS[3] },
        { id: 'w5', label: 'Nature Documentary', addedBy: 'Both', color: WHEEL_SLICE_COLORS[4] },
      ],
      eat: [
        { id: 'e1', label: 'Ramen / Noodles', addedBy: 'Both', color: WHEEL_SLICE_COLORS[0] },
        { id: 'e2', label: 'Shawarma / Grill', addedBy: 'Both', color: WHEEL_SLICE_COLORS[1] },
        { id: 'e3', label: 'Homemade Pasta', addedBy: 'Both', color: WHEEL_SLICE_COLORS[2] },
        { id: 'e4', label: 'Sushi / Rice Bowl', addedBy: 'Both', color: WHEEL_SLICE_COLORS[3] },
        { id: 'e5', label: 'Dessert + Coffee Run', addedBy: 'Both', color: WHEEL_SLICE_COLORS[4] },
      ],
      study: [
        { id: 's1', label: '25m Pomodoro Sprint', addedBy: 'Both', color: WHEEL_SLICE_COLORS[0] },
        { id: 's2', label: '50m Deep Focus Block', addedBy: 'Both', color: WHEEL_SLICE_COLORS[1] },
        { id: 's3', label: 'Flashcard Quiz Each Other', addedBy: 'Both', color: WHEEL_SLICE_COLORS[2] },
        { id: 's4', label: 'Summarize 1 Chapter', addedBy: 'Both', color: WHEEL_SLICE_COLORS[3] },
        { id: 's5', label: 'Clear 3 Quick Tasks', addedBy: 'Both', color: WHEEL_SLICE_COLORS[4] },
      ],
    },
    lastSpin: null,
  };
}

export function computeWheelSpinTarget(
  options: WheelOptionItem[],
  currentRotationDeg: number,
  randomUnit: number = Math.random()
): { winnerIndex: number; winnerLabel: string; targetAngle: number } {
  const safeCount = Math.max(1, options.length);
  const clampedRand = Math.max(0, Math.min(0.999999, randomUnit));
  const winnerIndex = Math.floor(clampedRand * safeCount);
  const sliceDeg = 360 / safeCount;
  // Pointer sits at top (0 deg / 360 deg); align slice center with top pointer
  const sliceCenterDeg = winnerIndex * sliceDeg + sliceDeg / 2;
  const desiredMod = (360 - (sliceCenterDeg % 360)) % 360;
  const baseSpins = Math.floor(currentRotationDeg / 360) * 360 + 5 * 360;
  const targetAngle = baseSpins + desiredMod;
  return {
    winnerIndex,
    winnerLabel: options[winnerIndex]?.label || '',
    targetAngle,
  };
}

// ---------------------------------------------------------------------------
// 6. Shared Live Canvas / Doodle Desk + Tic-Tac-Toe + Pictionary
// ---------------------------------------------------------------------------
export interface DoodlePoint {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface DoodleStroke {
  id: string;
  author: PartnerName;
  color: string;
  size: number;
  kind: 'pen' | 'eraser' | 'heart';
  points: DoodlePoint[];
  createdAt: number;
}

export type TicTacToeCell = '' | 'X' | 'O';

export interface TicTacToeState {
  board: TicTacToeCell[];
  nextTurn: 'X' | 'O';
  winner: 'X' | 'O' | 'draw' | null;
  scores: { X: number; O: number };
}

export interface PictionaryState {
  active: boolean;
  word: string;
  drawer: PartnerName;
  roundStartedAt: number;
  solvedCount: number;
}

export interface SharedDoodleState {
  strokes: DoodleStroke[];
  ttt: TicTacToeState;
  pictionary: PictionaryState;
}

export const PICTIONARY_WORDS = [
  'Coffee cup', 'Crescent moon', 'Rainy window', 'Paper airplane', 'Campfire',
  'Polaroid camera', 'Headphones', 'Sunflower', 'Cat napping', 'Hot air balloon',
  'Starry night', 'Bookshelf', 'Bicycle', 'Ice cream cone', 'Lighthouse',
  'Ocean wave', 'Mountain sunrise', 'Love letter', 'Pizza slice', 'Umbrella',
] as const;

export function createEmptyDoodleState(): SharedDoodleState {
  return {
    strokes: [],
    ttt: {
      board: ['', '', '', '', '', '', '', '', ''],
      nextTurn: 'X',
      winner: null,
      scores: { X: 0, O: 0 },
    },
    pictionary: {
      active: false,
      word: PICTIONARY_WORDS[0],
      drawer: 'Syasya',
      roundStartedAt: 0,
      solvedCount: 0,
    },
  };
}

export function mergeDoodleStrokeIdempotent(
  strokes: DoodleStroke[],
  incoming: DoodleStroke,
  maxStrokes = 140
): DoodleStroke[] {
  if (!incoming || !incoming.id) return strokes;
  if (strokes.some((s) => s.id === incoming.id)) return strokes;
  return [...strokes, incoming].slice(-maxStrokes);
}

export function evaluateTicTacToeWinner(board: TicTacToeCell[]): 'X' | 'O' | 'draw' | null {
  const lines = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];
  for (const [a, b, c] of lines) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a] as 'X' | 'O';
    }
  }
  if (board.every((cell) => cell !== '')) return 'draw';
  return null;
}

// ---------------------------------------------------------------------------
// 7. Shared Watch-Together Mini Cinema State
// ---------------------------------------------------------------------------
export interface SharedCinemaState {
  videoId: string | null;
  title: string;
  channelTitle: string;
  status: 'playing' | 'paused';
  positionSec: number;
  startedAt: number | null;
  updatedAt: number;
  updatedBy: PartnerName;
}

export function createEmptyCinemaState(): SharedCinemaState {
  return {
    videoId: null,
    title: '',
    channelTitle: '',
    status: 'paused',
    positionSec: 0,
    startedAt: null,
    updatedAt: 0,
    updatedBy: 'Syasya',
  };
}

// ---------------------------------------------------------------------------
// 8. Memory Polaroid Scrapbook & World Bucket-List Map
// ---------------------------------------------------------------------------
export interface MemoryMapPin {
  id: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
  status: 'visited' | 'wishlist';
  note: string;
  memoryId?: string;
  addedBy: PartnerName;
  createdAt: number;
}

export interface PolaroidCardPosition {
  xPct: number; // 5..78
  yPct: number; // 5..72
  rotateDeg: number; // -8..8
}

export function latLngToMapPercent(lat: number, lng: number): { xPct: number; yPct: number } {
  const safeLat = Math.max(-85, Math.min(85, Number(lat) || 0));
  const safeLng = Math.max(-180, Math.min(180, Number(lng) || 0));
  const xPct = ((safeLng + 180) / 360) * 100;
  const yPct = ((90 - safeLat) / 180) * 100;
  return {
    xPct: Number(xPct.toFixed(2)),
    yPct: Number(yPct.toFixed(2)),
  };
}

export function mapPercentToLatLng(xPct: number, yPct: number): { lat: number; lng: number } {
  const clampedX = Math.max(0, Math.min(100, xPct));
  const clampedY = Math.max(0, Math.min(100, yPct));
  const lng = (clampedX / 100) * 360 - 180;
  const lat = 90 - (clampedY / 100) * 180;
  return {
    lat: Number(Math.max(-85, Math.min(85, lat)).toFixed(2)),
    lng: Number(Math.max(-180, Math.min(180, lng)).toFixed(2)),
  };
}

export const WORLD_BUCKET_CITY_PRESETS: Array<{
  name: string;
  country: string;
  lat: number;
  lng: number;
}> = [
  { name: 'Kuala Lumpur', country: 'Malaysia', lat: 3.14, lng: 101.69 },
  { name: 'Cairo', country: 'Egypt', lat: 30.04, lng: 31.24 },
  { name: 'Makkah', country: 'Saudi Arabia', lat: 21.42, lng: 39.83 },
  { name: 'Istanbul', country: 'Türkiye', lat: 41.01, lng: 28.98 },
  { name: 'Kyoto', country: 'Japan', lat: 35.01, lng: 135.77 },
  { name: 'Paris', country: 'France', lat: 48.86, lng: 2.35 },
  { name: 'Interlaken', country: 'Switzerland', lat: 46.69, lng: 7.86 },
  { name: 'Maldives', country: 'Maldives', lat: 3.2, lng: 73.22 },
  { name: 'London', country: 'United Kingdom', lat: 51.51, lng: -0.13 },
  { name: 'New York', country: 'USA', lat: 40.71, lng: -74.01 },
];

// ---------------------------------------------------------------------------
// 9. Smart Spawn Avoidance for Floating Notes vs Docked YouTube Window
// ---------------------------------------------------------------------------
export interface RectBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function rectsOverlap(a: RectBox, b: RectBox, padding = 14): boolean {
  return !(
    a.x + a.width + padding <= b.x ||
    b.x + b.width + padding <= a.x ||
    a.y + a.height + padding <= b.y ||
    b.y + b.height + padding <= a.y
  );
}

export function computeSmartNoteSpawnPosition(
  preferred: RectBox,
  avoidRect: RectBox | null,
  viewportWidth: number,
  viewportHeight: number
): { x: number; y: number } {
  const clamp = (x: number, y: number) => ({
    x: Math.round(Math.max(16, Math.min(Math.max(16, viewportWidth - preferred.width - 16), x))),
    y: Math.round(Math.max(76, Math.min(Math.max(76, viewportHeight - preferred.height - 104), y))),
  });

  const initial = clamp(preferred.x, preferred.y);
  if (!avoidRect || !rectsOverlap({ ...preferred, ...initial }, avoidRect)) {
    return initial;
  }

  const candidates: Array<{ x: number; y: number }> = [
    // Left of the floating player
    clamp(avoidRect.x - preferred.width - 20, initial.y),
    // Below the floating player
    clamp(initial.x, avoidRect.y + avoidRect.height + 20),
    // Right of the floating player
    clamp(avoidRect.x + avoidRect.width + 20, initial.y),
    // Above the floating player
    clamp(initial.x, avoidRect.y - preferred.height - 20),
    // Center-left safe fallback
    clamp(Math.round(viewportWidth * 0.28), Math.round(viewportHeight * 0.22)),
    // Center-bottom safe fallback
    clamp(Math.round(viewportWidth * 0.32), Math.round(viewportHeight * 0.45)),
  ];

  for (const cand of candidates) {
    if (!rectsOverlap({ ...preferred, ...cand }, avoidRect)) {
      return cand;
    }
  }
  return candidates[0];
}
