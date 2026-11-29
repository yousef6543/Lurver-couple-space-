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
  type OverlayNoteStyle,
  type OverlayNoteThemeId,
  type OverlayNoteVisibility,
} from '../utils/overlayNotesLogic';
import {
  readFileAsDataUrl,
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
import {
  createOverlayNoteFirestore,
  deleteOverlayNoteFirestore,
  editOverlayNoteAuthorFirestore,
  subscribeOverlayNotesFirestore,
  updateOverlayNotePartnerStateFirestore,
} from '../services/coupleFirestore';
import { buildSoloSpaceId } from '../utils/coupleFirestoreLogic';
import { computeSmartNoteSpawnPosition, type RectBox } from '../utils/creativeSpaceLogic';

export interface OverlayNoteStyleDraft {
  noteStyle?: OverlayNoteStyle;
  cardColor?: string;
  textColor?: string;
}

interface OverlayNotesContextValue {
  notes: OverlayNote[];
  loaded: boolean;
  trayOpen: boolean;
  setTrayOpen: (open: boolean) => void;
  placingMode: boolean;
  setPlacingMode: (placing: boolean) => void;
  placingTheme: OverlayNoteThemeId | null;
  placingStyle: OverlayNoteStyleDraft | null;
  startPlacingNote: (theme?: OverlayNoteThemeId, styleDraft?: OverlayNoteStyleDraft) => void;
  addNoteAt: (x?: number, y?: number, theme?: OverlayNoteThemeId, styleDraft?: OverlayNoteStyleDraft) => OverlayNote;
  updateNoteText: (id: string, text: string) => void;
  updateNoteTheme: (id: string, theme: OverlayNoteThemeId) => void;
  updateNoteAppearance: (
    id: string,
    patch: {
      theme?: OverlayNoteThemeId;
      noteStyle?: OverlayNoteStyle;
      cardColor?: string;
      textColor?: string;
    }
  ) => void;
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
  const { user, accountProfile, pairStatus, useFirestoreSync, getIdToken } = useAuth();
  const [notes, setNotes] = useState<OverlayNote[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [placingMode, setPlacingMode] = useState(false);
  const [placingTheme, setPlacingTheme] = useState<OverlayNoteThemeId | null>(null);
  const [placingStyle, setPlacingStyle] = useState<OverlayNoteStyleDraft | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const textSyncTimersRef = useRef<Map<string, number>>(new Map());
  const notesRef = useRef<OverlayNote[]>(notes);
  notesRef.current = notes;
  const activePartnerRef = useRef(activePartner);
  activePartnerRef.current = activePartner;

  const activeSpaceId =
    user && !user.isGuest
      ? pairStatus?.paired && pairStatus.pairId
        ? pairStatus.pairId
        : buildSoloSpaceId(user.uid)
      : null;
  const activeMemberUidsKey =
    user && !user.isGuest
      ? pairStatus?.paired && pairStatus.partner?.uid
        ? [user.uid, pairStatus.partner.uid].sort().join(',')
        : user.uid
      : '';
  const useFirestoreSyncRef = useRef(useFirestoreSync);
  useFirestoreSyncRef.current = useFirestoreSync;
  const activeSpaceIdRef = useRef<string | null>(activeSpaceId);
  activeSpaceIdRef.current = activeSpaceId;
  const activeMemberUidsRef = useRef<string[]>(activeMemberUidsKey ? activeMemberUidsKey.split(',') : []);
  activeMemberUidsRef.current = activeMemberUidsKey ? activeMemberUidsKey.split(',') : [];
  const userRef = useRef(user);
  userRef.current = user;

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

  const persistAndBroadcast = useCallback((_next: OverlayNote[]) => {
    // Authoritative persistence & cross-account sync happens on the server per authenticated pair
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

  // Listen for authoritative live remote note sync events (strictly scoped to signed-in account/pair)
  useEffect(() => {
    const onRemoteNotes = (e: Event) => {
      const incoming = (e as CustomEvent<OverlayNote[]>).detail;
      if (!Array.isArray(incoming)) return;
      const clamped = clampNotesForViewport(incoming);
      setNotes(clamped);
      setLoaded(true);
    };
    window.addEventListener(COUPLE_NOTES_SYNC_DOM_EVENT, onRemoteNotes);

    return () => {
      window.removeEventListener(COUPLE_NOTES_SYNC_DOM_EVENT, onRemoteNotes);
      channelRef.current?.close();
      textSyncTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      textSyncTimersRef.current.clear();
    };
  }, [clampNotesForViewport]);

  // Fetch / subscribe authoritative shared notes strictly for the authenticated account/pair
  useEffect(() => {
    if (!user || user.isGuest) {
      setNotes([]);
      setTrayOpen(false);
      setPlacingMode(false);
      setLoaded(true);
      return;
    }

    if (useFirestoreSync) {
      if (!accountProfile || accountProfile.uid !== user.uid || !activeSpaceId) {
        return;
      }
      const unsub = subscribeOverlayNotesFirestore({
        spaceId: activeSpaceId,
        callerUid: user.uid,
        onNotes: (incoming) => {
          const clamped = clampNotesForViewport(incoming);
          setNotes(clamped);
          setLoaded(true);
        },
        onError: (err) => {
          console.error('Firestore notes sync error:', err);
          setLoaded(true);
        },
      });
      return () => unsub();
    }

    let cancelled = false;
    void (async () => {
      const token = await getIdToken().catch(() => null);
      if (cancelled || !token) return;
      const remote = await fetchCoupleSpaceState({ token });
      if (cancelled || !remote?.snapshot || !Array.isArray(remote.snapshot.notes)) return;
      const clamped = clampNotesForViewport(remote.snapshot.notes);
      setNotes(clamped);
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [
    user?.uid,
    user?.isGuest,
    accountProfile?.uid,
    useFirestoreSync,
    activeSpaceId,
    pairStatus?.pairId,
    getIdToken,
    clampNotesForViewport,
  ]);

  // Re-clamp visible notes on window resize so nothing gets stranded off-screen
  useEffect(() => {
    const onResize = () => {
      setNotes((prev) => clampNotesForViewport(prev));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [clampNotesForViewport]);

  const startPlacingNote = useCallback(
    (theme?: OverlayNoteThemeId, styleDraft?: OverlayNoteStyleDraft) => {
      setPlacingTheme(theme ?? getDefaultThemeForPartner(activePartner));
      setPlacingStyle(styleDraft ?? null);
      setPlacingMode(true);
      setTrayOpen(false);
      showToast('Tap anywhere on screen to stick your note');
    },
    [activePartner, showToast]
  );

  const addNoteAt = useCallback(
    (
      x?: number,
      y?: number,
      theme?: OverlayNoteThemeId,
      styleDraft?: OverlayNoteStyleDraft
    ): OverlayNote => {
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
        const size = clampNoteSize(defaultW, defaultH, vw, vh);

        // Smart avoidance: if user drops a note without explicit coordinates (or right over the docked player),
        // avoid spawning behind an open floating YouTube window.
        let avoidRect: RectBox | null = null;
        if (typeof document !== 'undefined' && typeof x !== 'number') {
          const ytEl = document.querySelector<HTMLElement>('[data-testid="floating-youtube-window"]');
          if (ytEl) {
            const style = window.getComputedStyle(ytEl);
            const opacity = Number.parseFloat(style.opacity || '1');
            if (opacity > 0.2 && style.pointerEvents !== 'none') {
              const r = ytEl.getBoundingClientRect();
              if (r.width > 40 && r.height > 40) {
                avoidRect = { x: r.left, y: r.top, width: r.width, height: r.height };
              }
            }
          }
        }

        const smartPos = computeSmartNoteSpawnPosition(
          { x: targetX, y: targetY, width: size.width, height: size.height },
          avoidRect,
          vw,
          vh
        );
        const pos = clampNotePosition(smartPos.x, smartPos.y, size.width, size.height, vw, vh);

        createdNote = {
          ...createOverlayNote({
            author: activePartner,
            theme: theme ?? getDefaultThemeForPartner(activePartner),
            noteStyle: styleDraft?.noteStyle,
            cardColor: styleDraft?.cardColor,
            textColor: styleDraft?.textColor,
            text: '',
            x: pos.x,
            y: pos.y,
            width: size.width,
            height: size.height,
            zIndex: maxZ + 1,
          }),
          authorUid: user?.uid,
        };
        return [...prev, createdNote];
      });
      setPlacingMode(false);
      setPlacingTheme(null);
      setPlacingStyle(null);
      showToast(`Left a new note as ${user?.displayName || activePartner}`);

      void (async () => {
        if (useFirestoreSyncRef.current && activeSpaceIdRef.current && userRef.current) {
          try {
            await createOverlayNoteFirestore({
              spaceId: activeSpaceIdRef.current,
              memberUids: activeMemberUidsRef.current,
              callerUid: userRef.current.uid,
              note: createdNote,
            });
          } catch (err) {
            console.error('Firestore create note failed:', err);
          }
          return;
        }
        const token = await getIdToken().catch(() => null);
        if (!token) return;
        const res = await createCoupleNoteRemote(createdNote, { token });
        if (res?.notes) {
          const clamped = clampNotesForViewport(res.notes);
          setNotes(clamped);
        }
      })();

      return createdNote;
    },
    [activePartner, clampNotesForViewport, commitNotes, getIdToken, showToast, user?.displayName, user?.uid]
  );

  const updateNoteText = useCallback(
    (id: string, text: string) => {
      const target = notesRef.current.find((n) => n.id === id);
      if (!target || !canEditOverlayNote(target, activePartner, user?.uid)) return;

      commitNotes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          const res = applyOverlayNoteEdit(n, n.author, { text });
          return res.allowed ? res.updated : n;
        })
      );

      const prevTimer = textSyncTimersRef.current.get(id);
      if (prevTimer) window.clearTimeout(prevTimer);
      const timerId = window.setTimeout(() => {
        textSyncTimersRef.current.delete(id);
        void (async () => {
          if (useFirestoreSyncRef.current && activeSpaceIdRef.current) {
            try {
              await editOverlayNoteAuthorFirestore({
                spaceId: activeSpaceIdRef.current,
                noteId: id,
                patch: { text },
              });
            } catch (err) {
              console.error('Firestore edit note text failed:', err);
            }
            return;
          }
          const token = await getIdToken().catch(() => null);
          if (!token) return;
          const res = await editCoupleNoteRemote(id, { text }, { token });
          if (!res.ok && res.status === 403) {
            showToast(res.error || 'Only the author can edit this note');
          }
        })();
      }, 300);
      textSyncTimersRef.current.set(id, timerId);
    },
    [activePartner, commitNotes, getIdToken, showToast, user?.uid]
  );

  const updateNoteAppearance = useCallback(
    (
      id: string,
      patch: {
        theme?: OverlayNoteThemeId;
        noteStyle?: OverlayNoteStyle;
        cardColor?: string;
        textColor?: string;
      }
    ) => {
      const target = notesRef.current.find((n) => n.id === id);
      if (!target || !canEditOverlayNote(target, activePartner, user?.uid)) {
        if (target) showToast(`Only ${target.author} can edit this note`);
        return;
      }

      commitNotes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          const res = applyOverlayNoteEdit(n, n.author, patch);
          return res.allowed ? res.updated : n;
        })
      );

      void (async () => {
        if (useFirestoreSyncRef.current && activeSpaceIdRef.current) {
          try {
            await editOverlayNoteAuthorFirestore({
              spaceId: activeSpaceIdRef.current,
              noteId: id,
              patch,
            });
          } catch (err) {
            console.error('Firestore edit note appearance failed:', err);
          }
          return;
        }
        const token = await getIdToken().catch(() => null);
        if (!token) return;
        const res = await editCoupleNoteRemote(id, patch, { token });
        if (!res.ok && res.status === 403) {
          showToast(res.error || 'Only the author can edit this note');
        }
      })();
    },
    [activePartner, commitNotes, getIdToken, showToast, user?.uid]
  );

  const updateNoteTheme = useCallback(
    (id: string, theme: OverlayNoteThemeId) => {
      updateNoteAppearance(id, { theme });
    },
    [updateNoteAppearance]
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
      if (!canEditOverlayNote(target, activePartner, user?.uid)) {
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
            const res = applyOverlayNoteEdit(n, n.author, {
              media: [...n.media, newItem],
            });
            return res.allowed ? res.updated : n;
          })
        );
        showToast(
          kind === 'image' ? 'Image added to note' : kind === 'voice' ? 'Voice note saved to note' : 'Audio added to note'
        );

        void (async () => {
          if (useFirestoreSyncRef.current && activeSpaceIdRef.current) {
            try {
              await editOverlayNoteAuthorFirestore({
                spaceId: activeSpaceIdRef.current,
                noteId: id,
                patch: { media: nextMedia },
              });
            } catch (err) {
              console.error('Firestore add note media failed:', err);
            }
            return;
          }
          const token = await getIdToken().catch(() => null);
          if (!token) return;
          const res = await editCoupleNoteRemote(id, { media: nextMedia }, { token });
          if (res.ok && res.notes) {
            const clamped = clampNotesForViewport(res.notes);
            setNotes(clamped);
          }
        })();

        return true;
      } catch {
        showToast('Could not attach media file');
        return false;
      }
    },
    [activePartner, clampNotesForViewport, commitNotes, getIdToken, notes, showToast, user?.uid]
  );

  const removeMediaFromNote = useCallback(
    (id: string, mediaId: string) => {
      const target = notesRef.current.find((n) => n.id === id);
      if (!target || !canEditOverlayNote(target, activePartner, user?.uid)) return;
      const nextMedia = target.media.filter((m) => m.id !== mediaId);

      commitNotes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          if (!canEditOverlayNote(n, activePartner, user?.uid)) return n;
          const res = applyOverlayNoteEdit(n, n.author, {
            media: n.media.filter((m) => m.id !== mediaId),
          });
          return res.allowed ? res.updated : n;
        })
      );

      void (async () => {
        if (useFirestoreSyncRef.current && activeSpaceIdRef.current) {
          try {
            await editOverlayNoteAuthorFirestore({
              spaceId: activeSpaceIdRef.current,
              noteId: id,
              patch: { media: nextMedia },
            });
          } catch (err) {
            console.error('Firestore remove note media failed:', err);
          }
          return;
        }
        const token = await getIdToken().catch(() => null);
        if (!token) return;
        await editCoupleNoteRemote(id, { media: nextMedia }, { token });
      })();
    },
    [activePartner, commitNotes, getIdToken, user?.uid]
  );

  const moveNote = useCallback(
    (id: string, x: number, y: number) => {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
      let clampedPos: { x: number; y: number } | null = null;
      let updatedNote: OverlayNote | null = null;
      commitNotes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          const current = getNoteLayoutForPartner(n, activePartner);
          const pos = clampNotePosition(x, y, current.width, current.height, vw, vh);
          clampedPos = pos;
          updatedNote = setOverlayNoteLayoutForPartner(n, activePartner, { x: pos.x, y: pos.y });
          return updatedNote;
        })
      );
      if (clampedPos) {
        const pos = clampedPos as { x: number; y: number };
        const noteSnapshot = updatedNote || notesRef.current.find((n) => n.id === id) || null;
        void (async () => {
          if (useFirestoreSyncRef.current && activeSpaceIdRef.current && noteSnapshot) {
            try {
              await updateOverlayNotePartnerStateFirestore({
                spaceId: activeSpaceIdRef.current,
                note: noteSnapshot,
                partnerSlot: activePartner,
                patch: { x: pos.x, y: pos.y },
              });
            } catch (err) {
              console.error('Firestore move note failed:', err);
            }
            return;
          }
          const token = await getIdToken().catch(() => null);
          if (!token) return;
          await updateCoupleNotePartnerStateRemote(id, { x: pos.x, y: pos.y }, { token });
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
      let updatedNote: OverlayNote | null = null;
      commitNotes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          const current = getNoteLayoutForPartner(n, activePartner);
          const size = clampNoteSize(width, height, vw, vh);
          const pos = clampNotePosition(current.x, current.y, size.width, size.height, vw, vh);
          nextPatch = { ...size, ...pos };
          updatedNote = setOverlayNoteLayoutForPartner(n, activePartner, nextPatch);
          return updatedNote;
        })
      );
      if (nextPatch) {
        const patch = nextPatch;
        const noteSnapshot = updatedNote || notesRef.current.find((n) => n.id === id) || null;
        void (async () => {
          if (useFirestoreSyncRef.current && activeSpaceIdRef.current && noteSnapshot) {
            try {
              await updateOverlayNotePartnerStateFirestore({
                spaceId: activeSpaceIdRef.current,
                note: noteSnapshot,
                partnerSlot: activePartner,
                patch,
              });
            } catch (err) {
              console.error('Firestore resize note failed:', err);
            }
            return;
          }
          const token = await getIdToken().catch(() => null);
          if (!token) return;
          await updateCoupleNotePartnerStateRemote(id, patch, { token });
        })();
      }
    },
    [activePartner, commitNotes, getIdToken]
  );

  const bringToFront = useCallback(
    (id: string) => {
      let nextZ: number | null = null;
      let updatedNote: OverlayNote | null = null;
      commitNotes((prev) => {
        const maxZ = prev.reduce((m, n) => Math.max(m, getNoteLayoutForPartner(n, activePartner).zIndex), 10);
        const target = prev.find((n) => n.id === id);
        if (!target || getNoteLayoutForPartner(target, activePartner).zIndex >= maxZ) return prev;
        nextZ = maxZ + 1;
        return prev.map((n) => {
          if (n.id !== id) return n;
          updatedNote = setOverlayNoteLayoutForPartner(n, activePartner, { zIndex: nextZ! });
          return updatedNote;
        });
      });
      if (nextZ !== null) {
        const zIndex = nextZ;
        const noteSnapshot = updatedNote || notesRef.current.find((n) => n.id === id) || null;
        void (async () => {
          if (useFirestoreSyncRef.current && activeSpaceIdRef.current && noteSnapshot) {
            try {
              await updateOverlayNotePartnerStateFirestore({
                spaceId: activeSpaceIdRef.current,
                note: noteSnapshot,
                partnerSlot: activePartner,
                patch: { zIndex },
              });
            } catch (err) {
              console.error('Firestore bringToFront note failed:', err);
            }
            return;
          }
          const token = await getIdToken().catch(() => null);
          if (!token) return;
          await updateCoupleNotePartnerStateRemote(id, { zIndex }, { token });
        })();
      }
    },
    [activePartner, commitNotes, getIdToken]
  );

  const setNoteVisibility = useCallback(
    (id: string, visibility: OverlayNoteVisibility) => {
      let updatedNote: OverlayNote | null = null;
      commitNotes((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          updatedNote = setOverlayNoteVisibility(n, activePartner, visibility);
          return updatedNote;
        })
      );
      if (visibility === 'read') showToast('Marked as read & hidden from screen');
      else if (visibility === 'saved') showToast('Saved for later & hidden from screen');
      else showToast('Note restored to screen');

      const noteSnapshot = updatedNote || notesRef.current.find((n) => n.id === id) || null;
      void (async () => {
        if (useFirestoreSyncRef.current && activeSpaceIdRef.current && noteSnapshot) {
          try {
            await updateOverlayNotePartnerStateFirestore({
              spaceId: activeSpaceIdRef.current,
              note: noteSnapshot,
              partnerSlot: activePartner,
              patch: { visibility },
            });
          } catch (err) {
            console.error('Firestore setNoteVisibility failed:', err);
          }
          return;
        }
        const token = await getIdToken().catch(() => null);
        if (!token) return;
        await updateCoupleNotePartnerStateRemote(id, { visibility }, { token });
      })();
    },
    [activePartner, commitNotes, getIdToken, showToast]
  );

  const deleteNote = useCallback(
    (id: string) => {
      const target = notes.find((n) => n.id === id);
      if (!target) return;
      if (!canEditOverlayNote(target, activePartner, user?.uid)) {
        showToast(`Only ${target.author} can delete this note`);
        return;
      }
      commitNotes((prev) => prev.filter((n) => n.id !== id));
      showToast('Note deleted');

      void (async () => {
        if (useFirestoreSyncRef.current && activeSpaceIdRef.current) {
          try {
            await deleteOverlayNoteFirestore({
              spaceId: activeSpaceIdRef.current,
              noteId: id,
            });
          } catch (err) {
            console.error('Firestore delete note failed:', err);
          }
          return;
        }
        const token = await getIdToken().catch(() => null);
        if (!token) return;
        const res = await deleteCoupleNoteRemote(id, { token });
        if (!res.ok && res.status === 403) {
          showToast(res.error || `Only ${target.author} can delete this note`);
        }
      })();
    },
    [activePartner, commitNotes, getIdToken, notes, showToast, user?.uid]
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
        placingStyle,
        startPlacingNote,
        addNoteAt,
        updateNoteText,
        updateNoteTheme,
        updateNoteAppearance,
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
