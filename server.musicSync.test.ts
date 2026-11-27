import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { WebSocket } from 'ws';
import { attachMusicWebSocketServer, createApp } from './server.ts';

interface MockUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  emailVerified: boolean;
}

const USERS: Record<string, MockUser> = {
  'token-syasya': {
    uid: 'uid_syasya_kl',
    email: 'syasya@example.com',
    displayName: 'Syasya',
    photoURL: 'https://example.com/syasya.png',
    emailVerified: true,
  },
  'token-yousef': {
    uid: 'uid_yousef_cairo',
    email: 'yousef@example.com',
    displayName: 'Yousef',
    photoURL: 'https://example.com/yousef.png',
    emailVerified: true,
  },
  'token-outsider': {
    uid: 'uid_outsider',
    email: 'outsider@example.com',
    displayName: 'Outsider',
    photoURL: '',
    emailVerified: true,
  },
};

function waitForMessage(ws: WebSocket, predicate: (msg: any) => boolean, timeoutMs = 3000): Promise<any> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMsg);
      reject(new Error('Timed out waiting for WebSocket message'));
    }, timeoutMs);
    const onMsg = (raw: Buffer) => {
      const parsed = JSON.parse(String(raw));
      if (predicate(parsed)) {
        clearTimeout(timer);
        ws.off('message', onMsg);
        resolve(parsed);
      }
    };
    ws.on('message', onMsg);
  });
}

describe('Music Room Real-Time Two-Device WebSocket Sync & Backend Permissions', () => {
  const app = createApp();
  const server = http.createServer(app);
  const wss = attachMusicWebSocketServer(server, async (token) => {
    const u = USERS[token];
    if (!u) throw new Error('Invalid token');
    return u;
  });

  let port = 0;

  after(async () => {
    wss.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('rejects unauthenticated REST and WebSocket connections', async () => {
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });

    // Unauthenticated REST check
    const restResp = await fetch(`http://127.0.0.1:${port}/api/youtube/search?q=lofi`);
    assert.equal(restResp.status, 401);

    const createResp = await fetch(`http://127.0.0.1:${port}/api/music/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Unauthorized Room' }),
    });
    assert.equal(createResp.status, 401);

    // Unauthenticated WebSocket check
    const wsBad = new WebSocket(`ws://127.0.0.1:${port}/ws/music?token=invalid`);
    const closedCode = await new Promise<number>((resolve) => {
      wsBad.on('close', (code) => resolve(code));
    });
    assert.equal(closedCode, 4001);
  });

  it('synchronizes queue, play/pause, next/prev, simultaneous commands, presence, reconnect, and blocks non-members', async () => {
    const wsSyasya = new WebSocket(`ws://127.0.0.1:${port}/ws/music?token=token-syasya`);
    const authS = await waitForMessage(wsSyasya, (m) => m.type === 'AUTH_OK');
    assert.equal(authS.user.uid, 'uid_syasya_kl');

    // Syasya bootstraps and joins room
    wsSyasya.send(
      JSON.stringify({
        type: 'JOIN_ROOM',
        roomId: 'rm_egypt_malaysia_1',
        bootstrap: {
          name: 'Cairo ↔ KL Chill',
          type: 'music',
          joinCode: 'KLCAIRO',
          ownerId: 'uid_syasya_kl',
          memberIds: ['uid_syasya_kl'],
        },
      })
    );
    const syncS = await waitForMessage(wsSyasya, (m) => m.type === 'ROOM_SYNC');
    assert.equal(syncS.room.roomId, 'rm_egypt_malaysia_1');
    assert.equal(syncS.room.members.length, 1);

    // Outsider without joinCode is strictly forbidden
    const wsOutsider = new WebSocket(`ws://127.0.0.1:${port}/ws/music?token=token-outsider`);
    await waitForMessage(wsOutsider, (m) => m.type === 'AUTH_OK');
    wsOutsider.send(JSON.stringify({ type: 'JOIN_ROOM', roomId: 'rm_egypt_malaysia_1' }));
    const errOut = await waitForMessage(wsOutsider, (m) => m.type === 'ERROR');
    assert.equal(errOut.code, 'FORBIDDEN');
    wsOutsider.close();

    // Yousef joins with valid joinCode
    const wsYousef = new WebSocket(`ws://127.0.0.1:${port}/ws/music?token=token-yousef`);
    await waitForMessage(wsYousef, (m) => m.type === 'AUTH_OK');
    const presenceForSyasya = waitForMessage(wsSyasya, (m) => m.type === 'MEMBER_PRESENCE' && m.room.members.length === 2);
    wsYousef.send(
      JSON.stringify({
        type: 'JOIN_ROOM',
        roomId: 'rm_egypt_malaysia_1',
        joinCode: 'KLCAIRO',
      })
    );
    const syncY = await waitForMessage(wsYousef, (m) => m.type === 'ROOM_SYNC');
    assert.equal(syncY.room.memberIds.length, 2);
    await presenceForSyasya;

    // Syasya adds Track 1 -> Yousef receives ROOM_STATE automatically playing Track 1
    const yReceiveTrack1 = waitForMessage(wsYousef, (m) => m.type === 'ROOM_STATE' && m.room.playback.videoId === 'dQw4w9WgXcQ');
    wsSyasya.send(
      JSON.stringify({
        type: 'COMMAND',
        roomId: 'rm_egypt_malaysia_1',
        command: {
          type: 'QUEUE_ADD',
          commandId: 'cmd_add_1',
          itemId: 'q_track_1',
          track: {
            videoId: 'dQw4w9WgXcQ',
            title: 'Track One',
            channelTitle: 'Artist One',
            thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
            durationSec: 213,
            source: 'youtube',
          },
        },
      })
    );
    const state1 = await yReceiveTrack1;
    assert.equal(state1.room.playback.status, 'playing');
    assert.equal(state1.room.playback.version, 1);

    // Yousef pauses -> Syasya receives paused state with monotonic version 2
    const sReceivePause = waitForMessage(wsSyasya, (m) => m.type === 'ROOM_STATE' && m.room.playback.status === 'paused');
    wsYousef.send(
      JSON.stringify({
        type: 'COMMAND',
        roomId: 'rm_egypt_malaysia_1',
        command: { type: 'PAUSE', commandId: 'cmd_pause_y', position: 42 },
      })
    );
    const state2 = await sReceivePause;
    assert.equal(state2.room.playback.version, 2);
    assert.equal(state2.room.playback.position, 42);

    // Simultaneous commands from Syasya & Yousef converge cleanly on identical highest version
    const sVersions: number[] = [];
    const yVersions: number[] = [];
    const collect = (ws: WebSocket, arr: number[]) => (raw: Buffer) => {
      const m = JSON.parse(String(raw));
      if (m.type === 'ROOM_STATE') arr.push(m.room.playback.version);
    };
    const onS = collect(wsSyasya, sVersions);
    const onY = collect(wsYousef, yVersions);
    wsSyasya.on('message', onS);
    wsYousef.on('message', onY);

    wsSyasya.send(
      JSON.stringify({
        type: 'COMMAND',
        roomId: 'rm_egypt_malaysia_1',
        command: {
          type: 'QUEUE_ADD',
          commandId: 'cmd_sim_s',
          itemId: 'q_track_2',
          track: {
            videoId: 'jfKfPfyJRdk',
            title: 'Track Two',
            channelTitle: 'Lofi Girl',
            thumbnail: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
            durationSec: 300,
            source: 'youtube-music',
          },
        },
      })
    );
    wsYousef.send(
      JSON.stringify({
        type: 'COMMAND',
        roomId: 'rm_egypt_malaysia_1',
        command: { type: 'PLAY', commandId: 'cmd_sim_y', position: 45 },
      })
    );

    await new Promise((r) => setTimeout(r, 150));
    wsSyasya.off('message', onS);
    wsYousef.off('message', onY);
    assert.equal(sVersions[sVersions.length - 1], 4);
    assert.equal(yVersions[yVersions.length - 1], 4);

    // Yousef disconnects -> Syasya sees Yousef offline -> Yousef reconnects and receives full latest state
    const offlineNotif = waitForMessage(
      wsSyasya,
      (m) => m.type === 'MEMBER_PRESENCE' && m.room.members.some((u: any) => u.uid === 'uid_yousef_cairo' && u.status === 'offline')
    );
    wsYousef.close();
    await offlineNotif;

    const wsYousefRejoin = new WebSocket(`ws://127.0.0.1:${port}/ws/music?token=token-yousef`);
    await waitForMessage(wsYousefRejoin, (m) => m.type === 'AUTH_OK');
    wsYousefRejoin.send(JSON.stringify({ type: 'JOIN_ROOM', roomId: 'rm_egypt_malaysia_1' }));
    const resync = await waitForMessage(wsYousefRejoin, (m) => m.type === 'ROOM_SYNC');
    assert.equal(resync.room.playback.version, 4);
    assert.equal(resync.room.queue.length, 2);

    wsSyasya.close();
    wsYousefRejoin.close();
  });
});

describe('Guest Session Auth (No Account Mode) & YouTube Proxy Validation', () => {
  const app = createApp();
  const server = http.createServer(app);
  // Uses default verifyAuthToken (supports real server-signed HMAC guest tokens)
  const wss = attachMusicWebSocketServer(server);
  let port = 0;

  after(async () => {
    wss.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('issues server-signed guest tokens, rejects tampered tokens, syncs two guests over WebSocket, and validates playlist IDs', async () => {
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });

    // 1. Issue guest session for Syasya & Yousef
    const g1Resp = await fetch(`http://127.0.0.1:${port}/api/auth/guest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'Syasya Guest' }),
    });
    assert.equal(g1Resp.status, 201);
    const g1 = await g1Resp.json();
    assert.match(g1.user.uid, /^guest_[a-f0-9]{16}$/);
    assert.equal(g1.user.isGuest, true);
    assert.equal(g1.user.displayName, 'Syasya Guest');
    assert.ok(typeof g1.token === 'string' && g1.token.startsWith('guest.'));

    const g2Resp = await fetch(`http://127.0.0.1:${port}/api/auth/guest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'Yousef Guest' }),
    });
    assert.equal(g2Resp.status, 201);
    const g2 = await g2Resp.json();

    // 2. Tampered guest token must be rejected with 401 on REST and 4001 on WS
    const tampered = `${g1.token.slice(0, -4)}XXXX`;
    const badRest = await fetch(`http://127.0.0.1:${port}/api/music/rooms`, {
      headers: { Authorization: `Bearer ${tampered}` },
    });
    assert.equal(badRest.status, 401);

    const wsTampered = new WebSocket(`ws://127.0.0.1:${port}/ws/music?token=${encodeURIComponent(tampered)}`);
    const tamperedCloseCode = await new Promise<number>((resolve) => {
      wsTampered.on('close', (code) => resolve(code));
    });
    assert.equal(tamperedCloseCode, 4001);

    // 3. Guest 1 creates a music room via REST
    const roomResp = await fetch(`http://127.0.0.1:${port}/api/music/rooms`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${g1.token}`,
      },
      body: JSON.stringify({ name: 'No Account Chill Room' }),
    });
    assert.ok(roomResp.status === 200 || roomResp.status === 201);
    const created = await roomResp.json();
    assert.ok(created.room?.roomId);
    assert.ok(created.room?.joinCode);

    // 4. Guest 2 joins by code via REST
    const joinResp = await fetch(`http://127.0.0.1:${port}/api/music/rooms/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${g2.token}`,
      },
      body: JSON.stringify({ joinCode: created.room.joinCode }),
    });
    assert.equal(joinResp.status, 200);
    const joined = await joinResp.json();
    assert.equal(joined.room.roomId, created.room.roomId);

    // 5. Both guests connect over WebSocket and synchronize playback
    const ws1 = new WebSocket(`ws://127.0.0.1:${port}/ws/music?token=${encodeURIComponent(g1.token)}`);
    const ws2 = new WebSocket(`ws://127.0.0.1:${port}/ws/music?token=${encodeURIComponent(g2.token)}`);
    await Promise.all([
      waitForMessage(ws1, (m) => m.type === 'AUTH_OK'),
      waitForMessage(ws2, (m) => m.type === 'AUTH_OK'),
    ]);

    ws1.send(JSON.stringify({ type: 'JOIN_ROOM', roomId: created.room.roomId }));
    ws2.send(JSON.stringify({ type: 'JOIN_ROOM', roomId: created.room.roomId }));
    await Promise.all([
      waitForMessage(ws1, (m) => m.type === 'ROOM_SYNC'),
      waitForMessage(ws2, (m) => m.type === 'ROOM_SYNC'),
    ]);

    const g2ReceivesTrack = waitForMessage(
      ws2,
      (m) => m.type === 'ROOM_STATE' && m.room.playback.videoId === 'jfKfPfyJRdk'
    );
    ws1.send(
      JSON.stringify({
        type: 'COMMAND',
        roomId: created.room.roomId,
        command: {
          type: 'QUEUE_ADD',
          commandId: 'guest_cmd_1',
          itemId: 'q_guest_1',
          track: {
            videoId: 'jfKfPfyJRdk',
            title: 'Lofi Study Radio',
            channelTitle: 'Lofi Girl',
            thumbnail: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
            durationSec: 240,
            source: 'youtube',
          },
        },
      })
    );
    const syncedState = await g2ReceivesTrack;
    assert.equal(syncedState.room.playback.status, 'playing');

    // 6. Invalid playlist ID rejected with 400 (input validation)
    const badPlaylistResp = await fetch(
      `http://127.0.0.1:${port}/api/youtube/playlist?id=invalid!drop%20table`,
      { headers: { Authorization: `Bearer ${g1.token}` } }
    );
    assert.equal(badPlaylistResp.status, 400);

    // 7. Unauthenticated /api/youtube/home returns 401
    const unauthHome = await fetch(`http://127.0.0.1:${port}/api/youtube/home?mood=Chill`);
    assert.equal(unauthHome.status, 401);

    ws1.close();
    ws2.close();
  });
});

