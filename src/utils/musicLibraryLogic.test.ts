import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_MUSIC_LIBRARY_STATE,
  addListeningSeconds,
  addTrackToPlaylist,
  createUserPlaylist,
  formatSleepTimer,
  getListeningStats,
  isTrackLiked,
  parseExternalPlaylistLink,
  recordTrackPlay,
  toggleLikedTrack,
  type HubTrack,
} from './musicLibraryLogic';

const sampleTrack: HubTrack = {
  id: 'yt_abc123',
  videoId: 'abc123',
  title: 'Midnight Rain',
  artist: 'Studio Sessions',
  thumbnail: '',
  durationSec: 215,
};

test('toggleLikedTrack adds and removes tracks cleanly', () => {
  const s1 = toggleLikedTrack(INITIAL_MUSIC_LIBRARY_STATE, sampleTrack);
  assert.equal(isTrackLiked(s1, sampleTrack.id), true);
  assert.equal(s1.likedTracks.length, 1);

  const s2 = toggleLikedTrack(s1, sampleTrack);
  assert.equal(isTrackLiked(s2, sampleTrack.id), false);
  assert.equal(s2.likedTracks.length, 0);
});

test('recordTrackPlay and addListeningSeconds compute accurate listening stats', () => {
  let state = recordTrackPlay(INITIAL_MUSIC_LIBRARY_STATE, sampleTrack, 1000);
  state = recordTrackPlay(state, sampleTrack, 2000);
  state = addListeningSeconds(state, 310);

  const stats = getListeningStats(state);
  assert.equal(stats.minutesListened, 5);
  assert.equal(stats.totalTracksPlayed, 2);
  assert.equal(stats.topSong?.track.id, sampleTrack.id);
  assert.equal(stats.topSong?.plays, 2);
});

test('createUserPlaylist and addTrackToPlaylist deduplicate tracks', () => {
  let state = createUserPlaylist(INITIAL_MUSIC_LIBRARY_STATE, 'Late Night Drive', 'Chill vibes');
  assert.equal(state.playlists.length, 1);
  const plId = state.playlists[0].id;

  state = addTrackToPlaylist(state, plId, sampleTrack);
  state = addTrackToPlaylist(state, plId, sampleTrack);
  assert.equal(state.playlists[0].tracks.length, 1);
});

test('parseExternalPlaylistLink recognizes YouTube and Spotify playlist URLs', () => {
  assert.deepEqual(
    parseExternalPlaylistLink('https://music.youtube.com/playlist?list=PL123456'),
    { provider: 'youtube', listId: 'PL123456' }
  );
  assert.deepEqual(
    parseExternalPlaylistLink('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc'),
    { provider: 'spotify', listId: '37i9dQZF1DXcBWIGoYBM5M' }
  );
  assert.equal(formatSleepTimer(95), '1:35');
  assert.equal(formatSleepTimer(0), 'Off');
});
