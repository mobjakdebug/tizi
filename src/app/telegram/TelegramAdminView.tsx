import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Ban,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  Copy,
  Database,
  Download,
  HardDrive,
  Hash,
  KeyRound,
  Lock,
  MessageSquare,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Star,
  Terminal,
  Trash2,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  DatabaseDriverType,
  DatabaseMigrationReceipt,
  RolePermissions,
  RoomItem,
  ServerRole,
} from '../../shared/types';
import { useCinnyNode } from '../cinny-node/CinnyNodeContext';
import { parseJsonResponse } from '../cinny-node/apiClientHelpers';
import { TelegramAvatar } from './TelegramAvatar';
import {
  PERMISSION_DESCRIPTIONS,
  PRESET_SQL_QUERIES,
  computeRoleToggleUpdate,
  filterAdminUsers,
  filterNonDirectRooms,
  formatPowerLevelBadge,
  formatStorageSize,
  getDatabaseEngineCards,
  getPresetSqlQueries,
} from './telegramAdminHelpers';
import {
  canModerateTarget,
  getModerationStatusForMember,
} from './telegramModerationHelpers';

type AdminTabId = 'database' | 'security' | 'users' | 'roles' | 'spaces';

interface TelegramSwitchProps {
  checked: boolean;
  label: string;
  onToggle: () => void;
  testId?: string;
}

function TelegramSwitch({ checked, label, onToggle, testId }: TelegramSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      className="tg-switch"
      onClick={onToggle}
    >
      <span className="tg-switch-thumb" />
    </button>
  );
}

export function TelegramAdminView({ onCloseAdmin }: { onCloseAdmin?: () => void }) {
  const {
    currentUser,
    effectivePermissions,
    dbStatus,
    securityPolicy,
    joinRequests,
    users,
    roles,
    spaces,
    rooms,
    authToken,
    configureDatabase,
    testPostgresConnection,
    syncRemoteDatabase,
    migrateDatabaseEngine,
    importDatabaseSnapshot,
    updateSecurityPolicy,
    resolveJoinRequest,
    reorderRoomsAndCategories,
    runAdminSqlQuery,
    updateCurrentUserProfile,
    adminCreateUser,
    deleteUserById,
    moderateMember,
    upsertRole,
    deleteRoleById,
    updateRoomSettings,
    toggleFavoriteRoom,
    startDirectMessage,
    createSpace,
    updateSpaceSettings,
    deleteSpaceById,
  } = useCinnyNode();

  const canAccessAdmin = Boolean(
    currentUser && (currentUser.powerLevel >= 100 || effectivePermissions.adminPanel)
  );

  const [subTab, setSubTab] = useState<AdminTabId>('database');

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
  const [isTestingNeon, setIsTestingNeon] = useState(false);
  const [isSyncingNeon, setIsSyncingNeon] = useState<'push' | 'pull' | null>(null);
  const [pgUrl, setPgUrl] = useState('');
  const [myUrl, setMyUrl] = useState('');
  const prefilledRemoteRef = useRef<{ pg: boolean; my: boolean }>({ pg: false, my: false });
  const [showRemoteUriConfig, setShowRemoteUriConfig] = useState(false);
  const [dbFeedback, setDbFeedback] = useState('');
  const [dbFeedbackOk, setDbFeedbackOk] = useState<boolean>(true);
  const [sqlInput, setSqlInput] = useState(PRESET_SQL_QUERIES[0].sql);
  const [sqlResult, setSqlResult] = useState<{
    columns: string[];
    rows: Record<string, unknown>[];
    error?: string;
  } | null>(null);
  const [runningSql, setRunningSql] = useState(false);

  // Security & Registration Key state
  const [regKeyDraft, setRegKeyDraft] = useState(
    securityPolicy?.registrationKeyValue || 'TIZI-KEY-2026'
  );
  const [securityFeedback, setSecurityFeedback] = useState('');
  const [copiedRegKey, setCopiedRegKey] = useState(false);

  // Members Management state
  const [memberSearch, setMemberSearch] = useState('');
  const [showCreateUserForm, setShowCreateUserForm] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPowerLevel, setNewPowerLevel] = useState<number>(0);
  const [userCreateFeedback, setUserCreateFeedback] = useState('');
  const [savedUserId, setSavedUserId] = useState<string | null>(null);

  // Custom Role Creator state
  const [roleName, setRoleName] = useState('');
  const [roleColor, setRoleColor] = useState('#8774E1');
  const [rolePower, setRolePower] = useState('25');
  const [savedRoleId, setSavedRoleId] = useState<string | null>(null);

  // Channel & Server Governance state
  const [channelSearch, setChannelSearch] = useState('');
  const [roomRuleSavedId, setRoomRuleSavedId] = useState<string | null>(null);
  const [showCreateServerForm, setShowCreateServerForm] = useState(false);
  const [newServerName, setNewServerName] = useState('');
  const [newServerTopic, setNewServerTopic] = useState('');
  const [editingSpaceId, setEditingSpaceId] = useState<string | null>(null);
  const [editingSpaceName, setEditingSpaceName] = useState('');
  const [editingSpaceTopic, setEditingSpaceTopic] = useState('');
  const [confirmDeleteSpaceId, setConfirmDeleteSpaceId] = useState<string | null>(null);
  const [serverFeedback, setServerFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Moderation drawers state
  const [expandedModUserId, setExpandedModUserId] = useState<string | null>(null);
  const [expandedModRoomId, setExpandedModRoomId] = useState<string | null>(null);
  const [expandedModSpaceId, setExpandedModSpaceId] = useState<string | null>(null);
  const [modFeedback, setModFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (dbStatus?.activeDriver) {
      setSelectedDriver(dbStatus.activeDriver);
      setMigrationSource(dbStatus.activeDriver);
    }
    if (dbStatus?.lastMigration) {
      setMigrationReceipt(dbStatus.lastMigration);
    }
    if (dbStatus?.postgresUrlMasked && !prefilledRemoteRef.current.pg && !pgUrl) {
      prefilledRemoteRef.current.pg = true;
      setPgUrl(dbStatus.postgresUrlMasked);
    }
    if (dbStatus?.mysqlUrlMasked && !prefilledRemoteRef.current.my && !myUrl) {
      prefilledRemoteRef.current.my = true;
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
    runAdminSqlQuery(PRESET_SQL_QUERIES[0].sql)
      .then(setSqlResult)
      .catch(() => {});
  }, [runAdminSqlQuery, canAccessAdmin]);

  const engineCards = useMemo(() => getDatabaseEngineCards(dbStatus), [dbStatus]);
  const presetSqlQueries = useMemo(
    () => getPresetSqlQueries(dbStatus?.activeDriver, Boolean(dbStatus?.isNeon)),
    [dbStatus?.activeDriver, dbStatus?.isNeon]
  );
  const totalRecords = useMemo(() => {
    if (!dbStatus?.tableCounts) return 0;
    return Object.values(dbStatus.tableCounts).reduce((sum, n) => sum + Number(n || 0), 0);
  }, [dbStatus?.tableCounts]);

  const pendingJoinRequests = useMemo(
    () => joinRequests.filter((r) => r.status === 'pending'),
    [joinRequests]
  );
  const filteredUsers = useMemo(
    () => filterAdminUsers(users, memberSearch),
    [users, memberSearch]
  );
  const filteredChannels = useMemo(
    () => filterNonDirectRooms(rooms, channelSearch),
    [rooms, channelSearch]
  );

  if (!canAccessAdmin) {
    return (
      <div
        style={{
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '14px',
          padding: '32px',
          backgroundColor: 'var(--tg-bg-secondary)',
          color: 'var(--tg-text-primary)',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: '50%',
            backgroundColor: 'rgba(239, 83, 80, 0.14)',
            color: '#EF5350',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ShieldAlert size={28} />
        </div>
        <div style={{ fontSize: '18px', fontWeight: 700 }}>Administrator Access Required</div>
        <div style={{ fontSize: '13.5px', color: 'var(--tg-text-muted)', maxWidth: 420, lineHeight: 1.5 }}>
          Only the Server Owner or members granted Server Admin Console access can configure
          storage engines, security policies, and role permissions.
        </div>
        {onCloseAdmin && (
          <button
            type="button"
            className="tg-admin-btn tg-admin-btn-primary"
            onClick={onCloseAdmin}
          >
            Return to Chats
          </button>
        )}
      </div>
    );
  }

  const handleSaveDriver = async (targetDriver?: DatabaseDriverType) => {
    const drv = targetDriver || selectedDriver;
    setSelectedDriver(drv);
    setDbFeedback(`Connecting and switching primary storage to ${drv.toUpperCase()}...`);
    setDbFeedbackOk(true);
    const res = await configureDatabase({
      driver: drv,
      postgresUrl: pgUrl.trim() && !pgUrl.includes('****') ? pgUrl.trim() : undefined,
      mysqlUrl: myUrl.trim() && !myUrl.includes('****') ? myUrl.trim() : undefined,
    });
    setDbFeedbackOk(res.ok);
    setDbFeedback(res.message);
  };

  const handleTestNeon = async () => {
    setIsTestingNeon(true);
    setDbFeedback('Testing PostgreSQL / Neon connection...');
    setDbFeedbackOk(true);
    try {
      const cleanUri = pgUrl.trim() && !pgUrl.includes('****') ? pgUrl.trim() : undefined;
      const res = await testPostgresConnection(cleanUri);
      setDbFeedbackOk(res.ok);
      setDbFeedback(res.message);
    } finally {
      setIsTestingNeon(false);
    }
  };

  const handleConnectNeon = async () => {
    const cleanUri = pgUrl.trim() && !pgUrl.includes('****') ? pgUrl.trim() : undefined;
    setSelectedDriver('postgres');
    setDbFeedback('Connecting to Neon / PostgreSQL and syncing all 11 tables...');
    setDbFeedbackOk(true);
    const res = await configureDatabase({
      driver: 'postgres',
      postgresUrl: cleanUri,
    });
    setDbFeedbackOk(res.ok);
    setDbFeedback(res.message);
  };

  const handleSyncNeon = async (direction: 'push' | 'pull') => {
    setIsSyncingNeon(direction);
    setDbFeedback(
      direction === 'push'
        ? 'Pushing local tables & snapshot to Neon PostgreSQL...'
        : 'Pulling remote snapshot from Neon PostgreSQL...'
    );
    setDbFeedbackOk(true);
    try {
      const res = await syncRemoteDatabase(direction);
      setDbFeedbackOk(res.ok);
      setDbFeedback(res.message);
    } finally {
      setIsSyncingNeon(null);
    }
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
        postgresUrl: pgUrl.trim() && !pgUrl.includes('****') ? pgUrl.trim() : undefined,
        mysqlUrl: myUrl.trim() && !myUrl.includes('****') ? myUrl.trim() : undefined,
        switchActiveToTarget: switchActiveOnMigrate,
      });
      setDbFeedbackOk(res.ok);
      setDbFeedback(res.message);
      if (res.receipt) setMigrationReceipt(res.receipt);
      if (switchActiveOnMigrate && res.ok) setSelectedDriver(migrationTarget);
    } finally {
      setIsMigrating(false);
    }
  };

  const handleExportSnapshot = async () => {
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/admin/db/export', { headers });
      const data = await parseJsonResponse(res);
      if (!res.ok) throw new Error('Export failed');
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
      setDbFeedback('Exported encrypted database snapshot JSON.');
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
    setRunningSql(true);
    try {
      const res = await runAdminSqlQuery(q);
      setSqlResult(res);
    } finally {
      setRunningSql(false);
    }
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
        `Created ${created.displayName} (@${created.username} · PL ${created.powerLevel})`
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

  const handleModerate = async (params: {
    targetUserId: string;
    scope: 'room' | 'space' | 'global';
    targetId?: string;
    action: 'kick' | 'ban' | 'unban' | 'add';
    label: string;
  }) => {
    const res = await moderateMember({
      targetUserId: params.targetUserId,
      scope: params.scope,
      targetId: params.targetId,
      action: params.action,
    });
    if (res.ok) {
      setModFeedback({ ok: true, text: params.label });
      setSavedUserId(params.targetUserId);
      setTimeout(() => setSavedUserId((cur) => (cur === params.targetUserId ? null : cur)), 1600);
    } else {
      setModFeedback({ ok: false, text: res.error || 'Moderation action failed' });
    }
    setTimeout(() => setModFeedback(null), 3200);
  };

  const tabs: Array<{
    id: AdminTabId;
    label: string;
    count?: number;
    alert?: boolean;
    icon: React.ReactNode;
  }> = [
    { id: 'database', label: 'Databases', icon: <Database size={15} /> },
    {
      id: 'security',
      label: 'Security & Access',
      count: pendingJoinRequests.length > 0 ? pendingJoinRequests.length : undefined,
      alert: pendingJoinRequests.length > 0,
      icon: <ShieldCheck size={15} />,
    },
    { id: 'users', label: 'Members', count: users.length, icon: <Users size={15} /> },
    { id: 'roles', label: 'Roles', count: roles.length, icon: <Sliders size={15} /> },
    {
      id: 'spaces',
      label: 'Channels',
      count: rooms.filter((r) => !r.isDirect).length,
      icon: <Hash size={15} />,
    },
  ];

  return (
    <div
      data-testid="tg-admin-console"
      style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--tg-bg-secondary)',
        color: 'var(--tg-text-primary)',
        minHeight: 0,
      }}
    >
      {/* Telegram Horizontal Underline Sub-Tab Bar */}
      <div
        className="tg-folder-tabs"
        role="tablist"
        aria-label="Administration sections"
        style={{
          backgroundColor: 'var(--tg-bg-primary)',
          padding: '0 16px',
          gap: '6px',
        }}
      >
        {tabs.map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-active={active}
              data-testid={`tg-admin-tab-${tab.id}`}
              className="tg-folder-tab"
              onClick={() => setSubTab(tab.id)}
              style={{ height: 46, padding: '0 14px' }}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  style={{
                    fontSize: '11.5px',
                    fontWeight: 700,
                    fontVariantNumeric: 'tabular-nums',
                    color: tab.alert
                      ? '#EF5350'
                      : active
                      ? 'var(--tg-accent)'
                      : 'var(--tg-text-muted)',
                  }}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Main Scrollable Content */}
      <div className="tg-scroll" style={{ flex: 1, minHeight: 0 }}>
        <div
          style={{
            maxWidth: 980,
            margin: '0 auto',
            padding: '20px 20px 36px',
            display: 'flex',
            flexDirection: 'column',
            gap: '18px',
          }}
        >
          {/* ============================================================== */}
          {/* TAB 1: DATABASES, LIVE MIGRATION & SQL QUERY RUNNER            */}
          {/* ============================================================== */}
          {subTab === 'database' && (
            <>
              {dbStatus?.ephemeralWarning && (
                <div
                  data-testid="ephemeral-storage-warning"
                  role="alert"
                  style={{
                    padding: '12px 16px',
                    borderRadius: '12px',
                    backgroundColor: 'rgba(245, 158, 11, 0.14)',
                    border: '1px solid rgba(245, 158, 11, 0.4)',
                    color: 'var(--tg-text-primary)',
                    fontSize: '13px',
                    lineHeight: 1.5,
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                  }}
                >
                  <ShieldAlert size={18} style={{ color: '#F59E0B', flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <strong style={{ color: '#F59E0B' }}>Serverless Ephemeral Storage Warning:</strong>{' '}
                    <code>DATABASE_URL</code> is not set in your deployment environment variables. Local files in{' '}
                    <code>/tmp</code> reset across Vercel cold starts — add your Neon PostgreSQL connection string as{' '}
                    <code>DATABASE_URL</code> in Vercel Project Settings &rarr; Environment Variables and redeploy so users,
                    sessions, and messages persist permanently.
                  </div>
                </div>
              )}

              {/* Clean KPI Summary Strip */}
              <div
                className="tg-admin-section"
                style={{ padding: '16px 20px', gap: '14px' }}
              >
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                    gap: '16px',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)', fontWeight: 500 }}>
                      Primary Storage Driver
                    </div>
                    <div
                      style={{
                        fontSize: '18px',
                        fontWeight: 700,
                        marginTop: '3px',
                        color: 'var(--tg-accent)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {(dbStatus?.activeDriver || 'sqlite').toUpperCase()}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)', fontWeight: 500 }}>
                      Synchronized Size
                    </div>
                    <div
                      style={{
                        fontSize: '18px',
                        fontWeight: 700,
                        marginTop: '3px',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {formatStorageSize(dbStatus?.storageBytes || 0)}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)', fontWeight: 500 }}>
                      Total Database Records
                    </div>
                    <div
                      style={{
                        fontSize: '18px',
                        fontWeight: 700,
                        marginTop: '3px',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {totalRecords}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)', fontWeight: 500 }}>
                      Drivers Ready
                    </div>
                    <div
                      style={{
                        fontSize: '18px',
                        fontWeight: 700,
                        marginTop: '3px',
                        color: '#31B545',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {engineCards.filter((c) => c.connected).length} / {engineCards.length}
                    </div>
                  </div>
                </div>
              </div>

              {/* Storage Engines Matrix */}
              <section className="tg-admin-section">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px',
                  }}
                >
                  <div>
                    <h2 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>
                      Storage Engines
                    </h2>
                    <p
                      style={{
                        fontSize: '13px',
                        color: 'var(--tg-text-muted)',
                        margin: '3px 0 0',
                      }}
                    >
                      Switch active relational or snapshot storage without restarting the node.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="tg-admin-btn"
                    onClick={() => setShowRemoteUriConfig((v) => !v)}
                  >
                    <Server size={15} />
                    <span>{showRemoteUriConfig ? 'Hide Remote URIs' : 'Remote URIs'}</span>
                  </button>
                </div>

                <div
                  data-testid="database-connection-matrix"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                    gap: '12px',
                  }}
                >
                  {engineCards.map((eng) => (
                    <div
                      key={eng.id}
                      data-testid={`db-engine-card-${eng.id}`}
                      style={{
                        padding: '14px',
                        borderRadius: '12px',
                        backgroundColor: 'var(--tg-bg-secondary)',
                        border: eng.isPrimary
                          ? '1.5px solid var(--tg-accent)'
                          : '1px solid var(--tg-border)',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '12px',
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              minWidth: 0,
                            }}
                          >
                            <HardDrive
                              size={15}
                              style={{
                                flexShrink: 0,
                                color: eng.isPrimary ? 'var(--tg-accent)' : 'var(--tg-text-muted)',
                              }}
                            />
                            <span
                              style={{
                                fontSize: '13.5px',
                                fontWeight: 700,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {eng.name}
                            </span>
                          </div>
                          <span
                            style={{
                              fontSize: '11.5px',
                              fontWeight: 700,
                              flexShrink: 0,
                              whiteSpace: 'nowrap',
                              color: eng.isPrimary
                                ? 'var(--tg-accent)'
                                : eng.connected
                                ? '#31B545'
                                : 'var(--tg-text-muted)',
                            }}
                          >
                            {eng.isPrimary ? 'Primary' : eng.connected ? 'Ready' : 'Standby'}
                          </span>
                        </div>

                        <div style={{ fontSize: '12.5px', color: 'var(--tg-text-secondary)' }}>
                          {eng.modeLabel}
                        </div>

                        <div
                          title={eng.endpoint}
                          style={{
                            fontFamily: 'monospace',
                            fontSize: '11.5px',
                            color: 'var(--tg-text-muted)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {eng.endpoint}
                        </div>
                      </div>

                      <button
                        type="button"
                        className={`tg-admin-btn ${
                          eng.isPrimary ? 'tg-admin-btn-primary' : ''
                        }`}
                        style={{ width: '100%', height: 34 }}
                        onClick={() => handleSaveDriver(eng.id)}
                      >
                        {eng.isPrimary ? (
                          <>
                            <Check size={14} />
                            <span>Active Primary</span>
                          </>
                        ) : (
                          <span>Switch to {eng.name}</span>
                        )}
                      </button>
                    </div>
                  ))}
                </div>

                {/* Remote Connection URIs Drawer */}
                {showRemoteUriConfig && (
                  <div
                    style={{
                      paddingTop: '14px',
                      borderTop: '1px solid var(--tg-border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px',
                    }}
                  >
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
                        gap: '12px',
                      }}
                    >
                      <label style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                        <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--tg-text-muted)' }}>
                          PostgreSQL Connection URI (DATABASE_URL)
                        </span>
                        <input
                          type="text"
                          className="tg-admin-input"
                          value={pgUrl}
                          onChange={(e) => setPgUrl(e.target.value)}
                          placeholder="postgresql://user:password@host:5432/tizi_db"
                          style={{ fontFamily: 'monospace', width: '100%' }}
                        />
                      </label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                        <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--tg-text-muted)' }}>
                          MySQL / MariaDB Connection URI (MYSQL_URL)
                        </span>
                        <input
                          type="text"
                          className="tg-admin-input"
                          value={myUrl}
                          onChange={(e) => setMyUrl(e.target.value)}
                          placeholder="mysql://root:password@host:3306/tizi_db"
                          style={{ fontFamily: 'monospace', width: '100%' }}
                        />
                      </label>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="tg-admin-btn tg-admin-btn-primary"
                        onClick={() => handleSaveDriver()}
                      >
                        <RefreshCw size={14} />
                        <span>Save &amp; Test Connection</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Table Counts Bar */}
                {dbStatus && (
                  <div
                    style={{
                      paddingTop: '12px',
                      borderTop: '1px solid var(--tg-border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '10px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: 600,
                        color: 'var(--tg-text-muted)',
                      }}
                    >
                      Table Row Counts
                    </span>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '14px',
                        flexWrap: 'wrap',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {Object.entries(dbStatus.tableCounts).map(([table, count]) => (
                        <div key={table} style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                          <span style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                            {table}:
                          </span>
                          <span style={{ fontSize: '12.5px', fontWeight: 700 }}>{count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {dbFeedback && (
                  <div
                    data-testid="db-feedback-banner"
                    style={{
                      padding: '10px 14px',
                      borderRadius: '10px',
                      backgroundColor: dbFeedbackOk
                        ? 'rgba(49, 181, 69, 0.14)'
                        : 'rgba(239, 83, 80, 0.14)',
                      color: dbFeedbackOk ? '#31B545' : '#EF5350',
                      fontSize: '13px',
                      fontWeight: 600,
                    }}
                  >
                    {dbFeedback}
                  </div>
                )}
              </section>

              {/* Neon Serverless PostgreSQL & Vercel Integration */}
              <section className="tg-admin-section" data-testid="neon-vercel-card">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: '10px',
                        backgroundColor: 'rgba(0, 229, 153, 0.12)',
                        color: '#00E599',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Cloud size={18} />
                    </div>
                    <div>
                      <h2 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>
                        Neon Serverless PostgreSQL &amp; Vercel Sync
                      </h2>
                      <p
                        style={{
                          fontSize: '12.5px',
                          color: 'var(--tg-text-muted)',
                          margin: '2px 0 0',
                        }}
                      >
                        Persist all users, servers, channels, and messages across Vercel serverless lambdas via Neon.
                      </p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: 700,
                        padding: '4px 10px',
                        borderRadius: '999px',
                        backgroundColor:
                          dbStatus?.postgresMode === 'remote-pool'
                            ? 'rgba(49, 181, 69, 0.14)'
                            : 'rgba(135, 116, 225, 0.14)',
                        color:
                          dbStatus?.postgresMode === 'remote-pool' ? '#31B545' : 'var(--tg-accent)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {dbStatus?.postgresMode === 'remote-pool'
                        ? `Connected · ${dbStatus.postgresLatencyMs ?? '—'}ms`
                        : 'Embedded Local Mirror'}
                    </span>
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: 600,
                        padding: '4px 10px',
                        borderRadius: '999px',
                        backgroundColor: 'var(--tg-bg-secondary)',
                        border: '1px solid var(--tg-border)',
                        color: dbStatus?.postgresEnvConfigured ? '#31B545' : 'var(--tg-text-muted)',
                      }}
                    >
                      {dbStatus?.postgresEnvConfigured
                        ? 'Vercel Env: Detected'
                        : 'Runtime URI Mode'}
                    </span>
                  </div>
                </div>

                {dbStatus?.postgresVersion && (
                  <div
                    style={{
                      fontSize: '12px',
                      color: 'var(--tg-text-secondary)',
                      fontFamily: 'monospace',
                    }}
                  >
                    Engine: {dbStatus.postgresVersion}
                    {dbStatus.postgresTarget ? ` · ${dbStatus.postgresTarget}` : ''}
                  </div>
                )}

                <label style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--tg-text-muted)' }}>
                    Neon Connection URI (DATABASE_URL / POSTGRES_URL)
                  </span>
                  <input
                    type="text"
                    className="tg-admin-input"
                    aria-label="Neon Connection URI"
                    value={pgUrl}
                    onChange={(e) => setPgUrl(e.target.value)}
                    placeholder="postgresql://neondb_owner:password@ep-example.us-east-2.aws.neon.tech/neondb?sslmode=require"
                    style={{ fontFamily: 'monospace', width: '100%' }}
                  />
                </label>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '8px',
                  }}
                >
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      data-testid="neon-test-btn"
                      className="tg-admin-btn"
                      disabled={isTestingNeon}
                      onClick={handleTestNeon}
                    >
                      <RefreshCw size={14} />
                      <span>{isTestingNeon ? 'Testing...' : 'Test URI'}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="neon-connect-btn"
                      className="tg-admin-btn tg-admin-btn-primary"
                      onClick={handleConnectNeon}
                    >
                      <Database size={14} />
                      <span>Connect &amp; Sync Neon</span>
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      data-testid="neon-push-btn"
                      className="tg-admin-btn"
                      disabled={isSyncingNeon !== null}
                      onClick={() => handleSyncNeon('push')}
                    >
                      <Upload size={14} />
                      <span>{isSyncingNeon === 'push' ? 'Pushing...' : 'Push Local → Neon'}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="neon-pull-btn"
                      className="tg-admin-btn"
                      disabled={isSyncingNeon !== null}
                      onClick={() => handleSyncNeon('pull')}
                    >
                      <Download size={14} />
                      <span>{isSyncingNeon === 'pull' ? 'Pulling...' : 'Pull Neon → App'}</span>
                    </button>
                  </div>
                </div>
              </section>

              {/* Live Engine Migration & JSON Backups */}
              <section className="tg-admin-section" data-testid="database-migration-studio">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px',
                  }}
                >
                  <div>
                    <h2 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>
                      Engine Migration &amp; Backups
                    </h2>
                    <p
                      style={{
                        fontSize: '13px',
                        color: 'var(--tg-text-muted)',
                        margin: '3px 0 0',
                      }}
                    >
                      Transfer all 10 relational tables with SHA-256 checksum receipts or download a
                      portable JSON snapshot.
                    </p>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <button type="button" className="tg-admin-btn" onClick={handleExportSnapshot}>
                      <Download size={14} />
                      <span>Export JSON</span>
                    </button>
                    <label className="tg-admin-btn" style={{ cursor: 'pointer' }}>
                      <Upload size={14} />
                      <span>Import JSON</span>
                      <input
                        type="file"
                        accept=".json,application/json"
                        onChange={handleImportSnapshotFile}
                        style={{ display: 'none' }}
                      />
                    </label>
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                    gap: '14px',
                    paddingTop: '12px',
                    borderTop: '1px solid var(--tg-border)',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--tg-text-muted)' }}>
                      Source Engine
                    </span>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {(['sqlite', 'json', 'postgres', 'mysql'] as DatabaseDriverType[]).map(
                        (drv) => {
                          const active = migrationSource === drv;
                          return (
                            <button
                              key={`src-${drv}`}
                              type="button"
                              className={`tg-admin-btn ${active ? 'tg-admin-btn-primary' : ''}`}
                              style={{ height: 32, padding: '0 12px', fontSize: '12px' }}
                              onClick={() => setMigrationSource(drv)}
                            >
                              {drv.toUpperCase()}
                            </button>
                          );
                        }
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--tg-text-muted)' }}>
                      Target Engine
                    </span>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {(['sqlite', 'json', 'postgres', 'mysql'] as DatabaseDriverType[]).map(
                        (drv) => {
                          const active = migrationTarget === drv;
                          return (
                            <button
                              key={`dst-${drv}`}
                              type="button"
                              className={`tg-admin-btn ${active ? 'tg-admin-btn-primary' : ''}`}
                              style={{ height: 32, padding: '0 12px', fontSize: '12px' }}
                              onClick={() => setMigrationTarget(drv)}
                            >
                              {drv.toUpperCase()}
                            </button>
                          );
                        }
                      )}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px',
                    paddingTop: '12px',
                    borderTop: '1px solid var(--tg-border)',
                  }}
                >
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '9px',
                      fontSize: '13px',
                      color: 'var(--tg-text-secondary)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={switchActiveOnMigrate}
                      onChange={(e) => setSwitchActiveOnMigrate(e.target.checked)}
                      style={{ accentColor: 'var(--tg-accent)', width: 15, height: 15 }}
                    />
                    <span>
                      Switch active server engine to{' '}
                      <strong style={{ color: 'var(--tg-text-primary)' }}>
                        {migrationTarget.toUpperCase()}
                      </strong>{' '}
                      after completion
                    </span>
                  </label>

                  <button
                    type="button"
                    className="tg-admin-btn tg-admin-btn-primary"
                    disabled={isMigrating}
                    onClick={handleRunMigration}
                  >
                    <span>
                      {isMigrating
                        ? 'Migrating Tables...'
                        : `Migrate ${migrationSource.toUpperCase()} to ${migrationTarget.toUpperCase()}`}
                    </span>
                    <ArrowRight size={15} />
                  </button>
                </div>

                {migrationReceipt && (
                  <div
                    data-testid="migration-receipt-card"
                    style={{
                      padding: '12px 14px',
                      borderRadius: '11px',
                      backgroundColor: 'rgba(49, 181, 69, 0.1)',
                      border: '1px solid rgba(49, 181, 69, 0.35)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '8px',
                      }}
                    >
                      <span style={{ fontSize: '13px', fontWeight: 700, color: '#31B545' }}>
                        Verified Migration Receipt: {migrationReceipt.sourceDriver.toUpperCase()} to{' '}
                        {migrationReceipt.targetDriver.toUpperCase()} (
                        {Object.values(migrationReceipt.rowsMigrated).reduce(
                          (a, b) => a + Number(b),
                          0
                        )}{' '}
                        rows in {migrationReceipt.durationMs}ms)
                      </span>
                      <span
                        style={{
                          fontFamily: 'monospace',
                          fontSize: '11.5px',
                          color: 'var(--tg-text-muted)',
                        }}
                      >
                        SHA-256: {migrationReceipt.checksumSha256.slice(0, 22)}...
                      </span>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '6px 14px',
                        fontSize: '12px',
                        color: 'var(--tg-text-secondary)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {Object.entries(migrationReceipt.rowsMigrated).map(([tbl, cnt]) => (
                        <span key={tbl}>
                          {tbl}:{' '}
                          <strong style={{ color: 'var(--tg-text-primary)' }}>{Number(cnt)}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* SQL Query Runner */}
              <section className="tg-admin-section">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Terminal size={17} style={{ color: 'var(--tg-accent)' }} />
                  <div>
                    <h2 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>
                      SQL Query Runner
                    </h2>
                    <p
                      style={{
                        fontSize: '13px',
                        color: 'var(--tg-text-muted)',
                        margin: '2px 0 0',
                      }}
                    >
                      Execute live queries against the active{' '}
                      <strong style={{ color: 'var(--tg-text-primary)' }}>
                        {(dbStatus?.activeDriver || 'sqlite').toUpperCase()}
                      </strong>{' '}
                      database engine.
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {presetSqlQueries.map((q) => {
                    const active = sqlInput.trim() === q.sql.trim();
                    return (
                      <button
                        key={q.label}
                        type="button"
                        className={`tg-admin-btn ${active ? 'tg-admin-btn-primary' : ''}`}
                        style={{ height: 30, padding: '0 11px', fontSize: '12px' }}
                        onClick={() => handleRunSql(q.sql)}
                      >
                        {q.label}
                      </button>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    className="tg-admin-input"
                    aria-label="SQL Query Input"
                    value={sqlInput}
                    onChange={(e) => setSqlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleRunSql();
                    }}
                    style={{ flex: '1 1 260px', fontFamily: 'monospace' }}
                  />
                  <button
                    type="button"
                    className="tg-admin-btn tg-admin-btn-primary"
                    disabled={runningSql}
                    onClick={() => handleRunSql()}
                    style={{ height: 40, padding: '0 18px' }}
                  >
                    <Play size={14} />
                    <span>{runningSql ? 'Running...' : 'Run SQL'}</span>
                  </button>
                </div>

                {sqlResult && (
                  <div
                    style={{
                      borderRadius: '10px',
                      backgroundColor: 'var(--tg-bg-secondary)',
                      border: '1px solid var(--tg-border)',
                      overflowX: 'auto',
                    }}
                  >
                    {sqlResult.error ? (
                      <div style={{ padding: '12px 14px', fontSize: '13px', color: '#EF5350' }}>
                        SQL Error: {sqlResult.error}
                      </div>
                    ) : sqlResult.rows.length === 0 ? (
                      <div
                        style={{
                          padding: '14px',
                          fontSize: '13px',
                          color: 'var(--tg-text-muted)',
                        }}
                      >
                        Query executed successfully (0 rows returned).
                      </div>
                    ) : (
                      <table className="tg-admin-table">
                        <thead>
                          <tr>
                            {sqlResult.columns.map((col) => (
                              <th key={col}>{col}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {sqlResult.rows.map((row, idx) => (
                            // eslint-disable-next-line react/no-array-index-key
                            <tr key={idx}>
                              {sqlResult.columns.map((col) => (
                                <td key={col} style={{ fontFamily: 'monospace', fontSize: '12px' }}>
                                  {String(row[col] ?? '')}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </section>
            </>
          )}

          {/* ============================================================== */}
          {/* TAB 2: SECURITY, REGISTRATION KEY & JOIN APPROVAL GATE         */}
          {/* ============================================================== */}
          {subTab === 'security' && (
            <>
              <section className="tg-admin-section" data-testid="pq-security-posture-card">
                <div>
                  <h2 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>
                    Post-Quantum &amp; Auth Hardening
                  </h2>
                  <p style={{ fontSize: '13px', color: 'var(--tg-text-muted)', margin: '3px 0 0' }}>
                    Active NIST FIPS-203/204 hybrid cryptography and server protection controls.
                  </p>
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                    gap: '10px',
                    paddingTop: '12px',
                    borderTop: '1px solid var(--tg-border)',
                  }}
                >
                  <div className="tg-surface-card" style={{ padding: '10px 12px', gap: 4 }}>
                    <div style={{ fontSize: '11.5px', color: 'var(--tg-text-muted)', fontWeight: 600 }}>
                      Key Exchange &amp; Signatures
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: 700 }}>
                      ML-KEM-1024 + P-384 · ML-DSA-87
                    </div>
                  </div>
                  <div className="tg-surface-card" style={{ padding: '10px 12px', gap: 4 }}>
                    <div style={{ fontSize: '11.5px', color: 'var(--tg-text-muted)', fontWeight: 600 }}>
                      Wire Cipher &amp; KDF
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: 700 }}>
                      HKDF-SHA-512 · AES-256-GCM · HMAC-SHA-512
                    </div>
                  </div>
                  <div className="tg-surface-card" style={{ padding: '10px 12px', gap: 4 }}>
                    <div style={{ fontSize: '11.5px', color: 'var(--tg-text-muted)', fontWeight: 600 }}>
                      Passwords &amp; Sessions
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: 700 }}>
                      scrypt (N=32768) · SHA-512 Token Hash
                    </div>
                  </div>
                  <div className="tg-surface-card" style={{ padding: '10px 12px', gap: 4 }}>
                    <div style={{ fontSize: '11.5px', color: 'var(--tg-text-muted)', fontWeight: 600 }}>
                      Transport &amp; Brute-Force
                    </div>
                    <div style={{ fontSize: '13px', fontWeight: 700 }}>
                      Scoped WS/REST · Exponential Lockout
                    </div>
                  </div>
                </div>
              </section>

              <section className="tg-admin-section" data-testid="security-policy-card">
                <div>
                  <h2 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>
                    Registration &amp; Access Policies
                  </h2>
                  <p style={{ fontSize: '13px', color: 'var(--tg-text-muted)', margin: '3px 0 0' }}>
                    Control invite keys, administrator join approvals, and strict new-member
                    channel isolation.
                  </p>
                </div>

                {/* Policy 1: Invite Key */}
                <div
                  style={{
                    paddingTop: '14px',
                    borderTop: '1px solid var(--tg-border)',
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
                      gap: '16px',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '14px', fontWeight: 600 }}>
                        Require Registration Invite Key
                      </div>
                      <div style={{ fontSize: '12.5px', color: 'var(--tg-text-muted)', marginTop: '2px' }}>
                        New accounts must supply the invite key below (constant-time SHA-256 check).
                      </div>
                    </div>
                    <TelegramSwitch
                      checked={Boolean(securityPolicy?.requireRegistrationKey)}
                      label="Require Registration Invite Key"
                      onToggle={async () => {
                        const nextVal = !securityPolicy?.requireRegistrationKey;
                        await updateSecurityPolicy({
                          requireRegistrationKey: nextVal,
                          registrationKeyValue: regKeyDraft.trim() || 'TIZI-KEY-2026',
                        });
                        setSecurityFeedback(
                          nextVal
                            ? 'Registration invite key requirement enabled.'
                            : 'Registration invite key requirement disabled.'
                        );
                      }}
                    />
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <div
                      style={{
                        flex: '1 1 220px',
                        position: 'relative',
                        display: 'flex',
                        alignItems: 'center',
                      }}
                    >
                      <KeyRound
                        size={15}
                        style={{
                          position: 'absolute',
                          left: 12,
                          color: 'var(--tg-text-muted)',
                          pointerEvents: 'none',
                        }}
                      />
                      <input
                        type="text"
                        className="tg-admin-input"
                        aria-label="Registration Invite Key"
                        value={regKeyDraft}
                        onChange={(e) => setRegKeyDraft(e.target.value)}
                        style={{ width: '100%', paddingLeft: 34, fontFamily: 'monospace', fontWeight: 700 }}
                      />
                    </div>
                    <button
                      type="button"
                      className="tg-admin-btn tg-admin-btn-primary"
                      onClick={async () => {
                        const clean = regKeyDraft.trim() || 'TIZI-KEY-2026';
                        setRegKeyDraft(clean);
                        await updateSecurityPolicy({ registrationKeyValue: clean });
                        setSecurityFeedback(`Saved invite key: ${clean}`);
                      }}
                    >
                      Save Key
                    </button>
                    <button
                      type="button"
                      className="tg-admin-btn"
                      onClick={async () => {
                        const rand = `TIZI-${Math.random()
                          .toString(36)
                          .slice(2, 6)
                          .toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
                        setRegKeyDraft(rand);
                        await updateSecurityPolicy({ registrationKeyValue: rand });
                        setSecurityFeedback(`Generated new invite key: ${rand}`);
                      }}
                    >
                      <RefreshCw size={14} />
                      <span>Generate</span>
                    </button>
                    <button
                      type="button"
                      className="tg-admin-btn"
                      onClick={() => {
                        navigator.clipboard?.writeText(regKeyDraft).catch(() => {});
                        setCopiedRegKey(true);
                        setTimeout(() => setCopiedRegKey(false), 1500);
                      }}
                    >
                      {copiedRegKey ? <Check size={14} /> : <Copy size={14} />}
                      <span>{copiedRegKey ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                {/* Policy 2: Join Approval Gate */}
                <div
                  style={{
                    paddingTop: '14px',
                    borderTop: '1px solid var(--tg-border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '16px',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: 600 }}>
                      Request-to-Join Admin Approval Gate
                    </div>
                    <div style={{ fontSize: '12.5px', color: 'var(--tg-text-muted)', marginTop: '2px' }}>
                      Place newly registered accounts into the Yes / No approval queue before opening chats.
                    </div>
                  </div>
                  <TelegramSwitch
                    checked={Boolean(securityPolicy?.requireJoinApproval)}
                    label="Request-to-Join Admin Approval Gate"
                    onToggle={async () => {
                      const nextVal = !securityPolicy?.requireJoinApproval;
                      await updateSecurityPolicy({ requireJoinApproval: nextVal });
                      setSecurityFeedback(
                        nextVal
                          ? 'Admin approval gate enabled for new registrations.'
                          : 'Admin approval gate disabled.'
                      );
                    }}
                  />
                </div>

                {/* Policy 3: Strict New-User Isolation */}
                <div
                  style={{
                    paddingTop: '14px',
                    borderTop: '1px solid var(--tg-border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '16px',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: 600 }}>
                      Strict New-User Channel Isolation
                    </div>
                    <div style={{ fontSize: '12.5px', color: 'var(--tg-text-muted)', marginTop: '2px' }}>
                      Prevent new accounts from auto-joining existing servers or reading prior channels until invited.
                    </div>
                  </div>
                  <TelegramSwitch
                    checked={
                      !securityPolicy?.autoJoinDefaultRooms &&
                      securityPolicy?.strictRoomIsolation !== false
                    }
                    label="Strict New-User Channel Isolation"
                    onToggle={async () => {
                      const currentlyIsolated =
                        !securityPolicy?.autoJoinDefaultRooms &&
                        securityPolicy?.strictRoomIsolation !== false;
                      await updateSecurityPolicy({
                        autoJoinDefaultRooms: currentlyIsolated,
                        strictRoomIsolation: !currentlyIsolated,
                      });
                      setSecurityFeedback(
                        !currentlyIsolated
                          ? 'Strict channel isolation enabled.'
                          : 'Auto-join default channels enabled for new accounts.'
                      );
                    }}
                  />
                </div>

                {securityFeedback && (
                  <div
                    style={{
                      padding: '10px 14px',
                      borderRadius: '10px',
                      backgroundColor: 'rgba(49, 181, 69, 0.12)',
                      color: '#31B545',
                      fontSize: '13px',
                      fontWeight: 600,
                    }}
                  >
                    {securityFeedback}
                  </div>
                )}
              </section>

              {/* Join Requests Queue */}
              <section className="tg-admin-section" data-testid="join-requests-queue-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <h2 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>
                      Join Requests Queue
                    </h2>
                    <p style={{ fontSize: '13px', color: 'var(--tg-text-muted)', margin: '3px 0 0' }}>
                      {pendingJoinRequests.length} pending{' '}
                      {pendingJoinRequests.length === 1 ? 'request' : 'requests'} awaiting review.
                    </p>
                  </div>
                </div>

                {joinRequests.length === 0 ? (
                  <div
                    style={{
                      padding: '24px 16px',
                      textAlign: 'center',
                      borderTop: '1px solid var(--tg-border)',
                      color: 'var(--tg-text-muted)',
                      fontSize: '13.5px',
                    }}
                  >
                    No join requests in the queue right now.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    {joinRequests.map((req) => {
                      const isPending = req.status === 'pending';
                      return (
                        <div
                          key={req.requestId}
                          data-testid={`join-request-${req.requestId}`}
                          style={{
                            padding: '12px 0',
                            borderTop: '1px solid var(--tg-border)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '12px',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                            <TelegramAvatar name={req.displayName} seed={req.userId} size={40} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '14px', fontWeight: 700 }}>
                                  {req.displayName}
                                </span>
                                <span style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                                  {req.userId}
                                </span>
                                <span
                                  style={{
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    color:
                                      req.status === 'approved'
                                        ? '#31B545'
                                        : req.status === 'rejected'
                                        ? '#EF5350'
                                        : '#F59E0B',
                                  }}
                                >
                                  · {req.status.toUpperCase()}
                                </span>
                              </div>
                              <div style={{ fontSize: '12.5px', color: 'var(--tg-text-muted)', marginTop: '2px' }}>
                                {req.targetName} ({req.targetType}) ·{' '}
                                {req.reason || req.message || 'Requested access'}
                              </div>
                            </div>
                          </div>

                          {isPending ? (
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <button
                                type="button"
                                className="tg-admin-btn tg-admin-btn-success"
                                data-testid={`approve-join-${req.requestId}`}
                                onClick={() => resolveJoinRequest(req.requestId, 'approved')}
                              >
                                <Check size={14} />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                className="tg-admin-btn tg-admin-btn-danger"
                                data-testid={`reject-join-${req.requestId}`}
                                onClick={() => resolveJoinRequest(req.requestId, 'rejected')}
                              >
                                <X size={14} />
                                <span>Reject</span>
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                              Resolved by {req.resolvedBy || 'Admin'}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}

          {/* ============================================================== */}
          {/* TAB 3: MEMBERS & ROLE ASSIGNMENTS                              */}
          {/* ============================================================== */}
          {subTab === 'users' && (
            <>
              <section className="tg-admin-section">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px',
                  }}
                >
                  <div>
                    <h2 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>
                      Member Directory ({users.length})
                    </h2>
                    <p style={{ fontSize: '13px', color: 'var(--tg-text-muted)', margin: '3px 0 0' }}>
                      Manage roles, power levels, account provisioning, and moderation status.
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`tg-admin-btn ${showCreateUserForm ? '' : 'tg-admin-btn-primary'}`}
                    onClick={() => setShowCreateUserForm((v) => !v)}
                  >
                    <UserPlus size={15} />
                    <span>{showCreateUserForm ? 'Close Form' : 'Provision Account'}</span>
                  </button>
                </div>

                {/* Collapsible Provision Account Form */}
                {showCreateUserForm && (
                  <form
                    onSubmit={handleAdminCreateUser}
                    style={{
                      paddingTop: '14px',
                      borderTop: '1px solid var(--tg-border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                        gap: '10px',
                      }}
                    >
                      <input
                        type="text"
                        className="tg-admin-input"
                        value={newUsername}
                        onChange={(e) => setNewUsername(e.target.value)}
                        placeholder="Username (e.g. alex)"
                        aria-label="Admin Create Username"
                      />
                      <input
                        type="text"
                        className="tg-admin-input"
                        value={newDisplayName}
                        onChange={(e) => setNewDisplayName(e.target.value)}
                        placeholder="Display Name"
                        aria-label="Admin Create Display Name"
                      />
                      <input
                        type="password"
                        className="tg-admin-input"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Password (default: tizi1234)"
                        aria-label="Admin Create Password"
                      />
                      <select
                        className="tg-admin-select"
                        aria-label="Initial Power Level"
                        value={newPowerLevel}
                        onChange={(e) => setNewPowerLevel(Number(e.target.value))}
                      >
                        <option value={0}>Member (PL 0)</option>
                        <option value={50}>Moderator (PL 50)</option>
                        <option value={100}>Administrator (PL 100)</option>
                      </select>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                      {userCreateFeedback ? (
                        <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#31B545' }}>
                          {userCreateFeedback}
                        </span>
                      ) : (
                        <span style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                          New accounts are immediately verified and ready for sign-in.
                        </span>
                      )}
                      <button type="submit" className="tg-admin-btn tg-admin-btn-primary">
                        Create Account
                      </button>
                    </div>
                  </form>
                )}

                {/* Search Filter Input */}
                <div
                  style={{
                    height: 40,
                    borderRadius: '20px',
                    backgroundColor: 'var(--tg-bg-input)',
                    border: '1px solid var(--tg-border)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '0 14px',
                  }}
                >
                  <Search size={16} style={{ color: 'var(--tg-text-muted)', flexShrink: 0 }} />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Filter members by name, @username, or device ID..."
                    aria-label="Filter members"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      border: 'none',
                      outline: 'none',
                      background: 'transparent',
                      color: 'var(--tg-text-primary)',
                      fontSize: '13.5px',
                    }}
                  />
                  {memberSearch && (
                    <button
                      type="button"
                      aria-label="Clear member filter"
                      onClick={() => setMemberSearch('')}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--tg-text-muted)',
                        cursor: 'pointer',
                        display: 'inline-flex',
                      }}
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>

                {modFeedback && subTab === 'users' && (
                  <div
                    role="status"
                    style={{
                      padding: '8px 12px',
                      borderRadius: '10px',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      backgroundColor: modFeedback.ok
                        ? 'rgba(49, 181, 69, 0.12)'
                        : 'rgba(239, 83, 80, 0.12)',
                      color: modFeedback.ok ? '#31B545' : '#EF5350',
                      border: `1px solid ${
                        modFeedback.ok ? 'rgba(49, 181, 69, 0.3)' : 'rgba(239, 83, 80, 0.3)'
                      }`,
                    }}
                  >
                    {modFeedback.text}
                  </div>
                )}

                {/* Member Rows */}
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {filteredUsers.map((u, idx) => {
                    const isSoleOwner = idx === 0 && users[0]?.userId === u.userId;
                    const userRoleIds = u.roleIds || ['role_member'];
                    const isRecentlySaved = savedUserId === u.userId;
                    const badge = formatPowerLevelBadge(u.powerLevel, isSoleOwner);
                    const badgeColor =
                      badge.tone === 'owner'
                        ? '#F59E0B'
                        : badge.tone === 'mod'
                        ? '#31B545'
                        : 'var(--tg-text-muted)';
                    const allowModerate =
                      !isSoleOwner && canModerateTarget(currentUser, u, effectivePermissions);
                    const isExpandedMod = expandedModUserId === u.userId;
                    const nonDirectRooms = rooms.filter((r) => !r.isDirect);

                    return (
                      <div
                        key={u.userId}
                        style={{
                          padding: '14px 0',
                          borderTop: '1px solid var(--tg-border)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '12px',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                            <TelegramAvatar
                              name={u.displayName}
                              seed={u.userId}
                              avatarUrl={u.avatarUrl}
                              avatarColor={u.avatarColor}
                              size={44}
                              online={u.presence !== 'offline'}
                            />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '14.5px', fontWeight: 700 }}>
                                  {u.displayName}
                                </span>
                                <span
                                  style={{
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    color: badgeColor,
                                    fontVariantNumeric: 'tabular-nums',
                                  }}
                                >
                                  {badge.label}
                                </span>
                                {u.banned && (
                                  <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#EF5350' }}>
                                    · BANNED
                                  </span>
                                )}
                                {isRecentlySaved && (
                                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#31B545' }}>
                                    · Saved
                                  </span>
                                )}
                              </div>
                              <div
                                style={{
                                  fontSize: '12.5px',
                                  color: 'var(--tg-text-muted)',
                                  marginTop: '2px',
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                @{u.username} · Device {u.deviceId}
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="tg-admin-btn"
                              style={{ height: 32, padding: '0 11px', fontSize: '12px' }}
                              onClick={() => startDirectMessage(u)}
                            >
                              <MessageSquare size={13} />
                              <span>Message</span>
                            </button>
                            {!isSoleOwner && (
                              <>
                                <button
                                  type="button"
                                  className="tg-admin-btn"
                                  style={{ height: 32, padding: '0 11px', fontSize: '12px' }}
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
                                >
                                  {u.powerLevel >= 50 ? 'Set Member (PL 0)' : 'Promote Mod (PL 50)'}
                                </button>
                                {allowModerate && (
                                  <button
                                    type="button"
                                    data-testid={`admin-member-spaces-btn-${u.username}`}
                                    className={`tg-admin-btn ${isExpandedMod ? 'tg-admin-btn-primary' : ''}`}
                                    style={{ height: 32, padding: '0 11px', fontSize: '12px' }}
                                    onClick={() =>
                                      setExpandedModUserId((cur) =>
                                        cur === u.userId ? null : u.userId
                                      )
                                    }
                                  >
                                    {isExpandedMod ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                    <span>Channels &amp; Servers</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  data-testid={`admin-global-ban-btn-${u.username}`}
                                  className={`tg-admin-btn ${
                                    u.banned ? 'tg-admin-btn-primary' : 'tg-admin-btn-warning'
                                  }`}
                                  style={{ height: 32, padding: '0 11px', fontSize: '12px' }}
                                  onClick={() =>
                                    handleModerate({
                                      targetUserId: u.userId,
                                      scope: 'global',
                                      action: u.banned ? 'unban' : 'ban',
                                      label: u.banned
                                        ? `Unbanned @${u.username} globally`
                                        : `Banned @${u.username} globally`,
                                    })
                                  }
                                >
                                  {u.banned ? <UserCheck size={13} /> : <Ban size={13} />}
                                  <span>{u.banned ? 'Unban Account' : 'Ban Account'}</span>
                                </button>
                                <button
                                  type="button"
                                  className="tg-admin-btn tg-admin-btn-danger"
                                  style={{ height: 32, padding: '0 11px', fontSize: '12px' }}
                                  onClick={() => deleteUserById(u.userId)}
                                >
                                  <Trash2 size={13} />
                                  <span>Delete</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Interactive Role Assignments */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', paddingLeft: 56 }}>
                          <span style={{ fontSize: '12px', color: 'var(--tg-text-muted)', marginRight: 2 }}>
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
                                  const next = computeRoleToggleUpdate(
                                    userRoleIds,
                                    r.roleId,
                                    roles,
                                    isSoleOwner
                                  );
                                  await updateCurrentUserProfile({
                                    userId: u.userId,
                                    roleIds: next.roleIds,
                                    powerLevel: next.powerLevel,
                                  });
                                  setSavedUserId(u.userId);
                                  setTimeout(() => setSavedUserId(null), 1600);
                                }}
                                style={{
                                  height: 27,
                                  padding: '0 10px',
                                  borderRadius: '8px',
                                  border: hasRole
                                    ? '1px solid var(--tg-accent)'
                                    : '1px solid var(--tg-border)',
                                  backgroundColor: hasRole
                                    ? 'var(--tg-accent-soft)'
                                    : 'transparent',
                                  color: hasRole
                                    ? 'var(--tg-text-primary)'
                                    : 'var(--tg-text-muted)',
                                  fontSize: '12px',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                }}
                              >
                                {hasRole ? <Check size={12} style={{ color: 'var(--tg-accent)' }} /> : <Plus size={12} />}
                                <span>{r.name}</span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Per-Server & Per-Channel Kick / Ban Drawer */}
                        {allowModerate && isExpandedMod && (
                          <div
                            data-testid={`admin-member-spaces-panel-${u.username}`}
                            style={{
                              marginLeft: 56,
                              padding: '12px 14px',
                              borderRadius: '12px',
                              backgroundColor: 'var(--tg-bg-secondary)',
                              border: '1px solid var(--tg-border)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '12px',
                            }}
                          >
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                              <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--tg-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                Server Access ({spaces.length})
                              </div>
                              {spaces.map((sp) => {
                                const st = getModerationStatusForMember({ user: u, space: sp });
                                return (
                                  <div
                                    key={sp.spaceId}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      flexWrap: 'wrap',
                                      gap: '8px',
                                      padding: '6px 0',
                                      borderTop: '1px solid var(--tg-border)',
                                    }}
                                  >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                      <Server size={13} style={{ color: 'var(--tg-text-muted)' }} />
                                      <span style={{ fontSize: '13px', fontWeight: 600 }}>{sp.name}</span>
                                      <span
                                        style={{
                                          fontSize: '11.5px',
                                          fontWeight: 600,
                                          color: st.isSpaceBanned
                                            ? '#EF5350'
                                            : st.isSpaceMember
                                            ? '#31B545'
                                            : 'var(--tg-text-muted)',
                                        }}
                                      >
                                        {st.isSpaceBanned
                                          ? 'Banned'
                                          : st.isSpaceMember
                                          ? 'Member'
                                          : 'Not in server'}
                                      </span>
                                    </div>
                                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                      {st.isSpaceMember && !st.isSpaceBanned && (
                                        <button
                                          type="button"
                                          className="tg-admin-btn tg-admin-btn-warning"
                                          style={{ height: 28, padding: '0 9px', fontSize: '11.5px' }}
                                          onClick={() =>
                                            handleModerate({
                                              targetUserId: u.userId,
                                              scope: 'space',
                                              targetId: sp.spaceId,
                                              action: 'kick',
                                              label: `Kicked @${u.username} from ${sp.name}`,
                                            })
                                          }
                                        >
                                          <UserMinus size={12} />
                                          <span>Kick</span>
                                        </button>
                                      )}
                                      {st.isSpaceBanned ? (
                                        <button
                                          type="button"
                                          className="tg-admin-btn tg-admin-btn-primary"
                                          style={{ height: 28, padding: '0 9px', fontSize: '11.5px' }}
                                          onClick={() =>
                                            handleModerate({
                                              targetUserId: u.userId,
                                              scope: 'space',
                                              targetId: sp.spaceId,
                                              action: 'unban',
                                              label: `Unbanned @${u.username} from ${sp.name}`,
                                            })
                                          }
                                        >
                                          <UserCheck size={12} />
                                          <span>Unban</span>
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          className="tg-admin-btn tg-admin-btn-danger"
                                          style={{ height: 28, padding: '0 9px', fontSize: '11.5px' }}
                                          onClick={() =>
                                            handleModerate({
                                              targetUserId: u.userId,
                                              scope: 'space',
                                              targetId: sp.spaceId,
                                              action: 'ban',
                                              label: `Banned @${u.username} from ${sp.name}`,
                                            })
                                          }
                                        >
                                          <Ban size={12} />
                                          <span>Ban</span>
                                        </button>
                                      )}
                                      {!st.isSpaceMember && !st.isSpaceBanned && (
                                        <button
                                          type="button"
                                          className="tg-admin-btn"
                                          style={{ height: 28, padding: '0 9px', fontSize: '11.5px' }}
                                          onClick={() =>
                                            handleModerate({
                                              targetUserId: u.userId,
                                              scope: 'space',
                                              targetId: sp.spaceId,
                                              action: 'add',
                                              label: `Added @${u.username} to ${sp.name}`,
                                            })
                                          }
                                        >
                                          <UserPlus size={12} />
                                          <span>Add</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                              <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--tg-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                Channel Access ({nonDirectRooms.length})
                              </div>
                              {nonDirectRooms.map((rm) => {
                                const st = getModerationStatusForMember({ user: u, room: rm });
                                return (
                                  <div
                                    key={rm.roomId}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      flexWrap: 'wrap',
                                      gap: '8px',
                                      padding: '6px 0',
                                      borderTop: '1px solid var(--tg-border)',
                                    }}
                                  >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                      <Hash size={13} style={{ color: 'var(--tg-text-muted)' }} />
                                      <span style={{ fontSize: '13px', fontWeight: 600 }}>{rm.name}</span>
                                      <span
                                        style={{
                                          fontSize: '11.5px',
                                          fontWeight: 600,
                                          color: st.isRoomBanned
                                            ? '#EF5350'
                                            : st.isRoomMember
                                            ? '#31B545'
                                            : 'var(--tg-text-muted)',
                                        }}
                                      >
                                        {st.isRoomBanned
                                          ? 'Banned'
                                          : st.isRoomMember
                                          ? 'Member'
                                          : 'Not in channel'}
                                      </span>
                                    </div>
                                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                      {st.isRoomMember && !st.isRoomBanned && (
                                        <button
                                          type="button"
                                          className="tg-admin-btn tg-admin-btn-warning"
                                          style={{ height: 28, padding: '0 9px', fontSize: '11.5px' }}
                                          onClick={() =>
                                            handleModerate({
                                              targetUserId: u.userId,
                                              scope: 'room',
                                              targetId: rm.roomId,
                                              action: 'kick',
                                              label: `Kicked @${u.username} from #${rm.name}`,
                                            })
                                          }
                                        >
                                          <UserMinus size={12} />
                                          <span>Kick</span>
                                        </button>
                                      )}
                                      {st.isRoomBanned ? (
                                        <button
                                          type="button"
                                          className="tg-admin-btn tg-admin-btn-primary"
                                          style={{ height: 28, padding: '0 9px', fontSize: '11.5px' }}
                                          onClick={() =>
                                            handleModerate({
                                              targetUserId: u.userId,
                                              scope: 'room',
                                              targetId: rm.roomId,
                                              action: 'unban',
                                              label: `Unbanned @${u.username} from #${rm.name}`,
                                            })
                                          }
                                        >
                                          <UserCheck size={12} />
                                          <span>Unban</span>
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          className="tg-admin-btn tg-admin-btn-danger"
                                          style={{ height: 28, padding: '0 9px', fontSize: '11.5px' }}
                                          onClick={() =>
                                            handleModerate({
                                              targetUserId: u.userId,
                                              scope: 'room',
                                              targetId: rm.roomId,
                                              action: 'ban',
                                              label: `Banned @${u.username} from #${rm.name}`,
                                            })
                                          }
                                        >
                                          <Ban size={12} />
                                          <span>Ban</span>
                                        </button>
                                      )}
                                      {!st.isRoomMember && !st.isRoomBanned && (
                                        <button
                                          type="button"
                                          className="tg-admin-btn"
                                          style={{ height: 28, padding: '0 9px', fontSize: '11.5px' }}
                                          onClick={() =>
                                            handleModerate({
                                              targetUserId: u.userId,
                                              scope: 'room',
                                              targetId: rm.roomId,
                                              action: 'add',
                                              label: `Added @${u.username} to #${rm.name}`,
                                            })
                                          }
                                        >
                                          <UserPlus size={12} />
                                          <span>Add</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {/* ============================================================== */}
          {/* TAB 4: ROLES & PERMISSION MATRIX                               */}
          {/* ============================================================== */}
          {subTab === 'roles' && (
            <>
              <section className="tg-admin-section">
                <div>
                  <h2 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>
                    Create Custom Role
                  </h2>
                  <p style={{ fontSize: '13px', color: 'var(--tg-text-muted)', margin: '3px 0 0' }}>
                    Define granular capability matrices enforced across channels and admin tools.
                  </p>
                </div>

                <form
                  onSubmit={handleCreateRole}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    flexWrap: 'wrap',
                  }}
                >
                  <input
                    type="text"
                    className="tg-admin-input"
                    value={roleName}
                    onChange={(e) => setRoleName(e.target.value)}
                    placeholder="Role name (e.g. Reviewer)"
                    aria-label="New role name"
                    style={{ flex: '1 1 180px' }}
                  />
                  <input
                    type="number"
                    min={0}
                    max={99}
                    className="tg-admin-input"
                    value={rolePower}
                    onChange={(e) => setRolePower(e.target.value)}
                    placeholder="Power (0-99)"
                    aria-label="Role power level"
                    style={{ width: 120 }}
                  />
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      height: 40,
                      padding: '0 10px',
                      borderRadius: '10px',
                      border: '1px solid var(--tg-border-strong)',
                      backgroundColor: 'var(--tg-bg-input)',
                      fontSize: '12.5px',
                      fontFamily: 'monospace',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="color"
                      value={roleColor}
                      onChange={(e) => setRoleColor(e.target.value)}
                      style={{ width: 22, height: 22, border: 'none', background: 'none', cursor: 'pointer', padding: 0 }}
                    />
                    <span>{roleColor}</span>
                  </label>
                  <button type="submit" className="tg-admin-btn tg-admin-btn-primary" style={{ height: 40 }}>
                    <Plus size={15} />
                    <span>Add Role</span>
                  </button>
                </form>
              </section>

              {roles.map((role) => {
                const memberCount = users.filter((u) =>
                  (u.roleIds || []).includes(role.roleId)
                ).length;
                const isRoleSaved = savedRoleId === role.roleId;
                return (
                  <section
                    key={role.roleId}
                    className="tg-admin-section"
                    style={isRoleSaved ? { borderColor: 'var(--tg-accent)' } : undefined}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '10px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            width: 12,
                            height: 12,
                            borderRadius: '50%',
                            backgroundColor: role.color,
                            flexShrink: 0,
                          }}
                        />
                        <span style={{ fontSize: '15.5px', fontWeight: 700 }}>{role.name}</span>
                        <span
                          style={{
                            fontSize: '12.5px',
                            color: 'var(--tg-text-muted)',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          Power Level {role.powerLevel} · {memberCount}{' '}
                          {memberCount === 1 ? 'member' : 'members'}
                        </span>
                        {isRoleSaved && (
                          <span style={{ fontSize: '12px', fontWeight: 700, color: '#31B545' }}>
                            · Saved
                          </span>
                        )}
                      </div>

                      {!role.isDefault && role.roleId !== 'role_admin' && (
                        <button
                          type="button"
                          className="tg-admin-btn tg-admin-btn-danger"
                          style={{ height: 32, padding: '0 12px', fontSize: '12px' }}
                          onClick={() => deleteRoleById(role.roleId)}
                        >
                          <Trash2 size={13} />
                          <span>Delete Role</span>
                        </button>
                      )}
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                        gap: '8px',
                        paddingTop: '12px',
                        borderTop: '1px solid var(--tg-border)',
                      }}
                    >
                      {(Object.keys(role.permissions) as Array<keyof RolePermissions>).map(
                        (permKey) => {
                          const enabled = Boolean(role.permissions[permKey]);
                          const meta = PERMISSION_DESCRIPTIONS[permKey] || {
                            label: permKey,
                            summary: '',
                          };
                          return (
                            <div
                              key={permKey}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '12px',
                                padding: '10px 12px',
                                borderRadius: '10px',
                                backgroundColor: 'var(--tg-bg-secondary)',
                                border: enabled
                                  ? '1px solid var(--tg-accent-soft)'
                                  : '1px solid var(--tg-border)',
                              }}
                            >
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: '13px', fontWeight: 600 }}>
                                  {meta.label}
                                </div>
                                <div
                                  style={{
                                    fontSize: '11.5px',
                                    color: 'var(--tg-text-muted)',
                                    marginTop: '2px',
                                    lineHeight: 1.35,
                                  }}
                                >
                                  {meta.summary}
                                </div>
                              </div>
                              <TelegramSwitch
                                checked={enabled}
                                label={`${meta.label} for ${role.name}`}
                                onToggle={() => toggleRolePermission(role, permKey)}
                              />
                            </div>
                          );
                        }
                      )}
                    </div>
                  </section>
                );
              })}
            </>
          )}

          {/* ============================================================== */}
          {/* TAB 5: CHANNELS, FOLDERS & SLOWMODE GOVERNANCE                 */}
          {/* ============================================================== */}
          {subTab === 'spaces' && (
            <>
              <section className="tg-admin-section">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px',
                  }}
                >
                  <div>
                    <h2 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>
                      Channel Rules &amp; Ordering ({filteredChannels.length})
                    </h2>
                    <p style={{ fontSize: '13px', color: 'var(--tg-text-muted)', margin: '3px 0 0' }}>
                      Configure minimum send power levels, slowmode cooldowns, and display priority.
                    </p>
                  </div>
                </div>

                <div
                  style={{
                    height: 40,
                    borderRadius: '20px',
                    backgroundColor: 'var(--tg-bg-input)',
                    border: '1px solid var(--tg-border)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '0 14px',
                  }}
                >
                  <Search size={16} style={{ color: 'var(--tg-text-muted)', flexShrink: 0 }} />
                  <input
                    type="text"
                    value={channelSearch}
                    onChange={(e) => setChannelSearch(e.target.value)}
                    placeholder="Filter channels by name, folder, or topic..."
                    aria-label="Filter channels"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      border: 'none',
                      outline: 'none',
                      background: 'transparent',
                      color: 'var(--tg-text-primary)',
                      fontSize: '13.5px',
                    }}
                  />
                </div>

                {modFeedback && subTab === 'spaces' && (
                  <div
                    role="status"
                    style={{
                      padding: '8px 12px',
                      borderRadius: '10px',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      backgroundColor: modFeedback.ok
                        ? 'rgba(49, 181, 69, 0.12)'
                        : 'rgba(239, 83, 80, 0.12)',
                      color: modFeedback.ok ? '#31B545' : '#EF5350',
                      border: `1px solid ${
                        modFeedback.ok ? 'rgba(49, 181, 69, 0.3)' : 'rgba(239, 83, 80, 0.3)'
                      }`,
                    }}
                  >
                    {modFeedback.text}
                  </div>
                )}

                {filteredChannels.map((room) => {
                  const minPl = room.minSendPowerLevel || 0;
                  const slowmode = room.slowmodeSeconds || 0;
                  const isSaved = roomRuleSavedId === room.roomId;
                  const isExpandedRoomMod = expandedModRoomId === room.roomId;
                  const roomBannedIds = room.bannedUserIds || [];
                  const activeRoomMembers = users.filter((u) => room.memberIds.includes(u.userId));
                  const bannedRoomUsers = users.filter((u) => roomBannedIds.includes(u.userId));
                  const nonRoomUsers = users.filter(
                    (u) => !room.memberIds.includes(u.userId) && !roomBannedIds.includes(u.userId)
                  );
                  return (
                    <div
                      key={room.roomId}
                      style={{
                        paddingTop: '14px',
                        borderTop: '1px solid var(--tg-border)',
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
                          flexWrap: 'wrap',
                          gap: '10px',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '15px', fontWeight: 700 }}>#{room.name}</span>
                            {room.isEncrypted && <Lock size={13} style={{ color: '#31B545' }} />}
                            <span style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                              {room.category} · Order {room.sortOrder ?? 1} · {room.memberIds.length} members
                              {roomBannedIds.length > 0 ? ` · ${roomBannedIds.length} banned` : ''}
                            </span>
                            {isSaved && (
                              <span style={{ fontSize: '12px', fontWeight: 700, color: '#31B545' }}>
                                · Rules Updated
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '12.5px', color: 'var(--tg-text-muted)', marginTop: '2px' }}>
                            {room.topic || 'No channel topic set'}
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            data-testid={`admin-channel-mod-btn-${room.roomId}`}
                            className={`tg-admin-btn ${isExpandedRoomMod ? 'tg-admin-btn-primary' : ''}`}
                            style={{ height: 30, padding: '0 10px', fontSize: '12px' }}
                            onClick={() =>
                              setExpandedModRoomId((cur) =>
                                cur === room.roomId ? null : room.roomId
                              )
                            }
                          >
                            <Users size={13} />
                            <span>
                              Members &amp; Bans ({activeRoomMembers.length}
                              {bannedRoomUsers.length > 0 ? ` / ${bannedRoomUsers.length} banned` : ''})
                            </span>
                          </button>
                          <button
                            type="button"
                            className="tg-admin-btn"
                            style={{ height: 30, padding: '0 10px', fontSize: '12px' }}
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
                            <ArrowUp size={13} />
                            <span>Up</span>
                          </button>
                          <button
                            type="button"
                            className="tg-admin-btn"
                            style={{ height: 30, padding: '0 10px', fontSize: '12px' }}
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
                            <ArrowDown size={13} />
                            <span>Down</span>
                          </button>
                          <button
                            type="button"
                            className={`tg-admin-btn ${room.isFavorite ? 'tg-admin-btn-primary' : ''}`}
                            style={{ height: 30, padding: '0 10px', fontSize: '12px' }}
                            onClick={() => toggleFavoriteRoom(room.roomId)}
                          >
                            <Star size={13} />
                            <span>{room.isFavorite ? 'Pinned' : 'Pin'}</span>
                          </button>
                        </div>
                      </div>

                      {isExpandedRoomMod && (
                        <div
                          data-testid={`admin-channel-mod-panel-${room.roomId}`}
                          style={{
                            padding: '12px 14px',
                            borderRadius: '12px',
                            backgroundColor: 'var(--tg-bg-secondary)',
                            border: '1px solid var(--tg-border)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '10px',
                          }}
                        >
                          <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--tg-text-muted)' }}>
                            Channel Members ({activeRoomMembers.length})
                          </div>
                          {activeRoomMembers.map((member) => {
                            const allowMod = canModerateTarget(
                              currentUser,
                              member,
                              effectivePermissions
                            );
                            return (
                              <div
                                key={member.userId}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  flexWrap: 'wrap',
                                  gap: '8px',
                                  padding: '6px 0',
                                  borderTop: '1px solid var(--tg-border)',
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <TelegramAvatar
                                    name={member.displayName}
                                    seed={member.userId}
                                    avatarUrl={member.avatarUrl}
                                    avatarColor={member.avatarColor}
                                    size={28}
                                  />
                                  <span style={{ fontSize: '13px', fontWeight: 600 }}>
                                    {member.displayName}
                                  </span>
                                  <span style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                                    @{member.username}
                                  </span>
                                </div>
                                {allowMod ? (
                                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                    <button
                                      type="button"
                                      data-testid={`admin-room-kick-${room.roomId}-${member.username}`}
                                      className="tg-admin-btn tg-admin-btn-warning"
                                      style={{ height: 28, padding: '0 9px', fontSize: '11.5px' }}
                                      onClick={() =>
                                        handleModerate({
                                          targetUserId: member.userId,
                                          scope: 'room',
                                          targetId: room.roomId,
                                          action: 'kick',
                                          label: `Kicked @${member.username} from #${room.name}`,
                                        })
                                      }
                                    >
                                      <UserMinus size={12} />
                                      <span>Kick</span>
                                    </button>
                                    <button
                                      type="button"
                                      data-testid={`admin-room-ban-${room.roomId}-${member.username}`}
                                      className="tg-admin-btn tg-admin-btn-danger"
                                      style={{ height: 28, padding: '0 9px', fontSize: '11.5px' }}
                                      onClick={() =>
                                        handleModerate({
                                          targetUserId: member.userId,
                                          scope: 'room',
                                          targetId: room.roomId,
                                          action: 'ban',
                                          label: `Banned @${member.username} from #${room.name}`,
                                        })
                                      }
                                    >
                                      <Ban size={12} />
                                      <span>Ban</span>
                                    </button>
                                  </div>
                                ) : (
                                  <span style={{ fontSize: '11.5px', color: 'var(--tg-text-muted)' }}>
                                    Protected
                                  </span>
                                )}
                              </div>
                            );
                          })}

                          {bannedRoomUsers.length > 0 && (
                            <>
                              <div style={{ fontSize: '12px', fontWeight: 700, color: '#EF5350', marginTop: 4 }}>
                                Banned from #{room.name} ({bannedRoomUsers.length})
                              </div>
                              {bannedRoomUsers.map((bannedUser) => (
                                <div
                                  key={bannedUser.userId}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    flexWrap: 'wrap',
                                    gap: '8px',
                                    padding: '6px 0',
                                    borderTop: '1px solid var(--tg-border)',
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <TelegramAvatar
                                      name={bannedUser.displayName}
                                      seed={bannedUser.userId}
                                      avatarUrl={bannedUser.avatarUrl}
                                      avatarColor={bannedUser.avatarColor}
                                      size={28}
                                    />
                                    <span style={{ fontSize: '13px', fontWeight: 600 }}>
                                      {bannedUser.displayName}
                                    </span>
                                    <span style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                                      @{bannedUser.username}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    data-testid={`admin-room-unban-${room.roomId}-${bannedUser.username}`}
                                    className="tg-admin-btn tg-admin-btn-primary"
                                    style={{ height: 28, padding: '0 9px', fontSize: '11.5px' }}
                                    onClick={() =>
                                      handleModerate({
                                        targetUserId: bannedUser.userId,
                                        scope: 'room',
                                        targetId: room.roomId,
                                        action: 'unban',
                                        label: `Unbanned @${bannedUser.username} from #${room.name}`,
                                      })
                                    }
                                  >
                                    <UserCheck size={12} />
                                    <span>Unban</span>
                                  </button>
                                </div>
                              ))}
                            </>
                          )}

                          {nonRoomUsers.length > 0 && (
                            <>
                              <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--tg-text-muted)', marginTop: 4 }}>
                                Not in #{room.name} ({nonRoomUsers.length})
                              </div>
                              {nonRoomUsers.map((otherUser) => (
                                <div
                                  key={otherUser.userId}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    flexWrap: 'wrap',
                                    gap: '8px',
                                    padding: '6px 0',
                                    borderTop: '1px solid var(--tg-border)',
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <TelegramAvatar
                                      name={otherUser.displayName}
                                      seed={otherUser.userId}
                                      avatarUrl={otherUser.avatarUrl}
                                      avatarColor={otherUser.avatarColor}
                                      size={28}
                                    />
                                    <span style={{ fontSize: '13px', fontWeight: 600 }}>
                                      {otherUser.displayName}
                                    </span>
                                    <span style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                                      @{otherUser.username}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    data-testid={`admin-room-add-${room.roomId}-${otherUser.username}`}
                                    className="tg-admin-btn"
                                    style={{ height: 28, padding: '0 9px', fontSize: '11.5px' }}
                                    onClick={() =>
                                      handleModerate({
                                        targetUserId: otherUser.userId,
                                        scope: 'room',
                                        targetId: room.roomId,
                                        action: 'add',
                                        label: `Added @${otherUser.username} to #${room.name}`,
                                      })
                                    }
                                  >
                                    <UserPlus size={12} />
                                    <span>Add to Channel</span>
                                  </button>
                                </div>
                              ))}
                            </>
                          )}
                        </div>
                      )}

                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                          gap: '12px',
                        }}
                      >
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--tg-text-muted)' }}>
                            Minimum Send Level
                          </span>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            {[
                              { pl: 0, label: 'All (0+)' },
                              { pl: 25, label: 'Trusted (25+)' },
                              { pl: 50, label: 'Mods (50+)' },
                              { pl: 100, label: 'Owners (100)' },
                            ].map((opt) => (
                              <button
                                key={opt.pl}
                                type="button"
                                className={`tg-admin-btn ${
                                  minPl === opt.pl ? 'tg-admin-btn-primary' : ''
                                }`}
                                style={{ height: 30, padding: '0 10px', fontSize: '12px' }}
                                onClick={() =>
                                  handleUpdateRoomRules(room, { minSendPowerLevel: opt.pl })
                                }
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--tg-text-muted)' }}>
                            Slowmode Cooldown
                          </span>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            {[
                              { sec: 0, label: 'Off' },
                              { sec: 5, label: '5s' },
                              { sec: 15, label: '15s' },
                              { sec: 30, label: '30s' },
                              { sec: 60, label: '60s' },
                            ].map((opt) => (
                              <button
                                key={opt.sec}
                                type="button"
                                className={`tg-admin-btn ${
                                  slowmode === opt.sec ? 'tg-admin-btn-primary' : ''
                                }`}
                                style={{ height: 30, padding: '0 10px', fontSize: '12px' }}
                                onClick={() =>
                                  handleUpdateRoomRules(room, { slowmodeSeconds: opt.sec })
                                }
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </section>

              {/* Server Folders Summary */}
              <section className="tg-admin-section" data-testid="admin-server-folders-card">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px',
                  }}
                >
                  <div>
                    <h2 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>
                      Server Folders ({spaces.length})
                    </h2>
                    <p style={{ fontSize: '13px', color: 'var(--tg-text-muted)', margin: '3px 0 0' }}>
                      Create, rename, moderate, or permanently remove servers and their channels.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="admin-new-server-btn"
                    className="tg-admin-btn tg-admin-btn-primary"
                    onClick={() => setShowCreateServerForm((v) => !v)}
                  >
                    <Plus size={15} />
                    <span>{showCreateServerForm ? 'Cancel' : 'New Server'}</span>
                  </button>
                </div>

                {showCreateServerForm && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const cleanName = newServerName.trim();
                      if (!cleanName) return;
                      await createSpace({
                        name: cleanName,
                        topic: newServerTopic.trim() || `${cleanName} server`,
                      });
                      setNewServerName('');
                      setNewServerTopic('');
                      setShowCreateServerForm(false);
                      setServerFeedback({ ok: true, text: `Created server "${cleanName}".` });
                      setTimeout(() => setServerFeedback(null), 3200);
                    }}
                    style={{
                      padding: '14px',
                      borderRadius: '12px',
                      backgroundColor: 'var(--tg-bg-secondary)',
                      border: '1px solid var(--tg-border)',
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '10px',
                      alignItems: 'flex-end',
                    }}
                  >
                    <label style={{ flex: '1 1 180px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--tg-text-muted)' }}>
                        Server Name
                      </span>
                      <input
                        type="text"
                        className="tg-admin-input"
                        aria-label="New server name"
                        value={newServerName}
                        onChange={(e) => setNewServerName(e.target.value)}
                        placeholder="e.g. Engineering HQ"
                        required
                      />
                    </label>
                    <label style={{ flex: '1 1 220px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--tg-text-muted)' }}>
                        Topic (Optional)
                      </span>
                      <input
                        type="text"
                        className="tg-admin-input"
                        aria-label="New server topic"
                        value={newServerTopic}
                        onChange={(e) => setNewServerTopic(e.target.value)}
                        placeholder="Team workspace & announcements"
                      />
                    </label>
                    <button
                      type="submit"
                      data-testid="admin-create-server-submit"
                      className="tg-admin-btn tg-admin-btn-primary"
                      style={{ height: 40 }}
                    >
                      Create Server
                    </button>
                  </form>
                )}

                {serverFeedback && (
                  <div
                    role="status"
                    style={{
                      padding: '8px 12px',
                      borderRadius: '10px',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      backgroundColor: serverFeedback.ok
                        ? 'rgba(49, 181, 69, 0.12)'
                        : 'rgba(239, 83, 80, 0.12)',
                      color: serverFeedback.ok ? '#31B545' : '#EF5350',
                      border: `1px solid ${
                        serverFeedback.ok ? 'rgba(49, 181, 69, 0.3)' : 'rgba(239, 83, 80, 0.3)'
                      }`,
                    }}
                  >
                    {serverFeedback.text}
                  </div>
                )}

                {spaces.length === 0 ? (
                  <div
                    style={{
                      padding: '22px 16px',
                      textAlign: 'center',
                      borderTop: '1px solid var(--tg-border)',
                      color: 'var(--tg-text-muted)',
                      fontSize: '13.5px',
                    }}
                  >
                    No servers exist right now. Click &ldquo;New Server&rdquo; above to create one.
                  </div>
                ) : (
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {spaces.map((sp) => {
                    const isExpandedSpaceMod = expandedModSpaceId === sp.spaceId;
                    const isEditingThisSpace = editingSpaceId === sp.spaceId;
                    const isConfirmingDelete = confirmDeleteSpaceId === sp.spaceId;
                    const spaceBannedIds = sp.bannedUserIds || [];
                    const activeSpaceMembers = users.filter((u) => sp.memberIds.includes(u.userId));
                    const bannedSpaceUsers = users.filter((u) => spaceBannedIds.includes(u.userId));
                    const nonSpaceUsers = users.filter(
                      (u) => !sp.memberIds.includes(u.userId) && !spaceBannedIds.includes(u.userId)
                    );
                    return (
                      <div
                        key={sp.spaceId}
                        data-testid={`admin-space-row-${sp.spaceId}`}
                        style={{
                          padding: '12px 0',
                          borderTop: '1px solid var(--tg-border)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '12px',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                            <TelegramAvatar name={sp.name} seed={sp.spaceId} size={40} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '14.5px', fontWeight: 700 }}>{sp.name}</span>
                                <span style={{ fontSize: '12px', fontFamily: 'monospace', color: 'var(--tg-text-muted)' }}>
                                  {sp.alias}
                                </span>
                                {spaceBannedIds.length > 0 && (
                                  <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#EF5350' }}>
                                    · {spaceBannedIds.length} banned
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: '12.5px', color: 'var(--tg-text-muted)', marginTop: '2px' }}>
                                {sp.topic || 'Server folder'} · {sp.roomIds.length} channels · {sp.memberIds.length} members
                              </div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              data-testid={`admin-space-rename-btn-${sp.spaceId}`}
                              className="tg-admin-btn"
                              style={{ height: 30, padding: '0 10px', fontSize: '12px' }}
                              onClick={() => {
                                if (isEditingThisSpace) {
                                  setEditingSpaceId(null);
                                } else {
                                  setEditingSpaceId(sp.spaceId);
                                  setEditingSpaceName(sp.name);
                                  setEditingSpaceTopic(sp.topic || '');
                                }
                              }}
                            >
                              <Pencil size={13} />
                              <span>{isEditingThisSpace ? 'Close' : 'Rename'}</span>
                            </button>
                            <button
                              type="button"
                              data-testid={`admin-space-mod-btn-${sp.spaceId}`}
                              className={`tg-admin-btn ${isExpandedSpaceMod ? 'tg-admin-btn-primary' : ''}`}
                              style={{ height: 30, padding: '0 10px', fontSize: '12px' }}
                              onClick={() =>
                                setExpandedModSpaceId((cur) =>
                                  cur === sp.spaceId ? null : sp.spaceId
                                )
                              }
                            >
                              <Users size={13} />
                              <span>Members &amp; Bans ({activeSpaceMembers.length})</span>
                            </button>
                            {isConfirmingDelete ? (
                              <>
                                <button
                                  type="button"
                                  data-testid={`admin-space-confirm-delete-${sp.spaceId}`}
                                  className="tg-admin-btn tg-admin-btn-danger"
                                  style={{ height: 30, padding: '0 10px', fontSize: '12px' }}
                                  onClick={async () => {
                                    const res = await deleteSpaceById(sp.spaceId);
                                    setConfirmDeleteSpaceId(null);
                                    if (res.ok) {
                                      setServerFeedback({
                                        ok: true,
                                        text: `Removed server "${sp.name}".`,
                                      });
                                    } else {
                                      setServerFeedback({
                                        ok: false,
                                        text: res.error || 'Could not remove server.',
                                      });
                                    }
                                    setTimeout(() => setServerFeedback(null), 3200);
                                  }}
                                >
                                  <Trash2 size={13} />
                                  <span>Confirm Remove</span>
                                </button>
                                <button
                                  type="button"
                                  className="tg-admin-btn"
                                  style={{ height: 30, padding: '0 10px', fontSize: '12px' }}
                                  onClick={() => setConfirmDeleteSpaceId(null)}
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                data-testid={`admin-space-delete-btn-${sp.spaceId}`}
                                className="tg-admin-btn tg-admin-btn-danger"
                                style={{ height: 30, padding: '0 10px', fontSize: '12px' }}
                                onClick={() => setConfirmDeleteSpaceId(sp.spaceId)}
                              >
                                <Trash2 size={13} />
                                <span>Remove Server</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {isEditingThisSpace && (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              if (!editingSpaceName.trim()) return;
                              await updateSpaceSettings(sp.spaceId, {
                                name: editingSpaceName.trim(),
                                topic: editingSpaceTopic.trim(),
                              });
                              setEditingSpaceId(null);
                              setServerFeedback({
                                ok: true,
                                text: `Updated server "${editingSpaceName.trim()}".`,
                              });
                              setTimeout(() => setServerFeedback(null), 3000);
                            }}
                            style={{
                              padding: '10px 12px',
                              borderRadius: '10px',
                              backgroundColor: 'var(--tg-bg-secondary)',
                              border: '1px solid var(--tg-border)',
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: '8px',
                              alignItems: 'center',
                            }}
                          >
                            <input
                              type="text"
                              className="tg-admin-input"
                              aria-label="Edit server name"
                              value={editingSpaceName}
                              onChange={(e) => setEditingSpaceName(e.target.value)}
                              style={{ flex: '1 1 160px', height: 34 }}
                              required
                            />
                            <input
                              type="text"
                              className="tg-admin-input"
                              aria-label="Edit server topic"
                              value={editingSpaceTopic}
                              onChange={(e) => setEditingSpaceTopic(e.target.value)}
                              placeholder="Server topic"
                              style={{ flex: '1 1 200px', height: 34 }}
                            />
                            <button
                              type="submit"
                              className="tg-admin-btn tg-admin-btn-primary"
                              style={{ height: 34, padding: '0 12px', fontSize: '12px' }}
                            >
                              Save
                            </button>
                          </form>
                        )}

                        {isExpandedSpaceMod && (
                          <div
                            data-testid={`admin-space-mod-panel-${sp.spaceId}`}
                            style={{
                              padding: '12px 14px',
                              borderRadius: '12px',
                              backgroundColor: 'var(--tg-bg-secondary)',
                              border: '1px solid var(--tg-border)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '10px',
                            }}
                          >
                            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--tg-text-muted)' }}>
                              Server Members ({activeSpaceMembers.length})
                            </div>
                            {activeSpaceMembers.map((member) => {
                              const allowMod = canModerateTarget(
                                currentUser,
                                member,
                                effectivePermissions
                              );
                              return (
                                <div
                                  key={member.userId}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    flexWrap: 'wrap',
                                    gap: '8px',
                                    padding: '6px 0',
                                    borderTop: '1px solid var(--tg-border)',
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <TelegramAvatar
                                      name={member.displayName}
                                      seed={member.userId}
                                      avatarUrl={member.avatarUrl}
                                      avatarColor={member.avatarColor}
                                      size={28}
                                    />
                                    <span style={{ fontSize: '13px', fontWeight: 600 }}>
                                      {member.displayName}
                                    </span>
                                    <span style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                                      @{member.username}
                                    </span>
                                  </div>
                                  {allowMod ? (
                                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                      <button
                                        type="button"
                                        data-testid={`admin-space-kick-${sp.spaceId}-${member.username}`}
                                        className="tg-admin-btn tg-admin-btn-warning"
                                        style={{ height: 28, padding: '0 9px', fontSize: '11.5px' }}
                                        onClick={() =>
                                          handleModerate({
                                            targetUserId: member.userId,
                                            scope: 'space',
                                            targetId: sp.spaceId,
                                            action: 'kick',
                                            label: `Kicked @${member.username} from ${sp.name}`,
                                          })
                                        }
                                      >
                                        <UserMinus size={12} />
                                        <span>Kick</span>
                                      </button>
                                      <button
                                        type="button"
                                        data-testid={`admin-space-ban-${sp.spaceId}-${member.username}`}
                                        className="tg-admin-btn tg-admin-btn-danger"
                                        style={{ height: 28, padding: '0 9px', fontSize: '11.5px' }}
                                        onClick={() =>
                                          handleModerate({
                                            targetUserId: member.userId,
                                            scope: 'space',
                                            targetId: sp.spaceId,
                                            action: 'ban',
                                            label: `Banned @${member.username} from ${sp.name}`,
                                          })
                                        }
                                      >
                                        <Ban size={12} />
                                        <span>Ban</span>
                                      </button>
                                    </div>
                                  ) : (
                                    <span style={{ fontSize: '11.5px', color: 'var(--tg-text-muted)' }}>
                                      Protected
                                    </span>
                                  )}
                                </div>
                              );
                            })}

                            {bannedSpaceUsers.length > 0 && (
                              <>
                                <div style={{ fontSize: '12px', fontWeight: 700, color: '#EF5350', marginTop: 4 }}>
                                  Banned from {sp.name} ({bannedSpaceUsers.length})
                                </div>
                                {bannedSpaceUsers.map((bannedUser) => (
                                  <div
                                    key={bannedUser.userId}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      flexWrap: 'wrap',
                                      gap: '8px',
                                      padding: '6px 0',
                                      borderTop: '1px solid var(--tg-border)',
                                    }}
                                  >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                      <TelegramAvatar
                                        name={bannedUser.displayName}
                                        seed={bannedUser.userId}
                                        avatarUrl={bannedUser.avatarUrl}
                                        avatarColor={bannedUser.avatarColor}
                                        size={28}
                                      />
                                      <span style={{ fontSize: '13px', fontWeight: 600 }}>
                                        {bannedUser.displayName}
                                      </span>
                                      <span style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                                        @{bannedUser.username}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      data-testid={`admin-space-unban-${sp.spaceId}-${bannedUser.username}`}
                                      className="tg-admin-btn tg-admin-btn-primary"
                                      style={{ height: 28, padding: '0 9px', fontSize: '11.5px' }}
                                      onClick={() =>
                                        handleModerate({
                                          targetUserId: bannedUser.userId,
                                          scope: 'space',
                                          targetId: sp.spaceId,
                                          action: 'unban',
                                          label: `Unbanned @${bannedUser.username} from ${sp.name}`,
                                        })
                                      }
                                    >
                                      <UserCheck size={12} />
                                      <span>Unban</span>
                                    </button>
                                  </div>
                                ))}
                              </>
                            )}

                            {nonSpaceUsers.length > 0 && (
                              <>
                                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--tg-text-muted)', marginTop: 4 }}>
                                  Not in {sp.name} ({nonSpaceUsers.length})
                                </div>
                                {nonSpaceUsers.map((otherUser) => (
                                  <div
                                    key={otherUser.userId}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      flexWrap: 'wrap',
                                      gap: '8px',
                                      padding: '6px 0',
                                      borderTop: '1px solid var(--tg-border)',
                                    }}
                                  >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                      <TelegramAvatar
                                        name={otherUser.displayName}
                                        seed={otherUser.userId}
                                        avatarUrl={otherUser.avatarUrl}
                                        avatarColor={otherUser.avatarColor}
                                        size={28}
                                      />
                                      <span style={{ fontSize: '13px', fontWeight: 600 }}>
                                        {otherUser.displayName}
                                      </span>
                                      <span style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                                        @{otherUser.username}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      data-testid={`admin-space-add-${sp.spaceId}-${otherUser.username}`}
                                      className="tg-admin-btn"
                                      style={{ height: 28, padding: '0 9px', fontSize: '11.5px' }}
                                      onClick={() =>
                                        handleModerate({
                                          targetUserId: otherUser.userId,
                                          scope: 'space',
                                          targetId: sp.spaceId,
                                          action: 'add',
                                          label: `Added @${otherUser.username} to ${sp.name}`,
                                        })
                                      }
                                    >
                                      <UserPlus size={12} />
                                      <span>Add to Server</span>
                                    </button>
                                  </div>
                                ))}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
