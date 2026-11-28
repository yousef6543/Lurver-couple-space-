import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEmailLookupKey,
  buildFirestorePairId,
  buildPairCodeLookupKey,
  buildSoloSpaceId,
  clampNoteMediaForFirestore,
  clampSpacePayloadForFirestore,
  mergeHealthUpdatePreservingPartnerPrivate,
  mergeWorkspacesForPairing,
  sanitizeHealthForViewer,
  selectAuthoritativePairDoc,
  shouldIgnorePairRegression,
  stripUndefinedDeep,
} from './coupleFirestoreLogic';
import { createEmptyHealthState } from './healthCareLogic';
import { createEmptyWorkspacePayload } from '../data/seedData';
import { DEFAULT_HEALTH_PRIVACY, type PairStatusPayload, type PublicAccountProfile } from './pairingLogic';

describe('coupleFirestoreLogic', () => {
  it('builds deterministic pair IDs and solo space IDs', () => {
    assert.equal(buildSoloSpaceId('uid_abc'), 'solo_uid_abc');
    assert.equal(buildFirestorePairId('uid_b', 'uid_a'), 'pair_uid_a_uid_b');
    assert.equal(buildFirestorePairId('uid_a', 'uid_b'), 'pair_uid_a_uid_b');
  });

  it('builds validated pair-code and SHA-256 email lookup keys without plaintext PII', async () => {
    assert.equal(buildPairCodeLookupKey('ab12cd34'), 'code_AB12-CD34');
    assert.equal(buildPairCodeLookupKey('AB12-CD34'), 'code_AB12-CD34');
    assert.equal(buildPairCodeLookupKey('short'), null);

    const k1 = await buildEmailLookupKey('  Syasya2878@Gmail.com ');
    const k2 = await buildEmailLookupKey('syasya2878@gmail.com');
    assert.ok(k1 && k1.startsWith('email_'));
    assert.equal(k1, k2);
    assert.equal(k1.length, 6 + 64);
    assert.ok(!k1.includes('syasya'));
    assert.equal(await buildEmailLookupKey('not-an-email'), null);
  });

  it('selects earliest authoritative pair deterministically', () => {
    const picked = selectAuthoritativePairDoc([
      { pairId: 'pair_b', memberUids: ['u1', 'u2'], pairedAt: 2000 },
      { pairId: 'pair_a', memberUids: ['u1', 'u2'], pairedAt: 1000 },
    ]);
    assert.equal(picked?.pairId, 'pair_a');
    assert.equal(selectAuthoritativePairDoc([]), null);
  });

  it('enforces partner health privacy and Cancer Care isolation when viewing and saving', () => {
    const base = createEmptyHealthState();
    base.periodBySlot = {
      Syasya: { ...base.period, loggedPeriodDates: ['2026-11-01'] },
      Yousef: { ...base.period, loggedPeriodDates: ['2026-11-02'] },
    };
    base.cancerCare = {
      ...base.cancerCare,
      careTeam: {
        ...base.cancerCare.careTeam,
        oncologist: 'Dr. Private Plan',
      },
    };

    // Viewer is Yousef, partner Syasya has NOT shared period, viewer does NOT have cancer access
    const filtered = sanitizeHealthForViewer({
      health: base,
      viewerSlot: 'Yousef',
      partnerPreferences: {
        ...DEFAULT_HEALTH_PRIVACY,
        periodTrackingEnabled: true,
        sharePeriodWithPartner: false,
      },
      canAccessCancerCare: false,
    });
    assert.equal(filtered.periodBySlot?.Syasya, undefined);
    assert.deepEqual(filtered.periodBySlot?.Yousef?.loggedPeriodDates, ['2026-11-02']);
    assert.equal(filtered.cancerCare.careTeam.oncologist, '');

    // When Yousef saves his filtered health state, Syasya's private period slot must be preserved!
    const merged = mergeHealthUpdatePreservingPartnerPrivate({
      storedHealth: base,
      incomingHealth: filtered,
      editorSlot: 'Yousef',
      partnerPreferences: {
        ...DEFAULT_HEALTH_PRIVACY,
        periodTrackingEnabled: true,
        sharePeriodWithPartner: false,
      },
      canAccessCancerCare: false,
    });
    assert.deepEqual(merged.periodBySlot?.Syasya?.loggedPeriodDates, ['2026-11-01']);
    assert.equal(merged.cancerCare.careTeam.oncologist, 'Dr. Private Plan');
  });

  it('merges solo workspace into paired workspace without duplicating IDs', () => {
    const pairWs = createEmptyWorkspacePayload();
    pairWs.tasks = [
      {
        id: 't1',
        title: 'Shared task',
        assignee: 'Both',
        done: false,
        category: 'Shared',
        dueDate: '2026-11-28',
        dueTime: 'Today',
        statusLabel: 'Pending',
        priority: 'medium',
      },
    ];
    const soloWs = createEmptyWorkspacePayload();
    soloWs.tasks = [
      {
        id: 't1',
        title: 'Duplicate',
        assignee: 'Syasya',
        done: true,
        category: 'Shared',
        dueDate: '2026-11-28',
        dueTime: 'Today',
        statusLabel: 'Done',
        priority: 'low',
      },
      {
        id: 't2',
        title: 'Solo task',
        assignee: 'Syasya',
        done: false,
        category: 'Shared',
        dueDate: '2026-11-29',
        dueTime: 'Tomorrow',
        statusLabel: 'Pending',
        priority: 'high',
      },
    ];
    soloWs.scratchpad = { content: 'Solo note', updatedBy: 'Syasya', updatedAt: 500 };

    const merged = mergeWorkspacesForPairing(pairWs, soloWs);
    assert.equal(merged.tasks.length, 2);
    assert.equal(merged.tasks[0].title, 'Shared task');
    assert.equal(merged.tasks[1].id, 't2');
    assert.equal(merged.scratchpad.content, 'Solo note');
  });

  it('strips undefined values deeply and clamps oversized payloads under Firestore 1 MiB limit', () => {
    const cleaned = stripUndefinedDeep({ a: 1, b: undefined, nested: { x: undefined, y: 'ok' } });
    assert.deepEqual(cleaned, { a: 1, nested: { y: 'ok' } });

    const ws = createEmptyWorkspacePayload();
    ws.memories = [
      {
        id: 'm1',
        title: 'Big photo',
        date: '2026-11-28',
        author: 'Syasya',
        caption: 'test',
        location: 'KL',
        tag: 'Everyday',
        favorite: false,
        createdAt: 1,
        paletteSeed: 0,
        imageUrl: 'data:image/jpeg;base64,' + 'A'.repeat(30_000),
      },
    ];
    const clamped = clampSpacePayloadForFirestore(
      { workspace: ws, health: createEmptyHealthState(), notifications: [] },
      5_000
    );
    assert.equal(clamped.trimmed, true);
    assert.equal(clamped.workspace.memories[0].imageUrl, undefined);

    const mediaCheck = clampNoteMediaForFirestore(
      [
        {
          id: 'med1',
          kind: 'image',
          name: 'huge.png',
          mimeType: 'image/png',
          dataUrl: 'data:image/png;base64,' + 'B'.repeat(20_000),
          createdAt: 1,
        },
      ],
      1_000
    );
    assert.equal(mediaCheck.media.length, 0);
    assert.equal(mediaCheck.droppedCount, 1);
  });

  it('blocks passive COUPLE_INIT pair regression while allowing explicit unpair', () => {
    const profile: PublicAccountProfile = {
      uid: 'u1',
      email: 'a@test.com',
      displayName: 'A',
      photoURL: null,
      pairCode: 'ABCD-1234',
      pairedWithUid: 'u2',
      pairId: 'pair_u1_u2',
      partnerSlot: 'Syasya',
      provider: 'password',
      createdAt: 1,
      gender: 'female',
      currency: 'MYR',
      preferences: DEFAULT_HEALTH_PRIVACY,
      canAccessCancerCare: false,
    };
    const pairedStatus: PairStatusPayload = {
      paired: true,
      pairId: 'pair_u1_u2',
      pairCode: 'ABCD-1234',
      partnerSlot: 'Syasya',
      partner: {
        uid: 'u2',
        email: 'b@test.com',
        displayName: 'B',
        photoURL: null,
        partnerSlot: 'Yousef',
        gender: 'male',
        currency: 'EGP',
        preferences: DEFAULT_HEALTH_PRIVACY,
      },
      pairedAt: 100,
    };
    const coldUnpairedStatus: PairStatusPayload = {
      paired: false,
      pairId: null,
      pairCode: 'ABCD-1234',
      partnerSlot: 'Syasya',
      partner: null,
      pairedAt: null,
    };

    assert.equal(
      shouldIgnorePairRegression({
        currentProfile: profile,
        currentPairStatus: pairedStatus,
        incomingProfile: { ...profile, pairedWithUid: null, pairId: null },
        incomingPairStatus: coldUnpairedStatus,
        source: 'init',
      }),
      true
    );

    assert.equal(
      shouldIgnorePairRegression({
        currentProfile: profile,
        currentPairStatus: pairedStatus,
        incomingProfile: { ...profile, pairedWithUid: null, pairId: null },
        incomingPairStatus: coldUnpairedStatus,
        source: 'pair_updated',
      }),
      false
    );
  });
});
