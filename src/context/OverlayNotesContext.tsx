import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useSpace } from './SpaceContext';
import {
  OVERLAY_NOTE_MAX_MEDIA_ITEMS,
  applyOverlayNoteEdit,
  canEditOverlayNote,
  clampNotePosition,
  clampNoteSize,
  createOverlayNote,
  getDefaultThemeForPartner,
  isSafeMediaDataUrl,
  sanitizeDownloadFilename,
  setOverlayNoteVisibility,
  validateMediaUpload,
  type OverlayMediaItem,
  type OverlayMediaKind,
  type OverlayNote,
  type OverlayNoteThemeId,
  type OverlayNoteVisibility,
} from '../utils/overlayNotesLogic';
import {
  loadOverlayNotes,
  readFileAsDataUrl,
  saveOverlayNotes,
  triggerMediaDownload,
} from '../utils/overlayNotesStorage';

interface OverlayNotesContextValue {
  notes: OverlayNote[];
  loaded: boolean;
  trayOpen: boolean;
  setTrayOpen: (open: boolean) => void;
  placingMode: boolean;
  setPlacingMode: (placing: boolean) => void;
  placingTheme: OverlayNoteThemeId | null;
  startPlacingNote: (theme?: OverlayNoteThemeId) => void;
  addNoteAt: (x?: number, y?: number, theme?: OverlayNoteThemeId) => OverlayNote;
  updateNoteText: (id: string, text: string) => void;
  updateNoteTheme: (id: string, theme: OverlayNoteThemeId) => void;
  addMediaFileToNote: (id: string, file: Blob, kind: OverlayMediaKind, name?: string, durationSec?: number) => Promise<boolean>;
  removeMediaFromNote: (id: string, mediaId: string) => void;
  moveNote: (id: string, x: number, y: number) => void;
  resizeNote: (id: string, width: number, height: number) => void;
  bringToFront: (id: string) => void;
  setNoteVisibility: (id: string, visibility: OverlayNoteVisibility) => void;
  deleteNote: (id: string) => void;
  downloadMediaItem: (item: OverlayMediaItem) => void;
  downloadAllMediaInNote: (note: OverlayNote) => void;
  saveImageToMemories: (note: OverlayNote, item: OverlayMediaItem) => void;
}

const OverlayNotesContext = createContext<OverlayNotesContextValue | null>(null);

const CHANNEL_NAME = 'syasya-yousef-overlay-notes';

export function OverlayNotesProvider({ children }: { children: React.ReactNode }) {
  const { activePartner, showToast, addMemory } = useSpace();
  const [notes, setNotes] = useState<OverlayNote[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [placingMode, setPlacingMode] = useState(false);
  const [placingTheme, setPlacingTheme] = useState<OverlayNoteThemeId | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const persistAndBroadcast = useCallback((next: OverlayNote[]) => {
    void saveOverlayNotes(next);
    try {
      channelRef.current?.postMessage({ type: 'OVERLAY_NOTES_SYNC', notes: next });
    } catch {
      // Ignore broadcast errors
    }
  }, []);

  const commitNotes = useCallback(
    (updater: (prev: OverlayNote[]) => OverlayNote[]) => {
      setNotes((prev) => {
        const next = updater(prev);
        if (next !== prev) {
          persistAndBroadcast(next);
        }
        return next;
      });
    },
    [persistAndBroadcast]
  );

  // Hydrate from IndexedDB on mount + listen for cross-tab updates
  useEffect(() => {
    let active = true;
    void loadOverlayNotes().then((initial) => {
      if (!active) return;
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
      const clamped = initial.map((n) => {
        const size = clampNoteSize(n.width, n.height, vw, vh);
        const pos = clampNotePosition(n.x, n.y, size.width, size.height, vw, vh);
        return { ...n, ...size, ...pos };
      });
      setNotes(clamped);
      setLoaded(true);
    });

    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      channelRef.current = ch;
      ch.onmessage = (e) => {
        if (e.data?.type === 'OVERLAY_NOTES_SYNC' && Array.isArray(e.data.notes)) {
          setNotes(e.data.notes as OverlayNote[]);
        }
      };
    }

    return () => {
      active = false;
      channelRef.current?.close();
    };
  }, []);

  // Re-clamp visible notes on window resize so nothing gets stranded off-screen
  useEffect(() => {
    const onResize = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setNotes((prev) =>
        prev.map((n) => {
          const size = clampNoteSize(n.width, n.height, vw, vh);
          const pos = clampNotePosition(n.x, n.y, size.width, size.height, vw, vh);
          if (size.width === n.width && size.height === n.height && pos.x === n.x && pos.y === n.y) {
            return n;
          }
          return { ...n, ...size, ...pos };
        })
      );
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const startPlacingNote = useCallback(
    (theme?: OverlayNoteThemeId) => {
      setPlacingTheme(theme ?? getDefaultThemeForPartner(activePartner));
      setPlacingMode(true);
      setTrayOpen(false);
      showToast('Tap anywhere on screen to stick your note');
    },
    [activePartner, showToast]
  );

  const addNoteAt = useCallback(
    (x?: number, y?: number, theme?: OverlayNoteThemeId): OverlayNote => {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
      const defaultW = Math.min(340, Math.max(270, vw - 28));
      const defaultH = Math.min(365, Math.max(290, vh - 160));

      let createdNote!: OverlayNote;
      commitNotes((prev) => {
        const maxZ = prev.reduce((m, n) => Math.max(m, n.zIndex), 10);
        const slot = prev.length % 4;
        const defaultTargetX =
          slot === 0
            ? Math.max(24, vw - defaultW - 44)
            : slot === 1
              ? Math.max(24, vw - defaultW * 2 - 74)
              : slot === 2
                ? Math.max(24, Math.round(vw / 2 - defaultW / 2))
                : 280;
        const defaultTargetY = Math.min(vh - defaultH - 104, 164 + (slot % 2) * 32);
        const targetX = typeof x === 'number' ? x - defaultW / 2 : defaultTargetX;
        const targetY = typeof y === 'number' ? y - 40 : defaultTargetY;
        const pos = clampNotePosition(targetX, targetY, defaultW, defaultH, vw, vh);
        const size = clampNoteSize(defaultW, defaultH, vw, vh);

        createdNote = createOverlayNote({
          author: activePartner,
          theme: theme ?? getDefaultThemeForPartner(activePartner),
          text: '',
          x: pos.x,
          y: pos.y,
          width: size.width,
          height: size.height,
          zIndex: maxZ + 1,
        });
        return [...prev, createdNote];
      });
      setPlacingMode(false);
      setPlacingTheme(null);
      showToast(`Left a new note as ${activePartner}`);
      return createdNote;
    },
    [activePartner, commitNotes, showToast]
  );

  const updateNoteText = useCallback(
    (id: string, text: string) => {
      commitNotes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          const res = applyOverlayNoteEdit(n, activePartner, { text });
          return res.allowed ? res.updated : n;
        })
      );
    },
    [activePartner, commitNotes]
  );

  const updateNoteTheme = useCallback(
    (id: string, theme: OverlayNoteThemeId) => {
      commitNotes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          const res = applyOverlayNoteEdit(n, activePartner, { theme });
          return res.allowed ? res.updated : n;
        })
      );
    },
    [activePartner, commitNotes]
  );

  const addMediaFileToNote = useCallback(
    async (
      id: string,
      file: Blob,
      kind: OverlayMediaKind,
      name?: string,
      durationSec?: number
    ): Promise<boolean> => {
      const target = notes.find((n) => n.id === id);
      if (!target) return false;
      if (!canEditOverlayNote(target, activePartner)) {
        showToast(`Only ${target.author} can edit this note`);
        return false;
      }
      if (target.media.length >= OVERLAY_NOTE_MAX_MEDIA_ITEMS) {
        showToast(`Maximum ${OVERLAY_NOTE_MAX_MEDIA_ITEMS} attachments per note`);
        return false;
      }

      const mimeType = file.type || (kind === 'voice' ? 'audio/webm' : kind === 'audio' ? 'audio/mpeg' : 'image/png');
      const check = validateMediaUpload(kind, mimeType, file.size);
      if (!check.ok) {
        showToast(check.error);
        return false;
      }

      try {
        const dataUrl = await readFileAsDataUrl(file);
        if (!isSafeMediaDataUrl(dataUrl, kind)) {
          showToast('Unsupported media format');
          return false;
        }
        const safeName =
          name ||
          (file instanceof File && file.name) ||
          (kind === 'voice'
            ? `voice-note-${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.webm`
            : kind === 'audio'
              ? 'audio-clip.mp3'
              : 'photo.png');

        const newItem: OverlayMediaItem = {
          id: `med_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          kind,
          name: safeName.slice(0, 100),
          mimeType,
          dataUrl,
          durationSec,
          createdAt: Date.now(),
        };

        commitNotes((prev) =>
          prev.map((n) => {
            if (n.id !== id) return n;
            const res = applyOverlayNoteEdit(n, activePartner, {
              media: [...n.media, newItem],
            });
            return res.allowed ? res.updated : n;
          })
        );
        showToast(
          kind === 'image' ? 'Image added to note' : kind === 'voice' ? 'Voice note saved to note' : 'Audio added to note'
        );
        return true;
      } catch {
        showToast('Could not attach media file');
        return false;
      }
    },
    [activePartner, commitNotes, notes, showToast]
  );

  const removeMediaFromNote = useCallback(
    (id: string, mediaId: string) => {
      commitNotes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          if (!canEditOverlayNote(n, activePartner)) return n;
          const res = applyOverlayNoteEdit(n, activePartner, {
            media: n.media.filter((m) => m.id !== mediaId),
          });
          return res.allowed ? res.updated : n;
        })
      );
    },
    [activePartner, commitNotes]
  );

  const moveNote = useCallback(
    (id: string, x: number, y: number) => {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
      commitNotes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          const pos = clampNotePosition(x, y, n.width, n.height, vw, vh);
          return { ...n, x: pos.x, y: pos.y };
        })
      );
    },
    [commitNotes]
  );

  const resizeNote = useCallback(
    (id: string, width: number, height: number) => {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
      commitNotes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          const size = clampNoteSize(width, height, vw, vh);
          const pos = clampNotePosition(n.x, n.y, size.width, size.height, vw, vh);
          return { ...n, ...size, ...pos };
        })
      );
    },
    [commitNotes]
  );

  const bringToFront = useCallback(
    (id: string) => {
      commitNotes((prev) => {
        const maxZ = prev.reduce((m, n) => Math.max(m, n.zIndex), 10);
        const target = prev.find((n) => n.id === id);
        if (!target || target.zIndex >= maxZ) return prev;
        return prev.map((n) => (n.id === id ? { ...n, zIndex: maxZ + 1 } : n));
      });
    },
    [commitNotes]
  );

  const setNoteVisibility = useCallback(
    (id: string, visibility: OverlayNoteVisibility) => {
      commitNotes((prev) => prev.map((n) => (n.id === id ? setOverlayNoteVisibility(n, activePartner, visibility) : n)));
      if (visibility === 'read') showToast('Marked as read & hidden from screen');
      else if (visibility === 'saved') showToast('Saved for later & hidden from screen');
      else showToast('Note restored to screen');
    },
    [activePartner, commitNotes, showToast]
  );

  const deleteNote = useCallback(
    (id: string) => {
      const target = notes.find((n) => n.id === id);
      if (!target) return;
      if (!canEditOverlayNote(target, activePartner)) {
        showToast(`Only ${target.author} can delete this note`);
        return;
      }
      commitNotes((prev) => prev.filter((n) => n.id !== id));
      showToast('Note deleted');
    },
    [activePartner, commitNotes, notes, showToast]
  );

  const downloadMediaItem = useCallback(
    (item: OverlayMediaItem) => {
      if (!isSafeMediaDataUrl(item.dataUrl, item.kind)) {
        showToast('Cannot download invalid media');
        return;
      }
      const filename = sanitizeDownloadFilename(item.name, item.mimeType, `note-${item.kind}`);
      triggerMediaDownload(item.dataUrl, filename);
      showToast(`Saved ${filename}`);
    },
    [showToast]
  );

  const downloadAllMediaInNote = useCallback(
    (note: OverlayNote) => {
      if (note.media.length === 0) return;
      note.media.forEach((item, idx) => {
        window.setTimeout(() => {
          if (isSafeMediaDataUrl(item.dataUrl, item.kind)) {
            const filename = sanitizeDownloadFilename(item.name, item.mimeType, `note-${idx + 1}-${item.kind}`);
            triggerMediaDownload(item.dataUrl, filename);
          }
        }, idx * 140);
      });
      showToast(`Saving ${note.media.length} media file${note.media.length > 1 ? 's' : ''}…`);
    },
    [showToast]
  );

  const saveImageToMemories = useCallback(
    (note: OverlayNote, item: OverlayMediaItem) => {
      if (item.kind !== 'image' || !isSafeMediaDataUrl(item.dataUrl, 'image')) return;
      const todayIso = new Date().toISOString().slice(0, 10);
      addMemory({
        title: note.text.trim().slice(0, 42) || `Note photo from ${note.author}`,
        date: todayIso,
        author: note.author,
        caption: note.text.trim() || `Saved from ${note.author}’s floating note`,
        location: 'Overlay Note',
        tag: 'Everyday',
        favorite: true,
        imageUrl: item.dataUrl,
      });
    },
    [addMemory]
  );

  return (
    <OverlayNotesContext.Provider
      value={{
        notes,
        loaded,
        trayOpen,
        setTrayOpen,
        placingMode,
        setPlacingMode,
        placingTheme,
        startPlacingNote,
        addNoteAt,
        updateNoteText,
        updateNoteTheme,
        addMediaFileToNote,
        removeMediaFromNote,
        moveNote,
        resizeNote,
        bringToFront,
        setNoteVisibility,
        deleteNote,
        downloadMediaItem,
        downloadAllMediaInNote,
        saveImageToMemories,
      }}
    >
      {children}
    </OverlayNotesContext.Provider>
  );
}

export function useOverlayNotes(): OverlayNotesContextValue {
  const ctx = useContext(OverlayNotesContext);
  if (!ctx) throw new Error('useOverlayNotes must be used inside OverlayNotesProvider');
  return ctx;
}
