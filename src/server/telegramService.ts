import fs from 'node:fs';
import path from 'node:path';
import { TelegramClient, Api, sessions } from 'telegram';
import { computeCheck } from 'telegram/Password.js';
import { NewMessage } from 'telegram/events/index.js';
import { CustomFile } from 'telegram/client/uploads.js';
import {
  decryptTelegramSession,
  encryptTelegramSession,
  isValidTelegramPeerId,
  normalizeTelegramCode,
  normalizeTelegramPhone,
  sanitizeDownloadFilename,
  type TelegramAccountProfile,
  type TelegramAuthStep,
  type TelegramDialogSummary,
  type TelegramDialogType,
  type TelegramMediaKind,
  type TelegramMessageItem,
  type TelegramReactionCount,
  type TelegramStatusPayload,
} from '../utils/telegramLogic.ts';

const { StringSession } = sessions;

const DATA_DIR = path.resolve('.couple-space-data');
const SESSIONS_FILE = path.join(DATA_DIR, 'telegram-sessions.enc.json');
const MAX_DOWNLOAD_BYTES = 15 * 1024 * 1024; // 15 MB cap per media proxy request
const SEND_CODE_COOLDOWN_MS = 5_000;

interface PendingAuthSession {
  client: TelegramClient;
  phoneNumber: string;
  phoneCodeHash: string;
  codeTypeLabel: string;
  step: 'awaiting_code' | 'awaiting_password';
  passwordHint: string | null;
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
  private readonly lastSendCodeAt = new Map<string, number>();
  private readonly eventListeners = new Map<string, Set<(ev: TelegramRealtimeEvent) => void>>();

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
      connectionRetries: 3,
      useWSS: false,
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

  private describeSentCodeType(result: unknown): string {
    const className = (result as { type?: { className?: string } })?.type?.className || '';
    if (className.includes('App')) return 'Telegram app message';
    if (className.includes('Sms')) return 'SMS text message';
    if (className.includes('Call')) return 'Phone call';
    if (className.includes('Email')) return 'Email verification';
    return 'Telegram app or SMS';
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

    // Disconnect any previous pending client
    const prevPending = this.pendingAuth.get(uid);
    if (prevPending) {
      await prevPending.client.disconnect().catch(() => {});
      this.pendingAuth.delete(uid);
    }

    const client = await this.createClient('');
    try {
      const sent = await client.sendCode(creds, phoneNumber);
      const phoneCodeHash = sent.phoneCodeHash;
      if (!phoneCodeHash) {
        throw new Error('Telegram did not return a verification code hash.');
      }
      const codeTypeLabel = this.describeSentCodeType(sent);
      this.lastSendCodeAt.set(uid, Date.now());
      this.pendingAuth.set(uid, {
        client,
        phoneNumber,
        phoneCodeHash,
        codeTypeLabel,
        step: 'awaiting_code',
        passwordHint: null,
        createdAt: Date.now(),
      });
      const status: TelegramStatusPayload = {
        configured: true,
        step: 'awaiting_code',
        connected: false,
        account: null,
        pendingPhone: phoneNumber,
        codeTypeLabel,
      };
      this.emit(uid, { type: 'STATUS', status });
      return status;
    } catch (err) {
      await client.disconnect().catch(() => {});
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

  private summarizeMessageText(msg: Api.Message): string {
    const text = (msg.message || '').trim();
    if (text) return text.slice(0, 140);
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

    const replyHeader = msg.replyTo as { replyToMsgId?: number } | undefined;
    const replyToMsgId = replyHeader?.replyToMsgId ? Number(replyHeader.replyToMsgId) : null;
    let replyPreviewText: string | null = null;
    if (replyToMsgId && byId?.has(replyToMsgId)) {
      replyPreviewText = this.summarizeMessageText(byId.get(replyToMsgId)!);
    }

    const fwd = msg.fwdFrom;
    const forwardFromName = fwd?.fromName || null;
    const mediaInfo = this.detectMediaInfo(msg);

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
      forwardFromName,
      edited: Boolean(msg.editDate),
      views: msg.views ? Number(msg.views) : null,
      ...mediaInfo,
      reactions: this.extractReactions(msg),
    };
  }

  async getMessages(uid: string, peerId: string, limit = 40, offsetId?: number): Promise<TelegramMessageItem[]> {
    const { client } = await this.requireClient(uid);
    const peer = await this.resolvePeer(client, peerId);
    const safeLimit = Math.min(Math.max(Number(limit) || 40, 1), 100);
    const msgs = await client.getMessages(peer, {
      limit: safeLimit,
      ...(offsetId && offsetId > 0 ? { offsetId } : {}),
    });

    const validMsgs = msgs.filter((m): m is Api.Message => Boolean(m && m.id));
    const byId = new Map<number, Api.Message>();
    for (const m of validMsgs) byId.set(Number(m.id), m);

    const mapped = await Promise.all(validMsgs.map((m) => this.mapMessage(client, peerId, m, byId)));
    // Chronological order (oldest -> newest) for smooth chat rendering
    return mapped.reverse();
  }

  async sendMessage(uid: string, peerId: string, rawText: string, replyToMsgId?: number): Promise<TelegramMessageItem> {
    const { client } = await this.requireClient(uid);
    const text = String(rawText || '').trim();
    if (!text || text.length > 4096) {
      throw new Error('Message must be between 1 and 4096 characters.');
    }
    const peer = await this.resolvePeer(client, peerId);
    const sent = await client.sendMessage(peer, {
      message: text,
      ...(replyToMsgId && replyToMsgId > 0 ? { replyTo: replyToMsgId } : {}),
    });
    return this.mapMessage(client, peerId, sent as Api.Message);
  }

  async sendMedia(
    uid: string,
    peerId: string,
    opts: { buffer: Buffer; fileName: string; mimeType: string; caption?: string; replyToMsgId?: number }
  ): Promise<TelegramMessageItem> {
    const { client } = await this.requireClient(uid);
    const peer = await this.resolvePeer(client, peerId);
    const file = new CustomFile(opts.fileName, opts.buffer.length, '', opts.buffer);
    const isImage = opts.mimeType.startsWith('image/') && opts.mimeType !== 'image/gif';
    const sent = await client.sendFile(peer, {
      file,
      caption: (opts.caption || '').trim().slice(0, 1024),
      forceDocument: !isImage && !opts.mimeType.startsWith('video/') && !opts.mimeType.startsWith('audio/'),
      ...(opts.replyToMsgId && opts.replyToMsgId > 0 ? { replyTo: opts.replyToMsgId } : {}),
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
    const cleanEmoji = String(emoji || '').trim().slice(0, 16);
    await client.invoke(
      new Api.messages.SendReaction({
        peer,
        msgId: messageId,
        reaction: cleanEmoji ? [new Api.ReactionEmoji({ emoticon: cleanEmoji })] : [],
      })
    );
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
