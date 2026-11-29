import React, { useRef, useState } from 'react';
import { Globe2, Heart, ImagePlus, LayoutGrid, MapPin, Plus, StickyNote, Trash2, X } from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import { toIsoDate, type SharedMemory } from '../utils/spaceLogic';
import { TopBar } from './TopBar';
import { MemoryWorldBucketMap, PolaroidScrapbookBoard } from './MemoriesScrapbookMap';

const COVER_STYLES: Array<{ bg: string; dark: boolean }> = [
  { bg: 'linear-gradient(135deg, #ffd6de 0%, #f8edd2 100%)', dark: false },
  { bg: 'linear-gradient(135deg, #2d5a47 0%, #163026 100%)', dark: true },
  { bg: 'linear-gradient(135deg, #c72848 0%, #7d0d22 100%)', dark: true },
  { bg: 'linear-gradient(135deg, #f8edd2 0%, #e7c6a2 100%)', dark: false },
];

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 900;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function MemoriesView() {
  const { state, addMemory, toggleFavoriteMemory, deleteMemory, activePartner, resolveSlotLabel } = useSpace();

  const [viewMode, setViewMode] = useState<'gallery' | 'scrapbook' | 'map'>('gallery');
  const [tagFilter, setTagFilter] = useState<'All' | 'Favorites' | SharedMemory['tag']>('All');
  const [composerOpen, setComposerOpen] = useState(false);
  const [lightbox, setLightbox] = useState<SharedMemory | null>(null);

  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [date, setDate] = useState(toIsoDate(new Date()));
  const [tag, setTag] = useState<SharedMemory['tag']>('Everyday');
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const filtered = state.memories.filter((m) => {
    if (tagFilter === 'All') return true;
    if (tagFilter === 'Favorites') return m.favorite;
    return m.tag === tagFilter;
  });

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      setImageUrl(compressed);
    } catch {
      // Ignore bad image
    }
    e.target.value = '';
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addMemory({
      title: title.trim(),
      caption: caption.trim() || 'A little moment worth keeping.',
      location: location.trim() || 'Together',
      date,
      author: activePartner,
      tag,
      favorite: false,
      imageUrl,
    });
    setTitle('');
    setCaption('');
    setImageUrl(undefined);
    setComposerOpen(false);
  };

  return (
    <div className="space-y-[18px]">
      <TopBar subtitle="Shared Memories" />

      <section className="surface-hero p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold">Your little archive</h2>
          <p className="text-sm sm:text-base mt-1" style={{ color: 'var(--mut)' }}>
            {state.memories.length} saved memories — every Sunday breakfast, late call, and milestone.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setComposerOpen((o) => !o)}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-full font-bold text-sm"
          style={{ background: 'var(--soft)', color: 'var(--acc)' }}
        >
          <Plus className="w-4 h-4" />
          {composerOpen ? 'Close form' : 'Add memory'}
        </button>
      </section>

      {composerOpen && (
        <section className="surface-card p-6">
          <form onSubmit={handleCreate} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                placeholder="Memory title (e.g. Rainy evening tea)"
                className="px-4 py-2.5 rounded-full text-sm border"
                style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
              />
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="px-4 py-2.5 rounded-full text-sm border"
                style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Location"
                className="px-4 py-2.5 rounded-full text-sm border"
                style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
              />
              <select
                value={tag}
                onChange={(e) => setTag(e.target.value as SharedMemory['tag'])}
                className="px-4 py-2.5 rounded-full text-sm border"
                style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
              >
                <option value="Everyday">Everyday</option>
                <option value="Food">Food</option>
                <option value="Date">Date</option>
                <option value="Travel">Travel</option>
                <option value="Milestone">Milestone</option>
              </select>
            </div>
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              rows={2}
              placeholder="Write a few lines about this moment…"
              className="w-full px-4 py-3 rounded-2xl text-sm border resize-none"
              style={{ background: 'var(--side)', borderColor: 'var(--line)' }}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <input ref={fileRef} type="file" accept="image/*" hidden onChange={handlePhotoPick} />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold"
                  style={{ background: 'var(--hero)', color: 'var(--acc)' }}
                >
                  <ImagePlus className="w-4 h-4" />
                  {imageUrl ? 'Change photo' : 'Attach photo'}
                </button>
                {imageUrl && (
                  <img src={imageUrl} alt="Preview" className="w-10 h-10 rounded-xl object-cover" />
                )}
              </div>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-full font-bold text-sm"
                style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}
              >
                Save memory
              </button>
            </div>
          </form>
        </section>
      )}

      {/* View Mode Switcher + Tag Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1 p-1 rounded-full border"
          style={{ background: 'var(--card)', borderColor: 'var(--line)' }}
        >
          {(
            [
              { id: 'gallery', label: 'Gallery', icon: LayoutGrid },
              { id: 'scrapbook', label: 'Polaroid Scrapbook', icon: StickyNote },
              { id: 'map', label: 'World Map', icon: Globe2 },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              data-testid={`memories-mode-${id}`}
              onClick={() => setViewMode(id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold transition-colors"
              style={{
                background: viewMode === id ? 'var(--acc)' : 'transparent',
                color: viewMode === id ? 'var(--acc-ink)' : 'var(--ink)',
              }}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {viewMode !== 'map' && (
          <div className="flex flex-wrap gap-1.5">
            {(['All', 'Favorites', 'Food', 'Date', 'Travel', 'Milestone', 'Everyday'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTagFilter(t)}
                className="px-3.5 py-1.5 rounded-full text-xs font-bold"
                style={{
                  background: tagFilter === t ? 'var(--acc)' : 'var(--card)',
                  color: tagFilter === t ? 'var(--acc-ink)' : 'var(--ink)',
                }}
              >
                {t}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Mode Content */}
      {viewMode === 'map' ? (
        <MemoryWorldBucketMap />
      ) : viewMode === 'scrapbook' ? (
        <PolaroidScrapbookBoard memories={filtered} />
      ) : filtered.length === 0 ? (
        <section className="surface-card p-10 text-center space-y-2">
          <p className="text-lg font-extrabold">No memories saved yet</p>
          <p className="text-sm max-w-md mx-auto" style={{ color: 'var(--mut)' }}>
            Capture your favorite moments, photos, and milestones together using the Add memory button above.
          </p>
        </section>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((mem) => {
          const cover = COVER_STYLES[mem.paletteSeed % COVER_STYLES.length];
          return (
          <article key={mem.id} className="surface-card overflow-hidden flex flex-col">
            <button
              type="button"
              onClick={() => setLightbox(mem)}
              className="relative h-48 w-full text-left overflow-hidden"
              style={{
                background: mem.imageUrl ? '#111' : cover.bg,
              }}
            >
              {mem.imageUrl ? (
                <img src={mem.imageUrl} alt={mem.title} className="w-full h-full object-cover" />
              ) : (
                <div
                  className={`w-full h-full p-5 flex flex-col justify-between ${
                    cover.dark ? 'text-white' : 'text-[#3b1c28]'
                  }`}
                >
                  <span
                    className={`inline-block self-start px-3 py-1 rounded-full text-xs font-bold ${
                      cover.dark
                        ? 'bg-black/30 text-white backdrop-blur-xs border border-white/20'
                        : 'bg-white/80 text-[#3b1c28]'
                    }`}
                  >
                    {mem.tag}
                  </span>
                  <div>
                    <p
                      className={`text-2xl font-extrabold leading-tight ${
                        cover.dark ? '[text-shadow:0_1px_8px_rgba(0,0,0,0.35)]' : ''
                      }`}
                    >
                      {mem.title}
                    </p>
                    <p className={`text-xs font-semibold mt-1 ${cover.dark ? 'text-white/85' : 'opacity-80'}`}>
                      {mem.date}
                    </p>
                  </div>
                </div>
              )}
            </button>

            <div className="p-5 flex-1 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-lg font-extrabold">{mem.title}</h3>
                  <button
                    type="button"
                    onClick={() => toggleFavoriteMemory(mem.id)}
                    aria-label="Toggle favorite"
                    className="p-1"
                    style={{ color: mem.favorite ? 'var(--acc)' : 'var(--mut)' }}
                  >
                    <Heart className="w-5 h-5" fill={mem.favorite ? 'currentColor' : 'none'} />
                  </button>
                </div>
                <p className="text-sm mt-1.5" style={{ color: 'var(--mut)' }}>
                  {mem.caption}
                </p>
              </div>

              <div className="flex items-center justify-between pt-3 border-t text-xs" style={{ borderColor: 'var(--line)', color: 'var(--mut)' }}>
                <span className="inline-flex items-center gap-1 truncate">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  {mem.location} · {resolveSlotLabel(mem.author)}
                </span>
                <button
                  type="button"
                  onClick={() => deleteMemory(mem.id)}
                  aria-label={`Delete ${mem.title}`}
                  className="p-1 hover:opacity-80"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </article>
          );
        })}
      </div>
      )}

      {/* Lightbox Modal */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="surface-card max-w-xl w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {lightbox.imageUrl && (
              <img src={lightbox.imageUrl} alt={lightbox.title} className="w-full max-h-[60vh] object-cover" />
            )}
            <div className="p-6 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-2xl font-extrabold">{lightbox.title}</h3>
                  <p className="text-xs font-semibold" style={{ color: 'var(--mut)' }}>
                    {lightbox.date} · {lightbox.location} · Added by {resolveSlotLabel(lightbox.author)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  aria-label="Close"
                  className="w-9 h-9 rounded-full flex items-center justify-center"
                  style={{ background: 'var(--hero)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-base pt-2">{lightbox.caption}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
