import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampContextMenuPosition,
  estimateContextMenuHeight,
  filterQuickSwitcherTargets,
  getAvailableRoomCategories,
} from './telegramModalHelpers';
import { RoomItem, SpaceItem } from '../../shared/types';

function makeRoom(overrides: Partial<RoomItem> = {}): RoomItem {
  return {
    roomId: '!room1:tizi.local',
    name: 'general',
    alias: '#general:tizi.local',
    topic: 'General discussion',
    category: 'Text Channels',
    spaceId: 'sp_1',
    isDirect: false,
    encrypted: true,
    joinRule: 'public',
    memberIds: ['@alice:tizi.local'],
    pinnedEventIds: [],
    createdAt: 1000,
    ...overrides,
  };
}

function makeSpace(overrides: Partial<SpaceItem> = {}): SpaceItem {
  return {
    spaceId: 'sp_1',
    name: 'Core HQ',
    alias: '#core:tizi.local',
    topic: 'Primary workspace folder',
    avatarText: 'CH',
    roomIds: ['!room1:tizi.local'],
    joinRule: 'public',
    createdAt: 1000,
    ...overrides,
  };
}

test('clampContextMenuPosition keeps menus inside desktop and mobile viewports', () => {
  assert.deepEqual(clampContextMenuPosition(100, 120, 248, 330, 1440, 900), {
    left: 100,
    top: 120,
  });

  // Near bottom-right corner clamps cleanly within margin
  assert.deepEqual(clampContextMenuPosition(1400, 860, 248, 330, 1440, 900), {
    left: 1180,
    top: 558,
  });

  // Message context menu height estimate prevents bottom clipping
  const msgH = estimateContextMenuHeight('message');
  assert.ok(msgH >= 420);
  const clampedMsg = clampContextMenuPosition(900, 620, 248, msgH, 1440, 900);
  assert.ok(clampedMsg.top + msgH <= 900 - 12);

  // Negative / tiny coordinates clamp to minimum margin
  assert.deepEqual(clampContextMenuPosition(-20, 0, 248, 330, 390, 844), {
    left: 12,
    top: 12,
  });
});

test('filterQuickSwitcherTargets filters both rooms and server folders case-insensitively', () => {
  const rooms = [
    makeRoom({ roomId: '!r1', name: 'announcements', topic: 'Release updates', category: 'News' }),
    makeRoom({ roomId: '!r2', name: 'Alice', isDirect: true, topic: 'Direct message' }),
  ];
  const spaces = [
    makeSpace({ spaceId: 'sp_1', name: 'Engineering', topic: 'Build & QA' }),
    makeSpace({ spaceId: 'sp_2', name: 'Design', topic: 'UI Systems' }),
  ];

  const all = filterQuickSwitcherTargets(rooms, spaces, '   ');
  assert.equal(all.rooms.length, 2);
  assert.equal(all.spaces.length, 2);

  const byTopic = filterQuickSwitcherTargets(rooms, spaces, 'release');
  assert.deepEqual(
    byTopic.rooms.map((r) => r.roomId),
    ['!r1']
  );
  assert.equal(byTopic.spaces.length, 0);

  const bySpace = filterQuickSwitcherTargets(rooms, spaces, 'design');
  assert.equal(bySpace.rooms.length, 0);
  assert.deepEqual(
    bySpace.spaces.map((s) => s.spaceId),
    ['sp_2']
  );
});

test('getAvailableRoomCategories deduplicates default, space, room, and custom categories', () => {
  const space = makeSpace({ customCategories: ['Ops', 'General'] });
  const rooms = [
    makeRoom({ category: 'Projects' }),
    makeRoom({ roomId: '!r_dm', isDirect: true, category: 'ShouldNotLeak' }),
    makeRoom({ roomId: '!r_sec', category: 'Security' }),
  ];

  const cats = getAvailableRoomCategories(rooms, space, ['Ops', 'Custom Lab']);
  assert.ok(cats.includes('Text Channels'));
  assert.ok(cats.includes('Ops'));
  assert.ok(cats.includes('Security'));
  assert.ok(cats.includes('Custom Lab'));
  assert.ok(!cats.includes('ShouldNotLeak'));
  assert.equal(new Set(cats).size, cats.length);
});
