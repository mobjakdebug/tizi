import {
  DatabaseDriverType,
  DatabaseStatusInfo,
  RolePermissions,
  RoomItem,
  ServerRole,
  UserProfile,
} from '../../shared/types';

export const PRESET_SQL_QUERIES: Array<{ label: string; sql: string }> = [
  {
    label: 'All Users',
    sql: 'SELECT user_id, username, display_name, power_level, device_id FROM users ORDER BY created_at ASC;',
  },
  {
    label: 'All Channels',
    sql: 'SELECT room_id, name, alias, category, is_direct, ratchet_generation FROM rooms;',
  },
  {
    label: 'Recent Events',
    sql: 'SELECT event_id, room_id, sender_id, msgtype, timestamp FROM events ORDER BY timestamp DESC LIMIT 15;',
  },
  {
    label: 'Roles & Levels',
    sql: 'SELECT role_id, name, power_level FROM roles ORDER BY power_level DESC;',
  },
  {
    label: 'Schema Tables',
    sql: "SELECT name, type FROM sqlite_master WHERE type='table' ORDER BY name;",
  },
];

export function getPresetSqlQueries(
  driver: DatabaseDriverType = 'sqlite',
  isNeon = false
): Array<{ label: string; sql: string }> {
  if (driver === 'postgres' || isNeon) {
    return [
      ...PRESET_SQL_QUERIES.slice(0, 4),
      {
        label: 'Schema Tables',
        sql: "SELECT table_name AS name, table_type AS type FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name ASC;",
      },
    ];
  }
  return PRESET_SQL_QUERIES;
}

export const PERMISSION_DESCRIPTIONS: Record<
  keyof RolePermissions,
  { label: string; summary: string }
> = {
  sendMessages: {
    label: 'Send Messages',
    summary: 'Post encrypted text, replies, and polls in channels',
  },
  sendStickersGifs: {
    label: 'Stickers & GIFs',
    summary: 'Send custom stickers, GIFs, and emoji reactions',
  },
  attachFiles: {
    label: 'Attach Files & Voice',
    summary: 'Upload images, documents, and voice notes',
  },
  pinMessages: {
    label: 'Pin Messages',
    summary: 'Pin or unpin important messages to chat headers',
  },
  deleteOthersMessages: {
    label: 'Delete Others Messages',
    summary: 'Redact messages sent by other members in any chat',
  },
  manageRooms: {
    label: 'Manage Channels',
    summary: 'Create, rename, delete, or change rules on channels',
  },
  manageRoles: {
    label: 'Manage Roles',
    summary: 'Create roles and toggle server-wide permission rules',
  },
  kickBanMembers: {
    label: 'Moderate Members',
    summary: 'Suspend accounts or restrict member access',
  },
  changeBanners: {
    label: 'Customize Media',
    summary: 'Update room icons, banners, and visual appearance',
  },
  adminPanel: {
    label: 'Server Admin Console',
    summary: 'Access database drivers, SQL runner, and rule governance',
  },
};

export interface DatabaseEngineCardData {
  id: DatabaseDriverType;
  name: string;
  connected: boolean;
  isPrimary: boolean;
  modeLabel: string;
  endpoint: string;
}

export function getDatabaseEngineCards(
  dbStatus: DatabaseStatusInfo | null
): DatabaseEngineCardData[] {
  const active = dbStatus?.activeDriver || 'sqlite';
  const pgName = dbStatus?.isNeon ? 'Neon PostgreSQL' : 'PostgreSQL';
  return [
    {
      id: 'sqlite',
      name: 'SQLite WAL',
      connected: dbStatus?.sqliteConnected !== false,
      isPrimary: active === 'sqlite',
      modeLabel: 'Embedded WAL Engine',
      endpoint: dbStatus?.sqlitePath || '/app/applet/data/tizi.sqlite',
    },
    {
      id: 'postgres',
      name: pgName,
      connected: Boolean(dbStatus?.postgresConnected),
      isPrimary: active === 'postgres',
      modeLabel:
        dbStatus?.postgresMode === 'remote-pool' ? 'Remote pg.Pool' : 'SQL Mirror Ready',
      endpoint:
        dbStatus?.postgresTarget ||
        dbStatus?.postgresUrlMasked ||
        'postgresql://tizi_admin:****@127.0.0.1:5432/tizi_db',
    },
    {
      id: 'mysql',
      name: 'MySQL',
      connected: Boolean(dbStatus?.mysqlConnected),
      isPrimary: active === 'mysql',
      modeLabel:
        dbStatus?.mysqlMode === 'remote-pool'
          ? 'MariaDB · mysql2 Pool'
          : 'MariaDB · SQL Mirror Ready',
      endpoint:
        dbStatus?.mysqlTarget ||
        dbStatus?.mysqlUrlMasked ||
        'mysql://tizi_admin:****@127.0.0.1:3306/tizi_db',
    },
    {
      id: 'json',
      name: 'JSON Store',
      connected: dbStatus?.jsonConnected !== false,
      isPrimary: active === 'json',
      modeLabel: 'Atomic Snapshot File',
      endpoint: dbStatus?.jsonPath || '/app/applet/data/tizi-db.json',
    },
  ];
}

export function formatStorageSize(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe >= 1024 * 1024) {
    return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(safe / 1024).toFixed(1)} KB`;
}

export function formatPowerLevelBadge(
  powerLevel: number,
  isSoleOwner: boolean
): { label: string; tone: 'owner' | 'mod' | 'member' } {
  if (isSoleOwner || powerLevel >= 100) {
    return { label: `Owner · PL ${powerLevel}`, tone: 'owner' };
  }
  if (powerLevel >= 50) {
    return { label: `Moderator · PL ${powerLevel}`, tone: 'mod' };
  }
  return { label: `Member · PL ${powerLevel}`, tone: 'member' };
}

export function filterAdminUsers(users: UserProfile[], query: string): UserProfile[] {
  const q = query.trim().toLowerCase();
  if (!q) return users;
  return users.filter(
    (u) =>
      u.displayName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.userId.toLowerCase().includes(q) ||
      u.deviceId.toLowerCase().includes(q)
  );
}

export function filterNonDirectRooms(rooms: RoomItem[], query: string): RoomItem[] {
  const nonDirect = rooms.filter((r) => !r.isDirect);
  const q = query.trim().toLowerCase();
  if (!q) return nonDirect;
  return nonDirect.filter(
    (r) =>
      r.name.toLowerCase().includes(q) ||
      (r.category || '').toLowerCase().includes(q) ||
      (r.topic || '').toLowerCase().includes(q)
  );
}

export function computeRoleToggleUpdate(
  currentRoleIds: string[],
  toggledRoleId: string,
  allRoles: ServerRole[],
  isSoleOwner: boolean
): { roleIds: string[]; powerLevel: number } {
  const hasRole = currentRoleIds.includes(toggledRoleId);
  const rawNext = hasRole
    ? currentRoleIds.filter((id) => id !== toggledRoleId)
    : [...currentRoleIds, toggledRoleId];
  const roleIds = rawNext.length > 0 ? rawNext : ['role_member'];
  const maxPl = allRoles
    .filter((r) => roleIds.includes(r.roleId))
    .reduce((max, r) => Math.max(max, r.powerLevel), 0);
  return {
    roleIds,
    powerLevel: isSoleOwner ? 100 : maxPl,
  };
}
