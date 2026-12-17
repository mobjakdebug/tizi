export interface EmojiEntry {
  emoji: string;
  name: string;
  keywords: string[];
}

export interface EmojiCategory {
  id:
    | 'smileys'
    | 'animals'
    | 'food'
    | 'activities'
    | 'travel'
    | 'objects'
    | 'symbols';
  label: string;
  items: EmojiEntry[];
}

export const RECENT_EMOJIS_STORAGE_KEY = 'tizi_recent_emojis_v1';

export const TELEGRAM_EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'smileys',
    label: 'Smileys & People',
    items: [
      { emoji: '😀', name: 'grinning face', keywords: ['happy', 'smile', 'joy'] },
      { emoji: '😃', name: 'grinning face big eyes', keywords: ['happy', 'smile'] },
      { emoji: '😄', name: 'grinning face smiling eyes', keywords: ['happy', 'laugh'] },
      { emoji: '😁', name: 'beaming face', keywords: ['grin', 'smile'] },
      { emoji: '😆', name: 'laughing squinting', keywords: ['lol', 'haha'] },
      { emoji: '😅', name: 'grinning sweat', keywords: ['nervous', 'phew'] },
      { emoji: '🤣', name: 'rolling on the floor laughing', keywords: ['rofl', 'lmao', 'funny'] },
      { emoji: '😂', name: 'face with tears of joy', keywords: ['laugh', 'lol', 'funny'] },
      { emoji: '🙂', name: 'slightly smiling face', keywords: ['smile', 'ok'] },
      { emoji: '🙃', name: 'upside down face', keywords: ['silly', 'sarcasm'] },
      { emoji: '😉', name: 'winking face', keywords: ['wink', 'flirt'] },
      { emoji: '😊', name: 'smiling face blushing', keywords: ['blush', 'warm'] },
      { emoji: '😇', name: 'smiling face halo', keywords: ['angel', 'innocent'] },
      { emoji: '🥰', name: 'smiling face hearts', keywords: ['love', 'adore'] },
      { emoji: '😍', name: 'heart eyes', keywords: ['love', 'crush'] },
      { emoji: '🤩', name: 'star struck', keywords: ['wow', 'amazed'] },
      { emoji: '😘', name: 'blowing a kiss', keywords: ['kiss', 'love'] },
      { emoji: '🥹', name: 'holding back tears', keywords: ['touched', 'emotional'] },
      { emoji: '😋', name: 'savoring food', keywords: ['yum', 'tasty'] },
      { emoji: '😛', name: 'face with tongue', keywords: ['playful', 'silly'] },
      { emoji: '😜', name: 'winking tongue', keywords: ['crazy', 'joke'] },
      { emoji: '🤪', name: 'zany face', keywords: ['goofy', 'wild'] },
      { emoji: '🤗', name: 'hugging face', keywords: ['hug', 'warm'] },
      { emoji: '🤭', name: 'hand over mouth', keywords: ['oops', 'giggle'] },
      { emoji: '🤫', name: 'shushing face', keywords: ['quiet', 'secret'] },
      { emoji: '🤔', name: 'thinking face', keywords: ['think', 'hmm', 'wonder'] },
      { emoji: '🫡', name: 'saluting face', keywords: ['salute', 'respect', 'sir'] },
      { emoji: '😐', name: 'neutral face', keywords: ['meh', 'blank'] },
      { emoji: '😏', name: 'smirking face', keywords: ['smirk', 'smug'] },
      { emoji: '🙄', name: 'rolling eyes', keywords: ['eyeroll', 'annoyed'] },
      { emoji: '😌', name: 'relieved face', keywords: ['calm', 'peace'] },
      { emoji: '😴', name: 'sleeping face', keywords: ['sleep', 'zzz', 'tired'] },
      { emoji: '😎', name: 'sunglasses cool', keywords: ['cool', 'chill'] },
      { emoji: '🤓', name: 'nerd face', keywords: ['geek', 'smart'] },
      { emoji: '🥳', name: 'partying face', keywords: ['party', 'celebrate', 'birthday'] },
      { emoji: '🤯', name: 'exploding head', keywords: ['mindblown', 'wow', 'shock'] },
      { emoji: '😳', name: 'flushed face', keywords: ['embarrassed', 'shy'] },
      { emoji: '🥺', name: 'pleading face', keywords: ['puppy', 'please'] },
      { emoji: '😢', name: 'crying face', keywords: ['sad', 'tear'] },
      { emoji: '😭', name: 'loudly crying face', keywords: ['sob', 'sad', 'cry'] },
      { emoji: '😤', name: 'triumph steam nose', keywords: ['angry', 'proud'] },
      { emoji: '😡', name: 'angry pouting face', keywords: ['mad', 'rage'] },
      { emoji: '👍', name: 'thumbs up', keywords: ['like', 'yes', 'ok', 'approve'] },
      { emoji: '👎', name: 'thumbs down', keywords: ['dislike', 'no'] },
      { emoji: '👏', name: 'clapping hands', keywords: ['applause', 'bravo'] },
      { emoji: '🙌', name: 'raising hands', keywords: ['hooray', 'celebrate'] },
      { emoji: '🤝', name: 'handshake', keywords: ['deal', 'agree', 'partner'] },
      { emoji: '🙏', name: 'folded hands', keywords: ['please', 'thank', 'pray'] },
      { emoji: '💪', name: 'flexed biceps', keywords: ['strong', 'gym', 'power'] },
      { emoji: '👋', name: 'waving hand', keywords: ['hello', 'hi', 'bye'] },
      { emoji: '👌', name: 'ok hand', keywords: ['perfect', 'nice'] },
      { emoji: '✌️', name: 'victory hand', keywords: ['peace', 'two'] },
      { emoji: '🤞', name: 'crossed fingers', keywords: ['luck', 'hope'] },
      { emoji: '🫶', name: 'heart hands', keywords: ['love', 'care'] },
      { emoji: '👀', name: 'eyes', keywords: ['look', 'watch', 'seen'] },
      { emoji: '🧠', name: 'brain', keywords: ['smart', 'idea', 'mind'] },
    ],
  },
  {
    id: 'animals',
    label: 'Animals & Nature',
    items: [
      { emoji: '🐶', name: 'dog face', keywords: ['puppy', 'pet'] },
      { emoji: '🐱', name: 'cat face', keywords: ['kitty', 'pet'] },
      { emoji: '🦊', name: 'fox', keywords: ['animal', 'clever'] },
      { emoji: '🐻', name: 'bear', keywords: ['animal', 'cute'] },
      { emoji: '🐼', name: 'panda', keywords: ['bamboo', 'cute'] },
      { emoji: '🦁', name: 'lion', keywords: ['king', 'wild'] },
      { emoji: '🐯', name: 'tiger', keywords: ['cat', 'stripes'] },
      { emoji: '🐸', name: 'frog', keywords: ['toad', 'meme'] },
      { emoji: '🐵', name: 'monkey', keywords: ['ape', 'bananas'] },
      { emoji: '🦄', name: 'unicorn', keywords: ['magic', 'horse'] },
      { emoji: '🐝', name: 'honeybee', keywords: ['bee', 'buzz'] },
      { emoji: '🦋', name: 'butterfly', keywords: ['insect', 'spring'] },
      { emoji: '🐢', name: 'turtle', keywords: ['slow', 'shell'] },
      { emoji: '🐙', name: 'octopus', keywords: ['sea', 'ocean'] },
      { emoji: '🐬', name: 'dolphin', keywords: ['ocean', 'swim'] },
      { emoji: '🦅', name: 'eagle', keywords: ['bird', 'fly'] },
      { emoji: '🌸', name: 'cherry blossom', keywords: ['flower', 'pink'] },
      { emoji: '🌹', name: 'rose', keywords: ['flower', 'love'] },
      { emoji: '🌻', name: 'sunflower', keywords: ['yellow', 'sun'] },
      { emoji: '🌿', name: 'herb leaf', keywords: ['plant', 'green'] },
      { emoji: '🌙', name: 'crescent moon', keywords: ['night', 'sleep'] },
      { emoji: '☀️', name: 'sun', keywords: ['day', 'bright', 'warm'] },
      { emoji: '🌈', name: 'rainbow', keywords: ['color', 'sky'] },
      { emoji: '🌊', name: 'ocean wave', keywords: ['sea', 'water'] },
    ],
  },
  {
    id: 'food',
    label: 'Food & Drink',
    items: [
      { emoji: '☕', name: 'hot beverage coffee', keywords: ['coffee', 'tea', 'morning'] },
      { emoji: '🍵', name: 'teacup', keywords: ['tea', 'matcha', 'green'] },
      { emoji: '🍕', name: 'pizza', keywords: ['cheese', 'slice', 'food'] },
      { emoji: '🍔', name: 'hamburger', keywords: ['burger', 'fastfood'] },
      { emoji: '🍟', name: 'french fries', keywords: ['fries', 'snack'] },
      { emoji: '🌮', name: 'taco', keywords: ['mexican', 'food'] },
      { emoji: '🍣', name: 'sushi', keywords: ['japanese', 'fish'] },
      { emoji: '🍜', name: 'steaming bowl ramen', keywords: ['noodles', 'soup'] },
      { emoji: '🍰', name: 'shortcake', keywords: ['cake', 'dessert', 'birthday'] },
      { emoji: '🍪', name: 'cookie', keywords: ['sweet', 'biscuit'] },
      { emoji: '🍫', name: 'chocolate bar', keywords: ['sweet', 'candy'] },
      { emoji: '🍿', name: 'popcorn', keywords: ['movie', 'snack'] },
      { emoji: '🍎', name: 'red apple', keywords: ['fruit', 'healthy'] },
      { emoji: '🍓', name: 'strawberry', keywords: ['berry', 'fruit'] },
      { emoji: '🍉', name: 'watermelon', keywords: ['summer', 'fruit'] },
      { emoji: '🥑', name: 'avocado', keywords: ['green', 'toast'] },
      { emoji: '🥂', name: 'clinking glasses', keywords: ['cheers', 'toast', 'champagne'] },
      { emoji: '🧃', name: 'juice box', keywords: ['drink', 'juice'] },
    ],
  },
  {
    id: 'activities',
    label: 'Activities & Sports',
    items: [
      { emoji: '🔥', name: 'fire flame', keywords: ['hot', 'lit', 'trending'] },
      { emoji: '🎉', name: 'party popper', keywords: ['celebrate', 'confetti', 'tada'] },
      { emoji: '🎊', name: 'confetti ball', keywords: ['party', 'celebration'] },
      { emoji: '🏆', name: 'trophy', keywords: ['win', 'champion', 'award'] },
      { emoji: '🥇', name: 'first place medal', keywords: ['gold', 'winner'] },
      { emoji: '🎯', name: 'bullseye target', keywords: ['goal', 'aim', 'dart'] },
      { emoji: '🎮', name: 'video game controller', keywords: ['gaming', 'play'] },
      { emoji: '🎲', name: 'game die', keywords: ['dice', 'luck'] },
      { emoji: '🎵', name: 'musical note', keywords: ['music', 'song'] },
      { emoji: '🎧', name: 'headphone', keywords: ['audio', 'music'] },
      { emoji: '⚽', name: 'soccer ball', keywords: ['football', 'sport'] },
      { emoji: '🏀', name: 'basketball', keywords: ['sport', 'hoop'] },
      { emoji: '🎨', name: 'artist palette', keywords: ['art', 'paint', 'design'] },
      { emoji: '🎬', name: 'clapper board', keywords: ['movie', 'film', 'video'] },
      { emoji: '🎁', name: 'wrapped gift', keywords: ['present', 'birthday'] },
      { emoji: '🎈', name: 'balloon', keywords: ['party', 'float'] },
    ],
  },
  {
    id: 'travel',
    label: 'Travel & Places',
    items: [
      { emoji: '🚀', name: 'rocket', keywords: ['launch', 'space', 'ship', 'fast'] },
      { emoji: '✈️', name: 'airplane', keywords: ['flight', 'travel', 'trip'] },
      { emoji: '🚗', name: 'automobile', keywords: ['car', 'drive'] },
      { emoji: '🚕', name: 'taxi', keywords: ['cab', 'ride'] },
      { emoji: '🚲', name: 'bicycle', keywords: ['bike', 'cycle'] },
      { emoji: '⛵', name: 'sailboat', keywords: ['boat', 'sea'] },
      { emoji: '🛸', name: 'flying saucer', keywords: ['ufo', 'alien'] },
      { emoji: '🌍', name: 'globe europe africa', keywords: ['earth', 'world'] },
      { emoji: '🗺️', name: 'world map', keywords: ['travel', 'location'] },
      { emoji: '🏔️', name: 'snow capped mountain', keywords: ['nature', 'hike'] },
      { emoji: '🏖️', name: 'beach umbrella', keywords: ['vacation', 'summer'] },
      { emoji: '🏙️', name: 'cityscape', keywords: ['buildings', 'urban'] },
      { emoji: '🏠', name: 'house', keywords: ['home', 'building'] },
      { emoji: '⛺', name: 'tent', keywords: ['camp', 'outdoor'] },
    ],
  },
  {
    id: 'objects',
    label: 'Objects & Tech',
    items: [
      { emoji: '💻', name: 'laptop', keywords: ['computer', 'code', 'work'] },
      { emoji: '📱', name: 'mobile phone', keywords: ['smartphone', 'cell'] },
      { emoji: '⌨️', name: 'keyboard', keywords: ['type', 'code'] },
      { emoji: '🖥️', name: 'desktop computer', keywords: ['screen', 'monitor'] },
      { emoji: '📷', name: 'camera', keywords: ['photo', 'picture'] },
      { emoji: '🎙️', name: 'studio microphone', keywords: ['voice', 'podcast'] },
      { emoji: '🔒', name: 'locked padlock', keywords: ['security', 'private', 'e2ee', 'encrypted'] },
      { emoji: '🔓', name: 'unlocked', keywords: ['open', 'security'] },
      { emoji: '🔑', name: 'key', keywords: ['password', 'access', 'secret'] },
      { emoji: '🛡️', name: 'shield', keywords: ['defense', 'protect', 'pq', 'quantum'] },
      { emoji: '💎', name: 'gem stone', keywords: ['diamond', 'luxury', 'precious'] },
      { emoji: '💡', name: 'light bulb', keywords: ['idea', 'bright', 'tip'] },
      { emoji: '📌', name: 'pushpin', keywords: ['pin', 'save'] },
      { emoji: '📎', name: 'paperclip', keywords: ['attach', 'file'] },
      { emoji: '📝', name: 'memo', keywords: ['note', 'write'] },
      { emoji: '📦', name: 'package', keywords: ['box', 'delivery'] },
      { emoji: '⏰', name: 'alarm clock', keywords: ['time', 'timer'] },
      { emoji: '🔍', name: 'magnifying glass', keywords: ['search', 'find'] },
    ],
  },
  {
    id: 'symbols',
    label: 'Symbols & Hearts',
    items: [
      { emoji: '❤️', name: 'red heart', keywords: ['love', 'heart', 'like'] },
      { emoji: '💜', name: 'purple heart', keywords: ['love', 'violet', 'telegram'] },
      { emoji: '💙', name: 'blue heart', keywords: ['love', 'blue'] },
      { emoji: '💚', name: 'green heart', keywords: ['love', 'green'] },
      { emoji: '🧡', name: 'orange heart', keywords: ['love', 'orange'] },
      { emoji: '💛', name: 'yellow heart', keywords: ['love', 'yellow'] },
      { emoji: '🤍', name: 'white heart', keywords: ['love', 'pure'] },
      { emoji: '🖤', name: 'black heart', keywords: ['love', 'dark'] },
      { emoji: '💔', name: 'broken heart', keywords: ['sad', 'heartbreak'] },
      { emoji: '✨', name: 'sparkles', keywords: ['magic', 'shine', 'new'] },
      { emoji: '🌟', name: 'glowing star', keywords: ['star', 'awesome'] },
      { emoji: '⚡', name: 'high voltage lightning', keywords: ['fast', 'zap', 'energy'] },
      { emoji: '💯', name: 'hundred points', keywords: ['100', 'perfect', 'true'] },
      { emoji: '✅', name: 'check mark button', keywords: ['done', 'yes', 'verified'] },
      { emoji: '❌', name: 'cross mark', keywords: ['no', 'wrong', 'cancel'] },
      { emoji: '❗', name: 'exclamation mark', keywords: ['alert', 'important'] },
      { emoji: '❓', name: 'question mark', keywords: ['what', 'help'] },
      { emoji: '♻️', name: 'recycling symbol', keywords: ['repeat', 'green'] },
    ],
  },
];

export function recordRecentEmoji(
  emoji: string,
  current: string[],
  max = 24
): string[] {
  if (!emoji) return current;
  const next = [emoji, ...current.filter((item) => item !== emoji)];
  return next.slice(0, Math.max(1, max));
}

export function loadRecentEmojis(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_EMOJIS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, 24);
  } catch {
    return [];
  }
}

export function saveRecentEmojis(list: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECENT_EMOJIS_STORAGE_KEY, JSON.stringify(list.slice(0, 24)));
  } catch {
    // ignore quota errors
  }
}

export function filterEmojiCategories(
  query: string,
  categories: EmojiCategory[] = TELEGRAM_EMOJI_CATEGORIES
): EmojiCategory[] {
  const q = query.trim().toLowerCase();
  if (!q) return categories;
  return categories
    .map((cat) => ({
      ...cat,
      items: cat.items.filter(
        (entry) =>
          entry.emoji === q ||
          entry.name.toLowerCase().includes(q) ||
          cat.label.toLowerCase().includes(q) ||
          entry.keywords.some((kw) => kw.toLowerCase().includes(q))
      ),
    }))
    .filter((cat) => cat.items.length > 0);
}

export function deleteLastGrapheme(text: string): string {
  if (!text) return '';
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    try {
      const SegmenterCtor = (
        Intl as unknown as {
          Segmenter: new (
            locale: string,
            options: { granularity: 'grapheme' }
          ) => { segment(input: string): Iterable<{ segment: string }> };
        }
      ).Segmenter;
      const segmenter = new SegmenterCtor('en', { granularity: 'grapheme' });
      const parts = Array.from(segmenter.segment(text), (s) => s.segment);
      if (parts.length > 0) {
        parts.pop();
        return parts.join('');
      }
    } catch {
      // fall back to code point spread
    }
  }
  const codePoints = Array.from(text);
  codePoints.pop();
  return codePoints.join('');
}
