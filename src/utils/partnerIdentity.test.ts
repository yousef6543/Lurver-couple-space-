import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveEffectivePartner, resolvePartnerFromAccount } from './partnerIdentity';
import {
  countUnreadNotifications,
  createCoupleNotification,
  markNotificationsReadForPartner,
  mergeNotificationLists,
} from './coupleSyncLogic';

describe('Partner Account Identity Locking & Couple Notification Logic', () => {
  it('locks syasya2878@gmail.com to Syasya and yousefesam922@gmail.com to Yousef regardless of visual theme', () => {
    assert.equal(resolvePartnerFromAccount('syasya2878@gmail.com'), 'Syasya');
    assert.equal(resolvePartnerFromAccount('YOUSEFESAM922@GMAIL.COM'), 'Yousef');

    // Even when Yousef switches to Light theme, his identity stays locked to Yousef
    const yousefInLight = resolveEffectivePartner({
      email: 'yousefesam922@gmail.com',
      displayName: 'Yousef Esam',
      isGuest: false,
      theme: 'light',
    });
    assert.equal(yousefInLight.partner, 'Yousef');
    assert.equal(yousefInLight.peer, 'Syasya');
    assert.equal(yousefInLight.lockedByAccount, true);

    // Even when Syasya switches to Dark theme, her identity stays locked to Syasya
    const syasyaInDark = resolveEffectivePartner({
      email: 'syasya2878@gmail.com',
      displayName: 'Syasya',
      isGuest: false,
      theme: 'dark',
    });
    assert.equal(syasyaInDark.partner, 'Syasya');
    assert.equal(syasyaInDark.peer, 'Yousef');
    assert.equal(syasyaInDark.lockedByAccount, true);
  });

  it('falls back to theme-based partner selection for guest or unauthenticated sessions', () => {
    const guestLight = resolveEffectivePartner({
      email: 'yousefesam922@gmail.com',
      isGuest: true,
      theme: 'light',
    });
    assert.equal(guestLight.partner, 'Syasya');
    assert.equal(guestLight.lockedByAccount, false);

    const anonDark = resolveEffectivePartner({
      theme: 'dark',
    });
    assert.equal(anonDark.partner, 'Yousef');
    assert.equal(anonDark.lockedByAccount, false);
  });

  it('creates partner-unread notifications and tracks read state independently per partner', () => {
    const n1 = createCoupleNotification({
      category: 'health',
      hub: 'period',
      actor: 'Syasya',
      headline: 'Syasya updated her moment: Need warm hugs',
      detail: 'Period & Cycle check-in synced live.',
      now: 1000,
    });
    const n2 = createCoupleNotification({
      category: 'health',
      hub: 'cancer',
      actor: 'Yousef',
      headline: 'Yousef added a doctor question',
      detail: 'Ask oncologist about morning fatigue.',
      now: 2000,
    });

    assert.equal(n1.readBy.Syasya, true);
    assert.equal(n1.readBy.Yousef, false);
    assert.equal(n2.readBy.Yousef, true);
    assert.equal(n2.readBy.Syasya, false);

    const list = mergeNotificationLists([n1], [n2]);
    assert.equal(list[0].id, n2.id);
    assert.equal(countUnreadNotifications(list, 'Yousef'), 1);
    assert.equal(countUnreadNotifications(list, 'Syasya'), 1);

    const afterYousefReads = markNotificationsReadForPartner(list, 'Yousef');
    assert.equal(countUnreadNotifications(afterYousefReads, 'Yousef'), 0);
    assert.equal(countUnreadNotifications(afterYousefReads, 'Syasya'), 1);
  });
});
