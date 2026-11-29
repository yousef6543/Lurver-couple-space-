import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDailyStreak,
  computeSmartNoteSpawnPosition,
  computeWheelSpinTarget,
  createDefaultDecisionWheelState,
  describeWmoWeatherCode,
  evaluateCapsuleLock,
  evaluateTicTacToeWinner,
  getPromptForIsoDate,
  isDailyEntryRevealed,
  latLngToMapPercent,
  mapPercentToLatLng,
  mergeDoodleStrokeIdempotent,
  rectsOverlap,
  type DailyQuestionEntry,
  type DoodleStroke,
  type TimeCapsuleLetter,
} from './creativeSpaceLogic.ts';

test('Weather WMO description maps conditions accurately', () => {
  assert.equal(describeWmoWeatherCode(0).kind, 'clear');
  assert.equal(describeWmoWeatherCode(63).kind, 'rain');
  assert.equal(describeWmoWeatherCode(95).kind, 'storm');
  assert.equal(describeWmoWeatherCode(73).kind, 'snow');
});

test('Time-Capsule lock evaluation enforces future date, anniversary, and mood triggers', () => {
  const now = new Date(2026, 10, 29); // Nov 29, 2026
  const futureDateCapsule: TimeCapsuleLetter = {
    id: 'c1',
    author: 'Syasya',
    title: 'New Year',
    body: 'Happy 2027!',
    triggerType: 'date',
    unlockDate: '2026-12-05',
    envelopeTint: '#e11d48',
    createdAt: now.getTime(),
  };
  const locked = evaluateCapsuleLock(futureDateCapsule, '2022-07-24', now);
  assert.equal(locked.unlocked, false);
  assert.equal(locked.daysRemaining, 6);

  const pastDateCapsule: TimeCapsuleLetter = { ...futureDateCapsule, unlockDate: '2026-11-28' };
  assert.equal(evaluateCapsuleLock(pastDateCapsule, '2022-07-24', now).unlocked, true);

  const annivLocked: TimeCapsuleLetter = {
    ...futureDateCapsule,
    triggerType: 'anniversary',
  };
  assert.equal(evaluateCapsuleLock(annivLocked, '2022-07-24', now).unlocked, false);
  assert.equal(evaluateCapsuleLock(annivLocked, '2022-11-29', now).unlocked, true);

  const moodCapsule: TimeCapsuleLetter = {
    ...futureDateCapsule,
    triggerType: 'mood',
    moodTrigger: 'Open when you miss me',
  };
  assert.equal(evaluateCapsuleLock(moodCapsule, '2022-07-24', now).unlocked, true);
});

test('Daily couple prompt, reveal gate, and streak calculation work deterministically', () => {
  const p1 = getPromptForIsoDate('2026-11-29');
  const p2 = getPromptForIsoDate('2026-11-29');
  assert.deepEqual(p1, p2);

  const partial: DailyQuestionEntry = {
    date: '2026-11-29',
    prompt: p1.prompt,
    category: p1.category,
    answers: { Syasya: { text: 'Coffee together', answeredAt: 100 } },
  };
  assert.equal(isDailyEntryRevealed(partial), false);

  const revealed: DailyQuestionEntry = {
    ...partial,
    answers: {
      Syasya: { text: 'Coffee together', answeredAt: 100 },
      Yousef: { text: 'Late night call', answeredAt: 200 },
    },
  };
  assert.equal(isDailyEntryRevealed(revealed), true);

  const streak = computeDailyStreak(
    [
      revealed,
      { ...revealed, date: '2026-11-28' },
      { ...revealed, date: '2026-11-27' },
    ],
    '2026-11-29'
  );
  assert.equal(streak, 3);
});

test('Decision wheel target calculation picks deterministic slice and full rotations', () => {
  const wheel = createDefaultDecisionWheelState();
  const res = computeWheelSpinTarget(wheel.optionsByCategory.date, 0, 0.5);
  assert.equal(res.winnerIndex, 3);
  assert.equal(res.winnerLabel, wheel.optionsByCategory.date[3].label);
  assert.ok(res.targetAngle >= 1800);
});

test('Doodle stroke merge is idempotent and Tic-Tac-Toe winner detection is exact', () => {
  const s1: DoodleStroke = {
    id: 'st_1',
    author: 'Syasya',
    color: '#e11d48',
    size: 4,
    kind: 'pen',
    points: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }],
    createdAt: 1,
  };
  const once = mergeDoodleStrokeIdempotent([], s1);
  const twice = mergeDoodleStrokeIdempotent(once, s1);
  assert.equal(twice.length, 1);

  assert.equal(evaluateTicTacToeWinner(['X', 'X', 'X', '', 'O', '', 'O', '', '']), 'X');
  assert.equal(evaluateTicTacToeWinner(['O', 'X', 'X', 'X', 'O', 'O', 'O', 'X', 'X']), 'draw');
  assert.equal(evaluateTicTacToeWinner(['X', '', '', '', 'O', '', '', '', '']), null);
});

test('World map coordinate conversions roundtrip cleanly', () => {
  const pct = latLngToMapPercent(3.14, 101.69);
  assert.ok(pct.xPct > 75 && pct.xPct < 80);
  assert.ok(pct.yPct > 47 && pct.yPct < 50);
  const back = mapPercentToLatLng(pct.xPct, pct.yPct);
  assert.ok(Math.abs(back.lat - 3.14) < 0.2);
  assert.ok(Math.abs(back.lng - 101.69) < 0.2);
});

test('Smart note spawn position avoids overlapping the floating YouTube window', () => {
  const avoid = { x: 1140, y: 82, width: 276, height: 220 };
  const preferred = { x: 1100, y: 90, width: 320, height: 260 };
  assert.equal(rectsOverlap(preferred, avoid), true);

  const safe = computeSmartNoteSpawnPosition(preferred, avoid, 1440, 900);
  assert.equal(
    rectsOverlap({ x: safe.x, y: safe.y, width: preferred.width, height: preferred.height }, avoid),
    false
  );
});
