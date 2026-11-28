import type {
  TelegramDialogSummary,
  TelegramMessageItem,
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
  offsetId?: number
): Promise<TelegramMessageItem[]> {
  const qs = new URLSearchParams({ limit: String(limit) });
  if (offsetId && offsetId > 0) qs.set('offsetId', String(offsetId));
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
  replyToMsgId?: number
): Promise<TelegramMessageItem> {
  const res = await tgFetch<{ message: TelegramMessageItem }>(
    `/api/telegram/dialogs/${encodeURIComponent(peerId)}/messages`,
    getToken,
    {
      method: 'POST',
      body: JSON.stringify({ text, replyToMsgId }),
    }
  );
  return res.message;
}

export async function sendTelegramMedia(
  getToken: TokenGetter,
  peerId: string,
  payload: { fileName: string; mimeType: string; base64Data: string; caption?: string; replyToMsgId?: number }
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
