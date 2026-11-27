import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const RULES_FILE = fs.existsSync(path.resolve('firestore.rules'))
  ? path.resolve('firestore.rules')
  : path.resolve('DRAFT_firestore.rules');

const BLUEPRINT_FILE = path.resolve('firebase-blueprint.json');

describe('Firestore Security Rules & Blueprint Verification (Dirty Dozen Invariants)', () => {
  const rulesText = fs.readFileSync(RULES_FILE, 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(BLUEPRINT_FILE, 'utf8'));

  it('enforces rules_version = 2 and global default-deny catch-all', () => {
    assert.match(rulesText, /rules_version\s*=\s*'2';/);
    assert.match(rulesText, /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;/);
  });

  it('covers every Firestore collection declared in firebase-blueprint.json', () => {
    const paths = Object.keys(blueprint.firestore);
    assert.ok(paths.includes('/users/{userId}'));
    assert.ok(paths.includes('/rooms/{roomId}'));
    assert.ok(paths.includes('/rooms/{roomId}/members/{memberId}'));
    assert.ok(paths.includes('/rooms/{roomId}/queue/{itemId}'));
    assert.ok(paths.includes('/roomInvites/{joinCode}'));

    assert.match(rulesText, /match\s+\/users\/\{userId\}/);
    assert.match(rulesText, /match\s+\/rooms\/\{roomId\}/);
    assert.match(rulesText, /match\s+\/members\/\{memberId\}/);
    assert.match(rulesText, /match\s+\/queue\/\{itemId\}/);
    assert.match(rulesText, /match\s+\/roomInvites\/\{joinCode\}/);
  });

  it('blocks unverified email writes (Dirty Dozen #4) and cross-user PII reads (Dirty Dozen #3)', () => {
    assert.match(rulesText, /request\.auth\.token\.email_verified\s*==\s*true/);
    assert.match(rulesText, /match\s+\/users\/\{userId\}[\s\S]*?allow\s+get:\s*if\s+isSignedIn\(\)\s*&&\s*isValidId\(userId\)\s*&&\s*request\.auth\.uid\s*==\s*userId;/);
    assert.match(rulesText, /match\s+\/users\/\{userId\}[\s\S]*?allow\s+list:\s*if\s+false;/);
  });

  it('blocks invite code scraping (Dirty Dozen #11)', () => {
    assert.match(rulesText, /match\s+\/roomInvites\/\{joinCode\}[\s\S]*?allow\s+list:\s*if\s+false;/);
  });

  it('enforces member-only room reads and query-enforced list without blanket reads (Dirty Dozen #1, #2)', () => {
    assert.doesNotMatch(rulesText, /allow\s+read:\s*if\s+isSignedIn\(\)\s*;/);
    assert.doesNotMatch(rulesText, /allow\s+list:\s*if\s+isSignedIn\(\)\s*;/);
    assert.match(rulesText, /allow\s+list:\s*if\s+isSignedIn\(\)\s*&&\s*\(request\.auth\.uid\s+in\s+existing\(\)\.memberIds\);/);
  });

  it('prevents shadow field injection via hasAll + hasOnly on every entity blueprint (Dirty Dozen #5)', () => {
    for (const fn of ['isValidUserProfile', 'isValidPlayback', 'isValidRoom', 'isValidRoomMember', 'isValidQueueItem', 'isValidRoomInvite']) {
      const idx = rulesText.indexOf(`function ${fn}`);
      assert.ok(idx !== -1, `Missing validation helper ${fn}`);
      const slice = rulesText.slice(idx, idx + 1200);
      assert.match(slice, /\.keys\(\)\.hasAll\(/, `${fn} missing hasAll`);
      assert.match(slice, /\.keys\(\)\.hasOnly\(/, `${fn} missing hasOnly`);
    }
  });

  it('enforces owner immutability, playback version monotonicity, and YouTube videoId regex (Dirty Dozen #6-#10)', () => {
    assert.match(rulesText, /incoming\(\)\.ownerId\s*==\s*existing\(\)\.ownerId/);
    assert.match(rulesText, /incoming\(\)\.playback\.version\s*>=\s*existing\(\)\.playback\.version/);
    assert.match(rulesText, /vid\.size\(\)\s*==\s*11\s*&&\s*vid\.matches\('\^\[a-zA-Z0-9_\\\\-\]\{11\}\$'\)/);
    assert.match(rulesText, /incoming\(\)\.addedByUid\s*==\s*request\.auth\.uid/);
  });

  it('blocks member presence impersonation (Dirty Dozen #12)', () => {
    assert.match(rulesText, /match\s+\/members\/\{memberId\}[\s\S]*?memberId\s*==\s*request\.auth\.uid/);
  });
});
