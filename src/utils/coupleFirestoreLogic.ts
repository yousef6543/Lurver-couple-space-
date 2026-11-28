import {
  createEmptyHealthState,
  createEmptyPeriodState,
  type SharedHealthState,
} from './healthCareLogic.ts';
import {
  createEmptyWorkspacePayload,
  type WorkspaceSyncPayload,
} from '../data/seedData.ts';
import type { PartnerName } from './spaceLogic.ts';
import type {
  AccountHealthPrivacy,
  PairStatusPayload,
  PublicAccountProfile,
} from './pairingLogic.ts';
import {
  DEFAULT_HEALTH_PRIVACY,
  normalizeEmail,
  normalizePairCode,
} from './pairingLogic.ts';
import type { CoupleNotification } from './coupleSyncLogic.ts';
import { MAX_COUPLE_NOTIFICATIONS } from './coupleSyncLogic.ts';
import type { OverlayMediaItem } from './overlayNotesLogic.ts';
import { createEmptyPrayersState } from './prayerLogic.ts';

export const FIRESTORE_SAFE_SPACE_BYTES = 820_000;
export const FIRESTORE_SAFE_NOTE_MEDIA_BYTES = 720_000;

export function buildSoloSpaceId(uid: string): string {
  return `solo_${uid}`;
}

export function buildFirestorePairId(uidA: string, uidB: string): string {
  const ordered = [uidA, uidB].sort();
  return `pair_${ordered[0]}_${ordered[1]}`.slice(0, 128);
}

export function buildPairCodeLookupKey(pairCode: string): string | null {
  const norm = normalizePairCode(pairCode);
  if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(norm)) return null;
  return `code_${norm}`;
}

export async function hashEmailHex(email: string): Promise<string> {
  const normalized = normalizeEmail(email);
  const data = new TextEncoder().encode(normalized);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function buildEmailLookupKey(email: string): Promise<string | null> {
  const normalized = normalizeEmail(email);
  if (!normalized || !normalized.includes('@')) return null;
  const hash = await hashEmailHex(normalized);
  return `email_${hash}`;
}

export function sanitizeIdForFirestore(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  if (cleaned.length >= 1) return cleaned;
  return `${fallbackPrefix}_${Date.now().toString(36)}`;
}

export interface MinimalPairDocForSelection {
  pairId: string;
  memberUids: string[];
  pairedAt: number;
}

/**
 * If multiple pair documents ever exist for the same user (e.g., race condition),
 * pick deterministically: prefer the earliest pairedAt (ties broken by pairId).
 */
export function selectAuthoritativePairDoc<T extends MinimalPairDocForSelection>(
  pairs: T[]
): T | null {
  if (!pairs || pairs.length === 0) return null;
  const sorted = [...pairs].sort((a, b) => {
    const diff = (a.pairedAt || 0) - (b.pairedAt || 0);
    if (diff !== 0) return diff;
    return a.pairId.localeCompare(b.pairId);
  });
  return sorted[0];
}

/**
 * Strips fields the viewer is not permitted to see:
 * - Cancer Care is stripped unless viewer or active partner is authorized.
 * - Partner's Period & Cycle slot is hidden unless partner enabled + shared it.
 * - Partner's General Health slot is hidden unless partner enabled + shared it.
 */
export function sanitizeHealthForViewer(params: {
  health: SharedHealthState;
  viewerSlot: PartnerName;
  partnerPreferences?: AccountHealthPrivacy | null;
  canAccessCancerCare: boolean;
}): SharedHealthState {
  const { health, viewerSlot, canAccessCancerCare } = params;
  const peerSlot: PartnerName = viewerSlot === 'Syasya' ? 'Yousef' : 'Syasya';
  const partnerPrefs = params.partnerPreferences ?? DEFAULT_HEALTH_PRIVACY;

  const empty = createEmptyHealthState();
  const nextPeriodBySlot = { ...(health.periodBySlot ?? {}) };
  const nextGeneralBySlot = { ...(health.generalHealthBySlot ?? {}) };

  const canViewPartnerPeriod = Boolean(
    partnerPrefs.periodTrackingEnabled && partnerPrefs.sharePeriodWithPartner
  );
  const canViewPartnerGeneral = Boolean(
    partnerPrefs.generalHealthEnabled && partnerPrefs.shareGeneralHealthWithPartner
  );

  if (!canViewPartnerPeriod) {
    delete nextPeriodBySlot[peerSlot];
  }
  if (!canViewPartnerGeneral) {
    delete nextGeneralBySlot[peerSlot];
  }

  // Legacy `health.period` mirrors Syasya's period when present; hide if viewer is Yousef and Syasya isn't sharing
  const nextLegacyPeriod =
    viewerSlot === 'Syasya' || canViewPartnerPeriod
      ? health.period ?? createEmptyPeriodState()
      : createEmptyPeriodState();

  return {
    period: nextLegacyPeriod,
    periodBySlot: nextPeriodBySlot,
    generalHealthBySlot: nextGeneralBySlot,
    cancerCare: canAccessCancerCare ? health.cancerCare : empty.cancerCare,
  };
}

/**
 * When writing a health update from the viewer's client into the shared Firestore
 * document, preserve the partner's private slots from the latest stored doc so a
 * viewer who cannot see the partner's private data never accidentally erases it.
 */
export function mergeHealthUpdatePreservingPartnerPrivate(params: {
  storedHealth: SharedHealthState;
  incomingHealth: SharedHealthState;
  editorSlot: PartnerName;
  partnerPreferences?: AccountHealthPrivacy | null;
  canAccessCancerCare: boolean;
}): SharedHealthState {
  const { storedHealth, incomingHealth, editorSlot, canAccessCancerCare } = params;
  const peerSlot: PartnerName = editorSlot === 'Syasya' ? 'Yousef' : 'Syasya';
  const partnerPrefs = params.partnerPreferences ?? DEFAULT_HEALTH_PRIVACY;

  const editorCanSeePartnerPeriod = Boolean(
    partnerPrefs.periodTrackingEnabled && partnerPrefs.sharePeriodWithPartner
  );
  const editorCanSeePartnerGeneral = Boolean(
    partnerPrefs.generalHealthEnabled && partnerPrefs.shareGeneralHealthWithPartner
  );

  const mergedPeriodBySlot = { ...(incomingHealth.periodBySlot ?? {}) };
  if (!editorCanSeePartnerPeriod && storedHealth.periodBySlot?.[peerSlot]) {
    mergedPeriodBySlot[peerSlot] = storedHealth.periodBySlot[peerSlot];
  }

  const mergedGeneralBySlot = { ...(incomingHealth.generalHealthBySlot ?? {}) };
  if (!editorCanSeePartnerGeneral && storedHealth.generalHealthBySlot?.[peerSlot]) {
    mergedGeneralBySlot[peerSlot] = storedHealth.generalHealthBySlot[peerSlot];
  }

  const mergedLegacyPeriod =
    editorSlot === 'Syasya' || editorCanSeePartnerPeriod
      ? incomingHealth.period
      : storedHealth.period ?? incomingHealth.period;

  return {
    period: mergedLegacyPeriod,
    periodBySlot: mergedPeriodBySlot,
    generalHealthBySlot: mergedGeneralBySlot,
    cancerCare: canAccessCancerCare ? incomingHealth.cancerCare : storedHealth.cancerCare,
  };
}

function dedupeById<T extends { id: string }>(primary: T[], secondary: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of [...primary, ...secondary]) {
    if (!item || typeof item.id !== 'string' || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

/**
 * Merges a solo workspace into a paired workspace (without losing existing pair items)
 * when two users link their accounts for the first time.
 */
export function mergeWorkspacesForPairing(
  baseWorkspace: Partial<WorkspaceSyncPayload> | null | undefined,
  soloWorkspace: Partial<WorkspaceSyncPayload> | null | undefined
): WorkspaceSyncPayload {
  const empty = createEmptyWorkspacePayload();
  const base: WorkspaceSyncPayload = {
    ...empty,
    ...(baseWorkspace ?? {}),
    chat: baseWorkspace?.chat ?? empty.chat,
    scratchpad: baseWorkspace?.scratchpad ?? empty.scratchpad,
  };
  if (!soloWorkspace) return base;

  return {
    anniversaryDate: base.anniversaryDate || soloWorkspace.anniversaryDate || '',
    tasks: dedupeById(base.tasks ?? [], soloWorkspace.tasks ?? []),
    events: dedupeById(base.events ?? [], soloWorkspace.events ?? []).sort((a, b) =>
      a.date.localeCompare(b.date)
    ),
    goals: dedupeById(base.goals ?? [], soloWorkspace.goals ?? []),
    expenses: dedupeById(base.expenses ?? [], soloWorkspace.expenses ?? []),
    studySessions: dedupeById(base.studySessions ?? [], soloWorkspace.studySessions ?? []),
    memories: dedupeById(base.memories ?? [], soloWorkspace.memories ?? []),
    activities: dedupeById(base.activities ?? [], soloWorkspace.activities ?? []).slice(0, 20),
    chat: {
      us: dedupeById(base.chat?.us ?? [], soloWorkspace.chat?.us ?? []),
      sv: dedupeById(base.chat?.sv ?? [], soloWorkspace.chat?.sv ?? []),
      streakCount: Math.max(base.chat?.streakCount ?? 0, soloWorkspace.chat?.streakCount ?? 0),
      lastMomentDay: base.chat?.lastMomentDay || soloWorkspace.chat?.lastMomentDay || '',
    },
    scratchpad:
      (base.scratchpad?.content || '').trim().length > 0
        ? base.scratchpad
        : soloWorkspace.scratchpad ?? base.scratchpad,
    prayers: {
      bySlot: {
        ...(soloWorkspace.prayers?.bySlot ?? {}),
        ...(base.prayers?.bySlot ?? {}),
      },
      reminders: dedupeById(base.prayers?.reminders ?? [], soloWorkspace.prayers?.reminders ?? []).slice(0, 30),
      tasbihBySlot: {
        ...(soloWorkspace.prayers?.tasbihBySlot ?? {}),
        ...(base.prayers?.tasbihBySlot ?? {}),
      },
    },
  };
}

export function utf8ByteLength(str: string): number {
  return new TextEncoder().encode(str).length;
}

/**
 * Strips `undefined` values recursively so Firestore `setDoc` / `updateDoc` never throws
 * "Unsupported field value: undefined".
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (val !== undefined) {
      out[key] = stripUndefinedDeep(val);
    }
  }
  return out as T;
}

/**
 * Defensively ensures the coupleSpace document payload stays safely under Firestore's
 * 1 MiB document size ceiling so writes never fail with INVALID_ARGUMENT.
 */
export function clampSpacePayloadForFirestore(
  payload: {
    workspace: WorkspaceSyncPayload;
    health: SharedHealthState;
    notifications: CoupleNotification[];
  },
  maxBytes = FIRESTORE_SAFE_SPACE_BYTES
): {
  workspace: WorkspaceSyncPayload;
  health: SharedHealthState;
  notifications: CoupleNotification[];
  trimmed: boolean;
} {
  let notifications = payload.notifications.slice(0, MAX_COUPLE_NOTIFICATIONS);
  let workspace: WorkspaceSyncPayload = stripUndefinedDeep(payload.workspace);
  const health: SharedHealthState = stripUndefinedDeep(payload.health);
  notifications = stripUndefinedDeep(notifications);

  const measure = () => utf8ByteLength(JSON.stringify({ workspace, health, notifications }));
  if (measure() <= maxBytes) {
    return { workspace, health, notifications, trimmed: false };
  }

  let trimmed = false;

  // Step 1: Trim oldest inline chat media data URLs first if chat messages are huge
  if (measure() > maxBytes && Array.isArray(workspace.chat?.us)) {
    const us = [...workspace.chat.us];
    for (let i = 0; i < us.length && measure() > maxBytes; i++) {
      const msg = us[i];
      if (typeof msg.u === 'string' && msg.u.length > 20_000) {
        us[i] = { ...msg, u: undefined };
        trimmed = true;
      }
    }
    workspace = { ...workspace, chat: { ...workspace.chat, us: stripUndefinedDeep(us) } };
  }

  // Step 2: Trim oldest oversized memory data URLs if still over budget
  if (measure() > maxBytes && Array.isArray(workspace.memories)) {
    const memories = [...workspace.memories];
    for (let i = memories.length - 1; i >= 0 && measure() > maxBytes; i--) {
      if (typeof memories[i].imageUrl === 'string' && memories[i].imageUrl!.length > 20_000) {
        memories[i] = { ...memories[i], imageUrl: undefined };
        trimmed = true;
      }
    }
    workspace = { ...workspace, memories: stripUndefinedDeep(memories) };
  }

  // Step 3: Keep newest chat messages if text history itself is massive
  if (measure() > maxBytes && workspace.chat.us.length > 200) {
    workspace = {
      ...workspace,
      chat: {
        ...workspace.chat,
        us: workspace.chat.us.slice(-200),
        sv: workspace.chat.sv.slice(-100),
      },
    };
    trimmed = true;
  }

  return { workspace, health, notifications, trimmed };
}

/**
 * Ensures floating overlay note media stays within Firestore's 1 MiB document budget
 * and security rule cap (max 8 items).
 */
export function clampNoteMediaForFirestore(
  media: OverlayMediaItem[],
  maxBytes = FIRESTORE_SAFE_NOTE_MEDIA_BYTES
): { media: OverlayMediaItem[]; droppedCount: number } {
  const sanitized = stripUndefinedDeep(media).slice(0, 8);
  const kept: OverlayMediaItem[] = [];
  let runningBytes = 0;
  let droppedCount = Math.max(0, media.length - sanitized.length);

  for (const item of sanitized) {
    const itemBytes = utf8ByteLength(JSON.stringify(item));
    if (runningBytes + itemBytes <= maxBytes) {
      kept.push(item);
      runningBytes += itemBytes;
    } else {
      droppedCount += 1;
    }
  }

  return { media: kept, droppedCount };
}

/**
 * Guard for non-Firestore (ephemeral server) sessions:
 * If a WebSocket reconnect hits a freshly restarted Cloud Run instance, the server
 * sends a cold `COUPLE_INIT` with `{ paired: false }`. We must NOT regress an already
 * active paired session back to unpaired on a passive `COUPLE_INIT` frame; only an
 * explicit `PAIR_UPDATED` or explicit user unpair action should clear an active pair.
 */
export function shouldIgnorePairRegression(params: {
  currentProfile: PublicAccountProfile | null;
  currentPairStatus: PairStatusPayload | null;
  incomingProfile: PublicAccountProfile;
  incomingPairStatus: PairStatusPayload;
  source: 'init' | 'pair_updated' | 'explicit';
}): boolean {
  const { currentProfile, currentPairStatus, incomingProfile, incomingPairStatus, source } = params;
  if (source !== 'init') return false;
  if (!currentProfile || !currentPairStatus) return false;
  if (currentProfile.uid !== incomingProfile.uid) return false;
  if (currentPairStatus.paired && currentPairStatus.pairId && !incomingPairStatus.paired) {
    return true;
  }
  return false;
}
