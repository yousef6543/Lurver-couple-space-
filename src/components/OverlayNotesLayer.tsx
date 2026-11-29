import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCheck,
  Download,
  Eye,
  Heart,
  Image as ImageIcon,
  Lock,
  Mic,
  MousePointerClick,
  Music,
  Plus,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import { useAuth } from '../context/AuthContext';
import { useOverlayNotes } from '../context/OverlayNotesContext';
import {
  NOTE_CARD_COLORS,
  NOTE_TEXT_COLORS,
  OVERLAY_NOTE_STYLES,
  OVERLAY_NOTE_THEMES,
  canEditOverlayNote,
  getDefaultThemeForPartner,
  getNoteVisibilityForPartner,
  getOverlayThemeMeta,
  isDarkHexColor,
  type OverlayMediaItem,
  type OverlayNote,
  type OverlayNoteStyle,
  type OverlayNoteThemeId,
} from '../utils/overlayNotesLogic';
import { formatScratchpadTimestamp } from '../utils/spaceLogic';
import { OverlayNoteCard } from './OverlayNoteCard';

type TrayFilter = 'all' | 'visible' | 'saved' | 'read';

export function OverlayNotesLayer() {
  const { activePartner, activeDisplayName, resolveSlotLabel } = useSpace();
  const { user } = useAuth();
  const {
    notes,
    trayOpen,
    setTrayOpen,
    placingMode,
    setPlacingMode,
    placingTheme,
    placingStyle,
    startPlacingNote,
    addNoteAt,
    setNoteVisibility,
    deleteNote,
    downloadMediaItem,
    saveImageToMemories,
  } = useOverlayNotes();

  const [trayFilter, setTrayFilter] = useState<TrayFilter>('all');
  const [selectedNewTheme, setSelectedNewTheme] = useState<OverlayNoteThemeId>(
    getDefaultThemeForPartner(activePartner)
  );
  const [selectedNewStyle, setSelectedNewStyle] = useState<OverlayNoteStyle>('stationery');
  const [selectedCardColor, setSelectedCardColor] = useState<string>('');
  const [selectedTextColor, setSelectedTextColor] = useState<string>('');
  const [lightbox, setLightbox] = useState<{ note: OverlayNote; item: OverlayMediaItem } | null>(null);

  const visibleNotes = useMemo(
    () => notes.filter((n) => getNoteVisibilityForPartner(n, activePartner) === 'visible'),
    [notes, activePartner]
  );

  const savedCount = useMemo(
    () => notes.filter((n) => getNoteVisibilityForPartner(n, activePartner) === 'saved').length,
    [notes, activePartner]
  );

  const readCount = useMemo(
    () => notes.filter((n) => getNoteVisibilityForPartner(n, activePartner) === 'read').length,
    [notes, activePartner]
  );

  const filteredTrayNotes = useMemo(() => {
    const sorted = [...notes].sort((a, b) => b.updatedAt - a.updatedAt);
    if (trayFilter === 'all') return sorted;
    return sorted.filter((n) => getNoteVisibilityForPartner(n, activePartner) === trayFilter);
  }, [notes, trayFilter, activePartner]);

  const currentStyleDraft = {
    noteStyle: selectedNewStyle,
    cardColor: selectedCardColor || undefined,
    textColor: selectedTextColor || undefined,
  };

  return (
    <>
      {/* Click-Anywhere Placement Layer when placing a new note on a chosen spot */}
      {placingMode && (
        <div
          data-testid="overlay-place-surface"
          onClick={(e) => {
            addNoteAt(
              e.clientX,
              e.clientY,
              placingTheme ?? selectedNewTheme,
              placingStyle ?? currentStyleDraft
            );
          }}
          className="fixed inset-0 z-[70] cursor-crosshair bg-black/20 backdrop-blur-[1px] flex items-start justify-center pt-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-3 px-4 py-2.5 rounded-full shadow-2xl border text-sm font-bold"
            style={{ background: 'var(--card)', color: 'var(--ink)', borderColor: 'var(--line)' }}
          >
            <MousePointerClick className="w-4 h-4" style={{ color: 'var(--acc)' }} />
            <span>Tap anywhere on screen to leave your note</span>
            <button
              type="button"
              onClick={() => setPlacingMode(false)}
              className="px-2.5 py-1 rounded-full text-xs font-extrabold"
              style={{ background: 'var(--soft)', color: 'var(--acc)' }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Global Always-On Overlay Canvas (renders across ALL pages) */}
      <div className="fixed inset-0 pointer-events-none z-40" aria-label="Floating overlay notes">
        {visibleNotes.map((note) => (
          <OverlayNoteCard
            key={note.id}
            note={note}
            onPreviewImage={(n, item) => setLightbox({ note: n, item })}
          />
        ))}
      </div>

      {/* Compact Floating Notes Dock (always reachable above Persistent Music Bar) */}
      <div className="fixed right-3 sm:right-4 bottom-[94px] z-40 flex items-center gap-2 pointer-events-auto">
        <button
          type="button"
          data-testid="overlay-notes-tray-btn"
          onClick={() => setTrayOpen(!trayOpen)}
          aria-label="Open overlay notes tray"
          className="glass-pill inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-extrabold transition-transform hover:scale-[1.02]"
          style={{ color: 'var(--ink)' }}
        >
          <StickyNote className="w-4 h-4" style={{ color: 'var(--acc)' }} />
          <span>Notes</span>
          <span className="tabular-nums opacity-80">
            {visibleNotes.length}/{notes.length}
          </span>
        </button>

        <button
          type="button"
          data-testid="overlay-notes-new-btn"
          onClick={() =>
            addNoteAt(undefined, undefined, getDefaultThemeForPartner(activePartner), currentStyleDraft)
          }
          aria-label="Leave a new floating note"
          title="Leave a new floating note on screen"
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-extrabold shadow-lg transition-transform hover:scale-[1.02]"
          style={{
            background: 'var(--acc)',
            color: 'var(--acc-ink)',
          }}
        >
          <Plus className="w-4 h-4" />
          <span>New Note</span>
        </button>
      </div>

      {/* Notes Manager Drawer (Saved for Later, Read, On Screen, Style/Color & 6-Frame Picker) */}
      {trayOpen && (
        <div
          className="fixed inset-0 z-[65] bg-black/35 backdrop-blur-[2px] flex justify-end"
          onClick={() => setTrayOpen(false)}
        >
          <aside
            data-testid="overlay-notes-drawer"
            onClick={(e) => e.stopPropagation()}
            className="glass-popover w-full max-w-[400px] h-full border-y-0 border-r-0 flex flex-col overflow-hidden"
            style={{ color: 'var(--ink)' }}
          >
            {/* Header */}
            <div
              className="flex items-center justify-between gap-2 px-5 py-4 border-b"
              style={{ borderColor: 'var(--line)' }}
            >
              <div>
                <h2 className="text-lg font-extrabold tracking-tight">Floating Notes</h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--mut)' }}>
                  Visible everywhere · Writing as <strong>{activeDisplayName}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTrayOpen(false)}
                aria-label="Close floating notes drawer"
                className="w-9 h-9 rounded-full grid place-items-center"
                style={{ background: 'var(--hero)', color: 'var(--ink)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Leave a Note Style, Colors & Stationery Picker */}
            <div className="px-5 py-4 border-b space-y-3" style={{ borderColor: 'var(--line)' }}>
              <p className="text-xs font-bold" style={{ color: 'var(--mut)' }}>
                Choose note style, card color &amp; text color
              </p>

              {/* Style Switcher */}
              <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Note card style">
                {OVERLAY_NOTE_STYLES.map((st) => {
                  const selected = selectedNewStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      data-testid={`drawer-note-style-${st.id}`}
                      onClick={() => {
                        setSelectedNewStyle(st.id);
                        if (st.id === 'sticky' && !selectedCardColor) {
                          setSelectedCardColor('#fff59d');
                        }
                      }}
                      className="px-2 py-2 rounded-xl border text-center transition-colors"
                      style={{
                        borderColor: selected ? 'var(--acc)' : 'var(--line)',
                        background: selected ? 'var(--soft)' : 'var(--hero)',
                      }}
                    >
                      <span className="block text-xs font-extrabold">{st.label}</span>
                      <span className="block text-[10px] opacity-75">{st.description}</span>
                    </button>
                  );
                })}
              </div>

              {/* Card Color & Text Color Row */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                    <span>Card Color</span>
                    {selectedCardColor && (
                      <button type="button" onClick={() => setSelectedCardColor('')} className="underline">
                        Auto
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {NOTE_CARD_COLORS.slice(0, 6).map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.label}
                        aria-label={`New note card color ${c.label}`}
                        onClick={() => setSelectedCardColor(c.hex)}
                        className="w-5 h-5 rounded-full border"
                        style={{
                          background: c.hex,
                          borderColor: selectedCardColor === c.hex ? 'var(--acc)' : 'rgba(0,0,0,0.2)',
                          boxShadow: selectedCardColor === c.hex ? '0 0 0 2px var(--acc)' : undefined,
                        }}
                      />
                    ))}
                    <label
                      className="w-5 h-5 rounded-full border grid place-items-center cursor-pointer text-[10px] font-bold"
                      style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                      title="Custom card color"
                    >
                      +
                      <input
                        type="color"
                        value={selectedCardColor || '#fff59d'}
                        onChange={(e) => setSelectedCardColor(e.target.value)}
                        className="sr-only"
                        aria-label="New note custom card color"
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--mut)' }}>
                    <span>Text Color</span>
                    {selectedTextColor && (
                      <button type="button" onClick={() => setSelectedTextColor('')} className="underline">
                        Auto
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {NOTE_TEXT_COLORS.slice(0, 6).map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.label}
                        aria-label={`New note text color ${c.label}`}
                        onClick={() => setSelectedTextColor(c.hex)}
                        className="w-5 h-5 rounded-full border flex items-center justify-center text-[9px] font-extrabold"
                        style={{
                          background: c.hex,
                          color: isDarkHexColor(c.hex) ? '#ffffff' : '#1f2937',
                          borderColor: selectedTextColor === c.hex ? 'var(--acc)' : 'rgba(0,0,0,0.2)',
                          boxShadow: selectedTextColor === c.hex ? '0 0 0 2px var(--acc)' : undefined,
                        }}
                      >
                        A
                      </button>
                    ))}
                    <label
                      className="w-5 h-5 rounded-full border grid place-items-center cursor-pointer text-[10px] font-bold"
                      style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                      title="Custom text color"
                    >
                      +
                      <input
                        type="color"
                        value={selectedTextColor || '#2d2428'}
                        onChange={(e) => setSelectedTextColor(e.target.value)}
                        className="sr-only"
                        aria-label="New note custom text color"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {selectedNewStyle === 'stationery' && (
                <div className="grid grid-cols-3 gap-2">
                  {OVERLAY_NOTE_THEMES.map((t) => {
                    const selected = selectedNewTheme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedNewTheme(t.id)}
                        className="p-1.5 rounded-xl border text-center transition-transform hover:scale-[1.02]"
                        style={{
                          borderColor: selected ? 'var(--acc)' : 'var(--line)',
                          background: selected ? 'var(--soft)' : 'var(--hero)',
                        }}
                      >
                        <img
                          src={t.imageUrl}
                          alt={t.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-11 object-contain mx-auto"
                        />
                        <span className="block text-[10.5px] font-bold truncate mt-1">{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="drawer-drop-note-btn"
                  onClick={() => {
                    addNoteAt(undefined, undefined, selectedNewTheme, currentStyleDraft);
                    setTrayOpen(false);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full text-xs font-extrabold"
                  style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Drop Note Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => startPlacingNote(selectedNewTheme, currentStyleDraft)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full text-xs font-extrabold border"
                  style={{ background: 'var(--hero)', color: 'var(--ink)', borderColor: 'var(--line)' }}
                >
                  <MousePointerClick className="w-3.5 h-3.5" style={{ color: 'var(--acc)' }} />
                  <span>Tap Spot to Place</span>
                </button>
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="px-5 pt-3 pb-2 flex items-center gap-1.5 overflow-x-auto">
              {(
                [
                  { id: 'all', label: `All (${notes.length})` },
                  { id: 'visible', label: `On Screen (${visibleNotes.length})` },
                  { id: 'saved', label: `Saved (${savedCount})` },
                  { id: 'read', label: `Read (${readCount})` },
                ] as const
              ).map((tab) => {
                const active = trayFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTrayFilter(tab.id)}
                    className="px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0"
                    style={{
                      background: active ? 'var(--acc)' : 'var(--wall)',
                      color: active ? 'var(--acc-ink)' : 'var(--ink)',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Notes List */}
            <div className="flex-1 overflow-y-auto px-5 py-3 space-y-3 pb-24">
              {filteredTrayNotes.length === 0 ? (
                <div
                  className="p-6 rounded-2xl text-center text-sm font-semibold"
                  style={{ background: 'var(--hero)', color: 'var(--mut)' }}
                >
                  No notes in this view yet.
                </div>
              ) : (
                filteredTrayNotes.map((note) => {
                  const vis = getNoteVisibilityForPartner(note, activePartner);
                  const themeMeta = getOverlayThemeMeta(note.theme);
                  const editable = canEditOverlayNote(note, activePartner, user?.uid);
                  const imgCount = note.media.filter((m) => m.kind === 'image').length;
                  const voiceCount = note.media.filter((m) => m.kind === 'voice').length;
                  const audioCount = note.media.filter((m) => m.kind === 'audio').length;

                  return (
                    <div
                      key={note.id}
                      className="rounded-2xl p-3.5 border space-y-2.5"
                      style={{ background: 'var(--hero)', borderColor: 'var(--line)' }}
                    >
                      <div className="flex items-start gap-3">
                        <img
                          src={themeMeta.imageUrl}
                          alt={themeMeta.label}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 object-contain shrink-0 rounded-lg"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold">
                              {resolveSlotLabel(note.author)}
                              {!editable && (
                                <span className="inline-flex items-center gap-0.5 ml-1.5 font-semibold opacity-70">
                                  <Lock className="w-2.5 h-2.5" /> Read-only
                                </span>
                              )}
                            </span>
                            <span className="text-[11px] font-semibold" style={{ color: 'var(--mut)' }}>
                              {formatScratchpadTimestamp(note.updatedAt)}
                            </span>
                          </div>
                          <p className="text-sm font-semibold line-clamp-2 mt-1">
                            {note.text || '(Media note)'}
                          </p>
                          {(imgCount > 0 || voiceCount > 0 || audioCount > 0) && (
                            <div
                              className="flex flex-wrap items-center gap-2.5 mt-1.5 text-[11px] font-bold"
                              style={{ color: 'var(--mut)' }}
                            >
                              {imgCount > 0 && (
                                <span className="inline-flex items-center gap-1">
                                  <ImageIcon className="w-3 h-3" /> {imgCount} photo{imgCount > 1 ? 's' : ''}
                                </span>
                              )}
                              {voiceCount > 0 && (
                                <span className="inline-flex items-center gap-1">
                                  <Mic className="w-3 h-3" /> {voiceCount} voice
                                </span>
                              )}
                              {audioCount > 0 && (
                                <span className="inline-flex items-center gap-1">
                                  <Music className="w-3 h-3" /> {audioCount} audio
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: 'var(--line)' }}>
                        <span className="text-[11px] font-bold" style={{ color: 'var(--mut)' }}>
                          {vis === 'visible' ? 'On screen' : vis === 'saved' ? 'Saved for later' : 'Marked read'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {vis !== 'visible' ? (
                            <button
                              type="button"
                              onClick={() => setNoteVisibility(note.id, 'visible')}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold"
                              style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                            >
                              <Eye className="w-3 h-3" />
                              <span>Show on screen</span>
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => setNoteVisibility(note.id, 'read')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold"
                                style={{ background: 'var(--card)', color: 'var(--acc)' }}
                              >
                                <CheckCheck className="w-3 h-3" />
                                <span>Read</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setNoteVisibility(note.id, 'saved')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold"
                                style={{ background: 'var(--card)', color: 'var(--ink)' }}
                              >
                                <Bookmark className="w-3 h-3" />
                                <span>Later</span>
                              </button>
                            </>
                          )}
                          {editable && (
                            <button
                              type="button"
                              onClick={() => deleteNote(note.id)}
                              aria-label="Delete note"
                              className="w-7 h-7 rounded-full grid place-items-center text-red-600 hover:bg-red-500/15"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Full-Size Image Lightbox with Save / Save to Memories */}
      {lightbox && (
        <div
          className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-popover max-w-3xl w-full rounded-3xl overflow-hidden"
            style={{ color: 'var(--ink)' }}
          >
            <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b" style={{ borderColor: 'var(--line)' }}>
              <div className="min-w-0">
                <p className="text-sm font-extrabold truncate">{lightbox.item.name}</p>
                <p className="text-xs" style={{ color: 'var(--mut)' }}>
                  Shared in {resolveSlotLabel(lightbox.note.author)}’s floating note
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => downloadMediaItem(lightbox.item)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold"
                  style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Save Image</span>
                </button>
                <button
                  type="button"
                  onClick={() => saveImageToMemories(lightbox.note, lightbox.item)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold"
                  style={{ background: 'var(--soft)', color: 'var(--acc)' }}
                >
                  <Heart className="w-3.5 h-3.5" />
                  <span>To Memories</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  aria-label="Close image preview"
                  className="w-8 h-8 rounded-full grid place-items-center"
                  style={{ background: 'var(--hero)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="bg-black/90 flex items-center justify-center max-h-[75vh] overflow-hidden">
              <img
                src={lightbox.item.dataUrl}
                alt={lightbox.item.name}
                referrerPolicy="no-referrer"
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
