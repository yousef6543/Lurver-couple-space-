import type { PartnerName } from './spaceLogic.ts';
import type { SharedHealthState } from './healthCareLogic.ts';
import type { OverlayNote } from './overlayNotesLogic.ts';
import type { WorkspaceSyncPayload } from '../data/seedData.ts';

export type CoupleNotificationCategory = 'health' | 'note' | 'prayer';
export type HealthHubTarget = 'period' | 'general' | 'cancer';

export interface CoupleNotification {
  id: string;
  category: CoupleNotificationCategory;
  hub?: HealthHubTarget;
  actor: PartnerName;
  headline: string;
  detail: string;
  createdAt: number;
  readBy: Record<PartnerName, boolean>;
}

export interface CoupleSpaceSyncSnapshot {
  version: number;
  notes: OverlayNote[];
  health: SharedHealthState;
  workspace?: WorkspaceSyncPayload;
  notifications: CoupleNotification[];
  updatedAt: number;
}

export const MAX_COUPLE_NOTIFICATIONS = 60;

export function createCoupleNotification(params: {
  category: CoupleNotificationCategory;
  hub?: HealthHubTarget;
  actor: PartnerName;
  headline: string;
  detail: string;
  now?: number;
}): CoupleNotification {
  const now = params.now ?? Date.now();
  const peer: PartnerName = params.actor === 'Syasya' ? 'Yousef' : 'Syasya';
  return {
    id: `cnotif_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    category: params.category,
    hub: params.hub,
    actor: params.actor,
    headline: params.headline.trim().slice(0, 140),
    detail: params.detail.trim().slice(0, 220),
    createdAt: now,
    readBy: {
      [params.actor]: true,
      [peer]: false,
    } as Record<PartnerName, boolean>,
  };
}

export function countUnreadNotifications(
  notifications: CoupleNotification[],
  partner: PartnerName
): number {
  return notifications.reduce((acc, n) => (n.readBy?.[partner] ? acc : acc + 1), 0);
}

export function markNotificationsReadForPartner(
  notifications: CoupleNotification[],
  partner: PartnerName,
  ids?: string[]
): CoupleNotification[] {
  const idSet = ids && ids.length > 0 ? new Set(ids) : null;
  return notifications.map((n) => {
    if (idSet && !idSet.has(n.id)) return n;
    if (n.readBy?.[partner]) return n;
    return {
      ...n,
      readBy: {
        ...n.readBy,
        [partner]: true,
      },
    };
  });
}

export function mergeNotificationLists(
  existing: CoupleNotification[],
  incoming: CoupleNotification[]
): CoupleNotification[] {
  const map = new Map<string, CoupleNotification>();
  for (const item of existing) {
    map.set(item.id, item);
  }
  for (const item of incoming) {
    const prev = map.get(item.id);
    if (!prev) {
      map.set(item.id, item);
    } else {
      map.set(item.id, {
        ...item,
        readBy: {
          Syasya: Boolean(prev.readBy?.Syasya || item.readBy?.Syasya),
          Yousef: Boolean(prev.readBy?.Yousef || item.readBy?.Yousef),
        },
      });
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_COUPLE_NOTIFICATIONS);
}
