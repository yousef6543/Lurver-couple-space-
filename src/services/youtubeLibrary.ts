import {
  isLikelyMusicVideo,
  isValidYouTubeVideoId,
  parseIsoDurationToSeconds,
  type MusicSource,
} from '../utils/musicSyncLogic';

export interface YouTubeLibraryTrack {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnail: string;
  durationSec: number;
  source: MusicSource;
  embeddable: boolean;
  isMusic: boolean;
  categoryId?: string;
}

export interface YouTubePlaylistSummary {
  id: string;
  title: string;
  description: string;
  channelTitle: string;
  thumbnail: string;
  itemCount: number;
  privacyStatus: 'public' | 'unlisted' | 'private' | string;
}

export type YouTubeApiErrorCode =
  | 'TOKEN_EXPIRED'
  | 'QUOTA_EXCEEDED'
  | 'API_DISABLED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'GENERIC';

export class YouTubeApiError extends Error {
  code: YouTubeApiErrorCode;
  status: number;

  constructor(message: string, code: YouTubeApiErrorCode, status = 0) {
    super(message);
    this.name = 'YouTubeApiError';
    this.code = code;
    this.status = status;
  }
}

const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';

async function ytFetchJson<T>(url: URL, accessToken: string): Promise<T> {
  const resp = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (resp.ok) {
    return (await resp.json()) as T;
  }

  let rawMessage = '';
  let reason = '';
  try {
    const body = (await resp.json()) as {
      error?: {
        message?: string;
        errors?: Array<{ reason?: string; message?: string }>;
      };
    };
    rawMessage = body.error?.message || '';
    reason = body.error?.errors?.[0]?.reason || '';
  } catch {
    rawMessage = await resp.text().catch(() => '');
  }

  if (resp.status === 401) {
    throw new YouTubeApiError(
      'Your YouTube session expired. Click "Connect YouTube" to refresh access.',
      'TOKEN_EXPIRED',
      401
    );
  }
  if (resp.status === 403 && reason === 'quotaExceeded') {
    throw new YouTubeApiError(
      'YouTube Data API daily quota has been reached. Try again later or paste a direct YouTube URL.',
      'QUOTA_EXCEEDED',
      403
    );
  }
  if (
    resp.status === 403 &&
    (reason === 'accessNotConfigured' || rawMessage.toLowerCase().includes('not been used in project'))
  ) {
    throw new YouTubeApiError(
      'YouTube Data API v3 needs to be enabled in Google Cloud Console for this project.',
      'API_DISABLED',
      403
    );
  }
  if (resp.status === 403) {
    throw new YouTubeApiError(
      'YouTube access permission was not granted. Click "Connect YouTube" and allow read-only YouTube access.',
      'FORBIDDEN',
      403
    );
  }
  if (resp.status === 404) {
    throw new YouTubeApiError(
      'Playlist or track could not be found (it may be private or deleted).',
      'NOT_FOUND',
      404
    );
  }

  throw new YouTubeApiError(
    rawMessage || `YouTube request failed (${resp.status}).`,
    'GENERIC',
    resp.status
  );
}

interface RawVideoItem {
  id?: string;
  snippet?: {
    title?: string;
    channelTitle?: string;
    categoryId?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
  contentDetails?: {
    duration?: string;
  };
  status?: {
    embeddable?: boolean;
    privacyStatus?: string;
  };
}

function pickThumbnail(
  thumbs:
    | { high?: { url?: string }; medium?: { url?: string }; default?: { url?: string } }
    | undefined,
  videoId?: string
): string {
  const url = thumbs?.medium?.url || thumbs?.high?.url || thumbs?.default?.url || '';
  if (url.startsWith('https://')) return url;
  if (videoId && isValidYouTubeVideoId(videoId)) {
    return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  }
  return '';
}

function mapRawVideoToTrack(
  v: RawVideoItem,
  preferredSource: MusicSource = 'youtube'
): YouTubeLibraryTrack | null {
  const videoId = v.id || '';
  if (!isValidYouTubeVideoId(videoId)) return null;
  const embeddable = v.status?.embeddable !== false && v.status?.privacyStatus !== 'private';
  if (!embeddable) return null;

  const title = (v.snippet?.title || 'Untitled track').slice(0, 200);
  const channelTitle = (v.snippet?.channelTitle || 'YouTube').slice(0, 120);
  const categoryId = v.snippet?.categoryId;
  const isMusic = isLikelyMusicVideo(categoryId, channelTitle, title);
  const source: MusicSource =
    preferredSource === 'youtube-music' || channelTitle.endsWith(' - Topic')
      ? 'youtube-music'
      : 'youtube';

  return {
    videoId,
    title,
    channelTitle,
    thumbnail: pickThumbnail(v.snippet?.thumbnails, videoId),
    durationSec: parseIsoDurationToSeconds(v.contentDetails?.duration),
    source,
    embeddable: true,
    isMusic,
    categoryId,
  };
}

async function hydrateVideoDetails(
  accessToken: string,
  videoIds: string[]
): Promise<Map<string, RawVideoItem>> {
  const uniqueIds = Array.from(new Set(videoIds.filter((id) => isValidYouTubeVideoId(id)))).slice(0, 50);
  const map = new Map<string, RawVideoItem>();
  if (uniqueIds.length === 0) return map;

  const url = new URL(`${YT_API_BASE}/videos`);
  url.searchParams.set('part', 'snippet,contentDetails,status');
  url.searchParams.set('id', uniqueIds.join(','));

  const data = await ytFetchJson<{ items?: RawVideoItem[] }>(url, accessToken);
  for (const item of data.items || []) {
    if (item.id) map.set(item.id, item);
  }
  return map;
}

/**
 * Fetches the signed-in user's YouTube & YouTube Music playlists (`mine=true`).
 */
export async function fetchMyPlaylists(
  accessToken: string,
  pageToken?: string
): Promise<{ playlists: YouTubePlaylistSummary[]; nextPageToken: string | null }> {
  const url = new URL(`${YT_API_BASE}/playlists`);
  url.searchParams.set('part', 'snippet,contentDetails,status');
  url.searchParams.set('mine', 'true');
  url.searchParams.set('maxResults', '25');
  if (pageToken) url.searchParams.set('pageToken', pageToken);

  const data = await ytFetchJson<{
    nextPageToken?: string;
    items?: Array<{
      id?: string;
      snippet?: {
        title?: string;
        description?: string;
        channelTitle?: string;
        thumbnails?: { high?: { url?: string }; medium?: { url?: string }; default?: { url?: string } };
      };
      contentDetails?: { itemCount?: number };
      status?: { privacyStatus?: string };
    }>;
  }>(url, accessToken);

  const playlists: YouTubePlaylistSummary[] = (data.items || [])
    .filter((pl) => Boolean(pl.id))
    .map((pl) => ({
      id: String(pl.id),
      title: (pl.snippet?.title || 'Untitled playlist').slice(0, 140),
      description: (pl.snippet?.description || '').slice(0, 240),
      channelTitle: (pl.snippet?.channelTitle || 'YouTube').slice(0, 100),
      thumbnail: pickThumbnail(pl.snippet?.thumbnails),
      itemCount: Number(pl.contentDetails?.itemCount || 0),
      privacyStatus: pl.status?.privacyStatus || 'public',
    }));

  return {
    playlists,
    nextPageToken: data.nextPageToken || null,
  };
}

/**
 * Fetches playable tracks inside a specific YouTube / YouTube Music playlist.
 */
export async function fetchPlaylistTracks(
  accessToken: string,
  playlistId: string,
  pageToken?: string
): Promise<{
  tracks: YouTubeLibraryTrack[];
  skippedCount: number;
  nextPageToken: string | null;
}> {
  const url = new URL(`${YT_API_BASE}/playlistItems`);
  url.searchParams.set('part', 'snippet,contentDetails');
  url.searchParams.set('playlistId', playlistId);
  url.searchParams.set('maxResults', '30');
  if (pageToken) url.searchParams.set('pageToken', pageToken);

  const data = await ytFetchJson<{
    nextPageToken?: string;
    items?: Array<{
      contentDetails?: { videoId?: string };
      snippet?: {
        title?: string;
        videoOwnerChannelTitle?: string;
        channelTitle?: string;
        resourceId?: { videoId?: string };
        thumbnails?: { high?: { url?: string }; medium?: { url?: string }; default?: { url?: string } };
      };
    }>;
  }>(url, accessToken);

  const rawItems = data.items || [];
  const videoIds = rawItems
    .map((it) => it.contentDetails?.videoId || it.snippet?.resourceId?.videoId || '')
    .filter((id) => isValidYouTubeVideoId(id));

  const detailsMap = await hydrateVideoDetails(accessToken, videoIds);
  const tracks: YouTubeLibraryTrack[] = [];
  let skippedCount = 0;

  for (const raw of rawItems) {
    const vid = raw.contentDetails?.videoId || raw.snippet?.resourceId?.videoId || '';
    if (!isValidYouTubeVideoId(vid)) {
      skippedCount += 1;
      continue;
    }
    const detail = detailsMap.get(vid);
    if (!detail) {
      skippedCount += 1;
      continue;
    }
    const mapped = mapRawVideoToTrack(detail, 'youtube-music');
    if (!mapped) {
      skippedCount += 1;
      continue;
    }
    tracks.push(mapped);
  }

  return {
    tracks,
    skippedCount,
    nextPageToken: data.nextPageToken || null,
  };
}

/**
 * Fetches the signed-in user's Liked Songs / Liked Videos (`myRating=like`).
 */
export async function fetchLikedSongs(
  accessToken: string,
  pageToken?: string
): Promise<{ tracks: YouTubeLibraryTrack[]; nextPageToken: string | null }> {
  const url = new URL(`${YT_API_BASE}/videos`);
  url.searchParams.set('part', 'snippet,contentDetails,status');
  url.searchParams.set('myRating', 'like');
  url.searchParams.set('maxResults', '30');
  if (pageToken) url.searchParams.set('pageToken', pageToken);

  const data = await ytFetchJson<{ nextPageToken?: string; items?: RawVideoItem[] }>(url, accessToken);
  const tracks: YouTubeLibraryTrack[] = [];
  for (const item of data.items || []) {
    const mapped = mapRawVideoToTrack(item, 'youtube-music');
    if (mapped) tracks.push(mapped);
  }

  return {
    tracks,
    nextPageToken: data.nextPageToken || null,
  };
}

/**
 * Fetches Music Home Screen songs (Most Popular Music charts or mood/genre shelves).
 */
export async function fetchHomeMusicTracks(
  accessToken: string,
  mood?: string
): Promise<{ tracks: YouTubeLibraryTrack[]; sourceNote: string }> {
  const cleanMood = (mood || '').trim();
  if (!cleanMood || cleanMood === 'All') {
    const url = new URL(`${YT_API_BASE}/videos`);
    url.searchParams.set('part', 'snippet,contentDetails,status');
    url.searchParams.set('chart', 'mostPopular');
    url.searchParams.set('videoCategoryId', '10');
    url.searchParams.set('maxResults', '16');

    const data = await ytFetchJson<{ items?: RawVideoItem[] }>(url, accessToken);
    const tracks: YouTubeLibraryTrack[] = [];
    for (const item of data.items || []) {
      const mapped = mapRawVideoToTrack(item, 'youtube-music');
      if (mapped) tracks.push(mapped);
    }
    return {
      tracks,
      sourceNote: 'Popular Music on YouTube · Played via official YouTube IFrame Player.',
    };
  }

  const res = await searchYouTubeWithAccessToken(accessToken, `${cleanMood} music`, 'youtube-music');
  return {
    tracks: res.tracks,
    sourceNote: `${cleanMood} music via official YouTube Data API v3 · Played via official YouTube embed.`,
  };
}

/**
 * Searches YouTube / YouTube Music directly with the user's YouTube OAuth access token.
 */
export async function searchYouTubeWithAccessToken(
  accessToken: string,
  rawQuery: string,
  sourceFilter: 'all' | 'youtube' | 'youtube-music'
): Promise<{ tracks: YouTubeLibraryTrack[]; sourceNote: string }> {
  const url = new URL(`${YT_API_BASE}/search`);
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('type', 'video');
  url.searchParams.set('videoEmbeddable', 'true');
  url.searchParams.set('safeSearch', 'moderate');
  url.searchParams.set('maxResults', '12');

  if (sourceFilter === 'youtube-music') {
    url.searchParams.set('videoCategoryId', '10');
    url.searchParams.set('q', `${rawQuery} official audio`);
  } else if (sourceFilter === 'youtube') {
    url.searchParams.set('videoCategoryId', '10');
    url.searchParams.set('q', rawQuery);
  } else {
    url.searchParams.set('q', rawQuery);
  }

  const searchData = await ytFetchJson<{
    items?: Array<{ id?: { videoId?: string } }>;
  }>(url, accessToken);

  const ids = (searchData.items || [])
    .map((it) => it.id?.videoId || '')
    .filter((id) => isValidYouTubeVideoId(id));

  if (ids.length === 0) {
    return {
      tracks: [],
      sourceNote: 'Official YouTube Data API v3 search returned no embeddable matches.',
    };
  }

  const detailsMap = await hydrateVideoDetails(accessToken, ids);
  const tracks: YouTubeLibraryTrack[] = [];
  for (const id of ids) {
    const det = detailsMap.get(id);
    if (!det) continue;
    const mapped = mapRawVideoToTrack(
      det,
      sourceFilter === 'youtube-music' ? 'youtube-music' : 'youtube'
    );
    if (mapped) tracks.push(mapped);
  }

  return {
    tracks,
    sourceNote:
      sourceFilter === 'youtube-music'
        ? 'Music-focused results via official YouTube Data API v3 · Played via official YouTube embed.'
        : 'Official YouTube Data API v3 search · Embeddable videos only.',
  };
}
