import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const RULES_FILE = fs.existsSync(path.resolve('DRAFT_firestore.rules'))
  ? path.resolve('DRAFT_firestore.rules')
  : path.resolve('firestore.rules');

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
    for (const p of [
      '/users/{userId}',
      '/pairDirectory/{lookupKey}',
      '/pairs/{pairId}',
      '/coupleSpaces/{spaceId}',
      '/coupleSpaces/{spaceId}/notes/{noteId}',
      '/rooms/{roomId}',
      '/rooms/{roomId}/members/{memberId}',
      '/rooms/{roomId}/queue/{itemId}',
      '/roomInvites/{joinCode}',
    ]) {
      assert.ok(paths.includes(p), `Missing blueprint path ${p}`);
    }

    assert.match(rulesText, /match\s+\/users\/\{userId\}/);
    assert.match(rulesText, /match\s+\/pairDirectory\/\{lookupKey\}/);
    assert.match(rulesText, /match\s+\/pairs\/\{pairId\}/);
    assert.match(rulesText, /match\s+\/coupleSpaces\/\{spaceId\}/);
    assert.match(rulesText, /match\s+\/notes\/\{noteId\}/);
    assert.match(rulesText, /match\s+\/rooms\/\{roomId\}/);
    assert.match(rulesText, /match\s+\/members\/\{memberId\}/);
    assert.match(rulesText, /match\s+\/queue\/\{itemId\}/);
    assert.match(rulesText, /match\s+\/roomInvites\/\{joinCode\}/);
  });

  it('blocks unverified email writes and cross-user PII reads', () => {
    assert.match(rulesText, /request\.auth\.token\.email_verified\s*==\s*true/);
    assert.match(rulesText, /match\s+\/users\/\{userId\}[\s\S]*?allow\s+get:\s*if\s+isSignedIn\(\)\s*&&\s*isValidId\(userId\)\s*&&\s*request\.auth\.uid\s*==\s*userId;/);
    assert.match(rulesText, /match\s+\/users\/\{userId\}[\s\S]*?allow\s+list:\s*if\s+false;/);
  });

  it('blocks scraping on pairDirectory, coupleSpaces, and roomInvites', () => {
    assert.match(rulesText, /match\s+\/pairDirectory\/\{lookupKey\}[\s\S]*?allow\s+list:\s*if\s+false;/);
    assert.match(rulesText, /match\s+\/coupleSpaces\/\{spaceId\}[\s\S]*?allow\s+list:\s*if\s+false;/);
    assert.match(rulesText, /match\s+\/roomInvites\/\{joinCode\}[\s\S]*?allow\s+list:\s*if\s+false;/);
  });

  it('enforces member-only reads and query-enforced list without blanket reads', () => {
    assert.doesNotMatch(rulesText, /allow\s+read:\s*if\s+isSignedIn\(\)\s*;/);
    assert.doesNotMatch(rulesText, /allow\s+list:\s*if\s+isSignedIn\(\)\s*;/);
    assert.match(rulesText, /allow\s+list:\s*if\s+isSignedIn\(\)\s*&&\s*\(request\.auth\.uid\s+in\s+existing\(\)\.memberUids\);/);
    assert.match(rulesText, /allow\s+list:\s*if\s+isSignedIn\(\)\s*&&\s*\(request\.auth\.uid\s+in\s+existing\(\)\.memberIds\);/);
  });

  it('prevents shadow field injection via hasAll + hasOnly on every entity blueprint', () => {
    for (const fn of [
      'isValidUserProfile',
      'isValidPairLookupEntry',
      'isValidCouplePair',
      'isValidCoupleSpace',
      'isValidOverlayNote',
      'isValidPlayback',
      'isValidRoom',
      'isValidRoomMember',
      'isValidQueueItem',
      'isValidRoomInvite',
    ]) {
      const idx = rulesText.indexOf(`function ${fn}`);
      assert.ok(idx !== -1, `Missing validation helper ${fn}`);
      const slice = rulesText.slice(idx, idx + 1400);
      assert.match(slice, /\.keys\(\)\.hasAll\(/, `${fn} missing hasAll`);
      assert.match(slice, /\.keys\(\)\.hasOnly\(/, `${fn} missing hasOnly`);
    }
  });

  it('enforces 1-to-1 pair distinct members, author-only note edits, and monotonic versioning', () => {
    assert.match(rulesText, /data\.memberUids\.size\(\)\s*==\s*2/);
    assert.match(rulesText, /data\.memberUids\[0\]\s*!=\s*data\.memberUids\[1\]/);
    assert.match(rulesText, /incoming\(\)\.version\s*>=\s*existing\(\)\.version/);
    assert.match(rulesText, /existing\(\)\.authorUid\s*!=\s*request\.auth\.uid[\s\S]*?hasOnly\(\[\s*'layoutByPartner',\s*'visibilityByPartner',\s*'updatedAt'\s*\]\)/);
    assert.match(rulesText, /incoming\(\)\.ownerId\s*==\s*existing\(\)\.ownerId/);
    assert.match(rulesText, /incoming\(\)\.playback\.version\s*>=\s*existing\(\)\.playback\.version/);
    assert.match(rulesText, /vid\.size\(\)\s*==\s*11\s*&&\s*vid\.matches\('\^\[a-zA-Z0-9_\\\\-\]\{11\}\$'\)/);
  });

  it('blocks member presence impersonation', () => {
    assert.match(rulesText, /match\s+\/members\/\{memberId\}[\s\S]*?memberId\s*==\s*request\.auth\.uid/);
  });
});
