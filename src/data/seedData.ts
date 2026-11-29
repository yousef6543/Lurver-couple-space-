import {
  toIsoDate,
  type ActivityUpdate,
  type SavingsGoal,
  type ScratchpadState,
  type SharedEvent,
  type SharedExpense,
  type SharedMemory,
  type SharedTask,
  type StudySessionLog,
} from '../utils/spaceLogic.ts';
import {
  createEmptyHealthState,
  createSeedHealthState,
  type SharedHealthState,
} from '../utils/healthCareLogic.ts';
import {
  createEmptyPrayersState,
  type SharedPrayersState,
} from '../utils/prayerLogic.ts';
import {
  createDefaultDecisionWheelState,
  createEmptyCinemaState,
  createEmptyDoodleState,
  type MemoryMapPin,
  type PolaroidCardPosition,
  type SharedCinemaState,
  type SharedDailyQuestionsState,
  type SharedDecisionWheelState,
  type SharedDoodleState,
  type SharedMoodMap,
  type TimeCapsuleLetter,
} from '../utils/creativeSpaceLogic.ts';

export interface ChatMessage {
  id: string;
  w: 'me' | 'her';
  k: 't' | 'img' | 'vid' | 'doc' | 'vo' | 'poll' | 'loc' | 'call';
  x?: string;
  ts: number;
  s?: 0 | 1 | 2 | 3;
  q?: string;
  rx?: string;
  pin?: boolean;
  ed?: boolean;
  del?: boolean;
  sil?: boolean;
  sch?: number;
  v?: boolean;
  mom?: boolean;
  once?: boolean;
  seen?: boolean;
  u?: string;
  nm?: string;
  sz?: number;
  d?: number;
  wf?: number[];
  sp?: 1 | 1.5 | 2;
  o?: Array<{ t: string; v: number; y?: boolean }>;
  la?: number;
  lo?: number;
  td?: number;
  tr?: number;
}

export interface ChatStoreState {
  us: ChatMessage[];
  sv: ChatMessage[];
  streakCount: number;
  lastMomentDay: string;
}

export interface SharedSpaceState {
  anniversaryDate: string;
  tasks: SharedTask[];
  events: SharedEvent[];
  goals: SavingsGoal[];
  expenses: SharedExpense[];
  studySessions: StudySessionLog[];
  memories: SharedMemory[];
  activities: ActivityUpdate[];
  chat: ChatStoreState;
  scratchpad: ScratchpadState;
  prayers?: SharedPrayersState;
  moodStatuses?: SharedMoodMap;
  timeCapsules?: TimeCapsuleLetter[];
  dailyQuestions?: SharedDailyQuestionsState;
  decisionWheel?: SharedDecisionWheelState;
  doodleState?: SharedDoodleState;
  cinemaState?: SharedCinemaState;
  memoryMapPins?: MemoryMapPin[];
  polaroidLayout?: Record<string, PolaroidCardPosition>;
  health: SharedHealthState;
}

export type WorkspaceSyncPayload = Omit<SharedSpaceState, 'health'>;

export function createEmptyWorkspacePayload(): WorkspaceSyncPayload {
  return {
    anniversaryDate: '',
    tasks: [],
    events: [],
    goals: [],
    expenses: [],
    studySessions: [],
    memories: [],
    activities: [],
    chat: {
      us: [],
      sv: [],
      streakCount: 0,
      lastMomentDay: '',
    },
    scratchpad: {
      content: '',
      updatedBy: 'Syasya',
      updatedAt: 0,
    },
    prayers: createEmptyPrayersState(),
    moodStatuses: {},
    timeCapsules: [],
    dailyQuestions: { entries: [], gratitudeNotes: [] },
    decisionWheel: createDefaultDecisionWheelState(),
    doodleState: createEmptyDoodleState(),
    cinemaState: createEmptyCinemaState(),
    memoryMapPins: [],
    polaroidLayout: {},
  };
}

export function createEmptySpaceState(now: Date = new Date()): SharedSpaceState {
  return {
    ...createEmptyWorkspacePayload(),
    health: createEmptyHealthState(now),
  };
}

export function createSeedState(now: Date = new Date()): SharedSpaceState {
  const todayIso = toIsoDate(now);
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const nowMs = now.getTime();

  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const tomorrowIso = toIsoDate(tomorrow);

  return {
    anniversaryDate: '2022-07-24',
    tasks: [
      {
        id: 't1',
        title: 'Review the weekly budget',
        assignee: 'Syasya',
        dueTime: '09:15',
        dueDate: todayIso,
        done: true,
        statusLabel: 'today',
        priority: 'high',
        category: 'Money',
        notes: 'Check flight fund & shared monthly bills.',
      },
      {
        id: 't2',
        title: 'Pick up groceries',
        assignee: 'Yousef',
        dueTime: '4:30 PM',
        dueDate: todayIso,
        done: false,
        statusLabel: 'due today',
        priority: 'medium',
        category: 'Home',
        notes: 'Strawberries, coffee beans, oats, fresh mint.',
      },
      {
        id: 't3',
        title: 'Plan the weekend call',
        assignee: 'Both',
        dueTime: '7:00 PM',
        dueDate: todayIso,
        done: false,
        statusLabel: 'today',
        priority: 'high',
        category: 'Together',
        notes: 'Pick a movie + queue songs in Music Room.',
      },
      {
        id: 't4',
        title: 'Finish study session',
        assignee: 'Syasya',
        dueTime: '8:00 PM',
        dueDate: todayIso,
        done: false,
        statusLabel: 'in progress',
        priority: 'medium',
        category: 'Study',
        notes: 'Two 25-minute Pomodoro blocks.',
      },
    ],
    events: [
      {
        id: 'ev1',
        title: 'Evening catch-up & music queue',
        date: todayIso,
        time: '6:30 PM',
        category: 'date',
        notes: 'Cairo 12:30 PM · Kuala Lumpur 6:30 PM',
        createdBy: 'Syasya',
      },
      {
        id: 'ev2',
        title: 'Date night',
        date: `${year}-${month}-10`,
        time: '8:00 PM',
        category: 'date',
        notes: 'Cook the same dinner on video call and listen to our Music Room playlist.',
        createdBy: 'Yousef',
      },
      {
        id: 'ev3',
        title: 'Bill due · Shared cloud & streaming',
        date: `${year}-${month}-14`,
        time: '10:00 AM',
        category: 'bill',
        notes: 'Split 50/50 in Money tab.',
        createdBy: 'Syasya',
      },
      {
        id: 'ev4',
        title: 'Weekend deep study block',
        date: tomorrowIso,
        time: '3:00 PM',
        category: 'study',
        notes: '50/10 focus session together.',
        createdBy: 'Yousef',
      },
    ],
    goals: [
      {
        id: 'g1',
        title: 'Shared goal · Next reunion trip',
        targetAmount: 1000,
        savedAmount: 240,
        deadline: `${year + 1}-07-24`,
        notes: 'Cairo ↔ Kuala Lumpur tickets & cozy weekend stay.',
      },
      {
        id: 'g2',
        title: 'Cozy home corner fund',
        targetAmount: 400,
        savedAmount: 0,
        notes: 'Espresso grinder & warm lamp.',
      },
    ],
    expenses: [
      {
        id: 'ex1',
        title: 'Shared streaming & cloud',
        amount: 24,
        paidBy: 'Syasya',
        splitMode: '50-50',
        category: 'Bills',
        date: todayIso,
      },
      {
        id: 'ex2',
        title: 'Care package shipping',
        amount: 42,
        paidBy: 'Yousef',
        splitMode: '50-50',
        category: 'Other',
        date: todayIso,
      },
      {
        id: 'ex3',
        title: 'Coffee beans & dessert treat',
        amount: 18,
        paidBy: 'Syasya',
        splitMode: '50-50',
        category: 'Date Night',
        date: todayIso,
      },
    ],
    studySessions: [
      {
        id: 'ss1',
        title: 'Morning notes & flashcards',
        minutes: 50,
        mode: 'deep',
        participant: 'Both',
        completedAt: nowMs - 86400000,
      },
      {
        id: 'ss2',
        title: 'Evening reading sprint',
        minutes: 35,
        mode: 'custom',
        participant: 'Syasya',
        completedAt: nowMs - 14400000,
      },
    ],
    memories: [
      {
        id: 'm1',
        title: 'Sunday breakfast',
        date: todayIso,
        author: 'Syasya',
        caption: 'Warm toast, strawberries, and two mugs of tea on a calm video morning.',
        location: 'Kuala Lumpur ↔ Cairo',
        tag: 'Food',
        favorite: true,
        paletteSeed: 0,
        createdAt: nowMs - 720000,
      },
      {
        id: 'm2',
        title: 'Late-night playlist swap',
        date: `${year}-${month}-08`,
        author: 'Yousef',
        caption: 'Queued nine acoustic covers back-to-back until both of us fell asleep smiling.',
        location: 'Music Room',
        tag: 'Date',
        favorite: true,
        paletteSeed: 1,
        createdAt: nowMs - 4 * 86400000,
      },
      {
        id: 'm3',
        title: 'July 24 · Day one',
        date: '2022-07-24',
        author: 'Syasya',
        caption: 'Where our shared story began — still counting every day together.',
        location: 'Where it started',
        tag: 'Milestone',
        favorite: true,
        paletteSeed: 2,
        createdAt: new Date(2022, 6, 24).getTime(),
      },
    ],
    activities: [
      {
        id: 'act1',
        actor: 'Syasya',
        headline: '🍓 Syasya added a new memory',
        detail: '“Sunday breakfast” · 12 minutes ago',
        timestamp: nowMs - 720000,
        targetView: 'memories',
      },
      {
        id: 'act2',
        actor: 'Yousef',
        headline: '🌵 Yousef checked off “Review the weekly budget”',
        detail: 'You’re both making progress.',
        timestamp: nowMs - 2400000,
        targetView: 'tasks',
      },
    ],
    chat: {
      us: [
        { id: 'c1', w: 'her', k: 't', x: 'Don’t forget the groceries 🍓', ts: nowMs - 3600000 },
        { id: 'c2', w: 'me', k: 't', x: 'On my way! *Plan the call at 7?*', ts: nowMs - 3300000, s: 3 },
        { id: 'c3', w: 'her', k: 't', x: 'Perfect 🌵 see you tonight', ts: nowMs - 3000000 },
      ],
      sv: [
        {
          id: 'sv1',
          w: 'me',
          k: 't',
          x: 'Notes to yourself live here. Only you can see them.',
          ts: nowMs - 86400000,
          s: 3,
        },
      ],
      streakCount: 0,
      lastMomentDay: '',
    },
    scratchpad: {
      content:
        'Don’t forget strawberries & oat milk for tonight’s call 🍓\nLet’s queue our acoustic playlist at 7 PM!',
      updatedBy: 'Syasya',
      updatedAt: nowMs - 1800000,
    },
    prayers: createEmptyPrayersState(),
    health: createSeedHealthState(now),
  };
}
