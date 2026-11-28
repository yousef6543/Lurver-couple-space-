import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Film,
  Image as ImageIcon,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useWallpaper } from '../context/WallpaperContext';
import { useSpace } from '../context/SpaceContext';
import type { ResolvedWallpaper } from '../utils/wallpaperLogic';

type FilterTab = 'all' | 'live' | 'classic' | 'custom';

function WallpaperThumbnail({
  item,
  isSelected,
}: {
  item: ResolvedWallpaper;
  isSelected: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (hovered || isSelected) {
      vid.play().catch(() => {
        // Ignore autoplay promise rejection
      });
    } else {
      vid.pause();
    }
  }, [hovered, isSelected]);

  if (item.kind === 'preset-css') {
    if (item.presetVariant === 'auto') {
      return (
        <div className="relative w-full h-full overflow-hidden flex">
          <div className="w-1/2 h-full space-bg-strawberry !static" />
          <div className="w-1/2 h-full space-bg-botanical !static" />
        </div>
      );
    }
    return (
      <div
        className={`w-full h-full !static ${
          item.presetVariant === 'strawberry' ? 'space-bg-strawberry' : 'space-bg-botanical'
        }`}
      />
    );
  }

  if (item.kind === 'video' && item.src) {
    return (
      <div
        className="w-full h-full relative"
        style={{ background: item.accentPreview || '#0f172a' }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <video
          ref={videoRef}
          src={item.src}
          muted
          loop
          playsInline
          preload="metadata"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  if (item.kind === 'image' && item.src) {
    return (
      <img
        src={item.src}
        alt={item.name}
        className="w-full h-full object-cover"
      />
    );
  }

  return (
    <div
      className="w-full h-full grid place-items-center text-xs font-bold text-white/80"
      style={{ background: item.accentPreview || '#1f2937' }}
    >
      Preview unavailable
    </div>
  );
}

export function WallpaperPickerModal() {
  const {
    catalog,
    activeWallpaper,
    prefs,
    pickerOpen,
    setPickerOpen,
    selectWallpaper,
    updatePrefs,
    resetWallpaperDefaults,
    uploadWallpaperFile,
    deleteCustomWallpaper,
    uploading,
    uploadError,
    clearUploadError,
  } = useWallpaper();
  const { theme, setThemeMode, showToast } = useSpace();

  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPickerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pickerOpen, setPickerOpen]);

  const counts = useMemo(() => {
    const live = catalog.filter((w) => w.category === 'live').length;
    const classic = catalog.filter((w) => w.category === 'classic').length;
    const custom = catalog.filter((w) => w.category === 'custom').length;
    return { all: catalog.length, live, classic, custom };
  }, [catalog]);

  const visibleItems = useMemo(() => {
    if (activeTab === 'all') return catalog;
    return catalog.filter((w) => w.category === activeTab);
  }, [catalog, activeTab]);

  if (!pickerOpen) return null;

  const handleFileSelected = async (file: File | null | undefined) => {
    if (!file) return;
    const res = await uploadWallpaperFile(file);
    if (res.ok) {
      setActiveTab('custom');
      showToast('Custom wallpaper applied');
    }
  };

  const handleInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    await handleFileSelected(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    await handleFileSelected(file);
  };

  const handleSelectCard = (item: ResolvedWallpaper) => {
    selectWallpaper(item.id);
    clearUploadError();
    showToast(`Wallpaper set to ${item.name}`);
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={() => setPickerOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Background Wallpaper Studio"
        data-testid="wallpaper-picker-modal"
        className="surface-card w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          className="px-5 sm:px-6 py-4 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--line)' }}
        >
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-extrabold flex items-center gap-2">
              <ImageIcon className="w-5 h-5 shrink-0" style={{ color: 'var(--acc)' }} />
              <span>Background Wallpaper</span>
            </h2>
            <p className="text-xs sm:text-sm mt-0.5 truncate" style={{ color: 'var(--mut)' }}>
              Active: <strong style={{ color: 'var(--ink)' }}>{activeWallpaper.name}</strong> · Saved privately for your account
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className="hidden sm:inline-flex items-center p-1 rounded-full border"
              style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
              role="group"
              aria-label="Glass card style"
            >
              <button
                type="button"
                onClick={() => setThemeMode('light')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold transition-colors"
                style={{
                  background: theme === 'light' ? 'var(--acc)' : 'transparent',
                  color: theme === 'light' ? 'var(--acc-ink)' : 'var(--mut)',
                }}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Light glass</span>
              </button>
              <button
                type="button"
                onClick={() => setThemeMode('dark')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold transition-colors"
                style={{
                  background: theme === 'dark' ? 'var(--acc)' : 'transparent',
                  color: theme === 'dark' ? 'var(--acc-ink)' : 'var(--mut)',
                }}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Dark glass</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              aria-label="Close wallpaper picker"
              className="w-9 h-9 rounded-full grid place-items-center shrink-0"
              style={{ background: 'var(--hero)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
          {/* Upload Dropzone + Action */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => void handleDrop(e)}
            className="p-3.5 sm:p-4 rounded-2xl border-2 border-dashed flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 transition-colors"
            style={{
              background: dragOver ? 'var(--soft)' : 'var(--hero)',
              borderColor: dragOver ? 'var(--acc)' : 'var(--line)',
            }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-10 h-10 rounded-xl grid place-items-center shrink-0"
                style={{ background: 'var(--soft)', color: 'var(--acc)' }}
              >
                <Upload className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-extrabold">Upload your own wallpaper</p>
                <p className="text-xs" style={{ color: 'var(--mut)' }}>
                  Drop or browse a photo (JPG, PNG, WebP, GIF) or live video (MP4, WebM)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-extrabold disabled:opacity-60"
                style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
              >
                <Upload className="w-4 h-4" />
                <span>{uploading ? 'Saving…' : 'Choose Photo / Video'}</span>
              </button>
              <input
                ref={fileInputRef}
                data-testid="wallpaper-upload-input"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime"
                className="sr-only"
                aria-label="Upload custom wallpaper photo or video"
                onChange={(e) => void handleInputChange(e)}
              />
            </div>
          </div>

          {uploadError && (
            <div
              role="alert"
              data-testid="wallpaper-upload-error"
              className="px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold border flex items-center justify-between gap-2"
              style={{
                background: 'rgba(225, 29, 72, 0.14)',
                borderColor: 'rgba(225, 29, 72, 0.38)',
                color: 'var(--ink)',
              }}
            >
              <span>{uploadError}</span>
              <button
                type="button"
                onClick={clearUploadError}
                aria-label="Dismiss upload error"
                className="p-1 rounded-full hover:bg-black/10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Category Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Wallpaper categories">
              {(
                [
                  { id: 'all', label: `All (${counts.all})` },
                  { id: 'live', label: `Live 4K (${counts.live})` },
                  { id: 'classic', label: `Classic (${counts.classic})` },
                  { id: 'custom', label: `My Uploads (${counts.custom})` },
                ] as { id: FilterTab; label: string }[]
              ).map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(tab.id)}
                    className="px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition-colors"
                    style={{
                      background: selected ? 'var(--acc)' : 'var(--hero)',
                      color: selected ? 'var(--acc-ink)' : 'var(--ink)',
                      borderColor: selected ? 'transparent' : 'var(--line)',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Mobile glass mode toggle */}
            <button
              type="button"
              onClick={() => setThemeMode(theme === 'dark' ? 'light' : 'dark')}
              className="sm:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border"
              style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'Light glass' : 'Dark glass'}</span>
            </button>
          </div>

          {/* Wallpaper Cards Grid */}
          {visibleItems.length === 0 ? (
            <div
              className="py-12 px-4 rounded-2xl border text-center space-y-2"
              style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
            >
              <Sparkles className="w-7 h-7 mx-auto opacity-75" style={{ color: 'var(--acc)' }} />
              <p className="text-sm font-extrabold">No custom wallpapers uploaded yet</p>
              <p className="text-xs max-w-sm mx-auto" style={{ color: 'var(--mut)' }}>
                Upload any favorite photo, anime loop, or aesthetic video from your device above and it will stay saved for your account.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {visibleItems.map((item) => {
                const isSelected = activeWallpaper.id === item.id;
                return (
                  <div
                    key={item.id}
                    className="group relative rounded-2xl overflow-hidden border transition-all"
                    style={{
                      background: 'var(--wall)',
                      borderColor: isSelected ? 'var(--acc)' : 'var(--line)',
                      boxShadow: isSelected ? '0 0 0 2px var(--acc)' : undefined,
                    }}
                  >
                    <button
                      type="button"
                      data-testid={`wallpaper-card-${item.id}`}
                      onClick={() => handleSelectCard(item)}
                      className="w-full text-left block focus:outline-none"
                    >
                      <div className="relative aspect-[16/10] w-full overflow-hidden">
                        <WallpaperThumbnail item={item} isSelected={isSelected} />

                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent pointer-events-none" />

                        {/* Top-left media badge */}
                        <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-black/55 text-white border border-white/25 backdrop-blur-xs">
                          {item.kind === 'video' ? (
                            <>
                              <Film className="w-3 h-3" />
                              <span>Live</span>
                            </>
                          ) : (
                            <span>{item.tag}</span>
                          )}
                        </span>

                        {/* Active checkmark */}
                        {isSelected && (
                          <span
                            className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold shadow"
                            style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                          >
                            <Check className="w-3 h-3" />
                            <span>Active</span>
                          </span>
                        )}

                        {/* Bottom caption inside preview */}
                        <div className="absolute inset-x-3 bottom-2.5 text-white [text-shadow:0_1px_8px_rgba(0,0,0,0.6)]">
                          <p className="text-sm font-extrabold leading-tight truncate">{item.name}</p>
                          <p className="text-[11px] text-white/85 truncate mt-0.5">{item.subtitle}</p>
                        </div>
                      </div>
                    </button>

                    {/* Delete button for custom uploaded wallpapers */}
                    {item.isCustom && (
                      <button
                        type="button"
                        data-testid={`delete-wallpaper-${item.id}`}
                        aria-label={`Delete custom wallpaper ${item.name}`}
                        title="Remove uploaded wallpaper"
                        onClick={() => {
                          void deleteCustomWallpaper(item.id);
                          showToast(`Removed ${item.name}`);
                        }}
                        className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full grid place-items-center bg-black/65 hover:bg-[#e11d48] text-white border border-white/25 transition-colors z-10"
                        style={isSelected ? { right: '4.5rem' } : undefined}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom Visual Fine-Tuning Controls */}
        <div
          className="px-5 sm:px-6 py-3.5 border-t flex flex-wrap items-center justify-between gap-4 shrink-0"
          style={{ borderColor: 'var(--line)', background: 'var(--hero)' }}
        >
          <div className="flex flex-wrap items-center gap-4 sm:gap-6 flex-1 min-w-[240px]">
            <label className="flex items-center gap-2.5 text-xs font-bold min-w-[155px]">
              <span className="whitespace-nowrap" style={{ color: 'var(--mut)' }}>
                Dim ({prefs.dimPercent}%)
              </span>
              <input
                type="range"
                min={0}
                max={70}
                step={2}
                value={prefs.dimPercent}
                aria-label="Background dim level"
                onChange={(e) => updatePrefs({ dimPercent: Number(e.target.value) })}
                className="w-24 sm:w-28 accent-[var(--acc)]"
              />
            </label>

            <label className="flex items-center gap-2.5 text-xs font-bold min-w-[150px]">
              <span className="whitespace-nowrap" style={{ color: 'var(--mut)' }}>
                Blur ({prefs.blurPx}px)
              </span>
              <input
                type="range"
                min={0}
                max={16}
                step={1}
                value={prefs.blurPx}
                aria-label="Background blur level"
                onChange={(e) => updatePrefs({ blurPx: Number(e.target.value) })}
                className="w-24 sm:w-28 accent-[var(--acc)]"
              />
            </label>
          </div>

          <div className="flex items-center gap-2">
            {activeWallpaper.kind === 'video' && (
              <button
                type="button"
                data-testid="wallpaper-toggle-motion-btn"
                onClick={() => updatePrefs({ pauseVideo: !prefs.pauseVideo })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border"
                style={{ background: 'var(--wall)', borderColor: 'var(--line)' }}
              >
                {prefs.pauseVideo ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span>{prefs.pauseVideo ? 'Play motion' : 'Pause motion'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                resetWallpaperDefaults();
                showToast('Wallpaper reset to default');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border"
              style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
