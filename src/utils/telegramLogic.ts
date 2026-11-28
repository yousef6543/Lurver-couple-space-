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

export interface TelegramReactionCount {
  emoji: string;
  count: number;
  chosen: boolean;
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
  forwardFromName?: string | null;
  edited: boolean;
  views?: number | null;
  mediaKind: TelegramMediaKind;
  mediaFileName?: string | null;
  mediaMimeType?: string | null;
  mediaSize?: number | null;
  mediaDurationSec?: number | null;
  reactions: TelegramReactionCount[];
}

export type TelegramAuthStep = 'disconnected' | 'awaiting_code' | 'awaiting_password' | 'connected';

export interface TelegramStatusPayload {
  configured: boolean;
  step: TelegramAuthStep;
  connected: boolean;
  account: TelegramAccountProfile | null;
  pendingPhone?: string | null;
  codeTypeLabel?: string | null;
  passwordHint?: string | null;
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
