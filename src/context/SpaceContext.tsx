import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createEmptySpaceState,
  createEmptyWorkspacePayload,
  type ChatStoreState,
  type SharedSpaceState,
  type WorkspaceSyncPayload,
} from '../data/seedData';
import {
  normalizeScratchpadText,
  type ActivityUpdate,
  type PartnerName,
  type SavingsGoal,
  type SharedEvent,
  type SharedExpense,
  type SharedMemory,
  type SharedTask,
  type StudySessionLog,
} from '../utils/spaceLogic';
import { formatSingleCurrency, normalizeCurrencyCode } from '../utils/currencyLogic';
import { ambientAudio } from '../utils/ambientAudio';
import {
  createEmptyHealthState,
  type SharedHealthState,
} from '../utils/healthCareLogic';
import { useAuth } from './AuthContext';
import { resolveEffectivePartner } from '../utils/partnerIdentity';
import {
  countUnreadNotifications,
  markNotificationsReadForPartner,
  mergeNotificationLists,
  type CoupleNotification,
  type HealthHubTarget,
} from '../utils/coupleSyncLogic';
import {
  buildCoupleWebSocketUrl,
  dispatchCoupleLiveEvent,
  dispatchRemoteNotesSync,
  fetchCoupleSpaceState,
  markCoupleNotificationsReadRemote,
  sendCoupleLiveEventRemote,
  sendPrayerReminderRemote,
  syncCoupleHealthRemote,
  syncCoupleWorkspaceRemote,
  type CoupleLiveEventType,
  type CoupleRemoteSyncEvent,
} from '../services/coupleSyncClient';
import {
  markCoupleNotificationsReadFirestore,
  saveCoupleHealthFirestore,
  saveCoupleWorkspaceFirestore,
  sendPrayerReminderFirestore,
  subscribeCoupleSpaceFirestore,
} from '../services/coupleFirestore';
import {
  buildSoloSpaceId,
  sanitizeHealthForViewer,
} from '../utils/coupleFirestoreLogic';
import {
  appendPrayerReminder,
  createEmptyPrayersState,
  togglePrayerCompletion,
  type FivePrayerId,
  type SharedPrayersState,
} from '../utils/prayerLogic';
import {
  createDefaultDecisionWheelState,
  createEmptyCinemaState,
  createEmptyDoodleState,
  getPromptForIsoDate,
  type MemoryMapPin,
  type PartnerMoodStatus,
  type PolaroidCardPosition,
  type SharedCinemaState,
  type SharedDailyQuestionsState,
  type SharedDecisionWheelState,
  type SharedDoodleState,
  type TimeCapsuleLetter,
} from '../utils/creativeSpaceLogic';

export type AppView = 'home' | 'chat' | 'telegram' | 'tasks' | 'calendar' | 'rooms' | 'money' | 'memories' | 'health' | 'prayers';
export type RoomSubTab = 'study' | 'music' | 'cinema' | 'doodle' | 'wheel';
export type ThemeMode = 'light' | 'dark';

const THEME_KEY = 'ss-user';

interface SpaceContextValue {
  theme: ThemeMode;
  activePartner: PartnerName;
  peerPartner: PartnerName;
  activeDisplayName: string;
  pairedPartnerName: string;
  isPaired: boolean;
  viewerCurrency: string;
  partnerCurrency: string | null;
  resolveSlotLabel: (slot: PartnerName | 'Both') => string;
  isPartnerLocked: boolean;
  setThemeMode: (mode: ThemeMode) => void;
  view: AppView;
  setView: (view: AppView) => void;
  roomSubTab: RoomSubTab;
  setRoomSubTab: (tab: RoomSubTab) => void;
  openRooms: (tab: RoomSubTab) => void;
  healthHub: HealthHubTarget;
  setHealthHub: (hub: HealthHubTarget) => void;
  openHealthHub: (hub: HealthHubTarget) => void;
  state: SharedSpaceState;
  // Tasks
  toggleTask: (id: string) => void;
  addTask: (task: Omit<SharedTask, 'id'>) => void;
  updateTask: (id: string, patch: Partial<SharedTask>) => void;
  deleteTask: (id: string) => void;
  // Calendar
  addEvent: (event: Omit<SharedEvent, 'id'>) => void;
  updateEvent: (id: string, patch: Partial<SharedEvent>) => void;
  deleteEvent: (id: string) => void;
  // Money
  addGoal: (goal: Omit<SavingsGoal, 'id'>) => void;
  contributeGoal: (id: string, amount: number) => void;
  deleteGoal: (id: string) => void;
  addExpense: (expense: Omit<SharedExpense, 'id'>) => void;
  deleteExpense: (id: string) => void;
  settleAllExpenses: () => void;
  // Study
  studySecondsLeft: number;
  studyTotalSeconds: number;
  studyRunning: boolean;
  studyMode: 'pomodoro' | 'deep' | 'custom';
  studyPhase: 'focus' | 'break';
  studyLabel: string;
  setStudyLabel: (label: string) => void;
  startPauseStudy: () => void;
  resetStudy: () => void;
  selectStudyPreset: (mode: 'pomodoro' | 'deep' | 'custom', focusMins: number) => void;
  logStudySession: (session: Omit<StudySessionLog, 'id' | 'completedAt'>) => void;
  // Memories
  addMemory: (memory: Omit<SharedMemory, 'id' | 'createdAt' | 'paletteSeed'>) => void;
  toggleFavoriteMemory: (id: string) => void;
  deleteMemory: (id: string) => void;
  // Chat
  updateChat: (updater: (prev: ChatStoreState) => ChatStoreState) => void;
  // Scratchpad
  updateScratchpad: (content: string) => void;
  clearScratchpad: () => void;
  // Health & Care
  updateHealth: (
    updater: (prev: SharedHealthState) => SharedHealthState,
    activity?: { hub?: HealthHubTarget; headline: string; detail: string }
  ) => void;
  // Strictly Opt-In Muslim Prayers
  prayersEnabled: boolean;
  partnerPrayersShared: boolean;
  togglePrayerCheckIn: (isoDate: string, prayerId: FivePrayerId) => void;
  sendPrayerReminder: (prayerId: FivePrayerId, prayerLabel: string, customMessage?: string) => void;
  updateTasbih: (phraseId: string, count: number, target: number) => void;
  // Creative Couple Features & Live Events
  sendLiveEvent: (eventType: CoupleLiveEventType, payload: Record<string, unknown>) => void;
  sendHeartbeatNudge: (message?: string) => void;
  updateMyMood: (patch: Partial<PartnerMoodStatus>) => void;
  addTimeCapsule: (capsule: Omit<TimeCapsuleLetter, 'id' | 'author' | 'createdAt' | 'openedAt' | 'openedBy'>) => void;
  openTimeCapsule: (id: string) => void;
  deleteTimeCapsule: (id: string) => void;
  answerDailyQuestion: (isoDate: string, answerText: string) => void;
  addGratitudeNote: (text: string) => void;
  updateDecisionWheel: (updater: (prev: SharedDecisionWheelState) => SharedDecisionWheelState) => void;
  updateDoodleState: (updater: (prev: SharedDoodleState) => SharedDoodleState) => void;
  updateCinemaState: (updater: (prev: SharedCinemaState) => SharedCinemaState) => void;
  addMemoryMapPin: (pin: Omit<MemoryMapPin, 'id' | 'addedBy' | 'createdAt'>) => void;
  deleteMemoryMapPin: (id: string) => void;
  updatePolaroidPosition: (memoryId: string, pos: PolaroidCardPosition) => void;
  shareSongToChat: (track: { title: string; artist: string; videoId?: string; url?: string }) => void;
  // Cross-account live notifications
  notifications: CoupleNotification[];
  unreadNotificationCount: number;
  liveAlertBanner: CoupleNotification | null;
  dismissLiveAlertBanner: () => void;
  markNotificationsRead: (ids?: string[]) => void;
  browserNotifPermission: NotificationPermission | 'unsupported';
  requestBrowserNotifications: () => Promise<void>;
  // Settings & Data
  setAnniversaryDate: (isoDate: string) => void;
  exportBackupJson: () => string;
  importBackupJson: (jsonStr: string) => boolean;
  resetDemoData: () => void;
  // UI Modals & Toast
  toastMessage: string | null;
  showToast: (msg: string) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  plannerOpen: boolean;
  plannerContext: string;
  openPlanner: (context?: string) => void;
  closePlanner: () => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
}

const SpaceContext = createContext<SpaceContextValue | null>(null);

function mergeHealthState(
  raw: Partial<SharedHealthState> | undefined,
  base: SharedHealthState
): SharedHealthState {
  if (!raw || typeof raw !== 'object') return base;
  return {
    period: {
      ...base.period,
      ...(raw.period ?? {}),
      loggedPeriodDates: Array.isArray(raw.period?.loggedPeriodDates)
        ? raw.period.loggedPeriodDates
        : base.period.loggedPeriodDates,
      dailyLogs:
        raw.period?.dailyLogs && typeof raw.period.dailyLogs === 'object'
          ? raw.period.dailyLogs
          : base.period.dailyLogs,
      weightLogs: Array.isArray(raw.period?.weightLogs) ? raw.period.weightLogs : base.period.weightLogs,
      temperatureLogs: Array.isArray(raw.period?.temperatureLogs)
        ? raw.period.temperatureLogs
        : base.period.temperatureLogs,
    },
    periodBySlot:
      raw.periodBySlot && typeof raw.periodBySlot === 'object'
        ? raw.periodBySlot
        : base.periodBySlot ?? {},
    generalHealthBySlot:
      raw.generalHealthBySlot && typeof raw.generalHealthBySlot === 'object'
        ? raw.generalHealthBySlot
        : base.generalHealthBySlot ?? {},
    cancerCare: {
      ...base.cancerCare,
      ...(raw.cancerCare ?? {}),
      symptomLogs: Array.isArray(raw.cancerCare?.symptomLogs)
        ? raw.cancerCare.symptomLogs
        : base.cancerCare.symptomLogs,
      medications: Array.isArray(raw.cancerCare?.medications)
        ? raw.cancerCare.medications
        : base.cancerCare.medications,
      appointments: Array.isArray(raw.cancerCare?.appointments)
        ? raw.cancerCare.appointments
        : base.cancerCare.appointments,
      doctorQuestions: Array.isArray(raw.cancerCare?.doctorQuestions)
        ? raw.cancerCare.doctorQuestions
        : base.cancerCare.doctorQuestions,
      supportFeed: Array.isArray(raw.cancerCare?.supportFeed)
        ? raw.cancerCare.supportFeed
        : base.cancerCare.supportFeed,
      careTeam: {
        ...base.cancerCare.careTeam,
        ...(raw.cancerCare?.careTeam ?? {}),
      },
    },
  };
}

function mergeWorkspacePayload(raw: Partial<WorkspaceSyncPayload> | undefined): WorkspaceSyncPayload {
  const empty = createEmptyWorkspacePayload();
  if (!raw || typeof raw !== 'object') return empty;
  return {
    anniversaryDate: typeof raw.anniversaryDate === 'string' ? raw.anniversaryDate : '',
    tasks: Array.isArray(raw.tasks) ? raw.tasks : empty.tasks,
    events: Array.isArray(raw.events) ? raw.events : empty.events,
    goals: Array.isArray(raw.goals) ? raw.goals : empty.goals,
    expenses: Array.isArray(raw.expenses) ? raw.expenses : empty.expenses,
    studySessions: Array.isArray(raw.studySessions) ? raw.studySessions : empty.studySessions,
    memories: Array.isArray(raw.memories) ? raw.memories : empty.memories,
    activities: Array.isArray(raw.activities) ? raw.activities : empty.activities,
    chat: raw.chat && Array.isArray(raw.chat.us) ? raw.chat : empty.chat,
    scratchpad:
      raw.scratchpad && typeof raw.scratchpad.content === 'string'
        ? {
            content: normalizeScratchpadText(raw.scratchpad.content),
            updatedBy: raw.scratchpad.updatedBy === 'Yousef' ? 'Yousef' : 'Syasya',
            updatedAt: typeof raw.scratchpad.updatedAt === 'number' ? raw.scratchpad.updatedAt : 0,
          }
        : empty.scratchpad,
    prayers:
      raw.prayers && typeof raw.prayers === 'object'
        ? {
            bySlot: raw.prayers.bySlot && typeof raw.prayers.bySlot === 'object' ? raw.prayers.bySlot : {},
            reminders: Array.isArray(raw.prayers.reminders) ? raw.prayers.reminders.slice(0, 30) : [],
            tasbihBySlot:
              raw.prayers.tasbihBySlot && typeof raw.prayers.tasbihBySlot === 'object'
                ? raw.prayers.tasbihBySlot
                : {},
          }
        : createEmptyPrayersState(),
    moodStatuses:
      raw.moodStatuses && typeof raw.moodStatuses === 'object' ? raw.moodStatuses : {},
    timeCapsules: Array.isArray(raw.timeCapsules) ? raw.timeCapsules.slice(0, 40) : [],
    dailyQuestions:
      raw.dailyQuestions && typeof raw.dailyQuestions === 'object'
        ? {
            entries: Array.isArray(raw.dailyQuestions.entries) ? raw.dailyQuestions.entries.slice(0, 120) : [],
            gratitudeNotes: Array.isArray(raw.dailyQuestions.gratitudeNotes)
              ? raw.dailyQuestions.gratitudeNotes.slice(0, 80)
              : [],
          }
        : { entries: [], gratitudeNotes: [] },
    decisionWheel:
      raw.decisionWheel && raw.decisionWheel.optionsByCategory
        ? raw.decisionWheel
        : createDefaultDecisionWheelState(),
    doodleState:
      raw.doodleState && typeof raw.doodleState === 'object'
        ? {
            strokes: Array.isArray(raw.doodleState.strokes) ? raw.doodleState.strokes.slice(-140) : [],
            ttt: raw.doodleState.ttt ?? createEmptyDoodleState().ttt,
            pictionary: raw.doodleState.pictionary ?? createEmptyDoodleState().pictionary,
          }
        : createEmptyDoodleState(),
    cinemaState:
      raw.cinemaState && typeof raw.cinemaState === 'object'
        ? raw.cinemaState
        : createEmptyCinemaState(),
    memoryMapPins: Array.isArray(raw.memoryMapPins) ? raw.memoryMapPins.slice(0, 80) : [],
    polaroidLayout:
      raw.polaroidLayout && typeof raw.polaroidLayout === 'object' ? raw.polaroidLayout : {},
  };
}

function extractWorkspacePayload(full: SharedSpaceState): WorkspaceSyncPayload {
  const chatSanitized: ChatStoreState = {
    ...full.chat,
    us: full.chat.us.filter((m) => !m.v && ['t', 'poll', 'loc', 'call', 'img'].includes(m.k)),
    sv: full.chat.sv.filter((m) => !m.v && ['t', 'poll', 'loc', 'call', 'img'].includes(m.k)),
  };
  return {
    anniversaryDate: full.anniversaryDate,
    tasks: full.tasks,
    events: full.events,
    goals: full.goals,
    expenses: full.expenses,
    studySessions: full.studySessions,
    memories: full.memories,
    activities: full.activities,
    chat: chatSanitized,
    scratchpad: full.scratchpad,
    prayers: full.prayers ?? createEmptyPrayersState(),
    moodStatuses: full.moodStatuses ?? {},
    timeCapsules: (full.timeCapsules ?? []).slice(0, 40),
    dailyQuestions: full.dailyQuestions ?? { entries: [], gratitudeNotes: [] },
    decisionWheel: full.decisionWheel ?? createDefaultDecisionWheelState(),
    doodleState: full.doodleState
      ? {
          ...full.doodleState,
          strokes: full.doodleState.strokes.slice(-140),
        }
      : createEmptyDoodleState(),
    cinemaState: full.cinemaState ?? createEmptyCinemaState(),
    memoryMapPins: (full.memoryMapPins ?? []).slice(0, 80),
    polaroidLayout: full.polaroidLayout ?? {},
  };
}

function loadInitialTheme(): ThemeMode {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Ignore
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export function SpaceProvider({ children }: { children: React.ReactNode }) {
  const {
    user,
    accountProfile,
    pairStatus,
    useFirestoreSync,
    canAccessCancerCare,
    applyLivePairUpdate,
    getIdToken,
  } = useAuth();
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [view, setView] = useState<AppView>('home');
  const [roomSubTab, setRoomSubTab] = useState<RoomSubTab>('study');
  const [healthHub, setHealthHub] = useState<HealthHubTarget>('general');
  const [state, setState] = useState<SharedSpaceState>(() => createEmptySpaceState());

  // Live couple notifications & browser alerts
  const [notifications, setNotifications] = useState<CoupleNotification[]>([]);
  const [liveAlertBanner, setLiveAlertBanner] = useState<CoupleNotification | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const [browserNotifPermission, setBrowserNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  // Study timer state shared between Home & Study Room
  const [studyMode, setStudyMode] = useState<'pomodoro' | 'deep' | 'custom'>('pomodoro');
  const [studyPhase, setStudyPhase] = useState<'focus' | 'break'>('focus');
  const [studyTotalSeconds, setStudyTotalSeconds] = useState(25 * 60);
  const [studySecondsLeft, setStudySecondsLeft] = useState(25 * 60);
  const [studyRunning, setStudyRunning] = useState(false);
  const [studyLabel, setStudyLabel] = useState('Focus together');

  // Modals & toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [plannerContext, setPlannerContext] = useState('general');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const workspaceSyncTimerRef = useRef<number | null>(null);
  const coupleWsRef = useRef<WebSocket | null>(null);

  const fallbackIdentity = resolveEffectivePartner({
    email: user?.email,
    displayName: user?.displayName,
    isGuest: user?.isGuest,
    theme,
  });
  const activePartner: PartnerName = accountProfile?.partnerSlot ?? fallbackIdentity.partner;
  const peerPartner: PartnerName = activePartner === 'Syasya' ? 'Yousef' : 'Syasya';
  const activeDisplayName = accountProfile?.displayName || user?.displayName || 'You';
  const isPaired = Boolean(pairStatus?.paired && pairStatus?.partner);
  const pairedPartnerName = pairStatus?.partner?.displayName || 'Partner';
  const viewerCurrency = normalizeCurrencyCode(accountProfile?.currency || 'USD');
  const partnerCurrency = pairStatus?.partner?.currency
    ? normalizeCurrencyCode(pairStatus.partner.currency)
    : null;
  const isPartnerLocked = Boolean(user && !user.isGuest);

  const resolveSlotLabel = useCallback(
    (slot: PartnerName | 'Both'): string => {
      if (slot === 'Both') return 'Both';
      return slot === activePartner ? activeDisplayName : pairedPartnerName;
    },
    [activePartner, activeDisplayName, pairedPartnerName]
  );

  const prayersEnabled = Boolean(accountProfile?.preferences?.prayersEnabled);
  const partnerPrayersShared = Boolean(
    pairStatus?.partner?.preferences?.prayersEnabled &&
      pairStatus?.partner?.preferences?.sharePrayersWithPartner
  );

  useEffect(() => {
    if (!canAccessCancerCare && healthHub === 'cancer') {
      setHealthHub('general');
    }
  }, [canAccessCancerCare, healthHub]);

  useEffect(() => {
    if (!prayersEnabled && view === 'prayers') {
      setView('home');
    }
  }, [prayersEnabled, view]);

  const activePartnerRef = useRef<PartnerName>(activePartner);
  activePartnerRef.current = activePartner;
  const healthHubRef = useRef<HealthHubTarget>(healthHub);
  healthHubRef.current = healthHub;
  const stateRef = useRef<SharedSpaceState>(state);
  stateRef.current = state;
  const pairStatusRef = useRef(pairStatus);
  pairStatusRef.current = pairStatus;
  const canAccessCancerCareRef = useRef(canAccessCancerCare);
  canAccessCancerCareRef.current = canAccessCancerCare;
  const useFirestoreSyncRef = useRef(useFirestoreSync);
  useFirestoreSyncRef.current = useFirestoreSync;
  const userRef = useRef(user);
  userRef.current = user;

  const activeSpaceId =
    user && !user.isGuest
      ? pairStatus?.paired && pairStatus.pairId
        ? pairStatus.pairId
        : buildSoloSpaceId(user.uid)
      : null;
  const activeMemberUidsKey =
    user && !user.isGuest
      ? pairStatus?.paired && pairStatus.partner?.uid
        ? [user.uid, pairStatus.partner.uid].sort().join(',')
        : user.uid
      : '';
  const activeSpaceIdRef = useRef<string | null>(activeSpaceId);
  activeSpaceIdRef.current = activeSpaceId;
  const activeMemberUidsRef = useRef<string[]>(activeMemberUidsKey ? activeMemberUidsKey.split(',') : []);
  activeMemberUidsRef.current = activeMemberUidsKey ? activeMemberUidsKey.split(',') : [];
  const latestRawFirestoreHealthRef = useRef<SharedHealthState | null>(null);

  const unreadNotificationCount = countUnreadNotifications(notifications, activePartner);

  const dismissLiveAlertBanner = useCallback(() => {
    setLiveAlertBanner(null);
    if (bannerTimerRef.current) {
      window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
  }, []);

  const triggerPartnerAlertBanner = useCallback((notif: CoupleNotification) => {
    setLiveAlertBanner(notif);
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => {
      setLiveAlertBanner(null);
      bannerTimerRef.current = null;
    }, 9000);
    ambientAudio.playChime();

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(notif.headline, {
          body: notif.detail,
          tag: notif.id,
        });
      } catch {
        // Ignore browser notification errors in sandboxed iframes
      }
    }
  }, []);

  const requestBrowserNotifications = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserNotifPermission('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setBrowserNotifPermission(result);
    } catch {
      // Ignore permission request failure
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2600);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  // Schedule debounced remote sync for workspace data (Firestore for Google users, REST for fallback)
  const scheduleWorkspaceRemoteSync = useCallback(
    (next: SharedSpaceState) => {
      if (!user || user.isGuest) return;
      if (workspaceSyncTimerRef.current) {
        window.clearTimeout(workspaceSyncTimerRef.current);
      }
      const payload = extractWorkspacePayload(next);
      workspaceSyncTimerRef.current = window.setTimeout(() => {
        workspaceSyncTimerRef.current = null;
        void (async () => {
          if (useFirestoreSyncRef.current && activeSpaceIdRef.current && userRef.current) {
            try {
              await saveCoupleWorkspaceFirestore({
                spaceId: activeSpaceIdRef.current,
                memberUids: activeMemberUidsRef.current,
                callerUid: userRef.current.uid,
                workspace: payload,
              });
            } catch (err) {
              console.error('Firestore workspace sync failed:', err);
            }
            return;
          }
          const token = await getIdToken().catch(() => null);
          if (!token) return;
          await syncCoupleWorkspaceRemote(payload, { token });
        })();
      }, 220);
    },
    [user, getIdToken]
  );

  const commitState = useCallback(
    (updater: (prev: SharedSpaceState) => SharedSpaceState, options?: { skipWorkspaceSync?: boolean }) => {
      setState((prev) => {
        const next = updater(prev);
        if (!options?.skipWorkspaceSync) {
          scheduleWorkspaceRemoteSync(next);
        }
        return next;
      });
    },
    [scheduleWorkspaceRemoteSync]
  );

  // Cross-account / cross-device real-time sync:
  // - Google Sign-In users: permanent Cloud Firestore real-time onSnapshot (never resets on server restarts)
  // - Email/Password fallback users: /api/couple/state + /ws/couple with cold-boot pair regression guard
  useEffect(() => {
    if (workspaceSyncTimerRef.current) {
      window.clearTimeout(workspaceSyncTimerRef.current);
      workspaceSyncTimerRef.current = null;
    }

    if (!user || user.isGuest) {
      setState(createEmptySpaceState());
      setNotifications([]);
      setLiveAlertBanner(null);
      setHealthHub('general');
      dispatchRemoteNotesSync([]);
      return;
    }

    if (useFirestoreSync) {
      // Wait for Firestore user+pair profile to finish hydrating so paired users go straight to pairId
      if (!accountProfile || accountProfile.uid !== user.uid || !activeSpaceId) {
        return;
      }

      setState(createEmptySpaceState());
      setNotifications([]);
      setLiveAlertBanner(null);

      let initialLoaded = false;
      const seenNotifIds = new Set<string>();
      const memberUids = activeMemberUidsKey ? activeMemberUidsKey.split(',') : [user.uid];

      const unsub = subscribeCoupleSpaceFirestore({
        spaceId: activeSpaceId,
        memberUids,
        callerUid: user.uid,
        onSnapshotData: ({ workspace, health, notifications: incomingNotifs }) => {
          const mergedWs = mergeWorkspacePayload(workspace);
          const mergedHealth = mergeHealthState(health, createEmptyHealthState());
          latestRawFirestoreHealthRef.current = mergedHealth;
          const sanitizedHealth = sanitizeHealthForViewer({
            health: mergedHealth,
            viewerSlot: activePartnerRef.current,
            partnerPreferences: pairStatusRef.current?.partner?.preferences,
            canAccessCancerCare: canAccessCancerCareRef.current,
          });
          setState({
            ...mergedWs,
            health: sanitizedHealth,
          });

          if (!initialLoaded) {
            initialLoaded = true;
            for (const n of incomingNotifs) seenNotifIds.add(n.id);
          } else {
            for (const n of incomingNotifs) {
              if (!seenNotifIds.has(n.id)) {
                seenNotifIds.add(n.id);
                if (n.actor !== activePartnerRef.current) {
                  triggerPartnerAlertBanner(n);
                }
              }
            }
          }
          setNotifications(incomingNotifs);
        },
        onError: (err) => {
          console.error('Firestore couple space sync error:', err);
        },
      });

      return () => {
        latestRawFirestoreHealthRef.current = null;
        unsub();
      };
    }

    // Immediately clear previous account's in-memory state before hydrating new account
    setState(createEmptySpaceState());
    setNotifications([]);
    setLiveAlertBanner(null);
    dispatchRemoteNotesSync([]);

    let cancelled = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let reconnectAttempt = 0;

    const applyRemoteHealth = (incomingHealth: SharedHealthState) => {
      const mergedHealth = mergeHealthState(incomingHealth, createEmptyHealthState());
      setState((prev) => ({ ...prev, health: mergedHealth }));
    };

    const applyRemoteWorkspace = (incomingWorkspace: Partial<WorkspaceSyncPayload> | undefined) => {
      const mergedWs = mergeWorkspacePayload(incomingWorkspace);
      setState((prev) => ({ ...prev, ...mergedWs }));
    };

    const hydrateFromServer = async () => {
      const token = await getIdToken().catch(() => null);
      if (cancelled || !token) return;
      const res = await fetchCoupleSpaceState({ token });
      if (cancelled || !res?.snapshot) return;
      if (res.user && res.pairStatus) {
        applyLivePairUpdate(res.user, res.pairStatus, 'init');
      }
      setState({
        ...mergeWorkspacePayload(res.snapshot.workspace),
        health: mergeHealthState(res.snapshot.health, createEmptyHealthState()),
      });
      if (Array.isArray(res.snapshot.notifications)) {
        setNotifications(res.snapshot.notifications);
      }
      if (Array.isArray(res.snapshot.notes)) {
        dispatchRemoteNotesSync(res.snapshot.notes);
      }
    };

    const connectWebSocket = async () => {
      if (cancelled || typeof WebSocket === 'undefined') return;
      const token = await getIdToken(reconnectAttempt >= 2).catch(() => null);
      if (cancelled || !token) return;
      try {
        const url = buildCoupleWebSocketUrl(token);
        const socket = new WebSocket(url);
        ws = socket;
        coupleWsRef.current = socket;

        socket.onopen = () => {
          reconnectAttempt = 0;
          if (pingTimer) window.clearInterval(pingTimer);
          pingTimer = window.setInterval(() => {
            if (socket.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({ type: 'PING' }));
            }
          }, 25_000);
        };

        socket.onmessage = (event) => {
          try {
            const msg = JSON.parse(String(event.data)) as CoupleRemoteSyncEvent;
            if (msg.type === 'PAIR_UPDATED' && msg.user && msg.pairStatus) {
              applyLivePairUpdate(msg.user, msg.pairStatus, 'pair_updated');
            } else if (msg.type === 'COUPLE_INIT' && msg.snapshot) {
              if (msg.user && msg.pairStatus) {
                applyLivePairUpdate(msg.user, msg.pairStatus, 'init');
              }
              setState({
                ...mergeWorkspacePayload(msg.snapshot.workspace),
                health: mergeHealthState(msg.snapshot.health, createEmptyHealthState()),
              });
              if (Array.isArray(msg.snapshot.notifications)) {
                setNotifications(msg.snapshot.notifications);
              }
              if (Array.isArray(msg.snapshot.notes)) {
                dispatchRemoteNotesSync(msg.snapshot.notes);
              }
            } else if (msg.type === 'COUPLE_NOTES_SYNC' && Array.isArray(msg.notes)) {
              dispatchRemoteNotesSync(msg.notes);
            } else if (msg.type === 'COUPLE_HEALTH_SYNC' && msg.health) {
              applyRemoteHealth(msg.health);
            } else if (msg.type === 'COUPLE_WORKSPACE_SYNC' && msg.workspace) {
              applyRemoteWorkspace(msg.workspace);
            } else if (msg.type === 'COUPLE_NOTIFICATION' && msg.notification) {
              if (Array.isArray(msg.notifications)) {
                setNotifications((prev) => mergeNotificationLists(prev, msg.notifications));
              } else {
                setNotifications((prev) => mergeNotificationLists(prev, [msg.notification]));
              }
              if (msg.notification.actor !== activePartnerRef.current) {
                triggerPartnerAlertBanner(msg.notification);
                if (msg.notification.category === 'health') {
                  setState((prev) => {
                    const entry: ActivityUpdate = {
                      id: `act_${msg.notification.id}`,
                      actor: msg.notification.actor,
                      headline: msg.notification.headline,
                      detail: msg.notification.detail,
                      timestamp: msg.notification.createdAt,
                      targetView: 'health',
                    };
                    if (prev.activities.some((a) => a.id === entry.id)) return prev;
                    return { ...prev, activities: [entry, ...prev.activities].slice(0, 20) };
                  });
                }
              }
            } else if (msg.type === 'COUPLE_NOTIFICATIONS_SYNC' && Array.isArray(msg.notifications)) {
              setNotifications(msg.notifications);
            } else if (msg.type === 'COUPLE_LIVE_EVENT') {
              dispatchCoupleLiveEvent(msg);
            }
          } catch {
            // Ignore malformed sync frames
          }
        };

        socket.onclose = (ev) => {
          if (coupleWsRef.current === socket) {
            coupleWsRef.current = null;
          }
          if (pingTimer) {
            window.clearInterval(pingTimer);
            pingTimer = null;
          }
          if (cancelled || ev.code === 4001) return;
          reconnectAttempt += 1;
          const delay = Math.min(8000, 1000 * Math.pow(1.6, Math.min(reconnectAttempt, 5)));
          reconnectTimer = window.setTimeout(() => {
            void connectWebSocket();
          }, delay);
        };

        socket.onerror = () => {
          socket.close();
        };
      } catch {
        // Ignore transient WS setup errors
      }
    };

    void hydrateFromServer();
    void connectWebSocket();

    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (pingTimer) window.clearInterval(pingTimer);
      if (ws) {
        if (coupleWsRef.current === ws) coupleWsRef.current = null;
        ws.onclose = null;
        ws.close();
      }
    };
  }, [
    user?.uid,
    user?.isGuest,
    accountProfile?.uid,
    useFirestoreSync,
    activeSpaceId,
    activeMemberUidsKey,
    pairStatus?.pairId,
    getIdToken,
    applyLivePairUpdate,
    triggerPartnerAlertBanner,
  ]);

  // Re-sanitize cached Firestore health state immediately when partner sharing prefs or Cancer Care access changes
  const partnerPrefsKey = JSON.stringify(pairStatus?.partner?.preferences ?? null);
  useEffect(() => {
    if (!useFirestoreSync || !latestRawFirestoreHealthRef.current) return;
    const sanitizedHealth = sanitizeHealthForViewer({
      health: latestRawFirestoreHealthRef.current,
      viewerSlot: activePartner,
      partnerPreferences: pairStatus?.partner?.preferences,
      canAccessCancerCare,
    });
    setState((prev) => ({ ...prev, health: sanitizedHealth }));
  }, [useFirestoreSync, activePartner, partnerPrefsKey, canAccessCancerCare]);

  // Global Cmd/Ctrl+K shortcut for search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pushActivity = (
    prev: SharedSpaceState,
    actor: PartnerName,
    headline: string,
    detail: string,
    targetView: ActivityUpdate['targetView']
  ): ActivityUpdate[] => {
    const entry: ActivityUpdate = {
      id: `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      actor,
      headline,
      detail,
      timestamp: Date.now(),
      targetView,
    };
    return [entry, ...prev.activities].slice(0, 20);
  };

  // Study timer interval
  useEffect(() => {
    if (!studyRunning) return;
    const iv = window.setInterval(() => {
      setStudySecondsLeft((prev) => {
        if (prev <= 1) {
          setStudyRunning(false);
          ambientAudio.playChime();
          const mins = Math.max(1, Math.round(studyTotalSeconds / 60));
          if (studyPhase === 'focus') {
            commitState((s) => ({
              ...s,
              studySessions: [
                {
                  id: `ss_${Date.now().toString(36)}`,
                  title: studyLabel || 'Focus session',
                  minutes: mins,
                  mode: studyMode,
                  participant: activePartner,
                  completedAt: Date.now(),
                },
                ...s.studySessions,
              ],
              activities: pushActivity(
                s,
                activePartner,
                `${activeDisplayName} completed a ${mins}m study session`,
                studyLabel || 'Great focus!',
                'rooms'
              ),
            }));
            showToast(`Study session complete · +${mins}m logged`);
          }
          return studyTotalSeconds;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(iv);
  }, [studyRunning, studyTotalSeconds, studyPhase, studyLabel, studyMode, activePartner, activeDisplayName, commitState, showToast]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setTheme(mode);
  }, []);

  const openRooms = useCallback((tab: RoomSubTab) => {
    setRoomSubTab(tab);
    setView('rooms');
  }, []);

  const openHealthHub = useCallback((hub: HealthHubTarget) => {
    setHealthHub(hub);
    setView('health');
  }, []);

  const markNotificationsRead = useCallback(
    (ids?: string[]) => {
      setNotifications((prev) => markNotificationsReadForPartner(prev, activePartner, ids));
      void (async () => {
        if (useFirestoreSyncRef.current && activeSpaceIdRef.current && userRef.current) {
          try {
            await markCoupleNotificationsReadFirestore({
              spaceId: activeSpaceIdRef.current,
              callerUid: userRef.current.uid,
              partnerSlot: activePartner,
              ids,
            });
          } catch (err) {
            console.error('Firestore markNotificationsRead failed:', err);
          }
          return;
        }
        const token = await getIdToken().catch(() => null);
        if (!token) return;
        const res = await markCoupleNotificationsReadRemote(ids, { token });
        if (res?.notifications) {
          setNotifications(res.notifications);
        }
      })();
    },
    [activePartner, getIdToken]
  );

  // Tasks mutations
  const toggleTask = useCallback(
    (id: string) => {
      commitState((prev) => {
        const target = prev.tasks.find((t) => t.id === id);
        if (!target) return prev;
        const nextDone = !target.done;
        return {
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === id ? { ...t, done: nextDone } : t)),
          activities: nextDone
            ? pushActivity(
                prev,
                activePartner,
                `${activeDisplayName} checked off “${target.title}”`,
                'You’re both making progress.',
                'tasks'
              )
            : prev.activities,
        };
      });
    },
    [activePartner, activeDisplayName, commitState]
  );

  const addTask = useCallback(
    (task: Omit<SharedTask, 'id'>) => {
      const id = `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      commitState((prev) => ({
        ...prev,
        tasks: [{ ...task, id }, ...prev.tasks],
        activities: pushActivity(
          prev,
          activePartner,
          `${activeDisplayName} added task “${task.title}”`,
          `${resolveSlotLabel(task.assignee)} · ${task.dueTime}`,
          'tasks'
        ),
      }));
      showToast('Task added');
    },
    [activePartner, activeDisplayName, resolveSlotLabel, commitState, showToast]
  );

  const updateTask = useCallback(
    (id: string, patch: Partial<SharedTask>) => {
      commitState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      }));
    },
    [commitState]
  );

  const deleteTask = useCallback(
    (id: string) => {
      commitState((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== id),
      }));
      showToast('Task removed');
    },
    [commitState, showToast]
  );

  // Calendar mutations
  const addEvent = useCallback(
    (event: Omit<SharedEvent, 'id'>) => {
      const id = `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      commitState((prev) => ({
        ...prev,
        events: [...prev.events, { ...event, id }].sort((a, b) => a.date.localeCompare(b.date)),
        activities: pushActivity(
          prev,
          activePartner,
          `${activeDisplayName} planned “${event.title}”`,
          `${event.date} · ${event.time}`,
          'calendar'
        ),
      }));
      showToast('Event added to shared calendar');
    },
    [activePartner, activeDisplayName, commitState, showToast]
  );

  const updateEvent = useCallback(
    (id: string, patch: Partial<SharedEvent>) => {
      commitState((prev) => ({
        ...prev,
        events: prev.events.map((e) => (e.id === id ? { ...e, ...patch } : e)),
      }));
    },
    [commitState]
  );

  const deleteEvent = useCallback(
    (id: string) => {
      commitState((prev) => ({
        ...prev,
        events: prev.events.filter((e) => e.id !== id),
      }));
      showToast('Event deleted');
    },
    [commitState, showToast]
  );

  // Money mutations
  const addGoal = useCallback(
    (goal: Omit<SavingsGoal, 'id'>) => {
      const id = `g_${Date.now().toString(36)}`;
      const currency = normalizeCurrencyCode(goal.currency || viewerCurrency);
      commitState((prev) => ({ ...prev, goals: [...prev.goals, { ...goal, currency, id }] }));
      showToast('Savings goal added');
    },
    [viewerCurrency, commitState, showToast]
  );

  const contributeGoal = useCallback(
    (id: string, amount: number) => {
      if (!Number.isFinite(amount) || amount <= 0) return;
      commitState((prev) => {
        const goal = prev.goals.find((g) => g.id === id);
        const goalCur = normalizeCurrencyCode(goal?.currency || viewerCurrency);
        return {
          ...prev,
          goals: prev.goals.map((g) =>
            g.id === id ? { ...g, savedAmount: Math.round((g.savedAmount + amount) * 100) / 100 } : g
          ),
          activities: goal
            ? pushActivity(
                prev,
                activePartner,
                `${activeDisplayName} added ${formatSingleCurrency(amount, goalCur)} to “${goal.title}”`,
                'Closer to your shared goal.',
                'money'
              )
            : prev.activities,
        };
      });
      showToast('Added contribution to goal');
    },
    [activePartner, activeDisplayName, viewerCurrency, commitState, showToast]
  );

  const deleteGoal = useCallback(
    (id: string) => {
      commitState((prev) => ({ ...prev, goals: prev.goals.filter((g) => g.id !== id) }));
      showToast('Goal removed');
    },
    [commitState, showToast]
  );

  const addExpense = useCallback(
    (expense: Omit<SharedExpense, 'id'>) => {
      const id = `ex_${Date.now().toString(36)}`;
      const currency = normalizeCurrencyCode(expense.currency || viewerCurrency);
      commitState((prev) => ({
        ...prev,
        expenses: [{ ...expense, currency, id }, ...prev.expenses],
        activities: pushActivity(
          prev,
          activePartner,
          `${activeDisplayName} logged ${formatSingleCurrency(expense.amount, currency)} for ${expense.title}`,
          `${expense.category} · paid by ${resolveSlotLabel(expense.paidBy)}`,
          'money'
        ),
      }));
      showToast('Expense logged');
    },
    [activePartner, activeDisplayName, viewerCurrency, resolveSlotLabel, commitState, showToast]
  );

  const deleteExpense = useCallback(
    (id: string) => {
      commitState((prev) => ({ ...prev, expenses: prev.expenses.filter((e) => e.id !== id) }));
      showToast('Expense removed');
    },
    [commitState, showToast]
  );

  const settleAllExpenses = useCallback(() => {
    commitState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => ({ ...e, settled: true })),
      activities: pushActivity(
        prev,
        activePartner,
        `${activeDisplayName} marked shared balances settled`,
        'All even again.',
        'money'
      ),
    }));
    showToast('Balances marked settled');
  }, [activePartner, activeDisplayName, commitState, showToast]);

  // Study controls
  const startPauseStudy = useCallback(() => {
    setStudyRunning((r) => !r);
  }, []);

  const resetStudy = useCallback(() => {
    setStudyRunning(false);
    setStudySecondsLeft(studyTotalSeconds);
  }, [studyTotalSeconds]);

  const selectStudyPreset = useCallback((mode: 'pomodoro' | 'deep' | 'custom', focusMins: number) => {
    const safeMins = Math.max(1, Math.min(180, Math.round(focusMins)));
    setStudyRunning(false);
    setStudyMode(mode);
    setStudyPhase('focus');
    setStudyTotalSeconds(safeMins * 60);
    setStudySecondsLeft(safeMins * 60);
  }, []);

  const logStudySession = useCallback(
    (session: Omit<StudySessionLog, 'id' | 'completedAt'>) => {
      commitState((prev) => ({
        ...prev,
        studySessions: [
          { ...session, id: `ss_${Date.now().toString(36)}`, completedAt: Date.now() },
          ...prev.studySessions,
        ],
      }));
      showToast(`Logged ${session.minutes}m focus session`);
    },
    [commitState, showToast]
  );

  // Memories mutations
  const addMemory = useCallback(
    (memory: Omit<SharedMemory, 'id' | 'createdAt' | 'paletteSeed'>) => {
      const id = `mem_${Date.now().toString(36)}`;
      commitState((prev) => ({
        ...prev,
        memories: [
          { ...memory, id, createdAt: Date.now(), paletteSeed: prev.memories.length % 4 },
          ...prev.memories,
        ],
        activities: pushActivity(
          prev,
          activePartner,
          `${activeDisplayName} added a new memory`,
          `“${memory.title}” · just now`,
          'memories'
        ),
      }));
      showToast('Memory saved');
    },
    [activePartner, activeDisplayName, commitState, showToast]
  );

  const toggleFavoriteMemory = useCallback(
    (id: string) => {
      commitState((prev) => ({
        ...prev,
        memories: prev.memories.map((m) => (m.id === id ? { ...m, favorite: !m.favorite } : m)),
      }));
    },
    [commitState]
  );

  const deleteMemory = useCallback(
    (id: string) => {
      commitState((prev) => ({
        ...prev,
        memories: prev.memories.filter((m) => m.id !== id),
      }));
      showToast('Memory deleted');
    },
    [commitState, showToast]
  );

  // Chat update
  const updateChat = useCallback(
    (updater: (prev: ChatStoreState) => ChatStoreState) => {
      commitState((prev) => ({ ...prev, chat: updater(prev.chat) }));
    },
    [commitState]
  );

  // Scratchpad mutations
  const updateScratchpad = useCallback(
    (content: string) => {
      const normalized = normalizeScratchpadText(content);
      commitState((prev) => ({
        ...prev,
        scratchpad: {
          content: normalized,
          updatedBy: activePartner,
          updatedAt: Date.now(),
        },
      }));
    },
    [activePartner, commitState]
  );

  const clearScratchpad = useCallback(() => {
    commitState((prev) => ({
      ...prev,
      scratchpad: {
        content: '',
        updatedBy: activePartner,
        updatedAt: Date.now(),
      },
    }));
    showToast('Scratchpad cleared');
  }, [activePartner, commitState, showToast]);

  // Health & Care mutations — every change syncs across accounts respecting server-enforced privacy
  const updateHealth = useCallback(
    (
      updater: (prev: SharedHealthState) => SharedHealthState,
      activity?: { hub?: HealthHubTarget; headline: string; detail: string }
    ) => {
      const hub: HealthHubTarget = activity?.hub ?? healthHubRef.current;
      const hubLabel =
        hub === 'cancer'
          ? 'Cancer Care & Support'
          : hub === 'general'
            ? 'Health & Wellness'
            : 'Period & Cycle';
      const headline =
        activity?.headline?.trim() ||
        `${activeDisplayName} updated ${hubLabel}`;
      const detail =
        activity?.detail?.trim() ||
        'Health & Care was updated.';

      const nextHealth = updater(stateRef.current.health);
      commitState(
        (prev) => ({
          ...prev,
          health: nextHealth,
          activities: pushActivity(prev, activePartner, headline, detail, 'health'),
        }),
        { skipWorkspaceSync: true }
      );

      void (async () => {
        if (useFirestoreSyncRef.current && activeSpaceIdRef.current && userRef.current) {
          try {
            await saveCoupleHealthFirestore({
              spaceId: activeSpaceIdRef.current,
              memberUids: activeMemberUidsRef.current,
              callerUid: userRef.current.uid,
              editorSlot: activePartner,
              partnerPreferences: pairStatusRef.current?.partner?.preferences,
              canAccessCancerCare: canAccessCancerCareRef.current,
              incomingHealth: nextHealth,
              change: { hub, headline, detail },
            });
          } catch (err) {
            console.error('Firestore health sync failed:', err);
          }
          return;
        }
        const token = await getIdToken().catch(() => null);
        if (!token) return;
        const res = await syncCoupleHealthRemote(
          nextHealth,
          { hub, headline, detail },
          { token }
        );
        if (res?.health) {
          setState((prev) => ({
            ...prev,
            health: mergeHealthState(res.health, createEmptyHealthState()),
          }));
        }
        if (res?.notifications) {
          setNotifications((prev) => mergeNotificationLists(prev, res.notifications!));
        }
      })();
    },
    [activePartner, activeDisplayName, commitState, getIdToken]
  );

  const togglePrayerCheckIn = useCallback(
    (isoDate: string, prayerId: FivePrayerId) => {
      commitState((prev) => {
        const { next } = togglePrayerCompletion(prev.prayers, activePartner, isoDate, prayerId);
        return {
          ...prev,
          prayers: next,
        };
      });
    },
    [activePartner, commitState]
  );

  const sendPrayerReminder = useCallback(
    (prayerId: FivePrayerId, prayerLabel: string, customMessage?: string) => {
      const msgText =
        customMessage?.trim() ||
        `Gentle reminder for ${prayerLabel} prayer — may it bring you peace.`;
      const { next: nextPrayers } = appendPrayerReminder(stateRef.current.prayers, {
        prayerId,
        fromSlot: activePartner,
        fromName: activeDisplayName,
        message: msgText,
      });
      const headline = `${activeDisplayName} reminded you for ${prayerLabel} prayer`;
      const detail = msgText;

      const nextState: SharedSpaceState = {
        ...stateRef.current,
        prayers: nextPrayers,
        activities: pushActivity(stateRef.current, activePartner, headline, detail, 'prayers'),
      };
      commitState(() => nextState, { skipWorkspaceSync: useFirestoreSyncRef.current });

      void (async () => {
        if (useFirestoreSyncRef.current && activeSpaceIdRef.current && userRef.current) {
          try {
            await sendPrayerReminderFirestore({
              spaceId: activeSpaceIdRef.current,
              memberUids: activeMemberUidsRef.current,
              callerUid: userRef.current.uid,
              actorSlot: activePartner,
              workspace: extractWorkspacePayload(nextState),
              headline,
              detail,
            });
          } catch (err) {
            console.error('Firestore prayer reminder sync failed:', err);
          }
          return;
        }
        const token = await getIdToken().catch(() => null);
        if (!token) return;
        const res = await sendPrayerReminderRemote({ headline, detail }, { token });
        if (res?.notifications) {
          setNotifications((prev) => mergeNotificationLists(prev, res.notifications!));
        }
      })();
    },
    [activePartner, activeDisplayName, commitState, getIdToken]
  );

  const updateTasbih = useCallback(
    (phraseId: string, count: number, target: number) => {
      commitState((prev) => {
        const base: SharedPrayersState = prev.prayers ?? createEmptyPrayersState();
        return {
          ...prev,
          prayers: {
            ...base,
            tasbihBySlot: {
              ...(base.tasbihBySlot ?? {}),
              [activePartner]: { phraseId, count, target },
            },
          },
        };
      });
    },
    [activePartner, commitState]
  );

  const setAnniversaryDate = useCallback(
    (isoDate: string) => {
      commitState((prev) => ({ ...prev, anniversaryDate: isoDate }));
      showToast('Anniversary date updated');
    },
    [commitState, showToast]
  );

  const exportBackupJson = useCallback(() => JSON.stringify(state, null, 2), [state]);

  const importBackupJson = useCallback(
    (jsonStr: string) => {
      try {
        const parsed = JSON.parse(jsonStr) as Partial<SharedSpaceState>;
        if (!Array.isArray(parsed.tasks) || !Array.isArray(parsed.events)) return false;
        const merged: SharedSpaceState = {
          ...mergeWorkspacePayload(parsed),
          health: mergeHealthState(parsed.health, createEmptyHealthState()),
        };
        setState(merged);
        scheduleWorkspaceRemoteSync(merged);
        showToast('Backup restored');
        return true;
      } catch {
        return false;
      }
    },
    [scheduleWorkspaceRemoteSync, showToast]
  );

  const resetDemoData = useCallback(() => {
    const fresh = createEmptySpaceState();
    setState(fresh);
    scheduleWorkspaceRemoteSync(fresh);
    showToast('Workspace cleared to fresh empty state');
  }, [scheduleWorkspaceRemoteSync, showToast]);

  // --- Creative Couple Features & Real-Time Live Events ---
  const sendLiveEvent = useCallback(
    (eventType: CoupleLiveEventType, payload: Record<string, unknown>) => {
      const sock = coupleWsRef.current;
      if (sock && sock.readyState === WebSocket.OPEN) {
        sock.send(JSON.stringify({ type: 'COUPLE_LIVE_EVENT', eventType, payload }));
        return;
      }
      // Dispatch locally for immediate feedback + send via HTTP route for paired partner
      dispatchCoupleLiveEvent({
        type: 'COUPLE_LIVE_EVENT',
        eventType,
        actor: activePartner,
        actorName: activeDisplayName,
        payload,
        sentAt: Date.now(),
      });
      void (async () => {
        const token = await getIdToken().catch(() => null);
        if (token) {
          await sendCoupleLiveEventRemote(eventType, payload, { token });
        }
      })();
    },
    [activePartner, activeDisplayName, getIdToken]
  );

  const sendHeartbeatNudge = useCallback(
    (message?: string) => {
      const note = (message || '').trim().slice(0, 120) || 'Thinking of you right now';
      sendLiveEvent('HEARTBEAT_NUDGE', { message: note });
      showToast('Sent a gentle heartbeat pulse');
    },
    [sendLiveEvent, showToast]
  );

  const updateMyMood = useCallback(
    (patch: Partial<PartnerMoodStatus>) => {
      commitState((prev) => {
        const current = prev.moodStatuses?.[activePartner] ?? {
          moodId: 'free_to_call',
          customNote: '',
          updatedAt: Date.now(),
        };
        return {
          ...prev,
          moodStatuses: {
            ...(prev.moodStatuses ?? {}),
            [activePartner]: {
              ...current,
              ...patch,
              updatedAt: Date.now(),
            },
          },
        };
      });
    },
    [activePartner, commitState]
  );

  const addTimeCapsule = useCallback(
    (capsule: Omit<TimeCapsuleLetter, 'id' | 'author' | 'createdAt' | 'openedAt' | 'openedBy'>) => {
      const id = `cap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const item: TimeCapsuleLetter = {
        ...capsule,
        id,
        author: activePartner,
        openedAt: null,
        openedBy: null,
        createdAt: Date.now(),
      };
      commitState((prev) => ({
        ...prev,
        timeCapsules: [item, ...(prev.timeCapsules ?? [])].slice(0, 40),
        activities: pushActivity(
          prev,
          activePartner,
          `${activeDisplayName} sealed a Time-Capsule letter`,
          `“${item.title}”`,
          'home'
        ),
      }));
      showToast('Time-capsule letter sealed');
    },
    [activePartner, activeDisplayName, commitState, showToast]
  );

  const openTimeCapsule = useCallback(
    (id: string) => {
      commitState((prev) => ({
        ...prev,
        timeCapsules: (prev.timeCapsules ?? []).map((c) =>
          c.id === id && !c.openedAt
            ? { ...c, openedAt: Date.now(), openedBy: activePartner }
            : c
        ),
      }));
    },
    [activePartner, commitState]
  );

  const deleteTimeCapsule = useCallback(
    (id: string) => {
      commitState((prev) => ({
        ...prev,
        timeCapsules: (prev.timeCapsules ?? []).filter((c) => c.id !== id),
      }));
      showToast('Time-capsule removed');
    },
    [commitState, showToast]
  );

  const answerDailyQuestion = useCallback(
    (isoDate: string, answerText: string) => {
      const clean = answerText.trim().slice(0, 600);
      if (!clean) return;
      const meta = getPromptForIsoDate(isoDate);
      commitState((prev) => {
        const base: SharedDailyQuestionsState = prev.dailyQuestions ?? { entries: [], gratitudeNotes: [] };
        const existingIdx = base.entries.findIndex((e) => e.date === isoDate);
        let nextEntries = [...base.entries];
        if (existingIdx >= 0) {
          const existing = nextEntries[existingIdx];
          nextEntries[existingIdx] = {
            ...existing,
            answers: {
              ...existing.answers,
              [activePartner]: { text: clean, answeredAt: Date.now() },
            },
          };
        } else {
          nextEntries = [
            {
              date: isoDate,
              prompt: meta.prompt,
              category: meta.category,
              answers: {
                [activePartner]: { text: clean, answeredAt: Date.now() },
              },
            },
            ...nextEntries,
          ].slice(0, 120);
        }
        return {
          ...prev,
          dailyQuestions: {
            ...base,
            entries: nextEntries,
          },
          activities: pushActivity(
            prev,
            activePartner,
            `${activeDisplayName} answered today’s couple question`,
            meta.prompt,
            'home'
          ),
        };
      });
      showToast('Daily answer saved');
    },
    [activePartner, activeDisplayName, commitState, showToast]
  );

  const addGratitudeNote = useCallback(
    (text: string) => {
      const clean = text.trim().slice(0, 280);
      if (!clean) return;
      const todayIso = new Date().toISOString().slice(0, 10);
      commitState((prev) => {
        const base: SharedDailyQuestionsState = prev.dailyQuestions ?? { entries: [], gratitudeNotes: [] };
        return {
          ...prev,
          dailyQuestions: {
            ...base,
            gratitudeNotes: [
              {
                id: `gr_${Date.now().toString(36)}`,
                date: todayIso,
                author: activePartner,
                text: clean,
                createdAt: Date.now(),
              },
              ...base.gratitudeNotes,
            ].slice(0, 80),
          },
        };
      });
      showToast('Added to gratitude keepsake');
    },
    [activePartner, commitState, showToast]
  );

  const updateDecisionWheel = useCallback(
    (updater: (prev: SharedDecisionWheelState) => SharedDecisionWheelState) => {
      commitState((prev) => ({
        ...prev,
        decisionWheel: updater(prev.decisionWheel ?? createDefaultDecisionWheelState()),
      }));
    },
    [commitState]
  );

  const updateDoodleState = useCallback(
    (updater: (prev: SharedDoodleState) => SharedDoodleState) => {
      commitState((prev) => {
        const next = updater(prev.doodleState ?? createEmptyDoodleState());
        return {
          ...prev,
          doodleState: {
            ...next,
            strokes: next.strokes.slice(-140),
          },
        };
      });
    },
    [commitState]
  );

  const updateCinemaState = useCallback(
    (updater: (prev: SharedCinemaState) => SharedCinemaState) => {
      commitState((prev) => ({
        ...prev,
        cinemaState: updater(prev.cinemaState ?? createEmptyCinemaState()),
      }));
    },
    [commitState]
  );

  const addMemoryMapPin = useCallback(
    (pin: Omit<MemoryMapPin, 'id' | 'addedBy' | 'createdAt'>) => {
      const id = `pin_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      commitState((prev) => ({
        ...prev,
        memoryMapPins: [
          {
            ...pin,
            id,
            addedBy: activePartner,
            createdAt: Date.now(),
          },
          ...(prev.memoryMapPins ?? []),
        ].slice(0, 80),
      }));
      showToast(`Pinned ${pin.name} on your shared map`);
    },
    [activePartner, commitState, showToast]
  );

  const deleteMemoryMapPin = useCallback(
    (id: string) => {
      commitState((prev) => ({
        ...prev,
        memoryMapPins: (prev.memoryMapPins ?? []).filter((p) => p.id !== id),
      }));
      showToast('Map pin removed');
    },
    [commitState, showToast]
  );

  const updatePolaroidPosition = useCallback(
    (memoryId: string, pos: PolaroidCardPosition) => {
      commitState((prev) => ({
        ...prev,
        polaroidLayout: {
          ...(prev.polaroidLayout ?? {}),
          [memoryId]: pos,
        },
      }));
    },
    [commitState]
  );

  const shareSongToChat = useCallback(
    (track: { title: string; artist: string; videoId?: string; url?: string }) => {
      const link =
        track.url ||
        (track.videoId ? `https://music.youtube.com/watch?v=${encodeURIComponent(track.videoId)}` : '');
      const text = link
        ? `🎵 Now playing: *${track.title}* — ${track.artist}\n${link}`
        : `🎵 Now playing: *${track.title}* — ${track.artist}`;
      const msgId = `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      commitState((prev) => ({
        ...prev,
        chat: {
          ...prev.chat,
          us: [
            ...prev.chat.us,
            {
              id: msgId,
              w: 'me',
              k: 't',
              x: text,
              ts: Date.now(),
              s: 2,
            },
          ],
        },
        activities: pushActivity(
          prev,
          activePartner,
          `${activeDisplayName} shared a song to chat`,
          `${track.title} — ${track.artist}`,
          'chat'
        ),
      }));
      showToast('Shared song to Couple Chat');
    },
    [activePartner, activeDisplayName, commitState, showToast]
  );

  const openPlanner = useCallback((ctx = 'general') => {
    setPlannerContext(ctx);
    setPlannerOpen(true);
  }, []);

  const closePlanner = useCallback(() => setPlannerOpen(false), []);

  return (
    <SpaceContext.Provider
      value={{
        theme,
        activePartner,
        peerPartner,
        activeDisplayName,
        pairedPartnerName,
        isPaired,
        viewerCurrency,
        partnerCurrency,
        resolveSlotLabel,
        isPartnerLocked,
        setThemeMode,
        view,
        setView,
        roomSubTab,
        setRoomSubTab,
        openRooms,
        healthHub,
        setHealthHub,
        openHealthHub,
        state,
        toggleTask,
        addTask,
        updateTask,
        deleteTask,
        addEvent,
        updateEvent,
        deleteEvent,
        addGoal,
        contributeGoal,
        deleteGoal,
        addExpense,
        deleteExpense,
        settleAllExpenses,
        studySecondsLeft,
        studyTotalSeconds,
        studyRunning,
        studyMode,
        studyPhase,
        studyLabel,
        setStudyLabel,
        startPauseStudy,
        resetStudy,
        selectStudyPreset,
        logStudySession,
        addMemory,
        toggleFavoriteMemory,
        deleteMemory,
        updateChat,
        updateScratchpad,
        clearScratchpad,
        updateHealth,
        prayersEnabled,
        partnerPrayersShared,
        togglePrayerCheckIn,
        sendPrayerReminder,
        updateTasbih,
        sendLiveEvent,
        sendHeartbeatNudge,
        updateMyMood,
        addTimeCapsule,
        openTimeCapsule,
        deleteTimeCapsule,
        answerDailyQuestion,
        addGratitudeNote,
        updateDecisionWheel,
        updateDoodleState,
        updateCinemaState,
        addMemoryMapPin,
        deleteMemoryMapPin,
        updatePolaroidPosition,
        shareSongToChat,
        notifications,
        unreadNotificationCount,
        liveAlertBanner,
        dismissLiveAlertBanner,
        markNotificationsRead,
        browserNotifPermission,
        requestBrowserNotifications,
        setAnniversaryDate,
        exportBackupJson,
        importBackupJson,
        resetDemoData,
        toastMessage,
        showToast,
        searchOpen,
        setSearchOpen,
        plannerOpen,
        plannerContext,
        openPlanner,
        closePlanner,
        settingsOpen,
        setSettingsOpen,
      }}
    >
      {children}
    </SpaceContext.Provider>
  );
}

export function useSpace(): SpaceContextValue {
  const ctx = useContext(SpaceContext);
  if (!ctx) throw new Error('useSpace must be used inside SpaceProvider');
  return ctx;
}
