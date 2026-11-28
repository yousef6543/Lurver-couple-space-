import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  CustomWallpaperMeta,
  DEFAULT_WALLPAPER_ID,
  DEFAULT_WALLPAPER_PREFS,
  ResolvedWallpaper,
  WallpaperPreferences,
  buildWallpaperCatalog,
  getCustomWallpapersStorageKey,
  getWallpaperPrefsStorageKey,
  normalizeWallpaperPrefs,
  resolveActiveWallpaper,
  validateWallpaperUploadFile,
} from '../utils/wallpaperLogic';
import {
  deleteCustomWallpaperBlob,
  getCustomWallpaperBlob,
  saveCustomWallpaperBlob,
} from '../utils/wallpaperStorage';

interface WallpaperContextValue {
  catalog: ResolvedWallpaper[];
  customWallpapers: CustomWallpaperMeta[];
  activeWallpaper: ResolvedWallpaper;
  prefs: WallpaperPreferences;
  pickerOpen: boolean;
  setPickerOpen: (open: boolean) => void;
  selectWallpaper: (id: string) => void;
  updatePrefs: (patch: Partial<WallpaperPreferences>) => void;
  resetWallpaperDefaults: () => void;
  uploadWallpaperFile: (file: File) => Promise<{ ok: boolean; error?: string; id?: string }>;
  deleteCustomWallpaper: (id: string) => Promise<void>;
  uploading: boolean;
  uploadError: string | null;
  clearUploadError: () => void;
}

const WallpaperContext = createContext<WallpaperContextValue | null>(null);

function loadPrefsForUid(uid: string): WallpaperPreferences {
  try {
    const raw = localStorage.getItem(getWallpaperPrefsStorageKey(uid));
    if (!raw) return { ...DEFAULT_WALLPAPER_PREFS };
    return normalizeWallpaperPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_WALLPAPER_PREFS };
  }
}

function loadCustomMetasForUid(uid: string): CustomWallpaperMeta[] {
  try {
    const raw = localStorage.getItem(getCustomWallpapersStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomWallpaperMeta =>
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        (item.kind === 'image' || item.kind === 'video')
    );
  } catch {
    return [];
  }
}

export function WallpaperProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const scopeUid = user && !user.isGuest ? user.uid : 'guest';

  const [prefs, setPrefs] = useState<WallpaperPreferences>(() => loadPrefsForUid(scopeUid));
  const [customWallpapers, setCustomWallpapers] = useState<CustomWallpaperMeta[]>(() =>
    loadCustomMetasForUid(scopeUid)
  );
  const [customBlobUrls, setCustomBlobUrls] = useState<Record<string, string>>({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const blobUrlsRef = useRef<Record<string, string>>({});

  const revokeAllBlobUrls = useCallback(() => {
    for (const url of Object.values(blobUrlsRef.current)) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoke failure
      }
    }
    blobUrlsRef.current = {};
  }, []);

  // Reload per-account preferences and hydrate IndexedDB blobs whenever account UID changes
  useEffect(() => {
    let cancelled = false;

    const loadedPrefs = loadPrefsForUid(scopeUid);
    const loadedMetas = loadCustomMetasForUid(scopeUid);
    setPrefs(loadedPrefs);
    setCustomWallpapers(loadedMetas);
    setUploadError(null);

    revokeAllBlobUrls();
    setCustomBlobUrls({});

    if (loadedMetas.length === 0) {
      return;
    }

    (async () => {
      const hydrated: Record<string, string> = {};
      for (const meta of loadedMetas) {
        const blob = await getCustomWallpaperBlob(meta.id);
        if (cancelled) {
          for (const url of Object.values(hydrated)) {
            URL.revokeObjectURL(url);
          }
          return;
        }
        if (blob) {
          hydrated[meta.id] = URL.createObjectURL(blob);
        }
      }
      if (!cancelled) {
        blobUrlsRef.current = hydrated;
        setCustomBlobUrls(hydrated);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [scopeUid, revokeAllBlobUrls]);

  // Cleanup object URLs on provider unmount
  useEffect(() => {
    return () => {
      revokeAllBlobUrls();
    };
  }, [revokeAllBlobUrls]);

  const persistPrefs = useCallback(
    (next: WallpaperPreferences) => {
      try {
        localStorage.setItem(getWallpaperPrefsStorageKey(scopeUid), JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
    },
    [scopeUid]
  );

  const persistCustomMetas = useCallback(
    (next: CustomWallpaperMeta[]) => {
      try {
        localStorage.setItem(getCustomWallpapersStorageKey(scopeUid), JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
    },
    [scopeUid]
  );

  const updatePrefs = useCallback(
    (patch: Partial<WallpaperPreferences>) => {
      setPrefs((prev) => {
        const next = normalizeWallpaperPrefs({ ...prev, ...patch });
        persistPrefs(next);
        return next;
      });
    },
    [persistPrefs]
  );

  const selectWallpaper = useCallback(
    (id: string) => {
      updatePrefs({ selectedId: id, pauseVideo: false });
    },
    [updatePrefs]
  );

  const resetWallpaperDefaults = useCallback(() => {
    const next = { ...DEFAULT_WALLPAPER_PREFS };
    setPrefs(next);
    persistPrefs(next);
  }, [persistPrefs]);

  const uploadWallpaperFile = useCallback(
    async (file: File): Promise<{ ok: boolean; error?: string; id?: string }> => {
      setUploadError(null);
      const validation = validateWallpaperUploadFile({
        name: file.name,
        type: file.type,
        size: file.size,
      });

      if (!validation.ok || !validation.kind || !validation.cleanName) {
        const msg = validation.error || 'Could not upload this file.';
        setUploadError(msg);
        return { ok: false, error: msg };
      }

      setUploading(true);
      try {
        const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const stored = await saveCustomWallpaperBlob(id, file);
        const objectUrl = URL.createObjectURL(file);

        const meta: CustomWallpaperMeta = {
          id,
          name: validation.cleanName,
          kind: validation.kind,
          mimeType: file.type || (validation.kind === 'video' ? 'video/mp4' : 'image/jpeg'),
          sizeBytes: file.size,
          createdAt: new Date().toISOString(),
          ownerUid: scopeUid,
        };

        blobUrlsRef.current = { ...blobUrlsRef.current, [id]: objectUrl };
        setCustomBlobUrls((prev) => ({ ...prev, [id]: objectUrl }));

        setCustomWallpapers((prev) => {
          const next = [meta, ...prev];
          if (stored) {
            persistCustomMetas(next);
          }
          return next;
        });

        setPrefs((prev) => {
          const next = normalizeWallpaperPrefs({ ...prev, selectedId: id, pauseVideo: false });
          if (stored) {
            persistPrefs(next);
          }
          return next;
        });

        if (!stored) {
          setUploadError(
            'Wallpaper applied for this session, but browser storage is restricted so it may not persist after reload.'
          );
        }

        return { ok: true, id };
      } catch {
        const msg = 'Failed to save wallpaper file. Please try another photo or video.';
        setUploadError(msg);
        return { ok: false, error: msg };
      } finally {
        setUploading(false);
      }
    },
    [scopeUid, persistCustomMetas, persistPrefs]
  );

  const deleteCustomWallpaper = useCallback(
    async (id: string) => {
      const existingUrl = blobUrlsRef.current[id];
      if (existingUrl) {
        try {
          URL.revokeObjectURL(existingUrl);
        } catch {
          // Ignore revoke error
        }
        const nextMap = { ...blobUrlsRef.current };
        delete nextMap[id];
        blobUrlsRef.current = nextMap;
        setCustomBlobUrls(nextMap);
      }

      await deleteCustomWallpaperBlob(id);

      setCustomWallpapers((prev) => {
        const next = prev.filter((item) => item.id !== id);
        persistCustomMetas(next);
        return next;
      });

      setPrefs((prev) => {
        if (prev.selectedId !== id) return prev;
        const next = normalizeWallpaperPrefs({ ...prev, selectedId: DEFAULT_WALLPAPER_ID });
        persistPrefs(next);
        return next;
      });
    },
    [persistCustomMetas, persistPrefs]
  );

  const catalog = useMemo(
    () => buildWallpaperCatalog(customWallpapers, customBlobUrls),
    [customWallpapers, customBlobUrls]
  );

  const activeWallpaper = useMemo(
    () => resolveActiveWallpaper(prefs.selectedId, catalog),
    [prefs.selectedId, catalog]
  );

  const clearUploadError = useCallback(() => setUploadError(null), []);

  const value = useMemo<WallpaperContextValue>(
    () => ({
      catalog,
      customWallpapers,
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
    }),
    [
      catalog,
      customWallpapers,
      activeWallpaper,
      prefs,
      pickerOpen,
      selectWallpaper,
      updatePrefs,
      resetWallpaperDefaults,
      uploadWallpaperFile,
      deleteCustomWallpaper,
      uploading,
      uploadError,
      clearUploadError,
    ]
  );

  return <WallpaperContext.Provider value={value}>{children}</WallpaperContext.Provider>;
}

export function useWallpaper() {
  const ctx = useContext(WallpaperContext);
  if (!ctx) {
    throw new Error('useWallpaper must be used inside WallpaperProvider');
  }
  return ctx;
}
