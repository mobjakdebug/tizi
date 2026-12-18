export type RawEmoji = {
  group?: number;
  unicode?: string;
  label?: string;
  annotation?: string;
  tags?: string[];
  shortcodes?: string[];
};

export type EmojiEntry = {
  emoji: string;
  label: string;
  shortcode: string;
  search: string;
};

export type EmojiCategoryData = {
  id: string;
  label: string;
  icon: string;
  emojis: string[];
};

export type EmojiIndex = {
  categories: EmojiCategoryData[];
  entries: Map<string, EmojiEntry>;
  all: EmojiEntry[];
};

// Order and grouping follow Telegram Web A's emoji picker categories.
const CATEGORY_DEFS = [
  { group: 0, id: 'smileys', label: 'Smileys & Emotion', icon: '😀' },
  { group: 1, id: 'people', label: 'People & Body', icon: '👍' },
  { group: 3, id: 'nature', label: 'Animals & Nature', icon: '🐻' },
  { group: 4, id: 'food', label: 'Food & Drink', icon: '🍔' },
  { group: 6, id: 'activity', label: 'Activity', icon: '⚽' },
  { group: 5, id: 'travel', label: 'Travel & Places', icon: '🚗' },
  { group: 7, id: 'objects', label: 'Objects', icon: '💡' },
  { group: 8, id: 'symbols', label: 'Symbols', icon: '❤️' },
  { group: 9, id: 'flags', label: 'Flags', icon: '🏳️' },
];

const SKIN_TONE_MODIFIER = /[\u{1F3FB}-\u{1F3FF}]/u;

export function buildEmojiIndex(list: RawEmoji[]): EmojiIndex {
  const entries = new Map<string, EmojiEntry>();
  const categories: EmojiCategoryData[] = CATEGORY_DEFS.map((def) => ({
    id: def.id,
    label: def.label,
    icon: def.icon,
    emojis: [],
  }));
  const categoryByGroup = new Map(CATEGORY_DEFS.map((def, index) => [def.group, categories[index]]));

  for (const raw of list) {
    if (typeof raw.group !== 'number' || !raw.unicode) continue;
    const category = categoryByGroup.get(raw.group);
    if (!category) continue;
    if (SKIN_TONE_MODIFIER.test(raw.unicode)) continue;
    if (entries.has(raw.unicode)) continue;

    const label = raw.label || raw.annotation || raw.unicode;
    const shortcode = raw.shortcodes?.[0] || label.toLowerCase().replace(/\s+/g, '_');
    const keywords = [
      label,
      raw.annotation,
      ...(raw.shortcodes ?? []),
      ...(raw.tags ?? []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    entries.set(raw.unicode, {
      emoji: raw.unicode,
      label,
      shortcode,
      search: keywords,
    });
    category.emojis.push(raw.unicode);
  }

  const all = categories.flatMap((category) =>
    category.emojis.map((emoji) => entries.get(emoji)).filter((entry): entry is EmojiEntry => Boolean(entry))
  );

  return { categories, entries, all };
}

export function searchEmojis(index: EmojiIndex, query: string, limit = 120): EmojiEntry[] {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];

  const results: EmojiEntry[] = [];
  for (const entry of index.all) {
    if (terms.every((term) => entry.search.includes(term))) {
      results.push(entry);
      if (results.length >= limit) break;
    }
  }
  return results;
}
