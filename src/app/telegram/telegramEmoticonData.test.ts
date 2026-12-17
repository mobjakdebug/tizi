import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TELEGRAM_EMOJI_CATEGORIES,
  deleteLastGrapheme,
  filterEmojiCategories,
  recordRecentEmoji,
} from './telegramEmoticonData';

test('TELEGRAM_EMOJI_CATEGORIES contains rich categorized emojis without duplicates within categories', () => {
  const total = TELEGRAM_EMOJI_CATEGORIES.reduce((acc, c) => acc + c.items.length, 0);
  assert.ok(total >= 140, `Expected at least 140 emojis, got ${total}`);
  for (const cat of TELEGRAM_EMOJI_CATEGORIES) {
    const unique = new Set(cat.items.map((item) => item.emoji));
    assert.equal(unique.size, cat.items.length, `Duplicate emoji found in ${cat.id}`);
  }
});

test('filterEmojiCategories filters accurately by keyword and name', () => {
  const rocketHits = filterEmojiCategories('rocket');
  assert.equal(rocketHits.length, 1);
  assert.equal(rocketHits[0].items[0].emoji, '🚀');

  const securityHits = filterEmojiCategories('quantum');
  assert.ok(
    securityHits.some((c) => c.items.some((e) => e.emoji === '🛡️')),
    'Expected shield emoji when searching quantum'
  );

  const emptyHits = filterEmojiCategories('zzzznonexistent123');
  assert.equal(emptyHits.length, 0);

  const allHits = filterEmojiCategories('   ');
  assert.equal(allHits.length, TELEGRAM_EMOJI_CATEGORIES.length);
});

test('recordRecentEmoji prepends, deduplicates, and bounds recent emoji history', () => {
  let recents: string[] = ['🔥', '🚀', '👍'];
  recents = recordRecentEmoji('👍', recents, 4);
  assert.deepEqual(recents, ['👍', '🔥', '🚀']);

  recents = recordRecentEmoji('💜', recents, 4);
  recents = recordRecentEmoji('✨', recents, 4);
  assert.deepEqual(recents, ['✨', '💜', '👍', '🔥']);
});

test('deleteLastGrapheme removes whole multi-codepoint emojis cleanly', () => {
  assert.equal(deleteLastGrapheme('Hello 😀'), 'Hello ');
  assert.equal(deleteLastGrapheme('Hi ❤️'), 'Hi ');
  assert.equal(deleteLastGrapheme('Go 🫡'), 'Go ');
  assert.equal(deleteLastGrapheme(''), '');
});
