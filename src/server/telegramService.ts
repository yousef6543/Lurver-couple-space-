import fs from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';
import { TelegramClient, Api, helpers as Helpers, sessions } from 'telegram';
import { computeCheck } from 'telegram/Password.js';
import { NewMessage } from 'telegram/events/index.js';
import { CustomFile } from 'telegram/client/uploads.js';
import {
  buildTelegramQrLoginUrl,
  decryptTelegramSession,
  describeTelegramSentCode,
  encryptTelegramSession,
  extractTelegramMigrateDc,
  isValidEmojiReaction,
  isValidTelegramAvatarTarget,
  isValidTelegramPeerId,
  normalizeEmojiInput,
  normalizeTelegramCode,
  normalizeTelegramPhone,
  sanitizeDownloadFilename,
  validateTelegramGeoInput,
  validateTelegramPollInput,
  type TelegramAccountProfile,
  type TelegramChatInfo,
  type TelegramDialogSummary,
  type TelegramDialogType,
  type TelegramGeoData,
  type TelegramMediaKind,
  type TelegramMessageItem,
  type TelegramPinnedPreview,
  type TelegramPollData,
  type TelegramQrLoginPayload,
  type TelegramReactionCount,
  type TelegramSavedGif,
  type TelegramStatusPayload,
  type TelegramTopicSummary,
} from '../utils/telegramLogic.ts';

const { StringSession } = sessions;

const DATA_DIR = path.resolve('.couple-space-data');
const SESSIONS_FILE = path.join(DATA_DIR, 'telegram-sessions.enc.json');
const MAX_DOWNLOAD_BYTES = 15 * 1024 * 1024; // 15 MB cap per media proxy request
const SEND_CODE_COOLDOWN_MS = 5_000;
const AVATAR_FOUND_TTL_MS = 15 * 60 * 1000;
const AVATAR_MISSING_TTL_MS = 5 * 60 * 1000;
const MAX_AVATAR_CACHE_ENTRIES = 500;

interface PendingAuthSession {
  client: TelegramClient;
  phoneNumber: string;
  phoneCodeHash: string;
  codeTypeLabel: string;
  codeDeliveryHint: string;
  nextTypeLabel: string | null;
  canResend: boolean;
  resendAvailableAt: number | null;
  step: 'awaiting_code' | 'awaiting_password';
  passwordHint: string | null;
  createdAt: number;
}

interface PendingQrSession {
  client: TelegramClient;
  loginUrl: string;
  qrDataUrl: string;
  expiresAt: number;
  createdAt: number;
}

interface ActiveTelegramSession {
  client: TelegramClient;
  account: TelegramAccountProfile;
  listenerAttached: boolean;
}

export type TelegramRealtimeEvent =
  | { type: 'NEW_MESSAGE'; message: TelegramMessageItem }
  | { type: 'STATUS'; status: TelegramStatusPayload };

export class TelegramService {
  private readonly sessionSecret: string;
  private readonly encryptedSessions = new Map<string, string>();
  private readonly activeClients = new Map<string, ActiveTelegramSession>();
  private readonly pendingAuth = new Map<string, PendingAuthSession>();
  private readonly pendingQr = new Map<string, PendingQrSession>();
  private readonly lastSendCodeAt = new Map<string, number>();
  private readonly eventListeners = new Map<string, Set<(ev: TelegramRealtimeEvent) => void>>();
  private readonly avatarCache = new Map<
    string,
    { data: { buffer: Buffer; mimeType: string } | null; expiresAt: number }
  >();
  private readonly unreadSummaryCache = new Map<
    string,
    { unreadTotal: number; unreadDialogs: number; expiresAt: number }
  >();

  constructor(sessionSecret: string) {
    this.sessionSecret = sessionSecret;
    this.loadPersistedSessions();
  }

  private getCredentials(): { apiId: number; apiHash: string } | null {
    const rawId = (process.env.TELEGRAM_API_ID || '').trim();
    const rawHash = (process.env.TELEGRAM_API_HASH || '').trim();
    const apiId = Number.parseInt(rawId, 10);
    if (!Number.isFinite(apiId) || apiId <= 0 || !rawHash) {
      return null;
    }
    return { apiId, apiHash: rawHash };
  }

  isConfigured(): boolean {
    return this.getCredentials() !== null;
  }

  private loadPersistedSessions() {
    try {
      if (!fs.existsSync(SESSIONS_FILE)) return;
      const raw = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8')) as Record<string, string>;
      if (raw && typeof raw === 'object') {
        for (const [uid, enc] of Object.entries(raw)) {
          if (typeof uid === 'string' && typeof enc === 'string' && enc.includes('.')) {
            this.encryptedSessions.set(uid, enc);
          }
        }
      }
    } catch {
      // Ignore unreadable or missing session file
    }
  }

  private persistSessions() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const obj: Record<string, string> = {};
      for (const [uid, enc] of this.encryptedSessions.entries()) {
        obj[uid] = enc;
      }
      fs.writeFileSync(SESSIONS_FILE, JSON.stringify(obj, null, 2), 'utf8');
    } catch {
      // Gracefully fall back to in-memory only when filesystem is read-only
    }
  }

  private saveUserSession(uid: string, plainSession: string) {
    const encrypted = encryptTelegramSession(plainSession, this.sessionSecret);
    this.encryptedSessions.set(uid, encrypted);
    this.persistSessions();
  }

  private removeUserSession(uid: string) {
    this.encryptedSessions.delete(uid);
    this.persistSessions();
  }

  subscribe(uid: string, listener: (ev: TelegramRealtimeEvent) => void): () => void {
    let set = this.eventListeners.get(uid);
    if (!set) {
      set = new Set();
      this.eventListeners.set(uid, set);
    }
    set.add(listener);
    return () => {
      const current = this.eventListeners.get(uid);
      if (current) {
        current.delete(listener);
        if (current.size === 0) {
          this.eventListeners.delete(uid);
        }
      }
    };
  }

  private emit(uid: string, event: TelegramRealtimeEvent) {
    const set = this.eventListeners.get(uid);
    if (!set || set.size === 0) return;
    for (const fn of set) {
      try {
        fn(event);
      } catch {
        // Ignore individual listener failures
      }
    }
  }

  private async createClient(sessionStr: string): Promise<TelegramClient> {
    const creds = this.getCredentials();
    if (!creds) {
      throw new Error('TELEGRAM_NOT_CONFIGURED');
    }
    const client = new TelegramClient(new StringSession(sessionStr), creds.apiId, creds.apiHash, {
      connectionRetries: 5,
      useWSS: false,
      deviceModel: 'Desktop Web',
      systemVersion: 'Linux x86_64',
      appVersion: '2.0.0',
      langCode: 'en',
      systemLangCode: 'en',
    });
    // Silence verbose GramJS internal logs so no sensitive payload ever hits stdout
    try {
      client.setLogLevel('none' as Parameters<TelegramClient['setLogLevel']>[0]);
    } catch {
      // Ignore if setLogLevel signature varies
    }
    await client.connect();
    return client;
  }

  private formatAccountProfile(me: Api.User, about?: string | null): TelegramAccountProfile {
    const firstName = me.firstName || '';
    const lastName = me.lastName || '';
    const fullName = `${firstName} ${lastName}`.trim() || me.username || 'Telegram User';
    return {
      id: String(me.id),
      firstName,
      lastName,
      fullName,
      username: me.username || null,
      phone: me.phone ? `+${String(me.phone).replace(/^\+/, '')}` : null,
      about: about ?? null,
      isPremium: Boolean(me.premium),
    };
  }

  private attachRealtimeListener(uid: string, active: ActiveTelegramSession) {
    if (active.listenerAttached) return;
    active.listenerAttached = true;
    active.client.addEventHandler(
      async (event: { message?: Api.Message }) => {
        try {
          const msg = event?.message;
          if (!msg) return;
          const peerId = this.extractPeerIdFromMessage(msg);
          if (!peerId) return;
          const mapped = await this.mapMessage(active.client, peerId, msg);
          this.emit(uid, { type: 'NEW_MESSAGE', message: mapped });
        } catch {
          // Ignore malformed incoming update
        }
      },
      new NewMessage({})
    );
  }

  private async ensureActiveClient(uid: string): Promise<ActiveTelegramSession | null> {
    const existing = this.activeClients.get(uid);
    if (existing) {
      if (!existing.client.connected) {
        await existing.client.connect();
      }
      return existing;
    }

    const encrypted = this.encryptedSessions.get(uid);
    if (!encrypted || !this.isConfigured()) {
      return null;
    }

    const plainSession = decryptTelegramSession(encrypted, this.sessionSecret);
    if (!plainSession) {
      this.removeUserSession(uid);
      return null;
    }

    try {
      const client = await this.createClient(plainSession);
      const authorized = await client.isUserAuthorized();
      if (!authorized) {
        await client.disconnect().catch(() => {});
        this.removeUserSession(uid);
        return null;
      }
      const me = (await client.getMe()) as Api.User;
      const account = this.formatAccountProfile(me);
      const active: ActiveTelegramSession = {
        client,
        account,
        listenerAttached: false,
      };
      this.attachRealtimeListener(uid, active);
      this.activeClients.set(uid, active);
      return active;
    } catch {
      return null;
    }
  }

  async getStatus(uid: string): Promise<TelegramStatusPayload> {
    const configured = this.isConfigured();
    if (!configured) {
      return {
        configured: false,
        step: 'disconnected',
        connected: false,
        account: null,
      };
    }

    const active = await this.ensureActiveClient(uid);
    if (active) {
      return {
        configured: true,
        step: 'connected',
        connected: true,
        account: active.account,
      };
    }

    const pending = this.pendingAuth.get(uid);
    if (pending) {
      // Expire stale pending auth after 10 minutes
      if (Date.now() - pending.createdAt > 10 * 60 * 1000) {
        await pending.client.disconnect().catch(() => {});
        this.pendingAuth.delete(uid);
      } else {
        return {
          configured: true,
          step: pending.step,
          connected: false,
          account: null,
          pendingPhone: pending.phoneNumber,
          codeTypeLabel: pending.codeTypeLabel,
          codeDeliveryHint: pending.codeDeliveryHint,
          nextTypeLabel: pending.nextTypeLabel,
          canResend: pending.canResend,
          resendAvailableAt: pending.resendAvailableAt,
          passwordHint: pending.passwordHint,
        };
      }
    }

    return {
      configured: true,
      step: 'disconnected',
      connected: false,
      account: null,
    };
  }

  private async invokeSendCodeWithDcMigration(
    client: TelegramClient,
    creds: { apiId: number; apiHash: string },
    phoneNumber: string
  ): Promise<Api.auth.TypeSentCode> {
    const invokeOnce = () =>
      client.invoke(
        new Api.auth.SendCode({
          phoneNumber,
          apiId: creds.apiId,
          apiHash: creds.apiHash,
          settings: new Api.CodeSettings({
            allowFlashcall: false,
            currentNumber: false,
            allowAppHash: false,
            allowMissedCall: false,
          }),
        })
      );

    try {
      return await invokeOnce();
    } catch (err) {
      const dcId = extractTelegramMigrateDc(this.extractRawErrorMessage(err));
      if (dcId) {
        const switchable = client as unknown as { _switchDC?: (dc: number) => Promise<void> };
        if (typeof switchable._switchDC === 'function') {
          await switchable._switchDC(dcId);
          return await invokeOnce();
        }
      }
      throw err;
    }
  }

  private buildSentCodePendingStatus(pending: PendingAuthSession): TelegramStatusPayload {
    return {
      configured: true,
      step: pending.step,
      connected: false,
      account: null,
      pendingPhone: pending.phoneNumber,
      codeTypeLabel: pending.codeTypeLabel,
      codeDeliveryHint: pending.codeDeliveryHint,
      nextTypeLabel: pending.nextTypeLabel,
      canResend: pending.canResend,
      resendAvailableAt: pending.resendAvailableAt,
      passwordHint: pending.passwordHint,
    };
  }

  async sendCode(uid: string, rawPhone: string): Promise<TelegramStatusPayload> {
    const creds = this.getCredentials();
    if (!creds) {
      throw new Error('Telegram API credentials are not configured on the server yet.');
    }
    const phoneNumber = normalizeTelegramPhone(rawPhone);
    if (!phoneNumber) {
      throw new Error('Enter a valid international phone number including country code (e.g. +201001234567).');
    }

    const lastSent = this.lastSendCodeAt.get(uid) || 0;
    if (Date.now() - lastSent < SEND_CODE_COOLDOWN_MS) {
      throw new Error('Please wait a few seconds before requesting another verification code.');
    }

    // Disconnect any previous pending client or QR session
    await this.cleanupPendingQr(uid);
    const prevPending = this.pendingAuth.get(uid);
    if (prevPending) {
      await prevPending.client.disconnect().catch(() => {});
      this.pendingAuth.delete(uid);
    }

    const client = await this.createClient('');
    try {
      const sent = await this.invokeSendCodeWithDcMigration(client, creds, phoneNumber);
      if (sent.className === 'auth.SentCodeSuccess') {
        return await this.finalizeAuthenticatedClient(uid, client);
      }

      const sentObj = sent as Api.auth.SentCode;
      const phoneCodeHash = sentObj.phoneCodeHash;
      if (!phoneCodeHash) {
        throw new Error('Telegram did not return a verification code hash.');
      }

      const info = describeTelegramSentCode(sentObj.type?.className, sentObj.nextType?.className);
      const timeoutSec = Math.max(15, Math.min(180, Number(sentObj.timeout) || 60));
      const now = Date.now();
      this.lastSendCodeAt.set(uid, now);

      const pending: PendingAuthSession = {
        client,
        phoneNumber,
        phoneCodeHash,
        codeTypeLabel: info.codeTypeLabel,
        codeDeliveryHint: info.codeDeliveryHint,
        nextTypeLabel: info.nextTypeLabel,
        canResend: info.canResend,
        resendAvailableAt: now + timeoutSec * 1000,
        step: 'awaiting_code',
        passwordHint: null,
        createdAt: now,
      };
      this.pendingAuth.set(uid, pending);

      const status = this.buildSentCodePendingStatus(pending);
      this.emit(uid, { type: 'STATUS', status });
      return status;
    } catch (err) {
      await client.disconnect().catch(() => {});
      throw new Error(this.humanizeTelegramError(err));
    }
  }

  async resendCode(uid: string): Promise<TelegramStatusPayload> {
    const pending = this.pendingAuth.get(uid);
    if (!pending || pending.step !== 'awaiting_code') {
      throw new Error('No pending phone login found. Enter your phone number to request a code.');
    }
    try {
      const resent = await pending.client.invoke(
        new Api.auth.ResendCode({
          phoneNumber: pending.phoneNumber,
          phoneCodeHash: pending.phoneCodeHash,
        })
      );
      if (resent.className === 'auth.SentCodeSuccess') {
        return await this.finalizeAuthenticatedClient(uid, pending.client);
      }
      const sentObj = resent as Api.auth.SentCode;
      if (sentObj.phoneCodeHash) {
        pending.phoneCodeHash = sentObj.phoneCodeHash;
      }
      const info = describeTelegramSentCode(sentObj.type?.className, sentObj.nextType?.className);
      const timeoutSec = Math.max(15, Math.min(180, Number(sentObj.timeout) || 60));
      pending.codeTypeLabel = info.codeTypeLabel;
      pending.codeDeliveryHint = info.codeDeliveryHint;
      pending.nextTypeLabel = info.nextTypeLabel;
      pending.canResend = info.canResend;
      pending.resendAvailableAt = Date.now() + timeoutSec * 1000;

      const status = this.buildSentCodePendingStatus(pending);
      this.emit(uid, { type: 'STATUS', status });
      return status;
    } catch (err) {
      throw new Error(this.humanizeTelegramError(err));
    }
  }

  private async cleanupPendingQr(uid: string): Promise<void> {
    const existing = this.pendingQr.get(uid);
    if (existing) {
      await existing.client.disconnect().catch(() => {});
      this.pendingQr.delete(uid);
    }
  }

  async startQrLogin(uid: string): Promise<TelegramQrLoginPayload> {
    const creds = this.getCredentials();
    if (!creds) {
      throw new Error('Telegram API credentials are not configured on the server yet.');
    }

    // If already connected, return connected immediately
    const active = await this.ensureActiveClient(uid);
    if (active) {
      return {
        status: 'connected',
        telegramStatus: {
          configured: true,
          step: 'connected',
          connected: true,
          account: active.account,
        },
      };
    }

    await this.cleanupPendingQr(uid);
    const prevPending = this.pendingAuth.get(uid);
    if (prevPending) {
      await prevPending.client.disconnect().catch(() => {});
      this.pendingAuth.delete(uid);
    }

    const client = await this.createClient('');
    try {
      const exported = await client.invoke(
        new Api.auth.ExportLoginToken({
          apiId: creds.apiId,
          apiHash: creds.apiHash,
          exceptIds: [],
        })
      );

      if (exported.className === 'auth.LoginTokenSuccess') {
        const status = await this.finalizeAuthenticatedClient(uid, client);
        return { status: 'connected', telegramStatus: status };
      }

      if (exported.className === 'auth.LoginToken') {
        const tokenObj = exported as Api.auth.LoginToken;
        const loginUrl = buildTelegramQrLoginUrl(tokenObj.token);
        const qrDataUrl = await QRCode.toDataURL(loginUrl, {
          width: 260,
          margin: 2,
          errorCorrectionLevel: 'M',
          color: { dark: '#0f172a', light: '#ffffff' },
        });
        const expiresAt = Number(tokenObj.expires) * 1000 || Date.now() + 30_000;
        this.pendingQr.set(uid, {
          client,
          loginUrl,
          qrDataUrl,
          expiresAt,
          createdAt: Date.now(),
        });
        return {
          status: 'pending',
          loginUrl,
          qrDataUrl,
          expiresAt,
        };
      }

      throw new Error('Unexpected Telegram QR response. Please try again.');
    } catch (err) {
      await client.disconnect().catch(() => {});
      throw new Error(this.humanizeTelegramError(err));
    }
  }

  async pollQrLogin(uid: string): Promise<TelegramQrLoginPayload> {
    const creds = this.getCredentials();
    if (!creds) {
      throw new Error('Telegram API credentials are not configured on the server yet.');
    }

    const active = await this.ensureActiveClient(uid);
    if (active) {
      return {
        status: 'connected',
        telegramStatus: {
          configured: true,
          step: 'connected',
          connected: true,
          account: active.account,
        },
      };
    }

    const qrSession = this.pendingQr.get(uid);
    if (!qrSession) {
      return { status: 'expired' };
    }

    try {
      const result = await qrSession.client.invoke(
        new Api.auth.ExportLoginToken({
          apiId: creds.apiId,
          apiHash: creds.apiHash,
          exceptIds: [],
        })
      );

      if (result.className === 'auth.LoginTokenMigrateTo') {
        const mig = result as Api.auth.LoginTokenMigrateTo;
        const switchable = qrSession.client as unknown as { _switchDC?: (dc: number) => Promise<void> };
        if (typeof switchable._switchDC === 'function') {
          await switchable._switchDC(mig.dcId);
        }
        const imported = await qrSession.client.invoke(
          new Api.auth.ImportLoginToken({ token: mig.token })
        );
        if (imported.className === 'auth.LoginTokenSuccess') {
          this.pendingQr.delete(uid);
          const status = await this.finalizeAuthenticatedClient(uid, qrSession.client);
          return { status: 'connected', telegramStatus: status };
        }
      } else if (result.className === 'auth.LoginTokenSuccess') {
        this.pendingQr.delete(uid);
        const status = await this.finalizeAuthenticatedClient(uid, qrSession.client);
        return { status: 'connected', telegramStatus: status };
      } else if (result.className === 'auth.LoginToken') {
        const tokenObj = result as Api.auth.LoginToken;
        const loginUrl = buildTelegramQrLoginUrl(tokenObj.token);
        const expiresAt = Number(tokenObj.expires) * 1000 || Date.now() + 30_000;
        if (loginUrl !== qrSession.loginUrl) {
          qrSession.loginUrl = loginUrl;
          qrSession.qrDataUrl = await QRCode.toDataURL(loginUrl, {
            width: 260,
            margin: 2,
            errorCorrectionLevel: 'M',
            color: { dark: '#0f172a', light: '#ffffff' },
          });
        }
        qrSession.expiresAt = expiresAt;
        return {
          status: 'pending',
          loginUrl: qrSession.loginUrl,
          qrDataUrl: qrSession.qrDataUrl,
          expiresAt: qrSession.expiresAt,
        };
      }

      return {
        status: 'pending',
        loginUrl: qrSession.loginUrl,
        qrDataUrl: qrSession.qrDataUrl,
        expiresAt: qrSession.expiresAt,
      };
    } catch (err) {
      const rawMsg = this.extractRawErrorMessage(err);
      if (rawMsg.includes('SESSION_PASSWORD_NEEDED')) {
        // Move QR client into pendingAuth awaiting 2FA cloud password
        this.pendingQr.delete(uid);
        let hint: string | null = null;
        try {
          const pwd = await qrSession.client.invoke(new Api.account.GetPassword());
          hint = pwd.hint || null;
        } catch {
          // Optional
        }
        const pending: PendingAuthSession = {
          client: qrSession.client,
          phoneNumber: 'QR Login',
          phoneCodeHash: '',
          codeTypeLabel: 'QR Code Scan',
          codeDeliveryHint: 'Enter your Telegram Two-Step Verification password to finish linking.',
          nextTypeLabel: null,
          canResend: false,
          resendAvailableAt: null,
          step: 'awaiting_password',
          passwordHint: hint,
          createdAt: Date.now(),
        };
        this.pendingAuth.set(uid, pending);
        const status = this.buildSentCodePendingStatus(pending);
        this.emit(uid, { type: 'STATUS', status });
        return { status: 'awaiting_password', telegramStatus: status };
      }

      await this.cleanupPendingQr(uid);
      throw new Error(this.humanizeTelegramError(err));
    }
  }

  private async finalizeAuthenticatedClient(uid: string, client: TelegramClient): Promise<TelegramStatusPayload> {
    const saved = client.session.save() as unknown;
    const sessionStr = typeof saved === 'string' ? saved : '';
    if (sessionStr) {
      this.saveUserSession(uid, sessionStr);
    }
    const me = (await client.getMe()) as Api.User;
    const account = this.formatAccountProfile(me);
    this.pendingAuth.delete(uid);

    const existing = this.activeClients.get(uid);
    if (existing && existing.client !== client) {
      await existing.client.disconnect().catch(() => {});
    }

    const active: ActiveTelegramSession = {
      client,
      account,
      listenerAttached: false,
    };
    this.attachRealtimeListener(uid, active);
    this.activeClients.set(uid, active);

    const status: TelegramStatusPayload = {
      configured: true,
      step: 'connected',
      connected: true,
      account,
    };
    this.emit(uid, { type: 'STATUS', status });
    return status;
  }

  async verifyCode(uid: string, rawCode: string): Promise<TelegramStatusPayload> {
    const pending = this.pendingAuth.get(uid);
    if (!pending) {
      throw new Error('No active login session found. Please enter your phone number again.');
    }
    const phoneCode = normalizeTelegramCode(rawCode);
    if (!phoneCode) {
      throw new Error('Enter the numeric verification code sent by Telegram.');
    }

    try {
      await pending.client.invoke(
        new Api.auth.SignIn({
          phoneNumber: pending.phoneNumber,
          phoneCodeHash: pending.phoneCodeHash,
          phoneCode,
        })
      );
      return await this.finalizeAuthenticatedClient(uid, pending.client);
    } catch (err) {
      const errMsg = this.extractRawErrorMessage(err);
      if (errMsg.includes('SESSION_PASSWORD_NEEDED')) {
        let hint: string | null = null;
        try {
          const pwd = await pending.client.invoke(new Api.account.GetPassword());
          hint = pwd.hint || null;
        } catch {
          // Hint is optional
        }
        pending.step = 'awaiting_password';
        pending.passwordHint = hint;
        const status: TelegramStatusPayload = {
          configured: true,
          step: 'awaiting_password',
          connected: false,
          account: null,
          pendingPhone: pending.phoneNumber,
          passwordHint: hint,
        };
        this.emit(uid, { type: 'STATUS', status });
        return status;
      }
      throw new Error(this.humanizeTelegramError(err));
    }
  }

  async verifyPassword(uid: string, password: string): Promise<TelegramStatusPayload> {
    const pending = this.pendingAuth.get(uid);
    if (!pending || pending.step !== 'awaiting_password') {
      throw new Error('Two-step verification is not pending. Please start Telegram login again.');
    }
    if (!password || typeof password !== 'string') {
      throw new Error('Please enter your Telegram Two-Step Verification password.');
    }

    try {
      const passwordInfo = await pending.client.invoke(new Api.account.GetPassword());
      const srp = await computeCheck(passwordInfo, password);
      await pending.client.invoke(new Api.auth.CheckPassword({ password: srp }));
      return await this.finalizeAuthenticatedClient(uid, pending.client);
    } catch (err) {
      throw new Error(this.humanizeTelegramError(err));
    }
  }

  async cancelPendingAuth(uid: string): Promise<TelegramStatusPayload> {
    await this.cleanupPendingQr(uid);
    const pending = this.pendingAuth.get(uid);
    if (pending) {
      await pending.client.disconnect().catch(() => {});
      this.pendingAuth.delete(uid);
    }
    return this.getStatus(uid);
  }

  async logout(uid: string): Promise<TelegramStatusPayload> {
    const pending = this.pendingAuth.get(uid);
    if (pending) {
      await pending.client.disconnect().catch(() => {});
      this.pendingAuth.delete(uid);
    }

    const active = this.activeClients.get(uid);
    if (active) {
      try {
        await active.client.invoke(new Api.auth.LogOut());
      } catch {
        // Ignore if session already terminated on Telegram side
      }
      await active.client.disconnect().catch(() => {});
      this.activeClients.delete(uid);
    }

    this.removeUserSession(uid);
    const status: TelegramStatusPayload = {
      configured: this.isConfigured(),
      step: 'disconnected',
      connected: false,
      account: null,
    };
    this.emit(uid, { type: 'STATUS', status });
    return status;
  }

  private async requireClient(uid: string): Promise<ActiveTelegramSession> {
    const active = await this.ensureActiveClient(uid);
    if (!active) {
      throw new Error('NOT_CONNECTED');
    }
    return active;
  }

  private extractPeerIdFromMessage(msg: Api.Message): string | null {
    const peer = msg.peerId as
      | { userId?: unknown; chatId?: unknown; channelId?: unknown }
      | undefined;
    if (!peer) return null;
    if (peer.userId !== undefined) return String(peer.userId);
    if (peer.chatId !== undefined) return `-${String(peer.chatId)}`;
    if (peer.channelId !== undefined) return `-100${String(peer.channelId)}`;
    return null;
  }

  private async resolvePeer(client: TelegramClient, peerId: string) {
    if (!isValidTelegramPeerId(peerId)) {
      throw new Error('Invalid Telegram chat identifier.');
    }
    if (/^-?\d+$/.test(peerId)) {
      return await client.getInputEntity(BigInt(peerId) as unknown as string);
    }
    return await client.getInputEntity(peerId);
  }

  async listDialogs(uid: string, limit = 60): Promise<TelegramDialogSummary[]> {
    const { client, account } = await this.requireClient(uid);
    const safeLimit = Math.min(Math.max(Number(limit) || 60, 1), 100);
    const dialogs = await client.getDialogs({ limit: safeLimit });

    return dialogs.map((d) => {
      const entity = d.entity as
        | (Api.User & { title?: string; participantsCount?: number; broadcast?: boolean; megagroup?: boolean })
        | (Api.Channel & { firstName?: string; lastName?: string })
        | (Api.Chat & { username?: string; broadcast?: boolean; megagroup?: boolean })
        | undefined;

      let type: TelegramDialogType = 'user';
      if (d.isChannel && !(entity as Api.Channel | undefined)?.megagroup) {
        type = 'channel';
      } else if (d.isGroup || (entity as Api.Channel | undefined)?.megagroup) {
        type = 'group';
      }

      const rawId = d.id ? String(d.id) : '';
      const isSavedMessages = type === 'user' && rawId === account.id;
      const title = isSavedMessages ? 'Saved Messages' : d.title || d.name || 'Telegram Chat';
      const username = (entity as { username?: string } | undefined)?.username || null;
      const lastMsg = d.message as Api.Message | undefined;
      const lastMessageText = lastMsg
        ? this.summarizeMessageText(lastMsg)
        : '';
      const lastMessageDate = d.date ? Number(d.date) * 1000 : Date.now();
      const muteUntil = (d.dialog as { notifySettings?: { muteUntil?: number } } | undefined)?.notifySettings?.muteUntil;
      const muted = Boolean(muteUntil && muteUntil > Math.floor(Date.now() / 1000));

      return {
        peerId: rawId,
        title,
        username,
        type,
        unreadCount: Number(d.unreadCount || 0),
        pinned: Boolean(d.pinned),
        archived: Boolean(d.archived),
        muted,
        lastMessageText,
        lastMessageDate,
        lastMessageOut: Boolean(lastMsg?.out),
        isSavedMessages,
        membersCount: (entity as { participantsCount?: number } | undefined)?.participantsCount,
        verified: Boolean((entity as { verified?: boolean } | undefined)?.verified),
      };
    });
  }

  async searchGlobal(uid: string, query: string): Promise<TelegramDialogSummary[]> {
    const { client } = await this.requireClient(uid);
    const cleaned = String(query || '').trim().slice(0, 64);
    if (cleaned.length < 2) return [];

    const result = await client.invoke(new Api.contacts.Search({ q: cleaned, limit: 20 }));
    const items: TelegramDialogSummary[] = [];
    const seen = new Set<string>();

    for (const u of result.users || []) {
      if (!(u instanceof Api.User)) continue;
      const peerId = String(u.id);
      if (seen.has(peerId)) continue;
      seen.add(peerId);
      const title = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.username || 'Telegram User';
      items.push({
        peerId,
        title,
        username: u.username || null,
        type: 'user',
        unreadCount: 0,
        pinned: false,
        archived: false,
        muted: false,
        lastMessageText: u.username ? `@${u.username}` : 'Telegram contact',
        lastMessageDate: Date.now(),
        lastMessageOut: false,
        verified: Boolean(u.verified),
      });
    }

    for (const c of result.chats || []) {
      const isChannel = c instanceof Api.Channel;
      const peerId = isChannel ? `-100${String(c.id)}` : `-${String(c.id)}`;
      if (seen.has(peerId)) continue;
      seen.add(peerId);
      const isGroup = !(isChannel && !c.megagroup);
      items.push({
        peerId,
        title: (c as { title?: string }).title || 'Telegram Chat',
        username: (c as { username?: string }).username || null,
        type: isGroup ? 'group' : 'channel',
        unreadCount: 0,
        pinned: false,
        archived: false,
        muted: false,
        lastMessageText: (c as { username?: string }).username
          ? `@${(c as { username?: string }).username}`
          : isGroup
            ? 'Group'
            : 'Channel',
        lastMessageDate: Date.now(),
        lastMessageOut: false,
        membersCount: (c as { participantsCount?: number }).participantsCount,
        verified: Boolean((c as { verified?: boolean }).verified),
      });
    }

    return items;
  }

  private detectMediaInfo(msg: Api.Message): {
    mediaKind: TelegramMediaKind;
    mediaFileName: string | null;
    mediaMimeType: string | null;
    mediaSize: number | null;
    mediaDurationSec: number | null;
  } {
    const media = msg.media;
    if (!media) {
      return { mediaKind: null, mediaFileName: null, mediaMimeType: null, mediaSize: null, mediaDurationSec: null };
    }
    if (media instanceof Api.MessageMediaPhoto) {
      return {
        mediaKind: 'photo',
        mediaFileName: `photo_${msg.id}.jpg`,
        mediaMimeType: 'image/jpeg',
        mediaSize: null,
        mediaDurationSec: null,
      };
    }
    if (media instanceof Api.MessageMediaDocument && media.document instanceof Api.Document) {
      const doc = media.document;
      const mimeType = doc.mimeType || 'application/octet-stream';
      const size = doc.size ? Number(doc.size) : null;
      let fileName: string | null = null;
      let mediaKind: TelegramMediaKind = 'document';
      let durationSec: number | null = null;

      for (const attr of doc.attributes || []) {
        if (attr instanceof Api.DocumentAttributeFilename) {
          fileName = attr.fileName || null;
        } else if (attr instanceof Api.DocumentAttributeSticker) {
          mediaKind = 'sticker';
        } else if (attr instanceof Api.DocumentAttributeAnimated) {
          mediaKind = 'gif';
        } else if (attr instanceof Api.DocumentAttributeAudio) {
          mediaKind = attr.voice ? 'voice' : 'audio';
          durationSec = attr.duration ? Number(attr.duration) : null;
        } else if (attr instanceof Api.DocumentAttributeVideo) {
          mediaKind = mediaKind === 'gif' ? 'gif' : 'video';
          durationSec = attr.duration ? Number(attr.duration) : null;
        }
      }

      if (mediaKind === 'document' && mimeType.startsWith('image/')) {
        mediaKind = 'photo';
      }

      return {
        mediaKind,
        mediaFileName: fileName || `file_${msg.id}`,
        mediaMimeType: mimeType,
        mediaSize: size,
        mediaDurationSec: durationSec,
      };
    }
    return { mediaKind: null, mediaFileName: null, mediaMimeType: null, mediaSize: null, mediaDurationSec: null };
  }

  private extractPollData(msg: Api.Message): TelegramPollData | null {
    const media = msg.media;
    if (!(media instanceof Api.MessageMediaPoll) || !(media.poll instanceof Api.Poll)) {
      return null;
    }
    const poll = media.poll;
    const results = media.results as Api.PollResults | undefined;
    const resultList = Array.isArray(results?.results) ? results.results : [];
    const voterMap = new Map<string, { voters: number; chosen: boolean; correct: boolean }>();
    for (const r of resultList) {
      const key = Buffer.from(r.option || []).toString('hex');
      voterMap.set(key, {
        voters: Number(r.voters || 0),
        chosen: Boolean(r.chosen),
        correct: Boolean(r.correct),
      });
    }

    const questionText =
      typeof poll.question === 'string'
        ? poll.question
        : (poll.question as { text?: string } | undefined)?.text || 'Poll';

    const options = (poll.answers || []).map((ans, idx) => {
      const key = Buffer.from(ans.option || []).toString('hex');
      const stats = voterMap.get(key);
      const ansText =
        typeof ans.text === 'string'
          ? ans.text
          : (ans.text as { text?: string } | undefined)?.text || `Option ${idx + 1}`;
      return {
        index: idx,
        optionKey: key,
        text: ansText,
        voters: stats?.voters ?? 0,
        chosen: stats?.chosen ?? false,
        correct: stats?.correct ?? false,
      };
    });

    return {
      id: String(poll.id),
      question: questionText,
      options,
      totalVoters: Number(results?.totalVoters || 0),
      multipleChoice: Boolean(poll.multipleChoice),
      closed: Boolean(poll.closed),
      quiz: Boolean(poll.quiz),
      anonymous: !Boolean(poll.publicVoters),
    };
  }

  private extractGeoData(msg: Api.Message): TelegramGeoData | null {
    const media = msg.media;
    if (!media) return null;
    if (
      media instanceof Api.MessageMediaGeo ||
      media instanceof Api.MessageMediaGeoLive ||
      media instanceof Api.MessageMediaVenue
    ) {
      const gp = media.geo;
      if (gp instanceof Api.GeoPoint) {
        return {
          latitude: Number(gp.lat),
          longitude: Number(gp.long),
          title: media instanceof Api.MessageMediaVenue ? media.title || null : null,
          address: media instanceof Api.MessageMediaVenue ? media.address || null : null,
        };
      }
    }
    return null;
  }

  private summarizeMessageText(msg: Api.Message): string {
    const text = (msg.message || '').trim();
    if (text) return text.slice(0, 140);
    const poll = this.extractPollData(msg);
    if (poll) return `📊 ${poll.question.slice(0, 120)}`;
    const geo = this.extractGeoData(msg);
    if (geo) return geo.title ? `📍 ${geo.title}` : '📍 Location';
    const info = this.detectMediaInfo(msg);
    switch (info.mediaKind) {
      case 'photo':
        return '📷 Photo';
      case 'video':
        return '🎬 Video';
      case 'voice':
        return '🎤 Voice message';
      case 'audio':
        return '🎵 Audio';
      case 'sticker':
        return '✨ Sticker';
      case 'gif':
        return '🎞️ GIF';
      case 'document':
        return `📄 ${info.mediaFileName || 'Document'}`;
      default:
        return 'Message';
    }
  }

  private extractReactions(msg: Api.Message): TelegramReactionCount[] {
    const results = msg.reactions?.results;
    if (!Array.isArray(results)) return [];
    const list: TelegramReactionCount[] = [];
    for (const r of results) {
      const emoticon = (r.reaction as { emoticon?: string } | undefined)?.emoticon;
      if (emoticon) {
        list.push({
          emoji: emoticon,
          count: Number(r.count || 1),
          chosen: r.chosenOrder !== undefined && r.chosenOrder !== null,
        });
      }
    }
    return list;
  }

  private async mapMessage(
    _client: TelegramClient,
    peerId: string,
    msg: Api.Message,
    byId?: Map<number, Api.Message>
  ): Promise<TelegramMessageItem> {
    const sender = msg.sender as (Api.User & { title?: string }) | (Api.Channel & { firstName?: string; lastName?: string }) | undefined;
    let senderName = msg.out ? 'You' : 'Member';
    if (sender) {
      if ('firstName' in sender && (sender.firstName || sender.lastName)) {
        senderName = `${sender.firstName || ''} ${sender.lastName || ''}`.trim();
      } else if ('title' in sender && sender.title) {
        senderName = sender.title;
      } else if ('username' in sender && sender.username) {
        senderName = `@${sender.username}`;
      }
    }

    const replyHeader = msg.replyTo as
      | { replyToMsgId?: number; replyToTopId?: number; forumTopic?: boolean }
      | undefined;
    const replyToMsgId = replyHeader?.replyToMsgId ? Number(replyHeader.replyToMsgId) : null;
    const topicId = replyHeader?.replyToTopId
      ? Number(replyHeader.replyToTopId)
      : replyHeader?.forumTopic && replyToMsgId
        ? replyToMsgId
        : null;
    let replyPreviewText: string | null = null;
    if (replyToMsgId && byId?.has(replyToMsgId)) {
      replyPreviewText = this.summarizeMessageText(byId.get(replyToMsgId)!);
    }

    const fwd = msg.fwdFrom;
    const forwardFromName = fwd?.fromName || null;
    const mediaInfo = this.detectMediaInfo(msg);
    const poll = this.extractPollData(msg);
    const geo = this.extractGeoData(msg);

    return {
      id: Number(msg.id),
      peerId,
      text: msg.message || '',
      date: msg.date ? Number(msg.date) * 1000 : Date.now(),
      out: Boolean(msg.out),
      senderName,
      senderId: msg.senderId ? String(msg.senderId) : null,
      replyToMsgId,
      replyPreviewText,
      topicId,
      forwardFromName,
      edited: Boolean(msg.editDate),
      pinned: Boolean(msg.pinned),
      views: msg.views ? Number(msg.views) : null,
      ...mediaInfo,
      poll,
      geo,
      reactions: this.extractReactions(msg),
    };
  }

  private async extractSentMessageFromUpdates(
    client: TelegramClient,
    peer: Api.TypeEntityLike,
    peerId: string,
    updates: Api.TypeUpdates
  ): Promise<TelegramMessageItem> {
    const updList = (updates as { updates?: Api.TypeUpdate[] } | undefined)?.updates;
    if (Array.isArray(updList)) {
      for (const u of updList) {
        if (
          u instanceof Api.UpdateNewMessage ||
          u instanceof Api.UpdateNewChannelMessage ||
          u instanceof Api.UpdateEditMessage ||
          u instanceof Api.UpdateEditChannelMessage
        ) {
          if (u.message instanceof Api.Message) {
            return this.mapMessage(client, peerId, u.message);
          }
        }
      }
    }
    const latest = await client.getMessages(peer, { limit: 1 });
    if (latest[0] instanceof Api.Message) {
      return this.mapMessage(client, peerId, latest[0]);
    }
    throw new Error('Telegram sent the item, but message details could not be loaded.');
  }

  async getMessages(
    uid: string,
    peerId: string,
    limit = 40,
    offsetId?: number,
    topicId?: number
  ): Promise<TelegramMessageItem[]> {
    const { client } = await this.requireClient(uid);
    const peer = await this.resolvePeer(client, peerId);
    const safeLimit = Math.min(Math.max(Number(limit) || 40, 1), 100);

    let msgs: Api.Message[] = [];
    if (topicId && Number.isInteger(topicId) && topicId > 0) {
      try {
        const replies = (await client.invoke(
          new Api.messages.GetReplies({
            peer,
            msgId: topicId,
            offsetId: offsetId && offsetId > 0 ? offsetId : 0,
            offsetDate: 0,
            addOffset: 0,
            limit: safeLimit,
            maxId: 0,
            minId: 0,
            hash: Helpers.returnBigInt(0),
          })
        )) as Api.messages.TypeMessages;
        const rawList = (replies as { messages?: Api.TypeMessage[] }).messages || [];
        msgs = rawList.filter((m): m is Api.Message => m instanceof Api.Message);
      } catch {
        const fetched = await client.getMessages(peer, {
          limit: safeLimit,
          ...(offsetId && offsetId > 0 ? { offsetId } : {}),
        });
        msgs = fetched.filter((m): m is Api.Message => m instanceof Api.Message);
      }
    } else {
      const fetched = await client.getMessages(peer, {
        limit: safeLimit,
        ...(offsetId && offsetId > 0 ? { offsetId } : {}),
      });
      msgs = fetched.filter((m): m is Api.Message => m instanceof Api.Message);
    }

    const validMsgs = msgs.filter((m): m is Api.Message => Boolean(m && m.id));
    const byId = new Map<number, Api.Message>();
    for (const m of validMsgs) byId.set(Number(m.id), m);

    const mapped = await Promise.all(validMsgs.map((m) => this.mapMessage(client, peerId, m, byId)));
    // Chronological order (oldest -> newest) for smooth chat rendering
    return mapped.reverse();
  }

  async sendMessage(
    uid: string,
    peerId: string,
    rawText: string,
    replyToMsgId?: number,
    topicId?: number,
    options?: { silent?: boolean; scheduleDate?: number }
  ): Promise<TelegramMessageItem> {
    const { client } = await this.requireClient(uid);
    const text = String(rawText || '').trim();
    if (!text || text.length > 4096) {
      throw new Error('Message must be between 1 and 4096 characters.');
    }
    const peer = await this.resolvePeer(client, peerId);
    const effectiveReplyTo =
      replyToMsgId && replyToMsgId > 0
        ? replyToMsgId
        : topicId && topicId > 0
          ? topicId
          : undefined;
    const nowSec = Math.floor(Date.now() / 1000);
    const rawSchedule =
      typeof options?.scheduleDate === 'number' && Number.isFinite(options.scheduleDate)
        ? Math.floor(options.scheduleDate)
        : undefined;
    const validSchedule =
      rawSchedule && rawSchedule > nowSec + 5 && rawSchedule < nowSec + 365 * 86400
        ? rawSchedule
        : undefined;
    const sent = await client.sendMessage(peer, {
      message: text,
      ...(effectiveReplyTo ? { replyTo: effectiveReplyTo } : {}),
      ...(options?.silent ? { silent: true } : {}),
      ...(validSchedule ? { schedule: validSchedule } : {}),
    });
    return this.mapMessage(client, peerId, sent as Api.Message);
  }

  async sendTyping(uid: string, peerId: string): Promise<void> {
    const { client } = await this.requireClient(uid);
    const peer = await this.resolvePeer(client, peerId);
    await client.invoke(
      new Api.messages.SetTyping({
        peer,
        action: new Api.SendMessageTypingAction(),
      })
    );
  }

  async getUnreadSummary(uid: string): Promise<{ connected: boolean; unreadTotal: number; unreadDialogs: number }> {
    if (!this.encryptedSessions.has(uid) && !this.activeClients.has(uid)) {
      return { connected: false, unreadTotal: 0, unreadDialogs: 0 };
    }
    const cached = this.unreadSummaryCache.get(uid);
    if (cached && cached.expiresAt > Date.now()) {
      return {
        connected: true,
        unreadTotal: cached.unreadTotal,
        unreadDialogs: cached.unreadDialogs,
      };
    }
    try {
      const { client } = await this.requireClient(uid);
      const dialogs = await client.getDialogs({ limit: 50 });
      let unreadTotal = 0;
      let unreadDialogs = 0;
      for (const d of dialogs) {
        const count = Number(d.unreadCount || 0);
        if (count > 0) {
          unreadTotal += count;
          unreadDialogs += 1;
        }
      }
      this.unreadSummaryCache.set(uid, {
        unreadTotal,
        unreadDialogs,
        expiresAt: Date.now() + 15_000,
      });
      return { connected: true, unreadTotal, unreadDialogs };
    } catch {
      return { connected: false, unreadTotal: 0, unreadDialogs: 0 };
    }
  }

  async sendMedia(
    uid: string,
    peerId: string,
    opts: {
      buffer: Buffer;
      fileName: string;
      mimeType: string;
      caption?: string;
      replyToMsgId?: number;
      topicId?: number;
      voiceNote?: boolean;
      durationSec?: number;
    }
  ): Promise<TelegramMessageItem> {
    const { client } = await this.requireClient(uid);
    const peer = await this.resolvePeer(client, peerId);
    const file = new CustomFile(opts.fileName, opts.buffer.length, '', opts.buffer);
    const isImage = opts.mimeType.startsWith('image/') && opts.mimeType !== 'image/gif';
    const effectiveReplyTo =
      opts.replyToMsgId && opts.replyToMsgId > 0
        ? opts.replyToMsgId
        : opts.topicId && opts.topicId > 0
          ? opts.topicId
          : undefined;
    const attributes = opts.voiceNote
      ? [
          new Api.DocumentAttributeAudio({
            voice: true,
            duration: Math.max(1, Math.min(3600, Math.round(Number(opts.durationSec) || 2))),
          }),
        ]
      : undefined;

    const sent = await client.sendFile(peer, {
      file,
      caption: (opts.caption || '').trim().slice(0, 1024),
      forceDocument:
        !opts.voiceNote &&
        !isImage &&
        !opts.mimeType.startsWith('video/') &&
        !opts.mimeType.startsWith('audio/'),
      ...(opts.voiceNote ? { voiceNote: true } : {}),
      ...(attributes ? { attributes } : {}),
      ...(effectiveReplyTo ? { replyTo: effectiveReplyTo } : {}),
    });
    return this.mapMessage(client, peerId, sent as Api.Message);
  }

  async editMessage(uid: string, peerId: string, messageId: number, rawText: string): Promise<TelegramMessageItem> {
    const { client } = await this.requireClient(uid);
    const text = String(rawText || '').trim();
    if (!text || text.length > 4096) {
      throw new Error('Edited message must be between 1 and 4096 characters.');
    }
    const peer = await this.resolvePeer(client, peerId);
    const edited = await client.editMessage(peer, { message: messageId, text });
    return this.mapMessage(client, peerId, edited as Api.Message);
  }

  async deleteMessages(uid: string, peerId: string, messageIds: number[], revoke = true): Promise<void> {
    const { client } = await this.requireClient(uid);
    const cleanIds = messageIds.filter((id) => Number.isInteger(id) && id > 0).slice(0, 50);
    if (cleanIds.length === 0) {
      throw new Error('No valid message IDs provided.');
    }
    const peer = await this.resolvePeer(client, peerId);
    await client.deleteMessages(peer, cleanIds, { revoke: Boolean(revoke) });
  }

  async markRead(uid: string, peerId: string): Promise<void> {
    const { client } = await this.requireClient(uid);
    const peer = await this.resolvePeer(client, peerId);
    await client.markAsRead(peer);
  }

  async sendReaction(uid: string, peerId: string, messageId: number, emoji: string): Promise<void> {
    const { client } = await this.requireClient(uid);
    const peer = await this.resolvePeer(client, peerId);
    const cleanEmoji = normalizeEmojiInput(emoji);
    if (!isValidEmojiReaction(cleanEmoji)) {
      throw new Error('Enter a valid Unicode emoji for reactions.');
    }
    await client.invoke(
      new Api.messages.SendReaction({
        peer,
        msgId: messageId,
        reaction: cleanEmoji ? [new Api.ReactionEmoji({ emoticon: cleanEmoji })] : [],
      })
    );
  }

  async pinMessage(uid: string, peerId: string, messageId: number, unpin = false): Promise<void> {
    const { client } = await this.requireClient(uid);
    const peer = await this.resolvePeer(client, peerId);
    await client.invoke(
      new Api.messages.UpdatePinnedMessage({
        peer,
        id: messageId,
        unpin: Boolean(unpin),
      })
    );
  }

  async forwardMessages(
    uid: string,
    fromPeerId: string,
    toPeerId: string,
    messageIds: number[]
  ): Promise<void> {
    const { client } = await this.requireClient(uid);
    const cleanIds = messageIds.filter((id) => Number.isInteger(id) && id > 0).slice(0, 20);
    if (cleanIds.length === 0) {
      throw new Error('Select at least one message to forward.');
    }
    const fromPeer = await this.resolvePeer(client, fromPeerId);
    const toPeer = await this.resolvePeer(client, toPeerId);
    await client.invoke(
      new Api.messages.ForwardMessages({
        fromPeer,
        toPeer,
        id: cleanIds,
        randomId: cleanIds.map(() => Helpers.generateRandomLong()),
      })
    );
  }

  async searchChatMessages(
    uid: string,
    peerId: string,
    query: string,
    limit = 30,
    topicId?: number
  ): Promise<TelegramMessageItem[]> {
    const { client } = await this.requireClient(uid);
    const cleaned = String(query || '').trim().slice(0, 80);
    if (!cleaned) return [];
    const peer = await this.resolvePeer(client, peerId);
    const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 60);
    const result = (await client.invoke(
      new Api.messages.Search({
        peer,
        q: cleaned,
        filter: new Api.InputMessagesFilterEmpty(),
        minDate: 0,
        maxDate: 0,
        offsetId: 0,
        addOffset: 0,
        limit: safeLimit,
        maxId: 0,
        minId: 0,
        hash: Helpers.returnBigInt(0),
        ...(topicId && Number.isInteger(topicId) && topicId > 0 ? { topMsgId: topicId } : {}),
      })
    )) as Api.messages.TypeMessages;

    const rawMsgs = (result as { messages?: Api.TypeMessage[] }).messages || [];
    const valid = rawMsgs.filter((m): m is Api.Message => m instanceof Api.Message && Boolean(m.id));
    const mapped = await Promise.all(valid.map((m) => this.mapMessage(client, peerId, m)));
    return mapped.reverse();
  }

  async sendPoll(
    uid: string,
    peerId: string,
    opts: {
      question: string;
      options: string[];
      multipleChoice?: boolean;
      anonymous?: boolean;
      quiz?: boolean;
      correctIndex?: number | null;
      topicId?: number;
      replyToMsgId?: number;
    }
  ): Promise<TelegramMessageItem> {
    const validated = validateTelegramPollInput(opts);
    if (!validated.ok) {
      throw new Error(validated.error);
    }
    const { client } = await this.requireClient(uid);
    const peer = await this.resolvePeer(client, peerId);

    const poll = new Api.Poll({
      id: Helpers.generateRandomLong(),
      question: new Api.TextWithEntities({ text: validated.question, entities: [] }),
      answers: validated.options.map(
        (optText, idx) =>
          new Api.PollAnswer({
            text: new Api.TextWithEntities({ text: optText, entities: [] }),
            option: Buffer.from([idx]),
          })
      ),
      multipleChoice: validated.multipleChoice,
      publicVoters: !validated.anonymous,
      quiz: validated.quiz,
    });

    const inputMedia = new Api.InputMediaPoll({
      poll,
      ...(validated.quiz && validated.correctIndex !== null
        ? { correctAnswers: [Buffer.from([validated.correctIndex])] }
        : {}),
    });

    const effectiveReplyTo =
      opts.replyToMsgId && opts.replyToMsgId > 0
        ? opts.replyToMsgId
        : opts.topicId && opts.topicId > 0
          ? opts.topicId
          : undefined;

    const updates = await client.invoke(
      new Api.messages.SendMedia({
        peer,
        media: inputMedia,
        message: '',
        randomId: Helpers.generateRandomLong(),
        ...(effectiveReplyTo
          ? { replyTo: new Api.InputReplyToMessage({ replyToMsgId: effectiveReplyTo }) }
          : {}),
      })
    );
    return this.extractSentMessageFromUpdates(client, peer, peerId, updates);
  }

  async votePoll(
    uid: string,
    peerId: string,
    messageId: number,
    optionIndices: number[]
  ): Promise<TelegramMessageItem> {
    const { client } = await this.requireClient(uid);
    const peer = await this.resolvePeer(client, peerId);
    const msgs = await client.getMessages(peer, { ids: [messageId] });
    const msg = msgs[0] as Api.Message | undefined;
    if (!msg || !(msg.media instanceof Api.MessageMediaPoll) || !(msg.media.poll instanceof Api.Poll)) {
      throw new Error('Poll message was not found.');
    }
    const answers = msg.media.poll.answers || [];
    const optionBytes: Buffer[] = [];
    for (const idx of optionIndices) {
      if (Number.isInteger(idx) && idx >= 0 && idx < answers.length) {
        optionBytes.push(Buffer.from(answers[idx].option));
      }
    }

    await client.invoke(
      new Api.messages.SendVote({
        peer,
        msgId: messageId,
        options: optionBytes,
      })
    );

    const updated = await client.getMessages(peer, { ids: [messageId] });
    if (updated[0] instanceof Api.Message) {
      return this.mapMessage(client, peerId, updated[0]);
    }
    return this.mapMessage(client, peerId, msg);
  }

  async sendLocation(
    uid: string,
    peerId: string,
    rawLat: unknown,
    rawLng: unknown,
    replyToMsgId?: number,
    topicId?: number
  ): Promise<TelegramMessageItem> {
    const validated = validateTelegramGeoInput(rawLat, rawLng);
    if (!validated.ok) {
      throw new Error(validated.error);
    }
    const { client } = await this.requireClient(uid);
    const peer = await this.resolvePeer(client, peerId);
    const effectiveReplyTo =
      replyToMsgId && replyToMsgId > 0
        ? replyToMsgId
        : topicId && topicId > 0
          ? topicId
          : undefined;

    const updates = await client.invoke(
      new Api.messages.SendMedia({
        peer,
        media: new Api.InputMediaGeoPoint({
          geoPoint: new Api.InputGeoPoint({
            lat: validated.latitude,
            long: validated.longitude,
          }),
        }),
        message: '',
        randomId: Helpers.generateRandomLong(),
        ...(effectiveReplyTo
          ? { replyTo: new Api.InputReplyToMessage({ replyToMsgId: effectiveReplyTo }) }
          : {}),
      })
    );
    return this.extractSentMessageFromUpdates(client, peer, peerId, updates);
  }

  async getChatInfo(uid: string, peerId: string): Promise<TelegramChatInfo> {
    const { client, account } = await this.requireClient(uid);
    const peer = await this.resolvePeer(client, peerId);
    const entity = await client.getEntity(peer);

    let title = 'Telegram Chat';
    let username: string | null = null;
    let type: TelegramDialogType = 'user';
    let about: string | null = null;
    let membersCount: number | undefined;
    let muted = false;
    let pinnedMsgId: number | null = null;
    let isForum = false;
    const topics: TelegramTopicSummary[] = [];

    if (entity instanceof Api.User) {
      title =
        String(entity.id) === account.id
          ? 'Saved Messages'
          : `${entity.firstName || ''} ${entity.lastName || ''}`.trim() || entity.username || 'Telegram User';
      username = entity.username || null;
      type = 'user';
      try {
        const full = await client.invoke(new Api.users.GetFullUser({ id: peer }));
        about = full.fullUser?.about || null;
        pinnedMsgId = full.fullUser?.pinnedMsgId || null;
        const muteUntil = full.fullUser?.notifySettings?.muteUntil;
        muted = Boolean(muteUntil && muteUntil > Math.floor(Date.now() / 1000));
      } catch {
        // Optional full metadata
      }
    } else if (entity instanceof Api.Channel) {
      title = entity.title || 'Telegram Chat';
      username = entity.username || null;
      type = entity.megagroup ? 'group' : 'channel';
      isForum = Boolean(entity.forum);
      try {
        const full = await client.invoke(new Api.channels.GetFullChannel({ channel: peer }));
        const chatFull = full.fullChat as Api.ChannelFull;
        about = chatFull?.about || null;
        membersCount = chatFull?.participantsCount ?? entity.participantsCount;
        pinnedMsgId = chatFull?.pinnedMsgId || null;
        const muteUntil = chatFull?.notifySettings?.muteUntil;
        muted = Boolean(muteUntil && muteUntil > Math.floor(Date.now() / 1000));
      } catch {
        // Optional full metadata
      }
      if (isForum) {
        try {
          const forumRes = await client.invoke(
            new Api.channels.GetForumTopics({
              channel: peer,
              offsetDate: 0,
              offsetId: 0,
              offsetTopic: 0,
              limit: 30,
            })
          );
          for (const t of forumRes.topics || []) {
            if (t instanceof Api.ForumTopic) {
              topics.push({
                id: Number(t.id),
                title: t.title || `Topic #${t.id}`,
                unreadCount: Number(t.unreadCount || 0),
                pinned: Boolean(t.pinned),
                closed: Boolean(t.closed),
                iconColor: Number(t.iconColor || 0),
              });
            }
          }
        } catch {
          // Ignore if topics list cannot be fetched
        }
      }
    } else if (entity instanceof Api.Chat) {
      title = entity.title || 'Group';
      type = 'group';
      membersCount = entity.participantsCount;
      try {
        const full = await client.invoke(new Api.messages.GetFullChat({ chatId: entity.id }));
        const chatFull = full.fullChat as Api.ChatFull;
        about = chatFull?.about || null;
        pinnedMsgId = chatFull?.pinnedMsgId || null;
        const muteUntil = chatFull?.notifySettings?.muteUntil;
        muted = Boolean(muteUntil && muteUntil > Math.floor(Date.now() / 1000));
      } catch {
        // Optional full metadata
      }
    }

    let pinnedMessage: TelegramPinnedPreview | null = null;
    try {
      if (pinnedMsgId && pinnedMsgId > 0) {
        const pinnedMsgs = await client.getMessages(peer, { ids: [pinnedMsgId] });
        const pm = pinnedMsgs[0];
        if (pm instanceof Api.Message) {
          const mapped = await this.mapMessage(client, peerId, pm);
          pinnedMessage = {
            id: mapped.id,
            text: mapped.text || this.summarizeMessageText(pm),
            senderName: mapped.senderName,
          };
        }
      }
    } catch {
      // Optional pinned lookup
    }

    return {
      peerId,
      title,
      username,
      type,
      about,
      membersCount,
      muted,
      pinnedMessage,
      isForum,
      topics,
    };
  }

  async toggleMuteChat(uid: string, peerId: string, muted: boolean): Promise<boolean> {
    const { client } = await this.requireClient(uid);
    const peer = await this.resolvePeer(client, peerId);
    const muteUntil = muted ? 2147483647 : 0;
    await client.invoke(
      new Api.account.UpdateNotifySettings({
        peer: new Api.InputNotifyPeer({ peer }),
        settings: new Api.InputPeerNotifySettings({
          muteUntil,
          silent: Boolean(muted),
        }),
      })
    );
    return Boolean(muted);
  }

  async listSavedGifs(uid: string): Promise<TelegramSavedGif[]> {
    const { client } = await this.requireClient(uid);
    const res = await client.invoke(new Api.messages.GetSavedGifs({ hash: Helpers.returnBigInt(0) }));
    if (!(res instanceof Api.messages.SavedGifs)) {
      return [];
    }
    const items: TelegramSavedGif[] = [];
    for (const doc of res.gifs || []) {
      if (!(doc instanceof Api.Document)) continue;
      let width = 200;
      let height = 200;
      for (const attr of doc.attributes || []) {
        if (attr instanceof Api.DocumentAttributeVideo || attr instanceof Api.DocumentAttributeImageSize) {
          width = Number(attr.w || 200);
          height = Number(attr.h || 200);
        }
      }
      items.push({
        id: String(doc.id),
        accessHash: String(doc.accessHash),
        fileReferenceB64: Buffer.from(doc.fileReference || []).toString('base64'),
        mimeType: doc.mimeType || 'video/mp4',
        width,
        height,
      });
    }
    return items.slice(0, 36);
  }

  async downloadSavedGif(
    uid: string,
    docId: string
  ): Promise<{ buffer: Buffer; mimeType: string } | null> {
    const { client } = await this.requireClient(uid);
    const cleanDocId = String(docId || '').trim();
    if (!/^\d{1,24}$/.test(cleanDocId)) {
      throw new Error('Invalid GIF document identifier.');
    }
    const res = await client.invoke(new Api.messages.GetSavedGifs({ hash: Helpers.returnBigInt(0) }));
    if (!(res instanceof Api.messages.SavedGifs)) return null;
    const match = (res.gifs || []).find(
      (d): d is Api.Document => d instanceof Api.Document && String(d.id) === cleanDocId
    );
    if (!match) return null;
    const downloaded = await client.downloadMedia(
      new Api.MessageMediaDocument({ document: match }),
      {}
    );
    if (!downloaded) return null;
    const buffer = Buffer.isBuffer(downloaded) ? downloaded : Buffer.from(downloaded);
    if (buffer.length > MAX_DOWNLOAD_BYTES) return null;
    return {
      buffer,
      mimeType: match.mimeType || 'video/mp4',
    };
  }

  async sendSavedGif(
    uid: string,
    peerId: string,
    opts: {
      docId: string;
      accessHash: string;
      fileReferenceB64: string;
      replyToMsgId?: number;
      topicId?: number;
    }
  ): Promise<TelegramMessageItem> {
    if (!/^\d{1,24}$/.test(opts.docId) || !/^-?\d{1,24}$/.test(opts.accessHash)) {
      throw new Error('Invalid saved GIF reference.');
    }
    const { client } = await this.requireClient(uid);
    const peer = await this.resolvePeer(client, peerId);
    const effectiveReplyTo =
      opts.replyToMsgId && opts.replyToMsgId > 0
        ? opts.replyToMsgId
        : opts.topicId && opts.topicId > 0
          ? opts.topicId
          : undefined;
    const updates = await client.invoke(
      new Api.messages.SendMedia({
        peer,
        media: new Api.InputMediaDocument({
          id: new Api.InputDocument({
            id: Helpers.returnBigInt(opts.docId),
            accessHash: Helpers.returnBigInt(opts.accessHash),
            fileReference: Buffer.from(opts.fileReferenceB64 || '', 'base64'),
          }),
        }),
        message: '',
        randomId: Helpers.generateRandomLong(),
        ...(effectiveReplyTo
          ? { replyTo: new Api.InputReplyToMessage({ replyToMsgId: effectiveReplyTo }) }
          : {}),
      })
    );
    return this.extractSentMessageFromUpdates(client, peer, peerId, updates);
  }

  private detectImageMimeFromBuffer(buf: Buffer): string {
    if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
      return 'image/png';
    }
    if (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'image/webp';
    }
    if (buf.length >= 3 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) {
      return 'image/gif';
    }
    return 'image/jpeg';
  }

  async downloadAvatar(
    uid: string,
    rawTargetPeerId: string
  ): Promise<{ buffer: Buffer; mimeType: string } | null> {
    if (!isValidTelegramAvatarTarget(rawTargetPeerId)) {
      throw new Error('Invalid Telegram avatar identifier.');
    }
    const { client, account } = await this.requireClient(uid);
    const resolvedTarget = rawTargetPeerId === 'me' ? account.id : rawTargetPeerId.trim();
    const cacheKey = `${uid}:${resolvedTarget}`;
    const cached = this.avatarCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const peer =
      rawTargetPeerId === 'me' ? await client.getMe() : await this.resolvePeer(client, resolvedTarget);
    const raw = await client.downloadProfilePhoto(peer as Api.TypeEntityLike, { isBig: false });
    let data: { buffer: Buffer; mimeType: string } | null = null;
    if (raw && typeof raw !== 'string') {
      const buffer = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
      if (buffer.length > 0 && buffer.length <= MAX_DOWNLOAD_BYTES) {
        data = { buffer, mimeType: this.detectImageMimeFromBuffer(buffer) };
      }
    }

    if (this.avatarCache.size >= MAX_AVATAR_CACHE_ENTRIES) {
      const oldestKey = this.avatarCache.keys().next().value;
      if (oldestKey) this.avatarCache.delete(oldestKey);
    }
    this.avatarCache.set(cacheKey, {
      data,
      expiresAt: Date.now() + (data ? AVATAR_FOUND_TTL_MS : AVATAR_MISSING_TTL_MS),
    });
    return data;
  }

  async downloadMedia(
    uid: string,
    peerId: string,
    messageId: number
  ): Promise<{ buffer: Buffer; mimeType: string; fileName: string } | null> {
    const { client } = await this.requireClient(uid);
    const peer = await this.resolvePeer(client, peerId);
    const msgs = await client.getMessages(peer, { ids: [messageId] });
    const msg = msgs[0] as Api.Message | undefined;
    if (!msg || !msg.media) return null;

    const info = this.detectMediaInfo(msg);
    if (info.mediaSize && info.mediaSize > MAX_DOWNLOAD_BYTES) {
      throw new Error('Media file is larger than 15 MB preview limit.');
    }

    const downloaded = await client.downloadMedia(msg, {});
    if (!downloaded) return null;
    const buffer = Buffer.isBuffer(downloaded) ? downloaded : Buffer.from(downloaded);
    if (buffer.length > MAX_DOWNLOAD_BYTES) {
      throw new Error('Media file is larger than 15 MB preview limit.');
    }

    return {
      buffer,
      mimeType: info.mediaMimeType || 'application/octet-stream',
      fileName: sanitizeDownloadFilename(info.mediaFileName, `telegram_${messageId}`),
    };
  }

  private extractRawErrorMessage(err: unknown): string {
    if (!err) return '';
    if (typeof err === 'string') return err;
    if (typeof err === 'object') {
      const obj = err as { errorMessage?: string; message?: string };
      return obj.errorMessage || obj.message || '';
    }
    return '';
  }

  private humanizeTelegramError(err: unknown): string {
    const raw = this.extractRawErrorMessage(err);
    if (raw.includes('PHONE_NUMBER_INVALID')) return 'That phone number is not valid on Telegram. Include your country code (e.g. +20...).';
    if (raw.includes('PHONE_CODE_INVALID')) return 'The verification code is incorrect. Please check and try again.';
    if (raw.includes('PHONE_CODE_EXPIRED')) return 'That verification code expired. Please request a new code.';
    if (raw.includes('PASSWORD_HASH_INVALID')) return 'Incorrect Two-Step Verification password. Please try again.';
    if (raw.includes('FLOOD_WAIT')) {
      const match = raw.match(/FLOOD_WAIT_(\d+)/);
      const secs = match ? Number(match[1]) : 60;
      return `Telegram asked us to slow down. Please wait ${secs} seconds before retrying.`;
    }
    if (raw.includes('API_ID_INVALID')) return 'Server TELEGRAM_API_ID or TELEGRAM_API_HASH is invalid. Check Settings → Secrets.';
    if (raw.includes('AUTH_KEY_UNREGISTERED') || raw.includes('SESSION_REVOKED')) {
      return 'Your Telegram session was revoked. Please sign in again.';
    }
    if (raw.includes('CHAT_WRITE_FORBIDDEN') || raw.includes('CHANNEL_PRIVATE')) {
      return 'You do not have permission to post in this chat or channel.';
    }
    return raw ? `Telegram error: ${raw}` : 'Telegram request failed. Please try again.';
  }
}
