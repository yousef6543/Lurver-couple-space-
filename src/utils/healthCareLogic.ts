import { toIsoDate, type PartnerName } from './spaceLogic.ts';

// ============================================================================
// 1. PERIOD & CYCLE TRACKING TYPES & PURE ALGORITHMS
// ============================================================================

export type FlowIntensity = 'none' | 'spotting' | 'light' | 'medium' | 'heavy';
export type CyclePhaseId = 'period' | 'follicular' | 'fertile' | 'ovulation' | 'luteal';

export interface PeriodDailyLog {
  date: string; // YYYY-MM-DD
  flow: FlowIntensity;
  symptoms: string[];
  mood?: string;
  note?: string;
  updatedBy: PartnerName;
  updatedAt: number;
}

export interface VitalEntry {
  id: string;
  date: string; // YYYY-MM-DD
  value: number;
  note?: string;
}

export interface PeriodCycleState {
  cycleLengthDays: number; // default 28 (21..45)
  periodLengthDays: number; // default 4 (2..10)
  loggedPeriodDates: string[]; // sorted unique YYYY-MM-DD dates with flow
  dailyLogs: Record<string, PeriodDailyLog>;
  currentMoment: string;
  currentMomentUpdatedAt: number;
  currentMomentBy: PartnerName;
  comfortLevel: 'low' | 'neutral' | 'high';
  partnerSupportNote: string;
  partnerSupportUpdatedAt: number;
  weightLogs: VitalEntry[];
  temperatureLogs: VitalEntry[];
}

export interface CycleSpan {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  periodDays: number;
  cycleLength: number | null; // days until next period start, null for most recent
}

export interface CycleStatusSummary {
  hasData: boolean;
  lastPeriodStart: string | null;
  cycleDay: number;
  phase: CyclePhaseId;
  phaseLabel: string;
  isOnPeriod: boolean;
  periodDayNumber: number;
  daysUntilNextPeriod: number;
  nextPeriodDate: string | null;
  ovulationDate: string | null;
  daysUntilOvulation: number;
  fertileStartDate: string | null;
  fertileEndDate: string | null;
  conceptionChance: 'Low' | 'Medium' | 'High';
  partnerTip: string;
  averagePeriodDays: number;
  averageCycleDays: number;
  history: CycleSpan[];
}

export const PERIOD_MOMENT_OPTIONS = [
  'Thinking of you',
  'Feeling low',
  'Okay',
  'Good',
  'Missing your voice',
  'Need cuddles',
  'Resting',
  'Craving sweets',
] as const;

export const PERIOD_SYMPTOM_OPTIONS = [
  'Cramps',
  'Fatigue',
  'Headache',
  'Bloating',
  'Backache',
  'Mood swings',
  'Tender',
  'Cravings',
  'Low energy',
  'Peaceful',
] as const;

export function parseIsoDateLocal(iso: string): Date | null {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  if (y < 1970 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return new Date(y, m - 1, d);
}

export function addDaysIso(iso: string, deltaDays: number): string {
  const d = parseIsoDateLocal(iso);
  if (!d) return iso;
  d.setDate(d.getDate() + deltaDays);
  return toIsoDate(d);
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = parseIsoDateLocal(fromIso);
  const b = parseIsoDateLocal(toIso);
  if (!a || !b) return 0;
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

/**
 * Groups consecutive (or 1-day gap) period dates into distinct menstrual cycles,
 * newest first.
 */
export function groupPeriodCycles(loggedDates: string[]): CycleSpan[] {
  const uniqueSorted = Array.from(new Set(loggedDates))
    .filter((d) => parseIsoDateLocal(d) !== null)
    .sort((a, b) => a.localeCompare(b));

  if (uniqueSorted.length === 0) return [];

  const spans: Array<{ start: string; end: string; days: number }> = [];
  let curStart = uniqueSorted[0];
  let curEnd = uniqueSorted[0];
  let curDays = 1;

  for (let i = 1; i < uniqueSorted.length; i++) {
    const prev = uniqueSorted[i - 1];
    const next = uniqueSorted[i];
    const gap = diffDaysIso(prev, next);
    if (gap <= 2) {
      curEnd = next;
      curDays = diffDaysIso(curStart, curEnd) + 1;
    } else {
      spans.push({ start: curStart, end: curEnd, days: curDays });
      curStart = next;
      curEnd = next;
      curDays = 1;
    }
  }
  spans.push({ start: curStart, end: curEnd, days: curDays });

  const withLengths: CycleSpan[] = spans.map((s, idx) => {
    const nextSpan = spans[idx + 1];
    const len = nextSpan ? diffDaysIso(s.start, nextSpan.start) : null;
    return {
      startDate: s.start,
      endDate: s.end,
      periodDays: Math.max(1, s.days),
      cycleLength: len !== null && len >= 14 && len <= 60 ? len : null,
    };
  });

  return withLengths.reverse();
}

export function computeCycleStatus(
  state: PeriodCycleState,
  todayIso: string = toIsoDate(new Date()),
  trackerName = 'Your partner'
): CycleStatusSummary {
  const safeCycleSetting = Math.max(21, Math.min(45, Math.round(state.cycleLengthDays || 28)));
  const safePeriodSetting = Math.max(2, Math.min(10, Math.round(state.periodLengthDays || 4)));
  const history = groupPeriodCycles(state.loggedPeriodDates);

  const periodLengths = history.slice(0, 6).map((h) => h.periodDays);
  const cycleLengths = history
    .slice(0, 6)
    .map((h) => h.cycleLength)
    .filter((n): n is number => n !== null);

  const averagePeriodDays =
    periodLengths.length > 0
      ? Math.round(periodLengths.reduce((a, b) => a + b, 0) / periodLengths.length)
      : safePeriodSetting;

  const averageCycleDays =
    cycleLengths.length > 0
      ? Math.round(cycleLengths.reduce((a, b) => a + b, 0) / cycleLengths.length)
      : safeCycleSetting;

  const latest = history[0];
  if (!latest) {
    return {
      hasData: false,
      lastPeriodStart: null,
      cycleDay: 0,
      phase: 'follicular',
      phaseLabel: 'Ready to track',
      isOnPeriod: false,
      periodDayNumber: 0,
      daysUntilNextPeriod: 0,
      nextPeriodDate: null,
      ovulationDate: null,
      daysUntilOvulation: 0,
      fertileStartDate: null,
      fertileEndDate: null,
      conceptionChance: 'Low',
      partnerTip: 'Log the first period start date to unlock cycle phase predictions and partner support tips.',
      averagePeriodDays,
      averageCycleDays,
      history,
    };
  }

  const daysSinceStart = Math.max(0, diffDaysIso(latest.startDate, todayIso));
  const cycleDay = daysSinceStart + 1;
  const loggedSet = new Set(state.loggedPeriodDates);
  const isOnPeriod =
    loggedSet.has(todayIso) || (cycleDay >= 1 && cycleDay <= latest.periodDays && todayIso <= latest.endDate);
  const periodDayNumber = isOnPeriod ? Math.max(1, cycleDay) : 0;

  const nextPeriodDate = addDaysIso(latest.startDate, averageCycleDays);
  const daysUntilNextPeriod = Math.max(0, diffDaysIso(todayIso, nextPeriodDate));

  // Standard luteal phase ~14 days before next period
  const ovulationOffset = Math.max(averagePeriodDays + 2, averageCycleDays - 14);
  const currentCycleOvulation = addDaysIso(latest.startDate, ovulationOffset);
  const nextCycleOvulation = addDaysIso(nextPeriodDate, ovulationOffset);
  const ovulationDate = todayIso <= currentCycleOvulation ? currentCycleOvulation : nextCycleOvulation;
  const daysUntilOvulation = Math.max(0, diffDaysIso(todayIso, ovulationDate));

  const fertileStartDate = addDaysIso(currentCycleOvulation, -5);
  const fertileEndDate = addDaysIso(currentCycleOvulation, 1);

  let phase: CyclePhaseId = 'follicular';
  let phaseLabel = 'Follicular phase';
  let conceptionChance: 'Low' | 'Medium' | 'High' = 'Low';
  let partnerTip = 'Energy is gently rising — great time for a warm call, shared playlist, or planning a date.';

  if (isOnPeriod) {
    phase = 'period';
    phaseLabel = `Period · Day ${periodDayNumber}`;
    conceptionChance = 'Low';
    partnerTip =
      'Period days can bring cramps and tiredness. Check in warmly, offer a cozy distraction, and keep things gentle.';
  } else if (todayIso === currentCycleOvulation) {
    phase = 'ovulation';
    phaseLabel = 'Ovulation day';
    conceptionChance = 'High';
    partnerTip = 'Peak energy window — celebrate small moments together and stay connected today.';
  } else if (todayIso >= fertileStartDate && todayIso <= fertileEndDate) {
    phase = 'fertile';
    phaseLabel = 'Fertile window';
    conceptionChance = 'Medium';
    partnerTip = 'Mid-cycle energy is typically upbeat — share something playful or plan your next weekend together.';
  } else if (cycleDay > ovulationOffset + 1) {
    phase = 'luteal';
    phaseLabel = daysUntilNextPeriod <= 7 ? 'Late luteal · Pre-period' : 'Luteal phase';
    conceptionChance = 'Low';
    partnerTip =
      daysUntilNextPeriod <= 7
        ? `${trackerName}’s current cycle is coming to an end. Be patient, listen more, and provide the comfort and support needed.`
        : 'Wind-down phase — check on sleep, hydration, and send an unexpected sweet voice note.';
  }

  return {
    hasData: true,
    lastPeriodStart: latest.startDate,
    cycleDay,
    phase,
    phaseLabel,
    isOnPeriod,
    periodDayNumber,
    daysUntilNextPeriod,
    nextPeriodDate,
    ovulationDate,
    daysUntilOvulation,
    fertileStartDate,
    fertileEndDate,
    conceptionChance,
    partnerTip,
    averagePeriodDays,
    averageCycleDays,
    history,
  };
}

export interface CycleCalendarDayInfo {
  isoDate: string;
  isLoggedPeriod: boolean;
  isPredictedPeriod: boolean;
  isFertile: boolean;
  isOvulation: boolean;
  cycleDayNumber: number | null;
  hasSymptomsOrNote: boolean;
}

export function annotateCycleCalendarDay(
  state: PeriodCycleState,
  summary: CycleStatusSummary,
  isoDate: string
): CycleCalendarDayInfo {
  const loggedSet = new Set(state.loggedPeriodDates);
  const isLoggedPeriod = loggedSet.has(isoDate);

  let isPredictedPeriod = false;
  let isFertile = false;
  let isOvulation = false;
  let cycleDayNumber: number | null = null;

  if (summary.hasData && summary.lastPeriodStart) {
    const diff = diffDaysIso(summary.lastPeriodStart, isoDate);
    const cycleLen = summary.averageCycleDays;
    if (diff >= 0) {
      cycleDayNumber = (diff % cycleLen) + 1;
    } else {
      const mod = ((diff % cycleLen) + cycleLen) % cycleLen;
      cycleDayNumber = mod + 1;
    }

    if (summary.nextPeriodDate) {
      const predEnd = addDaysIso(summary.nextPeriodDate, summary.averagePeriodDays - 1);
      if (!isLoggedPeriod && isoDate >= summary.nextPeriodDate && isoDate <= predEnd) {
        isPredictedPeriod = true;
      }
    }

    if (summary.fertileStartDate && summary.fertileEndDate) {
      if (isoDate >= summary.fertileStartDate && isoDate <= summary.fertileEndDate) {
        isFertile = true;
      }
      const ovDay = addDaysIso(summary.fertileEndDate, -1);
      if (isoDate === ovDay) {
        isOvulation = true;
      }
    }
  }

  const log = state.dailyLogs[isoDate];
  const hasSymptomsOrNote = Boolean(
    log && (log.symptoms.length > 0 || (log.note && log.note.trim().length > 0) || log.mood)
  );

  return {
    isoDate,
    isLoggedPeriod,
    isPredictedPeriod,
    isFertile,
    isOvulation,
    cycleDayNumber,
    hasSymptomsOrNote,
  };
}

export function togglePeriodDateInList(dates: string[], isoDate: string): string[] {
  const set = new Set(dates);
  if (set.has(isoDate)) {
    set.delete(isoDate);
  } else {
    set.add(isoDate);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function logPeriodStartRange(dates: string[], startIso: string, periodLengthDays: number): string[] {
  const safeLen = Math.max(1, Math.min(10, Math.round(periodLengthDays || 4)));
  const set = new Set(dates);
  for (let i = 0; i < safeLen; i++) {
    set.add(addDaysIso(startIso, i));
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

// ============================================================================
// 2. CANCER CAREGIVER & PATIENT SUPPORT TYPES & HELPERS
// ============================================================================

export type CareStatusSignalId =
  | 'steady'
  | 'low-energy'
  | 'nauseous'
  | 'need-voice'
  | 'quiet-company'
  | 'sending-love';

export interface CareStatusMeta {
  id: CareStatusSignalId;
  label: string;
  guidanceForCaregiver: string;
}

export const CARE_STATUS_SIGNALS: readonly CareStatusMeta[] = [
  {
    id: 'steady',
    label: 'Steady & okay today',
    guidanceForCaregiver: 'Good day for gentle conversation, shared music, or a light check-in.',
  },
  {
    id: 'low-energy',
    label: 'Low energy · resting',
    guidanceForCaregiver: 'Keep messages short with zero pressure to reply quickly. Send calm encouragement.',
  },
  {
    id: 'nauseous',
    label: 'Nauseous / uncomfortable',
    guidanceForCaregiver: 'Remind about prescribed anti-nausea meds, small sips of water, and quiet rest.',
  },
  {
    id: 'need-voice',
    label: 'Need a calm voice call',
    guidanceForCaregiver: 'Call when free — even staying quietly on the line together helps.',
  },
  {
    id: 'quiet-company',
    label: 'Want quiet company or music',
    guidanceForCaregiver: 'Open the Shared Music Room or Study Room together with soft rain or gentle tracks.',
  },
  {
    id: 'sending-love',
    label: 'Thinking of you · sending love',
    guidanceForCaregiver: 'Send a warm note or leave a floating stationery sticker for them to find.',
  },
] as const;

export const CANCER_SIDE_EFFECT_OPTIONS = [
  'Fatigue',
  'Nausea',
  'Low appetite',
  'Brain fog',
  'Sleep trouble',
  'Dry mouth',
  'Tingling / numbness',
  'Body aches',
  'Anxiety',
  'Chills / feverish',
] as const;

export interface CancerSymptomLog {
  id: string;
  date: string; // YYYY-MM-DD
  loggedBy: PartnerName;
  energyLevel: number; // 1..5
  painLevel: number; // 0..10
  nauseaLevel: number; // 0..5
  hydrationGlasses: number; // 0..16
  temperatureC?: number;
  sideEffects: string[];
  note: string;
  createdAt: number;
}

export interface CareMedication {
  id: string;
  name: string;
  dosage: string;
  scheduleTime: string;
  purpose: string;
  takenDates: string[]; // YYYY-MM-DD dates when taken
}

export interface CareAppointment {
  id: string;
  title: string;
  category: 'chemo' | 'scan' | 'lab' | 'consult' | 'followup';
  date: string; // YYYY-MM-DD
  time: string;
  location: string;
  notes: string;
}

export interface DoctorQuestion {
  id: string;
  question: string;
  addedBy: PartnerName;
  answered: boolean;
  answerNote?: string;
}

export interface CareSupportMessage {
  id: string;
  sender: PartnerName;
  role: 'patient' | 'caregiver';
  text: string;
  createdAt: number;
}

export interface CareTeamContacts {
  oncologist: string;
  nurseLine: string;
  hospital: string;
  pharmacy: string;
}

export interface CancerCareState {
  patientPartner: PartnerName; // Allows couple to choose who is the patient & who is caregiver
  currentSignal: CareStatusSignalId;
  signalUpdatedAt: number;
  signalUpdatedBy: PartnerName;
  hydrationGoalGlasses: number;
  hydrationTodayDate: string;
  hydrationTodayCount: number;
  symptomLogs: CancerSymptomLog[];
  medications: CareMedication[];
  appointments: CareAppointment[];
  doctorQuestions: DoctorQuestion[];
  supportFeed: CareSupportMessage[];
  careTeam: CareTeamContacts;
}

// ============================================================================
// 3. GENERAL HEALTH & WELLNESS (EVERYONE — MEN & WOMEN, OPTIONAL & SHAREABLE)
// ============================================================================

export const GENERAL_WELLNESS_MOODS = [
  'Energized',
  'Calm',
  'Okay',
  'Tired',
  'Stressed',
  'Recovering',
  'Sore',
  'Grateful',
] as const;

export const GENERAL_SYMPTOM_OPTIONS = [
  'Headache',
  'Fatigue',
  'Muscle soreness',
  'Low sleep',
  'Stomach upset',
  'Allergies',
  'Cold / flu',
  'Stress / tension',
  'Back pain',
  'Feeling strong',
] as const;

export interface GeneralWellnessCheckIn {
  id: string;
  date: string; // YYYY-MM-DD
  energyLevel: number; // 1..5
  mood: string;
  sleepHours: number; // 0..16
  hydrationGlasses: number; // 0..16
  symptoms: string[];
  note: string;
  createdAt: number;
}

export interface GeneralMedicationItem {
  id: string;
  name: string;
  dosage: string;
  scheduleTime: string;
  takenDates: string[];
}

export interface GeneralAppointmentItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string;
  location: string;
  notes: string;
}

export interface GeneralVitalEntry {
  id: string;
  date: string; // YYYY-MM-DD
  label: 'Weight (kg)' | 'Temperature (°C)' | 'Blood Pressure' | 'Heart Rate (bpm)';
  value: string;
  note?: string;
  createdAt: number;
}

export interface GeneralHealthPersonalData {
  checkIns: GeneralWellnessCheckIn[];
  medications: GeneralMedicationItem[];
  appointments: GeneralAppointmentItem[];
  vitals: GeneralVitalEntry[];
  partnerSupportNote: string;
  updatedAt: number;
}

export interface SharedHealthState {
  period: PeriodCycleState;
  periodBySlot?: Partial<Record<PartnerName, PeriodCycleState>>;
  generalHealthBySlot?: Partial<Record<PartnerName, GeneralHealthPersonalData>>;
  cancerCare: CancerCareState;
}

export function createEmptyPeriodState(): PeriodCycleState {
  return {
    cycleLengthDays: 28,
    periodLengthDays: 4,
    loggedPeriodDates: [],
    dailyLogs: {},
    currentMoment: '',
    currentMomentUpdatedAt: 0,
    currentMomentBy: 'Syasya',
    comfortLevel: 'neutral',
    partnerSupportNote: '',
    partnerSupportUpdatedAt: 0,
    weightLogs: [],
    temperatureLogs: [],
  };
}

export function createEmptyGeneralHealthPersonalData(): GeneralHealthPersonalData {
  return {
    checkIns: [],
    medications: [],
    appointments: [],
    vitals: [],
    partnerSupportNote: '',
    updatedAt: 0,
  };
}

export function createEmptyCancerCareState(todayIso: string = toIsoDate(new Date())): CancerCareState {
  return {
    patientPartner: 'Syasya',
    currentSignal: 'steady',
    signalUpdatedAt: 0,
    signalUpdatedBy: 'Syasya',
    hydrationGoalGlasses: 8,
    hydrationTodayDate: todayIso,
    hydrationTodayCount: 0,
    symptomLogs: [],
    medications: [],
    appointments: [],
    doctorQuestions: [],
    supportFeed: [],
    careTeam: {
      oncologist: '',
      nurseLine: '',
      hospital: '',
      pharmacy: '',
    },
  };
}

export function createEmptyHealthState(now: Date = new Date()): SharedHealthState {
  const todayIso = toIsoDate(now);
  return {
    period: createEmptyPeriodState(),
    periodBySlot: {},
    generalHealthBySlot: {},
    cancerCare: createEmptyCancerCareState(todayIso),
  };
}

export function getCareStatusMeta(id: CareStatusSignalId): CareStatusMeta {
  return CARE_STATUS_SIGNALS.find((s) => s.id === id) ?? CARE_STATUS_SIGNALS[0];
}

export function clampNumericVital(value: number, min: number, max: number): number | null {
  if (!Number.isFinite(value)) return null;
  const clamped = Math.max(min, Math.min(max, value));
  return Math.round(clamped * 10) / 10;
}

export function toggleMedicationTakenForDate(med: CareMedication, isoDate: string): CareMedication {
  const has = med.takenDates.includes(isoDate);
  return {
    ...med,
    takenDates: has ? med.takenDates.filter((d) => d !== isoDate) : [...med.takenDates, isoDate],
  };
}

export function computeMedicationProgressForDate(
  medications: CareMedication[],
  isoDate: string
): { taken: number; total: number; percent: number } {
  const total = medications.length;
  if (total === 0) return { taken: 0, total: 0, percent: 0 };
  const taken = medications.filter((m) => m.takenDates.includes(isoDate)).length;
  return {
    taken,
    total,
    percent: Math.round((taken / total) * 100),
  };
}

export function createSeedHealthState(now: Date = new Date()): SharedHealthState {
  const todayIso = toIsoDate(now);
  const nowMs = now.getTime();

  // Seed realistic cycle history matching the user's screenshots (Cycle Day ~23, 28-day cycle, 4-day period)
  const lastPeriodStart = addDaysIso(todayIso, -22);
  const prevPeriodStart = addDaysIso(lastPeriodStart, -28);
  const loggedPeriodDates = [
    ...logPeriodStartRange([], prevPeriodStart, 4),
    ...logPeriodStartRange([], lastPeriodStart, 4),
  ];

  const nextChemoDate = addDaysIso(todayIso, 4);
  const nextLabDate = addDaysIso(todayIso, 2);

  return {
    period: {
      cycleLengthDays: 28,
      periodLengthDays: 4,
      loggedPeriodDates,
      dailyLogs: {
        [lastPeriodStart]: {
          date: lastPeriodStart,
          flow: 'medium',
          symptoms: ['Cramps', 'Fatigue'],
          mood: 'Resting',
          note: 'Warm tea and heating pad helped a lot.',
          updatedBy: 'Syasya',
          updatedAt: nowMs - 22 * 86400000,
        },
      },
      currentMoment: 'Thinking of you',
      currentMomentUpdatedAt: nowMs - 3600000,
      currentMomentBy: 'Syasya',
      comfortLevel: 'neutral',
      partnerSupportNote: 'Let me know if you need a cozy call or warm drink reminder today.',
      partnerSupportUpdatedAt: nowMs - 7200000,
      weightLogs: [],
      temperatureLogs: [],
    },
    cancerCare: {
      patientPartner: 'Syasya',
      currentSignal: 'steady',
      signalUpdatedAt: nowMs - 2400000,
      signalUpdatedBy: 'Syasya',
      hydrationGoalGlasses: 8,
      hydrationTodayDate: todayIso,
      hydrationTodayCount: 4,
      symptomLogs: [
        {
          id: 'csym_1',
          date: todayIso,
          loggedBy: 'Syasya',
          energyLevel: 3,
          painLevel: 2,
          nauseaLevel: 1,
          hydrationGlasses: 4,
          temperatureC: 36.7,
          sideEffects: ['Fatigue'],
          note: 'Slept better after a warm shower. Light breakfast stayed down well.',
          createdAt: nowMs - 5400000,
        },
      ],
      medications: [
        {
          id: 'cmed_1',
          name: 'Anti-nausea medication',
          dosage: 'As prescribed',
          scheduleTime: '08:00 AM',
          purpose: 'Morning nausea prevention',
          takenDates: [todayIso],
        },
        {
          id: 'cmed_2',
          name: 'Vitamin D & daily supplement',
          dosage: '1 tablet',
          scheduleTime: '01:00 PM',
          purpose: 'Daily support with lunch',
          takenDates: [],
        },
        {
          id: 'cmed_3',
          name: 'Evening comfort dose',
          dosage: 'As prescribed',
          scheduleTime: '09:00 PM',
          purpose: 'Restful sleep & comfort',
          takenDates: [],
        },
      ],
      appointments: [
        {
          id: 'capp_1',
          title: 'Pre-treatment blood work (CBC)',
          category: 'lab',
          date: nextLabDate,
          time: '09:30 AM',
          location: 'Oncology Lab Wing',
          notes: 'Remember to hydrate well the evening before.',
        },
        {
          id: 'capp_2',
          title: 'Oncology consultation & treatment session',
          category: 'chemo',
          date: nextChemoDate,
          time: '11:00 AM',
          location: 'Day Care Treatment Suite',
          notes: 'Bring warm socks, water bottle, headphones for our Music Room.',
        },
      ],
      doctorQuestions: [
        {
          id: 'cdq_1',
          question: 'Which foods or teas are best when appetite feels low after treatment?',
          addedBy: 'Yousef',
          answered: false,
        },
        {
          id: 'cdq_2',
          question: 'What temperature threshold should we call the oncology nurse line right away?',
          addedBy: 'Syasya',
          answered: false,
        },
      ],
      supportFeed: [
        {
          id: 'csup_1',
          sender: 'Yousef',
          role: 'caregiver',
          text: 'Checking in with you today — zero pressure to reply, just sending strength and love.',
          createdAt: nowMs - 3600000,
        },
      ],
      careTeam: {
        oncologist: 'Add oncologist name & clinic',
        nurseLine: 'Add 24h oncology nurse number',
        hospital: 'Add treatment center / ward',
        pharmacy: 'Add specialty pharmacy',
      },
    },
  };
}
