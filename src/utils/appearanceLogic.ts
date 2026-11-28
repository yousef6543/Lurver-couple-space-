export type ThemeMode = 'system' | 'light' | 'dark';

export type PaletteStyle =
  | 'tonal'
  | 'vibrant'
  | 'expressive'
  | 'fidelity'
  | 'content'
  | 'rainbow'
  | 'fruit_salad'
  | 'neutral'
  | 'monochrome';

export type GlassStyle =
  | 'frosted'
  | 'clear'
  | 'heavy_frost'
  | 'tinted'
  | 'smoke'
  | 'liquid';

export type DockAnimationStyle = 'minimize' | 'capsule' | 'sink';
export type DockLensStyle = 'stretch' | 'jelly' | 'glide';
export type PageTransitionStyle = 'push' | 'fade' | 'depth' | 'rise';
export type PlayerOpeningStyle = 'spring' | 'smooth' | 'bouncy' | 'snappy' | 'echo';
export type RefreshRateOption = 60 | 90 | 120;

export type BuiltInFontId =
  | 'system'
  | 'figtree'
  | 'plus_jakarta'
  | 'outfit'
  | 'dm_sans'
  | 'lora'
  | 'jetbrains_mono';

export type FontWeightOption = 'regular' | 'medium' | 'semibold';

export interface AppearanceSettings {
  themeMode: ThemeMode;
  pureBlack: boolean;
  // Typography & readability
  fontFamily: BuiltInFontId;
  customFontName: string | null;
  fontWeight: FontWeightOption;
  fontScale: number; // 0.9 to 1.15
  // Color
  colorFromArtwork: boolean;
  miniPlayerTakesCoverColor: boolean;
  artistPagesTakePhotoColor: boolean;
  materialYou: boolean;
  accentId: string;
  paletteStyle: PaletteStyle;
  // Glass
  liquidGlass: boolean;
  glassStyle: GlassStyle;
  frostedTopEdge: boolean;
  reduceDynamicBlur: boolean;
  // Motion, Dock & Feel
  dockAnimation: DockAnimationStyle;
  dockLens: DockLensStyle;
  openingAnimation: boolean;
  pageTransition: PageTransitionStyle;
  playerOpening: PlayerOpeningStyle;
  hapticFeedback: number; // 0..100 step 10
  highPerformanceMode: boolean;
  refreshRate: RefreshRateOption;
  reduceAnimation: boolean;
}

export interface AccentSwatch {
  id: string;
  name: string;
  hex: string;
  lightHex: string;
  darkHex: string;
}

export const ACCENT_SWATCHES: AccentSwatch[] = [
  { id: 'rose', name: 'Crimson', hex: '#d43f60', lightHex: '#b82c4e', darkHex: '#ff8da6' },
  { id: 'orange', name: 'Tangerine', hex: '#e06b2b', lightHex: '#c25114', darkHex: '#ffa870' },
  { id: 'yellow', name: 'Amber', hex: '#d49b1a', lightHex: '#9a6e05', darkHex: '#ffd166' },
  { id: 'green', name: 'Emerald', hex: '#2a9d63', lightHex: '#1b7a4a', darkHex: '#6ee7a8' },
  { id: 'teal', name: 'Teal', hex: '#1e9696', lightHex: '#137272', darkHex: '#67e8f9' },
  { id: 'blue', name: 'Ocean', hex: '#3474d4', lightHex: '#1f56b0', darkHex: '#8ab4ff' },
  { id: 'indigo', name: 'Indigo', hex: '#6356d9', lightHex: '#4a3dc0', darkHex: '#a5b4fc' },
  { id: 'purple', name: 'Orchid', hex: '#a84fd4', lightHex: '#8733b2', darkHex: '#e0aaff' },
  { id: 'pink', name: 'Blossom', hex: '#d94892', lightHex: '#b32d73', darkHex: '#f9a8d4' },
  { id: 'brown', name: 'Espresso', hex: '#9c6644', lightHex: '#7d4f32', darkHex: '#ddb892' },
];

export const PALETTE_STYLES: Array<{ id: PaletteStyle; label: string; description: string }> = [
  { id: 'tonal', label: 'Tonal', description: 'Balanced accent tones across surfaces' },
  { id: 'vibrant', label: 'Vibrant', description: 'Higher saturation on buttons and pills' },
  { id: 'expressive', label: 'Expressive', description: 'Bold accent contrast with warm undertones' },
  { id: 'fidelity', label: 'Fidelity', description: 'True-to-source accent with minimal shift' },
  { id: 'content', label: 'Content', description: 'Subtle tinting focused on content legibility' },
  { id: 'rainbow', label: 'Rainbow', description: 'Playful chromatic tinting on highlights' },
  { id: 'fruit_salad', label: 'Fruit salad', description: 'Bright complementary accents across controls' },
  { id: 'neutral', label: 'Neutral', description: 'Muted, understated tint on cards' },
  { id: 'monochrome', label: 'Monochrome', description: 'Pure grayscale surfaces and typography' },
];

export const GLASS_STYLES: Array<{ id: GlassStyle; label: string; description: string }> = [
  { id: 'frosted', label: 'Frosted', description: 'Balanced translucent blur with soft sheen' },
  { id: 'clear', label: 'Clear', description: 'Crystal-light transparency over your wallpaper' },
  { id: 'heavy_frost', label: 'Heavy frost', description: 'Dense frosted blur for crisp legibility' },
  { id: 'tinted', label: 'Tinted', description: 'Accent-infused frosted glass panels' },
  { id: 'smoke', label: 'Smoke', description: 'Deep charcoal smoked glass finish' },
  { id: 'liquid', label: 'Liquid', description: 'Refractive specular rims and fluid depth' },
];

export const DOCK_ANIMATION_OPTIONS: Array<{
  id: DockAnimationStyle;
  label: string;
  description: string;
}> = [
  { id: 'minimize', label: 'Minimize', description: 'Tabs shrink as you scroll, iOS 26 style' },
  {
    id: 'capsule',
    label: 'Capsule',
    description: 'Tabs and song gather into one small bar at the middle',
  },
  { id: 'sink', label: 'Sink', description: 'Tabs sink away into the blur and the song settles in' },
];

export const DOCK_LENS_OPTIONS: Array<{
  id: DockLensStyle;
  label: string;
  description: string;
}> = [
  { id: 'stretch', label: 'Stretch', description: 'Lengthens slightly while sliding between tabs' },
  { id: 'jelly', label: 'Jelly', description: 'Overshoots and wobbles softly when it lands' },
  { id: 'glide', label: 'Glide', description: 'Clean linear slide with zero overshoot' },
];

export const PAGE_TRANSITION_OPTIONS: Array<{
  id: PageTransitionStyle;
  label: string;
  description: string;
}> = [
  { id: 'push', label: 'Push', description: 'Directional horizontal slide between sections' },
  { id: 'fade', label: 'Fade through', description: 'Gentle cross-dissolve with subtle settle' },
  { id: 'depth', label: 'Depth', description: 'Layered zoom from back to foreground' },
  { id: 'rise', label: 'Rise', description: 'Upward editorial lift as each view opens' },
];

export const PLAYER_OPENING_OPTIONS: Array<{
  id: PlayerOpeningStyle;
  label: string;
  description: string;
}> = [
  { id: 'spring', label: 'Spring', description: 'Rises quickly and settles with a hint of give' },
  { id: 'smooth', label: 'Smooth', description: 'One slow, even glide with no bounce' },
  { id: 'bouncy', label: 'Bouncy', description: 'Overshoots the top a little and bounces into place' },
  { id: 'snappy', label: 'Snappy', description: 'Up and down in a blink' },
  { id: 'echo', label: 'Echo', description: 'A soft spring that settles without bouncing' },
];

export const BUILT_IN_FONTS: Array<{
  id: BuiltInFontId;
  label: string;
  stack: string;
  sample: string;
}> = [
  {
    id: 'figtree',
    label: 'Figtree (Default)',
    stack: "'Figtree', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    sample: 'Warm geometric clarity',
  },
  {
    id: 'system',
    label: 'System sans',
    stack: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    sample: 'Native OS typography',
  },
  {
    id: 'plus_jakarta',
    label: 'Plus Jakarta Sans',
    stack: "'Plus Jakarta Sans', 'Figtree', sans-serif",
    sample: 'Refined editorial curves',
  },
  {
    id: 'outfit',
    label: 'Outfit',
    stack: "'Outfit', 'Figtree', sans-serif",
    sample: 'Clean modern geometry',
  },
  {
    id: 'dm_sans',
    label: 'DM Sans',
    stack: "'DM Sans', 'Figtree', sans-serif",
    sample: 'Crisp low-contrast humanist',
  },
  {
    id: 'lora',
    label: 'Lora Serif',
    stack: "'Lora', Georgia, serif",
    sample: 'Classic warm literary serif',
  },
  {
    id: 'jetbrains_mono',
    label: 'JetBrains Mono',
    stack: "'JetBrains Mono', ui-monospace, monospace",
    sample: 'Structured technical precision',
  },
];

export const DEFAULT_APPEARANCE_SETTINGS: AppearanceSettings = {
  themeMode: 'dark',
  pureBlack: false,
  fontFamily: 'figtree',
  customFontName: null,
  fontWeight: 'regular',
  fontScale: 1,
  colorFromArtwork: true,
  miniPlayerTakesCoverColor: true,
  artistPagesTakePhotoColor: true,
  materialYou: false,
  accentId: 'rose',
  paletteStyle: 'tonal',
  liquidGlass: true,
  glassStyle: 'frosted',
  frostedTopEdge: true,
  reduceDynamicBlur: false,
  dockAnimation: 'minimize',
  dockLens: 'stretch',
  openingAnimation: true,
  pageTransition: 'fade',
  playerOpening: 'spring',
  hapticFeedback: 60,
  highPerformanceMode: false,
  refreshRate: 120,
  reduceAnimation: false,
};

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 212, g: 63, b: 96 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgbToHsl({ r, g, b }: RgbColor): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

export function hslToRgb(h: number, s: number, l: number): RgbColor {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hn < 60) {
    r1 = c;
    g1 = x;
  } else if (hn < 120) {
    r1 = x;
    g1 = c;
  } else if (hn < 180) {
    g1 = c;
    b1 = x;
  } else if (hn < 240) {
    g1 = x;
    b1 = c;
  } else if (hn < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

export function relativeLuminance(rgb: RgbColor): number {
  const transform = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * transform(rgb.r) + 0.7152 * transform(rgb.g) + 0.0722 * transform(rgb.b);
}

export interface ComputedPaletteTokens {
  accentHex: string;
  accentInkHex: string;
  softRgba: string;
  accentGlowRgba: string;
  tintCardRgba: string;
  tintLineRgba: string;
}

export function computePaletteTokens(
  baseHex: string,
  paletteStyle: PaletteStyle,
  isDark: boolean,
  pureBlack: boolean
): ComputedPaletteTokens {
  const baseRgb = hexToRgb(baseHex);
  const hsl = rgbToHsl(baseRgb);

  let h = hsl.h;
  let s = hsl.s;
  let l = isDark ? Math.max(66, Math.min(82, hsl.l + 18)) : Math.max(32, Math.min(48, hsl.l - 6));

  switch (paletteStyle) {
    case 'vibrant':
      s = Math.min(96, s + 22);
      l = isDark ? 72 : 42;
      break;
    case 'expressive':
      h = (h + 18) % 360;
      s = Math.min(92, s + 16);
      l = isDark ? 75 : 44;
      break;
    case 'fidelity':
      s = Math.max(38, Math.min(88, s));
      l = isDark ? 70 : 42;
      break;
    case 'content':
      s = Math.max(28, s - 14);
      l = isDark ? 74 : 40;
      break;
    case 'rainbow':
      h = (h + 42) % 360;
      s = Math.min(94, s + 20);
      l = isDark ? 74 : 44;
      break;
    case 'fruit_salad':
      h = (h + 135) % 360;
      s = Math.min(88, s + 14);
      l = isDark ? 74 : 41;
      break;
    case 'neutral':
      s = Math.min(18, s * 0.28);
      l = isDark ? 78 : 36;
      break;
    case 'monochrome':
      s = 0;
      l = isDark ? 92 : 16;
      break;
    case 'tonal':
    default:
      s = Math.max(40, Math.min(78, s));
      break;
  }

  const accRgb = hslToRgb(h, s, l);
  const accentHex = rgbToHex(accRgb);
  const lum = relativeLuminance(accRgb);
  const accentInkHex = lum > 0.36 ? '#141218' : '#ffffff';

  const softAlpha = isDark ? (pureBlack ? 0.22 : 0.24) : 0.16;
  const softRgba = `rgba(${accRgb.r}, ${accRgb.g}, ${accRgb.b}, ${softAlpha})`;
  const accentGlowRgba = `rgba(${accRgb.r}, ${accRgb.g}, ${accRgb.b}, ${isDark ? 0.34 : 0.22})`;
  const tintCardRgba = isDark
    ? `rgba(${accRgb.r}, ${accRgb.g}, ${accRgb.b}, ${pureBlack ? 0.12 : 0.16})`
    : `rgba(${accRgb.r}, ${accRgb.g}, ${accRgb.b}, 0.11)`;
  const tintLineRgba = `rgba(${accRgb.r}, ${accRgb.g}, ${accRgb.b}, ${isDark ? 0.32 : 0.24})`;

  return {
    accentHex,
    accentInkHex,
    softRgba,
    accentGlowRgba,
    tintCardRgba,
    tintLineRgba,
  };
}

export interface GlassTokens {
  blurPx: number;
  cardBg: string;
  sideBg: string;
  heroBg: string;
  lineColor: string;
}

export function getGlassStyleTokens(
  glassStyle: GlassStyle,
  liquidGlass: boolean,
  reduceDynamicBlur: boolean,
  isDark: boolean,
  pureBlack: boolean,
  tintCardRgba: string
): GlassTokens {
  if (reduceDynamicBlur) {
    return {
      blurPx: 0,
      cardBg: isDark ? (pureBlack ? '#121214' : '#1b1a20') : '#f7f5f2',
      sideBg: isDark ? (pureBlack ? '#09090b' : '#141318') : '#ffffff',
      heroBg: isDark ? (pureBlack ? '#19191d' : '#23222a') : '#efece7',
      lineColor: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(20, 20, 24, 0.12)',
    };
  }

  const baseBlur = liquidGlass ? 18 : 14;
  switch (glassStyle) {
    case 'clear':
      return {
        blurPx: 8,
        cardBg: isDark ? (pureBlack ? 'rgba(8, 8, 10, 0.42)' : 'rgba(18, 17, 23, 0.44)') : 'rgba(255, 255, 255, 0.36)',
        sideBg: isDark ? 'rgba(10, 10, 14, 0.48)' : 'rgba(255, 255, 255, 0.44)',
        heroBg: isDark ? 'rgba(24, 23, 30, 0.40)' : 'rgba(255, 255, 255, 0.32)',
        lineColor: isDark ? 'rgba(255, 255, 255, 0.20)' : 'rgba(255, 255, 255, 0.62)',
      };
    case 'heavy_frost':
      return {
        blurPx: 24,
        cardBg: isDark ? (pureBlack ? 'rgba(14, 14, 16, 0.86)' : 'rgba(24, 23, 29, 0.84)') : 'rgba(255, 255, 255, 0.84)',
        sideBg: isDark ? 'rgba(12, 12, 16, 0.90)' : 'rgba(255, 255, 255, 0.88)',
        heroBg: isDark ? 'rgba(32, 30, 38, 0.80)' : 'rgba(255, 255, 255, 0.74)',
        lineColor: isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.72)',
      };
    case 'tinted':
      return {
        blurPx: baseBlur,
        cardBg: tintCardRgba,
        sideBg: isDark ? 'rgba(16, 15, 22, 0.66)' : 'rgba(255, 255, 255, 0.66)',
        heroBg: tintCardRgba,
        lineColor: isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(255, 255, 255, 0.60)',
      };
    case 'smoke':
      return {
        blurPx: 16,
        cardBg: isDark ? 'rgba(8, 8, 10, 0.82)' : 'rgba(28, 28, 34, 0.62)',
        sideBg: isDark ? 'rgba(5, 5, 7, 0.86)' : 'rgba(24, 24, 30, 0.68)',
        heroBg: isDark ? 'rgba(16, 16, 20, 0.76)' : 'rgba(36, 36, 44, 0.56)',
        lineColor: 'rgba(255, 255, 255, 0.15)',
      };
    case 'liquid':
      return {
        blurPx: 20,
        cardBg: isDark ? (pureBlack ? 'rgba(12, 12, 15, 0.66)' : 'rgba(22, 21, 29, 0.64)') : 'rgba(255, 255, 255, 0.54)',
        sideBg: isDark ? 'rgba(14, 14, 20, 0.70)' : 'rgba(255, 255, 255, 0.58)',
        heroBg: isDark ? 'rgba(32, 30, 40, 0.60)' : 'rgba(255, 255, 255, 0.46)',
        lineColor: isDark ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 255, 255, 0.76)',
      };
    case 'frosted':
    default:
      return {
        blurPx: baseBlur,
        cardBg: isDark ? (pureBlack ? 'rgba(15, 15, 18, 0.78)' : 'rgba(24, 23, 28, 0.66)') : 'rgba(255, 255, 255, 0.62)',
        sideBg: isDark ? (pureBlack ? 'rgba(10, 10, 12, 0.84)' : 'rgba(20, 19, 24, 0.70)') : 'rgba(255, 255, 255, 0.68)',
        heroBg: isDark ? (pureBlack ? 'rgba(22, 22, 26, 0.74)' : 'rgba(34, 32, 40, 0.64)') : 'rgba(255, 255, 255, 0.54)',
        lineColor: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(255, 255, 255, 0.56)',
      };
  }
}

export function resolveEffectiveTheme(mode: ThemeMode, systemPrefersDark: boolean): 'light' | 'dark' {
  if (mode === 'system') return systemPrefersDark ? 'dark' : 'light';
  return mode;
}

export function sanitizeAppearanceSettings(raw: unknown): AppearanceSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_APPEARANCE_SETTINGS };
  const obj = raw as Record<string, unknown>;
  const clampScale = (v: unknown) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 1;
    return Math.max(0.9, Math.min(1.15, Math.round(n * 100) / 100));
  };
  const clampHaptic = (v: unknown) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 60;
    return Math.max(0, Math.min(100, Math.round(n / 10) * 10));
  };
  const validTheme = (v: unknown): ThemeMode =>
    v === 'system' || v === 'light' || v === 'dark' ? v : DEFAULT_APPEARANCE_SETTINGS.themeMode;
  const validPalette = (v: unknown): PaletteStyle =>
    PALETTE_STYLES.some((p) => p.id === v) ? (v as PaletteStyle) : DEFAULT_APPEARANCE_SETTINGS.paletteStyle;
  const validGlass = (v: unknown): GlassStyle =>
    GLASS_STYLES.some((g) => g.id === v) ? (v as GlassStyle) : DEFAULT_APPEARANCE_SETTINGS.glassStyle;
  const validDockAnim = (v: unknown): DockAnimationStyle =>
    DOCK_ANIMATION_OPTIONS.some((d) => d.id === v)
      ? (v as DockAnimationStyle)
      : DEFAULT_APPEARANCE_SETTINGS.dockAnimation;
  const validDockLens = (v: unknown): DockLensStyle =>
    DOCK_LENS_OPTIONS.some((d) => d.id === v)
      ? (v as DockLensStyle)
      : DEFAULT_APPEARANCE_SETTINGS.dockLens;
  const validPageTrans = (v: unknown): PageTransitionStyle =>
    PAGE_TRANSITION_OPTIONS.some((p) => p.id === v)
      ? (v as PageTransitionStyle)
      : DEFAULT_APPEARANCE_SETTINGS.pageTransition;
  const validPlayerOpen = (v: unknown): PlayerOpeningStyle =>
    PLAYER_OPENING_OPTIONS.some((p) => p.id === v)
      ? (v as PlayerOpeningStyle)
      : DEFAULT_APPEARANCE_SETTINGS.playerOpening;
  const validFont = (v: unknown): BuiltInFontId =>
    BUILT_IN_FONTS.some((f) => f.id === v) ? (v as BuiltInFontId) : DEFAULT_APPEARANCE_SETTINGS.fontFamily;
  const validWeight = (v: unknown): FontWeightOption =>
    v === 'regular' || v === 'medium' || v === 'semibold' ? v : DEFAULT_APPEARANCE_SETTINGS.fontWeight;
  const validHz = (v: unknown): RefreshRateOption => (v === 60 || v === 90 || v === 120 ? v : 120);

  return {
    themeMode: validTheme(obj.themeMode),
    pureBlack: Boolean(obj.pureBlack),
    fontFamily: validFont(obj.fontFamily),
    customFontName: typeof obj.customFontName === 'string' && obj.customFontName.trim() ? obj.customFontName.trim() : null,
    fontWeight: validWeight(obj.fontWeight),
    fontScale: clampScale(obj.fontScale),
    colorFromArtwork:
      typeof obj.colorFromArtwork === 'boolean' ? obj.colorFromArtwork : DEFAULT_APPEARANCE_SETTINGS.colorFromArtwork,
    miniPlayerTakesCoverColor:
      typeof obj.miniPlayerTakesCoverColor === 'boolean'
        ? obj.miniPlayerTakesCoverColor
        : DEFAULT_APPEARANCE_SETTINGS.miniPlayerTakesCoverColor,
    artistPagesTakePhotoColor:
      typeof obj.artistPagesTakePhotoColor === 'boolean'
        ? obj.artistPagesTakePhotoColor
        : DEFAULT_APPEARANCE_SETTINGS.artistPagesTakePhotoColor,
    materialYou: Boolean(obj.materialYou),
    accentId: ACCENT_SWATCHES.some((a) => a.id === obj.accentId) ? (obj.accentId as string) : 'rose',
    paletteStyle: validPalette(obj.paletteStyle),
    liquidGlass:
      typeof obj.liquidGlass === 'boolean' ? obj.liquidGlass : DEFAULT_APPEARANCE_SETTINGS.liquidGlass,
    glassStyle: validGlass(obj.glassStyle),
    frostedTopEdge:
      typeof obj.frostedTopEdge === 'boolean' ? obj.frostedTopEdge : DEFAULT_APPEARANCE_SETTINGS.frostedTopEdge,
    reduceDynamicBlur: Boolean(obj.reduceDynamicBlur),
    dockAnimation: validDockAnim(obj.dockAnimation),
    dockLens: validDockLens(obj.dockLens),
    openingAnimation:
      typeof obj.openingAnimation === 'boolean' ? obj.openingAnimation : DEFAULT_APPEARANCE_SETTINGS.openingAnimation,
    pageTransition: validPageTrans(obj.pageTransition),
    playerOpening: validPlayerOpen(obj.playerOpening),
    hapticFeedback: clampHaptic(obj.hapticFeedback),
    highPerformanceMode: Boolean(obj.highPerformanceMode),
    refreshRate: validHz(obj.refreshRate),
    reduceAnimation: Boolean(obj.reduceAnimation),
  };
}

export function triggerHapticFeedback(
  intensityPercent: number,
  kind: 'tap' | 'toggle' | 'heavy' = 'tap'
): boolean {
  if (intensityPercent <= 0) return false;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
  const scale = Math.max(0.1, Math.min(1, intensityPercent / 100));
  const baseMs = kind === 'heavy' ? 28 : kind === 'toggle' ? 16 : 10;
  try {
    return navigator.vibrate(Math.max(4, Math.round(baseMs * scale)));
  } catch {
    return false;
  }
}
