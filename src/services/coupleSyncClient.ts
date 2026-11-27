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

export interface CoupleRequestAuth {
  partner: PartnerName;
  token?: string | null;
}

function buildHeaders(auth: CoupleRequestAuth, includeJson = true): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Partner': auth.partner,
  };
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
): Promise<{ snapshot: CoupleSpaceSyncSnapshot; partner: PartnerName; lockedByAccount: boolean } | null> {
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
    };
  } catch {
    return null;
  }
}

export async function createCoupleNoteRemote(
  note: OverlayNote,
  auth: CoupleRequestAuth
): Promise<{ note: OverlayNote; notes: OverlayNote[]; notification?: CoupleNotification } | null> {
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
  patch: Partial<Pick<OverlayNote, 'text' | 'theme' | 'media'>>,
  auth: CoupleRequestAuth
): Promise<{ ok: boolean; status: number; notes?: OverlayNote[]; error?: string }> {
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

export async function markCoupleNotificationsReadRemote(
  ids: string[] | undefined,
  auth: CoupleRequestAuth
): Promise<{ notifications: CoupleNotification[] } | null> {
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

export function buildCoupleWebSocketUrl(partner: PartnerName, token?: string | null): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const params = new URLSearchParams({ partner });
  if (token) params.set('token', token);
  return `${protocol}//${window.location.host}/ws/couple?${params.toString()}`;
}

export type CoupleRemoteSyncEvent =
  | { type: 'COUPLE_INIT'; snapshot: CoupleSpaceSyncSnapshot }
  | { type: 'COUPLE_NOTES_SYNC'; notes: OverlayNote[]; version: number }
  | { type: 'COUPLE_HEALTH_SYNC'; health: SharedHealthState; version: number }
  | {
      type: 'COUPLE_NOTIFICATION';
      notification: CoupleNotification;
      notifications: CoupleNotification[];
      version: number;
    }
  | { type: 'COUPLE_NOTIFICATIONS_SYNC'; notifications: CoupleNotification[]; version: number };

export const COUPLE_NOTES_SYNC_DOM_EVENT = 'syasya-yousef-remote-notes-sync';

export function dispatchRemoteNotesSync(notes: OverlayNote[]) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<OverlayNote[]>(COUPLE_NOTES_SYNC_DOM_EVENT, { detail: notes }));
}

export type { OverlayNoteThemeId };
