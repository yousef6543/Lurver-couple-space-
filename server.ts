import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  applyAuthoritativeCommand,
  createInitialPlayback,
  extractYouTubeVideoId,
  generateJoinCode,
  isValidYouTubeVideoId,
  parseIsoDurationToSeconds,
  type AuthoritativeMusicRoom,
  type MusicCommand,
  type MusicSource,
} from './src/utils/musicSyncLogic.ts';
import {
  fetchYouTubePlaylistInnerTube,
  searchYouTubeInnerTube,
} from './src/server/youtubeMusicService.ts';
import {
  createEmptyCancerCareState,
  createEmptyHealthState,
  createEmptyPeriodState,
  type GeneralHealthPersonalData,
  type PeriodCycleState,
  type SharedHealthState,
} from './src/utils/healthCareLogic.ts';
import {
  createEmptyWorkspacePayload,
  type WorkspaceSyncPayload,
} from './src/data/seedData.ts';
import { normalizeCurrencyCode } from './src/utils/currencyLogic.ts';
import {
  OVERLAY_NOTE_MAX_MEDIA_ITEMS,
  OVERLAY_NOTE_MAX_TEXT,
  OVERLAY_NOTE_THEMES,
  applyOverlayNoteEdit,
  canEditOverlayNote,
  clampNotePosition,
  clampNoteSize,
  isSafeMediaDataUrl,
  setOverlayNoteLayoutForPartner,
  setOverlayNoteVisibility,
  type OverlayMediaItem,
  type OverlayNote,
  type OverlayNoteThemeId,
  type OverlayNoteVisibility,
} from './src/utils/overlayNotesLogic.ts';
import {
  MAX_COUPLE_NOTIFICATIONS,
  createCoupleNotification,
  markNotificationsReadForPartner,
  mergeNotificationLists,
  type CoupleNotification,
  type CoupleSpaceSyncSnapshot,
  type HealthHubTarget,
} from './src/utils/coupleSyncLogic.ts';
import { resolvePartnerFromAccount } from './src/utils/partnerIdentity.ts';
import type { PartnerName } from './src/utils/spaceLogic.ts';
import {
  DEFAULT_HEALTH_PRIVACY,
  evaluatePairRequest,
  generatePairCode,
  hasCancerCareAccess,
  normalizeEmail,
  normalizeGender,
  normalizePairCode,
  sanitizeHealthPrivacy,
  validateRegistrationInput,
  type AccountHealthPrivacy,
  type PairStatusPayload,
  type PublicAccountProfile,
  type StoredPairRecord,
  type UserGender,
} from './src/utils/pairingLogic.ts';
import { TelegramService } from './src/server/telegramService.ts';
import {
  getSafeInlineMediaContentType,
  isValidTelegramAvatarTarget,
  isValidTelegramPeerId,
  validateTelegramUploadPayload,
} from './src/utils/telegramLogic.ts';

// -----------------------------------------------------------------------------
// Config & Firebase Project Verification (No IAM required; uses Google X.509)
// -----------------------------------------------------------------------------
const firebaseConfigPath = path.resolve('firebase-applet-config.json');
const firebaseConfig = fs.existsSync(firebaseConfigPath)
  ? JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'))
  : { projectId: '' };

const FIREBASE_PROJECT_ID: string = firebaseConfig.projectId || '';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface VerifiedUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  emailVerified: boolean;
  isGuest?: boolean;
}

const GUEST_TOKEN_SECRET =
  process.env.GUEST_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const GUEST_SESSION_TTL_SEC = 24 * 60 * 60;
const TELEGRAM_SESSION_SECRET =
  process.env.TELEGRAM_SESSION_SECRET?.trim() || GUEST_TOKEN_SECRET;
const telegramService = new TelegramService(TELEGRAM_SESSION_SECRET);

function encodeBase64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function createGuestSessionToken(rawDisplayName?: string): { token: string; user: VerifiedUser } {
  const cleanedName = (typeof rawDisplayName === 'string' ? rawDisplayName : '')
    .replace(/[\r\n\t]/g, ' ')
    .trim()
    .slice(0, 40) || 'Guest';
  const uid = `guest_${crypto.randomBytes(8).toString('hex')}`;
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    uid,
    displayName: cleanedName,
    iat: nowSec,
    exp: nowSec + GUEST_SESSION_TTL_SEC,
  };
  const payloadB64 = encodeBase64Url(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', GUEST_TOKEN_SECRET)
    .update(`guest.${payloadB64}`)
    .digest();
  const token = `guest.${payloadB64}.${encodeBase64Url(sig)}`;
  return {
    token,
    user: {
      uid,
      email: '',
      displayName: cleanedName,
      photoURL: '',
      emailVerified: false,
      isGuest: true,
    },
  };
}

export function verifyGuestSessionToken(token: string): VerifiedUser {
  if (!token || typeof token !== 'string' || !token.startsWith('guest.')) {
    throw new Error('Invalid guest session token');
  }
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'guest') {
    throw new Error('Malformed guest session token');
  }
  const [, payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', GUEST_TOKEN_SECRET)
    .update(`guest.${payloadB64}`)
    .digest();
  const providedSig = decodeBase64Url(sigB64);
  if (
    providedSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(providedSig, expectedSig)
  ) {
    throw new Error('Invalid guest session signature');
  }
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8')) as {
    uid?: string;
    displayName?: string;
    exp?: number;
  };
  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.uid || !/^guest_[a-f0-9]{16}$/.test(payload.uid)) {
    throw new Error('Invalid guest identity');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Guest session expired');
  }
  const displayName =
    typeof payload.displayName === 'string' && payload.displayName.trim()
      ? payload.displayName.trim().slice(0, 40)
      : 'Guest';
  return {
    uid: payload.uid,
    email: '',
    displayName,
    photoURL: '',
    emailVerified: false,
    isGuest: true,
  };
}

const ACCOUNT_TOKEN_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const ACCOUNT_SESSION_TTL_SEC = 7 * 24 * 60 * 60;

function hashAccountPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyAccountPassword(password: string, salt: string, expectedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function createAccountSessionToken(user: {
  uid: string;
  email: string;
  displayName: string;
}): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    iat: nowSec,
    exp: nowSec + ACCOUNT_SESSION_TTL_SEC,
  };
  const payloadB64 = encodeBase64Url(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', ACCOUNT_TOKEN_SECRET)
    .update(`acct.${payloadB64}`)
    .digest();
  return `acct.${payloadB64}.${encodeBase64Url(sig)}`;
}

export function verifyAccountSessionToken(token: string): VerifiedUser {
  if (!token || typeof token !== 'string' || !token.startsWith('acct.')) {
    throw new Error('Invalid account session token');
  }
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'acct') {
    throw new Error('Malformed account session token');
  }
  const [, payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', ACCOUNT_TOKEN_SECRET)
    .update(`acct.${payloadB64}`)
    .digest();
  const providedSig = decodeBase64Url(sigB64);
  if (
    providedSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(providedSig, expectedSig)
  ) {
    throw new Error('Invalid account session signature');
  }
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8')) as {
    uid?: string;
    email?: string;
    displayName?: string;
    exp?: number;
  };
  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.uid || typeof payload.uid !== 'string') {
    throw new Error('Invalid account identity');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Account session expired. Please sign in again.');
  }
  const stored = accountsByUid.get(payload.uid);
  if (!stored) {
    throw new Error('Account session is no longer valid. Please sign in again.');
  }
  return {
    uid: stored.uid,
    email: stored.email,
    displayName: stored.displayName,
    photoURL: stored.photoURL || '',
    emailVerified: true,
    isGuest: false,
  };
}

export async function verifyAuthToken(token: string): Promise<VerifiedUser> {
  if (!token || typeof token !== 'string') {
    throw new Error('Missing authentication token');
  }
  if (token.startsWith('guest.')) {
    return verifyGuestSessionToken(token);
  }
  if (token.startsWith('acct.')) {
    return verifyAccountSessionToken(token);
  }
  return verifyFirebaseIdToken(token);
}

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(GOOGLE_CERTS_URL);
  if (!resp.ok) {
    throw new Error(`Failed to fetch Google public keys (${resp.status})`);
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpiresAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedUser> {
  if (!token || typeof token !== 'string') {
    throw new Error('Missing authentication token');
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm');
  }
  if (!FIREBASE_PROJECT_ID) {
    throw new Error('Firebase project configuration missing');
  }

  const certs = await getGooglePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Unknown signing key');
  }

  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signature = decodeBase64Url(sigB64);
  const verified = crypto.verify('RSA-SHA256', signingInput, cert, signature);
  if (!verified) {
    throw new Error('Invalid token signature');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIss = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
  if (payload.aud !== FIREBASE_PROJECT_ID || payload.iss !== expectedIss) {
    throw new Error('Token project mismatch');
  }
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new Error('Invalid token subject');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Authentication token expired');
  }
  if (!payload.iat || payload.iat > nowSec + 300) {
    throw new Error('Invalid token issue time');
  }
  if (payload.email_verified !== true) {
    throw new Error('Verified Google account required');
  }

  return {
    uid: payload.sub,
    email: payload.email || '',
    displayName: (payload.name || payload.email?.split('@')[0] || 'Member').slice(0, 80),
    photoURL: typeof payload.picture === 'string' && payload.picture.startsWith('https://') ? payload.picture.slice(0, 500) : '',
    emailVerified: true,
  };
}

// -----------------------------------------------------------------------------
// Authoritative Music Room Sync Hub (File-Backed Persistence + Firestore Sync)
// -----------------------------------------------------------------------------
const roomsById = new Map<string, AuthoritativeMusicRoom>();
const roomIdByJoinCode = new Map<string, string>();
const ROOMS_PERSIST_DIR = path.resolve('.music-rooms-data');
const ROOMS_PERSIST_FILE = path.join(ROOMS_PERSIST_DIR, 'rooms.json');
const SHOULD_PERSIST_ROOMS = process.env.NODE_ENV !== 'test' && !process.argv.some((a) => a.includes('.test.'));

function loadPersistedRoomsFromDisk() {
  if (!SHOULD_PERSIST_ROOMS) return;
  try {
    if (!fs.existsSync(ROOMS_PERSIST_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(ROOMS_PERSIST_FILE, 'utf8')) as AuthoritativeMusicRoom[];
    if (!Array.isArray(raw)) return;
    for (const room of raw) {
      if (!room?.roomId || !room?.joinCode) continue;
      // Mark all stored presence entries offline on cold boot until clients reconnect
      const members: AuthoritativeMusicRoom['members'] = {};
      for (const [uid, m] of Object.entries(room.members || {})) {
        members[uid] = { ...m, status: 'offline' };
      }
      const hydrated: AuthoritativeMusicRoom = { ...room, members };
      roomsById.set(hydrated.roomId, hydrated);
      roomIdByJoinCode.set(hydrated.joinCode, hydrated.roomId);
    }
  } catch (err) {
    console.warn('Could not load persisted music rooms:', err);
  }
}

let persistTimer: NodeJS.Timeout | null = null;
function schedulePersistRoomsToDisk() {
  if (!SHOULD_PERSIST_ROOMS) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      fs.mkdirSync(ROOMS_PERSIST_DIR, { recursive: true });
      const tmp = `${ROOMS_PERSIST_FILE}.tmp`;
      const snapshot = Array.from(roomsById.values());
      fs.writeFileSync(tmp, JSON.stringify(snapshot, null, 2), 'utf8');
      fs.renameSync(tmp, ROOMS_PERSIST_FILE);
    } catch (err) {
      console.warn('Could not persist music rooms to disk:', err);
    }
  }, 150);
}

loadPersistedRoomsFromDisk();

// -----------------------------------------------------------------------------
// Authoritative Accounts, Strict 1-to-1 Pairing & Isolated Couple Spaces
// -----------------------------------------------------------------------------
const COUPLE_PERSIST_DIR = path.resolve('.couple-space-data');
const ACCOUNTS_PERSIST_FILE = path.join(COUPLE_PERSIST_DIR, 'accounts.json');
const PAIRS_PERSIST_FILE = path.join(COUPLE_PERSIST_DIR, 'pairs.json');
const SPACES_PERSIST_FILE = path.join(COUPLE_PERSIST_DIR, 'couple-spaces.json');

interface StoredAccountRecord {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  pairCode: string;
  pairedWithUid: string | null;
  pairId: string | null;
  partnerSlot: PartnerName;
  provider: 'password' | 'google';
  passwordSalt?: string;
  passwordHash?: string;
  gender: UserGender;
  currency: string;
  preferences: AccountHealthPrivacy;
  createdAt: number;
}

const accountsByUid = new Map<string, StoredAccountRecord>();
const uidByEmail = new Map<string, string>();
const uidByPairCode = new Map<string, string>();
const pairsById = new Map<string, StoredPairRecord>();
const coupleSpacesByKey = new Map<string, CoupleSpaceSyncSnapshot>();

function createInitialCoupleSpaceState(): CoupleSpaceSyncSnapshot {
  const now = Date.now();
  return {
    version: 1,
    notes: [],
    health: createEmptyHealthState(new Date(now)),
    workspace: createEmptyWorkspacePayload(),
    notifications: [],
    updatedAt: now,
  };
}

function getSpaceKeyForAccount(account: StoredAccountRecord): string {
  return account.pairId || `solo_${account.uid}`;
}

function getOrCreateCoupleSpace(spaceKey: string): CoupleSpaceSyncSnapshot {
  const existing = coupleSpacesByKey.get(spaceKey);
  if (existing) return existing;
  const created = createInitialCoupleSpaceState();
  coupleSpacesByKey.set(spaceKey, created);
  return created;
}

function generateUniquePairCode(): string {
  for (let attempt = 0; attempt < 30; attempt++) {
    const bytes = crypto.randomBytes(8);
    const code = generatePairCode((i) => bytes[i]);
    if (!uidByPairCode.has(code)) return code;
  }
  return `P${crypto.randomBytes(3).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`.slice(0, 9);
}

function getPartnerForAccount(account: StoredAccountRecord): StoredAccountRecord | null {
  return account.pairedWithUid ? accountsByUid.get(account.pairedWithUid) || null : null;
}

function toPublicAccount(account: StoredAccountRecord): PublicAccountProfile {
  const partnerAccount = getPartnerForAccount(account);
  return {
    uid: account.uid,
    email: account.email,
    displayName: account.displayName,
    photoURL: account.photoURL,
    pairCode: account.pairCode,
    pairedWithUid: account.pairedWithUid,
    pairId: account.pairId,
    partnerSlot: account.partnerSlot,
    provider: account.provider,
    createdAt: account.createdAt,
    gender: normalizeGender(account.gender),
    currency: normalizeCurrencyCode(account.currency),
    preferences: sanitizeHealthPrivacy(account.preferences),
    canAccessCancerCare: hasCancerCareAccess(account.email, partnerAccount?.email),
  };
}

function buildPairStatus(account: StoredAccountRecord): PairStatusPayload {
  const pairRecord = account.pairId ? pairsById.get(account.pairId) || null : null;
  const partnerAccount = getPartnerForAccount(account);
  return {
    paired: Boolean(account.pairId && partnerAccount),
    pairId: partnerAccount ? account.pairId : null,
    pairCode: account.pairCode,
    partnerSlot: account.partnerSlot,
    partner: partnerAccount
      ? {
          uid: partnerAccount.uid,
          email: partnerAccount.email,
          displayName: partnerAccount.displayName,
          photoURL: partnerAccount.photoURL,
          partnerSlot: partnerAccount.partnerSlot,
          gender: normalizeGender(partnerAccount.gender),
          currency: normalizeCurrencyCode(partnerAccount.currency),
          preferences: sanitizeHealthPrivacy(partnerAccount.preferences),
        }
      : null,
    pairedAt: pairRecord?.pairedAt ?? null,
  };
}

/**
 * Server-side privacy & exclusive access enforcement:
 *  - Cancer Care is stripped completely unless viewer or paired partner is an authorized email.
 *  - Partner's Period data & period notifications are stripped unless partner enabled sharing.
 *  - Partner's General Health data & notifications are stripped unless partner enabled sharing.
 */
function sanitizeCoupleSnapshotForViewer(
  space: CoupleSpaceSyncSnapshot,
  viewer: StoredAccountRecord
): CoupleSpaceSyncSnapshot {
  const partner = getPartnerForAccount(viewer);
  const viewerSlot = viewer.partnerSlot;
  const partnerSlot: PartnerName = partner?.partnerSlot ?? (viewerSlot === 'Syasya' ? 'Yousef' : 'Syasya');
  const canCancer = hasCancerCareAccess(viewer.email, partner?.email);

  const partnerPrefs = sanitizeHealthPrivacy(partner?.preferences);
  const partnerSharesPeriod = Boolean(
    partner && partnerPrefs.periodTrackingEnabled && partnerPrefs.sharePeriodWithPartner
  );
  const partnerSharesGeneral = Boolean(
    partner && partnerPrefs.generalHealthEnabled && partnerPrefs.shareGeneralHealthWithPartner
  );

  const rawPeriodBySlot = space.health.periodBySlot || {};
  const filteredPeriodBySlot: Partial<Record<PartnerName, PeriodCycleState>> = {};
  if (rawPeriodBySlot[viewerSlot]) {
    filteredPeriodBySlot[viewerSlot] = rawPeriodBySlot[viewerSlot];
  }
  if (partnerSharesPeriod && rawPeriodBySlot[partnerSlot]) {
    filteredPeriodBySlot[partnerSlot] = rawPeriodBySlot[partnerSlot];
  }

  const rawGeneralBySlot = space.health.generalHealthBySlot || {};
  const filteredGeneralBySlot: Partial<Record<PartnerName, GeneralHealthPersonalData>> = {};
  if (rawGeneralBySlot[viewerSlot]) {
    filteredGeneralBySlot[viewerSlot] = rawGeneralBySlot[viewerSlot];
  }
  if (partnerSharesGeneral && rawGeneralBySlot[partnerSlot]) {
    filteredGeneralBySlot[partnerSlot] = rawGeneralBySlot[partnerSlot];
  }

  let visiblePeriod: PeriodCycleState = createEmptyPeriodState();
  if (filteredPeriodBySlot[viewerSlot]) {
    visiblePeriod = filteredPeriodBySlot[viewerSlot]!;
  } else if (partnerSharesPeriod && filteredPeriodBySlot[partnerSlot]) {
    visiblePeriod = filteredPeriodBySlot[partnerSlot]!;
  }

  const sanitizedHealth: SharedHealthState = {
    period: visiblePeriod,
    periodBySlot: filteredPeriodBySlot,
    generalHealthBySlot: filteredGeneralBySlot,
    cancerCare: canCancer ? space.health.cancerCare : createEmptyCancerCareState(),
  };

  const sanitizedNotifications = (space.notifications || []).filter((n) => {
    if (n.hub === 'cancer' && !canCancer) return false;
    if (n.hub === 'period' && n.actor !== viewerSlot && !partnerSharesPeriod) return false;
    if (n.hub === 'general' && n.actor !== viewerSlot && !partnerSharesGeneral) return false;
    return true;
  });

  return {
    ...space,
    health: sanitizedHealth,
    workspace: space.workspace ?? createEmptyWorkspacePayload(),
    notifications: sanitizedNotifications,
  };
}

function ensureAccountForVerifiedUser(verified: VerifiedUser): StoredAccountRecord {
  const existing = accountsByUid.get(verified.uid);
  if (existing) {
    let changed = false;
    if (verified.displayName && existing.displayName !== verified.displayName && existing.provider === 'google') {
      existing.displayName = verified.displayName;
      changed = true;
    }
    if (verified.photoURL && existing.photoURL !== verified.photoURL) {
      existing.photoURL = verified.photoURL;
      changed = true;
    }
    if (changed) schedulePersistCoupleDataToDisk();
    return existing;
  }

  const normalizedEmail = normalizeEmail(verified.email || `${verified.uid}@google.local`);
  const existingByEmailUid = uidByEmail.get(normalizedEmail);
  if (existingByEmailUid) {
    const byEmail = accountsByUid.get(existingByEmailUid);
    if (byEmail) return byEmail;
  }

  const pairCode = generateUniquePairCode();
  const partnerSlot: PartnerName =
    resolvePartnerFromAccount(normalizedEmail, verified.displayName) ?? 'Syasya';
  const created: StoredAccountRecord = {
    uid: verified.uid,
    email: normalizedEmail,
    displayName: (verified.displayName || normalizedEmail.split('@')[0] || 'Member').slice(0, 40),
    photoURL: verified.photoURL || null,
    pairCode,
    pairedWithUid: null,
    pairId: null,
    partnerSlot,
    provider: 'google',
    gender: 'other',
    currency: 'USD',
    preferences: { ...DEFAULT_HEALTH_PRIVACY },
    createdAt: Date.now(),
  };
  accountsByUid.set(created.uid, created);
  uidByEmail.set(created.email, created.uid);
  uidByPairCode.set(created.pairCode, created.uid);
  schedulePersistCoupleDataToDisk();
  return created;
}

function loadPersistedCoupleDataFromDisk() {
  if (!SHOULD_PERSIST_ROOMS) return;
  try {
    if (fs.existsSync(ACCOUNTS_PERSIST_FILE)) {
      const rawAccounts = JSON.parse(fs.readFileSync(ACCOUNTS_PERSIST_FILE, 'utf8')) as Partial<StoredAccountRecord>[];
      if (Array.isArray(rawAccounts)) {
        for (const acc of rawAccounts) {
          if (!acc?.uid || !acc?.email || !acc?.pairCode) continue;
          const hydrated: StoredAccountRecord = {
            uid: acc.uid,
            email: normalizeEmail(acc.email),
            displayName: acc.displayName || acc.email.split('@')[0] || 'Member',
            photoURL: acc.photoURL ?? null,
            pairCode: normalizePairCode(acc.pairCode),
            pairedWithUid: acc.pairedWithUid ?? null,
            pairId: acc.pairId ?? null,
            partnerSlot: acc.partnerSlot === 'Yousef' ? 'Yousef' : 'Syasya',
            provider: acc.provider === 'google' ? 'google' : 'password',
            passwordSalt: acc.passwordSalt,
            passwordHash: acc.passwordHash,
            gender: normalizeGender(acc.gender),
            currency: normalizeCurrencyCode(acc.currency),
            preferences: sanitizeHealthPrivacy(acc.preferences),
            createdAt: typeof acc.createdAt === 'number' ? acc.createdAt : Date.now(),
          };
          accountsByUid.set(hydrated.uid, hydrated);
          uidByEmail.set(hydrated.email, hydrated.uid);
          uidByPairCode.set(hydrated.pairCode, hydrated.uid);
        }
      }
    }
    if (fs.existsSync(PAIRS_PERSIST_FILE)) {
      const rawPairs = JSON.parse(fs.readFileSync(PAIRS_PERSIST_FILE, 'utf8')) as StoredPairRecord[];
      if (Array.isArray(rawPairs)) {
        for (const pair of rawPairs) {
          if (!pair?.pairId || !Array.isArray(pair.memberUids)) continue;
          pairsById.set(pair.pairId, pair);
        }
      }
    }
    if (fs.existsSync(SPACES_PERSIST_FILE)) {
      const rawSpaces = JSON.parse(
        fs.readFileSync(SPACES_PERSIST_FILE, 'utf8')
      ) as Record<string, Partial<CoupleSpaceSyncSnapshot>>;
      if (rawSpaces && typeof rawSpaces === 'object') {
        for (const [spaceKey, snap] of Object.entries(rawSpaces)) {
          const seed = createInitialCoupleSpaceState();
          coupleSpacesByKey.set(spaceKey, {
            version: typeof snap.version === 'number' && snap.version >= 1 ? snap.version : 1,
            notes: Array.isArray(snap.notes) ? snap.notes : [],
            health: snap.health && typeof snap.health === 'object' ? snap.health : seed.health,
            workspace:
              snap.workspace && typeof snap.workspace === 'object'
                ? { ...createEmptyWorkspacePayload(), ...snap.workspace }
                : seed.workspace,
            notifications: Array.isArray(snap.notifications)
              ? snap.notifications.slice(0, MAX_COUPLE_NOTIFICATIONS)
              : [],
            updatedAt: typeof snap.updatedAt === 'number' ? snap.updatedAt : Date.now(),
          });
        }
      }
    }
  } catch (err) {
    console.warn('Could not load persisted couple account data:', err);
  }
}

let couplePersistTimer: NodeJS.Timeout | null = null;
function schedulePersistCoupleDataToDisk() {
  if (!SHOULD_PERSIST_ROOMS) return;
  if (couplePersistTimer) clearTimeout(couplePersistTimer);
  couplePersistTimer = setTimeout(() => {
    couplePersistTimer = null;
    try {
      fs.mkdirSync(COUPLE_PERSIST_DIR, { recursive: true });
      const writeAtomic = (target: string, data: unknown) => {
        const tmp = `${target}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
        fs.renameSync(tmp, target);
      };
      writeAtomic(ACCOUNTS_PERSIST_FILE, Array.from(accountsByUid.values()));
      writeAtomic(PAIRS_PERSIST_FILE, Array.from(pairsById.values()));
      writeAtomic(SPACES_PERSIST_FILE, Object.fromEntries(coupleSpacesByKey.entries()));
    } catch (err) {
      console.warn('Could not persist couple account data to disk:', err);
    }
  }, 150);
}

loadPersistedCoupleDataFromDisk();

export function resetCoupleSpaceForTest() {
  accountsByUid.clear();
  uidByEmail.clear();
  uidByPairCode.clear();
  pairsById.clear();
  coupleSpacesByKey.clear();
}

interface CoupleSocketClient {
  ws: WebSocket;
  uid: string;
  pairId: string | null;
  spaceKey: string;
  partner: PartnerName;
  lockedByAccount: boolean;
  connectedAt: number;
}

const coupleSockets = new Set<CoupleSocketClient>();

function broadcastCoupleEvent(spaceKey: string, payloadObj: Record<string, unknown>) {
  const raw = JSON.stringify({ ...payloadObj, serverNow: Date.now() });
  for (const client of coupleSockets) {
    if (client.spaceKey === spaceKey && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(raw);
    }
  }
}

function broadcastSanitizedHealthToSpace(
  spaceKey: string,
  nextSpace: CoupleSpaceSyncSnapshot,
  notif: CoupleNotification | null
) {
  const now = Date.now();
  for (const client of coupleSockets) {
    if (client.spaceKey !== spaceKey || client.ws.readyState !== WebSocket.OPEN) continue;
    const viewer = accountsByUid.get(client.uid);
    if (!viewer) continue;
    const sanitized = sanitizeCoupleSnapshotForViewer(nextSpace, viewer);
    client.ws.send(
      JSON.stringify({
        type: 'COUPLE_HEALTH_SYNC',
        health: sanitized.health,
        version: sanitized.version,
        serverNow: now,
      })
    );
    if (notif && sanitized.notifications.some((n) => n.id === notif.id)) {
      client.ws.send(
        JSON.stringify({
          type: 'COUPLE_NOTIFICATION',
          notification: notif,
          notifications: sanitized.notifications,
          version: sanitized.version,
          serverNow: now,
        })
      );
    }
  }
}

function broadcastPairUpdateToUid(uid: string) {
  const acc = accountsByUid.get(uid);
  if (!acc) return;
  const nextSpaceKey = getSpaceKeyForAccount(acc);
  const snapshot = sanitizeCoupleSnapshotForViewer(getOrCreateCoupleSpace(nextSpaceKey), acc);
  const pairStatus = buildPairStatus(acc);
  const publicUser = toPublicAccount(acc);
  const now = Date.now();

  for (const client of coupleSockets) {
    if (client.uid !== uid) continue;
    client.pairId = acc.pairId;
    client.spaceKey = nextSpaceKey;
    client.partner = acc.partnerSlot;
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(
        JSON.stringify({
          type: 'PAIR_UPDATED',
          user: publicUser,
          pairStatus,
          partner: acc.partnerSlot,
          serverNow: now,
        })
      );
      client.ws.send(
        JSON.stringify({
          type: 'COUPLE_INIT',
          partner: acc.partnerSlot,
          lockedByAccount: true,
          user: publicUser,
          pairStatus,
          snapshot,
          serverNow: now,
        })
      );
    }
  }
}

function sanitizeIncomingMediaList(raw: unknown): OverlayMediaItem[] {
  if (!Array.isArray(raw)) return [];
  const valid: OverlayMediaItem[] = [];
  for (const item of raw.slice(0, OVERLAY_NOTE_MAX_MEDIA_ITEMS)) {
    if (!item || typeof item !== 'object') continue;
    const m = item as Partial<OverlayMediaItem>;
    const kind = m.kind === 'image' || m.kind === 'voice' || m.kind === 'audio' ? m.kind : null;
    if (!kind || typeof m.dataUrl !== 'string' || !isSafeMediaDataUrl(m.dataUrl, kind)) continue;
    valid.push({
      id: typeof m.id === 'string' && m.id.trim() ? m.id.trim().slice(0, 80) : `med_${Date.now().toString(36)}`,
      kind,
      name: typeof m.name === 'string' && m.name.trim() ? m.name.trim().slice(0, 100) : `note-${kind}`,
      mimeType: typeof m.mimeType === 'string' && m.mimeType.trim() ? m.mimeType.trim().slice(0, 80) : 'application/octet-stream',
      dataUrl: m.dataUrl,
      durationSec: typeof m.durationSec === 'number' && Number.isFinite(m.durationSec) ? Math.max(0, m.durationSec) : undefined,
      createdAt: typeof m.createdAt === 'number' && Number.isFinite(m.createdAt) ? m.createdAt : Date.now(),
    });
  }
  return valid;
}

async function authenticateCoupleAccount(
  req: Request,
  res: Response,
  tokenVerifier: (token: string) => Promise<VerifiedUser>
): Promise<StoredAccountRecord | null> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sign in required to access your private couple space.' });
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Sign in required.' });
    return null;
  }
  try {
    const verified = await tokenVerifier(token);
    if (verified.isGuest) {
      res.status(403).json({
        error: 'Guest sessions cannot access private couple accounts. Please sign in with your account.',
      });
      return null;
    }
    return ensureAccountForVerifiedUser(verified);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid or expired authentication token.';
    res.status(401).json({ error: message });
    return null;
  }
}

interface SocketClient {
  ws: WebSocket;
  user: VerifiedUser;
  roomId: string | null;
  connectedAt: number;
}

const roomSockets = new Map<string, Set<SocketClient>>();

function sanitizeRoomForClient(room: AuthoritativeMusicRoom) {
  return {
    roomId: room.roomId,
    name: room.name,
    type: room.type,
    joinCode: room.joinCode,
    ownerId: room.ownerId,
    memberIds: room.memberIds,
    playback: room.playback,
    queue: [...room.queue].sort((a, b) => a.order - b.order),
    members: Object.values(room.members),
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
  };
}

function broadcastRoomState(roomId: string, eventType: 'ROOM_STATE' | 'MEMBER_PRESENCE' = 'ROOM_STATE') {
  const room = roomsById.get(roomId);
  const clients = roomSockets.get(roomId);
  if (!room || !clients) return;

  const payload = JSON.stringify({
    type: eventType,
    serverNow: Date.now(),
    room: sanitizeRoomForClient(room),
  });

  for (const client of clients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

function ensureMemberInRoomPresence(room: AuthoritativeMusicRoom, user: VerifiedUser, online: boolean) {
  const now = Date.now();
  const prev = room.members[user.uid];
  room.members[user.uid] = {
    uid: user.uid,
    displayName: user.displayName,
    photoURL: user.photoURL,
    status: online ? 'online' : 'offline',
    joinedAt: prev?.joinedAt ?? now,
    lastSeenAt: now,
  };
}

// -----------------------------------------------------------------------------
// YouTube Data API v3 Search Proxy & TTL Cache
// -----------------------------------------------------------------------------
export interface YouTubeSearchItem {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnail: string;
  durationSec: number;
  source: MusicSource;
  embeddable: boolean;
  publishedAt?: string;
}

interface CacheEntry {
  expiresAt: number;
  items: YouTubeSearchItem[];
  sourceNote: string;
}

const youtubeSearchCache = new Map<string, CacheEntry>();
const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;

function getCachedSearch(key: string): CacheEntry | null {
  const hit = youtubeSearchCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    youtubeSearchCache.delete(key);
    return null;
  }
  return hit;
}

function setCachedSearch(key: string, items: YouTubeSearchItem[], sourceNote: string) {
  if (youtubeSearchCache.size > 200) {
    const oldestKey = youtubeSearchCache.keys().next().value;
    if (oldestKey) youtubeSearchCache.delete(oldestKey);
  }
  youtubeSearchCache.set(key, {
    expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
    items,
    sourceNote,
  });
}

async function resolveVideoViaOEmbed(videoId: string, source: MusicSource): Promise<YouTubeSearchItem | null> {
  if (!isValidYouTubeVideoId(videoId)) return null;
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;
  const resp = await fetch(oembedUrl);
  if (!resp.ok) {
    return null;
  }
  const data = (await resp.json()) as {
    title?: string;
    author_name?: string;
    thumbnail_url?: string;
  };
  return {
    videoId,
    title: (data.title || 'YouTube Video').slice(0, 200),
    channelTitle: (data.author_name || 'YouTube').slice(0, 120),
    thumbnail:
      typeof data.thumbnail_url === 'string' && data.thumbnail_url.startsWith('https://')
        ? data.thumbnail_url
        : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    durationSec: 0,
    source,
    embeddable: true,
  };
}

// -----------------------------------------------------------------------------
// Express Application & Middleware
// -----------------------------------------------------------------------------
interface AuthenticatedRequest extends Request {
  user?: VerifiedUser;
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Sign in with Google or continue as a guest.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  try {
    req.user = await verifyAuthToken(token);
    next();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid authentication token';
    res.status(401).json({ error: message });
  }
}

export function createApp(tokenVerifier: (token: string) => Promise<VerifiedUser> = verifyAuthToken) {
  const app = express();
  // Allow larger payloads strictly for floating note photo/voice/audio and shared memories workspace endpoints
  app.use('/api/couple/notes', express.json({ limit: '20mb' }));
  app.use('/api/couple/workspace', express.json({ limit: '10mb' }));
  app.use('/api/telegram/dialogs', express.json({ limit: '16mb' }));
  app.use(express.json({ limit: '256kb' }));

  // Health & Clock Sync
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      serverNow: Date.now(),
      youtubeApiConfigured: Boolean(process.env.YOUTUBE_API_KEY?.trim()),
      geminiApiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      firebaseProjectId: FIREBASE_PROJECT_ID || null,
    });
  });

  app.get('/api/time', (_req, res) => {
    res.json({ serverNow: Date.now() });
  });

  // Guest session issuance (kept strictly for legacy music room API tests; rejected by couple/pair endpoints)
  app.post('/api/auth/guest', (req: Request, res: Response) => {
    const rawName = typeof req.body?.displayName === 'string' ? req.body.displayName : '';
    const session = createGuestSessionToken(rawName);
    res.status(201).json({
      token: session.token,
      user: {
        uid: session.user.uid,
        displayName: session.user.displayName,
        email: null,
        photoURL: null,
        isGuest: true,
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Account Auth (Email + Password) & Strict 1-to-1 Couple Pairing Endpoints
  // ---------------------------------------------------------------------------
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      displayName?: string;
      email?: string;
      password?: string;
      gender?: string;
      currency?: string;
      prayersEnabled?: boolean;
    };
    const check = validateRegistrationInput({
      displayName: String(body.displayName || ''),
      email: String(body.email || ''),
      password: String(body.password || ''),
    });
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }

    if (uidByEmail.has(check.email)) {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in instead.',
      });
      return;
    }

    const { salt, hash } = hashAccountPassword(String(body.password));
    const uid = `usr_${crypto.randomBytes(10).toString('hex')}`;
    const pairCode = generateUniquePairCode();
    const partnerSlot: PartnerName =
      resolvePartnerFromAccount(check.email, check.displayName) ?? 'Syasya';
    const optInPrayers = Boolean(body.prayersEnabled);

    const account: StoredAccountRecord = {
      uid,
      email: check.email,
      displayName: check.displayName,
      photoURL: null,
      pairCode,
      pairedWithUid: null,
      pairId: null,
      partnerSlot,
      provider: 'password',
      passwordSalt: salt,
      passwordHash: hash,
      gender: normalizeGender(body.gender),
      currency: normalizeCurrencyCode(body.currency),
      preferences: {
        ...DEFAULT_HEALTH_PRIVACY,
        prayersEnabled: optInPrayers,
        sharePrayersWithPartner: optInPrayers,
      },
      createdAt: Date.now(),
    };

    accountsByUid.set(account.uid, account);
    uidByEmail.set(account.email, account.uid);
    uidByPairCode.set(account.pairCode, account.uid);
    schedulePersistCoupleDataToDisk();

    const token = createAccountSessionToken(account);
    res.status(201).json({
      token,
      user: toPublicAccount(account),
      pairStatus: buildPairStatus(account),
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const body = (req.body || {}) as { email?: string; password?: string };
    const email = normalizeEmail(String(body.email || ''));
    const password = String(body.password || '');
    if (!email || !password) {
      res.status(400).json({ error: 'Please enter your email and password.' });
      return;
    }

    const uid = uidByEmail.get(email);
    const account = uid ? accountsByUid.get(uid) : null;
    if (
      !account ||
      account.provider !== 'password' ||
      !account.passwordSalt ||
      !account.passwordHash ||
      !verifyAccountPassword(password, account.passwordSalt, account.passwordHash)
    ) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createAccountSessionToken(account);
    res.json({
      token,
      user: toPublicAccount(account),
      pairStatus: buildPairStatus(account),
    });
  });

  app.get('/api/auth/me', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    res.json({
      user: toPublicAccount(account),
      pairStatus: buildPairStatus(account),
    });
  });

  app.patch('/api/account/profile', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;

    const body = (req.body || {}) as {
      displayName?: string;
      gender?: string;
      currency?: string;
      preferences?: Partial<AccountHealthPrivacy>;
    };

    if (typeof body.displayName === 'string') {
      const cleaned = body.displayName.trim().replace(/\s+/g, ' ').slice(0, 40);
      if (cleaned.length < 2) {
        res.status(400).json({ error: 'Display name must be between 2 and 40 characters.' });
        return;
      }
      account.displayName = cleaned;
    }

    if (typeof body.gender === 'string') {
      account.gender = normalizeGender(body.gender);
    }

    if (typeof body.currency === 'string') {
      account.currency = normalizeCurrencyCode(body.currency);
    }

    if (body.preferences && typeof body.preferences === 'object') {
      const nextPrefs: AccountHealthPrivacy = {
        ...sanitizeHealthPrivacy(account.preferences),
      };
      if (typeof body.preferences.periodTrackingEnabled === 'boolean') {
        nextPrefs.periodTrackingEnabled = body.preferences.periodTrackingEnabled;
        if (!nextPrefs.periodTrackingEnabled) {
          nextPrefs.sharePeriodWithPartner = false;
        }
      }
      if (typeof body.preferences.sharePeriodWithPartner === 'boolean') {
        nextPrefs.sharePeriodWithPartner = body.preferences.sharePeriodWithPartner;
        if (nextPrefs.sharePeriodWithPartner) {
          nextPrefs.periodTrackingEnabled = true;
        }
      }
      if (typeof body.preferences.generalHealthEnabled === 'boolean') {
        nextPrefs.generalHealthEnabled = body.preferences.generalHealthEnabled;
        if (!nextPrefs.generalHealthEnabled) {
          nextPrefs.shareGeneralHealthWithPartner = false;
        }
      }
      if (typeof body.preferences.shareGeneralHealthWithPartner === 'boolean') {
        nextPrefs.shareGeneralHealthWithPartner = body.preferences.shareGeneralHealthWithPartner;
        if (nextPrefs.shareGeneralHealthWithPartner) {
          nextPrefs.generalHealthEnabled = true;
        }
      }
      if (typeof body.preferences.prayersEnabled === 'boolean') {
        nextPrefs.prayersEnabled = body.preferences.prayersEnabled;
        if (!nextPrefs.prayersEnabled) {
          nextPrefs.sharePrayersWithPartner = false;
        }
      }
      if (typeof body.preferences.sharePrayersWithPartner === 'boolean') {
        nextPrefs.sharePrayersWithPartner = body.preferences.sharePrayersWithPartner;
        if (nextPrefs.sharePrayersWithPartner) {
          nextPrefs.prayersEnabled = true;
        }
      }
      account.preferences = nextPrefs;
    }

    schedulePersistCoupleDataToDisk();
    broadcastPairUpdateToUid(account.uid);
    if (account.pairedWithUid) {
      broadcastPairUpdateToUid(account.pairedWithUid);
    }

    res.json({
      user: toPublicAccount(account),
      pairStatus: buildPairStatus(account),
    });
  });

  app.get('/api/pair/status', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    res.json({
      user: toPublicAccount(account),
      pairStatus: buildPairStatus(account),
    });
  });

  app.post('/api/pair/connect', async (req: Request, res: Response) => {
    const caller = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!caller) return;

    const body = (req.body || {}) as {
      partnerCode?: string;
      partnerEmail?: string;
      target?: string;
    };
    const rawLookup = String(body.partnerCode || body.partnerEmail || body.target || '').trim();
    if (!rawLookup) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        error: 'Enter your partner’s pairing code or email address.',
      });
      return;
    }

    let targetUid: string | undefined;
    if (rawLookup.includes('@')) {
      targetUid = uidByEmail.get(normalizeEmail(rawLookup));
    } else {
      targetUid = uidByPairCode.get(normalizePairCode(rawLookup));
    }
    const target = targetUid ? accountsByUid.get(targetUid) || null : null;

    const evaluation = evaluatePairRequest({ caller, target });
    if (!evaluation.ok) {
      res.status(evaluation.status).json({
        code: evaluation.code,
        error: evaluation.error,
      });
      return;
    }

    // Atomically link both accounts 1-to-1
    const callerSlot = evaluation.slotsByUid[caller.uid];
    const targetSlot = evaluation.slotsByUid[target!.uid];
    const prevCallerSpaceKey = getSpaceKeyForAccount(caller);
    const prevTargetSpaceKey = getSpaceKeyForAccount(target!);

    caller.pairId = evaluation.pairId;
    caller.pairedWithUid = target!.uid;
    caller.partnerSlot = callerSlot;

    target!.pairId = evaluation.pairId;
    target!.pairedWithUid = caller.uid;
    target!.partnerSlot = targetSlot;

    pairsById.set(evaluation.pairId, {
      pairId: evaluation.pairId,
      memberUids: [caller.uid, target!.uid],
      slotsByUid: evaluation.slotsByUid,
      pairedAt: evaluation.pairedAt,
    });

    // Create or merge shared pair space from any solo data the two users already created
    const pairSpace = getOrCreateCoupleSpace(evaluation.pairId);
    const soloCaller = coupleSpacesByKey.get(prevCallerSpaceKey);
    const soloTarget = coupleSpacesByKey.get(prevTargetSpaceKey);

    const mergedNotesMap = new Map<string, OverlayNote>();
    for (const n of pairSpace.notes) mergedNotesMap.set(n.id, n);
    for (const n of soloCaller?.notes || []) {
      mergedNotesMap.set(n.id, {
        ...n,
        author: n.authorUid === caller.uid ? callerSlot : n.author,
      });
    }
    for (const n of soloTarget?.notes || []) {
      mergedNotesMap.set(n.id, {
        ...n,
        author: n.authorUid === target!.uid ? targetSlot : n.author,
      });
    }

    const dedupeById = <T extends { id: string }>(...lists: Array<T[] | undefined>): T[] => {
      const map = new Map<string, T>();
      for (const list of lists) {
        for (const item of list || []) {
          map.set(item.id, item);
        }
      }
      return Array.from(map.values());
    };

    const baseWs = pairSpace.workspace ?? createEmptyWorkspacePayload();
    const callerWs = soloCaller?.workspace;
    const targetWs = soloTarget?.workspace;
    const mergedWorkspace: WorkspaceSyncPayload = {
      anniversaryDate: baseWs.anniversaryDate || callerWs?.anniversaryDate || targetWs?.anniversaryDate || '',
      tasks: dedupeById(baseWs.tasks, callerWs?.tasks, targetWs?.tasks),
      events: dedupeById(baseWs.events, callerWs?.events, targetWs?.events),
      goals: dedupeById(baseWs.goals, callerWs?.goals, targetWs?.goals),
      expenses: dedupeById(baseWs.expenses, callerWs?.expenses, targetWs?.expenses),
      studySessions: dedupeById(baseWs.studySessions, callerWs?.studySessions, targetWs?.studySessions),
      memories: dedupeById(baseWs.memories, callerWs?.memories, targetWs?.memories),
      activities: dedupeById(baseWs.activities, callerWs?.activities, targetWs?.activities).slice(0, 20),
      chat: {
        us: dedupeById(baseWs.chat.us, callerWs?.chat?.us, targetWs?.chat?.us),
        sv: dedupeById(baseWs.chat.sv, callerWs?.chat?.sv, targetWs?.chat?.sv),
        streakCount: Math.max(baseWs.chat.streakCount || 0, callerWs?.chat?.streakCount || 0, targetWs?.chat?.streakCount || 0),
        lastMomentDay: baseWs.chat.lastMomentDay || callerWs?.chat?.lastMomentDay || targetWs?.chat?.lastMomentDay || '',
      },
      scratchpad:
        baseWs.scratchpad.content
          ? baseWs.scratchpad
          : callerWs?.scratchpad?.content
            ? callerWs.scratchpad
            : targetWs?.scratchpad ?? baseWs.scratchpad,
    };

    const mergedPeriodBySlot: Partial<Record<PartnerName, PeriodCycleState>> = {
      ...(pairSpace.health.periodBySlot || {}),
    };
    const callerSoloPeriod =
      soloCaller?.health?.periodBySlot?.[caller.partnerSlot] ||
      soloCaller?.health?.periodBySlot?.Syasya ||
      soloCaller?.health?.periodBySlot?.Yousef;
    if (callerSoloPeriod) mergedPeriodBySlot[callerSlot] = callerSoloPeriod;
    const targetSoloPeriod =
      soloTarget?.health?.periodBySlot?.[target!.partnerSlot] ||
      soloTarget?.health?.periodBySlot?.Syasya ||
      soloTarget?.health?.periodBySlot?.Yousef;
    if (targetSoloPeriod) mergedPeriodBySlot[targetSlot] = targetSoloPeriod;

    const mergedGeneralBySlot: Partial<Record<PartnerName, GeneralHealthPersonalData>> = {
      ...(pairSpace.health.generalHealthBySlot || {}),
    };
    const callerSoloGeneral =
      soloCaller?.health?.generalHealthBySlot?.[caller.partnerSlot] ||
      soloCaller?.health?.generalHealthBySlot?.Syasya ||
      soloCaller?.health?.generalHealthBySlot?.Yousef;
    if (callerSoloGeneral) mergedGeneralBySlot[callerSlot] = callerSoloGeneral;
    const targetSoloGeneral =
      soloTarget?.health?.generalHealthBySlot?.[target!.partnerSlot] ||
      soloTarget?.health?.generalHealthBySlot?.Syasya ||
      soloTarget?.health?.generalHealthBySlot?.Yousef;
    if (targetSoloGeneral) mergedGeneralBySlot[targetSlot] = targetSoloGeneral;

    coupleSpacesByKey.set(evaluation.pairId, {
      ...pairSpace,
      version: pairSpace.version + 1,
      notes: Array.from(mergedNotesMap.values()).slice(-40),
      workspace: mergedWorkspace,
      health: {
        ...pairSpace.health,
        periodBySlot: mergedPeriodBySlot,
        generalHealthBySlot: mergedGeneralBySlot,
      },
      updatedAt: Date.now(),
    });

    schedulePersistCoupleDataToDisk();
    broadcastPairUpdateToUid(caller.uid);
    broadcastPairUpdateToUid(target!.uid);

    res.json({
      user: toPublicAccount(caller),
      pairStatus: buildPairStatus(caller),
    });
  });

  app.post('/api/pair/unpair', async (req: Request, res: Response) => {
    const caller = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!caller) return;

    if (!caller.pairId || !caller.pairedWithUid) {
      res.json({
        user: toPublicAccount(caller),
        pairStatus: buildPairStatus(caller),
      });
      return;
    }

    const oldPairId = caller.pairId;
    const partnerUid = caller.pairedWithUid;
    const partnerAcc = accountsByUid.get(partnerUid);

    caller.pairId = null;
    caller.pairedWithUid = null;
    if (partnerAcc && partnerAcc.pairedWithUid === caller.uid) {
      partnerAcc.pairId = null;
      partnerAcc.pairedWithUid = null;
    }
    pairsById.delete(oldPairId);
    schedulePersistCoupleDataToDisk();

    broadcastPairUpdateToUid(caller.uid);
    if (partnerAcc) {
      broadcastPairUpdateToUid(partnerAcc.uid);
    }

    res.json({
      user: toPublicAccount(caller),
      pairStatus: buildPairStatus(caller),
    });
  });

  // ---------------------------------------------------------------------------
  // YouTube & YouTube Music Search Proxy (Data API v3 + live InnerTube fallback)
  // ---------------------------------------------------------------------------
  const handleYouTubeSearchRequest = async (req: AuthenticatedRequest, res: Response) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const rawSource = typeof req.query.source === 'string' ? req.query.source : 'all';
    const sourceFilter: 'all' | 'youtube' | 'youtube-music' =
      rawSource === 'youtube' || rawSource === 'youtube-music' ? rawSource : 'all';

    if (!rawQuery || rawQuery.length > 140) {
      res.status(400).json({ error: 'Please provide a search query between 1 and 140 characters.' });
      return;
    }

    // If the user pasted a direct YouTube or YouTube Music URL / Video ID, resolve directly
    const directId = extractYouTubeVideoId(rawQuery);
    const apiKey = process.env.YOUTUBE_API_KEY?.trim() || '';

    if (directId && !apiKey) {
      try {
        const item = await resolveVideoViaOEmbed(
          directId,
          rawQuery.includes('music.youtube.com') ? 'youtube-music' : 'youtube'
        );
        if (!item) {
          res.status(404).json({
            code: 'VIDEO_UNAVAILABLE',
            error: 'This video is unavailable, private, or cannot be embedded.',
          });
          return;
        }
        res.json({
          items: [item],
          cached: false,
          sourceNote: 'Resolved directly via official YouTube oEmbed · Played through official YouTube IFrame Player.',
        });
        return;
      } catch {
        res.status(502).json({ error: 'Could not verify this YouTube URL right now.' });
        return;
      }
    }

    const cacheKey = `${sourceFilter}::${rawQuery.toLowerCase()}`;
    const cached = getCachedSearch(cacheKey);
    if (cached) {
      res.json({ items: cached.items, cached: true, sourceNote: cached.sourceNote });
      return;
    }

    if (!apiKey) {
      try {
        const ytResult = await searchYouTubeInnerTube(rawQuery, sourceFilter, 16);
        setCachedSearch(cacheKey, ytResult.items, ytResult.sourceNote);
        res.json({ items: ytResult.items, cached: false, sourceNote: ytResult.sourceNote });
        return;
      } catch (err) {
        res.status(502).json({
          error: err instanceof Error ? err.message : 'Unable to fetch YouTube Music results right now.',
        });
        return;
      }
    }

    try {
      const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
      searchUrl.searchParams.set('part', 'snippet');
      searchUrl.searchParams.set('type', 'video');
      searchUrl.searchParams.set('videoEmbeddable', 'true');
      searchUrl.searchParams.set('maxResults', '12');
      searchUrl.searchParams.set('safeSearch', 'moderate');
      searchUrl.searchParams.set('key', apiKey);

      if (sourceFilter === 'youtube-music') {
        searchUrl.searchParams.set('videoCategoryId', '10');
        searchUrl.searchParams.set('q', `${rawQuery} official audio`);
      } else if (sourceFilter === 'youtube') {
        searchUrl.searchParams.set('videoCategoryId', '10');
        searchUrl.searchParams.set('q', rawQuery);
      } else {
        searchUrl.searchParams.set('q', rawQuery);
      }

      const searchResp = await fetch(searchUrl.toString());
      if (!searchResp.ok) {
        const errBody = await searchResp.text();
        if (searchResp.status === 403 && errBody.includes('quotaExceeded')) {
          res.status(429).json({
            code: 'QUOTA_EXCEEDED',
            error: 'YouTube Data API daily quota has been reached. Try again later or paste a direct YouTube link.',
          });
          return;
        }
        res.status(searchResp.status >= 400 && searchResp.status < 500 ? searchResp.status : 502).json({
          code: 'YOUTUBE_API_ERROR',
          error: 'YouTube search returned an error. Verify YOUTUBE_API_KEY permissions for YouTube Data API v3.',
        });
        return;
      }

      const searchData = (await searchResp.json()) as {
        items?: Array<{
          id?: { videoId?: string };
          snippet?: {
            title?: string;
            channelTitle?: string;
            publishedAt?: string;
            thumbnails?: { medium?: { url?: string }; high?: { url?: string }; default?: { url?: string } };
          };
        }>;
      };

      const videoIds = (searchData.items || [])
        .map((it) => it.id?.videoId)
        .filter((id): id is string => Boolean(id && isValidYouTubeVideoId(id)));

      if (videoIds.length === 0) {
        const note = 'Official YouTube Data API v3 search returned no embeddable videos for this query.';
        setCachedSearch(cacheKey, [], note);
        res.json({ items: [], cached: false, sourceNote: note });
        return;
      }

      const detailsUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
      detailsUrl.searchParams.set('part', 'contentDetails,status,snippet');
      detailsUrl.searchParams.set('id', videoIds.join(','));
      detailsUrl.searchParams.set('key', apiKey);

      const detailsResp = await fetch(detailsUrl.toString());
      const detailsMap = new Map<
        string,
        { durationSec: number; embeddable: boolean; title?: string; channelTitle?: string; thumb?: string }
      >();

      if (detailsResp.ok) {
        const detailsData = (await detailsResp.json()) as {
          items?: Array<{
            id?: string;
            contentDetails?: { duration?: string };
            status?: { embeddable?: boolean; privacyStatus?: string };
            snippet?: {
              title?: string;
              channelTitle?: string;
              thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
            };
          }>;
        };
        for (const v of detailsData.items || []) {
          if (!v.id) continue;
          const embeddable = v.status?.embeddable !== false && v.status?.privacyStatus !== 'private';
          detailsMap.set(v.id, {
            durationSec: parseIsoDurationToSeconds(v.contentDetails?.duration),
            embeddable,
            title: v.snippet?.title,
            channelTitle: v.snippet?.channelTitle,
            thumb: v.snippet?.thumbnails?.medium?.url || v.snippet?.thumbnails?.high?.url,
          });
        }
      }

      const mapped: YouTubeSearchItem[] = [];
      for (const raw of searchData.items || []) {
        const vid = raw.id?.videoId;
        if (!vid || !isValidYouTubeVideoId(vid)) continue;
        const det = detailsMap.get(vid);
        if (det && !det.embeddable) continue;
        const title = (det?.title || raw.snippet?.title || 'Untitled').slice(0, 200);
        const channelTitle = (det?.channelTitle || raw.snippet?.channelTitle || 'YouTube').slice(0, 120);
        const thumbnail =
          det?.thumb ||
          raw.snippet?.thumbnails?.medium?.url ||
          raw.snippet?.thumbnails?.high?.url ||
          `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;

        const resolvedSource: MusicSource =
          sourceFilter === 'youtube-music' || channelTitle.endsWith(' - Topic')
            ? 'youtube-music'
            : 'youtube';

        mapped.push({
          videoId: vid,
          title,
          channelTitle,
          thumbnail,
          durationSec: det?.durationSec ?? 0,
          source: resolvedSource,
          embeddable: det ? det.embeddable : true,
          publishedAt: raw.snippet?.publishedAt,
        });
      }

      const sourceNote =
        sourceFilter === 'youtube-music'
          ? 'Music-focused results via official YouTube Data API v3 · Played via official YouTube IFrame embed.'
          : 'Official YouTube Data API v3 search · Embeddable videos only.';

      setCachedSearch(cacheKey, mapped, sourceNote);
      res.json({ items: mapped, cached: false, sourceNote });
    } catch {
      // Seamless fallback to YouTube Music InnerTube if Data API v3 fails or hits quota
      try {
        const ytResult = await searchYouTubeInnerTube(rawQuery, sourceFilter, 16);
        setCachedSearch(cacheKey, ytResult.items, ytResult.sourceNote);
        res.json({ items: ytResult.items, cached: false, sourceNote: ytResult.sourceNote });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Search request failed';
        res.status(502).json({ error: message });
      }
    }
  };

  app.get('/api/youtube/search', requireAuth, handleYouTubeSearchRequest);
  app.get('/api/music/youtube/search', requireAuth, handleYouTubeSearchRequest);

  // Direct URL / Video ID resolver (works with or without YOUTUBE_API_KEY via official oEmbed)
  app.get('/api/youtube/resolve', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const input = typeof req.query.input === 'string' ? req.query.input.trim() : '';
    const videoId = extractYouTubeVideoId(input);
    if (!videoId) {
      res.status(400).json({ error: 'Enter a valid YouTube or YouTube Music URL or 11-character video ID.' });
      return;
    }

    const source: MusicSource = input.includes('music.youtube.com') ? 'youtube-music' : 'youtube';
    const apiKey = process.env.YOUTUBE_API_KEY?.trim() || '';

    try {
      if (apiKey) {
        const detailsUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
        detailsUrl.searchParams.set('part', 'snippet,contentDetails,status');
        detailsUrl.searchParams.set('id', videoId);
        detailsUrl.searchParams.set('key', apiKey);
        const resp = await fetch(detailsUrl.toString());
        if (resp.ok) {
          const data = (await resp.json()) as {
            items?: Array<{
              snippet?: { title?: string; channelTitle?: string; thumbnails?: { medium?: { url?: string }; high?: { url?: string } } };
              contentDetails?: { duration?: string };
              status?: { embeddable?: boolean; privacyStatus?: string };
            }>;
          };
          const v = data.items?.[0];
          if (!v) {
            res.status(404).json({ code: 'VIDEO_UNAVAILABLE', error: 'Video not found or unavailable.' });
            return;
          }
          if (v.status?.embeddable === false || v.status?.privacyStatus === 'private') {
            res.status(422).json({
              code: 'EMBED_RESTRICTED',
              error: 'The uploader disabled embedding for this video on external sites.',
            });
            return;
          }
          res.json({
            item: {
              videoId,
              title: (v.snippet?.title || 'YouTube Video').slice(0, 200),
              channelTitle: (v.snippet?.channelTitle || 'YouTube').slice(0, 120),
              thumbnail:
                v.snippet?.thumbnails?.medium?.url ||
                v.snippet?.thumbnails?.high?.url ||
                `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
              durationSec: parseIsoDurationToSeconds(v.contentDetails?.duration),
              source,
              embeddable: true,
            },
          });
          return;
        }
      }

      const oembedItem = await resolveVideoViaOEmbed(videoId, source);
      if (!oembedItem) {
        res.status(422).json({
          code: 'EMBED_RESTRICTED',
          error: 'Video is unavailable, private, or cannot be embedded.',
        });
        return;
      }
      res.json({ item: oembedItem });
    } catch {
      res.status(502).json({ error: 'Unable to verify video metadata right now.' });
    }
  });

  // Server-side YouTube Data API v3 Music Home Feed (works for Guest & Google users alike)
  const HOME_MOOD_QUERIES: Record<string, string> = {
    All: 'chill indie acoustic songs lyric audio',
    Chill: 'chill relaxing music official audio',
    Acoustic: 'acoustic guitar songs official audio',
    'Lo-fi': 'lofi chill beats study music',
    Pop: 'pop hits lyric audio',
    Arabic: 'arabic chill acoustic music official',
    Indie: 'indie soft pop official audio',
    Focus: 'instrumental focus study music',
  };

  const EXPLORE_FILTER_QUERIES: Record<string, string> = {
    for_you: 'best chill pop r&b acoustic songs youtube music',
    moods: 'late night chill lofi calm atmospheric music',
    genres: 'arabic acoustic jazz indie soul electronic music',
    new_releases: 'new music releases official audio 2026',
  };

  app.get('/api/youtube/explore', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const rawFilter = typeof req.query.filter === 'string' ? req.query.filter.trim().toLowerCase() : 'for_you';
    const filter = Object.prototype.hasOwnProperty.call(EXPLORE_FILTER_QUERIES, rawFilter) ? rawFilter : 'for_you';
    const cacheKey = `explore::${filter}`;
    const hit = getCachedSearch(cacheKey);
    if (hit) {
      res.json({ items: hit.items, filter, cached: true, sourceNote: hit.sourceNote });
      return;
    }
    try {
      const queryText = EXPLORE_FILTER_QUERIES[filter];
      const ytResult = await searchYouTubeInnerTube(queryText, 'youtube-music', 18);
      setCachedSearch(cacheKey, ytResult.items, ytResult.sourceNote);
      res.json({ items: ytResult.items, filter, cached: false, sourceNote: ytResult.sourceNote });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to load Explore feed.' });
    }
  });

  app.get('/api/youtube/embed-fallback', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 120) : '';
    const artist = typeof req.query.artist === 'string' ? req.query.artist.trim().slice(0, 80) : '';
    const excludeVideoId = typeof req.query.excludeVideoId === 'string' ? req.query.excludeVideoId.trim() : '';
    if (!title) {
      res.status(400).json({ error: 'Track title is required.' });
      return;
    }
    const cacheKey = `embed_fallback::${title.toLowerCase()}::${artist.toLowerCase()}::${excludeVideoId}`;
    const hit = getCachedSearch(cacheKey);
    if (hit && hit.items.length > 0) {
      res.json({ item: hit.items[0], alternatives: hit.items.slice(0, 5), cached: true });
      return;
    }
    try {
      const searchTerms = `${title} ${artist} lyrics audio`.trim();
      const ytResult = await searchYouTubeInnerTube(searchTerms, 'youtube', 10);
      const candidates = ytResult.items
        .filter((it) => it.videoId && it.videoId !== excludeVideoId)
        .sort((a, b) => {
          const score = (item: typeof a) => {
            let s = 0;
            const t = item.title.toLowerCase();
            const ch = (item.channelTitle || '').toLowerCase();
            if (t.includes('lyric') || t.includes('audio') || t.includes('slowed') === false) s += 2;
            if (ch.includes('lyric') || ch.includes('vibes') || ch.includes('topic')) s += 2;
            if (ch.includes('vevo')) s -= 4;
            if (t.includes('official music video')) s -= 2;
            return s;
          };
          return score(b) - score(a);
        });
      if (candidates.length === 0) {
        res.status(404).json({ error: 'No embeddable alternative found.' });
        return;
      }
      setCachedSearch(cacheKey, candidates.slice(0, 5), ytResult.sourceNote);
      res.json({ item: candidates[0], alternatives: candidates.slice(0, 5), cached: false });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to find embeddable fallback.' });
    }
  });

  const weatherProxyCache = new Map<string, { data: Record<string, unknown>; expiresAt: number }>();

  app.get('/api/weather', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const rawLat = typeof req.query.lat === 'string' ? Number(req.query.lat) : NaN;
    const rawLng = typeof req.query.lng === 'string' ? Number(req.query.lng) : NaN;
    const rawCity = typeof req.query.city === 'string' ? req.query.city.trim().slice(0, 80) : '';

    let lat = Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90 ? rawLat : NaN;
    let lng = Number.isFinite(rawLng) && rawLng >= -180 && rawLng <= 180 ? rawLng : NaN;
    let cityLabel = rawCity;
    let countryLabel = '';

    try {
      if ((Number.isNaN(lat) || Number.isNaN(lng)) && rawCity) {
        const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(rawCity)}&count=1&language=en&format=json`;
        const geoResp = await fetch(geoUrl);
        if (geoResp.ok) {
          const geoData = (await geoResp.json()) as {
            results?: Array<{ name?: string; country?: string; latitude?: number; longitude?: number }>;
          };
          const first = geoData.results?.[0];
          if (first && typeof first.latitude === 'number' && typeof first.longitude === 'number') {
            lat = first.latitude;
            lng = first.longitude;
            cityLabel = first.name || rawCity;
            countryLabel = first.country || '';
          }
        }
      }

      if (Number.isNaN(lat) || Number.isNaN(lng)) {
        res.status(400).json({ error: 'Provide valid latitude/longitude or city name.' });
        return;
      }

      const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}`;
      const cached = weatherProxyCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.json({ ...cached.data, cached: true });
        return;
      }

      const meteoUrl =
        `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat.toFixed(4))}` +
        `&longitude=${encodeURIComponent(lng.toFixed(4))}` +
        `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m` +
        `&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`;

      const [meteoResp, reverseResp] = await Promise.all([
        fetch(meteoUrl),
        !cityLabel
          ? fetch(
              `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat.toFixed(4))}&longitude=${encodeURIComponent(lng.toFixed(4))}&localityLanguage=en`
            ).catch(() => null)
          : Promise.resolve(null),
      ]);

      if (!meteoResp.ok) {
        res.status(502).json({ error: 'Weather service temporarily unavailable.' });
        return;
      }

      const meteo = (await meteoResp.json()) as {
        timezone?: string;
        current?: {
          temperature_2m?: number;
          apparent_temperature?: number;
          relative_humidity_2m?: number;
          wind_speed_10m?: number;
          weather_code?: number;
          is_day?: number;
        };
        daily?: {
          temperature_2m_max?: number[];
          temperature_2m_min?: number[];
        };
      };

      if (reverseResp && reverseResp.ok) {
        const rev = (await reverseResp.json().catch(() => ({}))) as {
          city?: string;
          locality?: string;
          principalSubdivision?: string;
          countryName?: string;
        };
        cityLabel = rev.city || rev.locality || rev.principalSubdivision || 'Your Location';
        countryLabel = rev.countryName || '';
      }

      const snapshot = {
        locationName: cityLabel || 'Your Location',
        country: countryLabel || undefined,
        latitude: Number(lat.toFixed(4)),
        longitude: Number(lng.toFixed(4)),
        temperatureC: Math.round(Number(meteo.current?.temperature_2m ?? 22)),
        apparentTempC: Math.round(Number(meteo.current?.apparent_temperature ?? meteo.current?.temperature_2m ?? 22)),
        humidity: Math.round(Number(meteo.current?.relative_humidity_2m ?? 50)),
        windKmh: Math.round(Number(meteo.current?.wind_speed_10m ?? 6)),
        weatherCode: Number(meteo.current?.weather_code ?? 0),
        isDay: Number(meteo.current?.is_day ?? 1) === 1,
        highC:
          typeof meteo.daily?.temperature_2m_max?.[0] === 'number'
            ? Math.round(meteo.daily.temperature_2m_max[0])
            : undefined,
        lowC:
          typeof meteo.daily?.temperature_2m_min?.[0] === 'number'
            ? Math.round(meteo.daily.temperature_2m_min[0])
            : undefined,
        timezone: meteo.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        fetchedAt: Date.now(),
      };

      weatherProxyCache.set(cacheKey, { data: snapshot, expiresAt: Date.now() + 5 * 60_000 });
      res.json(snapshot);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to fetch local weather.' });
    }
  });

  app.get('/api/youtube/home', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const rawMood = typeof req.query.mood === 'string' ? req.query.mood.trim() : 'All';
    const mood = rawMood === 'All' || Object.prototype.hasOwnProperty.call(HOME_MOOD_QUERIES, rawMood)
      ? rawMood
      : 'All';
    const cacheKey = `home::${mood.toLowerCase()}`;
    const hit = getCachedSearch(cacheKey);
    if (hit) {
      res.json({ items: hit.items, cached: true, sourceNote: hit.sourceNote });
      return;
    }

    const apiKey = process.env.YOUTUBE_API_KEY?.trim() || '';
    if (!apiKey) {
      try {
        const queryText = HOME_MOOD_QUERIES[mood] || HOME_MOOD_QUERIES.All;
        const ytResult = await searchYouTubeInnerTube(queryText, 'youtube-music', 18);
        setCachedSearch(cacheKey, ytResult.items, ytResult.sourceNote);
        res.json({ items: ytResult.items, cached: false, sourceNote: ytResult.sourceNote });
        return;
      } catch (err) {
        res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to load YouTube Music Home.' });
        return;
      }
    }

    try {
      if (mood === 'All') {
        const popUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
        popUrl.searchParams.set('part', 'snippet,contentDetails,status');
        popUrl.searchParams.set('chart', 'mostPopular');
        popUrl.searchParams.set('videoCategoryId', '10');
        popUrl.searchParams.set('maxResults', '16');
        popUrl.searchParams.set('key', apiKey);

        const popResp = await fetch(popUrl.toString());
        if (popResp.ok) {
          const popData = (await popResp.json()) as {
            items?: Array<{
              id?: string;
              snippet?: {
                title?: string;
                channelTitle?: string;
                thumbnails?: { medium?: { url?: string }; high?: { url?: string } };
                publishedAt?: string;
              };
              contentDetails?: { duration?: string };
              status?: { embeddable?: boolean; privacyStatus?: string };
            }>;
          };
          const mapped: YouTubeSearchItem[] = [];
          for (const v of popData.items || []) {
            if (!v.id || !isValidYouTubeVideoId(v.id)) continue;
            if (v.status?.embeddable === false || v.status?.privacyStatus === 'private') continue;
            mapped.push({
              videoId: v.id,
              title: (v.snippet?.title || 'YouTube Track').slice(0, 200),
              channelTitle: (v.snippet?.channelTitle || 'YouTube').slice(0, 120),
              thumbnail:
                v.snippet?.thumbnails?.medium?.url ||
                v.snippet?.thumbnails?.high?.url ||
                `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
              durationSec: parseIsoDurationToSeconds(v.contentDetails?.duration),
              source: 'youtube-music',
              embeddable: true,
              publishedAt: v.snippet?.publishedAt,
            });
          }
          if (mapped.length > 0) {
            const sourceNote = 'Popular Music via official YouTube Data API v3 · Embeddable tracks only.';
            setCachedSearch(cacheKey, mapped, sourceNote);
            res.json({ items: mapped, cached: false, sourceNote });
            return;
          }
        } else if (popResp.status === 403 || popResp.status === 429) {
          res.status(429).json({
            code: 'QUOTA_EXCEEDED',
            error: 'YouTube Data API v3 key quota exceeded or YouTube Data API v3 is not enabled on this key.',
          });
          return;
        }
      }

      const queryText = HOME_MOOD_QUERIES[mood] || 'popular music official audio';
      const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
      searchUrl.searchParams.set('part', 'snippet');
      searchUrl.searchParams.set('type', 'video');
      searchUrl.searchParams.set('videoCategoryId', '10');
      searchUrl.searchParams.set('videoEmbeddable', 'true');
      searchUrl.searchParams.set('maxResults', '16');
      searchUrl.searchParams.set('q', queryText);
      searchUrl.searchParams.set('key', apiKey);

      const sResp = await fetch(searchUrl.toString());
      if (!sResp.ok) {
        if (sResp.status === 403 || sResp.status === 429) {
          res.status(429).json({
            code: 'QUOTA_EXCEEDED',
            error: 'YouTube Data API v3 quota reached or API disabled on the configured key.',
          });
          return;
        }
        res.status(502).json({ error: `YouTube Data API error (${sResp.status}).` });
        return;
      }

      const sData = (await sResp.json()) as {
        items?: Array<{
          id?: { videoId?: string };
          snippet?: {
            title?: string;
            channelTitle?: string;
            thumbnails?: { medium?: { url?: string }; high?: { url?: string } };
            publishedAt?: string;
          };
        }>;
      };
      const rawItems = (sData.items || []).filter((it) => it.id?.videoId && isValidYouTubeVideoId(it.id.videoId));
      const ids = rawItems.map((it) => it.id!.videoId!).slice(0, 16);

      const detailsById = new Map<string, { durationSec: number; embeddable: boolean }>();
      if (ids.length > 0) {
        const dUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
        dUrl.searchParams.set('part', 'contentDetails,status');
        dUrl.searchParams.set('id', ids.join(','));
        dUrl.searchParams.set('key', apiKey);
        const dResp = await fetch(dUrl.toString());
        if (dResp.ok) {
          const dData = (await dResp.json()) as {
            items?: Array<{
              id?: string;
              contentDetails?: { duration?: string };
              status?: { embeddable?: boolean; privacyStatus?: string };
            }>;
          };
          for (const v of dData.items || []) {
            if (!v.id) continue;
            detailsById.set(v.id, {
              durationSec: parseIsoDurationToSeconds(v.contentDetails?.duration),
              embeddable: v.status?.embeddable !== false && v.status?.privacyStatus !== 'private',
            });
          }
        }
      }

      const mapped: YouTubeSearchItem[] = [];
      for (const raw of rawItems) {
        const vid = raw.id!.videoId!;
        const det = detailsById.get(vid);
        if (det && !det.embeddable) continue;
        mapped.push({
          videoId: vid,
          title: (raw.snippet?.title || 'YouTube Track').slice(0, 200),
          channelTitle: (raw.snippet?.channelTitle || 'YouTube').slice(0, 120),
          thumbnail:
            raw.snippet?.thumbnails?.medium?.url ||
            raw.snippet?.thumbnails?.high?.url ||
            `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
          durationSec: det?.durationSec ?? 0,
          source: 'youtube-music',
          embeddable: true,
          publishedAt: raw.snippet?.publishedAt,
        });
      }

      const sourceNote = `${mood} Mix via official YouTube Data API v3 · Embeddable tracks only.`;
      setCachedSearch(cacheKey, mapped, sourceNote);
      res.json({ items: mapped, cached: false, sourceNote });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to load Music Home.' });
    }
  });

  // Server-side Public YouTube / YouTube Music Playlist Loader (Data API v3 + InnerTube)
  app.get('/api/youtube/playlist', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const playlistId = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    const pageToken = typeof req.query.pageToken === 'string' ? req.query.pageToken.trim() : '';
    if (!/^[a-zA-Z0-9_-]{10,64}$/.test(playlistId)) {
      res.status(400).json({ error: 'Invalid YouTube playlist ID.' });
      return;
    }
    const apiKey = process.env.YOUTUBE_API_KEY?.trim() || '';
    if (!apiKey) {
      try {
        const parsed = await fetchYouTubePlaylistInnerTube(playlistId, 40);
        if (parsed.tracks.length === 0) {
          res.status(404).json({
            error: 'No public tracks found in this playlist. Make sure it is Public or Unlisted on YouTube.',
          });
          return;
        }
        res.json({
          playlist: {
            id: parsed.id,
            title: parsed.title,
            description: parsed.description,
            channelTitle: parsed.channelTitle,
            thumbnail: parsed.thumbnail,
            itemCount: parsed.tracks.length,
          },
          tracks: parsed.tracks,
          skippedCount: 0,
          nextPageToken: null,
        });
        return;
      } catch (err) {
        res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to load YouTube playlist.' });
        return;
      }
    }

    try {
      let playlistMeta: {
        id: string;
        title: string;
        description: string;
        channelTitle: string;
        thumbnail: string;
        itemCount: number;
      } | null = null;

      if (!pageToken) {
        const metaUrl = new URL('https://www.googleapis.com/youtube/v3/playlists');
        metaUrl.searchParams.set('part', 'snippet,contentDetails');
        metaUrl.searchParams.set('id', playlistId);
        metaUrl.searchParams.set('key', apiKey);
        const metaResp = await fetch(metaUrl.toString());
        if (metaResp.ok) {
          const metaData = (await metaResp.json()) as {
            items?: Array<{
              id?: string;
              snippet?: {
                title?: string;
                description?: string;
                channelTitle?: string;
                thumbnails?: { medium?: { url?: string }; high?: { url?: string } };
              };
              contentDetails?: { itemCount?: number };
            }>;
          };
          const pl = metaData.items?.[0];
          if (pl) {
            playlistMeta = {
              id: playlistId,
              title: (pl.snippet?.title || 'YouTube Playlist').slice(0, 140),
              description: (pl.snippet?.description || '').slice(0, 260),
              channelTitle: (pl.snippet?.channelTitle || 'YouTube').slice(0, 100),
              thumbnail:
                pl.snippet?.thumbnails?.medium?.url || pl.snippet?.thumbnails?.high?.url || '',
              itemCount: Number(pl.contentDetails?.itemCount || 0),
            };
          }
        }
      }

      const itemsUrl = new URL('https://www.googleapis.com/youtube/v3/playlistItems');
      itemsUrl.searchParams.set('part', 'snippet,contentDetails');
      itemsUrl.searchParams.set('playlistId', playlistId);
      itemsUrl.searchParams.set('maxResults', '25');
      if (pageToken) itemsUrl.searchParams.set('pageToken', pageToken);
      itemsUrl.searchParams.set('key', apiKey);

      const itemsResp = await fetch(itemsUrl.toString());
      if (!itemsResp.ok) {
        if (itemsResp.status === 404) {
          res.status(404).json({
            error: 'Playlist not found or set to private. Make the playlist Public/Unlisted or connect your YouTube Library.',
          });
          return;
        }
        if (itemsResp.status === 403 || itemsResp.status === 429) {
          res.status(429).json({
            code: 'QUOTA_EXCEEDED',
            error: 'YouTube Data API v3 quota reached or access denied for this playlist.',
          });
          return;
        }
        res.status(502).json({ error: `Could not load playlist (${itemsResp.status}).` });
        return;
      }

      const itemsData = (await itemsResp.json()) as {
        nextPageToken?: string;
        items?: Array<{
          snippet?: {
            title?: string;
            videoOwnerChannelTitle?: string;
            channelTitle?: string;
            thumbnails?: { medium?: { url?: string }; high?: { url?: string } };
          };
          contentDetails?: { videoId?: string };
        }>;
      };

      const rawList = itemsData.items || [];
      const validIds = rawList
        .map((it) => it.contentDetails?.videoId || '')
        .filter((id) => isValidYouTubeVideoId(id));

      const detailsById = new Map<string, { durationSec: number; embeddable: boolean }>();
      if (validIds.length > 0) {
        const vUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
        vUrl.searchParams.set('part', 'contentDetails,status');
        vUrl.searchParams.set('id', validIds.join(','));
        vUrl.searchParams.set('key', apiKey);
        const vResp = await fetch(vUrl.toString());
        if (vResp.ok) {
          const vData = (await vResp.json()) as {
            items?: Array<{
              id?: string;
              contentDetails?: { duration?: string };
              status?: { embeddable?: boolean; privacyStatus?: string };
            }>;
          };
          for (const v of vData.items || []) {
            if (!v.id) continue;
            detailsById.set(v.id, {
              durationSec: parseIsoDurationToSeconds(v.contentDetails?.duration),
              embeddable: v.status?.embeddable !== false && v.status?.privacyStatus !== 'private',
            });
          }
        }
      }

      const tracks: YouTubeSearchItem[] = [];
      let skippedCount = 0;
      for (const item of rawList) {
        const vid = item.contentDetails?.videoId || '';
        const title = item.snippet?.title || '';
        if (!isValidYouTubeVideoId(vid) || title === 'Deleted video' || title === 'Private video') {
          skippedCount += 1;
          continue;
        }
        const det = detailsById.get(vid);
        if (det && !det.embeddable) {
          skippedCount += 1;
          continue;
        }
        tracks.push({
          videoId: vid,
          title: (title || 'YouTube Track').slice(0, 200),
          channelTitle: (item.snippet?.videoOwnerChannelTitle || item.snippet?.channelTitle || 'YouTube').slice(0, 120),
          thumbnail:
            item.snippet?.thumbnails?.medium?.url ||
            item.snippet?.thumbnails?.high?.url ||
            `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
          durationSec: det?.durationSec ?? 0,
          source: 'youtube-music',
          embeddable: true,
        });
      }

      res.json({
        playlist: playlistMeta,
        items: tracks,
        nextPageToken: itemsData.nextPageToken || null,
        skippedCount,
      });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to load playlist right now.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Authenticated Music Room Management REST API
  // ---------------------------------------------------------------------------
  app.get('/api/music/rooms', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const myRooms = Array.from(roomsById.values())
      .filter((room) => room.memberIds.includes(user.uid))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((room) => sanitizeRoomForClient(room));
    res.json({ serverNow: Date.now(), rooms: myRooms });
  });

  app.post('/api/music/rooms', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const roomId =
      typeof req.body?.roomId === 'string' && /^[a-zA-Z0-9_-]{3,128}$/.test(req.body.roomId)
        ? req.body.roomId
        : `rm_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const joinCode =
      typeof req.body?.joinCode === 'string' && /^[A-Z0-9]{6,12}$/.test(req.body.joinCode)
        ? req.body.joinCode
        : generateJoinCode(6);
    const name = rawName ? rawName.slice(0, 80) : 'Shared Music Room';
    const now = Date.now();

    const room: AuthoritativeMusicRoom = {
      roomId,
      name,
      type: 'music',
      joinCode,
      ownerId: user.uid,
      memberIds: [user.uid],
      playback: createInitialPlayback(roomId, user.uid, now),
      queue: [],
      members: {},
      processedCommandIds: [],
      createdAt: now,
      updatedAt: now,
    };
    ensureMemberInRoomPresence(room, user, true);
    roomsById.set(roomId, room);
    roomIdByJoinCode.set(joinCode, roomId);
    schedulePersistRoomsToDisk();
    res.status(201).json({ serverNow: now, room: sanitizeRoomForClient(room) });
  });

  app.post('/api/music/rooms/join', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const code = typeof req.body?.joinCode === 'string' ? req.body.joinCode.trim().toUpperCase() : '';
    const roomIdParam = typeof req.body?.roomId === 'string' ? req.body.roomId.trim() : '';

    const resolvedId = code ? roomIdByJoinCode.get(code) : roomIdParam;
    if (!resolvedId) {
      res.status(404).json({ error: 'Room code not found on live sync server.' });
      return;
    }
    const room = roomsById.get(resolvedId);
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }

    if (!room.memberIds.includes(user.uid)) {
      if (room.memberIds.length >= 20) {
        res.status(409).json({ error: 'Room has reached the 20-member limit.' });
        return;
      }
      room.memberIds.push(user.uid);
    }
    ensureMemberInRoomPresence(room, user, true);
    room.updatedAt = Date.now();
    schedulePersistRoomsToDisk();
    broadcastRoomState(room.roomId, 'MEMBER_PRESENCE');
    res.json({ serverNow: Date.now(), room: sanitizeRoomForClient(room) });
  });

  app.get('/api/music/rooms/:roomId', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const room = roomsById.get(req.params.roomId);
    if (!room) {
      res.status(404).json({ error: 'Room not active on sync server.' });
      return;
    }
    if (!room.memberIds.includes(user.uid)) {
      res.status(403).json({ error: 'You are not a member of this room.' });
      return;
    }
    res.json({ serverNow: Date.now(), room: sanitizeRoomForClient(room) });
  });

  // ---------------------------------------------------------------------------
  // Server-Side Gemini Deep-Thinking Couple Planner (gemini-4-hydrogen, HIGH)
  // ---------------------------------------------------------------------------
  app.post('/api/think', async (req: Request, res: Response) => {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const contextSection = typeof req.body?.section === 'string' ? req.body.section.slice(0, 40) : 'general';
    const spaceSummary = typeof req.body?.summary === 'string' ? req.body.summary.slice(0, 3000) : '';

    if (!query || query.length > 1500) {
      res.status(400).json({ error: 'Please enter a planning question (1–1500 characters).' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in server secrets.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const systemInstruction = [
        'You are the calm, thoughtful shared-life planner inside a couple’s private shared space.',
        'Reason deeply about their schedules, budget, savings goals, long-distance rhythm, study focus, and date ideas.',
        'Keep your answer warm, structured, concise (under 280 words), and practical.',
        'Return valid JSON matching this shape: { "summary": string, "planSteps": string[], "suggestedTasks": Array<{ "title": string, "assignee": "Syasya" | "Yousef" | "Both", "dueTime": string }>, "suggestedEvent": { "title": string, "time": string, "category": "date" | "bill" | "study" | "plan" } | null }.',
      ].join(' ');

      const prompt = [
        `Active section: ${contextSection}`,
        spaceSummary ? `Current shared space snapshot:\n${spaceSummary}` : '',
        `Question from the couple:\n${query}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.HIGH,
          },
        },
      });

      const rawText = response.text?.trim() || '';
      if (!rawText) {
        res.status(502).json({ error: 'Planner returned an empty response.' });
        return;
      }

      try {
        const parsed = JSON.parse(rawText);
        res.json({ result: parsed, model: 'gemini-4-hydrogen', thinkingLevel: 'HIGH' });
      } catch {
        res.json({
          result: {
            summary: rawText,
            planSteps: [],
            suggestedTasks: [],
            suggestedEvent: null,
          },
          model: 'gemini-4-hydrogen',
          thinkingLevel: 'HIGH',
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Deep thinking request failed';
      res.status(500).json({ error: message });
    }
  });

  // ---------------------------------------------------------------------------
  // Authoritative Couple Space Endpoints (Authenticated + Per-Pair Isolated)
  // ---------------------------------------------------------------------------
  app.get('/api/couple/state', async (req, res) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const spaceKey = getSpaceKeyForAccount(account);
    const space = getOrCreateCoupleSpace(spaceKey);
    res.json({
      snapshot: sanitizeCoupleSnapshotForViewer(space, account),
      partner: account.partnerSlot,
      lockedByAccount: true,
      user: toPublicAccount(account),
      pairStatus: buildPairStatus(account),
      serverNow: Date.now(),
    });
  });

  // Per-account / per-pair Workspace Sync (Tasks, Calendar, Money, Memories, Study, Chat, Scratchpad)
  app.put('/api/couple/workspace', async (req, res) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const spaceKey = getSpaceKeyForAccount(account);
    const currentSpace = getOrCreateCoupleSpace(spaceKey);

    const body = (req.body || {}) as { workspace?: Partial<WorkspaceSyncPayload> };
    if (!body.workspace || typeof body.workspace !== 'object') {
      res.status(400).json({ error: 'Valid workspace payload is required.' });
      return;
    }

    const base = createEmptyWorkspacePayload();
    const raw = body.workspace;
    const sanitizedWorkspace: WorkspaceSyncPayload = {
      anniversaryDate: typeof raw.anniversaryDate === 'string' ? raw.anniversaryDate.slice(0, 20) : '',
      tasks: Array.isArray(raw.tasks) ? raw.tasks.slice(0, 300) : base.tasks,
      events: Array.isArray(raw.events) ? raw.events.slice(0, 300) : base.events,
      goals: Array.isArray(raw.goals) ? raw.goals.slice(0, 100) : base.goals,
      expenses: Array.isArray(raw.expenses) ? raw.expenses.slice(0, 500) : base.expenses,
      studySessions: Array.isArray(raw.studySessions) ? raw.studySessions.slice(0, 300) : base.studySessions,
      memories: Array.isArray(raw.memories) ? raw.memories.slice(0, 150) : base.memories,
      activities: Array.isArray(raw.activities) ? raw.activities.slice(0, 30) : base.activities,
      chat:
        raw.chat && typeof raw.chat === 'object'
          ? {
              us: Array.isArray(raw.chat.us) ? raw.chat.us.slice(-300) : [],
              sv: Array.isArray(raw.chat.sv) ? raw.chat.sv.slice(-300) : [],
              streakCount: typeof raw.chat.streakCount === 'number' ? Math.max(0, raw.chat.streakCount) : 0,
              lastMomentDay: typeof raw.chat.lastMomentDay === 'string' ? raw.chat.lastMomentDay.slice(0, 20) : '',
            }
          : base.chat,
      scratchpad:
        raw.scratchpad && typeof raw.scratchpad.content === 'string'
          ? {
              content: raw.scratchpad.content.slice(0, 500),
              updatedBy: raw.scratchpad.updatedBy === 'Yousef' ? 'Yousef' : 'Syasya',
              updatedAt: typeof raw.scratchpad.updatedAt === 'number' ? raw.scratchpad.updatedAt : Date.now(),
            }
          : base.scratchpad,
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
          : base.prayers,
    };

    const now = Date.now();
    const nextSpace: CoupleSpaceSyncSnapshot = {
      ...currentSpace,
      version: currentSpace.version + 1,
      workspace: sanitizedWorkspace,
      updatedAt: now,
    };
    coupleSpacesByKey.set(spaceKey, nextSpace);
    schedulePersistCoupleDataToDisk();

    broadcastCoupleEvent(spaceKey, {
      type: 'COUPLE_WORKSPACE_SYNC',
      workspace: sanitizedWorkspace,
      version: nextSpace.version,
    });

    res.json({ workspace: sanitizedWorkspace, version: nextSpace.version });
  });

  app.post('/api/couple/prayers/remind', async (req, res) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const spaceKey = getSpaceKeyForAccount(account);
    const currentSpace = getOrCreateCoupleSpace(spaceKey);
    const body = (req.body || {}) as { headline?: string; detail?: string };
    const headline = String(body.headline || `${account.displayName} sent a prayer reminder`).trim().slice(0, 140);
    const detail = String(body.detail || 'Time for prayer — may it bring you peace.').trim().slice(0, 220);

    const notification = createCoupleNotification({
      category: 'prayer',
      actor: account.partnerSlot,
      headline,
      detail,
    });
    const nextNotifications = mergeNotificationLists(currentSpace.notifications, [notification]);
    const nextSpace: CoupleSpaceSyncSnapshot = {
      ...currentSpace,
      version: currentSpace.version + 1,
      notifications: nextNotifications,
      updatedAt: Date.now(),
    };
    coupleSpacesByKey.set(spaceKey, nextSpace);
    schedulePersistCoupleDataToDisk();

    broadcastCoupleEvent(spaceKey, {
      type: 'COUPLE_NOTIFICATION',
      notification,
      notifications: nextNotifications,
      version: nextSpace.version,
    });

    res.json({ notification, notifications: nextNotifications });
  });

  const ALLOWED_LIVE_EVENTS = new Set([
    'HEARTBEAT_NUDGE',
    'CINEMA_REACTION',
    'DOODLE_EVENT',
    'WHEEL_SPIN',
  ]);

  app.post('/api/couple/live-event', async (req, res) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const body = (req.body || {}) as { eventType?: string; payload?: Record<string, unknown> };
    const eventType = typeof body.eventType === 'string' ? body.eventType.trim() : '';
    if (!ALLOWED_LIVE_EVENTS.has(eventType)) {
      res.status(400).json({ error: 'Unsupported live event type.' });
      return;
    }
    const payload =
      body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload)
        ? body.payload
        : {};
    const spaceKey = getSpaceKeyForAccount(account);
    const message = {
      type: 'COUPLE_LIVE_EVENT',
      eventType,
      actor: account.partnerSlot,
      actorName: account.displayName,
      payload,
      sentAt: Date.now(),
    };
    broadcastCoupleEvent(spaceKey, message);
    res.json({ ok: true, event: message });
  });

  app.post('/api/couple/notes', async (req, res) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const partner = account.partnerSlot;
    const spaceKey = getSpaceKeyForAccount(account);
    const currentSpace = getOrCreateCoupleSpace(spaceKey);

    const body = (req.body || {}) as Partial<OverlayNote>;
    const now = Date.now();
    const theme: OverlayNoteThemeId =
      body.theme && OVERLAY_NOTE_THEMES.some((t) => t.id === body.theme)
        ? body.theme
        : partner === 'Yousef'
          ? 'cactus'
          : 'strawberry';
    const size = clampNoteSize(Number(body.width ?? 340), Number(body.height ?? 365));
    const pos = clampNotePosition(Number(body.x ?? 980), Number(body.y ?? 164), size.width, size.height);
    const id =
      typeof body.id === 'string' && /^[a-zA-Z0-9_-]{4,80}$/.test(body.id)
        ? body.id
        : `onote_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const noteStyle =
      body.noteStyle === 'glass' || body.noteStyle === 'sticky' || body.noteStyle === 'stationery'
        ? body.noteStyle
        : 'stationery';
    const cardColor =
      typeof body.cardColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.cardColor.trim())
        ? body.cardColor.trim().toLowerCase()
        : '';
    const textColor =
      typeof body.textColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.textColor.trim())
        ? body.textColor.trim().toLowerCase()
        : '';
    const maxZ = currentSpace.notes.reduce((m, n) => Math.max(m, n.zIndex), 10);
    const created: OverlayNote = {
      id,
      author: partner,
      authorUid: account.uid, // Cryptographically tied to verified caller account
      theme,
      noteStyle,
      cardColor,
      textColor,
      text: typeof body.text === 'string' ? body.text.replace(/\r\n/g, '\n').slice(0, OVERLAY_NOTE_MAX_TEXT) : '',
      media: sanitizeIncomingMediaList(body.media),
      x: pos.x,
      y: pos.y,
      width: size.width,
      height: size.height,
      zIndex: typeof body.zIndex === 'number' && Number.isFinite(body.zIndex) ? body.zIndex : maxZ + 1,
      visibilityByPartner: {
        Syasya: 'visible',
        Yousef: 'visible',
      },
      createdAt: now,
      updatedAt: now,
    };

    const deduped = currentSpace.notes.filter((n) => n.id !== created.id);
    const emoji = partner === 'Syasya' ? '🍓' : '🌵';
    const actorLabel = account.displayName || partner;
    const notif = createCoupleNotification({
      category: 'note',
      actor: partner,
      headline: `${emoji} ${actorLabel} left a new floating note`,
      detail: created.text.trim() ? created.text.trim().slice(0, 90) : 'Tap to read on your screen',
      now,
    });

    const nextSpace: CoupleSpaceSyncSnapshot = {
      ...currentSpace,
      version: currentSpace.version + 1,
      notes: [...deduped, created].slice(-40),
      notifications: [notif, ...currentSpace.notifications].slice(0, MAX_COUPLE_NOTIFICATIONS),
      updatedAt: now,
    };
    coupleSpacesByKey.set(spaceKey, nextSpace);
    schedulePersistCoupleDataToDisk();

    broadcastCoupleEvent(spaceKey, {
      type: 'COUPLE_NOTES_SYNC',
      notes: nextSpace.notes,
      version: nextSpace.version,
    });
    broadcastCoupleEvent(spaceKey, {
      type: 'COUPLE_NOTIFICATION',
      notification: notif,
      notifications: nextSpace.notifications,
      version: nextSpace.version,
    });

    res.status(201).json({
      note: created,
      notes: nextSpace.notes,
      notification: notif,
      version: nextSpace.version,
    });
  });

  // Author-only content edit (text, stationery theme, media attachments)
  app.patch('/api/couple/notes/:noteId', async (req, res) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const partner = account.partnerSlot;
    const spaceKey = getSpaceKeyForAccount(account);
    const currentSpace = getOrCreateCoupleSpace(spaceKey);

    const noteId = String(req.params.noteId || '').trim();
    const existing = currentSpace.notes.find((n) => n.id === noteId);
    if (!existing) {
      res.status(404).json({ error: 'Note not found.' });
      return;
    }
    if (!canEditOverlayNote(existing, partner, account.uid)) {
      res.status(403).json({ error: `Only ${existing.author} can edit this note.` });
      return;
    }

    const body = (req.body || {}) as Partial<
      Pick<OverlayNote, 'text' | 'theme' | 'media' | 'noteStyle' | 'cardColor' | 'textColor'>
    >;
    const patch: Partial<
      Pick<OverlayNote, 'text' | 'theme' | 'media' | 'noteStyle' | 'cardColor' | 'textColor'>
    > = {};
    if (typeof body.text === 'string') patch.text = body.text;
    if (typeof body.theme === 'string') patch.theme = body.theme as OverlayNoteThemeId;
    if (body.noteStyle === 'stationery' || body.noteStyle === 'glass' || body.noteStyle === 'sticky') {
      patch.noteStyle = body.noteStyle;
    }
    if (typeof body.cardColor === 'string') {
      if (body.cardColor === '' || /^#[0-9a-fA-F]{6}$/.test(body.cardColor.trim())) {
        patch.cardColor = body.cardColor === '' ? '' : body.cardColor.trim().toLowerCase();
      }
    }
    if (typeof body.textColor === 'string') {
      if (body.textColor === '' || /^#[0-9a-fA-F]{6}$/.test(body.textColor.trim())) {
        patch.textColor = body.textColor === '' ? '' : body.textColor.trim().toLowerCase();
      }
    }
    if (Array.isArray(body.media)) patch.media = sanitizeIncomingMediaList(body.media);

    const now = Date.now();
    const applied = applyOverlayNoteEdit(existing, existing.author, patch, now);
    if (!applied.allowed) {
      res.status(403).json({ error: `Only ${existing.author} can edit this note.` });
      return;
    }

    const nextSpace: CoupleSpaceSyncSnapshot = {
      ...currentSpace,
      version: currentSpace.version + 1,
      notes: currentSpace.notes.map((n) => (n.id === noteId ? applied.updated : n)),
      updatedAt: now,
    };
    coupleSpacesByKey.set(spaceKey, nextSpace);
    schedulePersistCoupleDataToDisk();

    broadcastCoupleEvent(spaceKey, {
      type: 'COUPLE_NOTES_SYNC',
      notes: nextSpace.notes,
      version: nextSpace.version,
    });

    res.json({ note: applied.updated, notes: nextSpace.notes, version: nextSpace.version });
  });

  // Partner-specific state (move, resize, bringToFront, mark read / save for later / restore)
  // Explicitly allowed for BOTH author and recipient in the same pair, and NEVER modifies author content!
  app.patch('/api/couple/notes/:noteId/partner-state', async (req, res) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const partner = account.partnerSlot;
    const spaceKey = getSpaceKeyForAccount(account);
    const currentSpace = getOrCreateCoupleSpace(spaceKey);

    const noteId = String(req.params.noteId || '').trim();
    const existing = currentSpace.notes.find((n) => n.id === noteId);
    if (!existing) {
      res.status(404).json({ error: 'Note not found.' });
      return;
    }

    const body = (req.body || {}) as {
      visibility?: OverlayNoteVisibility;
      x?: number;
      y?: number;
      width?: number;
      height?: number;
      zIndex?: number;
    };

    let updated = existing;
    if (body.visibility === 'visible' || body.visibility === 'read' || body.visibility === 'saved') {
      updated = setOverlayNoteVisibility(updated, partner, body.visibility);
    }
    if (
      typeof body.x === 'number' ||
      typeof body.y === 'number' ||
      typeof body.width === 'number' ||
      typeof body.height === 'number' ||
      typeof body.zIndex === 'number'
    ) {
      updated = setOverlayNoteLayoutForPartner(updated, partner, {
        x: body.x,
        y: body.y,
        width: body.width,
        height: body.height,
        zIndex: body.zIndex,
      });
    }

    const nextSpace: CoupleSpaceSyncSnapshot = {
      ...currentSpace,
      version: currentSpace.version + 1,
      notes: currentSpace.notes.map((n) => (n.id === noteId ? updated : n)),
      updatedAt: Date.now(),
    };
    coupleSpacesByKey.set(spaceKey, nextSpace);
    schedulePersistCoupleDataToDisk();

    broadcastCoupleEvent(spaceKey, {
      type: 'COUPLE_NOTES_SYNC',
      notes: nextSpace.notes,
      version: nextSpace.version,
    });

    res.json({ note: updated, notes: nextSpace.notes, version: nextSpace.version });
  });

  // Author-only delete
  app.delete('/api/couple/notes/:noteId', async (req, res) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const partner = account.partnerSlot;
    const spaceKey = getSpaceKeyForAccount(account);
    const currentSpace = getOrCreateCoupleSpace(spaceKey);

    const noteId = String(req.params.noteId || '').trim();
    const existing = currentSpace.notes.find((n) => n.id === noteId);
    if (!existing) {
      res.status(404).json({ error: 'Note not found.' });
      return;
    }
    if (!canEditOverlayNote(existing, partner, account.uid)) {
      res.status(403).json({ error: `Only ${existing.author} can delete this note.` });
      return;
    }

    const nextSpace: CoupleSpaceSyncSnapshot = {
      ...currentSpace,
      version: currentSpace.version + 1,
      notes: currentSpace.notes.filter((n) => n.id !== noteId),
      updatedAt: Date.now(),
    };
    coupleSpacesByKey.set(spaceKey, nextSpace);
    schedulePersistCoupleDataToDisk();

    broadcastCoupleEvent(spaceKey, {
      type: 'COUPLE_NOTES_SYNC',
      notes: nextSpace.notes,
      version: nextSpace.version,
    });

    res.json({ ok: true, notes: nextSpace.notes, version: nextSpace.version });
  });

  // Health & Care Live Sync + Server-Enforced Privacy & Exclusive Cancer Care Authorization
  app.put('/api/couple/health', async (req, res) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const partner = account.partnerSlot;
    const peerSlot: PartnerName = partner === 'Syasya' ? 'Yousef' : 'Syasya';
    const partnerAccount = getPartnerForAccount(account);
    const canCancer = hasCancerCareAccess(account.email, partnerAccount?.email);
    const spaceKey = getSpaceKeyForAccount(account);
    const currentSpace = getOrCreateCoupleSpace(spaceKey);

    const body = (req.body || {}) as {
      health?: SharedHealthState;
      change?: { hub?: HealthHubTarget; headline?: string; detail?: string };
    };
    if (!body.health || typeof body.health !== 'object' || !body.health.period || !body.health.cancerCare) {
      res.status(400).json({ error: 'Valid health payload is required.' });
      return;
    }

    const hub: HealthHubTarget =
      body.change?.hub === 'cancer'
        ? 'cancer'
        : body.change?.hub === 'general'
          ? 'general'
          : 'period';

    if (hub === 'cancer' && !canCancer) {
      res.status(403).json({ error: 'Cancer Care is not available for this account.' });
      return;
    }

    const now = Date.now();
    const actorLabel = account.displayName || partner;
    const fallbackHeadline =
      hub === 'cancer'
        ? `${actorLabel} updated Cancer Care & Support`
        : hub === 'general'
          ? `${actorLabel} updated Health & Wellness`
          : `${actorLabel} updated Period & Cycle`;
    const headline =
      typeof body.change?.headline === 'string' && body.change.headline.trim()
        ? body.change.headline.trim()
        : fallbackHeadline;
    const detail =
      typeof body.change?.detail === 'string' && body.change.detail.trim()
        ? body.change.detail.trim()
        : 'Open Health & Care to view the latest update';

    // Preserve partner's private records and only update authorized slots
    const existingPeriodBySlot: Partial<Record<PartnerName, PeriodCycleState>> = {
      ...(currentSpace.health.periodBySlot || {}),
    };
    const existingGeneralBySlot: Partial<Record<PartnerName, GeneralHealthPersonalData>> = {
      ...(currentSpace.health.generalHealthBySlot || {}),
    };

    if (hub === 'period') {
      const incomingOwnPeriod = body.health.periodBySlot?.[partner] ?? body.health.period;
      if (incomingOwnPeriod && account.preferences.periodTrackingEnabled) {
        existingPeriodBySlot[partner] = incomingOwnPeriod;
      }
      // Allow partner support note update ONLY when partner explicitly shares period
      const partnerPrefs = sanitizeHealthPrivacy(partnerAccount?.preferences);
      const partnerSharesPeriod = Boolean(
        partnerAccount && partnerPrefs.periodTrackingEnabled && partnerPrefs.sharePeriodWithPartner
      );
      const incomingPeerPeriod = body.health.periodBySlot?.[peerSlot];
      if (partnerSharesPeriod && incomingPeerPeriod && existingPeriodBySlot[peerSlot]) {
        existingPeriodBySlot[peerSlot] = {
          ...existingPeriodBySlot[peerSlot]!,
          partnerSupportNote: incomingPeerPeriod.partnerSupportNote,
          partnerSupportUpdatedAt: incomingPeerPeriod.partnerSupportUpdatedAt,
        };
      } else if (!account.preferences.periodTrackingEnabled && !partnerSharesPeriod && incomingOwnPeriod) {
        // Store under caller's own slot if caller sends a period update directly
        existingPeriodBySlot[partner] = incomingOwnPeriod;
      }
    }

    if (hub === 'general') {
      const incomingOwnGeneral = body.health.generalHealthBySlot?.[partner];
      if (incomingOwnGeneral) {
        existingGeneralBySlot[partner] = incomingOwnGeneral;
      }
      const partnerPrefs = sanitizeHealthPrivacy(partnerAccount?.preferences);
      const partnerSharesGeneral = Boolean(
        partnerAccount && partnerPrefs.generalHealthEnabled && partnerPrefs.shareGeneralHealthWithPartner
      );
      const incomingPeerGeneral = body.health.generalHealthBySlot?.[peerSlot];
      if (partnerSharesGeneral && incomingPeerGeneral && existingGeneralBySlot[peerSlot]) {
        existingGeneralBySlot[peerSlot] = {
          ...existingGeneralBySlot[peerSlot]!,
          partnerSupportNote: incomingPeerGeneral.partnerSupportNote,
        };
      }
    }

    const mergedHealth: SharedHealthState = {
      period: existingPeriodBySlot[partner] ?? currentSpace.health.period,
      periodBySlot: existingPeriodBySlot,
      generalHealthBySlot: existingGeneralBySlot,
      cancerCare: hub === 'cancer' && canCancer ? body.health.cancerCare : currentSpace.health.cancerCare,
    };

    const callerPrefs = sanitizeHealthPrivacy(account.preferences);
    const shouldNotifyPartner =
      hub === 'cancer' ||
      (hub === 'period' && (callerPrefs.sharePeriodWithPartner || Boolean(partnerAccount?.preferences?.sharePeriodWithPartner))) ||
      (hub === 'general' && (callerPrefs.shareGeneralHealthWithPartner || Boolean(partnerAccount?.preferences?.shareGeneralHealthWithPartner)));

    const notif = shouldNotifyPartner
      ? createCoupleNotification({
          category: 'health',
          hub,
          actor: partner,
          headline,
          detail,
          now,
        })
      : null;

    const nextSpace: CoupleSpaceSyncSnapshot = {
      ...currentSpace,
      version: currentSpace.version + 1,
      health: mergedHealth,
      notifications: notif
        ? [notif, ...currentSpace.notifications].slice(0, MAX_COUPLE_NOTIFICATIONS)
        : currentSpace.notifications,
      updatedAt: now,
    };
    coupleSpacesByKey.set(spaceKey, nextSpace);
    schedulePersistCoupleDataToDisk();

    broadcastSanitizedHealthToSpace(spaceKey, nextSpace, notif);

    const sanitizedForCaller = sanitizeCoupleSnapshotForViewer(nextSpace, account);
    res.json({
      health: sanitizedForCaller.health,
      notification: notif,
      notifications: sanitizedForCaller.notifications,
      version: nextSpace.version,
    });
  });

  app.post('/api/couple/notifications/read', async (req, res) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const partner = account.partnerSlot;
    const spaceKey = getSpaceKeyForAccount(account);
    const currentSpace = getOrCreateCoupleSpace(spaceKey);

    const body = (req.body || {}) as { ids?: string[] };
    const ids = Array.isArray(body.ids) ? body.ids.filter((id): id is string => typeof id === 'string') : undefined;

    const nextSpace: CoupleSpaceSyncSnapshot = {
      ...currentSpace,
      version: currentSpace.version + 1,
      notifications: markNotificationsReadForPartner(currentSpace.notifications, partner, ids),
      updatedAt: Date.now(),
    };
    coupleSpacesByKey.set(spaceKey, nextSpace);
    schedulePersistCoupleDataToDisk();

    broadcastCoupleEvent(spaceKey, {
      type: 'COUPLE_NOTIFICATIONS_SYNC',
      notifications: nextSpace.notifications,
      version: nextSpace.version,
    });

    res.json({ notifications: nextSpace.notifications, version: nextSpace.version });
  });

  // ---------------------------------------------------------------------------
  // Telegram Client API (MTProto) — Strictly Isolated Per Authenticated User
  // ---------------------------------------------------------------------------
  app.get('/api/telegram/status', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    try {
      const status = await telegramService.getStatus(account.uid);
      res.json(status);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch Telegram status.' });
    }
  });

  app.post('/api/telegram/auth/send-code', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const phoneNumber = typeof req.body?.phoneNumber === 'string' ? req.body.phoneNumber : '';
    try {
      const status = await telegramService.sendCode(account.uid, phoneNumber);
      res.json(status);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not send Telegram verification code.' });
    }
  });

  app.post('/api/telegram/auth/resend-code', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    try {
      const status = await telegramService.resendCode(account.uid);
      res.json(status);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not resend Telegram verification code.' });
    }
  });

  app.post('/api/telegram/auth/qr/start', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    try {
      const payload = await telegramService.startQrLogin(account.uid);
      res.json(payload);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not start Telegram QR login.' });
    }
  });

  app.post('/api/telegram/auth/qr/poll', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    try {
      const payload = await telegramService.pollQrLogin(account.uid);
      res.json(payload);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not check Telegram QR login status.' });
    }
  });

  app.post('/api/telegram/auth/verify-code', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const phoneCode = typeof req.body?.phoneCode === 'string' ? req.body.phoneCode : '';
    try {
      const status = await telegramService.verifyCode(account.uid, phoneCode);
      res.json(status);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Verification code failed.' });
    }
  });

  app.post('/api/telegram/auth/verify-password', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    try {
      const status = await telegramService.verifyPassword(account.uid, password);
      res.json(status);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Two-step verification failed.' });
    }
  });

  app.post('/api/telegram/auth/cancel', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const status = await telegramService.cancelPendingAuth(account.uid);
    res.json(status);
  });

  app.post('/api/telegram/auth/logout', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    try {
      const status = await telegramService.logout(account.uid);
      res.json(status);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Could not log out of Telegram.' });
    }
  });

  app.get('/api/telegram/dialogs', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const limit = Number.parseInt(String(req.query.limit || '60'), 10);
    try {
      const dialogs = await telegramService.listDialogs(account.uid, limit);
      res.json({ dialogs });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load Telegram chats.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 500).json({ error: msg });
    }
  });

  app.get('/api/telegram/search', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    try {
      const results = await telegramService.searchGlobal(account.uid, q);
      res.json({ results });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Telegram search failed.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  app.get('/api/telegram/dialogs/:peerId/messages', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const peerId = String(req.params.peerId || '').trim();
    if (!isValidTelegramPeerId(peerId)) {
      res.status(400).json({ error: 'Invalid Telegram peer identifier.' });
      return;
    }
    const limit = Number.parseInt(String(req.query.limit || '40'), 10);
    const offsetId = req.query.offsetId ? Number.parseInt(String(req.query.offsetId), 10) : undefined;
    const topicId = req.query.topicId ? Number.parseInt(String(req.query.topicId), 10) : undefined;
    try {
      const messages = await telegramService.getMessages(account.uid, peerId, limit, offsetId, topicId);
      res.json({ messages });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load messages.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  app.post('/api/telegram/dialogs/:peerId/messages', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const peerId = String(req.params.peerId || '').trim();
    if (!isValidTelegramPeerId(peerId)) {
      res.status(400).json({ error: 'Invalid Telegram peer identifier.' });
      return;
    }
    const text = typeof req.body?.text === 'string' ? req.body.text : '';
    const replyToMsgId = typeof req.body?.replyToMsgId === 'number' ? req.body.replyToMsgId : undefined;
    const topicId = typeof req.body?.topicId === 'number' ? req.body.topicId : undefined;
    const silent = Boolean(req.body?.silent);
    const scheduleDate =
      typeof req.body?.scheduleDate === 'number' && Number.isFinite(req.body.scheduleDate)
        ? req.body.scheduleDate
        : undefined;
    try {
      const message = await telegramService.sendMessage(account.uid, peerId, text, replyToMsgId, topicId, {
        silent,
        scheduleDate,
      });
      res.json({ message });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send message.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  app.post('/api/telegram/dialogs/:peerId/typing', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const peerId = String(req.params.peerId || '').trim();
    if (!isValidTelegramPeerId(peerId)) {
      res.status(400).json({ error: 'Invalid Telegram peer identifier.' });
      return;
    }
    try {
      await telegramService.sendTyping(account.uid, peerId);
      res.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send typing state.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  app.get('/api/telegram/unread-summary', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const summary = await telegramService.getUnreadSummary(account.uid);
    res.json(summary);
  });

  app.post(
    '/api/telegram/dialogs/:peerId/media',
    express.json({ limit: '16mb' }),
    async (req: Request, res: Response) => {
      const account = await authenticateCoupleAccount(req, res, tokenVerifier);
      if (!account) return;
      const peerId = String(req.params.peerId || '').trim();
      if (!isValidTelegramPeerId(peerId)) {
        res.status(400).json({ error: 'Invalid Telegram peer identifier.' });
        return;
      }
      const validated = validateTelegramUploadPayload({
        fileName: typeof req.body?.fileName === 'string' ? req.body.fileName : 'attachment',
        mimeType: typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'application/octet-stream',
        base64Data: typeof req.body?.base64Data === 'string' ? req.body.base64Data : '',
      });
      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }
      const caption = typeof req.body?.caption === 'string' ? req.body.caption : '';
      const replyToMsgId = typeof req.body?.replyToMsgId === 'number' ? req.body.replyToMsgId : undefined;
      const topicId = typeof req.body?.topicId === 'number' ? req.body.topicId : undefined;
      const voiceNote = Boolean(req.body?.voiceNote);
      const durationSec = typeof req.body?.durationSec === 'number' ? req.body.durationSec : undefined;
      try {
        const message = await telegramService.sendMedia(account.uid, peerId, {
          buffer: validated.buffer,
          fileName: validated.fileName,
          mimeType: validated.mimeType,
          caption,
          replyToMsgId,
          topicId,
          voiceNote,
          durationSec,
        });
        res.json({ message });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to upload media to Telegram.';
        res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
      }
    }
  );

  app.patch('/api/telegram/dialogs/:peerId/messages/:messageId', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const peerId = String(req.params.peerId || '').trim();
    const messageId = Number.parseInt(String(req.params.messageId || ''), 10);
    if (!isValidTelegramPeerId(peerId) || !Number.isInteger(messageId) || messageId <= 0) {
      res.status(400).json({ error: 'Invalid chat or message ID.' });
      return;
    }
    const text = typeof req.body?.text === 'string' ? req.body.text : '';
    try {
      const message = await telegramService.editMessage(account.uid, peerId, messageId, text);
      res.json({ message });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to edit message.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  app.delete('/api/telegram/dialogs/:peerId/messages/:messageId', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const peerId = String(req.params.peerId || '').trim();
    const messageId = Number.parseInt(String(req.params.messageId || ''), 10);
    if (!isValidTelegramPeerId(peerId) || !Number.isInteger(messageId) || messageId <= 0) {
      res.status(400).json({ error: 'Invalid chat or message ID.' });
      return;
    }
    const revoke = req.query.revoke !== '0';
    try {
      await telegramService.deleteMessages(account.uid, peerId, [messageId], revoke);
      res.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete message.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  app.post('/api/telegram/dialogs/:peerId/read', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const peerId = String(req.params.peerId || '').trim();
    if (!isValidTelegramPeerId(peerId)) {
      res.status(400).json({ error: 'Invalid Telegram peer identifier.' });
      return;
    }
    try {
      await telegramService.markRead(account.uid, peerId);
      res.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to mark chat as read.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  app.post('/api/telegram/dialogs/:peerId/messages/:messageId/react', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const peerId = String(req.params.peerId || '').trim();
    const messageId = Number.parseInt(String(req.params.messageId || ''), 10);
    if (!isValidTelegramPeerId(peerId) || !Number.isInteger(messageId) || messageId <= 0) {
      res.status(400).json({ error: 'Invalid chat or message ID.' });
      return;
    }
    const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji : '';
    try {
      await telegramService.sendReaction(account.uid, peerId, messageId, emoji);
      res.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send reaction.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  app.get('/api/telegram/avatar/:peerId', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const peerId = String(req.params.peerId || '').trim();
    if (!isValidTelegramAvatarTarget(peerId)) {
      res.status(400).json({ error: 'Invalid avatar target.' });
      return;
    }
    try {
      const avatar = await telegramService.downloadAvatar(account.uid, peerId);
      if (!avatar) {
        res.status(204).end();
        return;
      }
      const safeType = getSafeInlineMediaContentType(avatar.mimeType);
      res.setHeader('Content-Type', safeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(avatar.buffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch Telegram avatar.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 204).end();
    }
  });

  app.post('/api/telegram/messages/pin', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const peerId = typeof req.body?.peerId === 'string' ? req.body.peerId.trim() : '';
    const messageId = Number(req.body?.messageId);
    const unpin = Boolean(req.body?.unpin);
    if (!isValidTelegramPeerId(peerId) || !Number.isInteger(messageId) || messageId <= 0) {
      res.status(400).json({ error: 'Invalid chat or message ID.' });
      return;
    }
    try {
      await telegramService.pinMessage(account.uid, peerId, messageId, unpin);
      res.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update pinned message.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  app.post('/api/telegram/messages/forward', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const fromPeerId = typeof req.body?.fromPeerId === 'string' ? req.body.fromPeerId.trim() : '';
    const toPeerId = typeof req.body?.toPeerId === 'string' ? req.body.toPeerId.trim() : '';
    const messageIds = Array.isArray(req.body?.messageIds)
      ? req.body.messageIds.map((id: unknown) => Number(id))
      : [];
    if (!isValidTelegramPeerId(fromPeerId) || !isValidTelegramPeerId(toPeerId)) {
      res.status(400).json({ error: 'Invalid source or destination Telegram chat.' });
      return;
    }
    try {
      await telegramService.forwardMessages(account.uid, fromPeerId, toPeerId, messageIds);
      res.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to forward messages.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  app.get('/api/telegram/messages/search', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const peerId = String(req.query.peerId || '').trim();
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const limit = Number.parseInt(String(req.query.limit || '30'), 10);
    const topicId = req.query.topicId ? Number.parseInt(String(req.query.topicId), 10) : undefined;
    if (!isValidTelegramPeerId(peerId)) {
      res.status(400).json({ error: 'Invalid Telegram peer identifier.' });
      return;
    }
    try {
      const messages = await telegramService.searchChatMessages(account.uid, peerId, q, limit, topicId);
      res.json({ messages });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to search messages.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  app.post('/api/telegram/messages/poll', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const peerId = typeof req.body?.peerId === 'string' ? req.body.peerId.trim() : '';
    if (!isValidTelegramPeerId(peerId)) {
      res.status(400).json({ error: 'Invalid Telegram peer identifier.' });
      return;
    }
    try {
      const message = await telegramService.sendPoll(account.uid, peerId, {
        question: typeof req.body?.question === 'string' ? req.body.question : '',
        options: Array.isArray(req.body?.options) ? req.body.options : [],
        multipleChoice: Boolean(req.body?.multipleChoice),
        anonymous: req.body?.anonymous !== false,
        quiz: Boolean(req.body?.quiz),
        correctIndex: typeof req.body?.correctIndex === 'number' ? req.body.correctIndex : null,
        topicId: typeof req.body?.topicId === 'number' ? req.body.topicId : undefined,
        replyToMsgId: typeof req.body?.replyToMsgId === 'number' ? req.body.replyToMsgId : undefined,
      });
      res.json({ message });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create poll.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  app.post('/api/telegram/messages/poll-vote', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const peerId = typeof req.body?.peerId === 'string' ? req.body.peerId.trim() : '';
    const messageId = Number(req.body?.messageId);
    const optionIndices = Array.isArray(req.body?.options)
      ? req.body.options.map((n: unknown) => Number(n)).filter((n: number) => Number.isInteger(n) && n >= 0)
      : [];
    if (!isValidTelegramPeerId(peerId) || !Number.isInteger(messageId) || messageId <= 0) {
      res.status(400).json({ error: 'Invalid poll message identifier.' });
      return;
    }
    try {
      const message = await telegramService.votePoll(account.uid, peerId, messageId, optionIndices);
      res.json({ message });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to vote in poll.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  app.post('/api/telegram/messages/location', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const peerId = typeof req.body?.peerId === 'string' ? req.body.peerId.trim() : '';
    if (!isValidTelegramPeerId(peerId)) {
      res.status(400).json({ error: 'Invalid Telegram peer identifier.' });
      return;
    }
    const replyToMsgId = typeof req.body?.replyToMsgId === 'number' ? req.body.replyToMsgId : undefined;
    const topicId = typeof req.body?.topicId === 'number' ? req.body.topicId : undefined;
    try {
      const message = await telegramService.sendLocation(
        account.uid,
        peerId,
        req.body?.latitude,
        req.body?.longitude,
        replyToMsgId,
        topicId
      );
      res.json({ message });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to share location.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  app.get('/api/telegram/chats/:peerId/info', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const peerId = String(req.params.peerId || '').trim();
    if (!isValidTelegramPeerId(peerId)) {
      res.status(400).json({ error: 'Invalid Telegram peer identifier.' });
      return;
    }
    try {
      const info = await telegramService.getChatInfo(account.uid, peerId);
      res.json({ info });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load chat info.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  app.post('/api/telegram/chats/:peerId/mute', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const peerId = String(req.params.peerId || '').trim();
    if (!isValidTelegramPeerId(peerId)) {
      res.status(400).json({ error: 'Invalid Telegram peer identifier.' });
      return;
    }
    const muted = Boolean(req.body?.muted);
    try {
      const nextMuted = await telegramService.toggleMuteChat(account.uid, peerId, muted);
      res.json({ muted: nextMuted });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update notification settings.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  app.get('/api/telegram/gifs', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    try {
      const gifs = await telegramService.listSavedGifs(account.uid);
      res.json({ gifs });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load saved GIFs.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  app.get('/api/telegram/gifs/:docId', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const docId = String(req.params.docId || '').trim();
    if (!/^\d{1,24}$/.test(docId)) {
      res.status(400).json({ error: 'Invalid GIF ID.' });
      return;
    }
    try {
      const gif = await telegramService.downloadSavedGif(account.uid, docId);
      if (!gif) {
        res.status(204).end();
        return;
      }
      const safeType = getSafeInlineMediaContentType(gif.mimeType);
      res.setHeader('Content-Type', safeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(gif.buffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load GIF.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 204).end();
    }
  });

  app.post('/api/telegram/messages/gif', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const peerId = typeof req.body?.peerId === 'string' ? req.body.peerId.trim() : '';
    if (!isValidTelegramPeerId(peerId)) {
      res.status(400).json({ error: 'Invalid Telegram peer identifier.' });
      return;
    }
    try {
      const message = await telegramService.sendSavedGif(account.uid, peerId, {
        docId: typeof req.body?.docId === 'string' ? req.body.docId : '',
        accessHash: typeof req.body?.accessHash === 'string' ? req.body.accessHash : '',
        fileReferenceB64: typeof req.body?.fileReferenceB64 === 'string' ? req.body.fileReferenceB64 : '',
        replyToMsgId: typeof req.body?.replyToMsgId === 'number' ? req.body.replyToMsgId : undefined,
        topicId: typeof req.body?.topicId === 'number' ? req.body.topicId : undefined,
      });
      res.json({ message });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send GIF.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  app.get('/api/telegram/media/:peerId/:messageId', async (req: Request, res: Response) => {
    const account = await authenticateCoupleAccount(req, res, tokenVerifier);
    if (!account) return;
    const peerId = String(req.params.peerId || '').trim();
    const messageId = Number.parseInt(String(req.params.messageId || ''), 10);
    if (!isValidTelegramPeerId(peerId) || !Number.isInteger(messageId) || messageId <= 0) {
      res.status(400).json({ error: 'Invalid media identifier.' });
      return;
    }
    try {
      const downloaded = await telegramService.downloadMedia(account.uid, peerId, messageId);
      if (!downloaded) {
        res.status(404).json({ error: 'Media not found.' });
        return;
      }
      const safeContentType = getSafeInlineMediaContentType(downloaded.mimeType);
      res.setHeader('Content-Type', safeContentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=300');
      const dispositionType = safeContentType === 'application/octet-stream' ? 'attachment' : 'inline';
      res.setHeader('Content-Disposition', `${dispositionType}; filename="${downloaded.fileName}"`);
      res.send(downloaded.buffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to download Telegram media.';
      res.status(msg === 'NOT_CONNECTED' ? 401 : 400).json({ error: msg });
    }
  });

  return app;
}

// -----------------------------------------------------------------------------
// Attach WebSocket Server (/ws/music) + Vite Dev Middleware / Static Dist
// -----------------------------------------------------------------------------
export function attachMusicWebSocketServer(
  server: http.Server,
  tokenVerifier: (token: string) => Promise<VerifiedUser> = verifyAuthToken
) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    if (reqUrl.pathname !== '/ws/music') {
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', async (ws, req) => {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    const token = reqUrl.searchParams.get('token') || '';

    let user: VerifiedUser;
    try {
      user = await tokenVerifier(token);
    } catch (err) {
      ws.send(
        JSON.stringify({
          type: 'ERROR',
          code: 'UNAUTHORIZED',
          error: err instanceof Error ? err.message : 'Authentication required',
        })
      );
      ws.close(4001, 'Unauthorized');
      return;
    }

    const client: SocketClient = {
      ws,
      user,
      roomId: null,
      connectedAt: Date.now(),
    };

    ws.send(
      JSON.stringify({
        type: 'AUTH_OK',
        serverNow: Date.now(),
        user: { uid: user.uid, displayName: user.displayName, photoURL: user.photoURL },
      })
    );

    const detachFromCurrentRoom = () => {
      if (!client.roomId) return;
      const prevRoomId = client.roomId;
      client.roomId = null;

      const sockets = roomSockets.get(prevRoomId);
      if (sockets) {
        sockets.delete(client);
        const stillOnline = Array.from(sockets).some((s) => s.user.uid === user.uid);
        const room = roomsById.get(prevRoomId);
        if (room && !stillOnline) {
          ensureMemberInRoomPresence(room, user, false);
          broadcastRoomState(prevRoomId, 'MEMBER_PRESENCE');
        }
        if (sockets.size === 0) {
          roomSockets.delete(prevRoomId);
        }
      }
    };

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        ws.send(JSON.stringify({ type: 'ERROR', code: 'BAD_JSON', error: 'Invalid JSON frame' }));
        return;
      }

      const type = msg.type;
      if (type === 'PING') {
        ws.send(
          JSON.stringify({
            type: 'PONG',
            clientSentAt: typeof msg.clientSentAt === 'number' ? msg.clientSentAt : Date.now(),
            serverNow: Date.now(),
          })
        );
        return;
      }

      if (type === 'JOIN_ROOM') {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId.trim() : '';
        if (!roomId || !/^[a-zA-Z0-9_-]{3,128}$/.test(roomId)) {
          ws.send(JSON.stringify({ type: 'ERROR', code: 'INVALID_ROOM', error: 'Invalid roomId' }));
          return;
        }

        detachFromCurrentRoom();

        let room = roomsById.get(roomId);
        // Hydrate server sync room from Firestore room metadata when reconnecting after server restart
        if (!room && msg.bootstrap && typeof msg.bootstrap === 'object') {
          const boot = msg.bootstrap as Partial<AuthoritativeMusicRoom>;
          if (
            Array.isArray(boot.memberIds) &&
            boot.memberIds.includes(user.uid) &&
            typeof boot.ownerId === 'string' &&
            typeof boot.joinCode === 'string'
          ) {
            const now = Date.now();
            room = {
              roomId,
              name: typeof boot.name === 'string' ? boot.name.slice(0, 80) : 'Shared Music Room',
              type: boot.type === 'study' ? 'study' : 'music',
              joinCode: boot.joinCode.slice(0, 12),
              ownerId: boot.ownerId,
              memberIds: boot.memberIds.slice(0, 20),
              playback: boot.playback
                ? { ...boot.playback, roomId }
                : createInitialPlayback(roomId, boot.ownerId, now),
              queue: Array.isArray(boot.queue) ? boot.queue.slice(0, 100) : [],
              members: {},
              processedCommandIds: [],
              createdAt: typeof boot.createdAt === 'number' ? boot.createdAt : now,
              updatedAt: now,
            };
            roomsById.set(roomId, room);
            roomIdByJoinCode.set(room.joinCode, roomId);
          }
        }

        if (!room) {
          ws.send(JSON.stringify({ type: 'ERROR', code: 'ROOM_NOT_FOUND', error: 'Room not found' }));
          return;
        }

        // Strict backend room membership enforcement
        const joinCodeAttempt = typeof msg.joinCode === 'string' ? msg.joinCode.trim().toUpperCase() : '';
        if (!room.memberIds.includes(user.uid)) {
          if (joinCodeAttempt && joinCodeAttempt === room.joinCode && room.memberIds.length < 20) {
            room.memberIds.push(user.uid);
          } else {
            ws.send(
              JSON.stringify({
                type: 'ERROR',
                code: 'FORBIDDEN',
                error: 'Membership required to join this Music Room.',
              })
            );
            return;
          }
        }

        client.roomId = roomId;
        if (!roomSockets.has(roomId)) {
          roomSockets.set(roomId, new Set());
        }
        roomSockets.get(roomId)!.add(client);
        ensureMemberInRoomPresence(room, user, true);

        // Send authoritative full state immediately to joining client, then broadcast presence to others
        ws.send(
          JSON.stringify({
            type: 'ROOM_SYNC',
            serverNow: Date.now(),
            room: sanitizeRoomForClient(room),
          })
        );
        broadcastRoomState(roomId, 'MEMBER_PRESENCE');
        return;
      }

      if (type === 'LEAVE_ROOM') {
        detachFromCurrentRoom();
        return;
      }

      if (type === 'COMMAND') {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId : client.roomId;
        if (!roomId || client.roomId !== roomId) {
          ws.send(JSON.stringify({ type: 'ERROR', code: 'NOT_IN_ROOM', error: 'Join the room first.' }));
          return;
        }
        const room = roomsById.get(roomId);
        if (!room || !room.memberIds.includes(user.uid)) {
          ws.send(JSON.stringify({ type: 'ERROR', code: 'FORBIDDEN', error: 'Only room members can control playback.' }));
          return;
        }

        const command = msg.command as MusicCommand | undefined;
        if (!command || typeof command !== 'object' || typeof command.type !== 'string' || typeof command.commandId !== 'string') {
          ws.send(JSON.stringify({ type: 'ERROR', code: 'INVALID_COMMAND', error: 'Malformed playback command.' }));
          return;
        }

        const serverNow = Date.now();
        const result = applyAuthoritativeCommand(
          room,
          command,
          { uid: user.uid, displayName: user.displayName },
          serverNow
        );

        if (result.changed) {
          roomsById.set(roomId, result.room);
          schedulePersistRoomsToDisk();
          broadcastRoomState(roomId, 'ROOM_STATE');
        } else if (result.duplicate) {
          ws.send(
            JSON.stringify({
              type: 'ACK_DUPLICATE',
              commandId: command.commandId,
              version: room.playback.version,
              serverNow,
            })
          );
        } else {
          ws.send(
            JSON.stringify({
              type: 'ERROR',
              code: 'COMMAND_REJECTED',
              error: result.reason || 'Command rejected',
            })
          );
        }
      }
    });

    ws.on('close', () => {
      detachFromCurrentRoom();
    });
  });

  return wss;
}

export function attachCoupleWebSocketServer(
  server: http.Server,
  tokenVerifier: (token: string) => Promise<VerifiedUser> = verifyAuthToken
) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    if (reqUrl.pathname !== '/ws/couple') {
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', async (ws, req) => {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    const token = reqUrl.searchParams.get('token') || '';

    if (!token) {
      ws.send(JSON.stringify({ type: 'ERROR', code: 'AUTH_REQUIRED', error: 'Sign in required.' }));
      ws.close(4001, 'Authentication required');
      return;
    }

    let account: StoredAccountRecord;
    try {
      const verified = await tokenVerifier(token);
      if (verified.isGuest) {
        ws.send(JSON.stringify({ type: 'ERROR', code: 'GUEST_FORBIDDEN', error: 'Real account required.' }));
        ws.close(4001, 'Real account required');
        return;
      }
      account = ensureAccountForVerifiedUser(verified);
    } catch {
      ws.send(JSON.stringify({ type: 'ERROR', code: 'AUTH_INVALID', error: 'Invalid or expired session.' }));
      ws.close(4001, 'Invalid session');
      return;
    }

    const spaceKey = getSpaceKeyForAccount(account);
    const snapshot = sanitizeCoupleSnapshotForViewer(getOrCreateCoupleSpace(spaceKey), account);
    const client: CoupleSocketClient = {
      ws,
      uid: account.uid,
      pairId: account.pairId,
      spaceKey,
      partner: account.partnerSlot,
      lockedByAccount: true,
      connectedAt: Date.now(),
    };
    coupleSockets.add(client);

    ws.send(
      JSON.stringify({
        type: 'COUPLE_INIT',
        partner: account.partnerSlot,
        lockedByAccount: true,
        user: toPublicAccount(account),
        pairStatus: buildPairStatus(account),
        snapshot,
        serverNow: Date.now(),
      })
    );

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as Record<string, unknown>;
        if (msg.type === 'PING') {
          ws.send(JSON.stringify({ type: 'PONG', serverNow: Date.now() }));
          return;
        }
        if (msg.type === 'COUPLE_LIVE_EVENT') {
          const eventType = typeof msg.eventType === 'string' ? msg.eventType.trim() : '';
          if (
            eventType === 'HEARTBEAT_NUDGE' ||
            eventType === 'CINEMA_REACTION' ||
            eventType === 'DOODLE_EVENT' ||
            eventType === 'WHEEL_SPIN'
          ) {
            const payload =
              msg.payload && typeof msg.payload === 'object' && !Array.isArray(msg.payload)
                ? (msg.payload as Record<string, unknown>)
                : {};
            broadcastCoupleEvent(client.spaceKey, {
              type: 'COUPLE_LIVE_EVENT',
              eventType,
              actor: client.partner,
              actorName: account.displayName,
              payload,
              sentAt: Date.now(),
            });
          }
        }
      } catch {
        // Ignore malformed frames
      }
    });

    ws.on('close', () => {
      coupleSockets.delete(client);
    });
  });

  return wss;
}

async function startServer() {
  const app = createApp();
  const isProd = process.env.NODE_ENV === 'production';

  // Ensure unknown /api/* routes return JSON 404 instead of SPA index.html
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (isProd) {
    const distDir = path.resolve('dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  attachMusicWebSocketServer(server);
  attachCoupleWebSocketServer(server);

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Syasya × Yousef server listening on http://0.0.0.0:${PORT}`);
  });
}

// Only auto-start when invoked directly (allows importing createApp/attachMusicWebSocketServer in integration tests)
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'));

if (isDirectRun) {
  void startServer();
}
