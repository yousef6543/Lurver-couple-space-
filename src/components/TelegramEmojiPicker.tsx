import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, Smile, Sparkles, X } from 'lucide-react';
import {
  TELEGRAM_EMOJI_CATEGORIES,
  filterTelegramEmojis,
  loadRecentTelegramEmojis,
  rememberTelegramEmoji,
  type TelegramEmojiCategoryId,
} from '../utils/telegramEmojiCatalog';
import { isValidEmojiReaction, normalizeEmojiInput, type TelegramSavedGif } from '../utils/telegramLogic';
import { fetchTelegramSavedGifBlobUrl, fetchTelegramSavedGifs } from '../services/telegramClient';

function SavedGifTile({
  gif,
  getToken,
  onPick,
}: {
  gif: TelegramSavedGif;
  getToken: () => Promise<string | null>;
  onPick: (gif: TelegramSavedGif) => void;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState(gif.mimeType || 'video/mp4');

  useEffect(() => {
    let active = true;
    let created: string | null = null;
    void fetchTelegramSavedGifBlobUrl(getToken, gif.id).then((res) => {
      if (!active) {
        if (res?.url) URL.revokeObjectURL(res.url);
        return;
      }
      if (res) {
        created = res.url;
        setBlobUrl(res.url);
        setMimeType(res.mimeType);
      }
    });
    return () => {
      active = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [getToken, gif.id]);

  return (
    <button
      type="button"
      onClick={() => onPick(gif)}
      aria-label="Send saved GIF"
      className="aspect-square rounded-xl overflow-hidden border hover:scale-[1.03] transition-transform bg-black/10 relative"
      style={{ borderColor: 'var(--line)' }}
    >
      {!blobUrl ? (
        <div className="w-full h-full grid place-items-center text-[10px]" style={{ color: 'var(--mut)' }}>
          GIF
        </div>
      ) : mimeType.startsWith('image/') ? (
        <img src={blobUrl} alt="Saved GIF" className="w-full h-full object-cover" />
      ) : (
        <video
          src={blobUrl}
          autoPlay
          muted
          loop
          playsInline
          className="w-full h-full object-cover pointer-events-none"
        />
      )}
    </button>
  );
}

export function TelegramEmojiPicker({
  mode,
  getToken,
  onSelectEmoji,
  onSelectGif,
  onClose,
}: {
  mode: 'reaction' | 'composer';
  getToken: () => Promise<string | null>;
  onSelectEmoji: (emoji: string) => void;
  onSelectGif?: (gif: TelegramSavedGif) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'emojis' | 'gifs'>('emojis');
  const [category, setCategory] = useState<TelegramEmojiCategoryId>('all');
  const [query, setQuery] = useState('');
  const [customEmoji, setCustomEmoji] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => loadRecentTelegramEmojis());

  const [gifs, setGifs] = useState<TelegramSavedGif[]>([]);
  const [gifsLoading, setGifsLoading] = useState(false);
  const [gifsLoaded, setGifsLoaded] = useState(false);

  const filtered = useMemo(() => filterTelegramEmojis(query, category), [query, category]);

  useEffect(() => {
    if (tab === 'gifs' && !gifsLoaded && !gifsLoading) {
      setGifsLoading(true);
      void fetchTelegramSavedGifs(getToken)
        .then((list) => {
          setGifs(list);
          setGifsLoaded(true);
        })
        .catch(() => {
          setGifsLoaded(true);
        })
        .finally(() => setGifsLoading(false));
    }
  }, [tab, gifsLoaded, gifsLoading, getToken]);

  const pickEmoji = (emoji: string) => {
    const clean = normalizeEmojiInput(emoji);
    if (!clean) return;
    setRecentEmojis(rememberTelegramEmoji(clean));
    onSelectEmoji(clean);
  };

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeEmojiInput(customEmoji);
    if (!clean) {
      setCustomError('Type or paste any emoji first.');
      return;
    }
    if (mode === 'reaction' && !isValidEmojiReaction(clean)) {
      setCustomError('Enter a valid Unicode emoji (for example ❤️‍🔥, 🫶, or 🕌).');
      return;
    }
    setCustomError(null);
    pickEmoji(clean);
    setCustomEmoji('');
  };

  return (
    <div
      data-testid="telegram-emoji-picker"
      className="w-[310px] sm:w-[340px] rounded-2xl border shadow-2xl overflow-hidden flex flex-col"
      style={{ background: 'var(--wall)', borderColor: 'var(--line)', color: 'var(--ink)' }}
    >
      {/* Top Tabs + Close */}
      <div
        className="px-2.5 py-2 border-b flex items-center justify-between gap-2"
        style={{ borderColor: 'var(--line)', background: 'var(--hero)' }}
      >
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab('emojis')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold transition-colors"
            style={{
              background: tab === 'emojis' ? '#229ED9' : 'transparent',
              color: tab === 'emojis' ? '#fff' : 'var(--mut)',
            }}
          >
            <Smile className="w-3.5 h-3.5" />
            <span>{mode === 'reaction' ? 'Any Reaction Emoji' : 'Emojis'}</span>
          </button>
          {onSelectGif && (
            <button
              type="button"
              onClick={() => setTab('gifs')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold transition-colors"
              style={{
                background: tab === 'gifs' ? '#229ED9' : 'transparent',
                color: tab === 'gifs' ? '#fff' : 'var(--mut)',
              }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Saved GIFs</span>
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close emoji picker"
          className="p-1 rounded-full hover:bg-[var(--soft)]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {tab === 'emojis' ? (
        <div className="p-2.5 space-y-2">
          {/* Custom "Any Emoji" Input */}
          <form onSubmit={handleApplyCustom} className="flex items-center gap-1.5">
            <input
              type="text"
              value={customEmoji}
              onChange={(e) => {
                setCustomEmoji(e.target.value);
                setCustomError(null);
              }}
              placeholder="Paste or type ANY emoji (e.g. 🫶, ❤️‍🔥)…"
              aria-label="Custom emoji input"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl text-xs border outline-none"
              style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
            <button
              type="submit"
              className="px-2.5 py-1.5 rounded-xl text-xs font-extrabold text-white bg-[#229ED9] shrink-0"
            >
              Use
            </button>
          </form>
          {customError && <p className="text-[11px] font-semibold text-rose-500">{customError}</p>}

          {/* Search Emojis */}
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--mut)' }}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search emojis (heart, mosque, party…)"
              aria-label="Search emojis"
              className="w-full ps-8 pe-2.5 py-1.5 rounded-xl text-xs border outline-none"
              style={{ background: 'var(--hero)', borderColor: 'var(--line)', color: 'var(--ink)' }}
            />
          </div>

          {/* Categories */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {TELEGRAM_EMOJI_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                title={cat.label}
                className="px-2 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors"
                style={{
                  background: category === cat.id ? 'var(--soft)' : 'transparent',
                  color: category === cat.id ? 'var(--ink)' : 'var(--mut)',
                }}
              >
                {cat.icon} {cat.label}
              </button>
            ))}
          </div>

          {/* Recent Emojis */}
          {!query.trim() && category === 'all' && recentEmojis.length > 0 && (
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider mb-1" style={{ color: 'var(--mut)' }}>
                Recent
              </p>
              <div className="flex flex-wrap gap-1">
                {recentEmojis.slice(0, 10).map((em) => (
                  <button
                    key={`recent-${em}`}
                    type="button"
                    onClick={() => pickEmoji(em)}
                    className="w-8 h-8 rounded-lg hover:bg-[var(--soft)] text-lg grid place-items-center transition-transform hover:scale-110"
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Emoji Grid */}
          <div className="max-h-48 overflow-y-auto grid grid-cols-8 gap-1 pt-0.5">
            {filtered.length === 0 ? (
              <p className="col-span-8 py-6 text-center text-xs" style={{ color: 'var(--mut)' }}>
                No matching emojis — paste any emoji into the box above!
              </p>
            ) : (
              filtered.map((entry) => (
                <button
                  key={`${entry.category}-${entry.emoji}`}
                  type="button"
                  title={entry.name}
                  onClick={() => pickEmoji(entry.emoji)}
                  className="w-8 h-8 rounded-lg hover:bg-[var(--soft)] text-lg grid place-items-center transition-transform hover:scale-110"
                >
                  {entry.emoji}
                </button>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="p-2.5 max-h-64 overflow-y-auto">
          {gifsLoading ? (
            <div className="py-8 text-center text-xs space-y-2" style={{ color: 'var(--mut)' }}>
              <RefreshCw className="w-5 h-5 mx-auto animate-spin text-[#229ED9]" />
              <p>Loading your Telegram Saved GIFs…</p>
            </div>
          ) : gifs.length === 0 ? (
            <p className="py-8 text-center text-xs" style={{ color: 'var(--mut)' }}>
              No saved GIFs on your Telegram account yet.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {gifs.map((gif) => (
                <SavedGifTile
                  key={gif.id}
                  gif={gif}
                  getToken={getToken}
                  onPick={(picked) => onSelectGif?.(picked)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
