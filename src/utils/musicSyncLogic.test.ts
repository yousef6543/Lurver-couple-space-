import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAuthoritativeCommand,
  computeExpectedPosition,
  createInitialPlayback,
  extractYouTubePlaylistId,
  extractYouTubeVideoId,
  formatDuration,
  isLikelyMusicVideo,
  isRoomReadyForSync,
  parseIsoDurationToSeconds,
  shouldAcceptStateVersion,
  shouldSeekForDrift,
  type AuthoritativeMusicRoom,
  type TrackPayload,
} from './musicSyncLogic.ts';

function makeRoom(): AuthoritativeMusicRoom {
  return {
    roomId: 'room_test_1',
    name: 'Late Night Cairo ↔ KL',
    type: 'music',
    joinCode: 'SY2026',
    ownerId: 'uid_syasya',
    memberIds: ['uid_syasya', 'uid_yousef'],
    playback: createInitialPlayback('room_test_1', 'uid_syasya', 1000),
    queue: [],
    members: {},
    processedCommandIds: [],
    createdAt: 1000,
    updatedAt: 1000,
  };
}

const trackA: TrackPayload = {
  videoId: 'dQw4w9WgXcQ',
  title: 'Never Gonna Give You Up',
  channelTitle: 'Rick Astley',
  thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
  durationSec: 213,
  source: 'youtube',
};

const trackB: TrackPayload = {
  videoId: 'jfKfPfyJRdk',
  title: 'lofi hip hop radio',
  channelTitle: 'Lofi Girl',
  thumbnail: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
  durationSec: 3600,
  source: 'youtube-music',
};

describe('Music Room Synchronization Logic', () => {
  it('extracts valid YouTube video IDs from URLs and rejects invalid/malicious URLs', () => {
    assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(extractYouTubeVideoId('https://music.youtube.com/watch?v=jfKfPfyJRdk&feature=share'), 'jfKfPfyJRdk');
    assert.equal(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=42'), 'dQw4w9WgXcQ');
    assert.equal(extractYouTubeVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
    assert.equal(extractYouTubeVideoId('https://evil.example/watch?v=dQw4w9WgXcQ'), null);
    assert.equal(extractYouTubeVideoId('javascript:alert(1)'), null);
  });

  it('parses ISO-8601 YouTube durations and formats durations cleanly', () => {
    assert.equal(parseIsoDurationToSeconds('PT3M33S'), 213);
    assert.equal(parseIsoDurationToSeconds('PT1H2M5S'), 3725);
    assert.equal(parseIsoDurationToSeconds('PT45S'), 45);
    assert.equal(parseIsoDurationToSeconds('invalid'), 0);
    assert.equal(formatDuration(213), '3:33');
    assert.equal(formatDuration(3725), '1:02:05');
  });

  it('computes expected playback position from saved position + elapsed server time', () => {
    const room = makeRoom();
    const res = applyAuthoritativeCommand(
      room,
      { type: 'PLAY_TRACK', commandId: 'cmd_1', track: trackA },
      { uid: 'uid_syasya', displayName: 'Syasya' },
      10_000
    );
    assert.equal(res.changed, true);
    assert.equal(res.room.playback.version, 1);
    assert.equal(computeExpectedPosition(res.room.playback, 25_500), 15.5);

    const paused = applyAuthoritativeCommand(
      res.room,
      { type: 'PAUSE', commandId: 'cmd_2' },
      { uid: 'uid_yousef', displayName: 'Yousef' },
      25_500
    );
    assert.equal(paused.room.playback.status, 'paused');
    assert.equal(paused.room.playback.position, 15.5);
    assert.equal(paused.room.playback.version, 2);
    // Position remains frozen while paused even as server time advances
    assert.equal(computeExpectedPosition(paused.room.playback, 90_000), 15.5);
  });

  it('applies drift threshold and monotonic version acceptance rules', () => {
    assert.equal(shouldSeekForDrift(10.0, 10.9, 1.6), false);
    assert.equal(shouldSeekForDrift(10.0, 12.1, 1.6), true);
    assert.equal(shouldAcceptStateVersion(5, 4, false), false);
    assert.equal(shouldAcceptStateVersion(5, 5, false), false);
    assert.equal(shouldAcceptStateVersion(5, 6, false), true);
    assert.equal(shouldAcceptStateVersion(5, 5, true), true);
  });

  it('prevents duplicate commandIds and simultaneous TRACK_ENDED double-skips', () => {
    let room = makeRoom();
    room = applyAuthoritativeCommand(
      room,
      { type: 'QUEUE_ADD', commandId: 'add_1', itemId: 'q1', track: trackA },
      { uid: 'uid_syasya', displayName: 'Syasya' },
      1000
    ).room;
    room = applyAuthoritativeCommand(
      room,
      { type: 'QUEUE_ADD', commandId: 'add_2', itemId: 'q2', track: trackB },
      { uid: 'uid_yousef', displayName: 'Yousef' },
      2000
    ).room;

    // Duplicate commandId ignored
    const dup = applyAuthoritativeCommand(
      room,
      { type: 'QUEUE_ADD', commandId: 'add_2', itemId: 'q3', track: trackB },
      { uid: 'uid_yousef', displayName: 'Yousef' },
      2100
    );
    assert.equal(dup.changed, false);
    assert.equal(dup.duplicate, true);
    assert.equal(dup.room.queue.length, 2);

    // Two clients send TRACK_ENDED at the exact same version
    const currentVer = room.playback.version;
    const ended1 = applyAuthoritativeCommand(
      room,
      { type: 'TRACK_ENDED', commandId: 'end_syasya', videoId: trackA.videoId, expectedVersion: currentVer },
      { uid: 'uid_syasya', displayName: 'Syasya' },
      5000
    );
    assert.equal(ended1.changed, true);
    assert.equal(ended1.room.playback.videoId, trackB.videoId);

    const ended2 = applyAuthoritativeCommand(
      ended1.room,
      { type: 'TRACK_ENDED', commandId: 'end_yousef', videoId: trackA.videoId, expectedVersion: currentVer },
      { uid: 'uid_yousef', displayName: 'Yousef' },
      5050
    );
    assert.equal(ended2.changed, false);
    assert.equal(ended2.room.playback.videoId, trackB.videoId);
  });

  it('supports collaborative queue reordering, removal, and previous/next navigation', () => {
    let room = makeRoom();
    room = applyAuthoritativeCommand(
      room,
      { type: 'QUEUE_ADD', commandId: 'a1', itemId: 'q1', track: trackA },
      { uid: 'uid_syasya', displayName: 'Syasya' },
      1000
    ).room;
    room = applyAuthoritativeCommand(
      room,
      { type: 'QUEUE_ADD', commandId: 'a2', itemId: 'q2', track: trackB },
      { uid: 'uid_yousef', displayName: 'Yousef' },
      1100
    ).room;

    const reordered = applyAuthoritativeCommand(
      room,
      { type: 'QUEUE_REORDER', commandId: 're1', fromIndex: 0, toIndex: 1 },
      { uid: 'uid_yousef', displayName: 'Yousef' },
      1200
    );
    assert.equal(reordered.changed, true);
    assert.equal(reordered.room.queue[0].id, 'q2');
    assert.equal(reordered.room.queue[1].id, 'q1');

    const removedCurrent = applyAuthoritativeCommand(
      reordered.room,
      { type: 'QUEUE_REMOVE', commandId: 'rm1', itemId: 'q1' },
      { uid: 'uid_syasya', displayName: 'Syasya' },
      1300
    );
    assert.equal(removedCurrent.changed, true);
    assert.equal(removedCurrent.room.queue.length, 1);
    assert.equal(removedCurrent.room.playback.videoId, trackB.videoId);
  });

  it('blocks room subcollection sync while a room has pending local writes or lacks user membership', () => {
    assert.equal(isRoomReadyForSync(null, 'uid_yousef'), false);
    assert.equal(
      isRoomReadyForSync({ roomId: 'rm_1', memberIds: ['uid_yousef'], hasPendingWrites: true }, 'uid_yousef'),
      false
    );
    assert.equal(
      isRoomReadyForSync({ roomId: 'rm_1', memberIds: ['uid_syasya'], hasPendingWrites: false }, 'uid_yousef'),
      false
    );
    assert.equal(
      isRoomReadyForSync({ roomId: 'rm_1', memberIds: ['uid_yousef'], hasPendingWrites: false }, 'uid_yousef'),
      true
    );
  });

  it('extracts YouTube and YouTube Music playlist IDs and identifies music videos accurately', () => {
    assert.equal(
      extractYouTubePlaylistId('https://music.youtube.com/playlist?list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI'),
      'PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI'
    );
    assert.equal(
      extractYouTubePlaylistId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=OLAK5uy_k1234567890'),
      'OLAK5uy_k1234567890'
    );
    assert.equal(extractYouTubePlaylistId('PL1234567890abcdef'), 'PL1234567890abcdef');
    assert.equal(extractYouTubePlaylistId('https://evil.example/playlist?list=PL1234567890'), null);
    assert.equal(extractYouTubePlaylistId('not a playlist'), null);

    assert.equal(isLikelyMusicVideo('10', 'Random Channel', 'Song'), true);
    assert.equal(isLikelyMusicVideo('22', 'Coldplay - Topic', 'Yellow'), true);
    assert.equal(isLikelyMusicVideo('22', 'Tech Vlog', 'How to cook pasta'), false);
  });
});


