import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseDurationTextToSeconds,
  parseYouTubeMusicItems,
  parseYouTubePlaylistBrowse,
  parseYouTubeWebItems,
} from './youtubeMusicParser.ts';

test('parseDurationTextToSeconds parses mm:ss and hh:mm:ss cleanly', () => {
  assert.equal(parseDurationTextToSeconds('3:45'), 225);
  assert.equal(parseDurationTextToSeconds('0:59'), 59);
  assert.equal(parseDurationTextToSeconds('1:02:05'), 3725);
  assert.equal(parseDurationTextToSeconds('LIVE'), 0);
  assert.equal(parseDurationTextToSeconds(''), 0);
});

test('parseYouTubeMusicItems extracts tracks from WEB_REMIX search payload', () => {
  const samplePayload = {
    contents: {
      tabbedSearchResultsRenderer: {
        tabs: [
          {
            tabRenderer: {
              content: {
                sectionListRenderer: {
                  contents: [
                    {
                      musicShelfRenderer: {
                        contents: [
                          {
                            musicResponsiveListItemRenderer: {
                              playlistItemData: { videoId: 'jfKfPfyJRdk' },
                              thumbnail: {
                                musicThumbnailRenderer: {
                                  thumbnail: {
                                    thumbnails: [
                                      { url: 'https://lh3.googleusercontent.com/small', width: 60 },
                                      { url: 'https://lh3.googleusercontent.com/medium', width: 544 },
                                    ],
                                  },
                                },
                              },
                              flexColumns: [
                                {
                                  musicResponsiveListItemFlexColumnRenderer: {
                                    text: { runs: [{ text: 'Midnight Lofi Beats' }] },
                                  },
                                },
                                {
                                  musicResponsiveListItemFlexColumnRenderer: {
                                    text: {
                                      runs: [
                                        { text: 'Song' },
                                        { text: ' • ' },
                                        { text: 'Lofi Girl' },
                                        { text: ' • ' },
                                        { text: '3:12' },
                                      ],
                                    },
                                  },
                                },
                              ],
                            },
                          },
                          {
                            // Duplicate videoId should be deduplicated
                            musicResponsiveListItemRenderer: {
                              playlistItemData: { videoId: 'jfKfPfyJRdk' },
                              flexColumns: [
                                {
                                  musicResponsiveListItemFlexColumnRenderer: {
                                    text: { runs: [{ text: 'Duplicate' }] },
                                  },
                                },
                              ],
                            },
                          },
                        ],
                      },
                    },
                  ],
                },
              },
            },
          },
        ],
      },
    },
  };

  const tracks = parseYouTubeMusicItems(samplePayload, 10);
  assert.equal(tracks.length, 1);
  assert.equal(tracks[0].videoId, 'jfKfPfyJRdk');
  assert.equal(tracks[0].title, 'Midnight Lofi Beats');
  assert.equal(tracks[0].channelTitle, 'Lofi Girl');
  assert.equal(tracks[0].durationSec, 192);
  assert.equal(tracks[0].thumbnail, 'https://lh3.googleusercontent.com/medium');
  assert.equal(tracks[0].source, 'youtube-music');
});

test('parseYouTubeWebItems extracts videoRenderer items and detects Topic channels', () => {
  const samplePayload = {
    contents: [
      {
        videoRenderer: {
          videoId: 'dQw4w9WgXcQ',
          title: { runs: [{ text: 'Never Gonna Give You Up' }] },
          ownerText: { runs: [{ text: 'Rick Astley - Topic' }] },
          lengthText: { simpleText: '3:33' },
          thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg', width: 480 }] },
        },
      },
    ],
  };

  const items = parseYouTubeWebItems(samplePayload, 10);
  assert.equal(items.length, 1);
  assert.equal(items[0].videoId, 'dQw4w9WgXcQ');
  assert.equal(items[0].durationSec, 213);
  assert.equal(items[0].source, 'youtube-music');
});

test('parseYouTubePlaylistBrowse extracts playlist header and tracks', () => {
  const payload = {
    header: {
      musicResponsiveHeaderRenderer: {
        title: { runs: [{ text: 'Evening Acoustics' }] },
        straplineTextOne: { runs: [{ text: 'YouTube Music' }] },
        description: { runs: [{ text: 'Soft guitar & vocals' }] },
      },
    },
    contents: {
      items: [
        {
          playlistVideoRenderer: {
            videoId: '5qap5aO4i9A',
            title: { runs: [{ text: 'Chill Acoustic Session' }] },
            shortBylineText: { runs: [{ text: 'Acoustic Café' }] },
            lengthText: { simpleText: '4:05' },
          },
        },
      ],
    },
  };

  const parsed = parseYouTubePlaylistBrowse(payload, 'PL1234567890', 20);
  assert.equal(parsed.id, 'PL1234567890');
  assert.equal(parsed.title, 'Evening Acoustics');
  assert.equal(parsed.channelTitle, 'YouTube Music');
  assert.equal(parsed.tracks.length, 1);
  assert.equal(parsed.tracks[0].videoId, '5qap5aO4i9A');
  assert.equal(parsed.tracks[0].durationSec, 245);
});
