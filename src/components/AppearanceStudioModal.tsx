import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Sliders,
  Sparkles,
  Sun,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { useAppearance } from '../context/AppearanceContext';
import { useSpace } from '../context/SpaceContext';
import {
  ACCENT_SWATCHES,
  BUILT_IN_FONTS,
  DOCK_ANIMATION_OPTIONS,
  DOCK_LENS_OPTIONS,
  GLASS_STYLES,
  PAGE_TRANSITION_OPTIONS,
  PALETTE_STYLES,
  PLAYER_OPENING_OPTIONS,
  type DockAnimationStyle,
  type DockLensStyle,
  type GlassStyle,
  type PageTransitionStyle,
  type PlayerOpeningStyle,
  type RefreshRateOption,
  type ThemeMode,
} from '../utils/appearanceLogic';

type SubPickerType =
  | null
  | 'glass_style'
  | 'dock_anim'
  | 'dock_lens'
  | 'page_transition'
  | 'player_opening'
  | 'fonts';

function ToggleSwitch({
  checked,
  onChange,
  label,
  testId,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      onClick={() => onChange(!checked)}
      className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors border"
      style={{
        background: checked ? 'var(--acc)' : 'var(--wall)',
        borderColor: checked ? 'var(--acc)' : 'var(--line)',
      }}
    >
      <span
        className="inline-block h-5 w-5 rounded-full transition-transform shadow-sm"
        style={{
          background: checked ? 'var(--acc-ink)' : 'var(--mut)',
          transform: checked ? 'translateX(22px)' : 'translateX(3px)',
        }}
      />
    </button>
  );
}

export function AppearanceStudioModal() {
  const {
    settings,
    updateSettings,
    resetAppearance,
    uploadCustomFont,
    clearCustomFont,
    studioOpen,
    setStudioOpen,
    studioInitialTab,
  } = useAppearance();
  const { showToast } = useSpace();

  const [activeTab, setActiveTab] = useState<'appearance' | 'motion'>(studioInitialTab);
  const [subPicker, setSubPicker] = useState<SubPickerType>(null);
  const [fontError, setFontError] = useState<string | null>(null);
  const fontInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (studioOpen) {
      setActiveTab(studioInitialTab);
      setSubPicker(null);
      setFontError(null);
    }
  }, [studioOpen, studioInitialTab]);

  if (!studioOpen) return null;

  const glassLabel = GLASS_STYLES.find((g) => g.id === settings.glassStyle)?.label || 'Frosted';
  const dockAnimLabel =
    DOCK_ANIMATION_OPTIONS.find((d) => d.id === settings.dockAnimation)?.label || 'Minimize';
  const dockLensLabel =
    DOCK_LENS_OPTIONS.find((d) => d.id === settings.dockLens)?.label || 'Stretch';
  const pageTransLabel =
    PAGE_TRANSITION_OPTIONS.find((p) => p.id === settings.pageTransition)?.label || 'Fade through';
  const playerOpenLabel =
    PLAYER_OPENING_OPTIONS.find((p) => p.id === settings.playerOpening)?.label || 'Spring';
  const activeFontLabel =
    settings.customFontName ||
    BUILT_IN_FONTS.find((f) => f.id === settings.fontFamily)?.label ||
    'Figtree';

  const handleFontUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFontError(null);
    const res = await uploadCustomFont(file);
    if (res.ok) {
      showToast(`Loaded custom font “${file.name}”`);
    } else {
      setFontError(res.error || 'Could not load font.');
    }
  };

  const renderRadioPicker = <T extends string>(
    title: string,
    options: Array<{ id: T; label: string; description: string }>,
    current: T,
    onSelect: (val: T) => void,
    testIdPrefix: string
  ) => (
    <div
      className="fixed inset-0 z-[70] bg-black/70 flex items-end sm:items-center justify-center p-3 sm:p-4"
      onClick={() => setSubPicker(null)}
    >
      <div
        data-testid={`${testIdPrefix}-sheet`}
        className="glass-popover player-opening-sheet w-full max-w-md rounded-[28px] p-5 space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full mx-auto opacity-30" style={{ background: 'var(--ink)' }} />
        <div className="flex items-center justify-between gap-2 pt-1">
          <h3 className="text-lg font-extrabold">{title}</h3>
          <button
            type="button"
            onClick={() => setSubPicker(null)}
            aria-label={`Close ${title}`}
            className="w-8 h-8 rounded-full grid place-items-center border"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2 max-h-[65vh] overflow-y-auto pr-0.5">
          {options.map((opt) => {
            const selected = opt.id === current;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`${testIdPrefix}-opt-${opt.id}`}
                onClick={() => {
                  onSelect(opt.id);
                  setSubPicker(null);
                }}
                className="w-full text-left px-4 py-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-colors"
                style={{
                  background: selected ? 'var(--soft)' : 'var(--hero)',
                  borderColor: selected ? 'var(--acc)' : 'var(--line)',
                }}
              >
                <div className="min-w-0">
                  <p className="text-sm font-extrabold" style={{ color: selected ? 'var(--acc)' : 'var(--ink)' }}>
                    {opt.label}
                  </p>
                  <p className="text-xs mt-0.5 leading-snug" style={{ color: 'var(--mut)' }}>
                    {opt.description}
                  </p>
                </div>
                <span
                  className="w-6 h-6 rounded-full grid place-items-center shrink-0 border-2"
                  style={{
                    background: selected ? 'var(--acc)' : 'transparent',
                    borderColor: selected ? 'var(--acc)' : 'var(--mut)',
                    color: 'var(--acc-ink)',
                  }}
                >
                  {selected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/70 flex items-center justify-center p-3 sm:p-5"
      onClick={() => setStudioOpen(false)}
    >
      <div
        data-testid="appearance-studio-modal"
        className="glass-popover player-opening-sheet w-full max-w-2xl max-h-[90vh] rounded-[30px] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          className="px-5 sm:px-6 pt-5 pb-4 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--line)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl grid place-items-center shrink-0"
              style={{ background: 'var(--soft)', color: 'var(--acc)' }}
            >
              <Palette className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-extrabold truncate">Appearance &amp; Motion</h2>
              <p className="text-xs truncate" style={{ color: 'var(--mut)' }}>
                Theme, pure black, palette, liquid glass, fonts, dock &amp; feel
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                resetAppearance();
                showToast('Appearance reset to defaults');
              }}
              aria-label="Reset appearance defaults"
              title="Reset appearance defaults"
              className="w-9 h-9 rounded-full grid place-items-center border"
              style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--mut)' }}
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="appearance-close-btn"
              onClick={() => setStudioOpen(false)}
              aria-label="Close Appearance Studio"
              className="w-9 h-9 rounded-full grid place-items-center border"
              style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Studio Sub-Tabs */}
        <div className="px-5 sm:px-6 pt-3 pb-2 shrink-0">
          <div
            className="grid grid-cols-2 p-1 rounded-2xl border gap-1"
            style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
          >
            <button
              type="button"
              data-testid="appearance-tab-appearance"
              onClick={() => setActiveTab('appearance')}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-colors"
              style={{
                background: activeTab === 'appearance' ? 'var(--soft)' : 'transparent',
                color: activeTab === 'appearance' ? 'var(--acc)' : 'var(--mut)',
              }}
            >
              <Sparkles className="w-4 h-4" />
              <span>Appearance &amp; Glass</span>
            </button>
            <button
              type="button"
              data-testid="appearance-tab-motion"
              onClick={() => setActiveTab('motion')}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-colors"
              style={{
                background: activeTab === 'motion' ? 'var(--soft)' : 'transparent',
                color: activeTab === 'motion' ? 'var(--acc)' : 'var(--mut)',
              }}
            >
              <Sliders className="w-4 h-4" />
              <span>Motion, Dock &amp; Feel</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-3 pb-6 space-y-5">
          {activeTab === 'appearance' ? (
            <>
              {/* THEME SECTION */}
              <section className="space-y-2.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider px-1" style={{ color: 'var(--acc)' }}>
                  Theme
                </p>
                <div
                  className="rounded-3xl border p-4 space-y-4"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                >
                  {/* System / Light / Dark segmented control */}
                  <div
                    className="grid grid-cols-3 p-1 rounded-2xl border gap-1"
                    style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                  >
                    {(
                      [
                        { id: 'system', label: 'System', icon: Monitor },
                        { id: 'light', label: 'Light', icon: Sun },
                        { id: 'dark', label: 'Dark', icon: Moon },
                      ] as Array<{ id: ThemeMode; label: string; icon: React.ComponentType<{ className?: string }> }>
                    ).map(({ id, label, icon: Icon }) => {
                      const active = settings.themeMode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          data-testid={`theme-mode-${id}`}
                          onClick={() => updateSettings({ themeMode: id })}
                          className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-colors"
                          style={{
                            background: active ? 'var(--acc)' : 'transparent',
                            color: active ? 'var(--acc-ink)' : 'var(--ink)',
                          }}
                        >
                          <Icon className="w-4 h-4" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Pure Black OLED */}
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <div>
                      <p className="text-sm font-bold">Pure black</p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        Dark mode uses pure black. Cards stay dark gray.
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={settings.pureBlack}
                      onChange={(next) => updateSettings({ pureBlack: next })}
                      label="Pure black OLED dark mode"
                      testId="toggle-pure-black"
                    />
                  </div>

                  {/* Fonts & readability */}
                  <button
                    type="button"
                    data-testid="open-fonts-picker"
                    onClick={() => setSubPicker('fonts')}
                    className="w-full flex items-center justify-between gap-3 pt-3 border-t text-left"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Type className="w-4 h-4 shrink-0" style={{ color: 'var(--acc)' }} />
                      <div className="min-w-0">
                        <p className="text-sm font-bold">Fonts &amp; readability</p>
                        <p className="text-xs truncate" style={{ color: 'var(--mut)' }}>
                          {activeFontLabel} · {settings.fontWeight} · {Math.round(settings.fontScale * 100)}%
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--mut)' }} />
                  </button>
                </div>
              </section>

              {/* COLOR SECTION */}
              <section className="space-y-2.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider px-1" style={{ color: 'var(--acc)' }}>
                  Color
                </p>
                <div
                  className="rounded-3xl border p-4 space-y-4"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold">Color from artwork</p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        Tint the app with the song currently playing
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={settings.colorFromArtwork}
                      onChange={(next) => updateSettings({ colorFromArtwork: next })}
                      label="Color from artwork"
                      testId="toggle-color-artwork"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--line)' }}>
                    <div>
                      <p className="text-sm font-bold">Mini player takes the cover&apos;s colour</p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        Match the docked bar accent to active album art
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={settings.miniPlayerTakesCoverColor}
                      onChange={(next) => updateSettings({ miniPlayerTakesCoverColor: next })}
                      label="Mini player takes cover colour"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--line)' }}>
                    <div>
                      <p className="text-sm font-bold">Artist pages take the photo&apos;s colour</p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        Blend discovery &amp; artist headers with cover tones
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={settings.artistPagesTakePhotoColor}
                      onChange={(next) => updateSettings({ artistPagesTakePhotoColor: next })}
                      label="Artist pages take photo colour"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--line)' }}>
                    <div>
                      <p className="text-sm font-bold">Material You</p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        Use adaptive wallpaper colors when nothing is playing
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={settings.materialYou}
                      onChange={(next) => updateSettings({ materialYou: next })}
                      label="Material You wallpaper colors"
                    />
                  </div>

                  {/* 10 Accent Color Swatches */}
                  <div className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--line)' }}>
                    <p className="text-sm font-bold">Accent color</p>
                    <div className="grid grid-cols-5 sm:grid-cols-10 gap-2.5">
                      {ACCENT_SWATCHES.map((sw) => {
                        const selected = settings.accentId === sw.id;
                        return (
                          <button
                            key={sw.id}
                            type="button"
                            data-testid={`accent-swatch-${sw.id}`}
                            onClick={() => updateSettings({ accentId: sw.id, materialYou: false })}
                            aria-label={`Accent color ${sw.name}`}
                            title={sw.name}
                            className="w-9 h-9 rounded-full mx-auto grid place-items-center transition-transform hover:scale-110"
                            style={{
                              background: sw.hex,
                              boxShadow: selected ? '0 0 0 2px var(--card-solid), 0 0 0 4px var(--ink)' : 'none',
                            }}
                          >
                            {selected && <Check className="w-4 h-4 text-white stroke-[3]" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 9 Palette Styles */}
                  <div className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--line)' }}>
                    <p className="text-sm font-bold">Palette style</p>
                    <div className="flex flex-wrap gap-2">
                      {PALETTE_STYLES.map((p) => {
                        const active = settings.paletteStyle === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            data-testid={`palette-style-${p.id}`}
                            onClick={() => updateSettings({ paletteStyle: p.id })}
                            title={p.description}
                            className="px-3.5 py-2 rounded-2xl text-xs font-extrabold border transition-colors"
                            style={{
                              background: active ? 'var(--acc)' : 'var(--wall)',
                              color: active ? 'var(--acc-ink)' : 'var(--ink)',
                              borderColor: active ? 'var(--acc)' : 'var(--line)',
                            }}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>

              {/* GLASS SECTION */}
              <section className="space-y-2.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider px-1" style={{ color: 'var(--acc)' }}>
                  Glass
                </p>
                <div
                  className="rounded-3xl border p-4 space-y-4"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold">Liquid Glass</p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        Apply glass refraction and specular edges across cards
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={settings.liquidGlass}
                      onChange={(next) => updateSettings({ liquidGlass: next })}
                      label="Liquid Glass"
                      testId="toggle-liquid-glass"
                    />
                  </div>

                  <button
                    type="button"
                    data-testid="open-glass-style-picker"
                    onClick={() => setSubPicker('glass_style')}
                    className="w-full flex items-center justify-between gap-3 pt-3 border-t text-left"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    <div>
                      <p className="text-sm font-bold">Glass style</p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        {glassLabel}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--mut)' }} />
                  </button>

                  <div className="flex items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--line)' }}>
                    <div>
                      <p className="text-sm font-bold">Frosted top edge</p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        Soft blur where scrollable content meets the top edge
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={settings.frostedTopEdge}
                      onChange={(next) => updateSettings({ frostedTopEdge: next })}
                      label="Frosted top edge"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--line)' }}>
                    <div>
                      <p className="text-sm font-bold">Reduce dynamic blur</p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        Use clean solid fills instead of glass blur across the app
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={settings.reduceDynamicBlur}
                      onChange={(next) => updateSettings({ reduceDynamicBlur: next })}
                      label="Reduce dynamic blur"
                      testId="toggle-reduce-blur"
                    />
                  </div>
                </div>
              </section>
            </>
          ) : (
            <>
              {/* DOCK SECTION */}
              <section className="space-y-2.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider px-1" style={{ color: 'var(--acc)' }}>
                  Dock
                </p>
                <div
                  className="rounded-3xl border p-4 space-y-4"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                >
                  <button
                    type="button"
                    data-testid="open-dock-anim-picker"
                    onClick={() => setSubPicker('dock_anim')}
                    className="w-full flex items-center justify-between gap-3 text-left"
                  >
                    <div>
                      <p className="text-sm font-bold">Dock animation</p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        {dockAnimLabel}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--mut)' }} />
                  </button>

                  <button
                    type="button"
                    data-testid="open-dock-lens-picker"
                    onClick={() => setSubPicker('dock_lens')}
                    className="w-full flex items-center justify-between gap-3 pt-3 border-t text-left"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    <div>
                      <p className="text-sm font-bold">Dock lens</p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        {dockLensLabel}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--mut)' }} />
                  </button>
                </div>
              </section>

              {/* PAGES AND PLAYER */}
              <section className="space-y-2.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider px-1" style={{ color: 'var(--acc)' }}>
                  Pages and Player
                </p>
                <div
                  className="rounded-3xl border p-4 space-y-4"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold">Opening animation</p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        Subtle motion reveal when entering screens
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={settings.openingAnimation}
                      onChange={(next) => updateSettings({ openingAnimation: next })}
                      label="Opening animation"
                    />
                  </div>

                  <button
                    type="button"
                    data-testid="open-page-transition-picker"
                    onClick={() => setSubPicker('page_transition')}
                    className="w-full flex items-center justify-between gap-3 pt-3 border-t text-left"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    <div>
                      <p className="text-sm font-bold">Page transitions</p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        {pageTransLabel}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--mut)' }} />
                  </button>

                  <button
                    type="button"
                    data-testid="open-player-opening-picker"
                    onClick={() => setSubPicker('player_opening')}
                    className="w-full flex items-center justify-between gap-3 pt-3 border-t text-left"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    <div>
                      <p className="text-sm font-bold">Player opening</p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        {playerOpenLabel}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--mut)' }} />
                  </button>
                </div>
              </section>

              {/* FEEL */}
              <section className="space-y-2.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider px-1" style={{ color: 'var(--acc)' }}>
                  Feel
                </p>
                <div
                  className="rounded-3xl border p-4 space-y-2.5"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold">Haptic feedback</span>
                    <span className="text-xs font-extrabold tabular-nums" style={{ color: 'var(--acc)' }}>
                      {settings.hapticFeedback}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={10}
                    value={settings.hapticFeedback}
                    data-testid="haptic-feedback-slider"
                    onChange={(e) => updateSettings({ hapticFeedback: Number(e.target.value) })}
                    aria-label="Haptic feedback strength"
                    className="w-full accent-[var(--acc)]"
                  />
                  <p className="text-xs" style={{ color: 'var(--mut)' }}>
                    Tactile tap feedback on switches, transport controls, and remix sliders on supported devices.
                  </p>
                </div>
              </section>

              {/* SMOOTHNESS */}
              <section className="space-y-2.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider px-1" style={{ color: 'var(--acc)' }}>
                  Smoothness
                </p>
                <div
                  className="rounded-3xl border p-4 space-y-4"
                  style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold">High performance mode</p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        Prioritize responsive frame pacing on transitions and audio meters
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={settings.highPerformanceMode}
                      onChange={(next) => updateSettings({ highPerformanceMode: next })}
                      label="High performance mode"
                    />
                  </div>

                  <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--line)' }}>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold">Refresh rate</span>
                      <span className="text-xs font-semibold" style={{ color: 'var(--mut)' }}>
                        Motion pacing target
                      </span>
                    </div>
                    <div
                      className="grid grid-cols-3 p-1 rounded-2xl border gap-1"
                      style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
                    >
                      {([60, 90, 120] as RefreshRateOption[]).map((hz) => {
                        const active = settings.refreshRate === hz;
                        return (
                          <button
                            key={hz}
                            type="button"
                            data-testid={`refresh-rate-${hz}`}
                            onClick={() => updateSettings({ refreshRate: hz })}
                            className="py-2 rounded-xl text-xs font-extrabold tabular-nums transition-colors"
                            style={{
                              background: active ? 'var(--acc)' : 'transparent',
                              color: active ? 'var(--acc-ink)' : 'var(--ink)',
                            }}
                          >
                            {hz} Hz
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--line)' }}>
                    <div>
                      <p className="text-sm font-bold">Reduce animation</p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        Freezes decorative motion and simplifies page, player, and lyric transitions
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={settings.reduceAnimation}
                      onChange={(next) => updateSettings({ reduceAnimation: next })}
                      label="Reduce animation"
                      testId="toggle-reduce-animation"
                    />
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      </div>

      {/* Sub-pickers */}
      {subPicker === 'glass_style' &&
        renderRadioPicker<GlassStyle>(
          'Glass style',
          GLASS_STYLES,
          settings.glassStyle,
          (val) => updateSettings({ glassStyle: val }),
          'glass-style'
        )}

      {subPicker === 'dock_anim' &&
        renderRadioPicker<DockAnimationStyle>(
          'Dock animation',
          DOCK_ANIMATION_OPTIONS,
          settings.dockAnimation,
          (val) => updateSettings({ dockAnimation: val }),
          'dock-anim'
        )}

      {subPicker === 'dock_lens' &&
        renderRadioPicker<DockLensStyle>(
          'Dock lens',
          DOCK_LENS_OPTIONS,
          settings.dockLens,
          (val) => updateSettings({ dockLens: val }),
          'dock-lens'
        )}

      {subPicker === 'page_transition' &&
        renderRadioPicker<PageTransitionStyle>(
          'Page transitions',
          PAGE_TRANSITION_OPTIONS,
          settings.pageTransition,
          (val) => updateSettings({ pageTransition: val }),
          'page-trans'
        )}

      {subPicker === 'player_opening' &&
        renderRadioPicker<PlayerOpeningStyle>(
          'Player opening',
          PLAYER_OPENING_OPTIONS,
          settings.playerOpening,
          (val) => updateSettings({ playerOpening: val }),
          'player-open'
        )}

      {/* Fonts & Readability Sub-Sheet */}
      {subPicker === 'fonts' && (
        <div
          className="fixed inset-0 z-[70] bg-black/70 flex items-end sm:items-center justify-center p-3 sm:p-4"
          onClick={() => setSubPicker(null)}
        >
          <div
            data-testid="fonts-sheet"
            className="glass-popover player-opening-sheet w-full max-w-md rounded-[28px] p-5 space-y-4 max-h-[82vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold">Fonts &amp; readability</h3>
              <button
                type="button"
                onClick={() => setSubPicker(null)}
                aria-label="Close Fonts"
                className="w-8 h-8 rounded-full grid place-items-center border"
                style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Upload custom font */}
            <div
              className="p-3.5 rounded-2xl border space-y-2"
              style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--acc)' }}>
                    Custom font file
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--mut)' }}>
                    {settings.customFontName
                      ? `Active: ${settings.customFontName}`
                      : 'Upload .ttf, .otf, .woff, or .woff2'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {settings.customFontName && (
                    <button
                      type="button"
                      onClick={clearCustomFont}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-bold border"
                      style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => fontInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold"
                    style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import</span>
                  </button>
                </div>
              </div>
              <input
                ref={fontInputRef}
                type="file"
                accept=".ttf,.otf,.woff,.woff2"
                hidden
                onChange={handleFontUpload}
              />
              {fontError && <p className="text-xs font-bold text-[#e11d48]">{fontError}</p>}
            </div>

            {/* Built-in font families */}
            <div className="space-y-2">
              {BUILT_IN_FONTS.map((f) => {
                const selected = !settings.customFontName && settings.fontFamily === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    data-testid={`font-opt-${f.id}`}
                    onClick={() => updateSettings({ fontFamily: f.id, customFontName: null })}
                    className="w-full text-left px-4 py-3 rounded-2xl border flex items-center justify-between gap-3"
                    style={{
                      background: selected ? 'var(--soft)' : 'var(--hero)',
                      borderColor: selected ? 'var(--acc)' : 'var(--line)',
                      fontFamily: f.stack,
                    }}
                  >
                    <div>
                      <p className="text-sm font-bold">{f.label}</p>
                      <p className="text-xs" style={{ color: 'var(--mut)' }}>
                        {f.sample}
                      </p>
                    </div>
                    {selected && <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--acc)' }} />}
                  </button>
                );
              })}
            </div>

            {/* Text Weight & Scale */}
            <div className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--line)' }}>
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                  Text weight
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['regular', 'medium', 'semibold'] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => updateSettings({ fontWeight: w })}
                      className="py-2 rounded-xl text-xs font-bold capitalize border"
                      style={{
                        background: settings.fontWeight === w ? 'var(--acc)' : 'var(--hero)',
                        color: settings.fontWeight === w ? 'var(--acc-ink)' : 'var(--ink)',
                        borderColor: settings.fontWeight === w ? 'var(--acc)' : 'var(--line)',
                      }}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span style={{ color: 'var(--mut)' }}>Text scale</span>
                  <span className="tabular-nums" style={{ color: 'var(--acc)' }}>
                    {Math.round(settings.fontScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.9}
                  max={1.15}
                  step={0.05}
                  value={settings.fontScale}
                  onChange={(e) => updateSettings({ fontScale: Number(e.target.value) })}
                  aria-label="Text scale"
                  className="w-full accent-[var(--acc)]"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
