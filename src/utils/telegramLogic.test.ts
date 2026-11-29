import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptTelegramSession,
  encryptTelegramSession,
  filterTelegramDialogs,
  getSafeInlineMediaContentType,
  isSafeHttpUrl,
  isValidTelegramPeerId,
  normalizeTelegramCode,
  normalizeTelegramPhone,
  sanitizeDownloadFilename,
  tokenizeTelegramText,
  validateTelegramUploadPayload,
  type TelegramDialogSummary,
} from './telegramLogic';

test('normalizeTelegramPhone validates E.164 international phone numbers', () => {
  assert.equal(normalizeTelegramPhone('+20 100 123 4567'), '+201001234567');
  assert.equal(normalizeTelegramPhone('60123456789'), '+60123456789');
  assert.equal(normalizeTelegramPhone('123'), null);
  assert.equal(normalizeTelegramPhone('not-a-phone'), null);
});

test('normalizeTelegramCode validates 4 to 8 digit codes', () => {
  assert.equal(normalizeTelegramCode('12345'), '12345');
  assert.equal(normalizeTelegramCode('12-345'), '12345');
  assert.equal(normalizeTelegramCode('abc'), null);
  assert.equal(normalizeTelegramCode('12'), null);
});

test('isValidTelegramPeerId accepts numeric IDs and valid usernames only', () => {
  assert.equal(isValidTelegramPeerId('123456789'), true);
  assert.equal(isValidTelegramPeerId('-1001987654321'), true);
  assert.equal(isValidTelegramPeerId('@telegram'), true);
  assert.equal(isValidTelegramPeerId('../etc/passwd'), false);
  assert.equal(isValidTelegramPeerId(''), false);
});

test('tokenizeTelegramText safely extracts http/https links and blocks javascript URLs', () => {
  const tokens = tokenizeTelegramText('Check https://telegram.org/apps, thanks!');
  assert.equal(tokens.length, 3);
  assert.deepEqual(tokens[1], {
    type: 'link',
    value: 'https://telegram.org/apps',
    href: 'https://telegram.org/apps',
  });
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<h1>x</h1>'), false);
  assert.equal(isSafeHttpUrl('https://t.me/test'), true);
});

test('filterTelegramDialogs filters by folder and search query', () => {
  const dialogs: TelegramDialogSummary[] = [
    {
      peerId: '1',
      title: 'Yousef',
      username: 'yousef',
      type: 'user',
      unreadCount: 2,
      pinned: true,
      archived: false,
      muted: false,
      lastMessageText: 'Salam!',
      lastMessageDate: 1000,
      lastMessageOut: false,
    },
    {
      peerId: '-1001',
      title: 'Tech News',
      username: 'technews',
      type: 'channel',
      unreadCount: 0,
      pinned: false,
      archived: false,
      muted: true,
      lastMessageText: 'Release notes',
      lastMessageDate: 900,
      lastMessageOut: false,
    },
  ];

  assert.equal(filterTelegramDialogs(dialogs, 'all', '').length, 2);
  assert.equal(filterTelegramDialogs(dialogs, 'unread', '').length, 1);
  assert.equal(filterTelegramDialogs(dialogs, 'channel', '').length, 1);
  assert.equal(filterTelegramDialogs(dialogs, 'all', 'salam').length, 1);
  assert.equal(filterTelegramDialogs(dialogs, 'user', 'tech').length, 0);
});

test('getSafeInlineMediaContentType prevents inline HTML/SVG XSS', () => {
  assert.equal(getSafeInlineMediaContentType('image/jpeg'), 'image/jpeg');
  assert.equal(getSafeInlineMediaContentType('image/svg+xml'), 'application/octet-stream');
  assert.equal(getSafeInlineMediaContentType('text/html; charset=utf-8'), 'application/octet-stream');
  assert.equal(sanitizeDownloadFilename('../../evil\r\n.html'), '.._.._evil.html');
});

test('validateTelegramUploadPayload validates base64 buffers and enforces size cap', () => {
  const b64 = Buffer.from('hello world').toString('base64');
  const ok = validateTelegramUploadPayload({
    fileName: 'note.txt',
    mimeType: 'text/plain',
    base64Data: b64,
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.buffer.toString('utf8'), 'hello world');
    assert.equal(ok.mimeType, 'text/plain');
  }

  const bad = validateTelegramUploadPayload({
    fileName: 'empty.txt',
    mimeType: 'text/plain',
    base64Data: '',
  });
  assert.equal(bad.ok, false);
});

import {
  buildTelegramQrLoginUrl,
  describeTelegramSentCode,
  extractTelegramMigrateDc,
  formatTelegramChecklistText,
  isValidEmojiReaction,
  isValidTelegramAvatarTarget,
  normalizeEmojiInput,
  validateTelegramGeoInput,
  validateTelegramPollInput,
} from './telegramLogic';
import { filterTelegramEmojis } from './telegramEmojiCatalog';

test('encryptTelegramSession and decryptTelegramSession roundtrip securely', () => {
  const secret = 'test-server-secret-value';
  const sessionStr = '1BVtsOHwBu-sample-gramjs-session-string';
  const encrypted = encryptTelegramSession(sessionStr, secret);
  assert.notEqual(encrypted, sessionStr);
  assert.equal(decryptTelegramSession(encrypted, secret), sessionStr);
  assert.equal(decryptTelegramSession(encrypted, 'wrong-secret'), null);
});

test('describeTelegramSentCode accurately reports Telegram app vs SMS delivery', () => {
  const appInfo = describeTelegramSentCode('auth.SentCodeTypeApp', 'auth.CodeTypeSms');
  assert.match(appInfo.codeTypeLabel, /Telegram app/i);
  assert.equal(appInfo.nextTypeLabel, 'SMS text message');
  assert.equal(appInfo.canResend, true);

  const smsInfo = describeTelegramSentCode('auth.SentCodeTypeSms', 'auth.CodeTypeCall');
  assert.match(smsInfo.codeTypeLabel, /SMS/i);
  assert.equal(smsInfo.nextTypeLabel, 'Phone call');
});

test('extractTelegramMigrateDc parses DC migration errors', () => {
  assert.equal(extractTelegramMigrateDc('PHONE_MIGRATE_4'), 4);
  assert.equal(extractTelegramMigrateDc('Error: NETWORK_MIGRATE_2'), 2);
  assert.equal(extractTelegramMigrateDc('PHONE_CODE_INVALID'), null);
});

test('buildTelegramQrLoginUrl creates valid base64url tg://login token URI', () => {
  const url = buildTelegramQrLoginUrl(Buffer.from([0xfb, 0xff, 0x01, 0x02]));
  assert.equal(url.startsWith('tg://login?token='), true);
  const token = url.slice('tg://login?token='.length);
  assert.equal(token.includes('+'), false);
  assert.equal(token.includes('/'), false);
  assert.equal(token.includes('='), false);
});

test('isValidTelegramAvatarTarget allows me and peer IDs while rejecting traversal', () => {
  assert.equal(isValidTelegramAvatarTarget('me'), true);
  assert.equal(isValidTelegramAvatarTarget('-1001987654321'), true);
  assert.equal(isValidTelegramAvatarTarget('@telegram'), true);
  assert.equal(isValidTelegramAvatarTarget('../secret'), false);
});

test('emoji reaction validation accepts any unicode emoji or ZWJ sequence and rejects plain scripts', () => {
  assert.equal(normalizeEmojiInput('  ❤️‍🔥  '), '❤️‍🔥');
  assert.equal(isValidEmojiReaction('🫶'), true);
  assert.equal(isValidEmojiReaction('🕌'), true);
  assert.equal(isValidEmojiReaction('❤️‍🔥'), true);
  assert.equal(isValidEmojiReaction(''), true);
  assert.equal(isValidEmojiReaction('<script>alert(1)</script>'), false);
});

test('poll, geo, and checklist validators enforce bounds cleanly', () => {
  const badPoll = validateTelegramPollInput({ question: 'Dinner?', options: ['Pizza'] });
  assert.equal(badPoll.ok, false);

  const okPoll = validateTelegramPollInput({
    question: 'Dinner?',
    options: ['Pizza', 'Sushi'],
    quiz: true,
    correctIndex: 1,
  });
  assert.equal(okPoll.ok, true);
  if (okPoll.ok) {
    assert.equal(okPoll.correctIndex, 1);
    assert.equal(okPoll.multipleChoice, false);
  }

  assert.equal(validateTelegramGeoInput(30.0444, 31.2357).ok, true);
  assert.equal(validateTelegramGeoInput(120, 31).ok, false);
  assert.match(formatTelegramChecklistText('Trip', ['Passport', 'Tickets']), /☑️ Trip\n☐ Passport\n☐ Tickets/);
});

test('filterTelegramEmojis filters by category and search keyword', () => {
  const hearts = filterTelegramEmojis('heart', 'love');
  assert.equal(hearts.some((e) => e.emoji === '❤️'), true);
  const mosque = filterTelegramEmojis('mosque', 'faith');
  assert.equal(mosque[0]?.emoji, '🕌');
});
