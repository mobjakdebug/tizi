import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEmojiIndex, searchEmojis, type RawEmoji } from './emojiPickerIndex';

const SAMPLE: RawEmoji[] = [
  { group: 0, unicode: '😀', label: 'grinning face', tags: ['face', 'grin'] },
  { group: 0, unicode: '❤️', label: 'red heart', tags: ['heart'], shortcodes: ['heart'] },
  { group: 4, unicode: '☕️', label: 'hot beverage', tags: ['coffee', 'drink'] },
  { group: 4, unicode: '👍🏽', label: 'thumbs up medium skin tone' },
  { group: 2, unicode: '👋', label: 'waving hand' },
  { group: 9, unicode: '🇺🇸', label: 'flag United States', tags: ['us', 'flag'] },
];

test('buildEmojiIndex groups emoji into Telegram category order and skips components and skin tones', () => {
  const index = buildEmojiIndex(SAMPLE);

  assert.deepEqual(
    index.categories.map((category) => category.id),
    ['smileys', 'people', 'nature', 'food', 'activity', 'travel', 'objects', 'symbols', 'flags']
  );
  assert.deepEqual(index.categories[0].emojis, ['😀', '❤️']);
  assert.deepEqual(index.categories[3].emojis, ['☕️']);
  assert.deepEqual(index.categories[8].emojis, ['🇺🇸']);
  assert.equal(index.entries.has('👍🏽'), false);
  assert.equal(index.entries.has('👋'), false);
  assert.equal(index.all.length, 4);
});

test('buildEmojiIndex keeps the first occurrence and derives shortcode and search text', () => {
  const index = buildEmojiIndex([
    { group: 0, unicode: '😀', label: 'grinning face', tags: ['smile'] },
    { group: 0, unicode: '😀', label: 'duplicate' },
  ]);

  assert.equal(index.all.length, 1);
  assert.equal(index.entries.get('😀')?.label, 'grinning face');
  assert.equal(index.entries.get('😀')?.shortcode, 'grinning_face');
  assert.match(index.entries.get('😀')?.search ?? '', /smile/);
});

test('searchEmojis matches every term across labels, tags, and shortcodes', () => {
  const index = buildEmojiIndex(SAMPLE);

  assert.deepEqual(
    searchEmojis(index, 'heart').map((entry) => entry.emoji),
    ['❤️']
  );
  assert.deepEqual(
    searchEmojis(index, 'coffee drink').map((entry) => entry.emoji),
    ['☕️']
  );
  assert.deepEqual(
    searchEmojis(index, 'FLAG us').map((entry) => entry.emoji),
    ['🇺🇸']
  );
  assert.deepEqual(searchEmojis(index, '   '), []);
  assert.deepEqual(searchEmojis(index, 'not-a-real-emoji'), []);
});

test('searchEmojis respects the result limit', () => {
  const index = buildEmojiIndex(SAMPLE);
  assert.equal(searchEmojis(index, 'face', 1).length, 1);
});
