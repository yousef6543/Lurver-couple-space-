import { isValidYouTubeVideoId, type MusicSource } from './musicSyncLogic.ts';

export interface ParsedYouTubeTrack {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnail: string;
  durationSec: number;
  source: MusicSource;
  embeddable: boolean;
}

export interface ParsedYouTubePlaylist {
  id: string;
  title: string;
  description: string;
  channelTitle: string;
  thumbnail: string;
  tracks: ParsedYouTubeTrack[];
}

/**
 * Parses a human duration label like "3:45" or "1:04:12" into whole seconds.
 */
export function parseDurationTextToSeconds(raw: string | null | undefined): number {
  const clean = String(raw || '').trim();
  if (!clean || !/^\d{1,2}(:\d{2}){1,2}$/.test(clean)) return 0;
  const parts = clean.split(':').map((n) => Number.parseInt(n, 10));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return 0;
}

function readRunsText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const obj = node as { simpleText?: unknown; runs?: Array<{ text?: unknown }> };
  if (typeof obj.simpleText === 'string') return obj.simpleText.trim();
  if (Array.isArray(obj.runs)) {
    return obj.runs
      .map((r) => (typeof r?.text === 'string' ? r.text : ''))
      .join('')
      .trim();
  }
  return '';
}

function pickBestThumbnail(thumbnails: unknown, videoId: string): string {
  if (Array.isArray(thumbnails) && thumbnails.length > 0) {
    // Prefer a crisp medium/high resolution thumbnail (around 226..544px)
    const valid = thumbnails
      .filter((t): t is { url: string; width?: number } => Boolean(t && typeof (t as { url?: unknown }).url === 'string'))
      .map((t) => ({
        url: t.url.startsWith('//') ? `https:${t.url}` : t.url,
        width: Number(t.width) || 0,
      }))
      .filter((t) => t.url.startsWith('https://'));

    if (valid.length > 0) {
      valid.sort((a, b) => b.width - a.width);
      // Pick the largest thumbnail under 800px if available, else the largest one
      const ideal = valid.find((t) => t.width <= 800) || valid[0];
      return ideal.url;
    }
  }
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

/**
 * Extracts real playable YouTube Music tracks from a YouTube Music InnerTube
 * (`WEB_REMIX`) JSON payload (`search` or `browse`).
 */
export function parseYouTubeMusicItems(
  payload: unknown,
  limit = 20,
  defaultSource: MusicSource = 'youtube-music'
): ParsedYouTubeTrack[] {
  const results: ParsedYouTubeTrack[] = [];
  const seen = new Set<string>();

  const pushTrack = (track: ParsedYouTubeTrack) => {
    if (results.length >= limit) return;
    if (!isValidYouTubeVideoId(track.videoId) || seen.has(track.videoId)) return;
    if (!track.title || track.title === 'Deleted video' || track.title === 'Private video') return;
    seen.add(track.videoId);
    results.push({
      ...track,
      title: track.title.slice(0, 200),
      channelTitle: (track.channelTitle || 'YouTube Music').slice(0, 120),
    });
  };

  const extractFromFlexRenderer = (renderer: Record<string, unknown>) => {
    const playlistItemData = renderer.playlistItemData as { videoId?: unknown } | undefined;
    const overlayPlay = (
      renderer.overlay as {
        musicItemThumbnailOverlayRenderer?: {
          content?: {
            musicPlayButtonRenderer?: {
              playNavigationEndpoint?: { watchEndpoint?: { videoId?: unknown } };
            };
          };
        };
      }
    )?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint
      ?.videoId;

    const flexColumns = Array.isArray(renderer.flexColumns) ? renderer.flexColumns : [];
    const firstColText = (flexColumns[0] as { musicResponsiveListItemFlexColumnRenderer?: { text?: unknown } })
      ?.musicResponsiveListItemFlexColumnRenderer?.text as
      | { runs?: Array<{ text?: string; navigationEndpoint?: { watchEndpoint?: { videoId?: string } } }> }
      | undefined;

    const titleRunVideoId = firstColText?.runs?.find((r) => r.navigationEndpoint?.watchEndpoint?.videoId)
      ?.navigationEndpoint?.watchEndpoint?.videoId;

    const videoId = String(playlistItemData?.videoId || overlayPlay || titleRunVideoId || '');
    if (!isValidYouTubeVideoId(videoId)) return;

    const title = readRunsText(firstColText);
    if (!title) return;

    const secondColRuns = (
      (flexColumns[1] as { musicResponsiveListItemFlexColumnRenderer?: { text?: { runs?: Array<{ text?: string }> } } })
        ?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []
    )
      .map((r) => (typeof r?.text === 'string' ? r.text.trim() : ''))
      .filter((t) => Boolean(t) && t !== '•' && t !== '·');

    let durationSec = 0;
    const artistParts: string[] = [];

    for (const part of secondColRuns) {
      if (/^\d{1,2}(:\d{2}){1,2}$/.test(part)) {
        durationSec = parseDurationTextToSeconds(part);
      } else if (
        !/^(Song|Video|Single|Album|EP|Playlist)$/i.test(part) &&
        !/views|plays$/i.test(part)
      ) {
        artistParts.push(part);
      }
    }

    // Check fixedColumns for duration if not found in flexColumns
    if (durationSec === 0 && Array.isArray(renderer.fixedColumns)) {
      for (const fc of renderer.fixedColumns) {
        const txt = readRunsText(
          (fc as { musicResponsiveListItemFixedColumnRenderer?: { text?: unknown } })
            ?.musicResponsiveListItemFixedColumnRenderer?.text
        );
        if (/^\d{1,2}(:\d{2}){1,2}$/.test(txt)) {
          durationSec = parseDurationTextToSeconds(txt);
          break;
        }
      }
    }

    const thumbList = (
      renderer.thumbnail as { musicThumbnailRenderer?: { thumbnail?: { thumbnails?: unknown[] } } }
    )?.musicThumbnailRenderer?.thumbnail?.thumbnails;

    pushTrack({
      videoId,
      title,
      channelTitle: artistParts[0] || 'YouTube Music',
      thumbnail: pickBestThumbnail(thumbList, videoId),
      durationSec,
      source: defaultSource,
      embeddable: true,
    });
  };

  const extractFromTwoRowRenderer = (renderer: Record<string, unknown>) => {
    const navWatch = (renderer.navigationEndpoint as { watchEndpoint?: { videoId?: unknown } })?.watchEndpoint
      ?.videoId;
    const overlayPlay = (
      renderer.thumbnailOverlay as {
        musicItemThumbnailOverlayRenderer?: {
          content?: {
            musicPlayButtonRenderer?: {
              playNavigationEndpoint?: { watchEndpoint?: { videoId?: unknown } };
            };
          };
        };
      }
    )?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint
      ?.videoId;

    const videoId = String(navWatch || overlayPlay || '');
    if (!isValidYouTubeVideoId(videoId)) return;

    const title = readRunsText(renderer.title);
    if (!title) return;

    const subtitleRuns = ((renderer.subtitle as { runs?: Array<{ text?: string }> })?.runs || [])
      .map((r) => (typeof r?.text === 'string' ? r.text.trim() : ''))
      .filter((t) => Boolean(t) && t !== '•' && t !== '·' && !/^(Song|Video|Single|Album)$/i.test(t));

    const thumbList = (
      renderer.thumbnailRenderer as { musicThumbnailRenderer?: { thumbnail?: { thumbnails?: unknown[] } } }
    )?.musicThumbnailRenderer?.thumbnail?.thumbnails;

    pushTrack({
      videoId,
      title,
      channelTitle: subtitleRuns[0] || 'YouTube Music',
      thumbnail: pickBestThumbnail(thumbList, videoId),
      durationSec: 0,
      source: defaultSource,
      embeddable: true,
    });
  };

  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object' || results.length >= limit) return;
    if (Array.isArray(node)) {
      for (const child of node) {
        if (results.length >= limit) break;
        walk(child);
      }
      return;
    }
    const rec = node as Record<string, unknown>;
    if (rec.musicResponsiveListItemRenderer && typeof rec.musicResponsiveListItemRenderer === 'object') {
      extractFromFlexRenderer(rec.musicResponsiveListItemRenderer as Record<string, unknown>);
      return;
    }
    if (rec.musicTwoRowItemRenderer && typeof rec.musicTwoRowItemRenderer === 'object') {
      extractFromTwoRowRenderer(rec.musicTwoRowItemRenderer as Record<string, unknown>);
      return;
    }
    for (const val of Object.values(rec)) {
      if (results.length >= limit) break;
      if (val && typeof val === 'object') walk(val);
    }
  };

  walk(payload);
  return results;
}

/**
 * Extracts real playable YouTube videos from a YouTube Web InnerTube (`WEB`)
 * JSON payload (`search` or `browse` playlist).
 */
export function parseYouTubeWebItems(
  payload: unknown,
  limit = 20,
  defaultSource: MusicSource = 'youtube'
): ParsedYouTubeTrack[] {
  const results: ParsedYouTubeTrack[] = [];
  const seen = new Set<string>();

  const pushTrack = (track: ParsedYouTubeTrack) => {
    if (results.length >= limit) return;
    if (!isValidYouTubeVideoId(track.videoId) || seen.has(track.videoId)) return;
    if (!track.title || track.title === 'Deleted video' || track.title === 'Private video') return;
    seen.add(track.videoId);
    results.push({
      ...track,
      title: track.title.slice(0, 200),
      channelTitle: (track.channelTitle || 'YouTube').slice(0, 120),
    });
  };

  const extractVideoRenderer = (renderer: Record<string, unknown>) => {
    const videoId = String(renderer.videoId || '');
    if (!isValidYouTubeVideoId(videoId)) return;
    const title = readRunsText(renderer.title);
    if (!title) return;

    const channelTitle =
      readRunsText(renderer.ownerText) ||
      readRunsText(renderer.longBylineText) ||
      readRunsText(renderer.shortBylineText) ||
      'YouTube';

    const lengthText = readRunsText(renderer.lengthText);
    const durationSec = parseDurationTextToSeconds(lengthText);
    const thumbList = (renderer.thumbnail as { thumbnails?: unknown[] })?.thumbnails;

    const source: MusicSource = channelTitle.endsWith(' - Topic') ? 'youtube-music' : defaultSource;

    pushTrack({
      videoId,
      title,
      channelTitle,
      thumbnail: pickBestThumbnail(thumbList, videoId),
      durationSec,
      source,
      embeddable: true,
    });
  };

  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object' || results.length >= limit) return;
    if (Array.isArray(node)) {
      for (const child of node) {
        if (results.length >= limit) break;
        walk(child);
      }
      return;
    }
    const rec = node as Record<string, unknown>;
    if (rec.videoRenderer && typeof rec.videoRenderer === 'object') {
      extractVideoRenderer(rec.videoRenderer as Record<string, unknown>);
      return;
    }
    if (rec.playlistVideoRenderer && typeof rec.playlistVideoRenderer === 'object') {
      extractVideoRenderer(rec.playlistVideoRenderer as Record<string, unknown>);
      return;
    }
    for (const val of Object.values(rec)) {
      if (results.length >= limit) break;
      if (val && typeof val === 'object') walk(val);
    }
  };

  walk(payload);
  return results;
}

/**
 * Parses a YouTube Music or YouTube Web playlist `browse` payload into metadata + tracks.
 */
export function parseYouTubePlaylistBrowse(payload: unknown, playlistId: string, limit = 50): ParsedYouTubePlaylist {
  const musicTracks = parseYouTubeMusicItems(payload, limit, 'youtube-music');
  const tracks = musicTracks.length > 0 ? musicTracks : parseYouTubeWebItems(payload, limit, 'youtube-music');

  let title = 'YouTube Playlist';
  let description = '';
  let channelTitle = 'YouTube Music';
  let thumbnail = tracks[0]?.thumbnail || '';

  const findHeader = (node: unknown): boolean => {
    if (!node || typeof node !== 'object') return false;
    if (Array.isArray(node)) {
      for (const c of node) {
        if (findHeader(c)) return true;
      }
      return false;
    }
    const rec = node as Record<string, unknown>;
    const header =
      (rec.musicResponsiveHeaderRenderer as Record<string, unknown> | undefined) ||
      (rec.musicDetailHeaderRenderer as Record<string, unknown> | undefined) ||
      (rec.playlistHeaderRenderer as Record<string, unknown> | undefined);

    if (header) {
      const foundTitle = readRunsText(header.title);
      if (foundTitle) title = foundTitle.slice(0, 140);
      const foundDesc = readRunsText(header.description) || readRunsText(header.subtitle);
      if (foundDesc) description = foundDesc.slice(0, 260);
      const foundAuthor =
        readRunsText(header.straplineTextOne) ||
        readRunsText(header.ownerText) ||
        readRunsText(header.secondSubtitle);
      if (foundAuthor) channelTitle = foundAuthor.slice(0, 100);
      const thumbArr =
        (header.thumbnail as { musicThumbnailRenderer?: { thumbnail?: { thumbnails?: unknown[] } } })
          ?.musicThumbnailRenderer?.thumbnail?.thumbnails ||
        (header.playlistHeaderBanner as { heroPlaylistThumbnailRenderer?: { thumbnail?: { thumbnails?: unknown[] } } })
          ?.heroPlaylistThumbnailRenderer?.thumbnail?.thumbnails;
      if (Array.isArray(thumbArr) && thumbArr.length > 0 && tracks[0]) {
        thumbnail = pickBestThumbnail(thumbArr, tracks[0].videoId);
      }
      return true;
    }

    for (const val of Object.values(rec)) {
      if (val && typeof val === 'object' && findHeader(val)) return true;
    }
    return false;
  };

  findHeader(payload);

  return {
    id: playlistId,
    title,
    description,
    channelTitle,
    thumbnail,
    tracks,
  };
}
