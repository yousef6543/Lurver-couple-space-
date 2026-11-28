import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { useSpace } from './SpaceContext';
import {
  ACCENT_SWATCHES,
  BUILT_IN_FONTS,
  DEFAULT_APPEARANCE_SETTINGS,
  computePaletteTokens,
  getGlassStyleTokens,
  resolveEffectiveTheme,
  sanitizeAppearanceSettings,
  triggerHapticFeedback,
  type AppearanceSettings,
} from '../utils/appearanceLogic';

const STORAGE_PREFIX = 'ss-appearance-v1:';
const CUSTOM_FONT_FACE_NAME = 'UserCustomStudioFont';

interface AppearanceContextValue {
  settings: AppearanceSettings;
  effectiveTheme: 'light' | 'dark';
  activeAccentHex: string;
  artworkColorHex: string | null;
  setArtworkColorHex: (hex: string | null) => void;
  extractColorFromImageUrl: (imageUrl: string | null) => void;
  updateSettings: (patch: Partial<AppearanceSettings>) => void;
  resetAppearance: () => void;
  uploadCustomFont: (file: File) => Promise<{ ok: boolean; error?: string }>;
  clearCustomFont: () => void;
  haptic: (kind?: 'tap' | 'toggle' | 'heavy') => void;
  studioOpen: boolean;
  setStudioOpen: (open: boolean) => void;
  studioInitialTab: 'appearance' | 'motion';
  openAppearanceStudio: (tab?: 'appearance' | 'motion') => void;
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

function loadStoredAppearance(uid: string | undefined): AppearanceSettings {
  try {
    const key = `${STORAGE_PREFIX}${uid || 'guest'}`;
    const raw = localStorage.getItem(key);
    if (!raw) return { ...DEFAULT_APPEARANCE_SETTINGS };
    return sanitizeAppearanceSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_APPEARANCE_SETTINGS };
  }
}

export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { theme: spaceTheme, setThemeMode: setSpaceThemeMode } = useSpace();
  const [settings, setSettings] = useState<AppearanceSettings>(() =>
    loadStoredAppearance(user?.uid)
  );
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [artworkColorHex, setArtworkColorHex] = useState<string | null>(null);
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioInitialTab, setStudioInitialTab] = useState<'appearance' | 'motion'>('appearance');

  // Reload per-user appearance settings when user UID changes
  useEffect(() => {
    setSettings(loadStoredAppearance(user?.uid));
  }, [user?.uid]);

  // Watch OS color scheme for "System" theme mode
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const effectiveTheme = useMemo(
    () => resolveEffectiveTheme(settings.themeMode, systemPrefersDark),
    [settings.themeMode, systemPrefersDark]
  );

  // Sync resolved theme one-way to SpaceContext so legacy consumers stay aligned
  useEffect(() => {
    if (effectiveTheme !== spaceTheme) {
      setSpaceThemeMode(effectiveTheme);
    }
  }, [effectiveTheme, spaceTheme, setSpaceThemeMode]);

  // Persist settings
  useEffect(() => {
    try {
      const key = `${STORAGE_PREFIX}${user?.uid || 'guest'}`;
      localStorage.setItem(key, JSON.stringify(settings));
    } catch {
      // Ignore quota issues
    }
  }, [settings, user?.uid]);

  // Compute active accent hex (artwork override if enabled, else chosen swatch)
  const swatch = useMemo(
    () => ACCENT_SWATCHES.find((s) => s.id === settings.accentId) ?? ACCENT_SWATCHES[0],
    [settings.accentId]
  );

  const sourceHex = useMemo(() => {
    if (settings.colorFromArtwork && artworkColorHex) return artworkColorHex;
    if (settings.materialYou) return '#8ab4ff';
    return effectiveTheme === 'dark' ? swatch.darkHex : swatch.lightHex;
  }, [settings.colorFromArtwork, artworkColorHex, settings.materialYou, effectiveTheme, swatch]);

  const paletteTokens = useMemo(
    () =>
      computePaletteTokens(
        sourceHex,
        settings.paletteStyle,
        effectiveTheme === 'dark',
        settings.pureBlack
      ),
    [sourceHex, settings.paletteStyle, effectiveTheme, settings.pureBlack]
  );

  // Apply all CSS variables and data-* attributes to documentElement
  useEffect(() => {
    const root = document.documentElement;
    const isDark = effectiveTheme === 'dark';

    root.setAttribute('data-theme', effectiveTheme);
    root.setAttribute('data-pure-black', settings.pureBlack && isDark ? 'true' : 'false');
    root.setAttribute('data-glass-style', settings.glassStyle);
    root.setAttribute('data-liquid-glass', settings.liquidGlass ? 'true' : 'false');
    root.setAttribute('data-frosted-top', settings.frostedTopEdge ? 'true' : 'false');
    root.setAttribute('data-reduce-blur', settings.reduceDynamicBlur ? 'true' : 'false');
    root.setAttribute('data-dock-anim', settings.dockAnimation);
    root.setAttribute('data-dock-lens', settings.dockLens);
    root.setAttribute('data-page-transition', settings.pageTransition);
    root.setAttribute('data-player-opening', settings.playerOpening);
    root.setAttribute('data-opening-anim', settings.openingAnimation ? 'true' : 'false');
    root.setAttribute('data-reduce-motion', settings.reduceAnimation ? 'true' : 'false');
    root.setAttribute('data-high-perf', settings.highPerformanceMode ? 'true' : 'false');
    root.setAttribute('data-refresh-rate', String(settings.refreshRate));
    root.setAttribute('data-palette-style', settings.paletteStyle);

    // Palette overrides
    root.style.setProperty('--acc', paletteTokens.accentHex);
    root.style.setProperty('--acc-ink', paletteTokens.accentInkHex);
    root.style.setProperty('--soft', paletteTokens.softRgba);
    root.style.setProperty('--accent-glow', paletteTokens.accentGlowRgba);

    // Glass surface tokens
    const glassTokens = getGlassStyleTokens(
      settings.glassStyle,
      settings.liquidGlass,
      settings.reduceDynamicBlur,
      isDark,
      settings.pureBlack,
      paletteTokens.tintCardRgba
    );
    root.style.setProperty(
      '--glass-blur',
      glassTokens.blurPx > 0
        ? `blur(${glassTokens.blurPx}px) saturate(${settings.glassStyle === 'liquid' ? 175 : 150}%)`
        : 'none'
    );
    root.style.setProperty('--card', glassTokens.cardBg);
    root.style.setProperty('--side', glassTokens.sideBg);
    root.style.setProperty('--hero', glassTokens.heroBg);
    root.style.setProperty('--line', glassTokens.lineColor);

    // Pure black OLED dark mode canvas overrides
    if (isDark && settings.pureBlack) {
      root.style.setProperty('--base', '#000000');
      root.style.setProperty('--wall', '#0a0a0c');
      root.style.setProperty('--card-solid', '#111114');
      root.style.setProperty('--warm', 'rgba(20, 18, 22, 0.88)');
    } else {
      root.style.removeProperty('--base');
      root.style.removeProperty('--wall');
      root.style.removeProperty('--card-solid');
      root.style.removeProperty('--warm');
    }

    // Typography tokens
    const builtInFont =
      BUILT_IN_FONTS.find((f) => f.id === settings.fontFamily) ?? BUILT_IN_FONTS[0];
    const fontStack = settings.customFontName
      ? `'${CUSTOM_FONT_FACE_NAME}', ${builtInFont.stack}`
      : builtInFont.stack;
    root.style.setProperty('--app-font-family', fontStack);
    const weightMap = { regular: '400', medium: '500', semibold: '600' };
    root.style.setProperty('--app-font-weight', weightMap[settings.fontWeight]);
    root.style.setProperty('--app-font-scale', String(settings.fontScale));

    // Refresh-rate tuned transition speed multiplier
    const speedMult =
      settings.reduceAnimation
        ? '0.01'
        : settings.refreshRate === 120
          ? '0.88'
          : settings.refreshRate === 90
            ? '0.94'
            : '1';
    root.style.setProperty('--motion-scale', speedMult);
  }, [effectiveTheme, settings, paletteTokens]);

  const haptic = useCallback(
    (kind: 'tap' | 'toggle' | 'heavy' = 'tap') => {
      triggerHapticFeedback(settings.hapticFeedback, kind);
    },
    [settings.hapticFeedback]
  );

  const updateSettings = useCallback(
    (patch: Partial<AppearanceSettings>) => {
      setSettings((prev) => sanitizeAppearanceSettings({ ...prev, ...patch }));
      triggerHapticFeedback(
        patch.hapticFeedback !== undefined ? patch.hapticFeedback : settings.hapticFeedback,
        'toggle'
      );
    },
    [settings.hapticFeedback]
  );

  const resetAppearance = useCallback(() => {
    setSettings({ ...DEFAULT_APPEARANCE_SETTINGS });
    setArtworkColorHex(null);
  }, []);

  const uploadCustomFont = useCallback(async (file: File): Promise<{ ok: boolean; error?: string }> => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['ttf', 'otf', 'woff', 'woff2'].includes(ext)) {
      return { ok: false, error: 'Please choose a .ttf, .otf, .woff, or .woff2 font file.' };
    }
    if (file.size > 5 * 1024 * 1024) {
      return { ok: false, error: 'Font file must be under 5 MB.' };
    }
    try {
      const buffer = await file.arrayBuffer();
      const face = new FontFace(CUSTOM_FONT_FACE_NAME, buffer);
      await face.load();
      document.fonts.add(face);
      const cleanName = file.name.replace(/\.[^.]+$/, '');
      setSettings((prev) => ({ ...prev, customFontName: cleanName }));
      return { ok: true };
    } catch {
      return { ok: false, error: 'Could not load that font file in this browser.' };
    }
  }, []);

  const clearCustomFont = useCallback(() => {
    setSettings((prev) => ({ ...prev, customFontName: null }));
  }, []);

  // Extract average vibrant color from cover art safely (falls back cleanly on CORS-restricted hosts)
  const extractColorFromImageUrl = useCallback((imageUrl: string | null) => {
    if (!imageUrl) {
      setArtworkColorHex(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const lum = (data[i] + data[i + 1] + data[i + 2]) / 3;
          if (lum > 24 && lum < 235) {
            r += data[i];
            g += data[i + 1];
            b += data[i + 2];
            count += 1;
          }
        }
        if (count > 0) {
          const toHex = (n: number) => Math.round(n / count).toString(16).padStart(2, '0');
          setArtworkColorHex(`#${toHex(r)}${toHex(g)}${toHex(b)}`);
        }
      } catch {
        // Cross-origin image without CORS headers: keep user's chosen accent swatch cleanly
      }
    };
    img.src = imageUrl;
  }, []);

  const openAppearanceStudio = useCallback((tab: 'appearance' | 'motion' = 'appearance') => {
    setStudioInitialTab(tab);
    setStudioOpen(true);
  }, []);

  return (
    <AppearanceContext.Provider
      value={{
        settings,
        effectiveTheme,
        activeAccentHex: paletteTokens.accentHex,
        artworkColorHex,
        setArtworkColorHex,
        extractColorFromImageUrl,
        updateSettings,
        resetAppearance,
        uploadCustomFont,
        clearCustomFont,
        haptic,
        studioOpen,
        setStudioOpen,
        studioInitialTab,
        openAppearanceStudio,
      }}
    >
      {children}
    </AppearanceContext.Provider>
  );
}

export function useAppearance(): AppearanceContextValue {
  const ctx = useContext(AppearanceContext);
  if (!ctx) throw new Error('useAppearance must be used inside AppearanceProvider');
  return ctx;
}
