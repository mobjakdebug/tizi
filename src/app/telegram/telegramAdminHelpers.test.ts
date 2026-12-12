import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRoleToggleUpdate,
  filterAdminUsers,
  filterNonDirectRooms,
  formatPowerLevelBadge,
  formatStorageSize,
  getDatabaseEngineCards,
  getPresetSqlQueries,
} from './telegramAdminHelpers';
import { DatabaseStatusInfo, RoomItem, ServerRole, UserProfile } from '../../shared/types';

test('getDatabaseEngineCards marks active primary engine and formats Neon vs standard PostgreSQL', () => {
  const status: DatabaseStatusInfo = {
    activeDriver: 'postgres',
    storageBytes: 204800,
    sqlitePath: '/app/applet/data/tizi.sqlite',
    jsonPath: '/app/applet/data/tizi-db.json',
    sqliteConnected: true,
    jsonConnected: true,
    postgresConnected: true,
    mysqlConnected: false,
    isNeon: true,
    postgresMode: 'remote-pool',
    postgresTarget: 'postgresql://user:****@ep-test.neon.tech/neondb',
    lastSyncAt: Date.now(),
    engineVersion: '1.0.0',
    tableCounts: {
      users: 4,
      sessions: 2,
      spaces: 2,
      rooms: 6,
      events: 10,
      roles: 3,
      stickers: 0,
      audit_logs: 1,
    },
  };
  const cards = getDatabaseEngineCards(status);
  assert.equal(cards.length, 4);
  const pg = cards.find((c) => c.id === 'postgres');
  assert.equal(pg?.isPrimary, true);
  assert.equal(pg?.connected, true);
  assert.equal(pg?.name, 'Neon PostgreSQL');
  assert.equal(pg?.modeLabel, 'Remote pg.Pool');
  assert.equal(cards.find((c) => c.id === 'sqlite')?.isPrimary, false);

  const nonNeonCards = getDatabaseEngineCards({ ...status, isNeon: false });
  assert.equal(nonNeonCards.find((c) => c.id === 'postgres')?.name, 'PostgreSQL');
});

test('getPresetSqlQueries adapts Schema Tables preset for Neon/PostgreSQL vs SQLite', () => {
  const pgPresets = getPresetSqlQueries('postgres', true);
  const pgSchema = pgPresets.find((p) => p.label === 'Schema Tables');
  assert.ok(pgSchema);
  assert.match(pgSchema.sql, /information_schema\.tables/);

  const sqlitePresets = getPresetSqlQueries('sqlite', false);
  const sqliteSchema = sqlitePresets.find((p) => p.label === 'Schema Tables');
  assert.ok(sqliteSchema);
  assert.match(sqliteSchema.sql, /sqlite_master/);
});

test('formatStorageSize and formatPowerLevelBadge produce clean tabular labels', () => {
  assert.equal(formatStorageSize(1024), '1.0 KB');
  assert.equal(formatStorageSize(2 * 1024 * 1024), '2.00 MB');
  assert.deepEqual(formatPowerLevelBadge(100, true), {
    label: 'Owner · PL 100',
    tone: 'owner',
  });
  assert.deepEqual(formatPowerLevelBadge(50, false), {
    label: 'Moderator · PL 50',
    tone: 'mod',
  });
  assert.deepEqual(formatPowerLevelBadge(0, false), {
    label: 'Member · PL 0',
    tone: 'member',
  });
});

test('filterAdminUsers and filterNonDirectRooms filter cleanly by query', () => {
  const users: UserProfile[] = [
    {
      userId: '@mobjak:tizi.local',
      username: 'mobjak',
      displayName: 'Mobjak',
      avatarColor: '#8774E1',
      presence: 'online',
      powerLevel: 100,
      roleIds: ['role_admin'],
      deviceId: 'TIZI_MOBJAK',
    },
    {
      userId: '@maya:tizi.local',
      username: 'maya',
      displayName: 'Maya Lin',
      avatarColor: '#3390EC',
      presence: 'online',
      powerLevel: 0,
      roleIds: ['role_member'],
      deviceId: 'TIZI_MAYA',
    },
  ];
  assert.equal(filterAdminUsers(users, 'maya').length, 1);
  assert.equal(filterAdminUsers(users, '').length, 2);

  const rooms: RoomItem[] = [
    {
      roomId: 'r1',
      name: 'general',
      alias: '#general',
      topic: 'Main lounge',
      category: 'Text Channels',
      spaceId: 's1',
      isDirect: false,
      isEncrypted: true,
      ratchetGeneration: 1,
      memberIds: [],
      pinnedEventIds: [],
    },
    {
      roomId: 'dm1',
      name: 'Maya Lin',
      alias: 'dm',
      topic: 'Direct',
      category: 'DMs',
      spaceId: '',
      isDirect: true,
      isEncrypted: true,
      ratchetGeneration: 1,
      memberIds: [],
      pinnedEventIds: [],
    },
  ];
  assert.equal(filterNonDirectRooms(rooms, '').length, 1);
  assert.equal(filterNonDirectRooms(rooms, 'lounge').length, 1);
  assert.equal(filterNonDirectRooms(rooms, 'missing').length, 0);
});

test('computeRoleToggleUpdate computes power level and preserves default member fallback', () => {
  const roles: ServerRole[] = [
    {
      roleId: 'role_member',
      name: 'Member',
      color: '#999',
      powerLevel: 0,
      isDefault: true,
      permissions: {} as ServerRole['permissions'],
    },
    {
      roleId: 'role_moderator',
      name: 'Moderator',
      color: '#31B545',
      powerLevel: 50,
      isDefault: false,
      permissions: {} as ServerRole['permissions'],
    },
  ];
  const added = computeRoleToggleUpdate(['role_member'], 'role_moderator', roles, false);
  assert.deepEqual(added, { roleIds: ['role_member', 'role_moderator'], powerLevel: 50 });

  const emptied = computeRoleToggleUpdate(['role_member'], 'role_member', roles, false);
  assert.deepEqual(emptied, { roleIds: ['role_member'], powerLevel: 0 });
});
