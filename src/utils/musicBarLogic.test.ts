import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialPlayback, type MusicQueueItem, type RoomPlaybackState } from './musicSyncLogic';
import {
  deriveMusicBarState,
  shouldMountFloatingYouTubePlayer,
  shouldMountMiniPlayer,
} from './musicBarLogic';

function makeQueueItem(id: string, videoId: string, title: string, order: number): MusicQueueItem {
  return {
    id,
    videoId,
    title,
    channelTitle: 'Artist',
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    durationSec: 200,
    source: 'youtube',
    addedByUid: 'u1',
    addedByName: 'Syasya',
    addedAt: 1000,
    order,
  };
}

test('Persistent Music Bar Logic', async (t) => {
  await t.test('returns clean idle state when signed out', () => {
    const res = deriveMusicBarState({
      isSignedIn: false,
      activeRoomName: null,
      playback: createInitialPlayback('', ''),
      queue: [],
      currentSec: 0,
      durationSec: 0,
    });

    assert.equal(res.hasTrack, false);
    assert.equal(res.isPlaying, false);
    assert.equal(res.songTitle, 'No song playing');
    assert.equal(res.subtitle, 'Open Music Room to listen together');
    assert.equal(res.canPlayPause, false);
    assert.equal(res.canSkipNext, false);
    assert.equal(res.canSkipPrev, false);
    assert.equal(res.progressPercent, 0);
    assert.equal(res.upNextTitle, null);
  });

  await t.test('enables transport controls when connected room has queued items even before first play', () => {
    const q = [makeQueueItem('q1', 'dQw4w9WgXcQ', 'Cairo Rain Acoustic', 0)];
    const res = deriveMusicBarState({
      isSignedIn: true,
      activeRoomName: 'Cairo ↔ KL Night',
      playback: createInitialPlayback('u1', 'Syasya'),
      queue: q,
      currentSec: 0,
      durationSec: 0,
    });

    assert.equal(res.hasTrack, false);
    assert.equal(res.songTitle, 'Cairo Rain Acoustic');
    assert.equal(res.canPlayPause, true);
    assert.equal(res.canSkipNext, true);
    assert.equal(res.canSkipPrev, true);
    assert.equal(res.upNextTitle, 'Cairo Rain Acoustic');
  });

  await t.test('computes active playing state, clamped progress percentage, and up-next track', () => {
    const q = [
      makeQueueItem('q1', 'aaaaaaaaaaa', 'Midnight Lo-Fi', 0),
      makeQueueItem('q2', 'bbbbbbbbbbb', 'KL Sunrise Mix', 1),
    ];
    const pb: RoomPlaybackState = {
      ...createInitialPlayback('u1', 'Syasya'),
      videoId: 'aaaaaaaaaaa',
      title: 'Midnight Lo-Fi',
      channelTitle: 'Warm Tape',
      durationSec: 200,
      status: 'playing',
      currentQueueItemId: 'q1',
      version: 3,
    };

    const res = deriveMusicBarState({
      isSignedIn: true,
      activeRoomName: 'Late Study Room',
      playback: pb,
      queue: q,
      currentSec: 100,
      durationSec: 200,
    });

    assert.equal(res.hasTrack, true);
    assert.equal(res.isPlaying, true);
    assert.equal(res.songTitle, 'Midnight Lo-Fi');
    assert.equal(res.subtitle, 'Warm Tape · Late Study Room');
    assert.equal(res.progressPercent, 50);
    assert.equal(res.elapsedLabel, '1:40');
    assert.equal(res.durationLabel, '3:20');
    assert.equal(res.upNextTitle, 'KL Sunrise Mix');
    assert.equal(res.canPlayPause, true);
    assert.equal(res.canSkipNext, true);
    assert.equal(res.canSkipPrev, true);
  });

  await t.test('clamps overflow progress and handles paused state', () => {
    const pb: RoomPlaybackState = {
      ...createInitialPlayback('u1', 'Yousef'),
      videoId: 'ccccccccccc',
      title: 'Soft Oud',
      channelTitle: 'Acoustic Studio',
      durationSec: 120,
      status: 'paused',
      version: 4,
    };

    const res = deriveMusicBarState({
      isSignedIn: true,
      activeRoomName: 'Our Room',
      playback: pb,
      queue: [],
      currentSec: 180,
      durationSec: 120,
    });

    assert.equal(res.isPlaying, false);
    assert.equal(res.progressPercent, 100);
    assert.equal(res.elapsedLabel, '2:00');
    assert.equal(res.canPlayPause, true);
    assert.equal(res.canSkipNext, false);
    assert.equal(res.canSkipPrev, true);
  });

  await t.test('shouldMountMiniPlayer guarantees single active YouTube player across views', () => {
    assert.equal(
      shouldMountMiniPlayer({ isMusicRoomVisible: true, activeRoomId: 'rm_1', videoId: 'dQw4w9WgXcQ' }),
      false
    );
    assert.equal(
      shouldMountMiniPlayer({ isMusicRoomVisible: false, activeRoomId: 'rm_1', videoId: 'dQw4w9WgXcQ' }),
      true
    );
    assert.equal(
      shouldMountMiniPlayer({ isMusicRoomVisible: false, activeRoomId: 'rm_1', videoId: null }),
      false
    );
    assert.equal(
      shouldMountMiniPlayer({ isMusicRoomVisible: false, activeRoomId: null, videoId: 'dQw4w9WgXcQ' }),
      false
    );
  });

  await t.test('shouldMountFloatingYouTubePlayer selects room or standalone outside Music Hub', () => {
    assert.equal(
      shouldMountFloatingYouTubePlayer({
        isMusicRoomVisible: true,
        usingLocal: false,
        activeRoomId: null,
        roomVideoId: null,
        standaloneVideoId: 'dQw4w9WgXcQ',
      }),
      null
    );
    assert.equal(
      shouldMountFloatingYouTubePlayer({
        isMusicRoomVisible: false,
        usingLocal: false,
        activeRoomId: 'rm_1',
        roomVideoId: 'aaaaaaaaaaa',
        standaloneVideoId: 'bbbbbbbbbbb',
      }),
      'room'
    );
    assert.equal(
      shouldMountFloatingYouTubePlayer({
        isMusicRoomVisible: false,
        usingLocal: false,
        activeRoomId: null,
        roomVideoId: null,
        standaloneVideoId: 'bbbbbbbbbbb',
      }),
      'standalone'
    );
    assert.equal(
      shouldMountFloatingYouTubePlayer({
        isMusicRoomVisible: false,
        usingLocal: true,
        activeRoomId: null,
        roomVideoId: null,
        standaloneVideoId: 'bbbbbbbbbbb',
      }),
      null
    );
  });
});
