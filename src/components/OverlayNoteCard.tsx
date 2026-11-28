import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  CheckCheck,
  Download,
  GripHorizontal,
  Heart,
  ImagePlus,
  Lock,
  Mic,
  Music,
  Palette,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import { useAuth } from '../context/AuthContext';
import { useOverlayNotes } from '../context/OverlayNotesContext';
import {
  OVERLAY_NOTE_MAX_TEXT,
  OVERLAY_NOTE_THEMES,
  canEditOverlayNote,
  getNoteLayoutForPartner,
  getOverlayThemeMeta,
  type OverlayMediaItem,
  type OverlayNote,
} from '../utils/overlayNotesLogic';
import { formatClockSeconds, formatScratchpadTimestamp } from '../utils/spaceLogic';

interface OverlayNoteCardProps {
  note: OverlayNote;
  onPreviewImage: (note: OverlayNote, item: OverlayMediaItem) => void;
}

export function OverlayNoteCard({ note, onPreviewImage }: OverlayNoteCardProps) {
  const { activePartner, showToast, resolveSlotLabel } = useSpace();
  const { user } = useAuth();
  const authorLabel = resolveSlotLabel(note.author);
  const {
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
  } = useOverlayNotes();

  const editable = canEditOverlayNote(note, activePartner, user?.uid);
  const theme = getOverlayThemeMeta(note.theme);

  const [themePickerOpen, setThemePickerOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);

  // Live drag / resize preview values for buttery 60fps pointer motion
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [resizeDims, setResizeDims] = useState<{ width: number; height: number } | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingStartRef = useRef<number>(0);

  const dragOriginRef = useRef<{ pointerX: number; pointerY: number; startX: number; startY: number } | null>(null);
  const resizeOriginRef = useRef<{ pointerX: number; pointerY: number; startW: number; startH: number } | null>(null);
  const latestDragPosRef = useRef<{ x: number; y: number } | null>(null);
  const latestResizeDimsRef = useRef<{ width: number; height: number } | null>(null);

  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const layout = getNoteLayoutForPartner(note, activePartner);
  const currentX = dragPos ? dragPos.x : layout.x;
  const currentY = dragPos ? dragPos.y : layout.y;
  const currentW = resizeDims ? resizeDims.width : layout.width;
  const currentH = resizeDims ? resizeDims.height : layout.height;

  // Pointer drag handlers
  const handleDragPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    bringToFront(note.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragOriginRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: layout.x,
      startY: layout.y,
    };
  };

  const handleDragPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current) return;
    const dx = e.clientX - dragOriginRef.current.pointerX;
    const dy = e.clientY - dragOriginRef.current.pointerY;
    const nextX = Math.max(8, Math.min(window.innerWidth - currentW - 8, dragOriginRef.current.startX + dx));
    const nextY = Math.max(8, Math.min(window.innerHeight - 120, dragOriginRef.current.startY + dy));
    const nextPos = { x: nextX, y: nextY };
    latestDragPosRef.current = nextPos;
    setDragPos(nextPos);
  };

  const handleDragPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const finalPos = latestDragPosRef.current;
    dragOriginRef.current = null;
    latestDragPosRef.current = null;
    setDragPos(null);
    if (finalPos) {
      moveNote(note.id, finalPos.x, finalPos.y);
    }
  };

  // Pointer resize handlers
  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    bringToFront(note.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeOriginRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startW: layout.width,
      startH: layout.height,
    };
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeOriginRef.current) return;
    const dx = e.clientX - resizeOriginRef.current.pointerX;
    const dy = e.clientY - resizeOriginRef.current.pointerY;
    const nextW = Math.max(270, Math.min(Math.min(560, window.innerWidth - 20), resizeOriginRef.current.startW + dx));
    const nextH = Math.max(290, Math.min(Math.min(640, window.innerHeight - 110), resizeOriginRef.current.startH + dy));
    const nextDims = { width: nextW, height: nextH };
    latestResizeDimsRef.current = nextDims;
    setResizeDims(nextDims);
  };

  const handleResizePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeOriginRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const finalDims = latestResizeDimsRef.current;
    resizeOriginRef.current = null;
    latestResizeDimsRef.current = null;
    setResizeDims(null);
    if (finalDims) {
      resizeNote(note.id, finalDims.width, finalDims.height);
    }
  };

  // Image & audio upload handlers
  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    for (const file of files) {
      await addMediaFileToNote(note.id, file, 'image', file.name);
    }
  };

  const handleAudioPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    for (const file of files) {
      await addMediaFileToNote(note.id, file, 'audio', file.name);
    }
  };

  // Voice recording via Web MediaRecorder
  const toggleVoiceRecording = async () => {
    if (!editable) return;
    if (recording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('Voice recording is unavailable in this browser — attach an audio file instead');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);
      recordingChunksRef.current = [];
      mediaRecorderRef.current = recorder;
      recordingStartRef.current = Date.now();
      setRecordingSec(0);
      setRecording(true);

      if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSec(Math.floor((Date.now() - recordingStartRef.current) / 1000));
      }, 250);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordingChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        if (recordingTimerRef.current) {
          window.clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const durationSec = Math.max(1, Math.round((Date.now() - recordingStartRef.current) / 1000));
        const blob = new Blob(recordingChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        recordingChunksRef.current = [];
        if (blob.size > 0) {
          await addMediaFileToNote(
            note.id,
            blob,
            'voice',
            `${activePartner.toLowerCase()}-voice-${durationSec}s.webm`,
            durationSec
          );
        }
      };

      recorder.start();
    } catch {
      setRecording(false);
      showToast('Microphone permission denied — you can still attach audio files');
    }
  };

  const imageItems = note.media.filter((m) => m.kind === 'image');
  const audioItems = note.media.filter((m) => m.kind === 'voice' || m.kind === 'audio');

  return (
    <article
      data-testid={`overlay-note-${note.id}`}
      data-author={note.author}
      data-editable={editable ? 'true' : 'false'}
      onPointerDown={() => bringToFront(note.id)}
      className="fixed pointer-events-auto select-none drop-shadow-[0_18px_36px_rgba(32,16,22,0.28)]"
      style={{
        left: `${currentX}px`,
        top: `${currentY}px`,
        width: `${currentW}px`,
        height: `${currentH}px`,
        zIndex: 40 + layout.zIndex,
      }}
    >
      {/* Uploaded Stationery Frame Backdrop */}
      <img
        src={theme.imageUrl}
        alt=""
        aria-hidden="true"
        draggable={false}
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-fill pointer-events-none select-none"
      />

      {/* Top Drag & Action Strip (Positioned cleanly in the upper gingham strip without covering top-left sticker) */}
      <div
        data-testid={`overlay-note-drag-${note.id}`}
        onPointerDown={handleDragPointerDown}
        onPointerMove={handleDragPointerMove}
        onPointerUp={handleDragPointerUp}
        onPointerCancel={handleDragPointerUp}
        className="absolute top-[4.5%] left-[21%] right-[9%] flex items-center justify-between gap-1 px-2.5 py-1 rounded-full cursor-grab active:cursor-grabbing shadow-sm backdrop-blur-sm touch-none z-20"
        style={{
          background: 'rgba(255, 252, 248, 0.94)',
          color: theme.inkColor,
          border: '1px solid rgba(74, 34, 42, 0.12)',
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 shrink-0 opacity-60" />
          <span className="text-[11px] font-extrabold truncate">
            {authorLabel}
          </span>
          {!editable && (
            <span
              className="inline-flex items-center gap-0.5 text-[10px] font-bold shrink-0"
              style={{ color: theme.mutedColor }}
              title={`Read-only note from ${authorLabel}`}
            >
              <Lock className="w-2.5 h-2.5" />
              Read-only
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {editable && (
            <button
              type="button"
              onClick={() => setThemePickerOpen((o) => !o)}
              aria-label="Change note stationery"
              title="Change stationery frame"
              className="w-6 h-6 rounded-full grid place-items-center transition-colors hover:bg-black/10"
              style={{ color: theme.accentColor }}
            >
              <Palette className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setNoteVisibility(note.id, 'read')}
            aria-label="Mark note read and hide"
            title="Mark as Read (hide from screen)"
            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold transition-colors hover:bg-black/10"
            style={{ color: theme.accentColor }}
          >
            <CheckCheck className="w-3 h-3" />
            <span>Read</span>
          </button>
          <button
            type="button"
            onClick={() => setNoteVisibility(note.id, 'saved')}
            aria-label="Save note for later and hide"
            title="Save for Later (hide from screen)"
            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold transition-colors hover:bg-black/10"
            style={{ color: theme.inkColor }}
          >
            <Bookmark className="w-3 h-3" />
            <span>Later</span>
          </button>
          {editable && (
            <button
              type="button"
              onClick={() => deleteNote(note.id)}
              aria-label="Delete note"
              title="Delete note"
              className="w-6 h-6 rounded-full grid place-items-center transition-colors hover:bg-red-500/15 text-red-700"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Stationery Theme Picker Popover (Author Only) */}
      {editable && themePickerOpen && (
        <div
          className="absolute top-[16%] left-[12%] right-[12%] z-30 p-2 rounded-2xl shadow-xl border backdrop-blur-md"
          style={{
            background: 'rgba(255, 253, 250, 0.97)',
            borderColor: 'rgba(74, 34, 42, 0.14)',
            color: theme.inkColor,
          }}
        >
          <div className="flex items-center justify-between px-1 pb-1.5">
            <span className="text-[11px] font-extrabold">Choose note stationery</span>
            <button
              type="button"
              onClick={() => setThemePickerOpen(false)}
              aria-label="Close stationery picker"
              className="w-5 h-5 rounded-full grid place-items-center hover:bg-black/10"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {OVERLAY_NOTE_THEMES.map((t) => {
              const active = t.id === note.theme;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    updateNoteTheme(note.id, t.id);
                    setThemePickerOpen(false);
                  }}
                  className="p-1 rounded-xl border text-center transition-transform hover:scale-[1.03]"
                  style={{
                    borderColor: active ? t.accentColor : 'rgba(0,0,0,0.1)',
                    background: active ? 'rgba(255,235,240,0.7)' : 'white',
                  }}
                >
                  <img
                    src={t.imageUrl}
                    alt={t.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-11 object-contain mx-auto"
                  />
                  <span className="block text-[10px] font-bold truncate mt-0.5">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Lined Paper Content Area (Inset cleanly below top-left corner stickers) */}
      <div
        className="absolute left-[15%] right-[13%] top-[30%] bottom-[16%] flex flex-col rounded-xl overflow-hidden select-text z-10"
        style={{
          color: theme.inkColor,
        }}
      >
        <div className="flex-1 overflow-y-auto px-2 py-1.5 space-y-2.5">
          {/* Text Section */}
          {editable ? (
            <textarea
              data-testid={`overlay-note-textarea-${note.id}`}
              aria-label="Overlay note text"
              value={note.text}
              maxLength={OVERLAY_NOTE_MAX_TEXT}
              onChange={(e) => updateNoteText(note.id, e.target.value)}
              placeholder="Write a note, drop a photo, record a voice note, or add audio…"
              rows={note.media.length > 0 ? 3 : 5}
              className="w-full bg-transparent text-[13.5px] leading-[1.55] font-semibold resize-none focus:outline-none placeholder:opacity-55"
              style={{ color: theme.inkColor }}
            />
          ) : (
            <div
              data-testid={`overlay-note-readonly-${note.id}`}
              className="text-[13.5px] leading-[1.55] font-semibold whitespace-pre-wrap break-words"
              style={{ color: theme.inkColor }}
            >
              {note.text || (
                <span className="italic opacity-65">No text message — view attached media below.</span>
              )}
            </div>
          )}

          {/* Attached Images Grid */}
          {imageItems.length > 0 && (
            <div className={`grid gap-1.5 ${imageItems.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
              {imageItems.map((img) => (
                <div
                  key={img.id}
                  className="relative rounded-xl overflow-hidden border group"
                  style={{
                    background: 'rgba(255,255,255,0.75)',
                    borderColor: 'rgba(74, 34, 42, 0.14)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onPreviewImage(note, img)}
                    className="block w-full text-left"
                    title="View full image"
                  >
                    <img
                      src={img.dataUrl}
                      alt={img.name}
                      referrerPolicy="no-referrer"
                      className="w-full max-h-36 object-cover block"
                    />
                  </button>
                  <div className="flex items-center justify-between gap-1 px-1.5 py-1 bg-white/90 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => downloadMediaItem(img)}
                      aria-label={`Save image ${img.name}`}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-black/10"
                      style={{ color: theme.accentColor }}
                    >
                      <Download className="w-3 h-3" />
                      <span>Save</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => saveImageToMemories(note, img)}
                      aria-label={`Save ${img.name} to Memories`}
                      title="Save photo to Memories"
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md hover:bg-black/10"
                      style={{ color: theme.inkColor }}
                    >
                      <Heart className="w-3 h-3" />
                      <span>Memory</span>
                    </button>
                    {editable && (
                      <button
                        type="button"
                        onClick={() => removeMediaFromNote(note.id, img.id)}
                        aria-label={`Remove ${img.name}`}
                        className="w-5 h-5 rounded-md grid place-items-center text-red-700 hover:bg-red-500/15"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Attached Voice Notes & Audio Clips */}
          {audioItems.length > 0 && (
            <div className="space-y-1.5">
              {audioItems.map((aud) => (
                <div
                  key={aud.id}
                  className="rounded-xl p-2 border space-y-1.5"
                  style={{
                    background: 'rgba(255, 255, 255, 0.86)',
                    borderColor: 'rgba(74, 34, 42, 0.14)',
                  }}
                >
                  <div className="flex items-center justify-between gap-1.5 text-[11px] font-bold">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {aud.kind === 'voice' ? (
                        <Mic className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accentColor }} />
                      ) : (
                        <Music className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accentColor }} />
                      )}
                      <span className="truncate">
                        {aud.kind === 'voice'
                          ? `Voice note${aud.durationSec ? ` (${formatClockSeconds(aud.durationSec)})` : ''}`
                          : aud.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => downloadMediaItem(aud)}
                        aria-label={`Save audio ${aud.name}`}
                        className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold hover:bg-black/10"
                        style={{ color: theme.accentColor }}
                      >
                        <Download className="w-3 h-3" />
                        <span>Save</span>
                      </button>
                      {editable && (
                        <button
                          type="button"
                          onClick={() => removeMediaFromNote(note.id, aud.id)}
                          aria-label={`Remove audio ${aud.name}`}
                          className="w-5 h-5 rounded-full grid place-items-center text-red-700 hover:bg-red-500/15"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <audio
                    controls
                    preload="metadata"
                    src={aud.dataUrl}
                    className="w-full h-8"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Media Toolbar / Read-Only Save Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-1.5 px-2 py-1.5 rounded-xl mt-1 border-t"
          style={{
            background: theme.paperTint,
            borderColor: 'rgba(74, 34, 42, 0.1)',
          }}
        >
          {editable ? (
            <>
              <div className="flex items-center gap-1">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleImagePick}
                  className="hidden"
                  data-testid={`overlay-note-image-input-${note.id}`}
                />
                <input
                  ref={audioInputRef}
                  type="file"
                  accept="audio/*"
                  multiple
                  onChange={handleAudioPick}
                  className="hidden"
                  data-testid={`overlay-note-audio-input-${note.id}`}
                />
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  aria-label="Add image to note"
                  title="Add photo"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-bold transition-colors hover:bg-black/10"
                  style={{ color: theme.inkColor }}
                >
                  <ImagePlus className="w-3.5 h-3.5" style={{ color: theme.accentColor }} />
                  <span>Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => void toggleVoiceRecording()}
                  aria-label={recording ? 'Stop voice recording' : 'Record voice note'}
                  title={recording ? 'Stop recording' : 'Record voice note'}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-bold transition-colors"
                  style={{
                    background: recording ? '#c92a54' : 'transparent',
                    color: recording ? '#ffffff' : theme.inkColor,
                  }}
                >
                  {recording ? (
                    <>
                      <Square className="w-3 h-3 fill-current" />
                      <span className="tabular-nums">{formatClockSeconds(recordingSec)}</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5" style={{ color: theme.accentColor }} />
                      <span>Voice</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  aria-label="Attach audio file"
                  title="Attach audio file"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-bold transition-colors hover:bg-black/10"
                  style={{ color: theme.inkColor }}
                >
                  <Music className="w-3.5 h-3.5" style={{ color: theme.accentColor }} />
                  <span>Audio</span>
                </button>
              </div>
              <span className="text-[10px] font-semibold tabular-nums" style={{ color: theme.mutedColor }}>
                {formatScratchpadTimestamp(note.updatedAt)}
              </span>
            </>
          ) : (
            <>
              <span className="text-[10.5px] font-bold" style={{ color: theme.mutedColor }}>
                From {authorLabel} · {formatScratchpadTimestamp(note.updatedAt)}
              </span>
              {note.media.length > 0 && (
                <button
                  type="button"
                  onClick={() => downloadAllMediaInNote(note)}
                  aria-label="Save all media from note"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold shadow-sm"
                  style={{ background: theme.accentColor, color: '#ffffff' }}
                >
                  <Download className="w-3 h-3" />
                  <span>Save media ({note.media.length})</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Bottom-Right Resize Handle */}
      <div
        data-testid={`overlay-note-resize-${note.id}`}
        onPointerDown={handleResizePointerDown}
        onPointerMove={handleResizePointerMove}
        onPointerUp={handleResizePointerUp}
        onPointerCancel={handleResizePointerUp}
        role="separator"
        aria-label="Resize note"
        title="Drag corner to resize note"
        className="absolute right-[5%] bottom-[5%] w-8 h-8 rounded-full grid place-items-center cursor-nwse-resize touch-none z-20 shadow-sm hover:scale-110 transition-transform"
        style={{
          background: 'rgba(255, 252, 248, 0.92)',
          color: theme.accentColor,
          border: '1px solid rgba(74, 34, 42, 0.16)',
        }}
      >
        <svg viewBox="0 0 12 12" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M4 10L10 4" />
          <path d="M8 10L10 8" />
        </svg>
      </div>
    </article>
  );
}
