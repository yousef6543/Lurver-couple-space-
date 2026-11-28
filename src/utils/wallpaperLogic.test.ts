import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILT_IN_WALLPAPERS,
  DEFAULT_WALLPAPER_ID,
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_VIDEO_UPLOAD_BYTES,
  buildWallpaperCatalog,
  clampBlurPx,
  clampDimPercent,
  formatFileSizeShort,
  getCustomWallpapersStorageKey,
  getWallpaperPrefsStorageKey,
  normalizeWallpaperPrefs,
  resolveActiveWallpaper,
  sanitizeWallpaperTitle,
  validateWallpaperUploadFile,
} from './wallpaperLogic';

test('BUILT_IN_WALLPAPERS contains classic presets and all 8 uploaded 4K live wallpapers', () => {
  const liveWallpapers = BUILT_IN_WALLPAPERS.filter((w) => w.category === 'live');
  assert.equal(liveWallpapers.length, 8);

  const srcs = liveWallpapers.map((w) => w.src);
  const expectedFiles = [
    '/assets/aistudio/4K_60FPS_Live_Wallpaper___Vergil__Devil_May_Cry__32ada535.mp4',
    '/assets/aistudio/ULTRAKILL__4k__-_Scrap_1f377f2c.mp4',
    '/assets/aistudio/THIS_IS_4K_ANIME__Asta__Black_Clover_Sword_of_the_Wizard_King_34c38146.mp4',
    '/assets/aistudio/Strawberry__Wallpaper_cb8985be.mp4',
    '/assets/aistudio/Cherry_blossom_4K_Live_Wallpaper_ee594d7b.mp4',
    '/assets/aistudio/Black_Silk_Waves_Live_Wallpaper_4K___Smooth_Animated_Dark_Desktop_Background_784f6c85.mp4',
    '/assets/aistudio/Minecraft_Autumn_Mountains___Cozy_4K_Live_Wallpaper_____58fbe7e9.mp4',
    '/assets/aistudio/Interstellar_Gargantua__black_hole_4K_live_wallpaper_for_free_windows_7_8_10_11_bb807a92.mp4',
  ];

  for (const expected of expectedFiles) {
    assert.ok(srcs.includes(expected), `Missing uploaded live wallpaper: ${expected}`);
  }
});

test('validateWallpaperUploadFile accepts valid images and videos and rejects unsafe or oversized files', () => {
  const validPng = validateWallpaperUploadFile({
    name: 'sunset_beach.png',
    type: 'image/png',
    size: 2 * 1024 * 1024,
  });
  assert.equal(validPng.ok, true);
  assert.equal(validPng.kind, 'image');
  assert.equal(validPng.cleanName, 'sunset beach');

  const validMp4 = validateWallpaperUploadFile({
    name: 'rainy-night.mp4',
    type: 'video/mp4',
    size: 18 * 1024 * 1024,
  });
  assert.equal(validMp4.ok, true);
  assert.equal(validMp4.kind, 'video');
  assert.equal(validMp4.cleanName, 'rainy night');

  const rejectedSvg = validateWallpaperUploadFile({
    name: 'vector.svg',
    type: 'image/svg+xml',
    size: 2048,
  });
  assert.equal(rejectedSvg.ok, false);

  const rejectedExe = validateWallpaperUploadFile({
    name: 'installer.exe',
    type: 'application/octet-stream',
    size: 1024,
  });
  assert.equal(rejectedExe.ok, false);

  const tooBigImg = validateWallpaperUploadFile({
    name: 'huge.jpg',
    type: 'image/jpeg',
    size: MAX_IMAGE_UPLOAD_BYTES + 1,
  });
  assert.equal(tooBigImg.ok, false);

  const tooBigVideo = validateWallpaperUploadFile({
    name: 'movie.mp4',
    type: 'video/mp4',
    size: MAX_VIDEO_UPLOAD_BYTES + 1,
  });
  assert.equal(tooBigVideo.ok, false);

  const emptyFile = validateWallpaperUploadFile({
    name: 'empty.png',
    type: 'image/png',
    size: 0,
  });
  assert.equal(emptyFile.ok, false);
});

test('clamping and preference normalization protect UI readability', () => {
  assert.equal(clampDimPercent(-20), 0);
  assert.equal(clampDimPercent(95), 70);
  assert.equal(clampDimPercent(24.6), 25);

  assert.equal(clampBlurPx(-5), 0);
  assert.equal(clampBlurPx(40), 16);
  assert.equal(clampBlurPx(4.2), 4);

  const normalized = normalizeWallpaperPrefs({
    selectedId: '  live-interstellar ',
    dimPercent: 120,
    blurPx: -2,
    pauseVideo: true,
  });
  assert.equal(normalized.selectedId, 'live-interstellar');
  assert.equal(normalized.dimPercent, 70);
  assert.equal(normalized.blurPx, 0);
  assert.equal(normalized.pauseVideo, true);
});

test('per-account storage keys isolate preferences and custom uploads per user', () => {
  assert.notEqual(
    getWallpaperPrefsStorageKey('user-a'),
    getWallpaperPrefsStorageKey('user-b')
  );
  assert.notEqual(
    getCustomWallpapersStorageKey('user-a'),
    getCustomWallpapersStorageKey('user-b')
  );
});

test('buildWallpaperCatalog and resolveActiveWallpaper fall back cleanly if custom wallpaper is removed', () => {
  const catalog = buildWallpaperCatalog(
    [
      {
        id: 'custom-1',
        name: 'Beach Sunset',
        kind: 'image',
        mimeType: 'image/jpeg',
        sizeBytes: 1_500_000,
        createdAt: '2026-11-27T00:00:00Z',
        ownerUid: 'u1',
      },
    ],
    { 'custom-1': 'blob:mock-url' }
  );

  const activeCustom = resolveActiveWallpaper('custom-1', catalog);
  assert.equal(activeCustom.id, 'custom-1');
  assert.equal(activeCustom.src, 'blob:mock-url');
  assert.equal(activeCustom.isCustom, true);

  const fallback = resolveActiveWallpaper('deleted-id', catalog);
  assert.equal(fallback.id, DEFAULT_WALLPAPER_ID);
  assert.equal(fallback.isCustom, false);
});

test('formatFileSizeShort and sanitizeWallpaperTitle format cleanly', () => {
  assert.equal(formatFileSizeShort(512_000), '500 KB');
  assert.equal(formatFileSizeShort(2_621_440), '2.5 MB');
  assert.equal(sanitizeWallpaperTitle('my___cool-wallpaper.png'), 'my cool wallpaper');
});
