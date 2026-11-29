import type { PartnerName } from '../utils/spaceLogic';
import type { SharedHealthState } from '../utils/healthCareLogic';
import type {
  OverlayNote,
  OverlayNoteThemeId,
  OverlayNoteVisibility,
} from '../utils/overlayNotesLogic';
import type {
  CoupleNotification,
  CoupleSpaceSyncSnapshot,
  HealthHubTarget,
} from '../utils/coupleSyncLogic';
import type { PairStatusPayload, PublicAccountProfile } from '../utils/pairingLogic';
import type { WorkspaceSyncPayload } from '../data/seedData';

export interface CoupleRequestAuth {
  token?: string | null;
}

function buildHeaders(auth: CoupleRequestAuth, includeJson = true): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (auth.token) {
    headers.Authorization = `Bearer ${auth.token}`;
  }
  return headers;
}

export async function fetchCoupleSpaceState(
  auth: CoupleRequestAuth
): Promise<{
  snapshot: CoupleSpaceSyncSnapshot;
  partner: PartnerName;
  lockedByAccount: boolean;
  user?: PublicAccountProfile;
  pairStatus?: PairStatusPayload;
} | null> {
  if (!auth.token) return null;
  try {
    const resp = await fetch('/api/couple/state', {
      method: 'GET',
      headers: buildHeaders(auth, false),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as {
      snapshot: CoupleSpaceSyncSnapshot;
      partner: PartnerName;
      lockedByAccount: boolean;
      user?: PublicAccountProfile;
      pairStatus?: PairStatusPayload;
    };
  } catch {
    return null;
  }
}

export async function createCoupleNoteRemote(
  note: OverlayNote,
  auth: CoupleRequestAuth
): Promise<{ note: OverlayNote; notes: OverlayNote[]; notification?: CoupleNotification } | null> {
  if (!auth.token) return null;
  try {
    const resp = await fetch('/api/couple/notes', {
      method: 'POST',
      headers: buildHeaders(auth),
      body: JSON.stringify(note),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as {
      note: OverlayNote;
      notes: OverlayNote[];
      notification?: CoupleNotification;
    };
  } catch {
    return null;
  }
}

export async function editCoupleNoteRemote(
  noteId: string,
  patch: Partial<Pick<OverlayNote, 'text' | 'theme' | 'media' | 'noteStyle' | 'cardColor' | 'textColor'>>,
  auth: CoupleRequestAuth
): Promise<{ ok: boolean; status: number; notes?: OverlayNote[]; error?: string }> {
  if (!auth.token) return { ok: false, status: 401, error: 'Sign in required.' };
  try {
    const resp = await fetch(`/api/couple/notes/${encodeURIComponent(noteId)}`, {
      method: 'PATCH',
      headers: buildHeaders(auth),
      body: JSON.stringify(patch),
    });
    const data = (await resp.json().catch(() => ({}))) as { notes?: OverlayNote[]; error?: string };
    return { ok: resp.ok, status: resp.status, notes: data.notes, error: data.error };
  } catch {
    return { ok: false, status: 0 };
  }
}

export async function updateCoupleNotePartnerStateRemote(
  noteId: string,
  patch: {
    visibility?: OverlayNoteVisibility;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    zIndex?: number;
  },
  auth: CoupleRequestAuth
): Promise<{ ok: boolean; notes?: OverlayNote[] }> {
  if (!auth.token) return { ok: false };
  try {
    const resp = await fetch(`/api/couple/notes/${encodeURIComponent(noteId)}/partner-state`, {
      method: 'PATCH',
      headers: buildHeaders(auth),
      body: JSON.stringify(patch),
    });
    if (!resp.ok) return { ok: false };
    const data = (await resp.json().catch(() => ({}))) as { notes?: OverlayNote[] };
    return { ok: true, notes: data.notes };
  } catch {
    return { ok: false };
  }
}

export async function deleteCoupleNoteRemote(
  noteId: string,
  auth: CoupleRequestAuth
): Promise<{ ok: boolean; status: number; notes?: OverlayNote[]; error?: string }> {
  if (!auth.token) return { ok: false, status: 401, error: 'Sign in required.' };
  try {
    const resp = await fetch(`/api/couple/notes/${encodeURIComponent(noteId)}`, {
      method: 'DELETE',
      headers: buildHeaders(auth, false),
    });
    const data = (await resp.json().catch(() => ({}))) as { notes?: OverlayNote[]; error?: string };
    return { ok: resp.ok, status: resp.status, notes: data.notes, error: data.error };
  } catch {
    return { ok: false, status: 0 };
  }
}

export async function syncCoupleHealthRemote(
  health: SharedHealthState,
  change: { hub: HealthHubTarget; headline: string; detail: string },
  auth: CoupleRequestAuth
): Promise<{
  health: SharedHealthState;
  notification?: CoupleNotification;
  notifications?: CoupleNotification[];
} | null> {
  if (!auth.token) return null;
  try {
    const resp = await fetch('/api/couple/health', {
      method: 'PUT',
      headers: buildHeaders(auth),
      body: JSON.stringify({ health, change }),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as {
      health: SharedHealthState;
      notification?: CoupleNotification;
      notifications?: CoupleNotification[];
    };
  } catch {
    return null;
  }
}

export async function syncCoupleWorkspaceRemote(
  workspace: WorkspaceSyncPayload,
  auth: CoupleRequestAuth
): Promise<{ workspace: WorkspaceSyncPayload; version: number } | null> {
  if (!auth.token) return null;
  try {
    const resp = await fetch('/api/couple/workspace', {
      method: 'PUT',
      headers: buildHeaders(auth),
      body: JSON.stringify({ workspace }),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as { workspace: WorkspaceSyncPayload; version: number };
  } catch {
    return null;
  }
}

export async function markCoupleNotificationsReadRemote(
  ids: string[] | undefined,
  auth: CoupleRequestAuth
): Promise<{ notifications: CoupleNotification[] } | null> {
  if (!auth.token) return null;
  try {
    const resp = await fetch('/api/couple/notifications/read', {
      method: 'POST',
      headers: buildHeaders(auth),
      body: JSON.stringify({ ids }),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as { notifications: CoupleNotification[] };
  } catch {
    return null;
  }
}

export async function sendPrayerReminderRemote(
  payload: { headline: string; detail: string },
  auth: CoupleRequestAuth
): Promise<{ notification?: CoupleNotification; notifications?: CoupleNotification[] } | null> {
  if (!auth.token) return null;
  try {
    const resp = await fetch('/api/couple/prayers/remind', {
      method: 'POST',
      headers: buildHeaders(auth),
      body: JSON.stringify(payload),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as {
      notification?: CoupleNotification;
      notifications?: CoupleNotification[];
    };
  } catch {
    return null;
  }
}

export type CoupleLiveEventType =
  | 'HEARTBEAT_NUDGE'
  | 'CINEMA_REACTION'
  | 'DOODLE_EVENT'
  | 'WHEEL_SPIN';

export interface CoupleLiveEventMessage {
  type: 'COUPLE_LIVE_EVENT';
  eventType: CoupleLiveEventType;
  actor: PartnerName;
  actorName?: string;
  payload: Record<string, unknown>;
  sentAt: number;
}

export async function sendCoupleLiveEventRemote(
  eventType: CoupleLiveEventType,
  payload: Record<string, unknown>,
  auth: CoupleRequestAuth
): Promise<boolean> {
  if (!auth.token) return false;
  try {
    const resp = await fetch('/api/couple/live-event', {
      method: 'POST',
      headers: buildHeaders(auth),
      body: JSON.stringify({ eventType, payload }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export function buildCoupleWebSocketUrl(token: string): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const params = new URLSearchParams({ token });
  return `${protocol}//${window.location.host}/ws/couple?${params.toString()}`;
}

export type CoupleRemoteSyncEvent =
  | {
      type: 'COUPLE_INIT';
      snapshot: CoupleSpaceSyncSnapshot;
      partner?: PartnerName;
      user?: PublicAccountProfile;
      pairStatus?: PairStatusPayload;
    }
  | {
      type: 'PAIR_UPDATED';
      user: PublicAccountProfile;
      pairStatus: PairStatusPayload;
      partner: PartnerName;
    }
  | { type: 'COUPLE_NOTES_SYNC'; notes: OverlayNote[]; version: number }
  | { type: 'COUPLE_HEALTH_SYNC'; health: SharedHealthState; version: number }
  | { type: 'COUPLE_WORKSPACE_SYNC'; workspace: WorkspaceSyncPayload; version: number }
  | {
      type: 'COUPLE_NOTIFICATION';
      notification: CoupleNotification;
      notifications: CoupleNotification[];
      version: number;
    }
  | { type: 'COUPLE_NOTIFICATIONS_SYNC'; notifications: CoupleNotification[]; version: number }
  | CoupleLiveEventMessage;

export const COUPLE_NOTES_SYNC_DOM_EVENT = 'syasya-yousef-remote-notes-sync';
export const COUPLE_LIVE_EVENT_DOM_EVENT = 'syasya-yousef-couple-live-event';

export function dispatchRemoteNotesSync(notes: OverlayNote[]) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<OverlayNote[]>(COUPLE_NOTES_SYNC_DOM_EVENT, { detail: notes }));
}

export function dispatchCoupleLiveEvent(event: CoupleLiveEventMessage) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<CoupleLiveEventMessage>(COUPLE_LIVE_EVENT_DOM_EVENT, { detail: event }));
}

export type { OverlayNoteThemeId };
