import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  OVERLAY_NOTE_MAX_IMAGE_BYTES,
  OVERLAY_NOTE_MAX_WIDTH,
  OVERLAY_NOTE_MIN_WIDTH,
  OVERLAY_NOTE_THEMES,
  applyOverlayNoteEdit,
  canEditOverlayNote,
  clampNotePosition,
  clampNoteSize,
  createOverlayNote,
  getNoteLayoutForPartner,
  getNoteVisibilityForPartner,
  hexToRgba,
  isDarkHexColor,
  isSafeMediaDataUrl,
  normalizeHexColor,
  normalizeNoteStyle,
  sanitizeDownloadFilename,
  setOverlayNoteLayoutForPartner,
  setOverlayNoteVisibility,
  validateMediaUpload,
  type OverlayMediaItem,
} from './overlayNotesLogic.ts';

describe('Global Overlay Notes Domain Logic', () => {
  it('registers all 6 uploaded stationery themes with local asset paths', () => {
    assert.equal(OVERLAY_NOTE_THEMES.length, 6);
    for (const theme of OVERLAY_NOTE_THEMES) {
      assert.ok(theme.imageUrl.startsWith('/assets/aistudio/'), `Expected local asset path for ${theme.id}`);
    }
  });

  it('enforces strict author-only edit permissions while allowing partner read/save hiding', () => {
    const note = createOverlayNote({
      author: 'Yousef',
      theme: 'cactus',
      text: 'See you tonight!',
      now: 1000,
    });

    assert.equal(canEditOverlayNote(note, 'Yousef'), true);
    assert.equal(canEditOverlayNote(note, 'Syasya'), false);

    // Non-author (Syasya) cannot edit Yousef's note
    const blocked = applyOverlayNoteEdit(note, 'Syasya', { text: 'Hacked text', theme: 'strawberry', noteStyle: 'glass' }, 2000);
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.updated.text, 'See you tonight!');
    assert.equal(blocked.updated.theme, 'cactus');
    assert.equal(blocked.updated.noteStyle, 'stationery');

    // Author (Yousef) can edit text, theme, noteStyle, colors, and attach media
    const comboMedia: OverlayMediaItem[] = [
      { id: 'm1', kind: 'image', name: 'sunset.png', mimeType: 'image/png', dataUrl: 'data:image/png;base64,AAAA', createdAt: 2000 },
      { id: 'm2', kind: 'voice', name: 'voice-note.webm', mimeType: 'audio/webm', dataUrl: 'data:audio/webm;base64,BBBB', durationSec: 8, createdAt: 2001 },
      { id: 'm3', kind: 'audio', name: 'track.mp3', mimeType: 'audio/mpeg', dataUrl: 'data:audio/mpeg;base64,CCCC', createdAt: 2002 },
    ];
    const allowed = applyOverlayNoteEdit(
      note,
      'Yousef',
      {
        text: 'Updated with all media!',
        media: comboMedia,
        noteStyle: 'glass',
        cardColor: '#D0EBFF',
        textColor: '#1E3A8A',
      },
      2005
    );
    assert.equal(allowed.allowed, true);
    assert.equal(allowed.updated.text, 'Updated with all media!');
    assert.equal(allowed.updated.media.length, 3);
    assert.equal(allowed.updated.noteStyle, 'glass');
    assert.equal(allowed.updated.cardColor, '#d0ebff');
    assert.equal(allowed.updated.textColor, '#1e3a8a');

    // Syasya can independently tap Read or Save for Later without hiding it from Yousef
    const hiddenForSyasya = setOverlayNoteVisibility(allowed.updated, 'Syasya', 'saved');
    assert.equal(getNoteVisibilityForPartner(hiddenForSyasya, 'Syasya'), 'saved');
    assert.equal(getNoteVisibilityForPartner(hiddenForSyasya, 'Yousef'), 'visible');

    const readForSyasya = setOverlayNoteVisibility(hiddenForSyasya, 'Syasya', 'read');
    assert.equal(getNoteVisibilityForPartner(readForSyasya, 'Syasya'), 'read');
  });

  it('normalizes Glass and Sticky Paper styles and hex colors safely', () => {
    assert.equal(normalizeNoteStyle('glass'), 'glass');
    assert.equal(normalizeNoteStyle('sticky'), 'sticky');
    assert.equal(normalizeNoteStyle('unknown'), 'stationery');

    assert.equal(normalizeHexColor('#FFF59D'), '#fff59d');
    assert.equal(normalizeHexColor('red'), undefined);
    assert.equal(normalizeHexColor('#12345'), undefined);

    assert.equal(hexToRgba('#1e1b2e', 0.5), 'rgba(30, 27, 46, 0.5)');
    assert.equal(isDarkHexColor('#1e1b2e'), true);
    assert.equal(isDarkHexColor('#fff59d'), false);

    const stickyNote = createOverlayNote({
      author: 'Syasya',
      noteStyle: 'sticky',
      cardColor: '#FFF59D',
      textColor: '#2D2428',
      text: 'Remember tea!',
    });
    assert.equal(stickyNote.noteStyle, 'sticky');
    assert.equal(stickyNote.cardColor, '#fff59d');
    assert.equal(stickyNote.textColor, '#2d2428');
  });

  it('keeps recipient move/resize layout isolated from author layout and note content', () => {
    const note = createOverlayNote({
      author: 'Yousef',
      theme: 'cactus',
      text: 'Drink water love',
      x: 100,
      y: 120,
      width: 340,
      height: 360,
      now: 1000,
    });

    const movedBySyasya = setOverlayNoteLayoutForPartner(note, 'Syasya', {
      x: 520,
      y: 260,
      width: 400,
      height: 410,
    });

    const syasyaLayout = getNoteLayoutForPartner(movedBySyasya, 'Syasya');
    const yousefLayout = getNoteLayoutForPartner(movedBySyasya, 'Yousef');

    assert.equal(syasyaLayout.x, 520);
    assert.equal(syasyaLayout.width, 400);
    assert.equal(yousefLayout.x, 100);
    assert.equal(yousefLayout.width, 340);
    assert.equal(movedBySyasya.text, 'Drink water love');
  });

  it('clamps note position and resize dimensions safely within viewport bounds', () => {
    const sizeSmall = clampNoteSize(100, 100, 1440, 900);
    assert.equal(sizeSmall.width, OVERLAY_NOTE_MIN_WIDTH);

    const sizeHuge = clampNoteSize(9999, 9999, 1440, 900);
    assert.equal(sizeHuge.width, OVERLAY_NOTE_MAX_WIDTH);

    const posOutOfBounds = clampNotePosition(-50, 2000, 340, 360, 1440, 900);
    assert.equal(posOutOfBounds.x, 8);
    assert.ok(posOutOfBounds.y <= 900 - 360 - 82);
  });

  it('validates media MIME types, sizes, data URLs, and sanitizes download filenames', () => {
    assert.equal(validateMediaUpload('image', 'image/png', 1024).ok, true);
    assert.equal(validateMediaUpload('image', 'text/html', 100).ok, false);
    assert.equal(validateMediaUpload('image', 'image/jpeg', OVERLAY_NOTE_MAX_IMAGE_BYTES + 1).ok, false);

    assert.equal(validateMediaUpload('audio', 'audio/mpeg', 2048).ok, true);
    assert.equal(validateMediaUpload('voice', 'audio/webm;codecs=opus', 4096).ok, true);
    assert.equal(validateMediaUpload('audio', 'application/javascript', 100).ok, false);

    assert.equal(isSafeMediaDataUrl('data:image/png;base64,iVBORw0KGgo=', 'image'), true);
    assert.equal(isSafeMediaDataUrl('javascript:alert(1)', 'image'), false);
    assert.equal(isSafeMediaDataUrl('data:audio/webm;codecs=opus;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwH/', 'voice'), true);

    assert.equal(sanitizeDownloadFilename('../my song!.mp3', 'audio/mpeg'), 'my_song_.mp3');
    assert.equal(sanitizeDownloadFilename('', 'image/png', 'photo'), 'photo.png');
  });
});
