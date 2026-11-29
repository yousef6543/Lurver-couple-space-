import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampFloatingPosition,
  detectEdgeHideOnDrag,
  getDefaultFloatingPosition,
  normalizeStoredFloatingPos,
} from './floatingPlayerLogic';

test('Floating Player Logic', async (t) => {
  await t.test('computes top-right default position clear of TopBar and Notes dock', () => {
    const pos = getDefaultFloatingPosition(1280, 800, 272, 200);
    assert.equal(pos.x, 1280 - 272 - 16);
    assert.equal(pos.y, 82);
  });

  await t.test('clamps dragged positions inside safe viewport margins', () => {
    const clampedTopLeft = clampFloatingPosition({ x: -120, y: -50 }, 272, 200, 1280, 800);
    assert.equal(clampedTopLeft.x, 10);
    assert.equal(clampedTopLeft.y, 10);

    const clampedBottomRight = clampFloatingPosition({ x: 1400, y: 900 }, 272, 200, 1280, 800);
    assert.equal(clampedBottomRight.x, 1280 - 272 - 10);
    assert.equal(clampedBottomRight.y, 800 - 200 - 88);
  });

  await t.test('detects edge-drag to hide left, right, and bottom while ignoring normal drag', () => {
    assert.deepEqual(detectEdgeHideOnDrag({ x: 400, y: 300 }, 272, 200, 1280, 800), {
      shouldHide: false,
      edge: null,
    });
    assert.deepEqual(detectEdgeHideOnDrag({ x: -48, y: 300 }, 272, 200, 1280, 800), {
      shouldHide: true,
      edge: 'left',
    });
    assert.deepEqual(detectEdgeHideOnDrag({ x: 1060, y: 300 }, 272, 200, 1280, 800), {
      shouldHide: true,
      edge: 'right',
    });
    assert.deepEqual(detectEdgeHideOnDrag({ x: 500, y: 610 }, 272, 200, 1280, 800), {
      shouldHide: true,
      edge: 'bottom',
    });
  });

  await t.test('validates stored floating position safely', () => {
    assert.deepEqual(normalizeStoredFloatingPos({ x: 120, y: 240 }), { x: 120, y: 240 });
    assert.equal(normalizeStoredFloatingPos({ x: '120', y: 240 }), null);
    assert.equal(normalizeStoredFloatingPos({ x: NaN, y: 10 }), null);
    assert.equal(normalizeStoredFloatingPos(null), null);
  });
});
