import React, { useEffect, useRef } from 'react';
import { useWallpaper } from '../context/WallpaperContext';

export function BackgroundWallpaper() {
  const { activeWallpaper, prefs } = useWallpaper();
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (prefs.pauseVideo) {
      vid.pause();
    } else {
      vid.play().catch(() => {
        // Autoplay might wait for user gesture in rare browsers
      });
    }
  }, [prefs.pauseVideo, activeWallpaper.src, activeWallpaper.kind]);

  const blurStyle: React.CSSProperties =
    prefs.blurPx > 0
      ? {
          filter: `blur(${prefs.blurPx}px)`,
          transform: 'scale(1.06)',
        }
      : {};

  const isPreset = activeWallpaper.kind === 'preset-css' || !activeWallpaper.src;

  if (isPreset) {
    const variantClass =
      activeWallpaper.presetVariant === 'strawberry'
        ? 'space-bg space-bg-strawberry'
        : activeWallpaper.presetVariant === 'botanical'
          ? 'space-bg space-bg-botanical'
          : 'space-bg';

    return (
      <div
        data-testid="background-wallpaper"
        data-wallpaper-id={activeWallpaper.id}
        data-wallpaper-kind="preset-css"
        aria-hidden="true"
        className="fixed inset-0 -z-10 overflow-hidden pointer-events-none"
      >
        <div className={variantClass} style={blurStyle} />
        {prefs.dimPercent > 14 && (
          <div
            className="absolute inset-0 transition-opacity duration-300"
            style={{ background: `rgba(0, 0, 0, ${(prefs.dimPercent - 14) / 100})` }}
          />
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="background-wallpaper"
      data-wallpaper-id={activeWallpaper.id}
      data-wallpaper-kind={activeWallpaper.kind}
      aria-hidden="true"
      className="fixed inset-0 -z-10 overflow-hidden pointer-events-none"
      style={{ background: activeWallpaper.accentPreview || '#0b0e14' }}
    >
      {activeWallpaper.kind === 'video' ? (
        <video
          ref={videoRef}
          key={activeWallpaper.src}
          data-testid="background-wallpaper-video"
          src={activeWallpaper.src}
          autoPlay={!prefs.pauseVideo}
          loop
          muted
          playsInline
          preload="auto"
          className="w-full h-full object-cover transition-[filter,transform] duration-300"
          style={blurStyle}
        />
      ) : (
        <img
          key={activeWallpaper.src}
          data-testid="background-wallpaper-image"
          src={activeWallpaper.src}
          alt=""
          className="w-full h-full object-cover transition-[filter,transform] duration-300"
          style={blurStyle}
        />
      )}

      {/* Subtle readability scrim + top header legibility vignette */}
      <div
        className="absolute inset-0 transition-colors duration-300"
        style={{
          background: `linear-gradient(to bottom, rgba(0, 0, 0, 0.34) 0%, rgba(0, 0, 0, 0.08) 24%, rgba(0, 0, 0, 0.04) 75%, rgba(0, 0, 0, 0.24) 100%), rgba(0, 0, 0, ${prefs.dimPercent / 100})`,
        }}
      />
    </div>
  );
}
