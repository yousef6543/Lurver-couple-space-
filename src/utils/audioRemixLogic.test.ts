import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_REMIX_SETTINGS,
  REMIX_PRESETS,
  REVERB_ROOMS,
  applyRemixPreset,
  bassBoostPercentToDb,
  computeLinkedPitchSemitones,
  computeLinkedSpeedFromPitch,
  describeActiveRemix,
  isRemixActive,
  snapYouTubePlaybackRate,
} from './audioRemixLogic';

test('REMIX_PRESETS defines all 9 OpenTune presets and 7 reverb modes', () => {
  assert.equal(REMIX_PRESETS.length, 9);
  assert.equal(REVERB_ROOMS.length, 7);
});

test('applyRemixPreset sets Slowed + reverb and 8D accurately', () => {
  const slowed = applyRemixPreset('slowed_reverb');
  assert.equal(slowed.speed, 0.82);
  assert.equal(slowed.pitchSemitones, -3);
  assert.equal(slowed.reverb, 'large_hall');
  assert.equal(isRemixActive(slowed), true);
  assert.equal(describeActiveRemix(slowed), 'Slowed + reverb');

  const eightD = applyRemixPreset('8d');
  assert.equal(eightD.eightD, 'medium');
  assert.equal(eightD.threeD, 'off');
});

test('turntable pitch-speed linking math is symmetric and clamped', () => {
  assert.equal(computeLinkedPitchSemitones(1.0), 0);
  assert.equal(computeLinkedPitchSemitones(2.0), 12);
  assert.equal(computeLinkedPitchSemitones(0.5), -12);
  assert.equal(computeLinkedSpeedFromPitch(12), 2.0);
  assert.equal(computeLinkedSpeedFromPitch(-12), 0.5);
});

test('normal default is inactive and bass boost scales cleanly to dB', () => {
  assert.equal(isRemixActive(DEFAULT_REMIX_SETTINGS), false);
  assert.equal(describeActiveRemix(DEFAULT_REMIX_SETTINGS), 'Normal');
  assert.equal(bassBoostPercentToDb(0), 0);
  assert.equal(bassBoostPercentToDb(100), 14);
  assert.equal(snapYouTubePlaybackRate(0.82), 0.75);
  assert.equal(snapYouTubePlaybackRate(1.22), 1.25);
});
