import test from 'node:test';
import assert from 'node:assert/strict';
import { isNearTimelineBottom, shouldSendOnEnter } from './telegramUx';

test('Enter sends, but Shift+Enter and IME composition never send', () => {
  assert.equal(shouldSendOnEnter({ key: 'Enter', shiftKey: false, isComposing: false }), true);
  assert.equal(shouldSendOnEnter({ key: 'Enter', shiftKey: true, isComposing: false }), false);
  assert.equal(shouldSendOnEnter({ key: 'Enter', shiftKey: false, isComposing: true }), false);
  assert.equal(
    shouldSendOnEnter({ key: 'Enter', shiftKey: false, isComposing: false, keyCode: 229 }),
    false
  );
});

test('reading older messages does not count as following the live timeline', () => {
  assert.equal(isNearTimelineBottom(1000, 0, 400), false);
  assert.equal(isNearTimelineBottom(1000, 550, 400), true);
});
