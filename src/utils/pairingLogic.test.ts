import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  assignPartnerSlots,
  DEFAULT_HEALTH_PRIVACY,
  evaluatePairRequest,
  generatePairCode,
  hasCancerCareAccess,
  isValidEmail,
  normalizeEmail,
  normalizeGender,
  normalizePairCode,
  validateRegistrationInput,
  type MinimalUserForPairing,
} from './pairingLogic.ts';

describe('pairingLogic pure rules', () => {
  it('normalizes emails and validates email format', () => {
    assert.equal(normalizeEmail('  Syasya@Example.COM  '), 'syasya@example.com');
    assert.equal(isValidEmail('syasya@example.com'), true);
    assert.equal(isValidEmail('not-an-email'), false);
    assert.equal(isValidEmail('a@b'), false);
  });

  it('normalizes and formats 8-char pairing codes', () => {
    assert.equal(normalizePairCode('ab12cd34'), 'AB12-CD34');
    assert.equal(normalizePairCode(' ab12-cd34 '), 'AB12-CD34');
    const code = generatePairCode((i) => i);
    assert.match(code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  });

  it('validates registration fields strictly', () => {
    assert.equal(
      validateRegistrationInput({ displayName: 'A', email: 'a@test.com', password: 'password123' }).ok,
      false
    );
    assert.equal(
      validateRegistrationInput({ displayName: 'Syasya', email: 'bad', password: 'password123' }).ok,
      false
    );
    assert.equal(
      validateRegistrationInput({ displayName: 'Syasya', email: 'a@test.com', password: 'short' }).ok,
      false
    );
    const ok = validateRegistrationInput({
      displayName: '  Syasya  ',
      email: 'SYASYA@Test.Com',
      password: 'strongpassword1',
    });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.displayName, 'Syasya');
      assert.equal(ok.email, 'syasya@test.com');
    }
  });

  it('enforces strict 1-to-1 pairing invariants (no self-pair, max 1 partner per user)', () => {
    const userA: MinimalUserForPairing = {
      uid: 'usr_aaa111111111',
      email: 'syasya@example.com',
      displayName: 'Syasya',
      pairCode: 'AAAA-1111',
      pairedWithUid: null,
      pairId: null,
    };
    const userB: MinimalUserForPairing = {
      uid: 'usr_bbb222222222',
      email: 'yousef@example.com',
      displayName: 'Yousef',
      pairCode: 'BBBB-2222',
      pairedWithUid: null,
      pairId: null,
    };
    const userC: MinimalUserForPairing = {
      uid: 'usr_ccc333333333',
      email: 'alex@example.com',
      displayName: 'Alex',
      pairCode: 'CCCC-3333',
      pairedWithUid: null,
      pairId: null,
    };

    const missing = evaluatePairRequest({ caller: userA, target: null });
    assert.equal(missing.ok, false);
    if (!missing.ok) assert.equal(missing.code, 'TARGET_NOT_FOUND');

    const self = evaluatePairRequest({ caller: userA, target: userA });
    assert.equal(self.ok, false);
    if (!self.ok) assert.equal(self.code, 'SELF_PAIR_FORBIDDEN');

    const valid = evaluatePairRequest({ caller: userA, target: userB, now: 123456 });
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.slotsByUid[userA.uid], 'Syasya');
      assert.equal(valid.slotsByUid[userB.uid], 'Yousef');
      assert.equal(valid.pairedAt, 123456);
    }

    const callerPaired = evaluatePairRequest({
      caller: { ...userA, pairedWithUid: userB.uid, pairId: 'pair_ab' },
      target: userC,
    });
    assert.equal(callerPaired.ok, false);
    if (!callerPaired.ok) assert.equal(callerPaired.code, 'CALLER_ALREADY_PAIRED');

    const targetPaired = evaluatePairRequest({
      caller: userC,
      target: { ...userA, pairedWithUid: userB.uid, pairId: 'pair_ab' },
    });
    assert.equal(targetPaired.ok, false);
    if (!targetPaired.ok) assert.equal(targetPaired.code, 'TARGET_ALREADY_PAIRED');
  });

  it('assigns deterministic opposite partner slots for any two users', () => {
    const slots = assignPartnerSlots(
      { uid: 'u1', email: 'maya@example.com', displayName: 'Maya' },
      { uid: 'u2', email: 'liam@example.com', displayName: 'Liam' }
    );
    assert.notEqual(slots.u1, slots.u2);
  });

  it('grants Cancer Care access ONLY to yousefesammalaysia@gmail.com, yousefesam922@gmail.com, or their paired partner', () => {
    assert.equal(hasCancerCareAccess('yousefesammalaysia@gmail.com', null), true);
    assert.equal(hasCancerCareAccess('YOUSEFESAM922@GMAIL.COM', null), true);
    assert.equal(hasCancerCareAccess('partner@example.com', 'yousefesammalaysia@gmail.com'), true);
    assert.equal(hasCancerCareAccess('partner@example.com', 'yousefesam922@gmail.com'), true);
    assert.equal(hasCancerCareAccess('maya@example.com', 'omar@example.com'), false);
    assert.equal(hasCancerCareAccess('random@gmail.com', null), false);
  });

  it('normalizes gender and starts fresh accounts with all optional health sections off', () => {
    assert.equal(normalizeGender('female'), 'female');
    assert.equal(normalizeGender('MALE'), 'male');
    assert.equal(normalizeGender('unknown'), 'other');
    assert.deepEqual(DEFAULT_HEALTH_PRIVACY, {
      periodTrackingEnabled: false,
      sharePeriodWithPartner: false,
      generalHealthEnabled: false,
      shareGeneralHealthWithPartner: false,
      prayersEnabled: false,
      sharePrayersWithPartner: false,
    });
  });
});
