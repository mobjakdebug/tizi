import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterChatsByFolder,
  contrastRatio,
  TELEGRAM_ACCENT_PRESETS,
  formatTelegramDateLabel,
  getTelegramAvatarGradient,
  getTelegramSenderColor,
  groupTimelineMessages,
  resolveDmPartner,
  resolveTelegramTheme,
} from './telegramTheme';
import { RoomItem, SpaceItem, TimelineEvent } from '../../shared/types';

const makePayload = () => ({
  algorithm: 'm.megolm.v1.aes-sha2' as const,
  sessionId: 'sess1',
  ratchetIndex: 1,
  senderDeviceId: 'dev1',
  senderKeyFingerprint: 'fp1',
  iv: '',
  ciphertext: '',
  aad: '',
  mac: '',
});

test('resolveTelegramTheme resolves Night, Tinted, Day, OLED and custom accent presets cleanly', () => {
  const night = resolveTelegramTheme('dark', '#8774E1');
  assert.equal(night.id, 'dark');
  assert.equal(night.isDark, true);
  assert.equal(night.bgPrimary, '#212121');
  assert.equal(night.bgBubbleOut, '#766AC8');

  const day = resolveTelegramTheme('light', '#3390EC');
  assert.equal(day.id, 'light');
  assert.equal(day.isDark, false);
  assert.equal(day.bgPrimary, '#FFFFFF');
  assert.equal(day.bgBubbleOut, '#EFFDDE');

  const tinted = resolveTelegramTheme('silver');
  assert.equal(tinted.bgPrimary, '#17212B');
  assert.equal(tinted.bgChat, '#0E1621');

  const oled = resolveTelegramTheme('oled');
  assert.equal(oled.bgChat, '#000000');
});

test('all theme accents, action labels and outgoing text meet AA text contrast', () => {
  for (const themeId of ['dark', 'silver', 'light', 'oled']) {
    for (const preset of TELEGRAM_ACCENT_PRESETS) {
      const theme = resolveTelegramTheme(themeId, preset.color);
      assert.ok(
        contrastRatio(theme.accent, theme.bgPrimary) >= 4.5,
        `${themeId} ${preset.name} text accent`
      );
      assert.ok(
        contrastRatio('#FFFFFF', theme.accentAction) >= 4.5,
        `${themeId} ${preset.name} action`
      );
      assert.ok(
        contrastRatio(theme.textOnOut, theme.bgBubbleOut) >= 4.5,
        `${themeId} ${preset.name} outgoing`
      );
      assert.ok(
        contrastRatio(theme.textMetaOut, theme.bgBubbleOut) >= 4.5,
        `${themeId} ${preset.name} outgoing metadata`
      );
    }
  }
  assert.equal(
    resolveTelegramTheme('dark', '#not-a-color').accentAction,
    resolveTelegramTheme('dark').accentAction
  );
});

test('groupTimelineMessages groups consecutive messages from the same sender within 5 minutes and splits days', () => {
  const baseTime = new Date(2026, 11, 7, 10, 0, 0).getTime();
  const events: TimelineEvent[] = [
    {
      eventId: 'e1',
      roomId: 'r1',
      senderId: '@alice:tizi',
      type: 'm.room.encrypted',
      msgtype: 'm.text',
      timestamp: baseTime,
      encryptedPayload: makePayload(),
      reactions: {},
    },
    {
      eventId: 'e2',
      roomId: 'r1',
      senderId: '@alice:tizi',
      type: 'm.room.encrypted',
      msgtype: 'm.text',
      timestamp: baseTime + 60_000,
      encryptedPayload: makePayload(),
      reactions: {},
    },
    {
      eventId: 'e3',
      roomId: 'r1',
      senderId: '@bob:tizi',
      type: 'm.room.encrypted',
      msgtype: 'm.text',
      timestamp: baseTime + 120_000,
      encryptedPayload: makePayload(),
      reactions: {},
    },
    {
      eventId: 'e4',
      roomId: 'r1',
      senderId: '@bob:tizi',
      type: 'm.room.encrypted',
      msgtype: 'm.text',
      timestamp: baseTime + 25 * 60 * 60 * 1000,
      encryptedPayload: makePayload(),
      reactions: {},
    },
  ];

  const grouped = groupTimelineMessages(events);
  assert.equal(grouped[0].isFirstInGroup, true);
  assert.equal(grouped[0].isLastInGroup, false);
  assert.equal(grouped[0].showDateDivider, true);

  assert.equal(grouped[1].isFirstInGroup, false);
  assert.equal(grouped[1].isLastInGroup, true);
  assert.equal(grouped[1].showDateDivider, false);

  assert.equal(grouped[2].isFirstInGroup, true);
  assert.equal(grouped[2].isLastInGroup, true);

  assert.equal(grouped[3].showDateDivider, true);
  assert.equal(grouped[3].isFirstInGroup, true);
});

test('filterChatsByFolder filters All, DMs, Server folders, and search queries accurately', () => {
  const spaces: SpaceItem[] = [
    {
      spaceId: 's1',
      name: 'General Server',
      alias: '#general-server',
      topic: 'Main',
      avatarText: 'GS',
      ownerId: 'u1',
      roomIds: ['r1', 'r2'],
      memberIds: ['u1'],
      createdAt: 1,
    },
  ];
  const rooms: RoomItem[] = [
    {
      roomId: 'r1',
      spaceId: 's1',
      name: 'general',
      alias: '#general',
      topic: 'Welcome',
      category: 'Groups',
      isDirect: false,
      isEncrypted: true,
      joinRule: 'public',
      sessionId: 'sess1',
      ratchetGeneration: 1,
      memberIds: ['u1'],
      pinnedEventIds: [],
      isFavorite: false,
      unreadCount: 0,
      highlightCount: 0,
      createdAt: 1,
    },
    {
      roomId: 'r2',
      spaceId: 's1',
      name: 'announcements',
      alias: '#announcements',
      topic: 'News',
      category: 'Groups',
      isDirect: false,
      isEncrypted: true,
      joinRule: 'public',
      sessionId: 'sess2',
      ratchetGeneration: 1,
      memberIds: ['u1'],
      pinnedEventIds: [],
      isFavorite: false,
      unreadCount: 0,
      highlightCount: 0,
      createdAt: 1,
    },
    {
      roomId: 'dm1',
      name: 'Maya Lin',
      alias: '@maya',
      topic: 'Direct chat',
      category: 'Direct',
      isDirect: true,
      directUserId: 'u2',
      isEncrypted: true,
      joinRule: 'invite',
      sessionId: 'sess3',
      ratchetGeneration: 1,
      memberIds: ['u1', 'u2'],
      pinnedEventIds: [],
      isFavorite: false,
      unreadCount: 0,
      highlightCount: 0,
      createdAt: 1,
    },
  ];

  assert.equal(filterChatsByFolder(rooms, spaces, 'all', '').length, 3);
  assert.equal(filterChatsByFolder(rooms, spaces, 'dms', '').length, 1);
  assert.equal(filterChatsByFolder(rooms, spaces, 's1', '').length, 2);
  assert.equal(filterChatsByFolder(rooms, spaces, 's1', 'announ').length, 1);
  assert.equal(filterChatsByFolder(rooms, spaces, 'all', 'maya')[0].roomId, 'dm1');
});

test('formatTelegramDateLabel and deterministic color helpers return stable values', () => {
  const now = new Date(2026, 11, 7, 15, 0, 0).getTime();
  assert.equal(formatTelegramDateLabel(now, now), 'Today');
  assert.equal(formatTelegramDateLabel(now - 24 * 60 * 60 * 1000, now), 'Yesterday');
  assert.equal(getTelegramAvatarGradient('mobjak'), getTelegramAvatarGradient('mobjak'));
  assert.equal(getTelegramSenderColor('maya', true), getTelegramSenderColor('maya', true));
});

test('resolveDmPartner resolves the peer user for both DM initiator and recipient', () => {
  const alice = {
    userId: '@alice:tizi.local',
    username: 'alice',
    displayName: 'Alice Founder',
    avatarColor: '#8774E1',
    statusText: 'Online',
    presence: 'online' as const,
    deviceId: 'D1',
    fingerprint: 'fp1',
    verified: true,
    powerLevel: 100,
    roleIds: ['role_admin'],
    createdAt: 1,
  };
  const bob = {
    userId: '@bob:tizi.local',
    username: 'bob',
    displayName: 'Bob Member',
    avatarColor: '#3390EC',
    statusText: 'Online',
    presence: 'online' as const,
    deviceId: 'D2',
    fingerprint: 'fp2',
    verified: true,
    powerLevel: 0,
    roleIds: ['role_member'],
    createdAt: 2,
  };
  const dmRoom = {
    roomId: '!alice-founder-ab12:tizi.local',
    name: 'Alice Founder',
    alias: '#alice:local',
    topic: 'Direct message with Alice Founder',
    category: 'Direct Messages',
    isDirect: true,
    directUserId: '@alice:tizi.local',
    isEncrypted: true,
    joinRule: 'invite' as const,
    sessionId: 'sess',
    ratchetGeneration: 1,
    memberIds: ['@bob:tizi.local', '@alice:tizi.local'],
    pinnedEventIds: [],
    unreadCount: 0,
    highlightCount: 0,
    createdAt: 3,
  };
  assert.equal(resolveDmPartner(dmRoom, bob, [alice, bob])?.userId, '@alice:tizi.local');
  assert.equal(resolveDmPartner(dmRoom, alice, [alice, bob])?.userId, '@bob:tizi.local');
});
