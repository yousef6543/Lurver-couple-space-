import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCENT_SWATCHES,
  DEFAULT_APPEARANCE_SETTINGS,
  GLASS_STYLES,
  PALETTE_STYLES,
  computePaletteTokens,
  getGlassStyleTokens,
  resolveEffectiveTheme,
  sanitizeAppearanceSettings,
} from './appearanceLogic';

test('ACCENT_SWATCHES has 10 swatches, PALETTE_STYLES has 9 styles, GLASS_STYLES has 6 styles', () => {
  assert.equal(ACCENT_SWATCHES.length, 10);
  assert.equal(PALETTE_STYLES.length, 9);
  assert.equal(GLASS_STYLES.length, 6);
});

test('resolveEffectiveTheme follows system preference when set to system', () => {
  assert.equal(resolveEffectiveTheme('system', true), 'dark');
  assert.equal(resolveEffectiveTheme('system', false), 'light');
  assert.equal(resolveEffectiveTheme('dark', false), 'dark');
  assert.equal(resolveEffectiveTheme('light', true), 'light');
});

test('computePaletteTokens produces grayscale monochrome and legible contrast ink', () => {
  const monoDark = computePaletteTokens('#d43f60', 'monochrome', true, true);
  assert.equal(monoDark.accentHex, '#ebebeb');
  assert.equal(monoDark.accentInkHex, '#141218');

  const vibrantLight = computePaletteTokens('#3474d4', 'vibrant', false, false);
  assert.equal(vibrantLight.accentInkHex, '#ffffff');
  assert.ok(vibrantLight.softRgba.startsWith('rgba('));
});

test('getGlassStyleTokens disables blur when reduceDynamicBlur is enabled', () => {
  const solid = getGlassStyleTokens('liquid', true, true, true, true, 'rgba(10,10,10,0.5)');
  assert.equal(solid.blurPx, 0);
  assert.equal(solid.cardBg, '#121214');

  const heavy = getGlassStyleTokens('heavy_frost', true, false, true, false, 'rgba(10,10,10,0.5)');
  assert.equal(heavy.blurPx, 24);
});

test('sanitizeAppearanceSettings clamps invalid fields and preserves valid values', () => {
  const clean = sanitizeAppearanceSettings({
    themeMode: 'invalid',
    pureBlack: true,
    fontScale: 2.5,
    hapticFeedback: 73,
    refreshRate: 120,
    glassStyle: 'liquid',
    playerOpening: 'bouncy',
    dockAnimation: 'capsule',
    dockLens: 'jelly',
  });
  assert.equal(clean.themeMode, DEFAULT_APPEARANCE_SETTINGS.themeMode);
  assert.equal(clean.pureBlack, true);
  assert.equal(clean.fontScale, 1.15);
  assert.equal(clean.hapticFeedback, 70);
  assert.equal(clean.refreshRate, 120);
  assert.equal(clean.glassStyle, 'liquid');
  assert.equal(clean.playerOpening, 'bouncy');
  assert.equal(clean.dockAnimation, 'capsule');
  assert.equal(clean.dockLens, 'jelly');
});
