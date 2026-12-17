import assert from 'node:assert/strict';
import test from 'node:test';
import { TimelineEvent } from '../../shared/types';
import {
  getDownloadableMedia,
  getMessageTextDirection,
  getWelcomeGreetingText,
  isRtlText,
  isSafeDownloadUrl,
} from './telegramMessageHelpers';

test('isRtlText detects Persian and Arabic messages as rtl while keeping English ltr', () => {
  assert.equal(isRtlText('سلام خوبی؟'), true);
  assert.equal(isRtlText('**سلام** چطوری داداش'), true);
  assert.equal(isRtlText('> متن نقل قول فارسی'), true);
  assert.equal(isRtlText('@alice سلام چه خبر؟'), true);
  assert.equal(isRtlText('https://example.com سلام بررسی کن'), true);
  assert.equal(isRtlText('Hello everyone!'), false);
  assert.equal(isRtlText('Hey! Testing **bold** and `سلام`'), false);
  assert.equal(isRtlText('12345'), false);
  assert.equal(isRtlText(''), false);

  assert.equal(getMessageTextDirection('پیام فارسی جدید'), 'rtl');
  assert.equal(getMessageTextDirection('English prose first then فارسی'), 'ltr');
});

test('getWelcomeGreetingText returns DM-specific greeting vs group greeting', () => {
  assert.equal(getWelcomeGreetingText(true), 'Hey!');
  assert.equal(getWelcomeGreetingText(false), 'Hey everyone!');
  assert.equal(getWelcomeGreetingText(undefined), 'Hey everyone!');
});

test('media downloads reject executable schemes and disguised URLs', () => {
  for (const url of [
    'javascript:alert(1)',
    'java\nscript:alert(1)',
    '//untrusted.example/file',
    'https://user:password@example.com/file',
    'file:///etc/passwd',
    ' /file',
    '/\\untrusted.example/file',
    'data:text/html,<script>alert(1)</script>',
  ]) {
    assert.equal(isSafeDownloadUrl(url), false, url);
  }
  for (const url of [
    '/files/report.pdf',
    'https://example.com/file.png',
    'data:image/png;base64,AAAA',
    'blob:https://example.com/123',
  ]) {
    assert.equal(isSafeDownloadUrl(url), true, url);
  }
});

function makeBaseEvent(overrides: Partial<TimelineEvent> = {}): TimelineEvent {
  return {
    eventId: 'evt_test_1',
    roomId: 'room_1',
    senderId: '@alice:tizi',
    type: 'm.room.message',
    msgtype: 'm.text',
    timestamp: 1_700_000_000_000,
    encryptedPayload: {
      algorithm: 'm.megolm.v1.aes-sha2',
      senderKey: 'k',
      sessionId: 's',
      ciphertext: 'c',
      iv: 'i',
    },
    ...overrides,
  };
}

test('getDownloadableMedia extracts file, image, audio, gif, and sticker media and ignores redacted/text', () => {
  assert.equal(getDownloadableMedia(makeBaseEvent()), null);
  assert.equal(
    getDownloadableMedia(
      makeBaseEvent({
        redacted: true,
        attachment: {
          name: 'doc.pdf',
          mimeType: 'application/pdf',
          size: 100,
          dataUrl: 'data:application/pdf;base64,AA==',
        },
      })
    ),
    null
  );

  const imgMedia = getDownloadableMedia(
    makeBaseEvent({
      msgtype: 'm.image',
      attachment: {
        name: 'photo.png',
        mimeType: 'image/png',
        size: 2048,
        dataUrl: 'data:image/png;base64,AA==',
      },
    })
  );
  assert.deepEqual(imgMedia, {
    url: 'data:image/png;base64,AA==',
    filename: 'photo.png',
    label: 'Download Image',
    mimeType: 'image/png',
  });

  const fileMedia = getDownloadableMedia(
    makeBaseEvent({
      msgtype: 'm.file',
      attachment: {
        name: 'report.pdf',
        mimeType: 'application/pdf',
        size: 4096,
        dataUrl: 'data:application/pdf;base64,AA==',
      },
    })
  );
  assert.equal(fileMedia?.label, 'Download File');
  assert.equal(fileMedia?.filename, 'report.pdf');

  const voiceMedia = getDownloadableMedia(
    makeBaseEvent({
      msgtype: 'm.audio',
      attachment: {
        name: 'voice.wav',
        mimeType: 'audio/wav',
        size: 1024,
        dataUrl: 'data:audio/wav;base64,AA==',
      },
    })
  );
  assert.equal(voiceMedia?.label, 'Download Voice');

  const gifMedia = getDownloadableMedia(
    makeBaseEvent({
      gifData: {
        gifId: 'g1',
        title: 'Happy Cat',
        category: 'Reaction',
        url: '/gifs/cat.gif',
        previewUrl: '/gifs/cat.gif',
      },
    })
  );
  assert.deepEqual(gifMedia, {
    url: '/gifs/cat.gif',
    filename: 'Happy_Cat.gif',
    label: 'Download GIF',
    mimeType: 'image/gif',
  });

  const emojiSticker = getDownloadableMedia(
    makeBaseEvent({
      stickerData: { stickerId: 's1', packName: 'Pack', name: 'Wave', svgOrUrl: '👋' },
    })
  );
  assert.equal(emojiSticker, null);

  const urlSticker = getDownloadableMedia(
    makeBaseEvent({
      stickerData: {
        stickerId: 's2',
        packName: 'Pack',
        name: 'Logo',
        svgOrUrl: '/stickers/logo.png',
      },
    })
  );
  assert.equal(urlSticker?.label, 'Download Sticker');
  assert.equal(urlSticker?.filename, 'Logo.png');
});
