export type WallpaperKind = 'preset-css' | 'video' | 'image';
export type WallpaperCategory = 'classic' | 'live' | 'custom';
export type WallpaperPresetVariant = 'auto' | 'strawberry' | 'botanical';

export interface BuiltInWallpaper {
  id: string;
  name: string;
  subtitle: string;
  category: 'classic' | 'live';
  kind: 'preset-css' | 'video';
  src?: string;
  presetVariant?: WallpaperPresetVariant;
  recommendedTheme: 'light' | 'dark';
  accentPreview: string;
  tag: string;
}

export interface CustomWallpaperMeta {
  id: string;
  name: string;
  kind: 'image' | 'video';
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  ownerUid: string;
}

export interface ResolvedWallpaper {
  id: string;
  name: string;
  subtitle: string;
  category: WallpaperCategory;
  kind: WallpaperKind;
  src?: string;
  presetVariant?: WallpaperPresetVariant;
  recommendedTheme?: 'light' | 'dark';
  accentPreview?: string;
  tag: string;
  isCustom: boolean;
  mimeType?: string;
  sizeBytes?: number;
  createdAt?: string;
}

export interface WallpaperPreferences {
  selectedId: string;
  dimPercent: number;
  blurPx: number;
  pauseVideo: boolean;
}

export const DEFAULT_WALLPAPER_ID = 'classic-auto';

export const DEFAULT_WALLPAPER_PREFS: WallpaperPreferences = {
  selectedId: DEFAULT_WALLPAPER_ID,
  dimPercent: 14,
  blurPx: 0,
  pauseVideo: false,
};

export const MAX_IMAGE_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_VIDEO_UPLOAD_BYTES = 150 * 1024 * 1024; // 150 MB

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

export const ALLOWED_VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/ogg',
]);

export const BUILT_IN_WALLPAPERS: BuiltInWallpaper[] = [
  {
    id: 'classic-auto',
    name: 'Classic Theme',
    subtitle: 'Switches between Strawberry (Light) & Botanical (Dark)',
    category: 'classic',
    kind: 'preset-css',
    presetVariant: 'auto',
    recommendedTheme: 'light',
    accentPreview: 'linear-gradient(135deg, #c2183a 0%, #f79ab0 48%, #245c37 100%)',
    tag: 'Auto',
  },
  {
    id: 'classic-strawberry',
    name: 'Classic Strawberry',
    subtitle: 'Original ruby strawberry pattern',
    category: 'classic',
    kind: 'preset-css',
    presetVariant: 'strawberry',
    recommendedTheme: 'light',
    accentPreview: 'linear-gradient(135deg, #9d0f29 0%, #e1425d 100%)',
    tag: 'Classic',
  },
  {
    id: 'classic-botanical',
    name: 'Forest Botanical',
    subtitle: 'Soft sunlit green garden meadow',
    category: 'classic',
    kind: 'preset-css',
    presetVariant: 'botanical',
    recommendedTheme: 'dark',
    accentPreview: 'linear-gradient(135deg, #163c22 0%, #4d8a55 100%)',
    tag: 'Classic',
  },
  {
    id: 'live-cherry-blossom',
    name: 'Cherry Blossom',
    subtitle: '4K falling sakura petals',
    category: 'live',
    kind: 'video',
    src: '/assets/aistudio/Cherry_blossom_4K_Live_Wallpaper_ee594d7b.mp4',
    recommendedTheme: 'light',
    accentPreview: 'linear-gradient(135deg, #f9a8d4 0%, #be185d 100%)',
    tag: 'Aesthetic',
  },
  {
    id: 'live-strawberry',
    name: 'Strawberry Live',
    subtitle: 'Animated strawberry backdrop',
    category: 'live',
    kind: 'video',
    src: '/assets/aistudio/Strawberry__Wallpaper_cb8985be.mp4',
    recommendedTheme: 'light',
    accentPreview: 'linear-gradient(135deg, #fda4af 0%, #e11d48 100%)',
    tag: 'Cute',
  },
  {
    id: 'live-black-silk',
    name: 'Black Silk Waves',
    subtitle: '4K smooth animated dark silk',
    category: 'live',
    kind: 'video',
    src: '/assets/aistudio/Black_Silk_Waves_Live_Wallpaper_4K___Smooth_Animated_Dark_Desktop_Background_784f6c85.mp4',
    recommendedTheme: 'dark',
    accentPreview: 'linear-gradient(135deg, #18181b 0%, #3f3f46 100%)',
    tag: 'Minimal',
  },
  {
    id: 'live-autumn-mountains',
    name: 'Autumn Mountains',
    subtitle: 'Cozy 4K Minecraft sunlit mountains',
    category: 'live',
    kind: 'video',
    src: '/assets/aistudio/Minecraft_Autumn_Mountains___Cozy_4K_Live_Wallpaper_____58fbe7e9.mp4',
    recommendedTheme: 'dark',
    accentPreview: 'linear-gradient(135deg, #b45309 0%, #1e3a5f 100%)',
    tag: 'Cozy',
  },
  {
    id: 'live-interstellar',
    name: 'Interstellar Gargantua',
    subtitle: '4K cosmic black hole horizon',
    category: 'live',
    kind: 'video',
    src: '/assets/aistudio/Interstellar_Gargantua__black_hole_4K_live_wallpaper_for_free_windows_7_8_10_11_bb807a92.mp4',
    recommendedTheme: 'dark',
    accentPreview: 'linear-gradient(135deg, #09090b 0%, #d97706 100%)',
    tag: 'Space',
  },
  {
    id: 'live-vergil-dmc',
    name: 'Vergil · Devil May Cry',
    subtitle: '4K 60FPS live gaming scene',
    category: 'live',
    kind: 'video',
    src: '/assets/aistudio/4K_60FPS_Live_Wallpaper___Vergil__Devil_May_Cry__32ada535.mp4',
    recommendedTheme: 'dark',
    accentPreview: 'linear-gradient(135deg, #0f172a 0%, #2563eb 100%)',
    tag: 'Gaming',
  },
  {
    id: 'live-asta-black-clover',
    name: 'Asta · Black Clover',
    subtitle: '4K Sword of the Wizard King',
    category: 'live',
    kind: 'video',
    src: '/assets/aistudio/THIS_IS_4K_ANIME__Asta__Black_Clover_Sword_of_the_Wizard_King_34c38146.mp4',
    recommendedTheme: 'dark',
    accentPreview: 'linear-gradient(135deg, #1f1024 0%, #dc2626 100%)',
    tag: 'Anime',
  },
  {
    id: 'live-ultrakill',
    name: 'ULTRAKILL 4K',
    subtitle: '4K high-contrast cyber scene',
    category: 'live',
    kind: 'video',
    src: '/assets/aistudio/ULTRAKILL__4k__-_Scrap_1f377f2c.mp4',
    recommendedTheme: 'dark',
    accentPreview: 'linear-gradient(135deg, #18080a 0%, #b91c1c 100%)',
    tag: 'Gaming',
  },
];

export function clampDimPercent(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_WALLPAPER_PREFS.dimPercent;
  return Math.max(0, Math.min(70, Math.round(value)));
}

export function clampBlurPx(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_WALLPAPER_PREFS.blurPx;
  return Math.max(0, Math.min(16, Math.round(value)));
}

export function normalizeWallpaperPrefs(
  raw: Partial<WallpaperPreferences> | null | undefined
): WallpaperPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_WALLPAPER_PREFS };
  }
  return {
    selectedId:
      typeof raw.selectedId === 'string' && raw.selectedId.trim().length > 0
        ? raw.selectedId.trim()
        : DEFAULT_WALLPAPER_ID,
    dimPercent:
      typeof raw.dimPercent === 'number'
        ? clampDimPercent(raw.dimPercent)
        : DEFAULT_WALLPAPER_PREFS.dimPercent,
    blurPx:
      typeof raw.blurPx === 'number'
        ? clampBlurPx(raw.blurPx)
        : DEFAULT_WALLPAPER_PREFS.blurPx,
    pauseVideo: Boolean(raw.pauseVideo),
  };
}

export function getWallpaperPrefsStorageKey(uid: string | null | undefined): string {
  const safeUid = (uid || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `couple_space_wallpaper_prefs_v1_${safeUid}`;
}

export function getCustomWallpapersStorageKey(uid: string | null | undefined): string {
  const safeUid = (uid || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `couple_space_custom_wallpapers_v1_${safeUid}`;
}

export interface UploadValidationResult {
  ok: boolean;
  kind?: 'image' | 'video';
  cleanName?: string;
  error?: string;
}

function inferKindFromExtension(filename: string): 'image' | 'video' | null {
  const lower = filename.toLowerCase();
  if (/\.(jpe?g|png|webp|gif|avif)$/.test(lower)) return 'image';
  if (/\.(mp4|webm|mov|ogv)$/.test(lower)) return 'video';
  return null;
}

export function sanitizeWallpaperTitle(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!base) return 'My Wallpaper';
  return base.slice(0, 42);
}

export function validateWallpaperUploadFile(file: {
  name: string;
  type: string;
  size: number;
}): UploadValidationResult {
  const mime = (file.type || '').toLowerCase().trim();
  let kind: 'image' | 'video' | null = null;

  if (ALLOWED_IMAGE_MIME_TYPES.has(mime) || mime.startsWith('image/')) {
    if (mime === 'image/svg+xml') {
      return {
        ok: false,
        error: 'SVG files are not supported as wallpapers. Please upload a PNG, JPG, WebP, GIF, or MP4/WebM video.',
      };
    }
    kind = 'image';
  } else if (ALLOWED_VIDEO_MIME_TYPES.has(mime) || mime.startsWith('video/')) {
    kind = 'video';
  } else if (!mime) {
    kind = inferKindFromExtension(file.name || '');
  }

  if (!kind) {
    return {
      ok: false,
      error: 'Unsupported file type. Upload an image (JPG, PNG, WebP, GIF) or live video (MP4, WebM).',
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: 'Selected file is empty.' };
  }

  if (kind === 'image' && file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return {
      ok: false,
      error: 'Image is too large (max 20 MB). Please choose a smaller image.',
    };
  }

  if (kind === 'video' && file.size > MAX_VIDEO_UPLOAD_BYTES) {
    return {
      ok: false,
      error: 'Video is too large (max 150 MB). Please choose a shorter or compressed video.',
    };
  }

  return {
    ok: true,
    kind,
    cleanName: sanitizeWallpaperTitle(file.name || 'Custom Wallpaper'),
  };
}

export function formatFileSizeShort(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function buildWallpaperCatalog(
  customWallpapers: CustomWallpaperMeta[],
  customBlobUrls: Record<string, string>
): ResolvedWallpaper[] {
  const builtIn: ResolvedWallpaper[] = BUILT_IN_WALLPAPERS.map((item) => ({
    ...item,
    isCustom: false,
  }));

  const custom: ResolvedWallpaper[] = customWallpapers.map((item) => ({
    id: item.id,
    name: item.name,
    subtitle: `${item.kind === 'video' ? 'Uploaded live video' : 'Uploaded photo'} · ${formatFileSizeShort(item.sizeBytes)}`,
    category: 'custom',
    kind: item.kind,
    src: customBlobUrls[item.id],
    tag: item.kind === 'video' ? 'My Video' : 'My Photo',
    isCustom: true,
    mimeType: item.mimeType,
    sizeBytes: item.sizeBytes,
    createdAt: item.createdAt,
  }));

  return [...custom, ...builtIn];
}

export function resolveActiveWallpaper(
  selectedId: string,
  catalog: ResolvedWallpaper[]
): ResolvedWallpaper {
  const exact = catalog.find((w) => w.id === selectedId);
  if (exact) return exact;
  return (
    catalog.find((w) => w.id === DEFAULT_WALLPAPER_ID) ?? {
      ...BUILT_IN_WALLPAPERS[0],
      isCustom: false,
    }
  );
}
