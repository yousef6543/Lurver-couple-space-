export type TelegramEmojiCategoryId =
  | 'all'
  | 'love'
  | 'reactions'
  | 'nature'
  | 'food'
  | 'activities'
  | 'places'
  | 'symbols'
  | 'faith';

export interface TelegramEmojiEntry {
  emoji: string;
  name: string;
  category: Exclude<TelegramEmojiCategoryId, 'all'>;
}

export const TELEGRAM_EMOJI_CATEGORIES: Array<{
  id: TelegramEmojiCategoryId;
  label: string;
  icon: string;
}> = [
  { id: 'all', label: 'All', icon: '✨' },
  { id: 'love', label: 'Smileys', icon: '😊' },
  { id: 'reactions', label: 'Hands', icon: '👍' },
  { id: 'nature', label: 'Nature', icon: '🌸' },
  { id: 'food', label: 'Food', icon: '☕' },
  { id: 'activities', label: 'Fun', icon: '🎉' },
  { id: 'places', label: 'Travel', icon: '✈️' },
  { id: 'symbols', label: 'Symbols', icon: '💎' },
  { id: 'faith', label: 'Faith', icon: '🕌' },
];

export const TELEGRAM_EMOJI_CATALOG: TelegramEmojiEntry[] = [
  // Smileys & Love
  { emoji: '❤️', name: 'red heart love', category: 'love' },
  { emoji: '🩷', name: 'pink heart love', category: 'love' },
  { emoji: '🧡', name: 'orange heart', category: 'love' },
  { emoji: '💛', name: 'yellow heart', category: 'love' },
  { emoji: '💚', name: 'green heart', category: 'love' },
  { emoji: '🩵', name: 'light blue heart', category: 'love' },
  { emoji: '💙', name: 'blue heart', category: 'love' },
  { emoji: '💜', name: 'purple heart', category: 'love' },
  { emoji: '🤍', name: 'white heart pure', category: 'love' },
  { emoji: '🤎', name: 'brown heart', category: 'love' },
  { emoji: '💔', name: 'broken heart', category: 'love' },
  { emoji: '❤️‍🔥', name: 'heart on fire passion', category: 'love' },
  { emoji: '💕', name: 'two hearts', category: 'love' },
  { emoji: '💞', name: 'revolving hearts', category: 'love' },
  { emoji: '💓', name: 'beating heart', category: 'love' },
  { emoji: '💗', name: 'growing heart', category: 'love' },
  { emoji: '💖', name: 'sparkling heart', category: 'love' },
  { emoji: '💘', name: 'heart arrow cupid', category: 'love' },
  { emoji: '🥹', name: 'holding back tears touched', category: 'love' },
  { emoji: '😍', name: 'heart eyes love', category: 'love' },
  { emoji: '🥰', name: 'smiling hearts affectionate', category: 'love' },
  { emoji: '😘', name: 'kiss blowing heart', category: 'love' },
  { emoji: '🤗', name: 'hug hugging face', category: 'love' },
  { emoji: '😊', name: 'blush happy smile', category: 'love' },
  { emoji: '😁', name: 'grin happy teeth', category: 'love' },
  { emoji: '😂', name: 'laugh tears joy', category: 'love' },
  { emoji: '🤣', name: 'rofl laughing hard', category: 'love' },
  { emoji: '😉', name: 'wink', category: 'love' },
  { emoji: '😌', name: 'relieved peaceful', category: 'love' },
  { emoji: '😎', name: 'cool sunglasses', category: 'love' },
  { emoji: '🤩', name: 'star struck excited', category: 'love' },
  { emoji: '🥳', name: 'party celebrate', category: 'love' },
  { emoji: '🤔', name: 'thinking hmm', category: 'love' },
  { emoji: '🤭', name: 'giggle oops', category: 'love' },
  { emoji: '🤫', name: 'shh secret quiet', category: 'love' },
  { emoji: '😮', name: 'wow surprised', category: 'love' },
  { emoji: '😲', name: 'astonished shocked', category: 'love' },
  { emoji: '🥺', name: 'pleading puppy eyes', category: 'love' },
  { emoji: '😢', name: 'crying sad tear', category: 'love' },
  { emoji: '😭', name: 'sobbing loud cry', category: 'love' },
  { emoji: '😴', name: 'sleeping tired zzz', category: 'love' },
  { emoji: '🫠', name: 'melting', category: 'love' },
  { emoji: '🫡', name: 'salute respect', category: 'love' },
  { emoji: '🤯', name: 'mind blown exploding', category: 'love' },
  { emoji: '😤', name: 'huff proud', category: 'love' },
  { emoji: '😡', name: 'angry mad', category: 'love' },
  { emoji: '🤡', name: 'clown', category: 'love' },
  { emoji: '👻', name: 'ghost boo', category: 'love' },

  // Reactions & Gestures
  { emoji: '👍', name: 'thumbs up like yes', category: 'reactions' },
  { emoji: '👎', name: 'thumbs down dislike', category: 'reactions' },
  { emoji: '👏', name: 'clap applause bravo', category: 'reactions' },
  { emoji: '🙏', name: 'pray please thanks dua', category: 'reactions' },
  { emoji: '🫶', name: 'heart hands love', category: 'reactions' },
  { emoji: '🤝', name: 'handshake agree deal', category: 'reactions' },
  { emoji: '👌', name: 'ok perfect', category: 'reactions' },
  { emoji: '✌️', name: 'peace victory', category: 'reactions' },
  { emoji: '🤞', name: 'crossed fingers luck', category: 'reactions' },
  { emoji: '👋', name: 'wave hello bye', category: 'reactions' },
  { emoji: '🫂', name: 'people hugging embrace', category: 'reactions' },
  { emoji: '💪', name: 'muscle strong flex', category: 'reactions' },
  { emoji: '👀', name: 'eyes look watching', category: 'reactions' },
  { emoji: '🧠', name: 'brain smart', category: 'reactions' },
  { emoji: '🙌', name: 'raising hands hooray', category: 'reactions' },
  { emoji: '✍️', name: 'writing note', category: 'reactions' },

  // Nature & Animals
  { emoji: '🌸', name: 'cherry blossom flower', category: 'nature' },
  { emoji: '🌹', name: 'rose flower', category: 'nature' },
  { emoji: '🌷', name: 'tulip flower', category: 'nature' },
  { emoji: '🌻', name: 'sunflower', category: 'nature' },
  { emoji: '🌺', name: 'hibiscus flower', category: 'nature' },
  { emoji: '💐', name: 'bouquet flowers', category: 'nature' },
  { emoji: '🌿', name: 'herb leaf plant', category: 'nature' },
  { emoji: '🍀', name: 'four leaf clover luck', category: 'nature' },
  { emoji: '🌙', name: 'crescent moon night', category: 'nature' },
  { emoji: '⭐', name: 'star', category: 'nature' },
  { emoji: '🌟', name: 'glowing star sparkle', category: 'nature' },
  { emoji: '☀️', name: 'sun sunny', category: 'nature' },
  { emoji: '🌈', name: 'rainbow', category: 'nature' },
  { emoji: '🌊', name: 'ocean wave sea', category: 'nature' },
  { emoji: '🔥', name: 'fire hot lit flame', category: 'nature' },
  { emoji: '❄️', name: 'snowflake cold winter', category: 'nature' },
  { emoji: '🦋', name: 'butterfly', category: 'nature' },
  { emoji: '🐱', name: 'cat kitty', category: 'nature' },
  { emoji: '🐶', name: 'dog puppy', category: 'nature' },
  { emoji: '🐰', name: 'rabbit bunny', category: 'nature' },
  { emoji: '🐼', name: 'panda', category: 'nature' },
  { emoji: '🕊️', name: 'dove peace bird', category: 'nature' },
  { emoji: '🦄', name: 'unicorn', category: 'nature' },

  // Food & Drinks
  { emoji: '☕', name: 'coffee tea cup', category: 'food' },
  { emoji: '🧋', name: 'boba bubble tea', category: 'food' },
  { emoji: '🍵', name: 'matcha green tea', category: 'food' },
  { emoji: '🍓', name: 'strawberry fruit', category: 'food' },
  { emoji: '🍒', name: 'cherries fruit', category: 'food' },
  { emoji: '🍑', name: 'peach fruit', category: 'food' },
  { emoji: '🍉', name: 'watermelon', category: 'food' },
  { emoji: '🍕', name: 'pizza', category: 'food' },
  { emoji: '🍔', name: 'burger', category: 'food' },
  { emoji: '🍟', name: 'fries', category: 'food' },
  { emoji: '🍣', name: 'sushi', category: 'food' },
  { emoji: '🍰', name: 'cake dessert', category: 'food' },
  { emoji: '🎂', name: 'birthday cake', category: 'food' },
  { emoji: '🧁', name: 'cupcake', category: 'food' },
  { emoji: '🍫', name: 'chocolate', category: 'food' },
  { emoji: '🍦', name: 'ice cream', category: 'food' },

  // Activities & Music
  { emoji: '🎉', name: 'party confetti celebrate', category: 'activities' },
  { emoji: '🎊', name: 'confetti ball', category: 'activities' },
  { emoji: '🎈', name: 'balloon', category: 'activities' },
  { emoji: '🎁', name: 'gift present', category: 'activities' },
  { emoji: '🎵', name: 'music note', category: 'activities' },
  { emoji: '🎶', name: 'music notes song', category: 'activities' },
  { emoji: '🎧', name: 'headphones listen', category: 'activities' },
  { emoji: '🎤', name: 'microphone sing', category: 'activities' },
  { emoji: '🎬', name: 'movie cinema', category: 'activities' },
  { emoji: '🎮', name: 'gaming game controller', category: 'activities' },
  { emoji: '🏆', name: 'trophy winner', category: 'activities' },
  { emoji: '🥇', name: 'gold medal first', category: 'activities' },
  { emoji: '⚽', name: 'soccer football', category: 'activities' },
  { emoji: '🏀', name: 'basketball', category: 'activities' },

  // Travel & Places
  { emoji: '✈️', name: 'airplane flight travel', category: 'places' },
  { emoji: '🚗', name: 'car drive', category: 'places' },
  { emoji: '🚆', name: 'train', category: 'places' },
  { emoji: '🏠', name: 'home house', category: 'places' },
  { emoji: '🏖️', name: 'beach vacation', category: 'places' },
  { emoji: '🏔️', name: 'mountain', category: 'places' },
  { emoji: '🌍', name: 'earth world globe', category: 'places' },
  { emoji: '📍', name: 'location pin map', category: 'places' },

  // Objects & Symbols
  { emoji: '✨', name: 'sparkles magic shine', category: 'symbols' },
  { emoji: '💎', name: 'diamond gem', category: 'symbols' },
  { emoji: '👑', name: 'crown king queen', category: 'symbols' },
  { emoji: '💯', name: '100 hundred perfect', category: 'symbols' },
  { emoji: '✅', name: 'check mark done yes', category: 'symbols' },
  { emoji: '❌', name: 'cross wrong no', category: 'symbols' },
  { emoji: '⚡', name: 'lightning fast zap', category: 'symbols' },
  { emoji: '💡', name: 'idea lightbulb', category: 'symbols' },
  { emoji: '📌', name: 'pin pushpin', category: 'symbols' },
  { emoji: '🔔', name: 'bell notification', category: 'symbols' },
  { emoji: '📸', name: 'camera photo', category: 'symbols' },
  { emoji: '📚', name: 'books study', category: 'symbols' },
  { emoji: '💻', name: 'laptop computer code', category: 'symbols' },
  { emoji: '🔒', name: 'lock secure private', category: 'symbols' },
  { emoji: '🗓️', name: 'calendar date', category: 'symbols' },
  { emoji: '⏳', name: 'hourglass wait time', category: 'symbols' },
  { emoji: '♾️', name: 'infinity forever', category: 'symbols' },

  // Faith & Cultural
  { emoji: '🕌', name: 'mosque masjid prayer', category: 'faith' },
  { emoji: '🕋', name: 'kaaba makkah qibla', category: 'faith' },
  { emoji: '📿', name: 'tasbih prayer beads', category: 'faith' },
  { emoji: '☪️', name: 'star and crescent islam', category: 'faith' },
  { emoji: '🤲', name: 'palms up dua prayer', category: 'faith' },
  { emoji: '🌙', name: 'hilal ramadan crescent', category: 'faith' },
  { emoji: '🏮', name: 'lantern fanoos', category: 'faith' },
  { emoji: '🇪🇬', name: 'egypt flag', category: 'faith' },
  { emoji: '🇸🇦', name: 'saudi arabia flag', category: 'faith' },
  { emoji: '🇲🇾', name: 'malaysia flag', category: 'faith' },
  { emoji: '🇦🇪', name: 'uae flag', category: 'faith' },
  { emoji: '🇵🇸', name: 'palestine flag', category: 'faith' },
  { emoji: '🇩🇪', name: 'germany flag', category: 'faith' },
  { emoji: '🇫🇷', name: 'france flag', category: 'faith' },
  { emoji: '🇷🇺', name: 'russia flag', category: 'faith' },
  { emoji: '🇬🇧', name: 'uk flag', category: 'faith' },
  { emoji: '🇺🇸', name: 'usa flag', category: 'faith' },
];

export function filterTelegramEmojis(
  query: string,
  category: TelegramEmojiCategoryId
): TelegramEmojiEntry[] {
  const q = String(query || '').trim().toLowerCase();
  const seen = new Set<string>();
  const results: TelegramEmojiEntry[] = [];

  for (const item of TELEGRAM_EMOJI_CATALOG) {
    if (category !== 'all' && item.category !== category) continue;
    if (q && !item.name.toLowerCase().includes(q) && !item.emoji.includes(q)) continue;
    if (seen.has(item.emoji)) continue;
    seen.add(item.emoji);
    results.push(item);
  }
  return results;
}

export const TELEGRAM_RECENT_EMOJIS_KEY = 'ss-tg-recent-emojis-v1';

export function loadRecentTelegramEmojis(): string[] {
  if (typeof window === 'undefined') return ['❤️', '👍', '🔥', '😂', '😮', '🙏', '🫶', '✨'];
  try {
    const raw = window.localStorage.getItem(TELEGRAM_RECENT_EMOJIS_KEY);
    if (!raw) return ['❤️', '👍', '🔥', '😂', '😮', '🙏', '🫶', '✨'];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return ['❤️', '👍', '🔥', '😂', '😮', '🙏', '🫶', '✨'];
    const clean = parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 16);
    return clean.length > 0 ? clean : ['❤️', '👍', '🔥', '😂', '😮', '🙏', '🫶', '✨'];
  } catch {
    return ['❤️', '👍', '🔥', '😂', '😮', '🙏', '🫶', '✨'];
  }
}

export function rememberTelegramEmoji(emoji: string): string[] {
  const clean = String(emoji || '').trim();
  const current = loadRecentTelegramEmojis();
  if (!clean) return current;
  const next = [clean, ...current.filter((item) => item !== clean)].slice(0, 16);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(TELEGRAM_RECENT_EMOJIS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}
