import React, { useEffect, useState } from 'react';
import { Bookmark, Users } from 'lucide-react';
import { fetchTelegramAvatarBlobUrl } from '../services/telegramClient';
import type { TelegramDialogType } from '../utils/telegramLogic';

const avatarBlobCache = new Map<string, string | null>();
const avatarInFlight = new Map<string, Promise<string | null>>();

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #2AABEE, #229ED9)',
  'linear-gradient(135deg, #6366f1, #4f46e5)',
  'linear-gradient(135deg, #10b981, #059669)',
  'linear-gradient(135deg, #f59e0b, #d97706)',
  'linear-gradient(135deg, #ec4899, #db2777)',
  'linear-gradient(135deg, #8b5cf6, #7c3aed)',
];

function pickAvatarGradient(peerId: string, type?: TelegramDialogType, isSavedMessages?: boolean): string {
  if (isSavedMessages) return 'linear-gradient(135deg, #2AABEE, #229ED9)';
  if (type === 'channel') return 'linear-gradient(135deg, #6366f1, #4f46e5)';
  let hash = 0;
  for (let i = 0; i < peerId.length; i += 1) {
    hash = (hash * 31 + peerId.charCodeAt(i)) | 0;
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
}

function getCachedOrFetchAvatar(
  cacheKey: string,
  peerId: string,
  getToken: () => Promise<string | null>
): Promise<string | null> {
  if (avatarBlobCache.has(cacheKey)) {
    return Promise.resolve(avatarBlobCache.get(cacheKey) ?? null);
  }
  const existing = avatarInFlight.get(cacheKey);
  if (existing) return existing;

  const req = fetchTelegramAvatarBlobUrl(getToken, peerId)
    .then((url) => {
      avatarBlobCache.set(cacheKey, url);
      return url;
    })
    .catch(() => {
      avatarBlobCache.set(cacheKey, null);
      return null;
    })
    .finally(() => {
      avatarInFlight.delete(cacheKey);
    });

  avatarInFlight.set(cacheKey, req);
  return req;
}

export function TelegramAvatar({
  accountUid,
  peerId,
  title,
  type,
  isSavedMessages,
  size = 'md',
  getToken,
}: {
  accountUid: string;
  peerId: string | null | undefined;
  title: string;
  type?: TelegramDialogType;
  isSavedMessages?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  getToken: () => Promise<string | null>;
}) {
  const cleanPeer = peerId ? String(peerId).trim() : '';
  const cacheKey = `${accountUid}:${cleanPeer}`;
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() =>
    cleanPeer && !isSavedMessages ? avatarBlobCache.get(cacheKey) ?? null : null
  );
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
    if (!cleanPeer || isSavedMessages) {
      setAvatarUrl(null);
      return;
    }
    if (avatarBlobCache.has(cacheKey)) {
      setAvatarUrl(avatarBlobCache.get(cacheKey) ?? null);
      return;
    }
    let active = true;
    void getCachedOrFetchAvatar(cacheKey, cleanPeer, getToken).then((url) => {
      if (active) setAvatarUrl(url);
    });
    return () => {
      active = false;
    };
  }, [cacheKey, cleanPeer, getToken, isSavedMessages]);

  const sizeClass =
    size === 'xs'
      ? 'w-7 h-7 text-[11px]'
      : size === 'sm'
        ? 'w-9 h-9 text-xs'
        : size === 'lg'
          ? 'w-16 h-16 text-xl'
          : 'w-11 h-11 text-sm';

  if (avatarUrl && !imgError && !isSavedMessages) {
    return (
      <img
        src={avatarUrl}
        alt={`${title} profile photo`}
        onError={() => setImgError(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 border border-black/10 bg-black/5`}
      />
    );
  }

  const initials =
    title
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.slice(0, 1).toUpperCase())
      .join('') || 'T';

  return (
    <div
      className={`${sizeClass} rounded-full flex items-center justify-center font-extrabold shrink-0 text-white select-none`}
      style={{ background: pickAvatarGradient(cleanPeer || title, type, isSavedMessages) }}
      aria-label={title}
    >
      {isSavedMessages ? (
        <Bookmark className={size === 'sm' || size === 'xs' ? 'w-4 h-4' : 'w-5 h-5'} />
      ) : type === 'group' && initials.length === 0 ? (
        <Users className="w-5 h-5" />
      ) : (
        initials
      )}
    </div>
  );
}
