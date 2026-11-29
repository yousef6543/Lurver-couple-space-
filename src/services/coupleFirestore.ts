import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  assignPartnerSlots,
  DEFAULT_HEALTH_PRIVACY,
  generatePairCode,
  hasCancerCareAccess,
  isValidEmail,
  normalizeEmail,
  normalizeGender,
  normalizePairCode,
  sanitizeHealthPrivacy,
  type AccountHealthPrivacy,
  type PairedPartnerSummary,
  type PairStatusPayload,
  type PublicAccountProfile,
  type UserGender,
} from '../utils/pairingLogic';
import { normalizeCurrencyCode } from '../utils/currencyLogic';
import { createEmptyHealthState, type SharedHealthState } from '../utils/healthCareLogic';
import { createEmptyWorkspacePayload, type WorkspaceSyncPayload } from '../data/seedData';
import type { PartnerName } from '../utils/spaceLogic';
import {
  createCoupleNotification,
  markNotificationsReadForPartner,
  MAX_COUPLE_NOTIFICATIONS,
  mergeNotificationLists,
  type CoupleNotification,
  type HealthHubTarget,
} from '../utils/coupleSyncLogic';
import {
  getNoteLayoutForPartner,
  normalizeHexColor,
  normalizeNoteStyle,
  setOverlayNoteLayoutForPartner,
  setOverlayNoteVisibility,
  type OverlayNote,
  type OverlayNoteThemeId,
  type OverlayNoteVisibility,
} from '../utils/overlayNotesLogic';
import {
  buildEmailLookupKey,
  buildFirestorePairId,
  buildPairCodeLookupKey,
  buildSoloSpaceId,
  clampNoteMediaForFirestore,
  clampSpacePayloadForFirestore,
  mergeHealthUpdatePreservingPartnerPrivate,
  mergeWorkspacesForPairing,
  sanitizeIdForFirestore,
  selectAuthoritativePairDoc,
  stripUndefinedDeep,
} from '../utils/coupleFirestoreLogic';

export interface FirestorePairMember {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  partnerSlot: PartnerName;
  gender: UserGender;
  currency: string;
  preferences: AccountHealthPrivacy;
}

export interface FirestorePairDoc {
  pairId: string;
  memberUids: [string, string];
  slotsByUid: Record<string, PartnerName>;
  members: Record<string, FirestorePairMember>;
  createdByUid: string;
  pairedAt: number;
}

interface FirestoreUserDocRaw {
  uid: string;
  displayName: string;
  photoURL: string;
  email: string;
  themePreference: 'light' | 'dark';
  pairCode?: string;
  pairedWithUid?: string | null;
  pairId?: string | null;
  partnerSlot?: PartnerName;
  gender?: UserGender;
  currency?: string;
  preferences?: AccountHealthPrivacy;
  createdAt?: unknown;
  updatedAt?: unknown;
}

interface CachedSpaceDoc {
  spaceId: string;
  memberUids: string[];
  version: number;
  workspace: WorkspaceSyncPayload;
  health: SharedHealthState;
  notifications: CoupleNotification[];
}

const spaceCacheById = new Map<string, CachedSpaceDoc>();

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

function safeDisplayName(raw: string | null | undefined, email?: string | null): string {
  const base = (raw || email?.split('@')[0] || 'User').trim().replace(/\s+/g, ' ');
  return base.slice(0, 80) || 'User';
}

function safePhotoUrl(raw: string | null | undefined): string {
  return raw && raw.startsWith('https://') ? raw.slice(0, 500) : '';
}

function safeEmailForUser(fbUser: User): string {
  const norm = normalizeEmail(fbUser.email || '');
  if (norm.length >= 3) return norm.slice(0, 200);
  return `${fbUser.uid}@google.local`.slice(0, 200);
}

function defaultCurrencyForEmail(email: string): string {
  const norm = normalizeEmail(email);
  if (norm === 'syasya2878@gmail.com') return 'MYR';
  if (norm === 'yousefesam922@gmail.com' || norm === 'yousefesammalaysia@gmail.com') return 'EGP';
  return 'USD';
}

function defaultGenderForEmail(email: string): UserGender {
  const norm = normalizeEmail(email);
  if (norm === 'syasya2878@gmail.com') return 'female';
  if (norm === 'yousefesam922@gmail.com' || norm === 'yousefesammalaysia@gmail.com') return 'male';
  return 'other';
}

async function upsertPairDirectoryEntries(params: {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  pairCode: string;
  gender: UserGender;
  currency: string;
  activePairId: string | null;
}): Promise<void> {
  if (!db) return;
  const codeKey = buildPairCodeLookupKey(params.pairCode);
  const emailKey = await buildEmailLookupKey(params.email);
  const keys = [codeKey, emailKey].filter((k): k is string => Boolean(k));

  for (const lookupKey of keys) {
    const path = `pairDirectory/${lookupKey}`;
    const ref = doc(db, 'pairDirectory', lookupKey);
    try {
      const snap = await getDoc(ref);
      const baseFields = {
        displayName: safeDisplayName(params.displayName, params.email),
        photoURL: safePhotoUrl(params.photoURL),
        pairCode: params.pairCode,
        gender: params.gender,
        currency: normalizeCurrencyCode(params.currency),
        activePairId: params.activePairId,
        updatedAt: serverTimestamp(),
      };
      if (!snap.exists()) {
        await setDoc(ref, {
          lookupKey,
          uid: params.uid,
          ...baseFields,
          createdAt: serverTimestamp(),
        });
      } else if (snap.data()?.uid === params.uid) {
        await updateDoc(ref, baseFields);
      }
    } catch (error) {
      // Directory entries are owner-managed; surface real permission errors via standard handler
      try {
        handleFirestoreError(error, OperationType.WRITE, path);
      } catch (wrapped) {
        console.warn('Pair directory sync warning:', wrapped);
      }
    }
  }
}

/**
 * Ensures the signed-in Google user has a permanent `/users/{uid}` profile with a
 * stable `pairCode` and up-to-date `/pairDirectory/*` entries so their partner can
 * always find and link with them across devices and container restarts.
 */
export async function ensureFirestoreUserAccount(
  fbUser: User,
  themePreference: 'light' | 'dark'
): Promise<void> {
  if (!db) return;
  const uid = fbUser.uid;
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const email = safeEmailForUser(fbUser);
  const displayName = safeDisplayName(fbUser.displayName, email);
  const photoURL = safePhotoUrl(fbUser.photoURL);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const pairCode = generatePairCode();
      const gender = defaultGenderForEmail(email);
      const currency = defaultCurrencyForEmail(email);
      await setDoc(ref, {
        uid,
        displayName,
        photoURL,
        email,
        themePreference,
        pairCode,
        pairedWithUid: null,
        pairId: null,
        partnerSlot: 'Syasya',
        gender,
        currency,
        preferences: { ...DEFAULT_HEALTH_PRIVACY },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await upsertPairDirectoryEntries({
        uid,
        email,
        displayName,
        photoURL,
        pairCode,
        gender,
        currency,
        activePairId: null,
      });
      return;
    }

    const existing = snap.data() as FirestoreUserDocRaw;
    const pairCode =
      existing.pairCode && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(existing.pairCode)
        ? existing.pairCode
        : generatePairCode();
    const gender = existing.gender ? normalizeGender(existing.gender) : defaultGenderForEmail(email);
    const currency = existing.currency
      ? normalizeCurrencyCode(existing.currency)
      : defaultCurrencyForEmail(email);
    const preferences = sanitizeHealthPrivacy(existing.preferences);
    const finalName = existing.displayName?.trim() ? existing.displayName.slice(0, 80) : displayName;
    const finalPhoto = existing.photoURL || photoURL;
    const activePairId = typeof existing.pairId === 'string' ? existing.pairId : null;

    // Backfill missing fields on older user profiles created before pairing moved to Firestore
    if (
      !existing.pairCode ||
      !existing.gender ||
      !existing.currency ||
      !existing.preferences ||
      existing.themePreference !== themePreference
    ) {
      await updateDoc(ref, {
        displayName: finalName,
        photoURL: safePhotoUrl(finalPhoto),
        themePreference,
        pairCode,
        pairedWithUid: existing.pairedWithUid ?? null,
        pairId: activePairId,
        partnerSlot: existing.partnerSlot === 'Yousef' ? 'Yousef' : 'Syasya',
        gender,
        currency,
        preferences,
        updatedAt: serverTimestamp(),
      });
    }

    await upsertPairDirectoryEntries({
      uid,
      email: existing.email || email,
      displayName: finalName,
      photoURL: safePhotoUrl(finalPhoto),
      pairCode,
      gender,
      currency,
      activePairId,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function buildProfileAndPairStatus(
  fbUser: User,
  userDoc: FirestoreUserDocRaw | null,
  pairDoc: FirestorePairDoc | null
): { profile: PublicAccountProfile; pairStatus: PairStatusPayload } {
  const uid = fbUser.uid;
  const email = normalizeEmail(userDoc?.email || safeEmailForUser(fbUser));
  const displayName = safeDisplayName(userDoc?.displayName || fbUser.displayName, email);
  const photoURL = safePhotoUrl(userDoc?.photoURL || fbUser.photoURL) || null;
  const pairCode =
    userDoc?.pairCode && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(userDoc.pairCode)
      ? userDoc.pairCode
      : 'SYNC-ING0';
  const gender = userDoc?.gender ? normalizeGender(userDoc.gender) : defaultGenderForEmail(email);
  const currency = userDoc?.currency
    ? normalizeCurrencyCode(userDoc.currency)
    : defaultCurrencyForEmail(email);
  const preferences = sanitizeHealthPrivacy(userDoc?.preferences);
  const createdAt = toMillis(userDoc?.createdAt);

  if (pairDoc && pairDoc.memberUids.includes(uid)) {
    const partnerUid = pairDoc.memberUids.find((m) => m !== uid) ?? null;
    const mySlot: PartnerName = pairDoc.slotsByUid?.[uid] === 'Yousef' ? 'Yousef' : 'Syasya';
    const partnerSlot: PartnerName = mySlot === 'Syasya' ? 'Yousef' : 'Syasya';
    const rawPartner = partnerUid ? pairDoc.members?.[partnerUid] : null;
    const partnerEmail = normalizeEmail(rawPartner?.email || '');
    const partnerSummary: PairedPartnerSummary | null = partnerUid
      ? {
          uid: partnerUid,
          email: partnerEmail,
          displayName: safeDisplayName(rawPartner?.displayName, partnerEmail || 'Partner'),
          photoURL: safePhotoUrl(rawPartner?.photoURL) || null,
          partnerSlot: rawPartner?.partnerSlot === 'Yousef' ? 'Yousef' : partnerSlot,
          gender: normalizeGender(rawPartner?.gender),
          currency: normalizeCurrencyCode(rawPartner?.currency || 'USD'),
          preferences: sanitizeHealthPrivacy(rawPartner?.preferences),
        }
      : null;

    const canAccessCancerCare = hasCancerCareAccess(email, partnerEmail);
    const profile: PublicAccountProfile = {
      uid,
      email,
      displayName,
      photoURL,
      pairCode,
      pairedWithUid: partnerUid,
      pairId: pairDoc.pairId,
      partnerSlot: mySlot,
      provider: 'google',
      createdAt,
      gender,
      currency,
      preferences,
      canAccessCancerCare,
    };
    const pairStatus: PairStatusPayload = {
      paired: Boolean(partnerSummary),
      pairId: pairDoc.pairId,
      pairCode,
      partnerSlot: mySlot,
      partner: partnerSummary,
      pairedAt: pairDoc.pairedAt || Date.now(),
    };
    return { profile, pairStatus };
  }

  const soloSlot: PartnerName = userDoc?.partnerSlot === 'Yousef' ? 'Yousef' : 'Syasya';
  const profile: PublicAccountProfile = {
    uid,
    email,
    displayName,
    photoURL,
    pairCode,
    pairedWithUid: null,
    pairId: null,
    partnerSlot: soloSlot,
    provider: 'google',
    createdAt,
    gender,
    currency,
    preferences,
    canAccessCancerCare: hasCancerCareAccess(email, null),
  };
  const pairStatus: PairStatusPayload = {
    paired: false,
    pairId: null,
    pairCode,
    partnerSlot: soloSlot,
    partner: null,
    pairedAt: null,
  };
  return { profile, pairStatus };
}

/**
 * Subscribes in real time to `/users/{uid}` and `/pairs` where `memberUids` contains `uid`.
 * Automatically keeps the user's own `/users/{uid}`, `/pairDirectory/*`, and `/pairs/{pairId}.members[uid]`
 * synchronized whenever either partner pairs, unpairs, or updates their profile/currency/health privacy.
 */
export function subscribeUserAndPairFirestore(
  fbUser: User,
  handlers: {
    onUpdate: (profile: PublicAccountProfile, pairStatus: PairStatusPayload) => void;
    onError?: (err: Error) => void;
  }
): Unsubscribe {
  if (!db) return () => {};
  const uid = fbUser.uid;
  const firestore = db;

  let latestUserDoc: FirestoreUserDocRaw | null = null;
  let latestPairDoc: FirestorePairDoc | null = null;
  let userSnapReceived = false;
  let pairSnapReceived = false;
  let lastReconcileSignature = '';

  const reconcileAndEmit = () => {
    if (!userSnapReceived || !pairSnapReceived) return;
    const { profile, pairStatus } = buildProfileAndPairStatus(fbUser, latestUserDoc, latestPairDoc);
    handlers.onUpdate(profile, pairStatus);

    // Keep /users/{uid}, /pairDirectory/*, and /pairs/{pairId}.members[uid] self-healed & in sync
    if (!latestUserDoc) return;
    const expectedPairId = latestPairDoc?.pairId ?? null;
    const expectedPartnerUid = pairStatus.partner?.uid ?? null;
    const expectedSlot = profile.partnerSlot;

    const myMemberInPair = latestPairDoc?.members?.[uid];
    const memberNeedsSync =
      Boolean(latestPairDoc) &&
      (!myMemberInPair ||
        myMemberInPair.email !== profile.email ||
        myMemberInPair.displayName !== profile.displayName ||
        myMemberInPair.photoURL !== (profile.photoURL || '') ||
        myMemberInPair.gender !== profile.gender ||
        myMemberInPair.currency !== profile.currency ||
        myMemberInPair.partnerSlot !== expectedSlot ||
        JSON.stringify(myMemberInPair.preferences) !== JSON.stringify(profile.preferences));

    const userDocNeedsSync =
      (latestUserDoc.pairId ?? null) !== expectedPairId ||
      (latestUserDoc.pairedWithUid ?? null) !== expectedPartnerUid ||
      (latestUserDoc.partnerSlot ?? 'Syasya') !== expectedSlot;

    const sig = `${expectedPairId}|${expectedPartnerUid}|${expectedSlot}|${memberNeedsSync}|${profile.displayName}|${profile.currency}|${profile.gender}|${JSON.stringify(profile.preferences)}`;
    if ((userDocNeedsSync || memberNeedsSync) && sig !== lastReconcileSignature) {
      lastReconcileSignature = sig;
      void (async () => {
        if (userDocNeedsSync) {
          try {
            await updateDoc(doc(firestore, 'users', uid), {
              pairId: expectedPairId,
              pairedWithUid: expectedPartnerUid,
              partnerSlot: expectedSlot,
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Non-fatal background sync
          }
          if (profile.pairCode && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(profile.pairCode)) {
            await upsertPairDirectoryEntries({
              uid,
              email: profile.email,
              displayName: profile.displayName,
              photoURL: profile.photoURL || '',
              pairCode: profile.pairCode,
              gender: profile.gender,
              currency: profile.currency,
              activePairId: expectedPairId,
            });
          }
        }

        if (memberNeedsSync && latestPairDoc) {
          const nextMembers: Record<string, FirestorePairMember> = {
            ...latestPairDoc.members,
            [uid]: {
              uid,
              displayName: profile.displayName,
              email: profile.email,
              photoURL: profile.photoURL || '',
              partnerSlot: expectedSlot,
              gender: profile.gender,
              currency: profile.currency,
              preferences: profile.preferences,
            },
          };
          try {
            await updateDoc(doc(firestore, 'pairs', latestPairDoc.pairId), {
              members: stripUndefinedDeep(nextMembers),
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Non-fatal background member hydration
          }
        }
      })();
    }
  };

  const unsubUser = onSnapshot(
    doc(firestore, 'users', uid),
    (snap) => {
      userSnapReceived = true;
      latestUserDoc = snap.exists() ? (snap.data() as FirestoreUserDocRaw) : null;
      reconcileAndEmit();
    },
    (error) => {
      if (!auth.currentUser) return;
      try {
        handleFirestoreError(error, OperationType.GET, `users/${uid}`);
      } catch (wrapped) {
        handlers.onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const pairsQuery = query(collection(firestore, 'pairs'), where('memberUids', 'array-contains', uid));
  const unsubPairs = onSnapshot(
    pairsQuery,
    (snap) => {
      pairSnapReceived = true;
      const docs: FirestorePairDoc[] = snap.docs
        .map((d) => {
          const data = d.data();
          const memberUids = Array.isArray(data.memberUids) ? data.memberUids.map(String) : [];
          if (memberUids.length !== 2) return null;
          return {
            pairId: d.id,
            memberUids: [memberUids[0], memberUids[1]] as [string, string],
            slotsByUid: (data.slotsByUid || {}) as Record<string, PartnerName>,
            members: (data.members || {}) as Record<string, FirestorePairMember>,
            createdByUid: String(data.createdByUid || ''),
            pairedAt: Number(data.pairedAt || toMillis(data.createdAt)),
          };
        })
        .filter((d): d is FirestorePairDoc => Boolean(d));
      latestPairDoc = selectAuthoritativePairDoc(docs);
      reconcileAndEmit();
    },
    (error) => {
      if (!auth.currentUser) return;
      try {
        handleFirestoreError(error, OperationType.LIST, 'pairs');
      } catch (wrapped) {
        handlers.onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    unsubUser();
    unsubPairs();
  };
}

export async function pairWithPartnerFirestore(
  myProfile: PublicAccountProfile,
  rawTarget: string
): Promise<{ ok: boolean; error?: string }> {
  if (!db) return { ok: false, error: 'Cloud database is not connected.' };
  const firestore = db;
  const trimmed = String(rawTarget || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter your partner’s pairing code or email address.' };
  }
  if (myProfile.pairId || myProfile.pairedWithUid) {
    return {
      ok: false,
      error: 'Your account is already paired with a partner. Unpair first if you want to link someone else.',
    };
  }

  let lookupKey: string | null = null;
  let typedEmail = '';
  if (trimmed.includes('@')) {
    if (!isValidEmail(trimmed)) {
      return { ok: false, error: 'Please enter a valid partner email address or 8-character pairing code.' };
    }
    typedEmail = normalizeEmail(trimmed);
    lookupKey = await buildEmailLookupKey(typedEmail);
  } else {
    lookupKey = buildPairCodeLookupKey(trimmed);
    if (!lookupKey) {
      return { ok: false, error: 'Pairing code should look like ABCD-1234 (or enter their Gmail address).' };
    }
  }

  if (!lookupKey) {
    return { ok: false, error: 'Invalid pairing code or email.' };
  }

  const lookupPath = `pairDirectory/${lookupKey}`;
  let targetData: Record<string, unknown> | null = null;
  try {
    const snap = await getDoc(doc(firestore, 'pairDirectory', lookupKey));
    if (!snap.exists()) {
      return {
        ok: false,
        error:
          'No cloud account found with that pairing code or email yet. Ask your partner to sign in with Google once so their account is registered.',
      };
    }
    targetData = snap.data() as Record<string, unknown>;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, lookupPath);
  }

  const targetUid = String(targetData?.uid || '');
  if (!targetUid) {
    return { ok: false, error: 'Partner account record is incomplete. Ask your partner to refresh once.' };
  }
  if (targetUid === myProfile.uid) {
    return { ok: false, error: 'You cannot pair with your own account. Ask your partner for their code.' };
  }
  if (targetData?.activePairId) {
    return {
      ok: false,
      error: 'That user is already paired with someone else. Each account can only pair with one partner.',
    };
  }

  const targetDisplayName = safeDisplayName(String(targetData?.displayName || ''), typedEmail || 'Partner');
  const targetPhotoURL = safePhotoUrl(String(targetData?.photoURL || ''));
  const targetGender = normalizeGender(targetData?.gender);
  const targetCurrency = normalizeCurrencyCode(String(targetData?.currency || 'USD'));

  const pairId = buildFirestorePairId(myProfile.uid, targetUid);
  const memberUids = [myProfile.uid, targetUid].sort() as [string, string];
  const slotsByUid = assignPartnerSlots(
    { uid: myProfile.uid, email: myProfile.email, displayName: myProfile.displayName },
    { uid: targetUid, email: typedEmail, displayName: targetDisplayName }
  );
  const mySlot: PartnerName = slotsByUid[myProfile.uid] === 'Yousef' ? 'Yousef' : 'Syasya';
  const targetSlot: PartnerName = mySlot === 'Syasya' ? 'Yousef' : 'Syasya';
  const pairedAt = Date.now();

  const members: Record<string, FirestorePairMember> = {
    [myProfile.uid]: {
      uid: myProfile.uid,
      displayName: myProfile.displayName,
      email: myProfile.email,
      photoURL: myProfile.photoURL || '',
      partnerSlot: mySlot,
      gender: myProfile.gender,
      currency: myProfile.currency,
      preferences: myProfile.preferences,
    },
    [targetUid]: {
      uid: targetUid,
      displayName: targetDisplayName,
      email: typedEmail,
      photoURL: targetPhotoURL,
      partnerSlot: targetSlot,
      gender: targetGender,
      currency: targetCurrency,
      preferences: { ...DEFAULT_HEALTH_PRIVACY },
    },
  };

  const pairPath = `pairs/${pairId}`;
  try {
    await setDoc(doc(firestore, 'pairs', pairId), {
      pairId,
      memberUids,
      slotsByUid,
      members: stripUndefinedDeep(members),
      createdByUid: myProfile.uid,
      pairedAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, pairPath);
  }

  // Update caller's profile & directory immediately
  try {
    await updateDoc(doc(firestore, 'users', myProfile.uid), {
      pairId,
      pairedWithUid: targetUid,
      partnerSlot: mySlot,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${myProfile.uid}`);
  }

  await upsertPairDirectoryEntries({
    uid: myProfile.uid,
    email: myProfile.email,
    displayName: myProfile.displayName,
    photoURL: myProfile.photoURL || '',
    pairCode: myProfile.pairCode,
    gender: myProfile.gender,
    currency: myProfile.currency,
    activePairId: pairId,
  });

  // Ensure /coupleSpaces/{pairId} exists (and merge any solo items from caller's solo space)
  await ensureAndMergePairSpace(pairId, memberUids, myProfile.uid);

  return { ok: true };
}

async function ensureAndMergePairSpace(
  pairId: string,
  memberUids: [string, string],
  callerUid: string
): Promise<void> {
  if (!db) return;
  const firestore = db;
  const pairSpaceRef = doc(firestore, 'coupleSpaces', pairId);
  const soloSpaceRef = doc(firestore, 'coupleSpaces', buildSoloSpaceId(callerUid));

  let soloWorkspace: WorkspaceSyncPayload | null = null;
  let soloHealth: SharedHealthState | null = null;
  try {
    const soloSnap = await getDoc(soloSpaceRef);
    if (soloSnap.exists()) {
      const soloData = soloSnap.data();
      soloWorkspace = (soloData.workspace || null) as WorkspaceSyncPayload | null;
      soloHealth = (soloData.health || null) as SharedHealthState | null;
    }
  } catch {
    // Solo space might not exist yet
  }

  try {
    const pairSpaceSnap = await getDoc(pairSpaceRef);
    if (!pairSpaceSnap.exists()) {
      const mergedWorkspace = mergeWorkspacesForPairing(createEmptyWorkspacePayload(), soloWorkspace);
      const initialHealth = soloHealth ?? createEmptyHealthState();
      const clamped = clampSpacePayloadForFirestore({
        workspace: mergedWorkspace,
        health: initialHealth,
        notifications: [],
      });
      await setDoc(pairSpaceRef, {
        spaceId: pairId,
        memberUids,
        version: 1,
        workspace: clamped.workspace,
        health: clamped.health,
        notifications: clamped.notifications,
        updatedBy: callerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (soloWorkspace) {
      const existing = pairSpaceSnap.data();
      const existingWs = (existing.workspace || createEmptyWorkspacePayload()) as WorkspaceSyncPayload;
      const existingHealth = (existing.health || createEmptyHealthState()) as SharedHealthState;
      const existingNotifs = Array.isArray(existing.notifications)
        ? (existing.notifications as CoupleNotification[])
        : [];
      const mergedWorkspace = mergeWorkspacesForPairing(existingWs, soloWorkspace);
      const clamped = clampSpacePayloadForFirestore({
        workspace: mergedWorkspace,
        health: existingHealth,
        notifications: existingNotifs,
      });
      await updateDoc(pairSpaceRef, {
        version: Math.max(1, Number(existing.version || 1)) + 1,
        workspace: clamped.workspace,
        updatedBy: callerUid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `coupleSpaces/${pairId}`);
  }
}

export async function unpairPartnerFirestore(
  myProfile: PublicAccountProfile
): Promise<{ ok: boolean; error?: string }> {
  if (!db) return { ok: false, error: 'Cloud database is not connected.' };
  const firestore = db;
  if (!myProfile.pairId) {
    return { ok: true };
  }

  const pairId = myProfile.pairId;
  try {
    await deleteDoc(doc(firestore, 'pairs', pairId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `pairs/${pairId}`);
  }

  try {
    await updateDoc(doc(firestore, 'users', myProfile.uid), {
      pairId: null,
      pairedWithUid: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${myProfile.uid}`);
  }

  await upsertPairDirectoryEntries({
    uid: myProfile.uid,
    email: myProfile.email,
    displayName: myProfile.displayName,
    photoURL: myProfile.photoURL || '',
    pairCode: myProfile.pairCode,
    gender: myProfile.gender,
    currency: myProfile.currency,
    activePairId: null,
  });

  return { ok: true };
}

export async function updateFirestoreUserProfile(
  myProfile: PublicAccountProfile,
  patch: {
    displayName?: string;
    gender?: UserGender;
    currency?: string;
    preferences?: Partial<AccountHealthPrivacy>;
  }
): Promise<{ ok: boolean; error?: string }> {
  if (!db) return { ok: false, error: 'Cloud database is not connected.' };
  const firestore = db;

  const nextName =
    patch.displayName !== undefined
      ? safeDisplayName(patch.displayName, myProfile.email)
      : myProfile.displayName;
  const nextGender = patch.gender !== undefined ? normalizeGender(patch.gender) : myProfile.gender;
  const nextCurrency =
    patch.currency !== undefined ? normalizeCurrencyCode(patch.currency) : myProfile.currency;
  const nextPrefs = patch.preferences
    ? sanitizeHealthPrivacy({ ...myProfile.preferences, ...patch.preferences })
    : myProfile.preferences;

  try {
    await updateDoc(doc(firestore, 'users', myProfile.uid), {
      displayName: nextName,
      gender: nextGender,
      currency: nextCurrency,
      preferences: nextPrefs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${myProfile.uid}`);
  }

  await upsertPairDirectoryEntries({
    uid: myProfile.uid,
    email: myProfile.email,
    displayName: nextName,
    photoURL: myProfile.photoURL || '',
    pairCode: myProfile.pairCode,
    gender: nextGender,
    currency: nextCurrency,
    activePairId: myProfile.pairId,
  });

  if (myProfile.pairId) {
    const pairRef = doc(firestore, 'pairs', myProfile.pairId);
    try {
      const pairSnap = await getDoc(pairRef);
      if (pairSnap.exists()) {
        const data = pairSnap.data();
        const existingMembers = (data.members || {}) as Record<string, FirestorePairMember>;
        const nextMembers: Record<string, FirestorePairMember> = {
          ...existingMembers,
          [myProfile.uid]: {
            uid: myProfile.uid,
            displayName: nextName,
            email: myProfile.email,
            photoURL: myProfile.photoURL || '',
            partnerSlot: myProfile.partnerSlot,
            gender: nextGender,
            currency: nextCurrency,
            preferences: nextPrefs,
          },
        };
        await updateDoc(pairRef, {
          members: stripUndefinedDeep(nextMembers),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `pairs/${myProfile.pairId}`);
    }
  }

  return { ok: true };
}

// ============================================================================
// COUPLE SPACE REAL-TIME SYNC (/coupleSpaces/{spaceId})
// ============================================================================

async function ensureCoupleSpaceExists(
  spaceId: string,
  memberUids: string[],
  callerUid: string
): Promise<void> {
  if (!db) return;
  const firestore = db;
  const path = `coupleSpaces/${spaceId}`;
  const ref = doc(firestore, 'coupleSpaces', spaceId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const clamped = clampSpacePayloadForFirestore({
        workspace: createEmptyWorkspacePayload(),
        health: createEmptyHealthState(),
        notifications: [],
      });
      await setDoc(ref, {
        spaceId,
        memberUids,
        version: 1,
        workspace: clamped.workspace,
        health: clamped.health,
        notifications: clamped.notifications,
        updatedBy: callerUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeCoupleSpaceFirestore(params: {
  spaceId: string;
  memberUids: string[];
  callerUid: string;
  onSnapshotData: (data: {
    version: number;
    workspace: WorkspaceSyncPayload;
    health: SharedHealthState;
    notifications: CoupleNotification[];
    hasPendingWrites: boolean;
  }) => void;
  onError?: (err: Error) => void;
}): Unsubscribe {
  if (!db) return () => {};
  const firestore = db;
  const { spaceId, memberUids, callerUid, onSnapshotData, onError } = params;
  const path = `coupleSpaces/${spaceId}`;
  let ensuring = false;

  const unsub = onSnapshot(
    doc(firestore, 'coupleSpaces', spaceId),
    { includeMetadataChanges: false },
    (snap) => {
      if (!snap.exists()) {
        if (!ensuring) {
          ensuring = true;
          void ensureCoupleSpaceExists(spaceId, memberUids, callerUid).catch((err) => {
            onError?.(err instanceof Error ? err : new Error(String(err)));
          });
        }
        return;
      }
      const raw = snap.data();
      const version = Math.max(1, Number(raw.version || 1));
      const workspace = (raw.workspace || createEmptyWorkspacePayload()) as WorkspaceSyncPayload;
      const health = (raw.health || createEmptyHealthState()) as SharedHealthState;
      const notifications = Array.isArray(raw.notifications)
        ? (raw.notifications as CoupleNotification[])
        : [];
      const docMemberUids = Array.isArray(raw.memberUids) ? raw.memberUids.map(String) : memberUids;

      spaceCacheById.set(spaceId, {
        spaceId,
        memberUids: docMemberUids,
        version,
        workspace,
        health,
        notifications,
      });

      onSnapshotData({
        version,
        workspace,
        health,
        notifications,
        hasPendingWrites: snap.metadata.hasPendingWrites,
      });
    },
    (error) => {
      if (!auth.currentUser) return;
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return unsub;
}

export async function saveCoupleWorkspaceFirestore(params: {
  spaceId: string;
  memberUids: string[];
  callerUid: string;
  workspace: WorkspaceSyncPayload;
}): Promise<void> {
  if (!db) return;
  const firestore = db;
  const { spaceId, memberUids, callerUid, workspace } = params;
  const path = `coupleSpaces/${spaceId}`;
  const ref = doc(firestore, 'coupleSpaces', spaceId);
  const cached = spaceCacheById.get(spaceId);

  const clamped = clampSpacePayloadForFirestore({
    workspace,
    health: cached?.health ?? createEmptyHealthState(),
    notifications: cached?.notifications ?? [],
  });

  try {
    if (!cached) {
      await ensureCoupleSpaceExists(spaceId, memberUids, callerUid);
    }
    const nextVersion = Math.max(1, (spaceCacheById.get(spaceId)?.version ?? 1) + 1);
    await updateDoc(ref, {
      version: nextVersion,
      workspace: clamped.workspace,
      updatedBy: callerUid,
      updatedAt: serverTimestamp(),
    });
    if (cached) {
      spaceCacheById.set(spaceId, { ...cached, version: nextVersion, workspace: clamped.workspace });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCoupleHealthFirestore(params: {
  spaceId: string;
  memberUids: string[];
  callerUid: string;
  editorSlot: PartnerName;
  partnerPreferences?: AccountHealthPrivacy | null;
  canAccessCancerCare: boolean;
  incomingHealth: SharedHealthState;
  change?: { hub: HealthHubTarget; headline: string; detail: string };
}): Promise<CoupleNotification | null> {
  if (!db) return null;
  const firestore = db;
  const {
    spaceId,
    memberUids,
    callerUid,
    editorSlot,
    partnerPreferences,
    canAccessCancerCare,
    incomingHealth,
    change,
  } = params;
  const path = `coupleSpaces/${spaceId}`;
  const ref = doc(firestore, 'coupleSpaces', spaceId);

  try {
    if (!spaceCacheById.has(spaceId)) {
      await ensureCoupleSpaceExists(spaceId, memberUids, callerUid);
    }
    const cached = spaceCacheById.get(spaceId);
    const storedHealth = cached?.health ?? createEmptyHealthState();
    const mergedHealth = mergeHealthUpdatePreservingPartnerPrivate({
      storedHealth,
      incomingHealth,
      editorSlot,
      partnerPreferences,
      canAccessCancerCare,
    });

    let nextNotifications = cached?.notifications ?? [];
    let createdNotification: CoupleNotification | null = null;
    if (change) {
      createdNotification = createCoupleNotification({
        category: 'health',
        hub: change.hub,
        actor: editorSlot,
        headline: change.headline,
        detail: change.detail,
      });
      nextNotifications = mergeNotificationLists(nextNotifications, [createdNotification]).slice(
        0,
        MAX_COUPLE_NOTIFICATIONS
      );
    }

    const clamped = clampSpacePayloadForFirestore({
      workspace: cached?.workspace ?? createEmptyWorkspacePayload(),
      health: mergedHealth,
      notifications: nextNotifications,
    });
    const nextVersion = Math.max(1, (cached?.version ?? 1) + 1);

    await updateDoc(ref, {
      version: nextVersion,
      health: clamped.health,
      notifications: clamped.notifications,
      updatedBy: callerUid,
      updatedAt: serverTimestamp(),
    });
    if (cached) {
      spaceCacheById.set(spaceId, {
        ...cached,
        version: nextVersion,
        health: clamped.health,
        notifications: clamped.notifications,
      });
    }
    return createdNotification;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markCoupleNotificationsReadFirestore(params: {
  spaceId: string;
  callerUid: string;
  partnerSlot: PartnerName;
  ids?: string[];
}): Promise<void> {
  if (!db) return;
  const firestore = db;
  const { spaceId, callerUid, partnerSlot, ids } = params;
  const cached = spaceCacheById.get(spaceId);
  if (!cached) return;

  const updated = markNotificationsReadForPartner(cached.notifications, partnerSlot, ids).slice(
    0,
    MAX_COUPLE_NOTIFICATIONS
  );
  const nextVersion = Math.max(1, cached.version + 1);
  const path = `coupleSpaces/${spaceId}`;

  try {
    await updateDoc(doc(firestore, 'coupleSpaces', spaceId), {
      version: nextVersion,
      notifications: stripUndefinedDeep(updated),
      updatedBy: callerUid,
      updatedAt: serverTimestamp(),
    });
    spaceCacheById.set(spaceId, { ...cached, version: nextVersion, notifications: updated });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendPrayerReminderFirestore(params: {
  spaceId: string;
  memberUids: string[];
  callerUid: string;
  actorSlot: PartnerName;
  workspace: WorkspaceSyncPayload;
  headline: string;
  detail: string;
}): Promise<CoupleNotification | null> {
  if (!db) return null;
  const firestore = db;
  const { spaceId, memberUids, callerUid, actorSlot, workspace, headline, detail } = params;
  const path = `coupleSpaces/${spaceId}`;
  const ref = doc(firestore, 'coupleSpaces', spaceId);

  try {
    if (!spaceCacheById.has(spaceId)) {
      await ensureCoupleSpaceExists(spaceId, memberUids, callerUid);
    }
    const cached = spaceCacheById.get(spaceId);
    const createdNotification = createCoupleNotification({
      category: 'prayer',
      actor: actorSlot,
      headline,
      detail,
    });
    const nextNotifications = mergeNotificationLists(cached?.notifications ?? [], [
      createdNotification,
    ]).slice(0, MAX_COUPLE_NOTIFICATIONS);

    const clamped = clampSpacePayloadForFirestore({
      workspace,
      health: cached?.health ?? createEmptyHealthState(),
      notifications: nextNotifications,
    });
    const nextVersion = Math.max(1, (cached?.version ?? 1) + 1);

    await updateDoc(ref, {
      version: nextVersion,
      workspace: clamped.workspace,
      notifications: clamped.notifications,
      updatedBy: callerUid,
      updatedAt: serverTimestamp(),
    });
    if (cached) {
      spaceCacheById.set(spaceId, {
        ...cached,
        version: nextVersion,
        workspace: clamped.workspace,
        notifications: clamped.notifications,
      });
    }
    return createdNotification;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================================
// FLOATING OVERLAY NOTES (/coupleSpaces/{spaceId}/notes/{noteId})
// ============================================================================

function mapDocToOverlayNote(id: string, raw: Record<string, unknown>): OverlayNote {
  return {
    id,
    author: raw.author === 'Yousef' ? 'Yousef' : 'Syasya',
    authorUid: typeof raw.authorUid === 'string' ? raw.authorUid : undefined,
    theme: (typeof raw.theme === 'string' ? raw.theme : 'strawberry') as OverlayNoteThemeId,
    noteStyle: normalizeNoteStyle(raw.noteStyle),
    cardColor: normalizeHexColor(raw.cardColor) || '',
    textColor: normalizeHexColor(raw.textColor) || '',
    text: typeof raw.text === 'string' ? raw.text : '',
    media: Array.isArray(raw.media) ? (raw.media as OverlayNote['media']) : [],
    x: Number(raw.x ?? 80),
    y: Number(raw.y ?? 140),
    width: Number(raw.width ?? 320),
    height: Number(raw.height ?? 340),
    zIndex: Number(raw.zIndex ?? 12),
    layoutByPartner:
      raw.layoutByPartner && typeof raw.layoutByPartner === 'object'
        ? (raw.layoutByPartner as OverlayNote['layoutByPartner'])
        : {},
    visibilityByPartner:
      raw.visibilityByPartner && typeof raw.visibilityByPartner === 'object'
        ? (raw.visibilityByPartner as OverlayNote['visibilityByPartner'])
        : { Syasya: 'visible', Yousef: 'visible' },
    createdAt: Number(raw.createdAtMs ?? toMillis(raw.createdAt)),
    updatedAt: Number(raw.updatedAtMs ?? toMillis(raw.updatedAt)),
  };
}

export function subscribeOverlayNotesFirestore(params: {
  spaceId: string;
  callerUid: string;
  onNotes: (notes: OverlayNote[]) => void;
  onError?: (err: Error) => void;
}): Unsubscribe {
  if (!db) return () => {};
  const firestore = db;
  const { spaceId, callerUid, onNotes, onError } = params;
  const path = `coupleSpaces/${spaceId}/notes`;

  // Pillar 8: query MUST include where('memberUids', 'array-contains', callerUid)
  const q = query(
    collection(firestore, 'coupleSpaces', spaceId, 'notes'),
    where('memberUids', 'array-contains', callerUid)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapDocToOverlayNote(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => a.createdAt - b.createdAt);
      onNotes(list);
    },
    (error) => {
      if (!auth.currentUser) return;
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createOverlayNoteFirestore(params: {
  spaceId: string;
  memberUids: string[];
  callerUid: string;
  note: OverlayNote;
}): Promise<void> {
  if (!db) return;
  const firestore = db;
  const { spaceId, memberUids, callerUid, note } = params;
  await ensureCoupleSpaceExists(spaceId, memberUids, callerUid);

  const safeNoteId = sanitizeIdForFirestore(note.id, 'note');
  const clampedMedia = clampNoteMediaForFirestore(note.media || []);
  const path = `coupleSpaces/${spaceId}/notes/${safeNoteId}`;
  const nowMs = Date.now();

  try {
    await setDoc(doc(firestore, 'coupleSpaces', spaceId, 'notes', safeNoteId), {
      id: safeNoteId,
      author: note.author,
      authorUid: callerUid,
      memberUids,
      theme: String(note.theme || 'strawberry').slice(0, 40),
      noteStyle: normalizeNoteStyle(note.noteStyle),
      cardColor: normalizeHexColor(note.cardColor) || '',
      textColor: normalizeHexColor(note.textColor) || '',
      text: String(note.text || '').slice(0, 2000),
      media: clampedMedia.media,
      x: Number(note.x || 0),
      y: Number(note.y || 0),
      width: Math.max(180, Math.min(900, Number(note.width || 320))),
      height: Math.max(160, Math.min(900, Number(note.height || 340))),
      zIndex: Math.max(0, Number(note.zIndex || 12)),
      layoutByPartner: stripUndefinedDeep(note.layoutByPartner || {}),
      visibilityByPartner: stripUndefinedDeep(
        note.visibilityByPartner || { Syasya: 'visible', Yousef: 'visible' }
      ),
      createdAtMs: Number(note.createdAt || nowMs),
      updatedAtMs: Number(note.updatedAt || nowMs),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function editOverlayNoteAuthorFirestore(params: {
  spaceId: string;
  noteId: string;
  patch: Partial<Pick<OverlayNote, 'text' | 'theme' | 'media' | 'noteStyle' | 'cardColor' | 'textColor'>>;
}): Promise<void> {
  if (!db) return;
  const firestore = db;
  const safeNoteId = sanitizeIdForFirestore(params.noteId, 'note');
  const path = `coupleSpaces/${params.spaceId}/notes/${safeNoteId}`;
  const updatePayload: Record<string, unknown> = {
    updatedAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  };
  if (params.patch.text !== undefined) {
    updatePayload.text = String(params.patch.text).slice(0, 2000);
  }
  if (params.patch.theme !== undefined) {
    updatePayload.theme = String(params.patch.theme).slice(0, 40);
  }
  if (params.patch.noteStyle !== undefined) {
    updatePayload.noteStyle = normalizeNoteStyle(params.patch.noteStyle);
  }
  if (params.patch.cardColor !== undefined) {
    updatePayload.cardColor =
      params.patch.cardColor === '' ? '' : normalizeHexColor(params.patch.cardColor) || '';
  }
  if (params.patch.textColor !== undefined) {
    updatePayload.textColor =
      params.patch.textColor === '' ? '' : normalizeHexColor(params.patch.textColor) || '';
  }
  if (params.patch.media !== undefined) {
    updatePayload.media = clampNoteMediaForFirestore(params.patch.media).media;
  }

  try {
    await updateDoc(doc(firestore, 'coupleSpaces', params.spaceId, 'notes', safeNoteId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOverlayNotePartnerStateFirestore(params: {
  spaceId: string;
  note: OverlayNote;
  partnerSlot: PartnerName;
  patch: {
    visibility?: OverlayNoteVisibility;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    zIndex?: number;
  };
}): Promise<void> {
  if (!db) return;
  const firestore = db;
  const { spaceId, note, partnerSlot, patch } = params;
  const safeNoteId = sanitizeIdForFirestore(note.id, 'note');
  const path = `coupleSpaces/${spaceId}/notes/${safeNoteId}`;

  let nextNote = note;
  const currentLayout = getNoteLayoutForPartner(note, partnerSlot);
  const hasLayoutChange =
    patch.x !== undefined ||
    patch.y !== undefined ||
    patch.width !== undefined ||
    patch.height !== undefined ||
    patch.zIndex !== undefined;

  if (hasLayoutChange) {
    nextNote = setOverlayNoteLayoutForPartner(nextNote, partnerSlot, {
      x: patch.x ?? currentLayout.x,
      y: patch.y ?? currentLayout.y,
      width: patch.width ?? currentLayout.width,
      height: patch.height ?? currentLayout.height,
      zIndex: patch.zIndex ?? currentLayout.zIndex,
    });
  }
  if (patch.visibility !== undefined) {
    nextNote = setOverlayNoteVisibility(nextNote, partnerSlot, patch.visibility);
  }

  try {
    await updateDoc(doc(firestore, 'coupleSpaces', spaceId, 'notes', safeNoteId), {
      layoutByPartner: stripUndefinedDeep(nextNote.layoutByPartner || {}),
      visibilityByPartner: stripUndefinedDeep(nextNote.visibilityByPartner || {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOverlayNoteFirestore(params: {
  spaceId: string;
  noteId: string;
}): Promise<void> {
  if (!db) return;
  const firestore = db;
  const safeNoteId = sanitizeIdForFirestore(params.noteId, 'note');
  const path = `coupleSpaces/${params.spaceId}/notes/${safeNoteId}`;
  try {
    await deleteDoc(doc(firestore, 'coupleSpaces', params.spaceId, 'notes', safeNoteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
