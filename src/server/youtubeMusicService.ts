import {
  parseYouTubeMusicItems,
  parseYouTubePlaylistBrowse,
  parseYouTubeWebItems,
  type ParsedYouTubePlaylist,
  type ParsedYouTubeTrack,
} from '../utils/youtubeMusicParser.ts';

const YT_MUSIC_CLIENT = {
  clientName: 'WEB_REMIX',
  clientVersion: '1.20240715.01.00',
  hl: 'en',
  gl: 'US',
};

const YT_WEB_CLIENT = {
  clientName: 'WEB',
  clientVersion: '2.20240715.01.00',
  hl: 'en',
  gl: 'US',
};

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

// Filter param for Songs on YouTube Music InnerTube search
const YT_MUSIC_SONGS_PARAM = 'EgWKAQIIAWoMEAMQBBAJEAoQBRAV';

async function postInnerTube(
  host: 'music' | 'www',
  endpoint: 'search' | 'browse',
  body: Record<string, unknown>
): Promise<unknown> {
  // Strictly allowlisted YouTube hosts only
  const baseUrl = host === 'music' ? 'https://music.youtube.com' : 'https://www.youtube.com';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const resp = await fetch(`${baseUrl}/youtubei/v1/${endpoint}?prettyPrint=false`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': USER_AGENT,
        Origin: baseUrl,
        Referer: `${baseUrl}/`,
        'Accept-Language': 'en-US,en;q=0.9',
      },
      body: JSON.stringify(body),
    });
    if (!resp.ok) {
      throw new Error(`YouTube ${endpoint} returned HTTP ${resp.status}`);
    }
    return await resp.json();
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Live YouTube Music & YouTube search via InnerTube (no API key needed).
 */
export async function searchYouTubeInnerTube(
  query: string,
  sourceFilter: 'all' | 'youtube' | 'youtube-music' = 'all',
  limit = 16
): Promise<{ items: ParsedYouTubeTrack[]; sourceNote: string }> {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return { items: [], sourceNote: 'YouTube Music' };
  }

  // Prefer YouTube Music (WEB_REMIX) for music-first discovery & 'youtube-music' / 'all'
  if (sourceFilter !== 'youtube') {
    try {
      const musicJson = await postInnerTube('music', 'search', {
        context: { client: YT_MUSIC_CLIENT },
        query: cleanQuery,
        params: YT_MUSIC_SONGS_PARAM,
      });
      const tracks = parseYouTubeMusicItems(musicJson, limit, 'youtube-music');
      if (tracks.length > 0) {
        return {
          items: tracks,
          sourceNote: 'Live YouTube Music results · Played via official YouTube IFrame Player.',
        };
      }
      // Retry YouTube Music search without song-only filter if query was broad/artist/mix
      const broadMusicJson = await postInnerTube('music', 'search', {
        context: { client: YT_MUSIC_CLIENT },
        query: cleanQuery,
      });
      const broadTracks = parseYouTubeMusicItems(broadMusicJson, limit, 'youtube-music');
      if (broadTracks.length > 0) {
        return {
          items: broadTracks,
          sourceNote: 'Live YouTube Music results · Played via official YouTube IFrame Player.',
        };
      }
    } catch {
      // Fall through cleanly to YouTube Web InnerTube
    }
  }

  // Standard YouTube Web InnerTube search
  const webJson = await postInnerTube('www', 'search', {
    context: { client: YT_WEB_CLIENT },
    query: cleanQuery,
  });
  const webTracks = parseYouTubeWebItems(
    webJson,
    limit,
    sourceFilter === 'youtube-music' ? 'youtube-music' : 'youtube'
  );
  return {
    items: webTracks,
    sourceNote: 'Live YouTube results · Played via official YouTube IFrame Player.',
  };
}

/**
 * Loads a public YouTube or YouTube Music playlist directly via InnerTube `browse`.
 */
export async function fetchYouTubePlaylistInnerTube(
  playlistId: string,
  limit = 40
): Promise<ParsedYouTubePlaylist> {
  const browseId = playlistId.startsWith('VL') ? playlistId : `VL${playlistId}`;

  // Try YouTube Music first
  try {
    const musicJson = await postInnerTube('music', 'browse', {
      context: { client: YT_MUSIC_CLIENT },
      browseId,
    });
    const parsed = parseYouTubePlaylistBrowse(musicJson, playlistId, limit);
    if (parsed.tracks.length > 0) {
      return parsed;
    }
  } catch {
    // Fall through to standard YouTube Web browse
  }

  const webJson = await postInnerTube('www', 'browse', {
    context: { client: YT_WEB_CLIENT },
    browseId,
  });
  return parseYouTubePlaylistBrowse(webJson, playlistId, limit);
}
