import type { PartnerName } from './spaceLogic.ts';

export type OverlayNoteThemeId =
  | 'strawberry'
  | 'cactus'
  | 'chocolate'
  | 'matcha'
  | 'milkshake'
  | 'icecream';

export type OverlayMediaKind = 'image' | 'voice' | 'audio';
export type OverlayNoteVisibility = 'visible' | 'read' | 'saved';
export type OverlayNoteStyle = 'stationery' | 'glass' | 'sticky';

export const OVERLAY_NOTE_STYLES: readonly {
  id: OverlayNoteStyle;
  label: string;
  description: string;
}[] = [
  { id: 'stationery', label: 'Stationery', description: 'Illustrated frame' },
  { id: 'glass', label: 'Glass', description: 'Frosted translucent' },
  { id: 'sticky', label: 'Sticky Paper', description: 'Classic sticky note' },
] as const;

export const NOTE_CARD_COLORS: readonly { label: string; hex: string }[] = [
  { label: 'Butter', hex: '#fff59d' },
  { label: 'Blush', hex: '#ffd6e0' },
  { label: 'Mint', hex: '#d8f3dc' },
  { label: 'Sky', hex: '#d0ebff' },
  { label: 'Lavender', hex: '#ede0ff' },
  { label: 'Peach', hex: '#ffe5cc' },
  { label: 'Ivory', hex: '#ffffff' },
  { label: 'Night', hex: '#1e1b2e' },
] as const;

export const NOTE_TEXT_COLORS: readonly { label: string; hex: string }[] = [
  { label: 'Espresso', hex: '#2d2428' },
  { label: 'Ink', hex: '#1f2937' },
  { label: 'Crimson', hex: '#881337' },
  { label: 'Forest', hex: '#14532d' },
  { label: 'Cobalt', hex: '#1e3a8a' },
  { label: 'Plum', hex: '#581c87' },
  { label: 'Snow', hex: '#ffffff' },
  { label: 'Gold', hex: '#fde68a' },
] as const;

export interface OverlayNoteThemeMeta {
  id: OverlayNoteThemeId;
  label: string;
  imageUrl: string;
  accentColor: string;
  paperTint: string;
  inkColor: string;
  mutedColor: string;
}

export const OVERLAY_NOTE_THEMES: readonly OverlayNoteThemeMeta[] = [
  {
    id: 'strawberry',
    label: 'Strawberry',
    imageUrl: '/assets/aistudio/file_00000000a08c8210857554307a2bd070_b5baa484.png',
    accentColor: '#c92a54',
    paperTint: 'rgba(255, 240, 244, 0.88)',
    inkColor: '#4a1d2a',
    mutedColor: '#8d4c5d',
  },
  {
    id: 'cactus',
    label: 'Cactus',
    imageUrl: '/assets/aistudio/file_0000000053248210a02bcf3466c24092_cd897fb8.png',
    accentColor: '#4c7a34',
    paperTint: 'rgba(253, 247, 235, 0.90)',
    inkColor: '#2d3b22',
    mutedColor: '#667554',
  },
  {
    id: 'chocolate',
    label: 'Chocolate',
    imageUrl: '/assets/aistudio/file_00000000ccbc8210a14af228d67d783c_6692b091.png',
    accentColor: '#7a3f23',
    paperTint: 'rgba(255, 244, 232, 0.90)',
    inkColor: '#412012',
    mutedColor: '#7c5542',
  },
  {
    id: 'matcha',
    label: 'Matcha Cat',
    imageUrl: '/assets/aistudio/file_00000000aca082108bb7306e6f920ffe_0b849170.png',
    accentColor: '#567d32',
    paperTint: 'rgba(249, 250, 237, 0.90)',
    inkColor: '#2c3d1e',
    mutedColor: '#617451',
  },
  {
    id: 'milkshake',
    label: 'Milkshake',
    imageUrl: '/assets/aistudio/file_00000000faec82109f0a0cd47b517ab0_b585723d.png',
    accentColor: '#d14372',
    paperTint: 'rgba(255, 244, 240, 0.90)',
    inkColor: '#4c2030',
    mutedColor: '#8a5566',
  },
  {
    id: 'icecream',
    label: 'Ice Cream',
    imageUrl: '/assets/aistudio/file_00000000f094821081dbb317e7609bef_cb16ec2a.png',
    accentColor: '#cf426d',
    paperTint: 'rgba(255, 245, 235, 0.90)',
    inkColor: '#4a242c',
    mutedColor: '#875762',
  },
] as const;

export const OVERLAY_NOTE_MIN_WIDTH = 270;
export const OVERLAY_NOTE_MAX_WIDTH = 560;
export const OVERLAY_NOTE_MIN_HEIGHT = 290;
export const OVERLAY_NOTE_MAX_HEIGHT = 640;
export const OVERLAY_NOTE_MAX_TEXT = 2000;
export const OVERLAY_NOTE_MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB
export const OVERLAY_NOTE_MAX_AUDIO_BYTES = 12 * 1024 * 1024; // 12 MB
export const OVERLAY_NOTE_MAX_MEDIA_ITEMS = 12;

export interface OverlayMediaItem {
  id: string;
  kind: OverlayMediaKind;
  name: string;
  mimeType: string;
  dataUrl: string;
  durationSec?: number;
  createdAt: number;
}

export interface OverlayNoteLayout {
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex?: number;
}

export interface OverlayNote {
  id: string;
  author: PartnerName;
  authorUid?: string;
  theme: OverlayNoteThemeId;
  noteStyle?: OverlayNoteStyle;
  cardColor?: string;
  textColor?: string;
  text: string;
  media: OverlayMediaItem[];
  x: number; // px from viewport left (author default / initial position)
  y: number; // px from viewport top
  width: number;
  height: number;
  zIndex: number;
  layoutByPartner?: Partial<Record<PartnerName, OverlayNoteLayout>>;
  visibilityByPartner: Record<PartnerName, OverlayNoteVisibility>;
  createdAt: number;
  updatedAt: number;
}

export function normalizeNoteStyle(raw: unknown): OverlayNoteStyle {
  if (raw === 'glass' || raw === 'sticky' || raw === 'stationery') return raw;
  return 'stationery';
}

export function normalizeHexColor(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  return undefined;
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = normalizeHexColor(hex);
  if (!clean) return `rgba(255, 255, 255, ${alpha})`;
  const r = parseInt(clean.slice(1, 3), 16);
  const g = parseInt(clean.slice(3, 5), 16);
  const b = parseInt(clean.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function isDarkHexColor(hex?: string): boolean {
  const clean = normalizeHexColor(hex);
  if (!clean) return false;
  const r = parseInt(clean.slice(1, 3), 16);
  const g = parseInt(clean.slice(3, 5), 16);
  const b = parseInt(clean.slice(5, 7), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum < 0.45;
}

export function getOverlayThemeMeta(id: OverlayNoteThemeId): OverlayNoteThemeMeta {
  return OVERLAY_NOTE_THEMES.find((t) => t.id === id) ?? OVERLAY_NOTE_THEMES[0];
}

export function getDefaultThemeForPartner(partner: PartnerName): OverlayNoteThemeId {
  return partner === 'Yousef' ? 'cactus' : 'strawberry';
}

export function canEditOverlayNote(
  note: Pick<OverlayNote, 'author' | 'authorUid'>,
  activePartner: PartnerName,
  activeUid?: string | null
): boolean {
  if (note.authorUid && activeUid) {
    return note.authorUid === activeUid;
  }
  return note.author === activePartner;
}

export function getNoteVisibilityForPartner(
  note: Pick<OverlayNote, 'visibilityByPartner'>,
  partner: PartnerName
): OverlayNoteVisibility {
  return note.visibilityByPartner?.[partner] ?? 'visible';
}

export function getNoteLayoutForPartner(
  note: Pick<OverlayNote, 'x' | 'y' | 'width' | 'height' | 'zIndex' | 'layoutByPartner'>,
  partner: PartnerName
): { x: number; y: number; width: number; height: number; zIndex: number } {
  const custom = note.layoutByPartner?.[partner];
  return {
    x: typeof custom?.x === 'number' && Number.isFinite(custom.x) ? custom.x : note.x,
    y: typeof custom?.y === 'number' && Number.isFinite(custom.y) ? custom.y : note.y,
    width: typeof custom?.width === 'number' && Number.isFinite(custom.width) ? custom.width : note.width,
    height: typeof custom?.height === 'number' && Number.isFinite(custom.height) ? custom.height : note.height,
    zIndex: typeof custom?.zIndex === 'number' && Number.isFinite(custom.zIndex) ? custom.zIndex : note.zIndex,
  };
}

export function setOverlayNoteLayoutForPartner(
  note: OverlayNote,
  partner: PartnerName,
  patch: Partial<OverlayNoteLayout>
): OverlayNote {
  const current = getNoteLayoutForPartner(note, partner);
  const nextLayout: OverlayNoteLayout = {
    x: typeof patch.x === 'number' && Number.isFinite(patch.x) ? patch.x : current.x,
    y: typeof patch.y === 'number' && Number.isFinite(patch.y) ? patch.y : current.y,
    width: typeof patch.width === 'number' && Number.isFinite(patch.width) ? patch.width : current.width,
    height: typeof patch.height === 'number' && Number.isFinite(patch.height) ? patch.height : current.height,
    zIndex: typeof patch.zIndex === 'number' && Number.isFinite(patch.zIndex) ? patch.zIndex : current.zIndex,
  };
  const isAuthor = note.author === partner;
  return {
    ...note,
    ...(isAuthor
      ? {
          x: nextLayout.x,
          y: nextLayout.y,
          width: nextLayout.width,
          height: nextLayout.height,
          zIndex: nextLayout.zIndex ?? note.zIndex,
        }
      : {}),
    layoutByPartner: {
      ...(note.layoutByPartner ?? {}),
      [partner]: nextLayout,
    },
  };
}

export function clampNoteSize(
  width: number,
  height: number,
  viewportWidth = 1440,
  viewportHeight = 900
): { width: number; height: number } {
  const maxW = Math.max(OVERLAY_NOTE_MIN_WIDTH, Math.min(OVERLAY_NOTE_MAX_WIDTH, viewportWidth - 20));
  const maxH = Math.max(OVERLAY_NOTE_MIN_HEIGHT, Math.min(OVERLAY_NOTE_MAX_HEIGHT, viewportHeight - 110));
  return {
    width: Math.round(Math.max(OVERLAY_NOTE_MIN_WIDTH, Math.min(maxW, Number.isFinite(width) ? width : 330))),
    height: Math.round(Math.max(OVERLAY_NOTE_MIN_HEIGHT, Math.min(maxH, Number.isFinite(height) ? height : 360))),
  };
}

export function clampNotePosition(
  x: number,
  y: number,
  width: number,
  height: number,
  viewportWidth = 1440,
  viewportHeight = 900
): { x: number; y: number } {
  const safeW = Math.max(OVERLAY_NOTE_MIN_WIDTH, width);
  const safeH = Math.max(OVERLAY_NOTE_MIN_HEIGHT, height);
  const maxX = Math.max(8, viewportWidth - safeW - 8);
  const maxY = Math.max(8, viewportHeight - Math.min(safeH, viewportHeight - 90) - 82);
  return {
    x: Math.round(Math.max(8, Math.min(maxX, Number.isFinite(x) ? x : 24))),
    y: Math.round(Math.max(8, Math.min(maxY, Number.isFinite(y) ? y : 90))),
  };
}

export function validateMediaUpload(
  kind: OverlayMediaKind,
  mimeType: string,
  sizeBytes: number
): { ok: true } | { ok: false; error: string } {
  const cleanMime = (mimeType || '').toLowerCase().trim();
  if (kind === 'image') {
    if (!cleanMime.startsWith('image/')) {
      return { ok: false, error: 'Only image files (PNG, JPG, GIF, WebP) can be added as photos.' };
    }
    if (sizeBytes > OVERLAY_NOTE_MAX_IMAGE_BYTES) {
      return { ok: false, error: 'Image is too large (max 8 MB per photo).' };
    }
    return { ok: true };
  }

  if (!cleanMime.startsWith('audio/') && !cleanMime.startsWith('video/webm')) {
    return { ok: false, error: 'Only audio files (MP3, WAV, M4A, OGG, WebM) are supported.' };
  }
  if (sizeBytes > OVERLAY_NOTE_MAX_AUDIO_BYTES) {
    return { ok: false, error: 'Audio file is too large (max 12 MB).' };
  }
  return { ok: true };
}

export function isSafeMediaDataUrl(dataUrl: string, kind: OverlayMediaKind): boolean {
  if (typeof dataUrl !== 'string') return false;
  const trimmed = dataUrl.trim();
  if (kind === 'image') {
    return /^data:image\/(png|jpeg|jpg|gif|webp|avif);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed);
  }
  return /^data:(audio|video)\/[a-z0-9.+-]+(?:;[a-z0-9=.-]+)*;base64,[a-zA-Z0-9+/=]+$/i.test(trimmed);
}

export function sanitizeDownloadFilename(name: string, mimeType: string, fallbackPrefix = 'note-media'): string {
  const baseName = (name || '').split(/[\\/]/).pop() || '';
  const cleaned = baseName
    .replace(/\.\.+/g, '.')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 80);

  const extFromMime = (() => {
    const lower = (mimeType || '').toLowerCase();
    if (lower.includes('png')) return 'png';
    if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpg';
    if (lower.includes('webp')) return 'webp';
    if (lower.includes('gif')) return 'gif';
    if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
    if (lower.includes('wav')) return 'wav';
    if (lower.includes('ogg')) return 'ogg';
    if (lower.includes('mp4') || lower.includes('m4a')) return 'm4a';
    if (lower.includes('webm')) return 'webm';
    return 'bin';
  })();

  if (!cleaned) return `${fallbackPrefix}.${extFromMime}`;
  if (/\.[a-z0-9]{2,5}$/i.test(cleaned)) return cleaned;
  return `${cleaned}.${extFromMime}`;
}

export function applyOverlayNoteEdit(
  note: OverlayNote,
  activePartner: PartnerName,
  patch: Partial<Pick<OverlayNote, 'text' | 'theme' | 'media' | 'noteStyle' | 'cardColor' | 'textColor'>>,
  now = Date.now()
): { updated: OverlayNote; allowed: boolean } {
  if (!canEditOverlayNote(note, activePartner)) {
    return { updated: note, allowed: false };
  }
  const nextText =
    typeof patch.text === 'string'
      ? patch.text.replace(/\r\n/g, '\n').slice(0, OVERLAY_NOTE_MAX_TEXT)
      : note.text;
  const nextTheme =
    patch.theme && OVERLAY_NOTE_THEMES.some((t) => t.id === patch.theme) ? patch.theme : note.theme;
  const nextMedia = Array.isArray(patch.media)
    ? patch.media.slice(0, OVERLAY_NOTE_MAX_MEDIA_ITEMS)
    : note.media;
  const nextStyle = patch.noteStyle !== undefined ? normalizeNoteStyle(patch.noteStyle) : note.noteStyle;
  const nextCardColor =
    patch.cardColor !== undefined
      ? patch.cardColor === ''
        ? ''
        : (normalizeHexColor(patch.cardColor) ?? note.cardColor)
      : note.cardColor;
  const nextTextColor =
    patch.textColor !== undefined
      ? patch.textColor === ''
        ? ''
        : (normalizeHexColor(patch.textColor) ?? note.textColor)
      : note.textColor;

  return {
    allowed: true,
    updated: {
      ...note,
      text: nextText,
      theme: nextTheme,
      media: nextMedia,
      ...(nextStyle ? { noteStyle: nextStyle } : {}),
      ...(nextCardColor !== undefined ? { cardColor: nextCardColor } : {}),
      ...(nextTextColor !== undefined ? { textColor: nextTextColor } : {}),
      updatedAt: now,
    },
  };
}

export function setOverlayNoteVisibility(
  note: OverlayNote,
  partner: PartnerName,
  visibility: OverlayNoteVisibility
): OverlayNote {
  return {
    ...note,
    visibilityByPartner: {
      ...note.visibilityByPartner,
      [partner]: visibility,
    },
  };
}

export function createOverlayNote(params: {
  author: PartnerName;
  theme?: OverlayNoteThemeId;
  noteStyle?: OverlayNoteStyle;
  cardColor?: string;
  textColor?: string;
  text?: string;
  media?: OverlayMediaItem[];
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  zIndex?: number;
  now?: number;
}): OverlayNote {
  const now = params.now ?? Date.now();
  const id = `onote_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const size = clampNoteSize(params.width ?? 336, params.height ?? 368);
  const pos = clampNotePosition(params.x ?? 980, params.y ?? 108, size.width, size.height);
  const noteStyle = normalizeNoteStyle(params.noteStyle);
  const cardColor = normalizeHexColor(params.cardColor) || '';
  const textColor = normalizeHexColor(params.textColor) || '';
  return {
    id,
    author: params.author,
    theme: params.theme ?? getDefaultThemeForPartner(params.author),
    noteStyle,
    cardColor,
    textColor,
    text: (params.text ?? '').slice(0, OVERLAY_NOTE_MAX_TEXT),
    media: Array.isArray(params.media) ? params.media.slice(0, OVERLAY_NOTE_MAX_MEDIA_ITEMS) : [],
    x: pos.x,
    y: pos.y,
    width: size.width,
    height: size.height,
    zIndex: params.zIndex ?? 10,
    visibilityByPartner: {
      Syasya: 'visible',
      Yousef: 'visible',
    },
    createdAt: now,
    updatedAt: now,
  };
}

export function createStarterOverlayNotes(now = Date.now()): OverlayNote[] {
  return [
    {
      id: 'onote_starter_yousef',
      author: 'Yousef',
      theme: 'cactus',
      text: 'Hey Syasya 🌵 Don’t forget to rest your eyes after studying! Leave me a voice note or photo anytime — I’ll see it on every page.',
      media: [],
      x: 1056,
      y: 164,
      width: 344,
      height: 368,
      zIndex: 10,
      visibilityByPartner: {
        Syasya: 'visible',
        Yousef: 'visible',
      },
      createdAt: now - 900_000,
      updatedAt: now - 900_000,
    },
  ];
}
