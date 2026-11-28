import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { WebSocket } from 'ws';
import {
  attachCoupleWebSocketServer,
  createApp,
  resetCoupleSpaceForTest,
} from './server.ts';

function waitForWsMessage(
  ws: WebSocket,
  predicate: (msg: any) => boolean,
  timeoutMs = 3000
): Promise<any> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMsg);
      reject(new Error('Timed out waiting for WS message'));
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

describe('Mandatory Auth, Strict Account Isolation & 1-to-1 Pairing Server Tests', () => {
  const app = createApp();
  const server = http.createServer(app);
  const wss = attachCoupleWebSocketServer(server);
  let port = 0;

  before(async () => {
    resetCoupleSpaceForTest();
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });
  });

  after(async () => {
    for (const client of wss.clients) {
      client.terminate();
    }
    wss.close();
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('rejects unauthenticated and guest access across couple/pair REST endpoints and /ws/couple', async () => {
    const base = `http://127.0.0.1:${port}`;
    const unauthState = await fetch(`${base}/api/couple/state`);
    assert.equal(unauthState.status, 401);

    const unauthPair = await fetch(`${base}/api/pair/status`);
    assert.equal(unauthPair.status, 401);

    const unauthNote = await fetch(`${base}/api/couple/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Partner': 'Yousef' },
      body: JSON.stringify({ text: 'Unauthorized note' }),
    });
    assert.equal(unauthNote.status, 401);

    // Guest token must also be rejected on private couple/pair endpoints
    const guestRes = await fetch(`${base}/api/auth/guest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'Intruder' }),
    });
    const guestJson = await guestRes.json();
    assert.ok(guestJson.token);

    const guestCouple = await fetch(`${base}/api/couple/state`, {
      headers: { Authorization: `Bearer ${guestJson.token}` },
    });
    assert.equal(guestCouple.status, 403);

    const guestPair = await fetch(`${base}/api/pair/status`, {
      headers: { Authorization: `Bearer ${guestJson.token}` },
    });
    assert.equal(guestPair.status, 403);

    // Unauthenticated /ws/couple closes immediately with 4001
    const closeCode = await new Promise<number>((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/couple`);
      ws.on('close', (code) => resolve(code));
    });
    assert.equal(closeCode, 4001);
  });

  it('enforces email/password registration, login, strict 1-to-1 pairing, pair data isolation, and unpairing', async () => {
    const base = `http://127.0.0.1:${port}`;

    // Register User A (Syasya)
    const regA = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Syasya',
        email: 'syasya.private@example.com',
        password: 'Password123!',
      }),
    });
    assert.equal(regA.status, 201);
    const jsonA = await regA.json();
    assert.ok(jsonA.token.startsWith('acct.'));
    assert.match(jsonA.user.pairCode, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    assert.equal(jsonA.user.passwordHash, undefined);
    assert.equal(jsonA.user.passwordSalt, undefined);

    // Duplicate email rejected with 409
    const dupA = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Impostor',
        email: 'SYASYA.PRIVATE@example.com',
        password: 'AnotherPassword1!',
      }),
    });
    assert.equal(dupA.status, 409);

    // Wrong password rejected with 401
    const badLogin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'syasya.private@example.com',
        password: 'WrongPassword123!',
      }),
    });
    assert.equal(badLogin.status, 401);

    // Correct password succeeds
    const goodLogin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'syasya.private@example.com',
        password: 'Password123!',
      }),
    });
    assert.equal(goodLogin.status, 200);
    const tokenA = (await goodLogin.json()).token;

    // Register User B (Yousef) & User C (Alex)
    const regB = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Yousef',
        email: 'yousef.private@example.com',
        password: 'Password456!',
      }),
    });
    assert.equal(regB.status, 201);
    const jsonB = await regB.json();
    const tokenB = jsonB.token;

    const regC = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Alex',
        email: 'alex.private@example.com',
        password: 'Password789!',
      }),
    });
    assert.equal(regC.status, 201);
    const jsonC = await regC.json();
    const tokenC = jsonC.token;

    // Self-pairing strictly forbidden
    const selfPair = await fetch(`${base}/api/pair/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ partnerCode: jsonA.user.pairCode }),
    });
    assert.equal(selfPair.status, 400);

    // Connect User A to WebSocket before B pairs, and verify A gets live PAIR_UPDATED
    const wsA = new WebSocket(`ws://127.0.0.1:${port}/ws/couple?token=${encodeURIComponent(tokenA)}`);
    await waitForWsMessage(wsA, (m) => m.type === 'COUPLE_INIT');
    const aGetsPairLive = waitForWsMessage(
      wsA,
      (m) => m.type === 'PAIR_UPDATED' && m.pairStatus?.paired === true
    );

    // User B pairs with User A using A's code
    const pairAB = await fetch(`${base}/api/pair/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ partnerCode: jsonA.user.pairCode }),
    });
    assert.equal(pairAB.status, 200);
    const pairABJson = await pairAB.json();
    assert.equal(pairABJson.pairStatus.paired, true);
    assert.equal(pairABJson.pairStatus.partner.uid, jsonA.user.uid);

    const livePairEvent = await aGetsPairLive;
    assert.equal(livePairEvent.pairStatus.partner.uid, jsonB.user.uid);

    // Strict 1-to-1: User C CANNOT pair with already-paired User A (409)
    const pairCA = await fetch(`${base}/api/pair/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenC}` },
      body: JSON.stringify({ partnerCode: jsonA.user.pairCode }),
    });
    assert.equal(pairCA.status, 409);

    // Strict 1-to-1: Already-paired User A CANNOT pair with User C (409)
    const pairAC = await fetch(`${base}/api/pair/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ partnerCode: jsonC.user.pairCode }),
    });
    assert.equal(pairAC.status, 409);

    // User B leaves a floating note -> User A sees it & gets 403 on edit; User C sees NOTHING (isolated space)
    const noteBRes = await fetch(`${base}/api/couple/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ text: 'Private note only for A & B' }),
    });
    assert.equal(noteBRes.status, 201);
    const noteB = (await noteBRes.json()).note;
    assert.equal(noteB.authorUid, jsonB.user.uid);

    const stateA = await (
      await fetch(`${base}/api/couple/state`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      })
    ).json();
    assert.ok(stateA.snapshot.notes.some((n: any) => n.id === noteB.id));

    const editByA = await fetch(`${base}/api/couple/notes/${encodeURIComponent(noteB.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
        'X-Partner': 'Yousef', // Spoof header must be ignored
      },
      body: JSON.stringify({ text: 'Unauthorized edit' }),
    });
    assert.equal(editByA.status, 403);

    // User C has a completely isolated space — zero visibility into A+B's notes
    const stateC = await (
      await fetch(`${base}/api/couple/state`, {
        headers: { Authorization: `Bearer ${tokenC}` },
      })
    ).json();
    assert.equal(stateC.snapshot.notes.length, 0);

    const editByC = await fetch(`${base}/api/couple/notes/${encodeURIComponent(noteB.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenC}` },
      body: JSON.stringify({ text: 'Cross-couple attack' }),
    });
    assert.equal(editByC.status, 404);

    // Unpair A & B -> both become unpaired, then A can pair with C
    const unpairRes = await fetch(`${base}/api/pair/unpair`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(unpairRes.status, 200);
    const unpairJson = await unpairRes.json();
    assert.equal(unpairJson.pairStatus.paired, false);

    const pairACAfter = await fetch(`${base}/api/pair/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ partnerCode: jsonC.user.pairCode }),
    });
    assert.equal(pairACAfter.status, 200);
    assert.equal((await pairACAfter.json()).pairStatus.partner.uid, jsonC.user.uid);

    wsA.close();
  });

  it('starts new users with zero data, persists gender/currency, enforces Cancer Care email exclusivity (403), redacts unshared health, and isolates workspace sync', async () => {
    const base = `http://127.0.0.1:${port}`;

    // 1. Register fresh regular users Maya (MYR, female) and Omar (EGP, male)
    const regMaya = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Maya',
        email: 'maya.fresh@example.com',
        password: 'Password123!',
        gender: 'female',
        currency: 'MYR',
      }),
    });
    assert.equal(regMaya.status, 201);
    const maya = await regMaya.json();
    assert.equal(maya.user.gender, 'female');
    assert.equal(maya.user.currency, 'MYR');
    assert.equal(maya.user.canAccessCancerCare, false);
    assert.equal(maya.user.preferences.periodTrackingEnabled, false);
    assert.equal(maya.user.preferences.sharePeriodWithPartner, false);
    assert.equal(maya.user.preferences.generalHealthEnabled, false);
    assert.equal(maya.user.preferences.shareGeneralHealthWithPartner, false);

    // Fresh user starts with completely empty data
    const mayaInit = await (
      await fetch(`${base}/api/couple/state`, {
        headers: { Authorization: `Bearer ${maya.token}` },
      })
    ).json();
    assert.equal(mayaInit.snapshot.notes.length, 0);
    assert.equal(mayaInit.snapshot.workspace.tasks.length, 0);
    assert.equal(mayaInit.snapshot.workspace.expenses.length, 0);
    assert.equal(mayaInit.snapshot.workspace.goals.length, 0);
    assert.equal(mayaInit.snapshot.workspace.memories.length, 0);
    assert.equal(mayaInit.snapshot.workspace.events.length, 0);
    assert.equal(mayaInit.snapshot.workspace.chat.us.length, 0);
    assert.equal(mayaInit.snapshot.health.period.loggedPeriodDates.length, 0);
    assert.equal(mayaInit.snapshot.health.cancerCare.supportFeed.length, 0);

    // Regular user CANNOT write to Cancer Care (403)
    const forbiddenCancer = await fetch(`${base}/api/couple/health`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${maya.token}`,
      },
      body: JSON.stringify({
        health: mayaInit.snapshot.health,
        change: { hub: 'cancer', headline: 'Attempted unauthorized write' },
      }),
    });
    assert.equal(forbiddenCancer.status, 403);

    // Register Omar (male, EGP) and pair 1-to-1 with Maya
    const regOmar = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Omar',
        email: 'omar.fresh@example.com',
        password: 'Password456!',
        gender: 'male',
        currency: 'EGP',
      }),
    });
    assert.equal(regOmar.status, 201);
    const omar = await regOmar.json();
    assert.equal(omar.user.gender, 'male');
    assert.equal(omar.user.currency, 'EGP');

    const pairRes = await fetch(`${base}/api/pair/connect`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${omar.token}`,
      },
      body: JSON.stringify({ partnerCode: maya.user.pairCode }),
    });
    assert.equal(pairRes.status, 200);
    const omarMe = await (
      await fetch(`${base}/api/auth/me`, {
        headers: { Authorization: `Bearer ${omar.token}` },
      })
    ).json();
    assert.equal(omarMe.user.canAccessCancerCare, false);

    // 2. Maya enables General Health privately (shareGeneralHealthWithPartner = false) and logs a check-in
    await fetch(`${base}/api/account/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${maya.token}`,
      },
      body: JSON.stringify({
        preferences: {
          generalHealthEnabled: true,
          shareGeneralHealthWithPartner: false,
        },
      }),
    });

    const mayaStateAfterPair = await (
      await fetch(`${base}/api/couple/state`, {
        headers: { Authorization: `Bearer ${maya.token}` },
      })
    ).json();
    const mayaSlot = mayaStateAfterPair.partner as 'Syasya' | 'Yousef';
    const nextHealth = {
      ...mayaStateAfterPair.snapshot.health,
      generalHealthBySlot: {
        ...mayaStateAfterPair.snapshot.health.generalHealthBySlot,
        [mayaSlot]: {
          ...mayaStateAfterPair.snapshot.health.generalHealthBySlot[mayaSlot],
          checkIns: [
            {
              id: 'ci-1',
              date: '2026-11-27',
              mood: 'Calm',
              energy: 4,
              sleepHours: 7.5,
              waterCups: 6,
              symptoms: ['Headache'],
              note: 'Private wellness note',
              updatedAt: Date.now(),
            },
          ],
        },
      },
    };
    const saveHealthRes = await fetch(`${base}/api/couple/health`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${maya.token}`,
      },
      body: JSON.stringify({
        health: nextHealth,
        change: { hub: 'general', headline: 'Maya logged a check-in' },
      }),
    });
    assert.equal(saveHealthRes.status, 200);

    // Omar MUST NOT see Maya's private general health check-ins when unshared
    const omarStatePrivate = await (
      await fetch(`${base}/api/couple/state`, {
        headers: { Authorization: `Bearer ${omar.token}` },
      })
    ).json();
    assert.equal(
      omarStatePrivate.snapshot.health.generalHealthBySlot?.[mayaSlot]?.checkIns?.length ?? 0,
      0
    );

    // Maya enables sharing -> Omar CAN now see Maya's general health check-in
    await fetch(`${base}/api/account/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${maya.token}`,
      },
      body: JSON.stringify({
        preferences: {
          generalHealthEnabled: true,
          shareGeneralHealthWithPartner: true,
        },
      }),
    });
    const omarStateShared = await (
      await fetch(`${base}/api/couple/state`, {
        headers: { Authorization: `Bearer ${omar.token}` },
      })
    ).json();
    assert.equal(omarStateShared.snapshot.health.generalHealthBySlot[mayaSlot].checkIns.length, 1);
    assert.equal(
      omarStateShared.snapshot.health.generalHealthBySlot[mayaSlot].checkIns[0].note,
      'Private wellness note'
    );

    // 3. Workspace sync (expenses with MYR currency) syncs from Maya -> Omar
    const wsSyncRes = await fetch(`${base}/api/couple/workspace`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${maya.token}`,
      },
      body: JSON.stringify({
        workspace: {
          ...mayaInit.snapshot.workspace,
          expenses: [
            {
              id: 'exp-myr-1',
              title: 'Dinner',
              amount: 100,
              currency: 'MYR',
              paidBy: mayaSlot,
              split: 'equal',
              date: '2026-11-27',
              category: 'Food',
            },
          ],
        },
      }),
    });
    assert.equal(wsSyncRes.status, 200);
    const omarWorkspaceState = await (
      await fetch(`${base}/api/couple/state`, {
        headers: { Authorization: `Bearer ${omar.token}` },
      })
    ).json();
    assert.equal(omarWorkspaceState.snapshot.workspace.expenses.length, 1);
    assert.equal(omarWorkspaceState.snapshot.workspace.expenses[0].currency, 'MYR');

    // 4. Authorized Cancer Care account (yousefesammalaysia@gmail.com) + paired partner CAN access Cancer Care
    const regYousefMal = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Yousef',
        email: 'yousefesammalaysia@gmail.com',
        password: 'Password789!',
        gender: 'male',
        currency: 'MYR',
      }),
    });
    assert.equal(regYousefMal.status, 201);
    const yousefMal = await regYousefMal.json();
    assert.equal(yousefMal.user.canAccessCancerCare, true);

    const yousefState = await (
      await fetch(`${base}/api/couple/state`, {
        headers: { Authorization: `Bearer ${yousefMal.token}` },
      })
    ).json();
    // Even authorized user starts with zero pre-filled Cancer Care data
    assert.equal(yousefState.snapshot.health.cancerCare.supportFeed.length, 0);

    const allowedCancer = await fetch(`${base}/api/couple/health`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${yousefMal.token}`,
      },
      body: JSON.stringify({
        health: {
          ...yousefState.snapshot.health,
          cancerCare: {
            ...yousefState.snapshot.health.cancerCare,
            currentSignal: 'need-company',
          },
        },
        change: { hub: 'cancer', headline: 'Yousef updated signal' },
      }),
    });
    assert.equal(allowedCancer.status, 200);
  });
});
