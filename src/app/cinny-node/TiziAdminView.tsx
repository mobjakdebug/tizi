import React, { useEffect, useState } from 'react';
import {
  Avatar,
  Box,
  Icon,
  Icons,
  Line,
  Scroll,
  Text,
  color,
  config,
  toRem,
} from 'folds';
import { nameInitials } from '../utils/common';
import {
  DatabaseDriverType,
  DatabaseMigrationReceipt,
  RolePermissions,
  RoomItem,
  ServerRole,
} from '../../shared/types';
import { useCinnyNode } from './CinnyNodeContext';

function Button({
  variant = 'Secondary',
  fill = 'Solid',
  size = '300',
  before,
  type = 'button',
  disabled,
  onClick,
  style,
  children,
  ...rest
}: any) {
  const isPrimary = variant === 'Primary';
  const isCritical = variant === 'Critical';
  const isSuccess = variant === 'Success';
  const isSoft = fill === 'Soft';

  let bg = 'var(--tizi-bg-sidebar)';
  let border = '1px solid var(--tizi-border-subtle)';
  let textColor = 'var(--tizi-text-primary)';

  if (isPrimary) {
    bg = isSoft ? 'color-mix(in srgb, var(--tizi-accent) 16%, transparent)' : 'var(--tizi-accent)';
    border = '1px solid var(--tizi-accent)';
    textColor = isSoft ? 'var(--tizi-text-primary)' : '#FFFFFF';
  } else if (isCritical) {
    bg = isSoft ? 'rgba(242, 63, 67, 0.14)' : '#F23F43';
    border = '1px solid rgba(242, 63, 67, 0.45)';
    textColor = isSoft ? '#F23F43' : '#FFFFFF';
  } else if (isSuccess) {
    bg = isSoft ? 'rgba(35, 165, 90, 0.14)' : '#23A55A';
    border = '1px solid rgba(35, 165, 90, 0.45)';
    textColor = isSoft ? '#23A55A' : '#FFFFFF';
  }

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      {...rest}
      style={{
        height: size === '400' ? '38px' : '32px',
        padding: size === '400' ? '0 16px' : '0 12px',
        borderRadius: '9px',
        border,
        backgroundColor: bg,
        color: textColor,
        fontSize: '12px',
        fontWeight: 700,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.6 : 1,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
        transition: 'all 120ms ease',
        ...style,
      }}
    >
      {before}
      {children}
    </button>
  );
}

function Chip({ variant = 'Surface', onClick, style, children, ...rest }: any) {
  const isPrimary = variant === 'Primary';
  return (
    <button
      type="button"
      onClick={onClick}
      {...rest}
      style={{
        height: '28px',
        padding: '0 10px',
        borderRadius: '8px',
        border: isPrimary ? '1px solid var(--tizi-accent)' : '1px solid var(--tizi-border-subtle)',
        backgroundColor: isPrimary
          ? 'color-mix(in srgb, var(--tizi-accent) 16%, transparent)'
          : 'var(--tizi-bg-sidebar)',
        color: isPrimary ? 'var(--tizi-text-primary)' : 'var(--tizi-text-secondary)',
        fontSize: '11px',
        fontWeight: 700,
        cursor: 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        ...style,
      }}
    >
      {children}
    </button>
  );
}

function Input({ style, size = '400', variant, radii, ...rest }: any) {
  return (
    <input
      {...rest}
      style={{
        height: size === '300' ? '34px' : '40px',
        padding: '0 12px',
        borderRadius: '9px',
        border: '1px solid var(--tizi-border-subtle)',
        backgroundColor: 'var(--tizi-bg-sidebar)',
        color: 'var(--tizi-text-primary)',
        fontSize: '13px',
        outline: 'none',
        ...style,
      }}
    />
  );
}

function SequenceCard({ direction = 'Row', gap = '200', style, children, variant, ...rest }: any) {
  return (
    <Box
      direction={direction}
      gap={gap}
      {...rest}
      style={{
        padding: '18px 20px',
        borderRadius: '14px',
        backgroundColor: 'var(--tizi-bg-elevated)',
        border: '1px solid var(--tizi-border-subtle)',
        ...style,
      }}
    >
      {children}
    </Box>
  );
}

const PRESET_SQL_QUERIES = [
  {
    label: 'All Users',
    sql: 'SELECT user_id, username, display_name, power_level, device_id FROM users ORDER BY created_at ASC;',
  },
  {
    label: 'All Rooms',
    sql: 'SELECT room_id, name, alias, category, is_direct, ratchet_generation FROM rooms;',
  },
  {
    label: 'Recent Events',
    sql: 'SELECT event_id, room_id, sender_id, msgtype, timestamp FROM events ORDER BY timestamp DESC LIMIT 15;',
  },
  {
    label: 'Roles & Power Levels',
    sql: 'SELECT role_id, name, power_level FROM roles ORDER BY power_level DESC;',
  },
  {
    label: 'SQLite Schema Tables',
    sql: "SELECT name, type FROM sqlite_master WHERE type='table' ORDER BY name;",
  },
];

const PERMISSION_DESCRIPTIONS: Record<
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
    summary: 'Pin or unpin important messages to channel headers',
  },
  deleteOthersMessages: {
    label: 'Delete Others Messages',
    summary: 'Redact messages sent by other members in any channel',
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
    summary: 'Remove accounts or restrict member access',
  },
  changeBanners: {
    label: 'Customize Media',
    summary: 'Update room icons, banners, and visual themes',
  },
  adminPanel: {
    label: 'Server Admin Console',
    summary: 'Access database drivers, SQL runner, and rule enforcement',
  },
};

export function TiziAdminView() {
  const {
    currentUser,
    effectivePermissions,
    setActiveTab,
    dbStatus,
    securityPolicy,
    joinRequests,
    users,
    roles,
    spaces,
    rooms,
    authToken,
    configureDatabase,
    migrateDatabaseEngine,
    importDatabaseSnapshot,
    updateSecurityPolicy,
    resolveJoinRequest,
    reorderRoomsAndCategories,
    runAdminSqlQuery,
    updateCurrentUserProfile,
    adminCreateUser,
    deleteUserById,
    upsertRole,
    deleteRoleById,
    updateRoomSettings,
    toggleFavoriteRoom,
    startDirectMessage,
  } = useCinnyNode();
  const canAccessAdmin = Boolean(
    currentUser && (currentUser.powerLevel >= 100 || effectivePermissions.adminPanel)
  );

  const [subTab, setSubTab] = useState<'database' | 'security' | 'users' | 'roles' | 'spaces'>(
    'database'
  );

  // Database & Migration state
  const [selectedDriver, setSelectedDriver] = useState<DatabaseDriverType>(
    dbStatus?.activeDriver || 'sqlite'
  );
  const [migrationSource, setMigrationSource] = useState<DatabaseDriverType>(
    dbStatus?.activeDriver || 'sqlite'
  );
  const [migrationTarget, setMigrationTarget] = useState<DatabaseDriverType>('postgres');
  const [switchActiveOnMigrate, setSwitchActiveOnMigrate] = useState<boolean>(true);
  const [migrationReceipt, setMigrationReceipt] = useState<DatabaseMigrationReceipt | null>(
    dbStatus?.lastMigration || null
  );
  const [isMigrating, setIsMigrating] = useState(false);
  const [pgUrl, setPgUrl] = useState('');
  const [myUrl, setMyUrl] = useState('');
  const [dbFeedback, setDbFeedback] = useState('');
  const [dbFeedbackOk, setDbFeedbackOk] = useState<boolean>(true);
  const [sqlInput, setSqlInput] = useState(PRESET_SQL_QUERIES[0].sql);
  const [sqlResult, setSqlResult] = useState<{
    columns: string[];
    rows: Record<string, unknown>[];
    error?: string;
  } | null>(null);

  // Security & Registration Key state
  const [regKeyDraft, setRegKeyDraft] = useState(
    securityPolicy?.registrationKeyValue || 'TIZI-KEY-2026'
  );
  const [securityFeedback, setSecurityFeedback] = useState('');
  const [copiedRegKey, setCopiedRegKey] = useState(false);

  // Quick Create User from Admin Panel
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPowerLevel, setNewPowerLevel] = useState<number>(0);
  const [userCreateFeedback, setUserCreateFeedback] = useState('');
  const [savedUserId, setSavedUserId] = useState<string | null>(null);

  // Custom Role Creator
  const [roleName, setRoleName] = useState('');
  const [roleColor, setRoleColor] = useState('#0DBD8B');
  const [rolePower, setRolePower] = useState('25');
  const [savedRoleId, setSavedRoleId] = useState<string | null>(null);

  // Channel Rule Editor feedback
  const [roomRuleSavedId, setRoomRuleSavedId] = useState<string | null>(null);

  useEffect(() => {
    if (dbStatus?.activeDriver) {
      setSelectedDriver(dbStatus.activeDriver);
      setMigrationSource(dbStatus.activeDriver);
    }
    if (dbStatus?.lastMigration) {
      setMigrationReceipt(dbStatus.lastMigration);
    }
    if (dbStatus?.postgresUrlMasked && !pgUrl) {
      setPgUrl(dbStatus.postgresUrlMasked);
    }
    if (dbStatus?.mysqlUrlMasked && !myUrl) {
      setMyUrl(dbStatus.mysqlUrlMasked);
    }
  }, [
    dbStatus?.activeDriver,
    dbStatus?.lastMigration,
    dbStatus?.postgresUrlMasked,
    dbStatus?.mysqlUrlMasked,
    pgUrl,
    myUrl,
  ]);

  useEffect(() => {
    if (securityPolicy?.registrationKeyValue) {
      setRegKeyDraft(securityPolicy.registrationKeyValue);
    }
  }, [securityPolicy?.registrationKeyValue]);

  useEffect(() => {
    if (!canAccessAdmin) return;
    runAdminSqlQuery(PRESET_SQL_QUERIES[0].sql).then(setSqlResult).catch(() => {});
  }, [runAdminSqlQuery, canAccessAdmin]);

  if (!canAccessAdmin) {
    return (
      <Box
        grow="Yes"
        direction="Column"
        alignItems="Center"
        justifyContent="Center"
        gap="300"
        style={{
          height: '100%',
          padding: '32px',
          backgroundColor: 'var(--tizi-bg-canvas)',
          color: 'var(--tizi-text-primary)',
        }}
      >
        <Icon size="600" src={Icons.ShieldLock} style={{ color: '#EF4444' }} />
        <Text size="H3" style={{ fontWeight: 800 }}>
          Administrator Access Required
        </Text>
        <Text size="T300" style={{ color: 'var(--tizi-text-muted)', maxWidth: 420, textAlign: 'center' }}>
          Only the Server Owner or members granted the Server Admin Console permission can access database engines, security policies, and role management.
        </Text>
        <Button variant="Primary" onClick={() => setActiveTab('home')}>
          Return to Home
        </Button>
      </Box>
    );
  }

  const pendingJoinRequests = joinRequests.filter((r) => r.status === 'pending');

  const handleSaveDriver = async () => {
    setDbFeedback('Testing and switching active database engine...');
    setDbFeedbackOk(true);
    const res = await configureDatabase({
      driver: selectedDriver,
      postgresUrl: pgUrl.trim() || undefined,
      mysqlUrl: myUrl.trim() || undefined,
    });
    setDbFeedbackOk(res.ok);
    setDbFeedback(res.message);
  };

  const handleRunMigration = async () => {
    setIsMigrating(true);
    setDbFeedback(
      `Migrating all tables from ${migrationSource.toUpperCase()} to ${migrationTarget.toUpperCase()}...`
    );
    setDbFeedbackOk(true);
    try {
      const res = await migrateDatabaseEngine({
        sourceDriver: migrationSource,
        targetDriver: migrationTarget,
        postgresUrl: pgUrl.trim() || undefined,
        mysqlUrl: myUrl.trim() || undefined,
        switchActiveToTarget: switchActiveOnMigrate,
      });
      setDbFeedbackOk(res.ok);
      setDbFeedback(res.message);
      if (res.receipt) {
        setMigrationReceipt(res.receipt);
      }
      if (switchActiveOnMigrate && res.ok) {
        setSelectedDriver(migrationTarget);
      }
    } finally {
      setIsMigrating(false);
    }
  };

  const handleExportSnapshot = async () => {
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/admin/db/export', { headers });
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tizi-db-snapshot-${dbStatus?.activeDriver || 'sqlite'}-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setDbFeedbackOk(true);
      setDbFeedback('Exported full encrypted database snapshot JSON.');
    } catch {
      setDbFeedbackOk(false);
      setDbFeedback('Failed to export database snapshot.');
    }
  };

  const handleImportSnapshotFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await importDatabaseSnapshot({
        snapshot: parsed,
        targetDriver: selectedDriver,
      });
      setDbFeedbackOk(res.ok);
      setDbFeedback(res.message);
      if (res.receipt) setMigrationReceipt(res.receipt);
    } catch (err) {
      setDbFeedbackOk(false);
      setDbFeedback(err instanceof Error ? err.message : 'Invalid snapshot JSON file');
    } finally {
      e.target.value = '';
    }
  };

  const handleRunSql = async (queryToRun?: string) => {
    const q = queryToRun || sqlInput;
    if (queryToRun) setSqlInput(queryToRun);
    const res = await runAdminSqlQuery(q);
    setSqlResult(res);
  };

  const handleAdminCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserCreateFeedback('');
    if (!newUsername.trim()) {
      setUserCreateFeedback('Please enter a username.');
      return;
    }
    try {
      const created = await adminCreateUser({
        username: newUsername.trim(),
        displayName: newDisplayName.trim() || newUsername.trim(),
        password: newPassword || 'tizi1234',
        powerLevel: newPowerLevel,
      });
      setNewUsername('');
      setNewDisplayName('');
      setNewPassword('');
      setNewPowerLevel(0);
      setUserCreateFeedback(
        `Created account ${created.userId} (${created.displayName} · PL ${created.powerLevel}) ✓`
      );
      setSavedUserId(created.userId);
      setTimeout(() => setSavedUserId(null), 2200);
    } catch (err) {
      setUserCreateFeedback(err instanceof Error ? err.message : 'Error creating user');
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleName.trim()) return;
    const pl = Math.max(0, Math.min(99, Number(rolePower) || 25));
    const newRole: ServerRole = {
      roleId: `role_${roleName.trim().toLowerCase().replace(/[^a-z0-9]/g, '_')}_${Date.now()
        .toString()
        .slice(-3)}`,
      name: roleName.trim(),
      color: roleColor,
      powerLevel: pl,
      isDefault: false,
      permissions: {
        sendMessages: true,
        sendStickersGifs: true,
        attachFiles: true,
        pinMessages: pl >= 50,
        deleteOthersMessages: pl >= 50,
        manageRooms: pl >= 50,
        manageRoles: false,
        kickBanMembers: pl >= 50,
        changeBanners: pl >= 25,
        adminPanel: false,
      },
    };
    await upsertRole(newRole);
    setRoleName('');
    setSavedRoleId(newRole.roleId);
    setTimeout(() => setSavedRoleId(null), 1800);
  };

  const toggleRolePermission = async (role: ServerRole, key: keyof RolePermissions) => {
    const updated: ServerRole = {
      ...role,
      permissions: {
        ...role.permissions,
        [key]: !role.permissions[key],
      },
    };
    await upsertRole(updated);
    setSavedRoleId(role.roleId);
    setTimeout(() => setSavedRoleId((cur) => (cur === role.roleId ? null : cur)), 1600);
  };

  const handleUpdateRoomRules = async (
    room: RoomItem,
    patch: { minSendPowerLevel?: number; slowmodeSeconds?: number }
  ) => {
    await updateRoomSettings(room.roomId, patch);
    setRoomRuleSavedId(room.roomId);
    setTimeout(() => {
      setRoomRuleSavedId((cur) => (cur === room.roomId ? null : cur));
    }, 1800);
  };

  return (
    <Box
      grow="Yes"
      direction="Column"
      style={{
        minHeight: 0,
        height: '100%',
        backgroundColor: 'var(--tizi-bg-canvas)',
        color: 'var(--tizi-text-primary)',
      }}
    >
      <div
        style={{
          padding: '14px 24px',
          backgroundColor: 'var(--tizi-bg-header)',
          borderBottom: '1px solid var(--tizi-border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              backgroundColor: 'color-mix(in srgb, var(--tizi-accent) 16%, transparent)',
              color: 'var(--tizi-accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Icon size="300" src={Icons.ShieldLock} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '15px', fontWeight: 800, color: 'var(--tizi-text-primary)' }}>
                Server Administration &amp; Rule Governance
              </span>
              <span
                className="tizi-tabular"
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: 'var(--tizi-accent)',
                  backgroundColor: 'color-mix(in srgb, var(--tizi-accent) 14%, transparent)',
                  padding: '2px 8px',
                  borderRadius: '6px',
                  fontFamily: 'monospace',
                }}
              >
                {dbStatus?.activeDriver.toUpperCase() || 'SQLITE'}
              </span>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--tizi-text-muted)' }}>
              Database switching &amp; migration, security policy, join requests, roles, and channel levels
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            gap: '6px',
            flexWrap: 'wrap',
            backgroundColor: 'var(--tizi-bg-sidebar)',
            padding: '4px',
            borderRadius: '11px',
            border: '1px solid var(--tizi-border-subtle)',
          }}
        >
          {(
            [
              { id: 'database', label: 'Database & Migration' },
              {
                id: 'security',
                label:
                  pendingJoinRequests.length > 0
                    ? `Security & Join Gate (${pendingJoinRequests.length} Pending)`
                    : 'Security & Join Gate',
              },
              { id: 'users', label: `Accounts (${users.length})` },
              { id: 'roles', label: `Roles & Rules (${roles.length})` },
              {
                id: 'spaces',
                label: `Channel Levels & Rules (${rooms.filter((r) => !r.isDirect).length})`,
              },
            ] as const
          ).map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                style={{
                  height: '32px',
                  padding: '0 12px',
                  borderRadius: '8px',
                  border: active ? '1px solid var(--tizi-accent)' : '1px solid transparent',
                  backgroundColor: active ? 'var(--tizi-accent)' : 'transparent',
                  color: active ? '#FFFFFF' : 'var(--tizi-text-secondary)',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 120ms ease',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <Box
        grow="Yes"
        direction="Column"
        style={{
          minHeight: 0,
          backgroundColor: 'var(--tizi-bg-canvas)',
          color: 'var(--tizi-text-primary)',
        }}
      >
        <Scroll variant="Surface" size="300" visibility="Hover" hideTrack>
          <div style={{ maxWidth: '1080px', margin: '0 auto', padding: '24px', width: '100%' }}>
              <Box direction="Column" gap="400">
                {/* TAB 1: DATABASE ENGINE & SQL CONSOLE */}
                {subTab === 'database' && (
                  <>
                    <SequenceCard
                      variant="SurfaceVariant"
                      direction="Column"
                      gap="300"
                      style={{
                        padding: config.space.S400,
                        borderRadius: config.radii.R400,
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        border: '1px solid var(--tizi-border-subtle)',
                      }}
                    >
                      <Box justifyContent="SpaceBetween" alignItems="Center" wrap="Wrap" gap="200">
                        <Box direction="Column" gap="100">
                          <Text size="H4" style={{ color: 'var(--tizi-text-primary)' }}>
                            Database Engines &amp; Connections
                          </Text>
                          <Text size="T200" priority="300">
                            {dbStatus?.engineVersion} ·{' '}
                            {((dbStatus?.storageBytes || 0) / 1024).toFixed(1)} KB · Synced{' '}
                            {dbStatus?.lastSyncAt
                              ? new Date(dbStatus.lastSyncAt).toLocaleTimeString()
                              : 'Just now'}
                          </Text>
                        </Box>
                        <span
                          className="tizi-tabular"
                          style={{
                            padding: '5px 12px',
                            borderRadius: '8px',
                            backgroundColor: 'rgba(35, 165, 90, 0.14)',
                            border: '1px solid rgba(35, 165, 90, 0.4)',
                            color: '#23A55A',
                            fontSize: '12px',
                            fontWeight: 800,
                          }}
                        >
                          ● Primary: {(dbStatus?.activeDriver || 'sqlite').toUpperCase()}
                        </span>
                      </Box>

                      {/* 4-Engine Connection Matrix showing exact target paths & URIs */}
                      <div
                        data-testid="database-connection-matrix"
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(235px, 1fr))',
                          gap: '12px',
                        }}
                      >
                        {(
                          [
                            {
                              id: 'sqlite' as DatabaseDriverType,
                              name: 'SQLite WAL',
                              connected: dbStatus?.sqliteConnected !== false,
                              modeLabel: 'Local WAL Engine',
                              endpoint: dbStatus?.sqlitePath || '/app/applet/data/tizi.sqlite',
                              subInfo: `${(((dbStatus?.sqliteSizeBytes || dbStatus?.storageBytes || 0)) / 1024).toFixed(1)} KB · 10 tables synced`,
                            },
                            {
                              id: 'postgres' as DatabaseDriverType,
                              name: 'PostgreSQL',
                              connected: Boolean(dbStatus?.postgresConnected),
                              modeLabel:
                                dbStatus?.postgresMode === 'remote-pool'
                                  ? 'Remote pg.Pool'
                                  : 'Embedded SQL Mirror',
                              endpoint:
                                dbStatus?.postgresTarget ||
                                dbStatus?.postgresUrlMasked ||
                                'postgresql://tizi_admin:****@127.0.0.1:5432/tizi_db',
                              subInfo:
                                dbStatus?.postgresMode === 'remote-pool'
                                  ? 'External PostgreSQL TCP host'
                                  : 'Local SQL mirror + custom URI support',
                            },
                            {
                              id: 'mysql' as DatabaseDriverType,
                              name: 'MySQL / MariaDB',
                              connected: Boolean(dbStatus?.mysqlConnected),
                              modeLabel:
                                dbStatus?.mysqlMode === 'remote-pool'
                                  ? 'Remote mysql2 Pool'
                                  : 'Embedded SQL Mirror',
                              endpoint:
                                dbStatus?.mysqlTarget ||
                                dbStatus?.mysqlUrlMasked ||
                                'mysql://tizi_admin:****@127.0.0.1:3306/tizi_db',
                              subInfo:
                                dbStatus?.mysqlMode === 'remote-pool'
                                  ? 'External MySQL TCP host'
                                  : 'Local SQL mirror + custom URI support',
                            },
                            {
                              id: 'json' as DatabaseDriverType,
                              name: 'JSON Store',
                              connected: dbStatus?.jsonConnected !== false,
                              modeLabel: 'Atomic JSON Snapshot',
                              endpoint: dbStatus?.jsonPath || '/app/applet/data/tizi-db.json',
                              subInfo: `${(((dbStatus?.jsonSizeBytes || 0)) / 1024).toFixed(1)} KB · Real-time document sync`,
                            },
                          ]
                        ).map((eng) => {
                          const isCurrentActive = dbStatus?.activeDriver === eng.id;
                          return (
                            <div
                              key={eng.id}
                              data-testid={`db-engine-card-${eng.id}`}
                              style={{
                                padding: '14px',
                                borderRadius: '12px',
                                backgroundColor: 'var(--tizi-bg-canvas)',
                                border: isCurrentActive
                                  ? '1.5px solid var(--tizi-accent)'
                                  : '1px solid var(--tizi-border-subtle)',
                                display: 'flex',
                                flexDirection: 'column',
                                justifyContent: 'space-between',
                                gap: '10px',
                              }}
                            >
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '6px',
                                  }}
                                >
                                  <span
                                    style={{
                                      fontSize: '13px',
                                      fontWeight: 800,
                                      color: 'var(--tizi-text-primary)',
                                    }}
                                  >
                                    {eng.name}
                                  </span>
                                  <span
                                    style={{
                                      fontSize: '10px',
                                      fontWeight: 800,
                                      padding: '2px 7px',
                                      borderRadius: '6px',
                                      backgroundColor: isCurrentActive
                                        ? 'var(--tizi-accent)'
                                        : eng.connected
                                          ? 'rgba(35, 165, 90, 0.14)'
                                          : 'var(--tizi-bg-sidebar)',
                                      color: isCurrentActive
                                        ? '#FFFFFF'
                                        : eng.connected
                                          ? '#23A55A'
                                          : 'var(--tizi-text-muted)',
                                    }}
                                  >
                                    {isCurrentActive
                                      ? 'PRIMARY'
                                      : eng.connected
                                        ? 'CONNECTED'
                                        : 'STANDBY'}
                                  </span>
                                </div>

                                <div
                                  style={{
                                    fontSize: '11px',
                                    fontWeight: 600,
                                    color: 'var(--tizi-accent)',
                                  }}
                                >
                                  {eng.modeLabel}
                                </div>

                                <div
                                  title={eng.endpoint}
                                  style={{
                                    padding: '6px 8px',
                                    borderRadius: '6px',
                                    backgroundColor: 'var(--tizi-bg-sidebar)',
                                    border: '1px solid var(--tizi-border-subtle)',
                                    fontFamily: 'monospace',
                                    fontSize: '10.5px',
                                    color: 'var(--tizi-text-primary)',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                  }}
                                >
                                  {eng.endpoint}
                                </div>

                                <div
                                  style={{
                                    fontSize: '11px',
                                    color: 'var(--tizi-text-muted)',
                                    lineHeight: 1.3,
                                  }}
                                >
                                  {eng.subInfo}
                                </div>
                              </div>

                              <Button
                                type="button"
                                size="300"
                                variant={isCurrentActive ? 'Success' : 'Secondary'}
                                fill={isCurrentActive ? 'Soft' : 'Solid'}
                                onClick={async () => {
                                  setSelectedDriver(eng.id);
                                  setDbFeedback(`Switching active database engine to ${eng.name}...`);
                                  setDbFeedbackOk(true);
                                  const res = await configureDatabase({
                                    driver: eng.id,
                                    postgresUrl:
                                      pgUrl.trim() && !pgUrl.includes('****')
                                        ? pgUrl.trim()
                                        : undefined,
                                    mysqlUrl:
                                      myUrl.trim() && !myUrl.includes('****')
                                        ? myUrl.trim()
                                        : undefined,
                                  });
                                  setDbFeedbackOk(res.ok);
                                  setDbFeedback(res.message);
                                }}
                              >
                                {isCurrentActive ? 'Active Primary Engine ✓' : `Use ${eng.name}`}
                              </Button>
                            </div>
                          );
                        })}
                      </div>

                      {/* Table Row Counts */}
                      {dbStatus && (
                        <Box gap="200" wrap="Wrap">
                          {Object.entries(dbStatus.tableCounts).map(([table, count]) => (
                            <SequenceCard
                              key={table}
                              variant="Surface"
                              direction="Column"
                              gap="100"
                              style={{
                                padding: `${config.space.S200} ${config.space.S300}`,
                                borderRadius: config.radii.R300,
                                minWidth: toRem(110),
                                backgroundColor: 'var(--tizi-bg-canvas)',
                                border: '1px solid var(--tizi-border-subtle)',
                              }}
                            >
                              <Text size="L400" priority="300">
                                {table.toUpperCase()}
                              </Text>
                              <Text size="H4" className="tizi-tabular">
                                {count}
                              </Text>
                            </SequenceCard>
                          ))}
                        </Box>
                      )}

                      <Line variant="Surface" size="300" />

                      <Box direction="Column" gap="200">
                        <Text size="L400">
                          Configure Remote PostgreSQL / MySQL URI or Switch Driver
                        </Text>
                        <Box gap="200" wrap="Wrap">
                          {(
                            [
                              { id: 'sqlite', label: 'SQLite (WAL Local Engine)' },
                              { id: 'json', label: 'JSON File Store' },
                              { id: 'postgres', label: 'PostgreSQL (pg.Pool)' },
                              { id: 'mysql', label: 'MySQL / MariaDB (mysql2)' },
                            ] as Array<{ id: DatabaseDriverType; label: string }>
                          ).map((drv) => (
                            <Button
                              key={drv.id}
                              size="300"
                              variant={selectedDriver === drv.id ? 'Primary' : 'Secondary'}
                              fill={selectedDriver === drv.id ? 'Solid' : 'Soft'}
                              radii="300"
                              onClick={() => setSelectedDriver(drv.id)}
                            >
                              <Text size="B300">{drv.label}</Text>
                            </Button>
                          ))}
                        </Box>

                        {(selectedDriver === 'postgres' || selectedDriver === 'mysql') && (
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                              gap: '12px',
                            }}
                          >
                            <Box
                              direction="Column"
                              gap="100"
                              style={{
                                padding: '12px',
                                borderRadius: '10px',
                                backgroundColor: 'var(--tizi-bg-canvas)',
                                border: '1px solid var(--tizi-border-subtle)',
                              }}
                            >
                              <Text size="T200" style={{ fontWeight: 700 }}>
                                PostgreSQL Connection URI (DATABASE_URL)
                              </Text>
                              <Text size="T200" priority="300">
                                Active Target:{' '}
                                <code>
                                  {dbStatus?.postgresTarget ||
                                    'postgresql://tizi_admin:****@127.0.0.1:5432/tizi_db'}
                                </code>
                              </Text>
                              <Input
                                value={pgUrl}
                                onChange={(e: any) => setPgUrl(e.target.value)}
                                placeholder="postgresql://user:password@host:5432/tizi_db"
                                variant="Surface"
                                size="400"
                                radii="300"
                                style={{ fontFamily: 'monospace' }}
                              />
                            </Box>

                            <Box
                              direction="Column"
                              gap="100"
                              style={{
                                padding: '12px',
                                borderRadius: '10px',
                                backgroundColor: 'var(--tizi-bg-canvas)',
                                border: '1px solid var(--tizi-border-subtle)',
                              }}
                            >
                              <Text size="T200" style={{ fontWeight: 700 }}>
                                MySQL / MariaDB Connection URI (MYSQL_URL)
                              </Text>
                              <Text size="T200" priority="300">
                                Active Target:{' '}
                                <code>
                                  {dbStatus?.mysqlTarget ||
                                    'mysql://tizi_admin:****@127.0.0.1:3306/tizi_db'}
                                </code>
                              </Text>
                              <Input
                                value={myUrl}
                                onChange={(e: any) => setMyUrl(e.target.value)}
                                placeholder="mysql://root:password@host:3306/tizi_db"
                                variant="Surface"
                                size="400"
                                radii="300"
                                style={{ fontFamily: 'monospace' }}
                              />
                            </Box>
                          </div>
                        )}

                        <Box alignItems="Center" justifyContent="SpaceBetween" gap="200" wrap="Wrap">
                          <Text size="T200" priority="300">
                            SQLite File: <code>{dbStatus?.sqlitePath}</code> · JSON File:{' '}
                            <code>{dbStatus?.jsonPath}</code>
                          </Text>
                          <Button
                            size="300"
                            variant="Primary"
                            radii="300"
                            onClick={handleSaveDriver}
                          >
                            <Text size="B300">Test &amp; Apply Driver</Text>
                          </Button>
                        </Box>

                        {dbFeedback && (
                          <div
                            data-testid="db-feedback-banner"
                            style={{
                              padding: '8px 12px',
                              borderRadius: '8px',
                              backgroundColor: dbFeedbackOk
                                ? 'rgba(35, 165, 90, 0.14)'
                                : 'rgba(242, 63, 67, 0.14)',
                              border: `1px solid ${
                                dbFeedbackOk ? 'rgba(35, 165, 90, 0.4)' : 'rgba(242, 63, 67, 0.4)'
                              }`,
                              color: dbFeedbackOk ? '#23A55A' : '#F23F43',
                              fontSize: '12.5px',
                              fontWeight: 600,
                            }}
                          >
                            {dbFeedback}
                          </div>
                        )}
                      </Box>
                    </SequenceCard>

                    {/* Full Bidirectional Database Migration Studio */}
                    <SequenceCard
                      variant="SurfaceVariant"
                      direction="Column"
                      gap="300"
                      data-testid="database-migration-studio"
                      style={{
                        padding: config.space.S400,
                        borderRadius: config.radii.R400,
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        border: '1px solid var(--tizi-border-subtle)',
                      }}
                    >
                      <Box justifyContent="SpaceBetween" alignItems="Center" wrap="Wrap" gap="200">
                        <Box direction="Column" gap="100">
                          <Text size="H4" style={{ color: 'var(--tizi-text-primary)' }}>
                            Live Database Engine Migration &amp; Snapshot Studio
                          </Text>
                          <Text size="T200" priority="300">
                            Migrate all 10 tables (users, sessions, spaces, rooms, events, roles,
                            stickers, gifs, audit_logs, join_requests) between SQLite, JSON,
                            PostgreSQL, and MySQL with SHA-256 checksum verification.
                          </Text>
                        </Box>

                        <Box gap="100" wrap="Wrap">
                          <Button
                            type="button"
                            size="300"
                            variant="Secondary"
                            fill="Soft"
                            radii="300"
                            onClick={handleExportSnapshot}
                          >
                            <Text size="B300">Export JSON Backup</Text>
                          </Button>
                          <label
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '6px 12px',
                              borderRadius: '8px',
                              backgroundColor: 'var(--tizi-bg-canvas)',
                              border: '1px solid var(--tizi-border-strong)',
                              color: 'var(--tizi-text-primary)',
                              fontSize: '12px',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            Import Snapshot JSON
                            <input
                              type="file"
                              accept=".json,application/json"
                              onChange={handleImportSnapshotFile}
                              style={{ display: 'none' }}
                            />
                          </label>
                        </Box>
                      </Box>

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                          gap: '12px',
                        }}
                      >
                        <Box
                          direction="Column"
                          gap="100"
                          style={{
                            padding: '12px',
                            borderRadius: '10px',
                            backgroundColor: 'var(--tizi-bg-canvas)',
                            border: '1px solid var(--tizi-border-subtle)',
                          }}
                        >
                          <Text size="L400" priority="300">
                            1. SOURCE ENGINE (READ FROM)
                          </Text>
                          <Box gap="100" wrap="Wrap">
                            {(['sqlite', 'json', 'postgres', 'mysql'] as DatabaseDriverType[]).map(
                              (drv) => (
                                <Button
                                  key={`src-${drv}`}
                                  type="button"
                                  size="300"
                                  variant={migrationSource === drv ? 'Primary' : 'Secondary'}
                                  fill={migrationSource === drv ? 'Solid' : 'Soft'}
                                  radii="300"
                                  onClick={() => setMigrationSource(drv)}
                                >
                                  <Text size="B300">{drv.toUpperCase()}</Text>
                                </Button>
                              )
                            )}
                          </Box>
                        </Box>

                        <Box
                          direction="Column"
                          gap="100"
                          style={{
                            padding: '12px',
                            borderRadius: '10px',
                            backgroundColor: 'var(--tizi-bg-canvas)',
                            border: '1px solid var(--tizi-border-subtle)',
                          }}
                        >
                          <Text size="L400" priority="300">
                            2. TARGET ENGINE (MIGRATE INTO)
                          </Text>
                          <Box gap="100" wrap="Wrap">
                            {(['sqlite', 'json', 'postgres', 'mysql'] as DatabaseDriverType[]).map(
                              (drv) => (
                                <Button
                                  key={`dst-${drv}`}
                                  type="button"
                                  size="300"
                                  variant={migrationTarget === drv ? 'Primary' : 'Secondary'}
                                  fill={migrationTarget === drv ? 'Solid' : 'Soft'}
                                  radii="300"
                                  onClick={() => setMigrationTarget(drv)}
                                >
                                  <Text size="B300">{drv.toUpperCase()}</Text>
                                </Button>
                              )
                            )}
                          </Box>
                        </Box>
                      </div>

                      <Box alignItems="Center" justifyContent="SpaceBetween" wrap="Wrap" gap="200">
                        <label
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                            fontSize: '13px',
                            color: 'var(--tizi-text-primary)',
                            cursor: 'pointer',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={switchActiveOnMigrate}
                            onChange={(e) => setSwitchActiveOnMigrate(e.target.checked)}
                          />
                          <span>
                            Automatically switch active server database engine to{' '}
                            <b>{migrationTarget.toUpperCase()}</b> after migration
                          </span>
                        </label>

                        <Button
                          type="button"
                          size="400"
                          variant="Primary"
                          radii="300"
                          disabled={isMigrating}
                          onClick={handleRunMigration}
                        >
                          <Text size="B300">
                            {isMigrating
                              ? 'Migrating All Tables...'
                              : `Migrate ${migrationSource.toUpperCase()} -> ${migrationTarget.toUpperCase()} & Switch`}
                          </Text>
                        </Button>
                      </Box>

                      {migrationReceipt && (
                        <Box
                          direction="Column"
                          gap="100"
                          data-testid="migration-receipt-card"
                          style={{
                            padding: '12px 14px',
                            borderRadius: '10px',
                            backgroundColor: 'rgba(16, 185, 129, 0.08)',
                            border: '1px solid rgba(16, 185, 129, 0.35)',
                          }}
                        >
                          <Box alignItems="Center" justifyContent="SpaceBetween" wrap="Wrap" gap="100">
                            <Text size="T300" style={{ fontWeight: 700, color: '#10B981' }}>
                              Verified Migration Receipt:{' '}
                              {migrationReceipt.sourceDriver.toUpperCase()} -&gt;{' '}
                              {migrationReceipt.targetDriver.toUpperCase()} (
                              {Object.values(migrationReceipt.rowsMigrated).reduce((a, b) => a + Number(b), 0)} rows in{' '}
                              {migrationReceipt.durationMs}ms)
                            </Text>
                            <span
                              className="tizi-tabular"
                              style={{
                                fontSize: '11px',
                                fontFamily: 'monospace',
                                color: 'var(--tizi-text-secondary)',
                              }}
                            >
                              SHA-256: {migrationReceipt.checksumSha256.slice(0, 24)}...
                            </span>
                          </Box>
                          <Box gap="100" wrap="Wrap">
                            {Object.entries(migrationReceipt.rowsMigrated).map(([tbl, cnt]) => (
                              <span
                                key={tbl}
                                className="tizi-tabular"
                                style={{
                                  padding: '3px 8px',
                                  borderRadius: '6px',
                                  backgroundColor: 'var(--tizi-bg-canvas)',
                                  border: '1px solid var(--tizi-border-subtle)',
                                  fontSize: '11px',
                                  color: 'var(--tizi-text-primary)',
                                }}
                              >
                                {tbl}: <b>{Number(cnt)}</b>
                              </span>
                            ))}
                          </Box>
                        </Box>
                      )}
                    </SequenceCard>

                    {/* Interactive SQL Console */}
                    <SequenceCard
                      variant="SurfaceVariant"
                      direction="Column"
                      gap="300"
                      style={{
                        padding: config.space.S400,
                        borderRadius: config.radii.R400,
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        border: '1px solid var(--tizi-border-subtle)',
                      }}
                    >
                      <Box direction="Column" gap="100">
                        <Text size="H4">SQL Query Runner</Text>
                        <Text size="T200" priority="300">
                          Executes live SELECT, INSERT, UPDATE, or DELETE queries against the active{' '}
                          <b>{dbStatus?.activeDriver.toUpperCase() || 'SQLITE'}</b> database engine.
                        </Text>
                      </Box>

                      <Box gap="100" wrap="Wrap">
                        {PRESET_SQL_QUERIES.map((q) => (
                          <Chip
                            key={q.label}
                            size="400"
                            radii="300"
                            variant="Surface"
                            onClick={() => handleRunSql(q.sql)}
                          >
                            <Text as="span" size="T200">
                              {q.label}
                            </Text>
                          </Chip>
                        ))}
                      </Box>

                      <Box gap="200">
                        <Box grow="Yes" direction="Column">
                          <Input
                            value={sqlInput}
                            onChange={(e: any) => setSqlInput(e.target.value)}
                            aria-label="SQL Query Input"
                            variant="Surface"
                            size="400"
                            radii="300"
                            style={{ fontFamily: 'monospace' }}
                          />
                        </Box>
                        <Button
                          size="400"
                          variant="Primary"
                          radii="300"
                          onClick={() => handleRunSql()}
                        >
                          <Text size="B300">Run SQL</Text>
                        </Button>
                      </Box>

                      {sqlResult && (
                        <Box
                          direction="Column"
                          gap="100"
                          style={{
                            padding: config.space.S300,
                            borderRadius: config.radii.R300,
                            backgroundColor: 'var(--tizi-bg-canvas)',
                            border: '1px solid var(--tizi-border-subtle)',
                            overflowX: 'auto',
                          }}
                        >
                          {sqlResult.error ? (
                            <Text size="T200" style={{ color: color.Critical.Main }}>
                              SQL Error: {sqlResult.error}
                            </Text>
                          ) : sqlResult.rows.length === 0 ? (
                            <Text size="T200" priority="300">
                              Query executed (0 rows).
                            </Text>
                          ) : (
                            <table
                              style={{
                                width: '100%',
                                borderCollapse: 'collapse',
                                fontFamily: 'monospace',
                                fontSize: toRem(12),
                                color: 'var(--tizi-text-primary)',
                              }}
                            >
                              <thead>
                                <tr>
                                  {sqlResult.columns.map((col) => (
                                    <th
                                      key={col}
                                      style={{
                                        textAlign: 'left',
                                        padding: '6px 10px',
                                        borderBottom: '1px solid var(--tizi-border-strong)',
                                        color: 'var(--tizi-text-secondary)',
                                      }}
                                    >
                                      {col}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {sqlResult.rows.map((row, idx) => (
                                  // eslint-disable-next-line react/no-array-index-key
                                  <tr key={idx}>
                                    {sqlResult.columns.map((col) => (
                                      <td
                                        key={col}
                                        style={{
                                          padding: '6px 10px',
                                          borderBottom: '1px solid var(--tizi-border-subtle)',
                                          maxWidth: toRem(260),
                                          overflow: 'hidden',
                                          textOverflow: 'ellipsis',
                                          whiteSpace: 'nowrap',
                                        }}
                                      >
                                        {String(row[col] ?? '')}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </Box>
                      )}
                    </SequenceCard>
                  </>
                )}

                {/* TAB 2: SECURITY, REGISTRATION KEY & REQUEST-TO-JOIN YES/NO GATE */}
                {subTab === 'security' && (
                  <>
                    <SequenceCard
                      variant="SurfaceVariant"
                      direction="Column"
                      gap="300"
                      data-testid="security-policy-card"
                      style={{
                        padding: config.space.S400,
                        borderRadius: config.radii.R400,
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        border: '1px solid var(--tizi-border-subtle)',
                      }}
                    >
                      <Box direction="Column" gap="100">
                        <Text size="H4">Registration Key &amp; Access Control Gate</Text>
                        <Text size="T200" priority="300">
                          Control who can register an account, require an administrator registration
                          key, require Yes/No approval before joining, and enforce strict zero-leak
                          room isolation for new accounts.
                        </Text>
                      </Box>

                      {/* 1. Require Registration Key Toggle + Key Editor */}
                      <Box
                        direction="Column"
                        gap="200"
                        style={{
                          padding: '14px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--tizi-bg-canvas)',
                          border: '1px solid var(--tizi-border-subtle)',
                        }}
                      >
                        <Box alignItems="Center" justifyContent="SpaceBetween" wrap="Wrap" gap="200">
                          <Box direction="Column" gap="100" style={{ maxWidth: 560 }}>
                            <Text size="T300" style={{ fontWeight: 700 }}>
                              Require Registration Invite Key to Sign Up
                            </Text>
                            <Text size="T200" priority="300">
                              When enabled, nobody can register a new account unless they enter the
                              exact Registration Key below (verified with constant-time SHA-256
                              comparison).
                            </Text>
                          </Box>
                          <Button
                            type="button"
                            size="300"
                            variant={securityPolicy?.requireRegistrationKey ? 'Primary' : 'Secondary'}
                            fill={securityPolicy?.requireRegistrationKey ? 'Solid' : 'Soft'}
                            radii="300"
                            onClick={async () => {
                              const nextVal = !securityPolicy?.requireRegistrationKey;
                              await updateSecurityPolicy({
                                requireRegistrationKey: nextVal,
                                registrationKeyValue: regKeyDraft.trim() || 'TIZI-KEY-2026',
                              });
                              setSecurityFeedback(
                                nextVal
                                  ? 'Registration Key requirement ENABLED.'
                                  : 'Registration Key requirement DISABLED.'
                              );
                            }}
                          >
                            <Text size="B300">
                              {securityPolicy?.requireRegistrationKey
                                ? 'Enabled (Key Required)'
                                : 'Disabled (Open Signup)'}
                            </Text>
                          </Button>
                        </Box>

                        <Box alignItems="Center" gap="200" wrap="Wrap" style={{ width: '100%' }}>
                          <Box grow="Yes" style={{ flex: '1 1 260px', minWidth: 260 }}>
                            <Input
                              value={regKeyDraft}
                              onChange={(e: any) => setRegKeyDraft(e.target.value)}
                              placeholder="Enter Registration Key (e.g. TIZI-VAULT-9941)"
                              aria-label="Registration Invite Key"
                              variant="Surface"
                              size="400"
                              radii="300"
                              style={{ width: '100%', fontFamily: 'monospace', fontWeight: 700 }}
                            />
                          </Box>
                          <Button
                            type="button"
                            size="300"
                            variant="Primary"
                            radii="300"
                            onClick={async () => {
                              const clean = regKeyDraft.trim() || 'TIZI-KEY-2026';
                              setRegKeyDraft(clean);
                              await updateSecurityPolicy({ registrationKeyValue: clean });
                              setSecurityFeedback(`Saved new Registration Key: ${clean}`);
                            }}
                          >
                            <Text size="B300">Save Key</Text>
                          </Button>
                          <Button
                            type="button"
                            size="300"
                            variant="Secondary"
                            fill="Soft"
                            radii="300"
                            onClick={async () => {
                              const rand = `TIZI-${Math.random()
                                .toString(36)
                                .slice(2, 6)
                                .toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
                              setRegKeyDraft(rand);
                              await updateSecurityPolicy({ registrationKeyValue: rand });
                              setSecurityFeedback(`Generated & saved new Registration Key: ${rand}`);
                            }}
                          >
                            <Text size="B300">Generate Random Key</Text>
                          </Button>
                          <Button
                            type="button"
                            size="300"
                            variant="Secondary"
                            fill="Soft"
                            radii="300"
                            onClick={() => {
                              navigator.clipboard?.writeText(regKeyDraft).catch(() => {});
                              setCopiedRegKey(true);
                              setTimeout(() => setCopiedRegKey(false), 1500);
                            }}
                          >
                            <Text size="B300">{copiedRegKey ? 'Copied ✓' : 'Copy Key'}</Text>
                          </Button>
                        </Box>
                      </Box>

                      {/* 2. Request-to-Join Toggle (Admin Yes/No Gate) */}
                      <Box
                        alignItems="Center"
                        justifyContent="SpaceBetween"
                        wrap="Wrap"
                        gap="200"
                        style={{
                          padding: '14px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--tizi-bg-canvas)',
                          border: '1px solid var(--tizi-border-subtle)',
                        }}
                      >
                        <Box direction="Column" gap="100" style={{ maxWidth: 560 }}>
                          <Text size="T300" style={{ fontWeight: 700 }}>
                            Request-to-Join Admin Approval Gate (Yes / No Queue)
                          </Text>
                          <Text size="T200" priority="300">
                            When enabled, new users or room join requests are placed in the pending
                            approval queue below until an Admin clicks <b>Yes (Approve)</b> or{' '}
                            <b>No (Reject)</b>.
                          </Text>
                        </Box>
                        <Button
                          type="button"
                          size="300"
                          variant={securityPolicy?.requireJoinApproval ? 'Primary' : 'Secondary'}
                          fill={securityPolicy?.requireJoinApproval ? 'Solid' : 'Soft'}
                          radii="300"
                          onClick={async () => {
                            const nextVal = !securityPolicy?.requireJoinApproval;
                            await updateSecurityPolicy({ requireJoinApproval: nextVal });
                            setSecurityFeedback(
                              nextVal
                                ? 'Request-to-Join Admin Yes/No Approval ENABLED.'
                                : 'Request-to-Join Admin Approval DISABLED.'
                            );
                          }}
                        >
                          <Text size="B300">
                            {securityPolicy?.requireJoinApproval
                              ? 'Enabled (Admin Yes/No Required)'
                              : 'Disabled'}
                          </Text>
                        </Button>
                      </Box>

                      {/* 3. Strict New-User Isolation Toggle */}
                      <Box
                        alignItems="Center"
                        justifyContent="SpaceBetween"
                        wrap="Wrap"
                        gap="200"
                        style={{
                          padding: '14px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--tizi-bg-canvas)',
                          border: '1px solid var(--tizi-border-subtle)',
                        }}
                      >
                        <Box direction="Column" gap="100" style={{ maxWidth: 560 }}>
                          <Text size="T300" style={{ fontWeight: 700 }}>
                            Strict New-User Server &amp; Channel Isolation
                          </Text>
                          <Text size="T200" priority="300">
                            When enabled (default), newly registered users do <b>NOT</b> get
                            auto-joined to existing servers or channels and cannot read any server
                            or channel until they are invited or approved.
                          </Text>
                        </Box>
                        <Button
                          type="button"
                          size="300"
                          variant={
                            !securityPolicy?.autoJoinDefaultRooms &&
                            securityPolicy?.strictRoomIsolation !== false
                              ? 'Primary'
                              : 'Secondary'
                          }
                          fill={
                            !securityPolicy?.autoJoinDefaultRooms &&
                            securityPolicy?.strictRoomIsolation !== false
                              ? 'Solid'
                              : 'Soft'
                          }
                          radii="300"
                          onClick={async () => {
                            const currentlyIsolated =
                              !securityPolicy?.autoJoinDefaultRooms &&
                              securityPolicy?.strictRoomIsolation !== false;
                            await updateSecurityPolicy({
                              autoJoinDefaultRooms: currentlyIsolated,
                              strictRoomIsolation: !currentlyIsolated,
                            });
                            setSecurityFeedback(
                              !currentlyIsolated
                                ? 'Strict New-User Isolation ENABLED (new users see 0 existing rooms until approved).'
                                : 'Auto-join default channels enabled for new users.'
                            );
                          }}
                        >
                          <Text size="B300">
                            {!securityPolicy?.autoJoinDefaultRooms &&
                            securityPolicy?.strictRoomIsolation !== false
                              ? 'Strict Isolation Active ✓'
                              : 'Auto-Join Active'}
                          </Text>
                        </Button>
                      </Box>

                      {securityFeedback && (
                        <div
                          style={{
                            padding: '8px 12px',
                            borderRadius: '8px',
                            backgroundColor: 'rgba(16, 185, 129, 0.14)',
                            border: '1px solid rgba(16, 185, 129, 0.4)',
                            color: '#10B981',
                            fontSize: '12.5px',
                            fontWeight: 600,
                          }}
                        >
                          {securityFeedback}
                        </div>
                      )}
                    </SequenceCard>

                    {/* Join Requests Yes/No Approval Queue */}
                    <SequenceCard
                      variant="SurfaceVariant"
                      direction="Column"
                      gap="300"
                      data-testid="join-requests-queue-card"
                      style={{
                        padding: config.space.S400,
                        borderRadius: config.radii.R400,
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        border: '1px solid var(--tizi-border-subtle)',
                      }}
                    >
                      <Box alignItems="Center" justifyContent="SpaceBetween" wrap="Wrap" gap="200">
                        <Box direction="Column" gap="100">
                          <Text size="H4">
                            Join Requests Queue ({pendingJoinRequests.length} Pending)
                          </Text>
                          <Text size="T200" priority="300">
                            Approve (<b>Yes</b>) or reject (<b>No</b>) users requesting to join the
                            server, spaces, or restricted channels.
                          </Text>
                        </Box>
                      </Box>

                      {joinRequests.length === 0 ? (
                        <Box
                          style={{
                            padding: '18px',
                            borderRadius: '10px',
                            backgroundColor: 'var(--tizi-bg-canvas)',
                            border: '1px solid var(--tizi-border-subtle)',
                            textAlign: 'center',
                          }}
                        >
                          <Text size="T300" priority="300">
                            No join requests in the queue yet.
                          </Text>
                        </Box>
                      ) : (
                        <Box direction="Column" gap="200">
                          {joinRequests.map((req) => {
                            const isPending = req.status === 'pending';
                            return (
                              <Box
                                key={req.requestId}
                                alignItems="Center"
                                justifyContent="SpaceBetween"
                                wrap="Wrap"
                                gap="200"
                                data-testid={`join-request-${req.requestId}`}
                                style={{
                                  padding: '12px 14px',
                                  borderRadius: '10px',
                                  backgroundColor: 'var(--tizi-bg-canvas)',
                                  border: isPending
                                    ? '1px solid var(--tizi-accent-border)'
                                    : '1px solid var(--tizi-border-subtle)',
                                }}
                              >
                                <Box direction="Column" gap="100">
                                  <Box alignItems="Center" gap="100" wrap="Wrap">
                                    <Text size="T300" style={{ fontWeight: 700 }}>
                                      {req.displayName} ({req.userId})
                                    </Text>
                                    <span
                                      style={{
                                        padding: '2px 8px',
                                        borderRadius: '6px',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        backgroundColor:
                                          req.status === 'approved'
                                            ? 'rgba(16, 185, 129, 0.16)'
                                            : req.status === 'rejected'
                                            ? 'rgba(239, 68, 68, 0.16)'
                                            : 'rgba(245, 158, 11, 0.16)',
                                        color:
                                          req.status === 'approved'
                                            ? '#10B981'
                                            : req.status === 'rejected'
                                            ? '#EF4444'
                                            : '#F59E0B',
                                      }}
                                    >
                                      {req.status.toUpperCase()}
                                    </span>
                                  </Box>
                                  <Text size="T200" priority="300">
                                    Target: <b>{req.targetName}</b> ({req.targetType}) · Reason:{' '}
                                    {req.reason || req.message || 'Requested access'}
                                  </Text>
                                </Box>

                                {isPending ? (
                                  <Box gap="100" alignItems="Center">
                                    <button
                                      type="button"
                                      data-testid={`approve-join-${req.requestId}`}
                                      onClick={() => resolveJoinRequest(req.requestId, 'approved')}
                                      style={{
                                        padding: '7px 14px',
                                        borderRadius: '8px',
                                        border: 'none',
                                        backgroundColor: '#10B981',
                                        color: '#FFFFFF',
                                        fontWeight: 700,
                                        fontSize: '12.5px',
                                        cursor: 'pointer',
                                      }}
                                    >
                                      Yes (Approve)
                                    </button>
                                    <button
                                      type="button"
                                      data-testid={`reject-join-${req.requestId}`}
                                      onClick={() => resolveJoinRequest(req.requestId, 'rejected')}
                                      style={{
                                        padding: '7px 14px',
                                        borderRadius: '8px',
                                        border: '1px solid rgba(239, 68, 68, 0.45)',
                                        backgroundColor: 'rgba(239, 68, 68, 0.14)',
                                        color: '#EF4444',
                                        fontWeight: 700,
                                        fontSize: '12.5px',
                                        cursor: 'pointer',
                                      }}
                                    >
                                      No (Reject)
                                    </button>
                                  </Box>
                                ) : (
                                  <Text size="T200" priority="300">
                                    Resolved by {req.resolvedBy || 'Admin'}
                                  </Text>
                                )}
                              </Box>
                            );
                          })}
                        </Box>
                      )}
                    </SequenceCard>
                  </>
                )}

                {/* TAB 3: ACCOUNTS & USER ROLE GOVERNANCE */}
                {subTab === 'users' && (
                  <>
                    <SequenceCard
                      variant="SurfaceVariant"
                      direction="Column"
                      gap="200"
                      style={{
                        padding: config.space.S400,
                        borderRadius: config.radii.R400,
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        border: '1px solid var(--tizi-border-subtle)',
                      }}
                    >
                      <Text size="H4">Create Member Account (Admin Provisioning)</Text>
                      <Text size="T200" priority="300">
                        Directly provision a verified account with custom Power Level and automatic
                        membership in the primary workspace and public channels.
                      </Text>
                      <form onSubmit={handleAdminCreateUser}>
                        <Box gap="200" wrap="Wrap" alignItems="Center">
                          <Input
                            value={newUsername}
                            onChange={(e: any) => setNewUsername(e.target.value)}
                            placeholder="Username (e.g. alex)"
                            aria-label="Admin Create Username"
                            variant="Surface"
                            size="400"
                            radii="300"
                          />
                          <Input
                            value={newDisplayName}
                            onChange={(e: any) => setNewDisplayName(e.target.value)}
                            placeholder="Display Name"
                            aria-label="Admin Create Display Name"
                            variant="Surface"
                            size="400"
                            radii="300"
                          />
                          <Input
                            type="password"
                            value={newPassword}
                            onChange={(e: any) => setNewPassword(e.target.value)}
                            placeholder="Password (default: tizi1234)"
                            aria-label="Admin Create Password"
                            variant="Surface"
                            size="400"
                            radii="300"
                          />
                          <select
                            aria-label="Initial Power Level"
                            value={newPowerLevel}
                            onChange={(e) => setNewPowerLevel(Number(e.target.value))}
                            style={{
                              height: '40px',
                              padding: '0 12px',
                              borderRadius: '9px',
                              border: '1px solid var(--tizi-border-subtle)',
                              backgroundColor: 'var(--tizi-bg-sidebar)',
                              color: 'var(--tizi-text-primary)',
                              fontSize: '13px',
                              fontWeight: 600,
                            }}
                          >
                            <option value={0}>Member (PL 0)</option>
                            <option value={50}>Moderator (PL 50)</option>
                            <option value={100}>Administrator (PL 100)</option>
                          </select>
                          <Button type="submit" size="400" variant="Primary" radii="300">
                            <Text size="B300">Create User</Text>
                          </Button>
                        </Box>
                      </form>
                      {userCreateFeedback && (
                        <div
                          style={{
                            padding: '8px 12px',
                            borderRadius: '8px',
                            backgroundColor: 'rgba(16, 185, 129, 0.14)',
                            border: '1px solid rgba(16, 185, 129, 0.4)',
                            color: '#10B981',
                            fontSize: '12px',
                            fontWeight: 700,
                          }}
                        >
                          {userCreateFeedback}
                        </div>
                      )}
                    </SequenceCard>

                    <Box direction="Column" gap="200">
                      <Text size="H4">Registered Accounts &amp; Role Assignments ({users.length})</Text>
                      {users.map((u, idx) => {
                        const isSoleOwner = idx === 0;
                        const userRoleIds = u.roleIds || ['role_member'];
                        const isRecentlySaved = savedUserId === u.userId;
                        return (
                          <div
                            key={u.userId}
                            style={{
                              padding: '16px 18px',
                              borderRadius: '14px',
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              border: isRecentlySaved
                                ? '1px solid var(--tizi-accent)'
                                : '1px solid var(--tizi-border-subtle)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '12px',
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '12px',
                                flexWrap: 'wrap',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                                <Avatar size="400" radii="Pill">
                                  {u.avatarUrl ? (
                                    <img
                                      src={u.avatarUrl}
                                      alt={u.displayName}
                                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                    />
                                  ) : (
                                    <Box
                                      alignItems="Center"
                                      justifyContent="Center"
                                      style={{
                                        width: '100%',
                                        height: '100%',
                                        backgroundColor: u.avatarColor,
                                        color: '#1A1A1A',
                                        fontWeight: 700,
                                      }}
                                    >
                                      <Text as="span" size="H6">
                                        {nameInitials(u.displayName)}
                                      </Text>
                                    </Box>
                                  )}
                                </Avatar>
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: '14px', fontWeight: 800, color: 'var(--tizi-text-primary)' }}>
                                      {u.displayName}
                                    </span>
                                    <span style={{ fontSize: '12px', color: 'var(--tizi-text-muted)', fontFamily: 'monospace' }}>
                                      ({u.userId})
                                    </span>
                                    <span
                                      className="tizi-tabular"
                                      style={{
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        padding: '2px 7px',
                                        borderRadius: '6px',
                                        backgroundColor: isSoleOwner
                                          ? 'rgba(245, 158, 11, 0.14)'
                                          : u.powerLevel >= 50
                                          ? 'rgba(35, 165, 90, 0.14)'
                                          : 'var(--tizi-bg-sidebar)',
                                        color: isSoleOwner
                                          ? '#F59E0B'
                                          : u.powerLevel >= 50
                                          ? '#23A55A'
                                          : 'var(--tizi-text-muted)',
                                      }}
                                    >
                                      {isSoleOwner
                                        ? 'Owner · PL 100'
                                        : u.powerLevel >= 50
                                        ? `Moderator · PL ${u.powerLevel}`
                                        : `Member · PL ${u.powerLevel}`}
                                    </span>
                                    {u.banned && (
                                      <span
                                        style={{
                                          fontSize: '11px',
                                          fontWeight: 800,
                                          padding: '2px 7px',
                                          borderRadius: '6px',
                                          backgroundColor: 'rgba(242, 63, 67, 0.16)',
                                          color: '#F23F43',
                                        }}
                                      >
                                        SUSPENDED
                                      </span>
                                    )}
                                    {isRecentlySaved && (
                                      <span
                                        style={{
                                          fontSize: '11px',
                                          fontWeight: 800,
                                          color: '#10B981',
                                        }}
                                      >
                                        Saved ✓
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: '12px', color: 'var(--tizi-text-muted)', marginTop: '2px' }}>
                                    Device: {u.deviceId} · Assigned Roles: {userRoleIds.length}
                                  </div>
                                </div>
                              </div>

                              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  onClick={() => startDirectMessage(u)}
                                  style={{
                                    height: '32px',
                                    padding: '0 12px',
                                    borderRadius: '8px',
                                    border: '1px solid var(--tizi-border-subtle)',
                                    backgroundColor: 'var(--tizi-bg-sidebar)',
                                    color: 'var(--tizi-text-primary)',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Direct Message
                                </button>
                                {!isSoleOwner && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const nextPl = u.powerLevel >= 50 ? 0 : 50;
                                        const nextRoles =
                                          nextPl === 50
                                            ? ['role_moderator', 'role_member']
                                            : ['role_member'];
                                        await updateCurrentUserProfile({
                                          userId: u.userId,
                                          powerLevel: nextPl,
                                          roleIds: nextRoles,
                                        });
                                        setSavedUserId(u.userId);
                                        setTimeout(() => setSavedUserId(null), 1600);
                                      }}
                                      style={{
                                        height: '32px',
                                        padding: '0 12px',
                                        borderRadius: '8px',
                                        border: '1px solid var(--tizi-border-subtle)',
                                        backgroundColor: 'var(--tizi-bg-sidebar)',
                                        color: 'var(--tizi-text-secondary)',
                                        fontSize: '12px',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                      }}
                                    >
                                      {u.powerLevel >= 50 ? 'Set PL 0 (Member)' : 'Set PL 50 (Mod)'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await updateCurrentUserProfile({
                                          userId: u.userId,
                                          banned: !u.banned,
                                        });
                                        setSavedUserId(u.userId);
                                        setTimeout(() => setSavedUserId(null), 1600);
                                      }}
                                      style={{
                                        height: '32px',
                                        padding: '0 12px',
                                        borderRadius: '8px',
                                        border: '1px solid rgba(245, 158, 11, 0.4)',
                                        backgroundColor: 'rgba(245, 158, 11, 0.12)',
                                        color: '#F59E0B',
                                        fontSize: '12px',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                      }}
                                    >
                                      {u.banned ? 'Restore Access' : 'Suspend'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => deleteUserById(u.userId)}
                                      style={{
                                        height: '32px',
                                        padding: '0 12px',
                                        borderRadius: '8px',
                                        border: '1px solid rgba(242, 63, 67, 0.35)',
                                        backgroundColor: 'rgba(242, 63, 67, 0.12)',
                                        color: '#F23F43',
                                        fontSize: '12px',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                      }}
                                    >
                                      Delete
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>

                            {/* Interactive Role Assignment Buttons for this User */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span style={{ color: 'var(--tizi-text-muted)', fontSize: '11px', fontWeight: 700 }}>
                                Roles:
                              </span>
                              {roles.map((r) => {
                                const hasRole = userRoleIds.includes(r.roleId);
                                return (
                                  <button
                                    key={r.roleId}
                                    type="button"
                                    onClick={async () => {
                                      if (isSoleOwner && r.roleId === 'role_admin') return;
                                      const nextRoleIds = hasRole
                                        ? userRoleIds.filter((id) => id !== r.roleId)
                                        : [...userRoleIds, r.roleId];
                                      const safeRoles =
                                        nextRoleIds.length > 0 ? nextRoleIds : ['role_member'];
                                      const maxPl = roles
                                        .filter((roleObj) => safeRoles.includes(roleObj.roleId))
                                        .reduce((m, roleObj) => Math.max(m, roleObj.powerLevel), 0);
                                      await updateCurrentUserProfile({
                                        userId: u.userId,
                                        roleIds: safeRoles,
                                        powerLevel: isSoleOwner ? 100 : maxPl,
                                      });
                                      setSavedUserId(u.userId);
                                      setTimeout(() => setSavedUserId(null), 1600);
                                    }}
                                    style={{
                                      height: '26px',
                                      padding: '0 10px',
                                      borderRadius: '7px',
                                      border: hasRole
                                        ? '1px solid var(--tizi-accent)'
                                        : '1px solid var(--tizi-border-subtle)',
                                      backgroundColor: hasRole
                                        ? 'color-mix(in srgb, var(--tizi-accent) 16%, transparent)'
                                        : 'var(--tizi-bg-sidebar)',
                                      color: hasRole ? 'var(--tizi-text-primary)' : 'var(--tizi-text-secondary)',
                                      fontSize: '11px',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    {hasRole ? '✓ ' : '+ '}
                                    {r.name} (PL {r.powerLevel})
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </Box>
                  </>
                )}

                {/* TAB 4: ROLES & GRANULAR PERMISSIONS */}
                {subTab === 'roles' && (
                  <>
                    <SequenceCard
                      variant="SurfaceVariant"
                      direction="Column"
                      gap="200"
                      style={{
                        padding: config.space.S400,
                        borderRadius: config.radii.R400,
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        border: '1px solid var(--tizi-border-subtle)',
                      }}
                    >
                      <Text size="H4">Create Custom Role</Text>
                      <Text size="T200" priority="300">
                        Roles define real permissions enforced across message sending, file uploads,
                        message pinning, moderation, and channel access.
                      </Text>
                      <form onSubmit={handleCreateRole}>
                        <Box gap="200" wrap="Wrap" alignItems="Center">
                          <Input
                            value={roleName}
                            onChange={(e: any) => setRoleName(e.target.value)}
                            placeholder="Role Name (e.g. Reviewer)"
                            variant="Surface"
                            size="400"
                            radii="300"
                          />
                          <Input
                            value={rolePower}
                            onChange={(e: any) => setRolePower(e.target.value)}
                            placeholder="Power Level (0-99)"
                            variant="Surface"
                            size="400"
                            radii="300"
                          />
                          <Input
                            value={roleColor}
                            onChange={(e: any) => setRoleColor(e.target.value)}
                            placeholder="#0DBD8B"
                            variant="Surface"
                            size="400"
                            radii="300"
                          />
                          <Button type="submit" size="400" variant="Primary" radii="300">
                            <Text size="B300">Add Role</Text>
                          </Button>
                        </Box>
                      </form>
                    </SequenceCard>

                    <Box direction="Column" gap="200">
                      {roles.map((role) => {
                        const memberCount = users.filter((u) =>
                          (u.roleIds || []).includes(role.roleId)
                        ).length;
                        const isRoleSaved = savedRoleId === role.roleId;
                        return (
                          <SequenceCard
                            key={role.roleId}
                            variant="SurfaceVariant"
                            direction="Column"
                            gap="200"
                            style={{
                              padding: config.space.S300,
                              borderRadius: config.radii.R400,
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              border: isRoleSaved
                                ? '1px solid var(--tizi-accent)'
                                : '1px solid var(--tizi-border-subtle)',
                            }}
                          >
                            <Box justifyContent="SpaceBetween" alignItems="Center" wrap="Wrap" gap="100">
                              <Box alignItems="Center" gap="200">
                                <Box
                                  as="span"
                                  style={{
                                    width: toRem(14),
                                    height: toRem(14),
                                    borderRadius: '50%',
                                    backgroundColor: role.color,
                                  }}
                                />
                                <Text size="H5">{role.name}</Text>
                                <span
                                  className="tizi-tabular"
                                  style={{
                                    fontSize: '12px',
                                    color: 'var(--tizi-text-muted)',
                                    fontWeight: 600,
                                  }}
                                >
                                  Power Level {role.powerLevel} · {memberCount}{' '}
                                  {memberCount === 1 ? 'member' : 'members'}
                                </span>
                                {isRoleSaved && (
                                  <span
                                    style={{
                                      fontSize: '11px',
                                      fontWeight: 800,
                                      color: '#10B981',
                                    }}
                                  >
                                    Role Rules Saved ✓
                                  </span>
                                )}
                              </Box>
                              {!role.isDefault && role.roleId !== 'role_admin' && (
                                <Button
                                  size="300"
                                  variant="Critical"
                                  fill="Soft"
                                  radii="300"
                                  onClick={() => deleteRoleById(role.roleId)}
                                >
                                  <Text size="B300">Delete Role</Text>
                                </Button>
                              )}
                            </Box>

                            <div
                              style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                                gap: '8px',
                              }}
                            >
                              {(Object.keys(role.permissions) as Array<keyof RolePermissions>).map(
                                (permKey) => {
                                  const enabled = role.permissions[permKey];
                                  const meta = PERMISSION_DESCRIPTIONS[permKey] || {
                                    label: permKey,
                                    summary: '',
                                  };
                                  return (
                                    <button
                                      key={permKey}
                                      type="button"
                                      onClick={() => toggleRolePermission(role, permKey)}
                                      style={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'flex-start',
                                        gap: '2px',
                                        padding: '8px 10px',
                                        borderRadius: '8px',
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                        backgroundColor: enabled
                                          ? 'var(--tizi-accent-soft)'
                                          : 'var(--tizi-bg-canvas)',
                                        border: enabled
                                          ? '1px solid var(--tizi-accent-border)'
                                          : '1px solid var(--tizi-border-subtle)',
                                        color: 'var(--tizi-text-primary)',
                                      }}
                                    >
                                      <Box
                                        alignItems="Center"
                                        justifyContent="SpaceBetween"
                                        style={{ width: '100%' }}
                                      >
                                        <span style={{ fontSize: '12px', fontWeight: 700 }}>
                                          {meta.label}
                                        </span>
                                        <span
                                          style={{
                                            fontSize: '11px',
                                            fontWeight: 700,
                                            color: enabled
                                              ? 'var(--tizi-accent)'
                                              : 'var(--tizi-text-muted)',
                                          }}
                                        >
                                          {enabled ? 'Enabled ✓' : 'Blocked ✕'}
                                        </span>
                                      </Box>
                                      <span
                                        style={{
                                          fontSize: '11px',
                                          color: 'var(--tizi-text-muted)',
                                          lineHeight: 1.3,
                                        }}
                                      >
                                        {meta.summary}
                                      </span>
                                    </button>
                                  );
                                }
                              )}
                            </div>
                          </SequenceCard>
                        );
                      })}
                    </Box>
                  </>
                )}

                {/* TAB 4: SERVERS & CHANNEL RULES GOVERNANCE */}
                {subTab === 'spaces' && (
                  <Box direction="Column" gap="300">
                    <Box direction="Column" gap="100">
                      <Text size="H4">Channel Rules &amp; Power Level Enforcement</Text>
                      <Text size="T200" priority="300">
                        Configure Minimum Send Power Level and Slowmode Cooldown per channel. Rules
                        take effect immediately in the chat composer and on the server API.
                      </Text>
                    </Box>

                    {rooms
                      .filter((r) => !r.isDirect)
                      .map((room) => {
                        const minPl = room.minSendPowerLevel || 0;
                        const slowmode = room.slowmodeSeconds || 0;
                        const isSaved = roomRuleSavedId === room.roomId;
                        return (
                          <SequenceCard
                            key={room.roomId}
                            variant="SurfaceVariant"
                            direction="Column"
                            gap="200"
                            style={{
                              padding: config.space.S300,
                              borderRadius: config.radii.R400,
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              border: '1px solid var(--tizi-border-subtle)',
                            }}
                          >
                            <Box
                              alignItems="Center"
                              justifyContent="SpaceBetween"
                              wrap="Wrap"
                              gap="200"
                            >
                              <Box direction="Column" gap="100">
                                <Box alignItems="Center" gap="100" wrap="Wrap">
                                  <Text size="H5">#{room.name}</Text>
                                  <span
                                    style={{
                                      fontSize: '11px',
                                      color: 'var(--tizi-text-muted)',
                                    }}
                                  >
                                    ({room.category} · Level {room.sortOrder ?? 1})
                                  </span>
                                  {isSaved && (
                                    <span
                                      style={{
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        color: 'var(--tizi-accent)',
                                      }}
                                    >
                                      Rules Updated ✓
                                    </span>
                                  )}
                                </Box>
                                <Text size="T200" priority="300">
                                  {room.topic || 'No channel topic set'} · Members:{' '}
                                  {room.memberIds.length} · Access: {room.joinRule || 'public'}
                                </Text>
                              </Box>

                              <Box alignItems="Center" gap="100" wrap="Wrap">
                                <Button
                                  type="button"
                                  size="300"
                                  variant="Secondary"
                                  fill="Soft"
                                  radii="300"
                                  onClick={() => {
                                    const nextOrder = Math.max(1, (room.sortOrder ?? 1) - 1);
                                    reorderRoomsAndCategories({
                                      spaceId: room.spaceId,
                                      roomOrders: [
                                        {
                                          roomId: room.roomId,
                                          sortOrder: nextOrder,
                                          category: room.category,
                                        },
                                      ],
                                    });
                                  }}
                                >
                                  <Text size="B300">↑ Level Up</Text>
                                </Button>
                                <Button
                                  type="button"
                                  size="300"
                                  variant="Secondary"
                                  fill="Soft"
                                  radii="300"
                                  onClick={() => {
                                    const nextOrder = (room.sortOrder ?? 1) + 1;
                                    reorderRoomsAndCategories({
                                      spaceId: room.spaceId,
                                      roomOrders: [
                                        {
                                          roomId: room.roomId,
                                          sortOrder: nextOrder,
                                          category: room.category,
                                        },
                                      ],
                                    });
                                  }}
                                >
                                  <Text size="B300">↓ Level Down</Text>
                                </Button>
                                <Button
                                  type="button"
                                  size="300"
                                  variant={room.isFavorite ? 'Primary' : 'Secondary'}
                                  fill="Soft"
                                  radii="300"
                                  before={
                                    <Icon
                                      size="50"
                                      src={Icons.Star}
                                      filled={Boolean(room.isFavorite)}
                                    />
                                  }
                                  onClick={() => toggleFavoriteRoom(room.roomId)}
                                >
                                  <Text size="B300">
                                    {room.isFavorite ? 'Favourited' : 'Star Channel'}
                                  </Text>
                                </Button>
                              </Box>
                            </Box>

                            <Box wrap="Wrap" gap="300" alignItems="Center">
                              {/* Min Send Power Level Selector */}
                              <Box direction="Column" gap="100" style={{ flex: '1 1 220px' }}>
                                <Text size="L400">Who Can Send Messages (Power Level)</Text>
                                <Box gap="100" wrap="Wrap">
                                  {[
                                    { pl: 0, label: 'All Members (PL 0+)' },
                                    { pl: 25, label: 'Trusted (PL 25+)' },
                                    { pl: 50, label: 'Moderators (PL 50+)' },
                                    { pl: 100, label: 'Owners Only (PL 100)' },
                                  ].map((opt) => (
                                    <Button
                                      key={opt.pl}
                                      type="button"
                                      size="300"
                                      variant={minPl === opt.pl ? 'Primary' : 'Secondary'}
                                      fill={minPl === opt.pl ? 'Solid' : 'Soft'}
                                      radii="300"
                                      onClick={() =>
                                        handleUpdateRoomRules(room, {
                                          minSendPowerLevel: opt.pl,
                                        })
                                      }
                                    >
                                      <Text size="B300">{opt.label}</Text>
                                    </Button>
                                  ))}
                                </Box>
                              </Box>

                              {/* Slowmode Cooldown Selector */}
                              <Box direction="Column" gap="100" style={{ flex: '1 1 220px' }}>
                                <Text size="L400">Slowmode Cooldown</Text>
                                <Box gap="100" wrap="Wrap">
                                  {[
                                    { sec: 0, label: 'Off' },
                                    { sec: 5, label: '5s' },
                                    { sec: 15, label: '15s' },
                                    { sec: 30, label: '30s' },
                                    { sec: 60, label: '60s' },
                                  ].map((opt) => (
                                    <Button
                                      key={opt.sec}
                                      type="button"
                                      size="300"
                                      variant={slowmode === opt.sec ? 'Primary' : 'Secondary'}
                                      fill={slowmode === opt.sec ? 'Solid' : 'Soft'}
                                      radii="300"
                                      onClick={() =>
                                        handleUpdateRoomRules(room, {
                                          slowmodeSeconds: opt.sec,
                                        })
                                      }
                                    >
                                      <Text size="B300">{opt.label}</Text>
                                    </Button>
                                  ))}
                                </Box>
                              </Box>
                            </Box>
                          </SequenceCard>
                        );
                      })}

                    <Line variant="Surface" size="300" />

                    <Text size="H4">Workspaces / Servers ({spaces.length})</Text>
                    {spaces.map((sp) => (
                      <div
                        key={sp.spaceId}
                        style={{
                          padding: '14px 18px',
                          borderRadius: '14px',
                          backgroundColor: 'var(--tizi-bg-elevated)',
                          border: '1px solid var(--tizi-border-subtle)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '14px', fontWeight: 800, color: 'var(--tizi-text-primary)' }}>
                            {sp.name}
                          </span>
                          <span style={{ fontSize: '12px', color: 'var(--tizi-text-muted)', fontFamily: 'monospace' }}>
                            ({sp.alias})
                          </span>
                          <span
                            className="tizi-tabular"
                            style={{
                              fontSize: '11px',
                              color: 'var(--tizi-accent)',
                              fontWeight: 700,
                              padding: '2px 7px',
                              borderRadius: '6px',
                              backgroundColor: 'color-mix(in srgb, var(--tizi-accent) 14%, transparent)',
                            }}
                          >
                            {sp.roomIds.length} channels
                          </span>
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--tizi-text-secondary)' }}>
                          {sp.topic}
                        </div>
                      </div>
                    ))}
                  </Box>
                )}
              </Box>
          </div>
        </Scroll>
      </Box>
    </Box>
  );
}
