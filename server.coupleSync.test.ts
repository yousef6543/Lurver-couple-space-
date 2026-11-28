import { describe, it, after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { WebSocket } from 'ws';
import {
  attachCoupleWebSocketServer,
  createApp,
  resetCoupleSpaceForTest,
} from './server.ts';
import { createSeedHealthState } from './src/utils/healthCareLogic.ts';
import { getNoteLayoutForPartner } from './src/utils/overlayNotesLogic.ts';

interface MockAccount {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  emailVerified: boolean;
  isGuest?: boolean;
}

const ACCOUNTS: Record<string, MockAccount> = {
  'tok-syasya': {
    uid: 'uid_syasya_real',
    email: 'syasya2878@gmail.com',
    displayName: 'Syasya',
    photoURL: '',
    emailVerified: true,
  },
  'tok-yousef': {
    uid: 'uid_yousef_real',
    email: 'yousefesam922@gmail.com',
    displayName: 'Yousef Esam',
    photoURL: '',
    emailVerified: true,
  },
};

function waitForWs(
  ws: WebSocket,
  predicate: (msg: any) => boolean,
  timeoutMs = 3000
): Promise<any> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMsg);
      reject(new Error('Timed out waiting for couple WS message'));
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

describe('Cross-Account Floating Notes Permissions & Live Health & Care Notifications', () => {
  const verifyMock = async (token: string) => {
    const acc = ACCOUNTS[token];
    if (!acc) throw new Error('Invalid token');
    return acc;
  };

  const app = createApp(verifyMock);
  const server = http.createServer(app);
  const wss = attachCoupleWebSocketServer(server, verifyMock);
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

    // Hydrate both accounts and link them 1-to-1 before testing shared couple sync
    const meSyasya = await (
      await fetch(`http://127.0.0.1:${port}/api/auth/me`, {
        headers: { Authorization: 'Bearer tok-syasya' },
      })
    ).json();
    await fetch(`http://127.0.0.1:${port}/api/auth/me`, {
      headers: { Authorization: 'Bearer tok-yousef' },
    });
    const pairRes = await fetch(`http://127.0.0.1:${port}/api/pair/connect`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-yousef',
      },
      body: JSON.stringify({ partnerCode: meSyasya.user.pairCode }),
    });
    assert.equal(pairRes.status, 200);
  });

  after(async () => {
    for (const client of wss.clients) {
      client.terminate();
    }
    wss.close();
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('syncs Yousef notes live to Syasya, blocks non-author edit/delete (403) even with spoofed header, and isolates recipient move/resize/read', async () => {
    const wsSyasya = new WebSocket(
      `ws://127.0.0.1:${port}/ws/couple?token=tok-syasya&partner=Yousef`
    );
    const wsYousef = new WebSocket(
      `ws://127.0.0.1:${port}/ws/couple?token=tok-yousef&partner=Syasya`
    );

    const [initS, initY] = await Promise.all([
      waitForWs(wsSyasya, (m) => m.type === 'COUPLE_INIT'),
      waitForWs(wsYousef, (m) => m.type === 'COUPLE_INIT'),
    ]);

    // Account tokens override query partner spoof attempts
    assert.equal(initS.partner, 'Syasya');
    assert.equal(initS.lockedByAccount, true);
    assert.equal(initY.partner, 'Yousef');
    assert.equal(initY.lockedByAccount, true);

    // 1. Yousef creates a floating note -> Syasya receives it live over WS
    const syasyaReceivesNotes = waitForWs(
      wsSyasya,
      (m) =>
        m.type === 'COUPLE_NOTES_SYNC' &&
        Array.isArray(m.notes) &&
        m.notes.some((n: any) => n.text === 'Miss you from Cairo!')
    );
    const syasyaReceivesNotif = waitForWs(
      wsSyasya,
      (m) => m.type === 'COUPLE_NOTIFICATION' && m.notification?.category === 'note'
    );

    const createRes = await fetch(`http://127.0.0.1:${port}/api/couple/notes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-yousef',
        'X-Couple-Partner': 'Syasya', // spoof attempt ignored because token is Yousef
      },
      body: JSON.stringify({
        theme: 'cactus',
        text: 'Miss you from Cairo!',
        x: 110,
        y: 130,
        width: 340,
        height: 360,
      }),
    });
    assert.equal(createRes.status, 201);
    const createdJson = await createRes.json();
    const yousefNoteId = createdJson.note.id;
    assert.equal(createdJson.note.author, 'Yousef');

    const [notesMsg, notifMsg] = await Promise.all([
      syasyaReceivesNotes,
      syasyaReceivesNotif,
    ]);
    assert.ok(notesMsg.notes.some((n: any) => n.id === yousefNoteId));
    assert.equal(notifMsg.notification.actor, 'Yousef');

    // 2. Syasya tries to EDIT Yousef's note -> strictly rejected with 403 even with spoofed X-Couple-Partner
    const editBlocked = await fetch(
      `http://127.0.0.1:${port}/api/couple/notes/${encodeURIComponent(yousefNoteId)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer tok-syasya',
          'X-Couple-Partner': 'Yousef',
        },
        body: JSON.stringify({ text: 'Edited by Syasya' }),
      }
    );
    assert.equal(editBlocked.status, 403);

    // 3. Syasya tries to DELETE Yousef's note -> strictly rejected with 403
    const deleteBlocked = await fetch(
      `http://127.0.0.1:${port}/api/couple/notes/${encodeURIComponent(yousefNoteId)}`,
      {
        method: 'DELETE',
        headers: {
          Authorization: 'Bearer tok-syasya',
        },
      }
    );
    assert.equal(deleteBlocked.status, 403);

    // 4. Syasya CAN move, resize, and mark Read/Saved via /partner-state without altering Yousef's text or layout
    const partnerStateRes = await fetch(
      `http://127.0.0.1:${port}/api/couple/notes/${encodeURIComponent(yousefNoteId)}/partner-state`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer tok-syasya',
        },
        body: JSON.stringify({
          visibility: 'saved',
          x: 560,
          y: 280,
          width: 410,
          height: 400,
        }),
      }
    );
    assert.equal(partnerStateRes.status, 200);
    const updatedPartnerJson = await partnerStateRes.json();
    assert.equal(updatedPartnerJson.note.text, 'Miss you from Cairo!');
    assert.equal(updatedPartnerJson.note.visibilityByPartner.Syasya, 'saved');
    assert.equal(updatedPartnerJson.note.visibilityByPartner.Yousef, 'visible');
    assert.equal(getNoteLayoutForPartner(updatedPartnerJson.note, 'Syasya').x, 560);
    assert.equal(getNoteLayoutForPartner(updatedPartnerJson.note, 'Yousef').x, 110);

    // 5. Symmetric check: Syasya creates a note -> Yousef sees it & gets 403 on edit/delete
    const syasyaCreate = await fetch(`http://127.0.0.1:${port}/api/couple/notes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-syasya',
      },
      body: JSON.stringify({
        theme: 'strawberry',
        text: 'Good morning from KL!',
      }),
    });
    assert.equal(syasyaCreate.status, 201);
    const syasyaNote = (await syasyaCreate.json()).note;
    assert.equal(syasyaNote.author, 'Syasya');

    const yousefEditBlocked = await fetch(
      `http://127.0.0.1:${port}/api/couple/notes/${encodeURIComponent(syasyaNote.id)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer tok-yousef',
        },
        body: JSON.stringify({ text: 'Overwritten by Yousef' }),
      }
    );
    assert.equal(yousefEditBlocked.status, 403);

    wsSyasya.close();
    wsYousef.close();
  });

  it('pushes live Health & Care notifications to both partners for Period & Cycle and Cancer Care changes', async () => {
    const wsSyasya = new WebSocket(`ws://127.0.0.1:${port}/ws/couple?token=tok-syasya`);
    const wsYousef = new WebSocket(`ws://127.0.0.1:${port}/ws/couple?token=tok-yousef`);
    await Promise.all([
      waitForWs(wsSyasya, (m) => m.type === 'COUPLE_INIT'),
      waitForWs(wsYousef, (m) => m.type === 'COUPLE_INIT'),
    ]);

    // Opt-in period tracking & partner sharing for Syasya
    const optInRes = await fetch(`http://127.0.0.1:${port}/api/account/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-syasya',
      },
      body: JSON.stringify({
        preferences: {
          periodTrackingEnabled: true,
          sharePeriodWithPartner: true,
        },
      }),
    });
    assert.equal(optInRes.status, 200);

    const baseHealth = createSeedHealthState();

    // Syasya updates Period & Cycle -> Yousef gets live COUPLE_HEALTH_SYNC + COUPLE_NOTIFICATION
    const yousefPeriodSync = waitForWs(
      wsYousef,
      (m) => m.type === 'COUPLE_HEALTH_SYNC' && m.health?.period?.currentMoment === 'Need cuddles'
    );
    const yousefPeriodNotif = waitForWs(
      wsYousef,
      (m) =>
        m.type === 'COUPLE_NOTIFICATION' &&
        m.notification?.category === 'health' &&
        m.notification?.hub === 'period'
    );

    const periodHealth = {
      ...baseHealth,
      period: { ...baseHealth.period, currentMoment: 'Need cuddles' },
      periodBySlot: {
        ...baseHealth.periodBySlot,
        Syasya: { ...baseHealth.period, currentMoment: 'Need cuddles' },
      },
    };
    const pRes = await fetch(`http://127.0.0.1:${port}/api/couple/health`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-syasya',
      },
      body: JSON.stringify({
        health: periodHealth,
        change: {
          hub: 'period',
          headline: 'Syasya updated her moment: Need cuddles',
          detail: 'Shared live in Period & Cycle.',
        },
      }),
    });
    assert.equal(pRes.status, 200);
    const [, pNotif] = await Promise.all([yousefPeriodSync, yousefPeriodNotif]);
    assert.equal(pNotif.notification.actor, 'Syasya');
    assert.equal(pNotif.notification.readBy.Yousef, false);

    // Yousef updates Cancer Care -> Syasya gets live COUPLE_HEALTH_SYNC + COUPLE_NOTIFICATION
    const syasyaCancerSync = waitForWs(
      wsSyasya,
      (m) =>
        m.type === 'COUPLE_HEALTH_SYNC' &&
        m.health?.cancerCare?.currentSignal === 'low-energy'
    );
    const syasyaCancerNotif = waitForWs(
      wsSyasya,
      (m) =>
        m.type === 'COUPLE_NOTIFICATION' &&
        m.notification?.category === 'health' &&
        m.notification?.hub === 'cancer'
    );

    const cancerHealth = {
      ...periodHealth,
      cancerCare: { ...periodHealth.cancerCare, currentSignal: 'low-energy' as const },
    };
    const cRes = await fetch(`http://127.0.0.1:${port}/api/couple/health`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-yousef',
      },
      body: JSON.stringify({
        health: cancerHealth,
        change: {
          hub: 'cancer',
          headline: 'Yousef updated live care signal: Low energy · resting',
          detail: 'Cancer Care & Support synced live.',
        },
      }),
    });
    assert.equal(cRes.status, 200);
    const [, cNotif] = await Promise.all([syasyaCancerSync, syasyaCancerNotif]);
    assert.equal(cNotif.notification.actor, 'Yousef');
    assert.equal(cNotif.notification.readBy.Syasya, false);

    // Syasya marks notifications read -> unread count updates
    const markReadRes = await fetch(`http://127.0.0.1:${port}/api/couple/notifications/read`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-syasya',
      },
      body: JSON.stringify({ ids: [cNotif.notification.id] }),
    });
    assert.equal(markReadRes.status, 200);
    const stateRes = await fetch(`http://127.0.0.1:${port}/api/couple/state`, {
      headers: { Authorization: 'Bearer tok-syasya' },
    });
    const stateJson = await stateRes.json();
    const matched = stateJson.snapshot.notifications.find(
      (n: any) => n.id === cNotif.notification.id
    );
    assert.equal(matched?.readBy?.Syasya, true);

    wsSyasya.close();
    wsYousef.close();
  });
});
