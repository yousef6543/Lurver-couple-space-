import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useSpace } from './SpaceContext';
import { useAuth } from './AuthContext';
import {
  OVERLAY_NOTE_MAX_MEDIA_ITEMS,
  applyOverlayNoteEdit,
  canEditOverlayNote,
  clampNotePosition,
  clampNoteSize,
  createOverlayNote,
  getDefaultThemeForPartner,
  getNoteLayoutForPartner,
  isSafeMediaDataUrl,
  sanitizeDownloadFilename,
  setOverlayNoteLayoutForPartner,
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
import {
  COUPLE_NOTES_SYNC_DOM_EVENT,
  createCoupleNoteRemote,
  deleteCoupleNoteRemote,
  editCoupleNoteRemote,
  fetchCoupleSpaceState,
  updateCoupleNotePartnerStateRemote,
} from '../services/coupleSyncClient';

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
  const { user, getIdToken } = useAuth();
  const [notes, setNotes] = useState<OverlayNote[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [placingMode, setPlacingMode] = useState(false);
  const [placingTheme, setPlacingTheme] = useState<OverlayNoteThemeId | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const textSyncTimersRef = useRef<Map<string, number>>(new Map());
  const notesRef = useRef<OverlayNote[]>(notes);
  notesRef.current = notes;
  const activePartnerRef = useRef(activePartner);
  activePartnerRef.current = activePartner;

  const clampNotesForViewport = useCallback((list: OverlayNote[]): OverlayNote[] => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
    const partner = activePartnerRef.current;
    return list.map((n) => {
      const currentLayout = getNoteLayoutForPartner(n, partner);
      const size = clampNoteSize(currentLayout.width, currentLayout.height, vw, vh);
      const pos = clampNotePosition(currentLayout.x, currentLayout.y, size.width, size.height, vw, vh);
      if (
        size.width === currentLayout.width &&
        size.height === currentLayout.height &&
        pos.x === currentLayout.x &&
        pos.y === currentLayout.y
      ) {
        return n;
      }
      return setOverlayNoteLayoutForPartner(n, partner, { ...size, ...pos });
    });
  }, []);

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

  // Hydrate from IndexedDB first, then sync with authoritative server state & live WS updates
  useEffect(() => {
    let active = true;
    void loadOverlayNotes().then((initial) => {
      if (!active) return;
      setNotes((prev) => (prev.length > 0 ? prev : clampNotesForViewport(initial)));
      setLoaded(true);
    });

    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      channelRef.current = ch;
      ch.onmessage = (e) => {
        if (e.data?.type === 'OVERLAY_NOTES_SYNC' && Array.isArray(e.data.notes)) {
          setNotes(clampNotesForViewport(e.data.notes as OverlayNote[]));
        }
      };
    }

    const onRemoteNotes = (e: Event) => {
      const incoming = (e as CustomEvent<OverlayNote[]>).detail;
      if (!Array.isArray(incoming)) return;
      const clamped = clampNotesForViewport(incoming);
      setNotes(clamped);
      setLoaded(true);
      void saveOverlayNotes(clamped);
    };
    window.addEventListener(COUPLE_NOTES_SYNC_DOM_EVENT, onRemoteNotes);

    return () => {
      active = false;
      window.removeEventListener(COUPLE_NOTES_SYNC_DOM_EVENT, onRemoteNotes);
      channelRef.current?.close();
      textSyncTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      textSyncTimersRef.current.clear();
    };
  }, [clampNotesForViewport]);

  // Fetch authoritative shared notes from server whenever partner or signed-in account changes
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const token = await getIdToken().catch(() => null);
      if (cancelled) return;
      const remote = await fetchCoupleSpaceState({ partner: activePartner, token });
      if (cancelled || !remote?.snapshot || !Array.isArray(remote.snapshot.notes)) return;
      const clamped = clampNotesForViewport(remote.snapshot.notes);
      setNotes(clamped);
      setLoaded(true);
      void saveOverlayNotes(clamped);
    })();
    return () => {
      cancelled = true;
    };
  }, [activePartner, user?.uid, getIdToken, clampNotesForViewport]);

  // Re-clamp visible notes on window resize so nothing gets stranded off-screen
  useEffect(() => {
    const onResize = () => {
      setNotes((prev) => clampNotesForViewport(prev));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [clampNotesForViewport]);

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

      void (async () => {
        const token = await getIdToken().catch(() => null);
        const res = await createCoupleNoteRemote(createdNote, { partner: activePartner, token });
        if (res?.notes) {
          const clamped = clampNotesForViewport(res.notes);
          setNotes(clamped);
          void saveOverlayNotes(clamped);
        }
      })();

      return createdNote;
    },
    [activePartner, clampNotesForViewport, commitNotes, getIdToken, showToast]
  );

  const updateNoteText = useCallback(
    (id: string, text: string) => {
      const target = notesRef.current.find((n) => n.id === id);
      if (!target || !canEditOverlayNote(target, activePartner)) return;

      commitNotes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          const res = applyOverlayNoteEdit(n, activePartner, { text });
          return res.allowed ? res.updated : n;
        })
      );

      const prevTimer = textSyncTimersRef.current.get(id);
      if (prevTimer) window.clearTimeout(prevTimer);
      const timerId = window.setTimeout(() => {
        textSyncTimersRef.current.delete(id);
        void (async () => {
          const token = await getIdToken().catch(() => null);
          const res = await editCoupleNoteRemote(id, { text }, { partner: activePartner, token });
          if (!res.ok && res.status === 403) {
            showToast(res.error || 'Only the author can edit this note');
          }
        })();
      }, 300);
      textSyncTimersRef.current.set(id, timerId);
    },
    [activePartner, commitNotes, getIdToken, showToast]
  );

  const updateNoteTheme = useCallback(
    (id: string, theme: OverlayNoteThemeId) => {
      const target = notesRef.current.find((n) => n.id === id);
      if (!target || !canEditOverlayNote(target, activePartner)) {
        if (target) showToast(`Only ${target.author} can edit this note`);
        return;
      }

      commitNotes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          const res = applyOverlayNoteEdit(n, activePartner, { theme });
          return res.allowed ? res.updated : n;
        })
      );

      void (async () => {
        const token = await getIdToken().catch(() => null);
        const res = await editCoupleNoteRemote(id, { theme }, { partner: activePartner, token });
        if (!res.ok && res.status === 403) {
          showToast(res.error || 'Only the author can edit this note');
        }
      })();
    },
    [activePartner, commitNotes, getIdToken, showToast]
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

        const nextMedia = [...target.media, newItem];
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

        void (async () => {
          const token = await getIdToken().catch(() => null);
          const res = await editCoupleNoteRemote(id, { media: nextMedia }, { partner: activePartner, token });
          if (res.ok && res.notes) {
            const clamped = clampNotesForViewport(res.notes);
            setNotes(clamped);
            void saveOverlayNotes(clamped);
          }
        })();

        return true;
      } catch {
        showToast('Could not attach media file');
        return false;
      }
    },
    [activePartner, clampNotesForViewport, commitNotes, getIdToken, notes, showToast]
  );

  const removeMediaFromNote = useCallback(
    (id: string, mediaId: string) => {
      const target = notesRef.current.find((n) => n.id === id);
      if (!target || !canEditOverlayNote(target, activePartner)) return;
      const nextMedia = target.media.filter((m) => m.id !== mediaId);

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

      void (async () => {
        const token = await getIdToken().catch(() => null);
        await editCoupleNoteRemote(id, { media: nextMedia }, { partner: activePartner, token });
      })();
    },
    [activePartner, commitNotes, getIdToken]
  );

  const moveNote = useCallback(
    (id: string, x: number, y: number) => {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
      let clampedPos: { x: number; y: number } | null = null;
      commitNotes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          const current = getNoteLayoutForPartner(n, activePartner);
          const pos = clampNotePosition(x, y, current.width, current.height, vw, vh);
          clampedPos = pos;
          return setOverlayNoteLayoutForPartner(n, activePartner, { x: pos.x, y: pos.y });
        })
      );
      if (clampedPos) {
        const pos = clampedPos as { x: number; y: number };
        void (async () => {
          const token = await getIdToken().catch(() => null);
          await updateCoupleNotePartnerStateRemote(id, { x: pos.x, y: pos.y }, { partner: activePartner, token });
        })();
      }
    },
    [activePartner, commitNotes, getIdToken]
  );

  const resizeNote = useCallback(
    (id: string, width: number, height: number) => {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
      let nextPatch: { x: number; y: number; width: number; height: number } | null = null;
      commitNotes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          const current = getNoteLayoutForPartner(n, activePartner);
          const size = clampNoteSize(width, height, vw, vh);
          const pos = clampNotePosition(current.x, current.y, size.width, size.height, vw, vh);
          nextPatch = { ...size, ...pos };
          return setOverlayNoteLayoutForPartner(n, activePartner, nextPatch);
        })
      );
      if (nextPatch) {
        const patch = nextPatch;
        void (async () => {
          const token = await getIdToken().catch(() => null);
          await updateCoupleNotePartnerStateRemote(id, patch, { partner: activePartner, token });
        })();
      }
    },
    [activePartner, commitNotes, getIdToken]
  );

  const bringToFront = useCallback(
    (id: string) => {
      let nextZ: number | null = null;
      commitNotes((prev) => {
        const maxZ = prev.reduce((m, n) => Math.max(m, getNoteLayoutForPartner(n, activePartner).zIndex), 10);
        const target = prev.find((n) => n.id === id);
        if (!target || getNoteLayoutForPartner(target, activePartner).zIndex >= maxZ) return prev;
        nextZ = maxZ + 1;
        return prev.map((n) =>
          n.id === id ? setOverlayNoteLayoutForPartner(n, activePartner, { zIndex: nextZ! }) : n
        );
      });
      if (nextZ !== null) {
        const zIndex = nextZ;
        void (async () => {
          const token = await getIdToken().catch(() => null);
          await updateCoupleNotePartnerStateRemote(id, { zIndex }, { partner: activePartner, token });
        })();
      }
    },
    [activePartner, commitNotes, getIdToken]
  );

  const setNoteVisibility = useCallback(
    (id: string, visibility: OverlayNoteVisibility) => {
      commitNotes((prev) => prev.map((n) => (n.id === id ? setOverlayNoteVisibility(n, activePartner, visibility) : n)));
      if (visibility === 'read') showToast('Marked as read & hidden from screen');
      else if (visibility === 'saved') showToast('Saved for later & hidden from screen');
      else showToast('Note restored to screen');

      void (async () => {
        const token = await getIdToken().catch(() => null);
        await updateCoupleNotePartnerStateRemote(id, { visibility }, { partner: activePartner, token });
      })();
    },
    [activePartner, commitNotes, getIdToken, showToast]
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

      void (async () => {
        const token = await getIdToken().catch(() => null);
        const res = await deleteCoupleNoteRemote(id, { partner: activePartner, token });
        if (!res.ok && res.status === 403) {
          showToast(res.error || `Only ${target.author} can delete this note`);
        }
      })();
    },
    [activePartner, commitNotes, getIdToken, notes, showToast]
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
