import compactEmojis from 'emojibase-data/en/compact.json';
import { buildEmojiIndex, type EmojiIndex, type RawEmoji } from './emojiPickerIndex';

export { searchEmojis } from './emojiPickerIndex';
export type { EmojiEntry } from './emojiPickerIndex';

let cachedIndex: EmojiIndex | null = null;

export function getEmojiIndex(): EmojiIndex {
  if (!cachedIndex) {
    cachedIndex = buildEmojiIndex(compactEmojis as unknown as RawEmoji[]);
  }
  return cachedIndex;
}
