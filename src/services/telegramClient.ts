import type {
  TelegramChatInfo,
  TelegramDialogSummary,
  TelegramMessageItem,
  TelegramQrLoginPayload,
  TelegramSavedGif,
  TelegramStatusPayload,
} from '../utils/telegramLogic';

type TokenGetter = () => Promise<string | null>;

async function tgFetch<T>(
  path: string,
  getToken: TokenGetter,
  init: RequestInit = {}
): Promise<T> {
  const token = await getToken();
  if (!token) {
    throw new Error('Please sign in to your account first.');
  }
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, { ...init, headers });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data?.error || `Telegram request failed (${res.status})`);
  }
  return data;
}

export function fetchTelegramStatus(getToken: TokenGetter): Promise<TelegramStatusPayload> {
  return tgFetch<TelegramStatusPayload>('/api/telegram/status', getToken);
}

export function sendTelegramCode(getToken: TokenGetter, phoneNumber: string): Promise<TelegramStatusPayload> {
  return tgFetch<TelegramStatusPayload>('/api/telegram/auth/send-code', getToken, {
    method: 'POST',
    body: JSON.stringify({ phoneNumber }),
  });
}

export function resendTelegramCode(getToken: TokenGetter): Promise<TelegramStatusPayload> {
  return tgFetch<TelegramStatusPayload>('/api/telegram/auth/resend-code', getToken, {
    method: 'POST',
  });
}

export function startTelegramQrLogin(getToken: TokenGetter): Promise<TelegramQrLoginPayload> {
  return tgFetch<TelegramQrLoginPayload>('/api/telegram/auth/qr/start', getToken, {
    method: 'POST',
  });
}

export function pollTelegramQrLogin(getToken: TokenGetter): Promise<TelegramQrLoginPayload> {
  return tgFetch<TelegramQrLoginPayload>('/api/telegram/auth/qr/poll', getToken, {
    method: 'POST',
  });
}

export function verifyTelegramCode(getToken: TokenGetter, phoneCode: string): Promise<TelegramStatusPayload> {
  return tgFetch<TelegramStatusPayload>('/api/telegram/auth/verify-code', getToken, {
    method: 'POST',
    body: JSON.stringify({ phoneCode }),
  });
}

export function verifyTelegramPassword(getToken: TokenGetter, password: string): Promise<TelegramStatusPayload> {
  return tgFetch<TelegramStatusPayload>('/api/telegram/auth/verify-password', getToken, {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export function cancelTelegramAuth(getToken: TokenGetter): Promise<TelegramStatusPayload> {
  return tgFetch<TelegramStatusPayload>('/api/telegram/auth/cancel', getToken, {
    method: 'POST',
  });
}

export function logoutTelegramAccount(getToken: TokenGetter): Promise<TelegramStatusPayload> {
  return tgFetch<TelegramStatusPayload>('/api/telegram/auth/logout', getToken, {
    method: 'POST',
  });
}

export async function fetchTelegramDialogs(getToken: TokenGetter, limit = 60): Promise<TelegramDialogSummary[]> {
  const res = await tgFetch<{ dialogs: TelegramDialogSummary[] }>(
    `/api/telegram/dialogs?limit=${encodeURIComponent(String(limit))}`,
    getToken
  );
  return res.dialogs || [];
}

export async function searchTelegramGlobal(getToken: TokenGetter, query: string): Promise<TelegramDialogSummary[]> {
  const res = await tgFetch<{ results: TelegramDialogSummary[] }>(
    `/api/telegram/search?q=${encodeURIComponent(query)}`,
    getToken
  );
  return res.results || [];
}

export async function fetchTelegramMessages(
  getToken: TokenGetter,
  peerId: string,
  limit = 40,
  offsetId?: number,
  topicId?: number
): Promise<TelegramMessageItem[]> {
  const qs = new URLSearchParams({ limit: String(limit) });
  if (offsetId && offsetId > 0) qs.set('offsetId', String(offsetId));
  if (topicId && topicId > 0) qs.set('topicId', String(topicId));
  const res = await tgFetch<{ messages: TelegramMessageItem[] }>(
    `/api/telegram/dialogs/${encodeURIComponent(peerId)}/messages?${qs.toString()}`,
    getToken
  );
  return res.messages || [];
}

export async function sendTelegramMessage(
  getToken: TokenGetter,
  peerId: string,
  text: string,
  replyToMsgId?: number,
  topicId?: number,
  options?: { silent?: boolean; scheduleDate?: number }
): Promise<TelegramMessageItem> {
  const res = await tgFetch<{ message: TelegramMessageItem }>(
    `/api/telegram/dialogs/${encodeURIComponent(peerId)}/messages`,
    getToken,
    {
      method: 'POST',
      body: JSON.stringify({
        text,
        replyToMsgId,
        topicId,
        ...(options?.silent ? { silent: true } : {}),
        ...(typeof options?.scheduleDate === 'number' ? { scheduleDate: options.scheduleDate } : {}),
      }),
    }
  );
  return res.message;
}

export async function sendTelegramTyping(getToken: TokenGetter, peerId: string): Promise<void> {
  try {
    await tgFetch<{ ok: boolean }>(
      `/api/telegram/dialogs/${encodeURIComponent(peerId)}/typing`,
      getToken,
      { method: 'POST' }
    );
  } catch {
    // Best-effort typing notification
  }
}

export async function fetchTelegramUnreadSummary(
  getToken: TokenGetter
): Promise<{ connected: boolean; unreadTotal: number; unreadDialogs: number }> {
  try {
    return await tgFetch<{ connected: boolean; unreadTotal: number; unreadDialogs: number }>(
      '/api/telegram/unread-summary',
      getToken
    );
  } catch {
    return { connected: false, unreadTotal: 0, unreadDialogs: 0 };
  }
}

export async function sendTelegramMedia(
  getToken: TokenGetter,
  peerId: string,
  payload: {
    fileName: string;
    mimeType: string;
    base64Data: string;
    caption?: string;
    replyToMsgId?: number;
    topicId?: number;
    voiceNote?: boolean;
    durationSec?: number;
  }
): Promise<TelegramMessageItem> {
  const res = await tgFetch<{ message: TelegramMessageItem }>(
    `/api/telegram/dialogs/${encodeURIComponent(peerId)}/media`,
    getToken,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return res.message;
}

export async function editTelegramMessage(
  getToken: TokenGetter,
  peerId: string,
  messageId: number,
  text: string
): Promise<TelegramMessageItem> {
  const res = await tgFetch<{ message: TelegramMessageItem }>(
    `/api/telegram/dialogs/${encodeURIComponent(peerId)}/messages/${encodeURIComponent(String(messageId))}`,
    getToken,
    {
      method: 'PATCH',
      body: JSON.stringify({ text }),
    }
  );
  return res.message;
}

export async function deleteTelegramMessage(
  getToken: TokenGetter,
  peerId: string,
  messageId: number,
  revoke = true
): Promise<void> {
  await tgFetch<{ ok: boolean }>(
    `/api/telegram/dialogs/${encodeURIComponent(peerId)}/messages/${encodeURIComponent(String(messageId))}?revoke=${revoke ? '1' : '0'}`,
    getToken,
    { method: 'DELETE' }
  );
}

export async function markTelegramRead(getToken: TokenGetter, peerId: string): Promise<void> {
  await tgFetch<{ ok: boolean }>(`/api/telegram/dialogs/${encodeURIComponent(peerId)}/read`, getToken, {
    method: 'POST',
  });
}

export async function reactTelegramMessage(
  getToken: TokenGetter,
  peerId: string,
  messageId: number,
  emoji: string
): Promise<void> {
  await tgFetch<{ ok: boolean }>(
    `/api/telegram/dialogs/${encodeURIComponent(peerId)}/messages/${encodeURIComponent(String(messageId))}/react`,
    getToken,
    {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    }
  );
}

export async function pinTelegramMessage(
  getToken: TokenGetter,
  peerId: string,
  messageId: number,
  unpin = false
): Promise<void> {
  await tgFetch<{ ok: boolean }>('/api/telegram/messages/pin', getToken, {
    method: 'POST',
    body: JSON.stringify({ peerId, messageId, unpin }),
  });
}

export async function forwardTelegramMessages(
  getToken: TokenGetter,
  fromPeerId: string,
  toPeerId: string,
  messageIds: number[]
): Promise<void> {
  await tgFetch<{ ok: boolean }>('/api/telegram/messages/forward', getToken, {
    method: 'POST',
    body: JSON.stringify({ fromPeerId, toPeerId, messageIds }),
  });
}

export async function searchTelegramChatMessages(
  getToken: TokenGetter,
  peerId: string,
  query: string,
  limit = 30,
  topicId?: number
): Promise<TelegramMessageItem[]> {
  const qs = new URLSearchParams({ peerId, q: query, limit: String(limit) });
  if (topicId && topicId > 0) qs.set('topicId', String(topicId));
  const res = await tgFetch<{ messages: TelegramMessageItem[] }>(
    `/api/telegram/messages/search?${qs.toString()}`,
    getToken
  );
  return res.messages || [];
}

export async function sendTelegramPoll(
  getToken: TokenGetter,
  payload: {
    peerId: string;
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
  const res = await tgFetch<{ message: TelegramMessageItem }>('/api/telegram/messages/poll', getToken, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.message;
}

export async function voteTelegramPoll(
  getToken: TokenGetter,
  peerId: string,
  messageId: number,
  options: number[]
): Promise<TelegramMessageItem> {
  const res = await tgFetch<{ message: TelegramMessageItem }>('/api/telegram/messages/poll-vote', getToken, {
    method: 'POST',
    body: JSON.stringify({ peerId, messageId, options }),
  });
  return res.message;
}

export async function sendTelegramLocation(
  getToken: TokenGetter,
  payload: {
    peerId: string;
    latitude: number;
    longitude: number;
    replyToMsgId?: number;
    topicId?: number;
  }
): Promise<TelegramMessageItem> {
  const res = await tgFetch<{ message: TelegramMessageItem }>('/api/telegram/messages/location', getToken, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.message;
}

export async function fetchTelegramChatInfo(getToken: TokenGetter, peerId: string): Promise<TelegramChatInfo> {
  const res = await tgFetch<{ info: TelegramChatInfo }>(
    `/api/telegram/chats/${encodeURIComponent(peerId)}/info`,
    getToken
  );
  return res.info;
}

export async function toggleTelegramMuteChat(
  getToken: TokenGetter,
  peerId: string,
  muted: boolean
): Promise<boolean> {
  const res = await tgFetch<{ muted: boolean }>(
    `/api/telegram/chats/${encodeURIComponent(peerId)}/mute`,
    getToken,
    {
      method: 'POST',
      body: JSON.stringify({ muted }),
    }
  );
  return Boolean(res.muted);
}

export async function fetchTelegramSavedGifs(getToken: TokenGetter): Promise<TelegramSavedGif[]> {
  const res = await tgFetch<{ gifs: TelegramSavedGif[] }>('/api/telegram/gifs', getToken);
  return res.gifs || [];
}

export async function fetchTelegramSavedGifBlobUrl(
  getToken: TokenGetter,
  docId: string
): Promise<{ url: string; mimeType: string } | null> {
  const token = await getToken();
  if (!token) return null;
  const res = await fetch(`/api/telegram/gifs/${encodeURIComponent(docId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 204 || !res.ok) return null;
  const blob = await res.blob();
  if (blob.size === 0) return null;
  return {
    url: URL.createObjectURL(blob),
    mimeType: res.headers.get('Content-Type') || blob.type || 'video/mp4',
  };
}

export async function sendTelegramSavedGif(
  getToken: TokenGetter,
  payload: {
    peerId: string;
    docId: string;
    accessHash: string;
    fileReferenceB64: string;
    replyToMsgId?: number;
    topicId?: number;
  }
): Promise<TelegramMessageItem> {
  const res = await tgFetch<{ message: TelegramMessageItem }>('/api/telegram/messages/gif', getToken, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.message;
}

export async function fetchTelegramAvatarBlobUrl(
  getToken: TokenGetter,
  peerId: string
): Promise<string | null> {
  const token = await getToken();
  if (!token) return null;
  const res = await fetch(`/api/telegram/avatar/${encodeURIComponent(peerId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 204 || !res.ok) return null;
  const blob = await res.blob();
  if (blob.size === 0) return null;
  return URL.createObjectURL(blob);
}

export async function fetchTelegramMediaBlobUrl(
  getToken: TokenGetter,
  peerId: string,
  messageId: number
): Promise<{ url: string; mimeType: string; fileName: string } | null> {
  const token = await getToken();
  if (!token) return null;
  const res = await fetch(
    `/api/telegram/media/${encodeURIComponent(peerId)}/${encodeURIComponent(String(messageId))}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok) return null;
  const blob = await res.blob();
  const mimeType = res.headers.get('Content-Type') || blob.type || 'application/octet-stream';
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/);
  const fileName = match ? match[1] : `telegram_${messageId}`;
  return {
    url: URL.createObjectURL(blob),
    mimeType,
    fileName,
  };
}
