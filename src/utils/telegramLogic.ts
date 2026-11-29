import crypto from 'node:crypto';

export type TelegramDialogType = 'user' | 'group' | 'channel';
export type TelegramFolderFilter = 'all' | 'user' | 'group' | 'channel' | 'unread';

export interface TelegramAccountProfile {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  username: string | null;
  phone: string | null;
  about?: string | null;
  isPremium?: boolean;
}

export interface TelegramDialogSummary {
  peerId: string;
  title: string;
  username: string | null;
  type: TelegramDialogType;
  unreadCount: number;
  pinned: boolean;
  archived: boolean;
  muted: boolean;
  lastMessageText: string;
  lastMessageDate: number; // unix ms
  lastMessageOut: boolean;
  isSavedMessages?: boolean;
  membersCount?: number;
  verified?: boolean;
}

export type TelegramMediaKind = 'photo' | 'video' | 'voice' | 'audio' | 'sticker' | 'document' | 'gif' | null;
export type TelegramWallpaperId = 'clean' | 'doodle' | 'iridescent' | 'glass';

export interface TelegramReactionCount {
  emoji: string;
  count: number;
  chosen: boolean;
}

export interface TelegramPollOption {
  index: number;
  optionKey: string;
  text: string;
  voters: number;
  chosen: boolean;
  correct?: boolean;
}

export interface TelegramPollData {
  id: string;
  question: string;
  options: TelegramPollOption[];
  totalVoters: number;
  multipleChoice: boolean;
  closed: boolean;
  quiz: boolean;
  anonymous: boolean;
}

export interface TelegramGeoData {
  latitude: number;
  longitude: number;
  title?: string | null;
  address?: string | null;
}

export interface TelegramTopicSummary {
  id: number;
  title: string;
  unreadCount: number;
  pinned: boolean;
  closed: boolean;
  iconColor: number;
}

export interface TelegramPinnedPreview {
  id: number;
  text: string;
  senderName: string;
}

export interface TelegramChatInfo {
  peerId: string;
  title: string;
  username: string | null;
  type: TelegramDialogType;
  about: string | null;
  membersCount?: number;
  muted: boolean;
  pinnedMessage: TelegramPinnedPreview | null;
  isForum: boolean;
  topics: TelegramTopicSummary[];
}

export interface TelegramSavedGif {
  id: string;
  accessHash: string;
  fileReferenceB64: string;
  mimeType: string;
  width: number;
  height: number;
}

export interface TelegramMessageItem {
  id: number;
  peerId: string;
  text: string;
  date: number; // unix ms
  out: boolean;
  senderName: string;
  senderId: string | null;
  replyToMsgId: number | null;
  replyPreviewText?: string | null;
  topicId?: number | null;
  forwardFromName?: string | null;
  edited: boolean;
  pinned?: boolean;
  views?: number | null;
  mediaKind: TelegramMediaKind;
  mediaFileName?: string | null;
  mediaMimeType?: string | null;
  mediaSize?: number | null;
  mediaDurationSec?: number | null;
  poll?: TelegramPollData | null;
  geo?: TelegramGeoData | null;
  reactions: TelegramReactionCount[];
}

export type TelegramAuthStep =
  | 'disconnected'
  | 'awaiting_code'
  | 'awaiting_qr'
  | 'awaiting_password'
  | 'connected';

export interface TelegramStatusPayload {
  configured: boolean;
  step: TelegramAuthStep;
  connected: boolean;
  account: TelegramAccountProfile | null;
  pendingPhone?: string | null;
  codeTypeLabel?: string | null;
  codeDeliveryHint?: string | null;
  nextTypeLabel?: string | null;
  canResend?: boolean;
  resendAvailableAt?: number | null;
  passwordHint?: string | null;
  qrDataUrl?: string | null;
  qrExpiresAt?: number | null;
}

export interface TelegramQrLoginPayload {
  status: 'pending' | 'connected' | 'awaiting_password' | 'expired';
  loginUrl?: string;
  qrDataUrl?: string;
  expiresAt?: number;
  telegramStatus?: TelegramStatusPayload;
}

export interface TelegramSentCodeInfo {
  codeTypeLabel: string;
  codeDeliveryHint: string;
  nextTypeLabel: string | null;
  canResend: boolean;
  timeoutSec: number;
}

export function describeTelegramSentCode(
  typeClassName: string | null | undefined,
  nextTypeClassName?: string | null,
  timeoutSec?: number | null
): TelegramSentCodeInfo {
  const type = String(typeClassName || '');
  const next = String(nextTypeClassName || '');
  const timeout =
    Number.isFinite(Number(timeoutSec)) && Number(timeoutSec) > 0
      ? Math.min(300, Math.round(Number(timeoutSec)))
      : 60;

  let codeTypeLabel = 'Telegram App or SMS';
  let codeDeliveryHint =
    'Check the official "Telegram" chat inside your Telegram app on any logged-in device first, or check your SMS inbox. You can also scan the QR Code to sign in instantly.';

  if (type.includes('App')) {
    codeTypeLabel = 'Inside your Telegram app (chat from "Telegram")';
    codeDeliveryHint =
      'Telegram sent the 5-digit code inside the official "Telegram" service chat on another device where you are already logged in — NOT via SMS. If you do not see it, tap Resend Code or sign in instantly with QR Code.';
  } else if (type.includes('Fragment')) {
    codeTypeLabel = 'Fragment SMS';
    codeDeliveryHint = 'Telegram sent the code via Fragment for your anonymous number.';
  } else if (type.includes('Sms')) {
    codeTypeLabel = 'SMS text message';
    codeDeliveryHint = 'Check your phone SMS messages for a 5-digit Telegram login code. Delivery can take up to 60 seconds.';
  } else if (type.includes('Call')) {
    codeTypeLabel = 'Phone call';
    codeDeliveryHint = 'Answer or check the incoming Telegram verification call on your phone.';
  } else if (type.includes('Email')) {
    codeTypeLabel = 'Email verification';
    codeDeliveryHint = 'Check the email address linked to your Telegram account for the login code.';
  }

  let nextTypeLabel: string | null = null;
  if (next.includes('Fragment')) nextTypeLabel = 'Fragment SMS';
  else if (next.includes('Sms')) nextTypeLabel = 'SMS text message';
  else if (next.includes('Call')) nextTypeLabel = 'Phone call';
  else if (next.includes('Email')) nextTypeLabel = 'Email code';

  return {
    codeTypeLabel,
    codeDeliveryHint,
    nextTypeLabel,
    canResend: Boolean(nextTypeLabel) || type.includes('App') || type.includes('Sms'),
    timeoutSec: timeout,
  };
}

export function extractTelegramMigrateDc(rawError: string | null | undefined): number | null {
  const match = String(rawError || '').match(/(?:PHONE|NETWORK|USER|FILE|AUTH_TOKEN)_MIGRATE_(\d+)/i);
  if (!match) return null;
  const dcId = Number.parseInt(match[1], 10);
  return Number.isFinite(dcId) && dcId >= 1 && dcId <= 10 ? dcId : null;
}

export function buildTelegramQrLoginUrl(tokenBytes: Uint8Array | Buffer): string {
  const b64url = Buffer.from(tokenBytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `tg://login?token=${b64url}`;
}

export const TELEGRAM_MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export const TELEGRAM_SAFE_UPLOAD_MIMES = new Set<string>([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'audio/mpeg',
  'audio/ogg',
  'audio/webm',
  'audio/mp4',
  'application/pdf',
  'text/plain',
  'application/zip',
  'application/octet-stream',
]);

export function normalizeTelegramPhone(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/[^\d+]/g, '');
  const normalized = digits.startsWith('+') ? digits : `+${digits}`;
  // International E.164 phone numbers: + followed by 7 to 15 digits
  if (!/^\+[1-9]\d{6,14}$/.test(normalized)) {
    return null;
  }
  return normalized;
}

export function normalizeTelegramCode(raw: string): string | null {
  const digits = String(raw || '').replace(/[\s-]/g, '').trim();
  if (!/^\d{4,8}$/.test(digits)) return null;
  return digits;
}

export function isValidTelegramPeerId(raw: string): boolean {
  const clean = String(raw || '').trim();
  // Numeric Telegram peer IDs (positive user IDs, negative group/supergroup/channel IDs) or @username
  return /^-?\d{1,20}$/.test(clean) || /^@?[A-Za-z][A-Za-z0-9_]{3,31}$/.test(clean);
}

export function isValidTelegramAvatarTarget(raw: string): boolean {
  const clean = String(raw || '').trim();
  return clean === 'me' || isValidTelegramPeerId(clean);
}

export function normalizeEmojiInput(raw: string): string {
  return String(raw || '')
    .replace(/[\u0000-\u001F\u007F\s]+/g, '')
    .trim()
    .slice(0, 24);
}

export function isValidEmojiReaction(raw: string): boolean {
  const clean = normalizeEmojiInput(raw);
  if (!clean) return true; // Empty string clears a user's reaction on a message
  // Must contain at least one Extended_Pictographic / emoji presentation character or regional indicator
  return /\p{Extended_Pictographic}|\p{Regional_Indicator}|[#*0-9]\uFE0F?\u20E3/u.test(clean);
}

export function validateTelegramPollInput(opts: {
  question: string;
  options: string[];
  multipleChoice?: boolean;
  anonymous?: boolean;
  quiz?: boolean;
  correctIndex?: number | null;
}):
  | {
      ok: true;
      question: string;
      options: string[];
      multipleChoice: boolean;
      anonymous: boolean;
      quiz: boolean;
      correctIndex: number | null;
    }
  | { ok: false; error: string } {
  const question = String(opts.question || '').trim().slice(0, 255);
  if (!question) {
    return { ok: false, error: 'Poll question is required.' };
  }
  const cleanOptions = (Array.isArray(opts.options) ? opts.options : [])
    .map((o) => String(o || '').trim().slice(0, 100))
    .filter(Boolean)
    .slice(0, 10);
  if (cleanOptions.length < 2) {
    return { ok: false, error: 'Provide at least 2 non-empty poll options.' };
  }
  const quiz = Boolean(opts.quiz);
  const multipleChoice = quiz ? false : Boolean(opts.multipleChoice);
  const anonymous = opts.anonymous !== false;
  let correctIndex: number | null = null;
  if (quiz) {
    if (
      typeof opts.correctIndex !== 'number' ||
      !Number.isInteger(opts.correctIndex) ||
      opts.correctIndex < 0 ||
      opts.correctIndex >= cleanOptions.length
    ) {
      return { ok: false, error: 'Select the correct answer option for Quiz mode.' };
    }
    correctIndex = opts.correctIndex;
  }
  return {
    ok: true,
    question,
    options: cleanOptions,
    multipleChoice,
    anonymous,
    quiz,
    correctIndex,
  };
}

export function validateTelegramGeoInput(
  rawLat: unknown,
  rawLng: unknown
): { ok: true; latitude: number; longitude: number } | { ok: false; error: string } {
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { ok: false, error: 'Latitude must be between -90 and 90.' };
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { ok: false, error: 'Longitude must be between -180 and 180.' };
  }
  return { ok: true, latitude: lat, longitude: lng };
}

export function formatTelegramChecklistText(title: string, items: string[]): string {
  const cleanTitle = String(title || '').trim().slice(0, 120) || 'Checklist';
  const cleanItems = items
    .map((x) => String(x || '').trim().slice(0, 160))
    .filter(Boolean)
    .slice(0, 30);
  if (cleanItems.length === 0) return '';
  return `☑️ ${cleanTitle}\n${cleanItems.map((item) => `☐ ${item}`).join('\n')}`;
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export type TelegramTextToken =
  | { type: 'text'; value: string }
  | { type: 'link'; value: string; href: string };

/**
 * Safely splits message text into plain-text and validated http(s) link tokens.
 * Never allows javascript:, data:, or raw HTML injection.
 */
export function tokenizeTelegramText(input: string): TelegramTextToken[] {
  const text = String(input || '');
  if (!text) return [];
  const urlRegex = /(https?:\/\/[^\s<>"'`]+)/gi;
  const tokens: TelegramTextToken[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = urlRegex.exec(text)) !== null) {
    const start = match.index;
    const rawUrl = match[0];
    // Strip trailing punctuation like .,!?)
    const cleanedUrl = rawUrl.replace(/[.,!?;:)\]]+$/, '');

    if (start > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, start) });
    }
    if (isSafeHttpUrl(cleanedUrl)) {
      tokens.push({ type: 'link', value: cleanedUrl, href: cleanedUrl });
    } else {
      tokens.push({ type: 'text', value: cleanedUrl });
    }
    lastIndex = start + cleanedUrl.length;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }
  return tokens;
}

export function filterTelegramDialogs(
  dialogs: TelegramDialogSummary[],
  folder: TelegramFolderFilter,
  query: string
): TelegramDialogSummary[] {
  const q = query.trim().toLowerCase();
  return dialogs.filter((d) => {
    if (folder === 'unread' && d.unreadCount <= 0) return false;
    if (folder === 'user' && d.type !== 'user') return false;
    if (folder === 'group' && d.type !== 'group') return false;
    if (folder === 'channel' && d.type !== 'channel') return false;

    if (!q) return true;
    const inTitle = d.title.toLowerCase().includes(q);
    const inUsername = d.username ? d.username.toLowerCase().includes(q) : false;
    const inPreview = d.lastMessageText.toLowerCase().includes(q);
    return inTitle || inUsername || inPreview;
  });
}

export function sanitizeDownloadFilename(rawName: string | null | undefined, fallback = 'telegram-file'): string {
  const cleaned = String(rawName || '')
    .replace(/[/\\?%*:|"<>]/g, '_')
    .replace(/[\r\n\t]/g, '')
    .trim()
    .slice(0, 120);
  return cleaned || fallback;
}

export function getSafeInlineMediaContentType(rawMime: string | null | undefined): string {
  const clean = String(rawMime || '').split(';')[0].trim().toLowerCase();
  if (
    clean === 'image/jpeg' ||
    clean === 'image/png' ||
    clean === 'image/webp' ||
    clean === 'image/gif' ||
    clean === 'video/mp4' ||
    clean === 'video/webm' ||
    clean === 'audio/mpeg' ||
    clean === 'audio/ogg' ||
    clean === 'audio/mp4' ||
    clean === 'audio/webm'
  ) {
    return clean;
  }
  // Never serve text/html, image/svg+xml, or executable types inline
  return 'application/octet-stream';
}

export function validateTelegramUploadPayload(opts: {
  fileName: string;
  mimeType: string;
  base64Data: string;
}): { ok: true; buffer: Buffer; fileName: string; mimeType: string } | { ok: false; error: string } {
  const rawB64 = String(opts.base64Data || '').trim();
  const stripped = rawB64.includes(',') ? rawB64.slice(rawB64.indexOf(',') + 1) : rawB64;
  if (!stripped) {
    return { ok: false, error: 'File payload is empty.' };
  }
  const buffer = Buffer.from(stripped, 'base64');
  if (buffer.length === 0) {
    return { ok: false, error: 'File payload could not be decoded.' };
  }
  if (buffer.length > TELEGRAM_MAX_UPLOAD_BYTES) {
    return { ok: false, error: 'File exceeds the 10 MB upload limit.' };
  }
  const cleanMime = String(opts.mimeType || 'application/octet-stream').split(';')[0].trim().toLowerCase();
  const safeMime = TELEGRAM_SAFE_UPLOAD_MIMES.has(cleanMime) ? cleanMime : 'application/octet-stream';
  const safeName = sanitizeDownloadFilename(opts.fileName, 'attachment');
  return { ok: true, buffer, fileName: safeName, mimeType: safeMime };
}

function deriveAesKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptTelegramSession(plainSession: string, secret: string): string {
  const key = deriveAesKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainSession, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
}

export function decryptTelegramSession(encoded: string, secret: string): string | null {
  try {
    const parts = String(encoded || '').split('.');
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, dataB64] = parts;
    const key = deriveAesKey(secret);
    const iv = Buffer.from(ivB64, 'base64');
    const tag = Buffer.from(tagB64, 'base64');
    const data = Buffer.from(dataB64, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(data), decipher.final()]);
    return plain.toString('utf8');
  } catch {
    return null;
  }
}
