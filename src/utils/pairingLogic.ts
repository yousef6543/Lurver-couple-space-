import type { PartnerName } from './spaceLogic.ts';

export type UserGender = 'female' | 'male' | 'other';

export interface AccountHealthPrivacy {
  periodTrackingEnabled: boolean;
  sharePeriodWithPartner: boolean;
  generalHealthEnabled: boolean;
  shareGeneralHealthWithPartner: boolean;
  prayersEnabled?: boolean;
  sharePrayersWithPartner?: boolean;
}

export const DEFAULT_HEALTH_PRIVACY: AccountHealthPrivacy = {
  periodTrackingEnabled: false,
  sharePeriodWithPartner: false,
  generalHealthEnabled: false,
  shareGeneralHealthWithPartner: false,
  prayersEnabled: false,
  sharePrayersWithPartner: false,
};

export const CANCER_CARE_AUTHORIZED_EMAILS = [
  'yousefesammalaysia@gmail.com',
  'yousefesam922@gmail.com',
] as const;

export function normalizeGender(raw: unknown): UserGender {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'female' || val === 'male' || val === 'other') return val;
  return 'other';
}

export function sanitizeHealthPrivacy(raw: unknown): AccountHealthPrivacy {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const prayersEnabled = Boolean(obj.prayersEnabled);
  return {
    periodTrackingEnabled: Boolean(obj.periodTrackingEnabled),
    sharePeriodWithPartner: Boolean(obj.sharePeriodWithPartner),
    generalHealthEnabled: Boolean(obj.generalHealthEnabled),
    shareGeneralHealthWithPartner: Boolean(obj.shareGeneralHealthWithPartner),
    prayersEnabled,
    sharePrayersWithPartner: prayersEnabled ? Boolean(obj.sharePrayersWithPartner) : false,
  };
}

/**
 * Exclusive Cancer Care access rule:
 * Only yousefesammalaysia@gmail.com, yousefesam922@gmail.com, and their
 * active 1-to-1 paired partner can see or access the Cancer Care section.
 */
export function hasCancerCareAccess(
  userEmail?: string | null,
  partnerEmail?: string | null
): boolean {
  const normUser = normalizeEmail(userEmail ?? '');
  const normPartner = normalizeEmail(partnerEmail ?? '');
  return (
    (CANCER_CARE_AUTHORIZED_EMAILS as readonly string[]).includes(normUser) ||
    (CANCER_CARE_AUTHORIZED_EMAILS as readonly string[]).includes(normPartner)
  );
}

export interface PublicAccountProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  pairCode: string;
  pairedWithUid: string | null;
  pairId: string | null;
  partnerSlot: PartnerName;
  provider: 'password' | 'google';
  createdAt: number;
  gender: UserGender;
  currency: string;
  preferences: AccountHealthPrivacy;
  canAccessCancerCare: boolean;
}

export interface PairedPartnerSummary {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  partnerSlot: PartnerName;
  gender: UserGender;
  currency: string;
  preferences: AccountHealthPrivacy;
}

export interface PairStatusPayload {
  paired: boolean;
  pairId: string | null;
  pairCode: string;
  partnerSlot: PartnerName;
  partner: PairedPartnerSummary | null;
  pairedAt: number | null;
}

export interface StoredPairRecord {
  pairId: string;
  memberUids: [string, string];
  slotsByUid: Record<string, PartnerName>;
  pairedAt: number;
}

export interface MinimalUserForPairing {
  uid: string;
  email: string;
  displayName: string;
  pairCode: string;
  pairedWithUid: string | null;
  pairId: string | null;
}

export type PairAttemptResult =
  | {
      ok: true;
      pairId: string;
      slotsByUid: Record<string, PartnerName>;
      pairedAt: number;
    }
  | {
      ok: false;
      status: 400 | 404 | 409;
      code:
        | 'INVALID_INPUT'
        | 'TARGET_NOT_FOUND'
        | 'SELF_PAIR_FORBIDDEN'
        | 'CALLER_ALREADY_PAIRED'
        | 'TARGET_ALREADY_PAIRED';
      error: string;
    };

const PAIR_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function normalizeEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const norm = normalizeEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(norm) && norm.length <= 120;
}

export function normalizePairCode(code: string): string {
  const clean = String(code || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (clean.length === 8) {
    return `${clean.slice(0, 4)}-${clean.slice(4)}`;
  }
  return String(code || '').trim().toUpperCase();
}

export function generatePairCode(randomByteFn?: (idx: number) => number): string {
  let chars = '';
  for (let i = 0; i < 8; i++) {
    const val = randomByteFn
      ? Math.abs(randomByteFn(i)) % PAIR_CODE_ALPHABET.length
      : Math.floor(Math.random() * PAIR_CODE_ALPHABET.length);
    chars += PAIR_CODE_ALPHABET[val];
  }
  return `${chars.slice(0, 4)}-${chars.slice(4)}`;
}

export function validateRegistrationInput(params: {
  email: string;
  password: string;
  displayName: string;
}): { ok: true; email: string; displayName: string } | { ok: false; error: string } {
  const email = normalizeEmail(params.email);
  const displayName = String(params.displayName || '').trim().replace(/\s+/g, ' ');
  const password = String(params.password || '');

  if (!displayName || displayName.length < 2 || displayName.length > 40) {
    return { ok: false, error: 'Please enter a name between 2 and 40 characters.' };
  }
  if (!isValidEmail(email)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (password.length < 8 || password.length > 128) {
    return { ok: false, error: 'Password must be at least 8 characters long.' };
  }
  return { ok: true, email, displayName };
}

export function assignPartnerSlots(
  userA: { uid: string; email: string; displayName: string },
  userB: { uid: string; email: string; displayName: string }
): Record<string, PartnerName> {
  const aEmail = normalizeEmail(userA.email);
  const bEmail = normalizeEmail(userB.email);
  const aName = userA.displayName.toLowerCase();
  const bName = userB.displayName.toLowerCase();

  const aIsYousef = aEmail === 'yousefesam922@gmail.com' || aEmail.includes('yousef') || aName.includes('yousef');
  const bIsYousef = bEmail === 'yousefesam922@gmail.com' || bEmail.includes('yousef') || bName.includes('yousef');
  const aIsSyasya = aEmail === 'syasya2878@gmail.com' || aEmail.includes('syasya') || aName.includes('syasya');
  const bIsSyasya = bEmail === 'syasya2878@gmail.com' || bEmail.includes('syasya') || bName.includes('syasya');

  if (aIsSyasya && !bIsSyasya) {
    return { [userA.uid]: 'Syasya', [userB.uid]: 'Yousef' };
  }
  if (bIsSyasya && !aIsSyasya) {
    return { [userA.uid]: 'Yousef', [userB.uid]: 'Syasya' };
  }
  if (aIsYousef && !bIsYousef) {
    return { [userA.uid]: 'Yousef', [userB.uid]: 'Syasya' };
  }
  if (bIsYousef && !aIsYousef) {
    return { [userA.uid]: 'Syasya', [userB.uid]: 'Yousef' };
  }

  // Deterministic slot assignment for any new couple
  return { [userA.uid]: 'Syasya', [userB.uid]: 'Yousef' };
}

/**
 * Pure strict 1-to-1 pairing validator. Guarantees:
 *  - No self-pairing
 *  - A user who is already paired cannot pair with a second user
 *  - A target user who is already paired cannot be paired with someone else
 */
export function evaluatePairRequest(params: {
  caller: MinimalUserForPairing;
  target: MinimalUserForPairing | null;
  now?: number;
}): PairAttemptResult {
  const { caller, target } = params;
  const now = params.now ?? Date.now();

  if (!target) {
    return {
      ok: false,
      status: 404,
      code: 'TARGET_NOT_FOUND',
      error: 'No account found with that pairing code or email.',
    };
  }

  if (caller.uid === target.uid) {
    return {
      ok: false,
      status: 400,
      code: 'SELF_PAIR_FORBIDDEN',
      error: 'You cannot pair with your own account. Ask your partner for their code.',
    };
  }

  if (caller.pairedWithUid) {
    return {
      ok: false,
      status: 409,
      code: 'CALLER_ALREADY_PAIRED',
      error: 'Your account is already paired with a partner. Each user can only pair with one user.',
    };
  }

  if (target.pairedWithUid) {
    return {
      ok: false,
      status: 409,
      code: 'TARGET_ALREADY_PAIRED',
      error: 'That user is already paired with someone else. Each user can only pair with one user.',
    };
  }

  const ordered = [caller.uid, target.uid].sort();
  const pairId = `pair_${ordered[0].slice(0, 10)}_${ordered[1].slice(0, 10)}`;
  const slotsByUid = assignPartnerSlots(caller, target);

  return {
    ok: true,
    pairId,
    slotsByUid,
    pairedAt: now,
  };
}
