import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'module';
import pg from 'pg';
import mysql from 'mysql2/promise';
import type {
  CallParticipantState,
  DatabaseDriverType,
  DatabaseMigrationReceipt,
  DatabaseStatusInfo,
  DiscoverableRoomSummary,
  DiscoverableSpaceSummary,
  GifItem,
  JoinRequestItem,
  PaginatedEventsResponse,
  PresenceState,
  RoomItem,
  ServerRole,
  ServerSecurityPolicy,
  SpaceItem,
  StickerItem,
  TimelineEvent,
  UserProfile,
  VerificationLog,
  WebRtcSignalPacket,
  WrappedRoomKeyEnvelope,
} from '../shared/types.js';
import { BUILTIN_GIFS, BUILTIN_STICKERS, DEFAULT_SERVER_ROLES } from '../shared/mediaCatalog.js';
import { formatKeyFingerprint } from '../crypto/e2ee.js';

interface SqliteStatementLike {
  run(...params: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Record<string, unknown>[];
}

interface SqliteDatabaseLike {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatementLike;
  close(): void;
}

type SqliteCtor = new (
  location: string,
  options?: { open?: boolean; readOnly?: boolean }
) => SqliteDatabaseLike;

let SqliteDatabaseSync: SqliteCtor | null = null;
try {
  const req =
    typeof import.meta?.url === 'string'
      ? createRequire(import.meta.url)
      : typeof require === 'function'
        ? require
        : null;
  if (req) {
    const sqliteMod = req('node:sqlite') as { DatabaseSync?: SqliteCtor };
    if (sqliteMod && typeof sqliteMod.DatabaseSync === 'function') {
      SqliteDatabaseSync = sqliteMod.DatabaseSync;
    }
  }
} catch {
  SqliteDatabaseSync = null;
}

export function isServerlessEnvironment(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.NOW_REGION ||
      process.env.AWS_LAMBDA_FUNCTION_NAME
  );
}

export function resolveEnvPostgresUrl(): string {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.NEON_DATABASE_URL ||
    process.env.POSTGRES_URL_NON_POOLING ||
    process.env.POSTGRES_PRISMA_URL ||
    ''
  ).trim();
}

export function isNeonConnectionString(connectionString?: string): boolean {
  if (!connectionString) return false;
  return (
    /\.neon\.tech\b/i.test(connectionString) ||
    /neon\.build\b/i.test(connectionString) ||
    /channel_binding=/i.test(connectionString)
  );
}

export function normalizePostgresConnectionString(rawUrl: string): string {
  let cleaned = (rawUrl || '').trim().replace(/^['"]|['"]$/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('psql ')) {
    cleaned = cleaned.replace(/^psql\s+/, '').replace(/^['"]|['"]$/g, '').trim();
  }
  return cleaned;
}

function resolvePostgresSslConfig(
  connectionString: string
): boolean | { rejectUnauthorized: boolean } | undefined {
  const lower = connectionString.toLowerCase();
  if (lower.includes('sslmode=disable')) return undefined;
  if (lower.includes('sslmode=verify-full')) return true;
  if (
    lower.includes('127.0.0.1') ||
    lower.includes('localhost') ||
    lower.includes('::1')
  ) {
    return undefined;
  }
  if (isNeonConnectionString(connectionString)) {
    return { rejectUnauthorized: true };
  }
  return { rejectUnauthorized: false };
}

export interface StoredUserRecord extends UserProfile {
  passwordHash: string;
  passwordSalt: string;
}

export interface StoredSessionRecord {
  token: string;
  userId: string;
  createdAt: number;
  expiresAt?: number;
}

export interface TypingRecordEntry {
  userId: string;
  displayName: string;
  expiresAt: number;
}

export interface TiziDatabaseSnapshot {
  activeDriver: DatabaseDriverType;
  postgresUrl?: string;
  mysqlUrl?: string;
  workspaceInitialized?: boolean;
  users: StoredUserRecord[];
  sessions: StoredSessionRecord[];
  spaces: SpaceItem[];
  rooms: RoomItem[];
  roles: ServerRole[];
  stickers: StickerItem[];
  gifs: GifItem[];
  events: TimelineEvent[];
  verificationLogs: VerificationLog[];
  joinRequests: JoinRequestItem[];
  securityPolicy: ServerSecurityPolicy;
  wrappedRoomKeys?: WrappedRoomKeyEnvelope[];
  readWatermarks?: Record<string, Record<string, number>>;
  callsByRoom?: Record<string, CallParticipantState[]>;
  typingByRoom?: Record<string, Record<string, TypingRecordEntry>>;
  webrtcSignalsByRoom?: Record<string, WebRtcSignalPacket[]>;
  lastMigration?: DatabaseMigrationReceipt;
}

export function hashSessionToken(token: string): string {
  return `sha512:${crypto.createHash('sha512').update(token).digest('hex')}`;
}

export function generateSessionToken(): string {
  return `tizi_tok_${crypto.randomBytes(48).toString('hex')}`;
}

export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt || crypto.randomBytes(32).toString('hex');
  const N = 32768;
  const r = 8;
  const p = 1;
  const derived = crypto.scryptSync(password, actualSalt, 64, {
    N,
    r,
    p,
    maxmem: 64 * 1024 * 1024,
  });
  return { hash: `scrypt$${N}$${r}$${p}$${derived.toString('hex')}`, salt: actualSalt };
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  try {
    if (expectedHash.startsWith('scrypt$')) {
      const parts = expectedHash.split('$');
      if (parts.length !== 5) return false;
      const N = Number(parts[1]);
      const r = Number(parts[2]);
      const p = Number(parts[3]);
      const expectedHex = parts[4];
      if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p) || !expectedHex) {
        return false;
      }
      const expBuf = Buffer.from(expectedHex, 'hex');
      const derived = crypto.scryptSync(password, salt, expBuf.length, {
        N,
        r,
        p,
        maxmem: 128 * 1024 * 1024,
      });
      return derived.length === expBuf.length && crypto.timingSafeEqual(derived, expBuf);
    }

    // Legacy PBKDF2-HMAC-SHA256 verification (60k / 31k / 10k iterations) for transparent migration
    const expBuf = Buffer.from(expectedHash, 'hex');
    if (expBuf.length !== 32) return false;
    for (const iterations of [60000, 31000, 10000]) {
      const candidate = crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256');
      if (crypto.timingSafeEqual(candidate, expBuf)) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export function verifySecretTimingSafe(provided: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(String(provided || '').trim()).digest();
  const b = crypto.createHash('sha256').update(String(expected || '').trim()).digest();
  return crypto.timingSafeEqual(a, b);
}

function maskUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    if (u.password) u.password = '****';
    return u.toString();
  } catch {
    return raw.replace(/:[^:@/]+@/, ':****@');
  }
}

const DEFAULT_SECURITY_POLICY: ServerSecurityPolicy = {
  requireRegistrationKey: false,
  registrationKeyHint: 'Enter the server registration key provided by your administrator',
  registrationKeyConfigured: true,
  registrationKeyValue: 'TIZI-KEY-2026',
  requireJoinApproval: false,
  autoJoinDefaultRooms: false,
  strictRoomIsolation: true,
  rateLimitPerMinute: 90,
  sessionTtlHours: 168,
  updatedAt: Date.now(),
};

export class TiziDatabase {
  private dataDir: string;
  private sqlitePath: string;
  private jsonPath: string;
  private pgEmbeddedPath: string;
  private mysqlEmbeddedPath: string;
  private sqliteDb: SqliteDatabaseLike | null = null;
  private pgEmbeddedDb: SqliteDatabaseLike | null = null;
  private mysqlEmbeddedDb: SqliteDatabaseLike | null = null;
  private pgPool: pg.Pool | null = null;
  private mysqlPool: mysql.Pool | null = null;

  private activeDriver: DatabaseDriverType = 'sqlite';
  private postgresUrl: string = resolveEnvPostgresUrl();
  private mysqlUrl: string = process.env.MYSQL_URL || '';
  private pgConnected = false;
  private mysqlConnected = false;
  private postgresLatencyMs?: number;
  private postgresVersion?: string;
  private lastSyncAt = Date.now();
  private remoteSyncedAt = 0;
  private stateRevision = 1;
  private lastServerlessCheckAt = 0;
  private readonly isServerless: boolean;
  private readyPromise: Promise<void> = Promise.resolve();
  private externalSyncInFlight: Promise<void> | null = null;
  private externalSyncPending = false;
  private pendingExternalQueries: Promise<unknown>[] = [];
  private jsonWriteTimer: ReturnType<typeof setTimeout> | null = null;
  private serverlessSyncInFlight: Promise<void> | null = null;
  private failedLoginAttempts = new Map<
    string,
    { count: number; lastAttemptAt: number; lockedUntil: number }
  >();

  private state: TiziDatabaseSnapshot;

  constructor(customDataDir?: string) {
    this.isServerless = !customDataDir && isServerlessEnvironment();
    this.dataDir =
      customDataDir ||
      (this.isServerless ? path.join(os.tmpdir(), 'tizi-data') : path.resolve(process.cwd(), 'data'));
    try {
      if (!fs.existsSync(this.dataDir)) {
        fs.mkdirSync(this.dataDir, { recursive: true });
      }
    } catch {}

    const resolveWritablePath = (envPath: string | undefined, fallbackName: string): string => {
      if (!envPath) return path.join(this.dataDir, fallbackName);
      const resolved = path.resolve(process.cwd(), envPath);
      if (this.isServerless && !resolved.startsWith(os.tmpdir())) {
        return path.join(this.dataDir, path.basename(resolved));
      }
      return resolved;
    };

    this.sqlitePath = resolveWritablePath(process.env.SQLITE_PATH, 'tizi.sqlite');
    this.jsonPath = resolveWritablePath(process.env.JSON_DB_PATH, 'tizi-db.json');
    this.pgEmbeddedPath = path.join(this.dataDir, 'tizi-postgres.sqlite');
    this.mysqlEmbeddedPath = path.join(this.dataDir, 'tizi-mysql.sqlite');

    const hasExternalPg = Boolean(
      this.postgresUrl && !this.postgresUrl.includes('local-embedded')
    );
    const hasExternalMy = Boolean(
      this.mysqlUrl && !this.mysqlUrl.includes('local-embedded')
    );

    const envDriver = (process.env.DB_DRIVER || '').toLowerCase();
    if (
      envDriver === 'sqlite' ||
      envDriver === 'postgres' ||
      envDriver === 'mysql' ||
      envDriver === 'json'
    ) {
      this.activeDriver = envDriver as DatabaseDriverType;
    } else if (hasExternalPg) {
      this.activeDriver = 'postgres';
    } else if (hasExternalMy) {
      this.activeDriver = 'mysql';
    } else {
      this.activeDriver = 'sqlite';
    }

    this.state = {
      activeDriver: this.activeDriver,
      postgresUrl: this.postgresUrl,
      mysqlUrl: this.mysqlUrl,
      workspaceInitialized: false,
      users: [],
      sessions: [],
      spaces: [],
      rooms: [],
      roles: [...DEFAULT_SERVER_ROLES],
      stickers: [...BUILTIN_STICKERS],
      gifs: [...BUILTIN_GIFS],
      events: [],
      verificationLogs: [],
      joinRequests: [],
      securityPolicy: { ...DEFAULT_SECURITY_POLICY },
      wrappedRoomKeys: [],
      readWatermarks: {},
      callsByRoom: {},
      typingByRoom: {},
      webrtcSignalsByRoom: {},
    };

    this.initSqlite();
    this.loadFromDisk();
    this.ensureDefaultWorkspaceStructure();

    const savedDriver = this.activeDriver;
    const initTasks: Array<Promise<void>> = [];

    if (
      hasExternalPg ||
      (!this.isServerless && (fs.existsSync(this.pgEmbeddedPath) || savedDriver === 'postgres'))
    ) {
      if (!this.postgresUrl) {
        this.postgresUrl = 'postgresql://local-embedded:5432/tizi_pg';
      }
      if (!hasExternalPg && SqliteDatabaseSync) {
        try {
          if (!this.pgEmbeddedDb) {
            this.pgEmbeddedDb = new SqliteDatabaseSync(this.pgEmbeddedPath);
          }
          this.syncToSqliteInstance(this.pgEmbeddedDb);
          this.pgConnected = true;
        } catch {}
      }
      initTasks.push(
        this.connectPostgres(this.postgresUrl, { hydrateFirst: true })
          .then(() => {
            this.activeDriver = savedDriver;
            this.state.activeDriver = savedDriver;
          })
          .catch(() => {})
      );
    }

    if (
      hasExternalMy ||
      (!this.isServerless && (fs.existsSync(this.mysqlEmbeddedPath) || savedDriver === 'mysql'))
    ) {
      if (!this.mysqlUrl) {
        this.mysqlUrl = 'mysql://local-embedded:3306/tizi_mysql';
      }
      if (!hasExternalMy && SqliteDatabaseSync) {
        try {
          if (!this.mysqlEmbeddedDb) {
            this.mysqlEmbeddedDb = new SqliteDatabaseSync(this.mysqlEmbeddedPath);
          }
          this.syncToSqliteInstance(this.mysqlEmbeddedDb);
          this.mysqlConnected = true;
        } catch {}
      }
      initTasks.push(
        this.connectMysql(this.mysqlUrl, { hydrateFirst: true })
          .then(() => {
            this.activeDriver = savedDriver;
            this.state.activeDriver = savedDriver;
          })
          .catch(() => {})
      );
    }

    this.activeDriver = savedDriver;
    this.state.activeDriver = savedDriver;
    if (initTasks.length > 0) {
      this.readyPromise = Promise.all(initTasks).then(() => {
        this.activeDriver = savedDriver;
        this.state.activeDriver = savedDriver;
        this.syncAllSync();
      });
    } else {
      this.syncAllSync();
    }
  }

  public async ready(): Promise<void> {
    await this.readyPromise;
  }

  public hasExternalSqlPool(): boolean {
    return Boolean((this.pgPool && this.pgConnected) || (this.mysqlPool && this.mysqlConnected));
  }

  private mergeEventsLossless(
    localEvents: TimelineEvent[],
    remoteEvents: TimelineEvent[],
    allowedRoomIds?: Set<string>
  ): TimelineEvent[] {
    const byId = new Map<string, TimelineEvent>();
    for (const ev of localEvents) {
      if (allowedRoomIds && !allowedRoomIds.has(ev.roomId)) continue;
      byId.set(ev.eventId, ev);
    }
    for (const remoteEv of remoteEvents) {
      if (allowedRoomIds && !allowedRoomIds.has(remoteEv.roomId)) continue;
      const existing = byId.get(remoteEv.eventId);
      if (!existing) {
        byId.set(remoteEv.eventId, remoteEv);
        continue;
      }
      // Prefer redacted or newer edited version; merge reaction maps safely
      const preferRemote =
        Boolean(remoteEv.redacted && !existing.redacted) ||
        (remoteEv.editedAt || 0) > (existing.editedAt || 0) ||
        remoteEv.timestamp >= existing.timestamp;
      const chosen = preferRemote ? { ...existing, ...remoteEv } : { ...remoteEv, ...existing };
      if (existing.redacted || remoteEv.redacted) {
        chosen.redacted = true;
      }
      const mergedReadBy = Array.from(
        new Set([...(existing.readBy || []), ...(remoteEv.readBy || [])])
      );
      if (mergedReadBy.length > 0) {
        chosen.readBy = mergedReadBy;
      }
      byId.set(remoteEv.eventId, chosen);
    }
    return Array.from(byId.values()).sort((a, b) => a.timestamp - b.timestamp);
  }

  private mergeRecordsByKey<T>(
    primary: T[],
    secondary: T[],
    getKey: (item: T) => string,
    preferSecondary?: (existing: T, incoming: T) => T
  ): T[] {
    const map = new Map<string, T>();
    for (const item of primary) {
      const k = getKey(item);
      if (k) map.set(k, item);
    }
    for (const item of secondary) {
      const k = getKey(item);
      if (!k) continue;
      const existing = map.get(k);
      if (!existing) {
        map.set(k, item);
      } else if (preferSecondary) {
        map.set(k, preferSecondary(existing, item));
      } else {
        map.set(k, { ...existing, ...item });
      }
    }
    return Array.from(map.values());
  }

  private async readPostgresRelationalState(pool: pg.Pool): Promise<{
    hasData: boolean;
    updatedAt: number;
    snapshot: Partial<TiziDatabaseSnapshot>;
    missingFromSnapshot: boolean;
  }> {
    const [
      snapRes,
      usersRes,
      sessionsRes,
      spacesRes,
      roomsRes,
      rolesRes,
      stickersRes,
      eventsRes,
      logsRes,
      joinReqRes,
      kvRes,
    ] = await Promise.all([
      pool
        .query(`SELECT updated_at, payload_json FROM tizi_snapshots WHERE id = 'primary' LIMIT 1`)
        .catch(() => ({ rows: [] as Array<{ updated_at?: string | number; payload_json?: string }> })),
      pool
        .query(
          `SELECT user_id, username, display_name, power_level, verified, device_id, fingerprint, banned, created_at, payload_json
           FROM users ORDER BY created_at ASC`
        )
        .catch(() => ({ rows: [] as Array<Record<string, unknown>> })),
      pool
        .query(`SELECT token, user_id, created_at, expires_at FROM sessions`)
        .catch(() => ({ rows: [] as Array<Record<string, unknown>> })),
      pool
        .query(`SELECT space_id, payload_json FROM spaces ORDER BY created_at ASC`)
        .catch(() => ({ rows: [] as Array<{ space_id?: string; payload_json?: string }> })),
      pool
        .query(`SELECT room_id, payload_json FROM rooms ORDER BY created_at ASC`)
        .catch(() => ({ rows: [] as Array<{ room_id?: string; payload_json?: string }> })),
      pool
        .query(`SELECT role_id, payload_json FROM roles`)
        .catch(() => ({ rows: [] as Array<{ role_id?: string; payload_json?: string }> })),
      pool
        .query(`SELECT sticker_id, payload_json FROM stickers ORDER BY created_at ASC`)
        .catch(() => ({ rows: [] as Array<{ sticker_id?: string; payload_json?: string }> })),
      pool
        .query(`SELECT event_id, payload_json FROM events ORDER BY timestamp ASC`)
        .catch(() => ({ rows: [] as Array<{ event_id?: string; payload_json?: string }> })),
      pool
        .query(`SELECT id, payload_json FROM audit_logs ORDER BY timestamp DESC LIMIT 300`)
        .catch(() => ({ rows: [] as Array<{ id?: string; payload_json?: string }> })),
      pool
        .query(`SELECT request_id, payload_json FROM join_requests ORDER BY created_at DESC`)
        .catch(() => ({ rows: [] as Array<{ request_id?: string; payload_json?: string }> })),
      pool
        .query(`SELECT k, v FROM kv_config`)
        .catch(() => ({ rows: [] as Array<{ k?: string; v?: string }> })),
    ]);

    const snapRow = snapRes.rows?.[0] as
      | { updated_at?: string | number; payload_json?: string }
      | undefined;
    let snap: Partial<TiziDatabaseSnapshot> = {};
    if (snapRow?.payload_json) {
      try {
        snap = JSON.parse(snapRow.payload_json) as Partial<TiziDatabaseSnapshot>;
      } catch {}
    }

    const parseJsonRows = <T>(rows: Array<{ payload_json?: string }>): T[] => {
      const out: T[] = [];
      for (const r of rows) {
        if (!r?.payload_json) continue;
        try {
          out.push(JSON.parse(r.payload_json) as T);
        } catch {}
      }
      return out;
    };

    const relUsers: StoredUserRecord[] = [];
    for (const r of usersRes.rows) {
      let parsedUser: Partial<StoredUserRecord> = {};
      if (typeof r.payload_json === 'string' && r.payload_json) {
        try {
          parsedUser = JSON.parse(r.payload_json) as Partial<StoredUserRecord>;
        } catch {}
      }
      const userId = String(parsedUser.userId || r.user_id || '').trim();
      const username = String(parsedUser.username || r.username || '').trim();
      if (!userId || !username) continue;
      const createdAt = Number(r.created_at || parsedUser.createdAt || Date.now());
      relUsers.push({
        ...(parsedUser as StoredUserRecord),
        userId,
        username,
        displayName: String(parsedUser.displayName || r.display_name || username),
        powerLevel:
          typeof parsedUser.powerLevel === 'number'
            ? parsedUser.powerLevel
            : Number(r.power_level || 0),
        verified:
          typeof parsedUser.verified === 'boolean' ? parsedUser.verified : Boolean(r.verified ?? 1),
        deviceId: String(parsedUser.deviceId || r.device_id || ''),
        fingerprint: String(parsedUser.fingerprint || r.fingerprint || ''),
        banned:
          typeof parsedUser.banned === 'boolean' ? parsedUser.banned : Boolean(r.banned || 0),
        createdAt,
        roleIds: Array.isArray(parsedUser.roleIds) ? parsedUser.roleIds : ['role_member'],
        presence: parsedUser.presence || 'offline',
        statusText: String(parsedUser.statusText || ''),
        avatarColor: parsedUser.avatarColor || '#5865F2',
        passwordHash: parsedUser.passwordHash || '',
        passwordSalt: parsedUser.passwordSalt || '',
      });
    }

    const relSessions: StoredSessionRecord[] = [];
    for (const r of sessionsRes.rows) {
      const token = String(r.token || '').trim();
      const userId = String(r.user_id || '').trim();
      if (!token || !userId) continue;
      relSessions.push({
        token,
        userId,
        createdAt: Number(r.created_at || Date.now()),
        expiresAt: r.expires_at != null ? Number(r.expires_at) : undefined,
      });
    }

    const relSpaces = parseJsonRows<SpaceItem>(spacesRes.rows);
    const relRooms = parseJsonRows<RoomItem>(roomsRes.rows);
    const relRoles = parseJsonRows<ServerRole>(rolesRes.rows);
    const relStickers = parseJsonRows<StickerItem>(stickersRes.rows);
    const relEvents = parseJsonRows<TimelineEvent>(eventsRes.rows);
    const relLogs = parseJsonRows<VerificationLog>(logsRes.rows);
    const relJoinReqs = parseJsonRows<JoinRequestItem>(joinReqRes.rows);

    const kvMap = new Map<string, string>();
    for (const r of kvRes.rows) {
      if (r?.k && typeof r.v === 'string') kvMap.set(r.k, r.v);
    }

    // Reconcile relational rows with tizi_snapshots (relational rows recover anything lost in stale snapshots)
    const snapUsers = Array.isArray(snap.users) ? snap.users : [];
    const users = this.mergeRecordsByKey(
      snapUsers,
      relUsers,
      (u) => u.userId,
      (snapU, relU) => ({
        ...snapU,
        ...relU,
        createdAt: Math.min(snapU.createdAt || relU.createdAt, relU.createdAt || snapU.createdAt),
        passwordHash: relU.passwordHash || snapU.passwordHash,
        passwordSalt: relU.passwordSalt || snapU.passwordSalt,
        lastSeenAt: Math.max(snapU.lastSeenAt || 0, relU.lastSeenAt || 0) || relU.lastSeenAt || snapU.lastSeenAt,
      })
    ).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

    const snapSessions = Array.isArray(snap.sessions) ? snap.sessions : [];
    const sessions = this.mergeRecordsByKey(relSessions, snapSessions, (s) => s.token);

    const snapSpaces = Array.isArray(snap.spaces) ? snap.spaces : [];
    const spaces = this.mergeRecordsByKey(
      snapSpaces,
      relSpaces,
      (sp) => sp.spaceId,
      (s1, s2) => ({
        ...s1,
        ...s2,
        roomIds: Array.from(new Set([...(s1.roomIds || []), ...(s2.roomIds || [])])),
        memberIds: Array.from(new Set([...(s1.memberIds || []), ...(s2.memberIds || [])])),
        bannedUserIds: Array.from(new Set([...(s1.bannedUserIds || []), ...(s2.bannedUserIds || [])])),
      })
    );

    const snapRooms = Array.isArray(snap.rooms) ? snap.rooms : [];
    const rooms = this.mergeRecordsByKey(
      snapRooms,
      relRooms,
      (rm) => rm.roomId,
      (r1, r2) => ({
        ...r1,
        ...r2,
        memberIds: Array.from(new Set([...(r1.memberIds || []), ...(r2.memberIds || [])])),
        bannedUserIds: Array.from(new Set([...(r1.bannedUserIds || []), ...(r2.bannedUserIds || [])])),
        pinnedEventIds: Array.from(new Set([...(r1.pinnedEventIds || []), ...(r2.pinnedEventIds || [])])),
      })
    );

    const snapRoles = Array.isArray(snap.roles) ? snap.roles : [];
    const roles =
      relRoles.length > 0 || snapRoles.length > 0
        ? this.mergeRecordsByKey(snapRoles, relRoles, (rl) => rl.roleId)
        : undefined;

    const snapStickers = Array.isArray(snap.stickers) ? snap.stickers : [];
    const stickers =
      relStickers.length > 0 || snapStickers.length > 0
        ? this.mergeRecordsByKey(snapStickers, relStickers, (st) => st.stickerId)
        : undefined;

    const snapEvents = Array.isArray(snap.events) ? snap.events : [];
    const events = this.mergeEventsLossless(snapEvents, relEvents);

    const snapLogs = Array.isArray(snap.verificationLogs) ? snap.verificationLogs : [];
    const verificationLogs = this.mergeRecordsByKey(snapLogs, relLogs, (lg) => lg.id).sort(
      (a, b) => (b.timestamp || 0) - (a.timestamp || 0)
    );

    const snapJoinReqs = Array.isArray(snap.joinRequests) ? snap.joinRequests : [];
    const joinRequests = this.mergeRecordsByKey(snapJoinReqs, relJoinReqs, (jr) => jr.requestId);

    const tryParseKv = <T>(key: string): T | undefined => {
      const raw = kvMap.get(key);
      if (!raw) return undefined;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return undefined;
      }
    };

    const gifs = tryParseKv<GifItem[]>('gifs_json') || snap.gifs;
    const kvPolicy = tryParseKv<ServerSecurityPolicy>('security_policy_json');
    const securityPolicy = kvPolicy
      ? snap.securityPolicy && (snap.securityPolicy.updatedAt || 0) > (kvPolicy.updatedAt || 0)
        ? snap.securityPolicy
        : kvPolicy
      : snap.securityPolicy;
    const kvWatermarks = tryParseKv<Record<string, Record<string, number>>>('read_watermarks_json');
    const readWatermarks: Record<string, Record<string, number>> = { ...(snap.readWatermarks || {}) };
    if (kvWatermarks) {
      for (const [rId, map] of Object.entries(kvWatermarks)) {
        readWatermarks[rId] = { ...(readWatermarks[rId] || {}) };
        for (const [uid, ts] of Object.entries(map || {})) {
          readWatermarks[rId][uid] = Math.max(readWatermarks[rId][uid] || 0, Number(ts || 0));
        }
      }
    }
    const wrappedRoomKeys =
      tryParseKv<WrappedRoomKeyEnvelope[]>('wrapped_room_keys_json') || snap.wrappedRoomKeys;
    const callsByRoom =
      tryParseKv<Record<string, CallParticipantState[]>>('calls_by_room_json') || snap.callsByRoom;

    const missingFromSnapshot =
      !snapRow?.payload_json ||
      users.length > snapUsers.length ||
      events.length > snapEvents.length ||
      rooms.length > snapRooms.length ||
      spaces.length > snapSpaces.length ||
      sessions.length > snapSessions.length;

    const hasData =
      users.length > 0 ||
      events.length > 0 ||
      rooms.length > 0 ||
      spaces.length > 0 ||
      sessions.length > 0 ||
      Boolean(snapRow?.payload_json);

    return {
      hasData,
      updatedAt: Number(snapRow?.updated_at || Date.now()),
      missingFromSnapshot,
      snapshot: {
        ...snap,
        workspaceInitialized:
          typeof snap.workspaceInitialized === 'boolean'
            ? snap.workspaceInitialized || users.length > 0 || spaces.length > 0
            : kvMap.get('workspace_initialized') === '1' || users.length > 0 || spaces.length > 0,
        users,
        sessions,
        spaces,
        rooms,
        roles,
        stickers,
        gifs,
        events,
        verificationLogs,
        joinRequests,
        securityPolicy,
        wrappedRoomKeys,
        readWatermarks,
        callsByRoom,
      },
    };
  }

  private applyRemoteSnapshot(
    parsed: Partial<TiziDatabaseSnapshot>,
    updatedAt?: number,
    options?: { replaceEvents?: boolean; mergeState?: boolean }
  ) {
    const mergeState = options?.mergeState === true;
    if (typeof parsed.workspaceInitialized === 'boolean') {
      this.state.workspaceInitialized = mergeState
        ? this.state.workspaceInitialized || parsed.workspaceInitialized
        : parsed.workspaceInitialized;
    }

    if (Array.isArray(parsed.users)) {
      if (mergeState && this.state.users.length > 0) {
        this.state.users = this.mergeRecordsByKey(
          parsed.users,
          this.state.users,
          (u) => u.userId,
          (remoteU, localU) => ({
            ...localU,
            ...remoteU,
            createdAt: Math.min(remoteU.createdAt || localU.createdAt, localU.createdAt || remoteU.createdAt),
            powerLevel: Math.max(remoteU.powerLevel ?? 0, localU.powerLevel ?? 0),
            passwordHash: remoteU.passwordHash || localU.passwordHash,
            passwordSalt: remoteU.passwordSalt || localU.passwordSalt,
            lastSeenAt:
              Math.max(remoteU.lastSeenAt || 0, localU.lastSeenAt || 0) ||
              remoteU.lastSeenAt ||
              localU.lastSeenAt,
          })
        ).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      } else {
        this.state.users = [...parsed.users].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      }
    }

    if (Array.isArray(parsed.sessions)) {
      this.state.sessions = mergeState
        ? this.mergeRecordsByKey(parsed.sessions, this.state.sessions, (s) => s.token)
        : parsed.sessions;
    }

    if (Array.isArray(parsed.spaces)) {
      this.state.spaces =
        mergeState && this.state.spaces.length > 0
          ? this.mergeRecordsByKey(this.state.spaces, parsed.spaces, (sp) => sp.spaceId, (l, r) => ({
              ...l,
              ...r,
              roomIds: Array.from(new Set([...(l.roomIds || []), ...(r.roomIds || [])])),
              memberIds: Array.from(new Set([...(l.memberIds || []), ...(r.memberIds || [])])),
              bannedUserIds: Array.from(
                new Set([...(l.bannedUserIds || []), ...(r.bannedUserIds || [])])
              ),
            }))
          : parsed.spaces;
    }

    if (Array.isArray(parsed.rooms)) {
      this.state.rooms =
        mergeState && this.state.rooms.length > 0
          ? this.mergeRecordsByKey(this.state.rooms, parsed.rooms, (rm) => rm.roomId, (l, r) => ({
              ...l,
              ...r,
              memberIds: Array.from(new Set([...(l.memberIds || []), ...(r.memberIds || [])])),
              bannedUserIds: Array.from(
                new Set([...(l.bannedUserIds || []), ...(r.bannedUserIds || [])])
              ),
              pinnedEventIds: Array.from(
                new Set([...(l.pinnedEventIds || []), ...(r.pinnedEventIds || [])])
              ),
            }))
          : parsed.rooms;
    }

    if (Array.isArray(parsed.roles) && parsed.roles.length > 0) {
      this.state.roles = mergeState
        ? this.mergeRecordsByKey(this.state.roles, parsed.roles, (rl) => rl.roleId)
        : parsed.roles;
    }
    if (Array.isArray(parsed.stickers)) {
      this.state.stickers = mergeState
        ? this.mergeRecordsByKey(this.state.stickers, parsed.stickers, (st) => st.stickerId)
        : parsed.stickers;
    }
    if (Array.isArray(parsed.gifs)) {
      this.state.gifs = mergeState
        ? this.mergeRecordsByKey(this.state.gifs, parsed.gifs, (g) => g.gifId)
        : parsed.gifs;
    }
    if (Array.isArray(parsed.events)) {
      if (options?.replaceEvents) {
        this.state.events = [...parsed.events].sort((a, b) => a.timestamp - b.timestamp);
      } else {
        const validRooms =
          this.state.rooms.length > 0 ? this.state.rooms : parsed.rooms || [];
        const roomSet = validRooms.length > 0 ? new Set(validRooms.map((r) => r.roomId)) : undefined;
        this.state.events = this.mergeEventsLossless(this.state.events, parsed.events, roomSet);
      }
    }
    if (Array.isArray(parsed.verificationLogs)) {
      this.state.verificationLogs = mergeState
        ? this.mergeRecordsByKey(
            parsed.verificationLogs,
            this.state.verificationLogs,
            (lg) => lg.id
          ).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
        : parsed.verificationLogs;
    }
    if (Array.isArray(parsed.joinRequests)) {
      this.state.joinRequests = mergeState
        ? this.mergeRecordsByKey(parsed.joinRequests, this.state.joinRequests, (jr) => jr.requestId)
        : parsed.joinRequests;
    }
    if (parsed.securityPolicy) {
      this.state.securityPolicy = {
        ...DEFAULT_SECURITY_POLICY,
        ...parsed.securityPolicy,
      };
    }
    if (Array.isArray(parsed.wrappedRoomKeys)) {
      this.state.wrappedRoomKeys = mergeState
        ? this.mergeRecordsByKey(
            this.state.wrappedRoomKeys || [],
            parsed.wrappedRoomKeys,
            (wk) =>
              `${wk.roomId}:${wk.senderUserId}:${wk.recipientUserId}:${wk.recipientDeviceId}:${wk.sessionId}:${wk.ratchetIndex}`
          )
        : parsed.wrappedRoomKeys;
    }
    if (parsed.readWatermarks && typeof parsed.readWatermarks === 'object') {
      const merged: Record<string, Record<string, number>> = {
        ...(this.state.readWatermarks || {}),
      };
      for (const [roomId, userMap] of Object.entries(parsed.readWatermarks)) {
        if (!userMap || typeof userMap !== 'object') continue;
        merged[roomId] = { ...(merged[roomId] || {}) };
        for (const [uid, ts] of Object.entries(userMap)) {
          merged[roomId][uid] = Math.max(merged[roomId][uid] || 0, Number(ts || 0));
        }
      }
      this.state.readWatermarks = merged;
    }
    if (parsed.callsByRoom && typeof parsed.callsByRoom === 'object') {
      this.state.callsByRoom = parsed.callsByRoom;
    }
    if (parsed.typingByRoom && typeof parsed.typingByRoom === 'object') {
      this.state.typingByRoom = parsed.typingByRoom;
    }
    if (parsed.webrtcSignalsByRoom && typeof parsed.webrtcSignalsByRoom === 'object') {
      this.state.webrtcSignalsByRoom = parsed.webrtcSignalsByRoom;
    }
    if (parsed.lastMigration) {
      this.state.lastMigration = parsed.lastMigration;
    }
    if (updatedAt && Number.isFinite(updatedAt)) {
      this.remoteSyncedAt = Math.max(this.remoteSyncedAt, updatedAt);
      this.lastSyncAt = Math.max(this.lastSyncAt, updatedAt);
    }
    this.ensureDefaultWorkspaceStructure();
  }

  public getRevision(): number {
    return this.stateRevision;
  }

  private bumpRevision() {
    this.stateRevision += 1;
  }

  public async syncBeforeServerlessRequest(options?: { force?: boolean }): Promise<void> {
    await this.ready();
    if (!this.isServerless) return;
    if (this.serverlessSyncInFlight) {
      return this.serverlessSyncInFlight;
    }
    const envPg = normalizePostgresConnectionString(this.postgresUrl || resolveEnvPostgresUrl());
    const needsPgReconnect = Boolean(
      envPg && !envPg.includes('local-embedded') && (!this.pgPool || !this.pgConnected)
    );
    const now = Date.now();
    if (!needsPgReconnect && !options?.force && now - this.lastServerlessCheckAt < 250) {
      return;
    }

    this.serverlessSyncInFlight = (async () => {
      if (needsPgReconnect) {
        await this.connectPostgres(envPg, { hydrateFirst: true }).catch(() => {});
      }
      if (this.pgPool && this.pgConnected) {
        try {
          const sinceTs = Math.max(0, this.remoteSyncedAt - 30000);
          const [snapRes, evRes, countsRes, kvRes] = await Promise.all([
            this.pgPool.query(
              `SELECT updated_at, CASE WHEN updated_at > $1 THEN payload_json ELSE NULL END AS payload_json
               FROM tizi_snapshots WHERE id = 'primary' LIMIT 1`,
              [this.remoteSyncedAt]
            ),
            this.pgPool
              .query(
                `SELECT payload_json FROM events WHERE timestamp >= $1 ORDER BY timestamp ASC LIMIT 250`,
                [sinceTs]
              )
              .catch(() => ({ rows: [] as Array<{ payload_json?: string }> })),
            this.pgPool
              .query(
                `SELECT
                   (SELECT COUNT(*)::int FROM users) AS user_count,
                   (SELECT COUNT(*)::int FROM sessions) AS session_count,
                   (SELECT COUNT(*)::int FROM rooms) AS room_count,
                   (SELECT COUNT(*)::int FROM events) AS event_count`
              )
              .catch(() => ({
                rows: [] as Array<{
                  user_count?: number;
                  session_count?: number;
                  room_count?: number;
                  event_count?: number;
                }>,
              })),
            this.pgPool
              .query(
                `SELECT k, v FROM kv_config WHERE k IN ('read_watermarks_json', 'wrapped_room_keys_json', 'security_policy_json')`
              )
              .catch(() => ({ rows: [] as Array<{ k?: string; v?: string }> })),
          ]);
          const row = snapRes.rows?.[0] as
            | { updated_at?: string | number; payload_json?: string | null }
            | undefined;
          const counts = countsRes.rows?.[0];
          const needsRelationalFullHydrate =
            this.remoteSyncedAt === 0 ||
            (counts &&
              (Number(counts.user_count || 0) > this.state.users.length ||
                Number(counts.session_count || 0) > this.state.sessions.length ||
                Number(counts.room_count || 0) > this.state.rooms.length ||
                Number(counts.event_count || 0) > this.state.events.length));

          let appliedRemoteDelta = false;
          if (needsRelationalFullHydrate) {
            const relState = await this.readPostgresRelationalState(this.pgPool);
            if (relState.hasData) {
              this.applyRemoteSnapshot(relState.snapshot, relState.updatedAt, {
                replaceEvents: false,
                mergeState: true,
              });
              appliedRemoteDelta = true;
            }
          } else if (row?.payload_json) {
            const parsed = JSON.parse(row.payload_json) as Partial<TiziDatabaseSnapshot>;
            this.applyRemoteSnapshot(parsed, Number(row.updated_at || Date.now()), {
              mergeState: true,
              replaceEvents: false,
            });
            appliedRemoteDelta = true;
          } else if (row?.updated_at) {
            this.remoteSyncedAt = Math.max(this.remoteSyncedAt, Number(row.updated_at));
          }

          if (evRes.rows && evRes.rows.length > 0) {
            const extraEvents: TimelineEvent[] = [];
            for (const r of evRes.rows as Array<{ payload_json?: string }>) {
              if (!r.payload_json) continue;
              try {
                extraEvents.push(JSON.parse(r.payload_json) as TimelineEvent);
              } catch {}
            }
            if (extraEvents.length > 0) {
              const roomSet = new Set(this.state.rooms.map((rm) => rm.roomId));
              this.state.events = this.mergeEventsLossless(this.state.events, extraEvents, roomSet);
              appliedRemoteDelta = true;
            }
          }

          if (kvRes.rows && kvRes.rows.length > 0) {
            const kvMap = new Map<string, string>();
            for (const r of kvRes.rows) {
              if (r.k && typeof r.v === 'string') kvMap.set(r.k, r.v);
            }
            const wmRaw = kvMap.get('read_watermarks_json');
            if (wmRaw) {
              try {
                const parsedWm = JSON.parse(wmRaw) as Record<string, Record<string, number>>;
                const nextWm: Record<string, Record<string, number>> = {
                  ...(this.state.readWatermarks || {}),
                };
                for (const [rId, map] of Object.entries(parsedWm)) {
                  if (!map || typeof map !== 'object') continue;
                  nextWm[rId] = { ...(nextWm[rId] || {}) };
                  for (const [uid, ts] of Object.entries(map)) {
                    const num = Number(ts || 0);
                    if (num > (nextWm[rId][uid] || 0)) {
                      nextWm[rId][uid] = num;
                      appliedRemoteDelta = true;
                    }
                  }
                }
                this.state.readWatermarks = nextWm;
              } catch {}
            }
            const wkRaw = kvMap.get('wrapped_room_keys_json');
            if (wkRaw) {
              try {
                const parsedWk = JSON.parse(wkRaw) as WrappedRoomKeyEnvelope[];
                if (Array.isArray(parsedWk) && parsedWk.length > 0) {
                  const prevLen = (this.state.wrappedRoomKeys || []).length;
                  this.state.wrappedRoomKeys = this.mergeRecordsByKey(
                    this.state.wrappedRoomKeys || [],
                    parsedWk,
                    (wk) =>
                      `${wk.roomId}:${wk.senderUserId}:${wk.recipientUserId}:${wk.recipientDeviceId}:${wk.sessionId}:${wk.ratchetIndex}`
                  );
                  if (this.state.wrappedRoomKeys.length !== prevLen) {
                    appliedRemoteDelta = true;
                  }
                }
              } catch {}
            }
          }

          if (appliedRemoteDelta) {
            this.bumpRevision();
          }
          this.lastServerlessCheckAt = Date.now();
        } catch {
          this.pgConnected = false;
        }
      } else if (this.mysqlPool && this.mysqlConnected) {
        try {
          const [rows] = await this.mysqlPool.query(
            `SELECT updated_at, CASE WHEN updated_at > ? THEN payload_json ELSE NULL END AS payload_json
             FROM tizi_snapshots WHERE id = 'primary' LIMIT 1`,
            [this.remoteSyncedAt]
          );
          const row = Array.isArray(rows)
            ? (rows[0] as { updated_at?: string | number; payload_json?: string | null } | undefined)
            : undefined;
          if (row?.payload_json) {
            const parsed = JSON.parse(row.payload_json) as Partial<TiziDatabaseSnapshot>;
            this.applyRemoteSnapshot(parsed, Number(row.updated_at || Date.now()), {
              mergeState: true,
              replaceEvents: false,
            });
            this.bumpRevision();
          } else if (row?.updated_at) {
            this.remoteSyncedAt = Math.max(this.remoteSyncedAt, Number(row.updated_at));
          }
          this.lastServerlessCheckAt = Date.now();
        } catch {
          this.mysqlConnected = false;
        }
      }
    })().finally(() => {
      this.serverlessSyncInFlight = null;
    });

    return this.serverlessSyncInFlight;
  }

  private initSqlite() {
    if (!SqliteDatabaseSync) {
      this.sqliteDb = null;
      return;
    }
    try {
      this.sqliteDb = new SqliteDatabaseSync(this.sqlitePath);
      this.sqliteDb.exec(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS users (
          user_id TEXT PRIMARY KEY,
          username TEXT UNIQUE NOT NULL,
          display_name TEXT NOT NULL,
          power_level INTEGER NOT NULL DEFAULT 0,
          verified INTEGER NOT NULL DEFAULT 1,
          device_id TEXT NOT NULL,
          fingerprint TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          payload_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS sessions (
          token TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          expires_at INTEGER
        );
        CREATE TABLE IF NOT EXISTS spaces (
          space_id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          alias TEXT NOT NULL,
          owner_id TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          payload_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS rooms (
          room_id TEXT PRIMARY KEY,
          space_id TEXT,
          name TEXT NOT NULL,
          alias TEXT NOT NULL,
          category TEXT NOT NULL,
          is_direct INTEGER NOT NULL DEFAULT 0,
          ratchet_generation INTEGER NOT NULL DEFAULT 1,
          created_at INTEGER NOT NULL,
          payload_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS roles (
          role_id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          power_level INTEGER NOT NULL,
          payload_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS stickers (
          sticker_id TEXT PRIMARY KEY,
          pack_name TEXT NOT NULL,
          name TEXT NOT NULL,
          shortcode TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          payload_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS events (
          event_id TEXT PRIMARY KEY,
          room_id TEXT NOT NULL,
          sender_id TEXT NOT NULL,
          msgtype TEXT NOT NULL,
          timestamp INTEGER NOT NULL,
          payload_json TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_events_room_ts ON events (room_id, timestamp DESC);
        CREATE TABLE IF NOT EXISTS audit_logs (
          id TEXT PRIMARY KEY,
          timestamp INTEGER NOT NULL,
          actor_user_id TEXT NOT NULL,
          method TEXT NOT NULL,
          status TEXT NOT NULL,
          details TEXT NOT NULL,
          payload_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS kv_config (
          k TEXT PRIMARY KEY,
          v TEXT NOT NULL
        );
      `);
    } catch (err) {
      console.error('SQLite initialization fallback to JSON:', err);
      this.sqliteDb = null;
    }
  }

  private loadFromDisk() {
    let loaded = false;
    if (this.sqliteDb) {
      try {
        try {
          this.sqliteDb.exec('ALTER TABLE sessions ADD COLUMN expires_at INTEGER;');
        } catch {}
        const userRows = this.sqliteDb
          .prepare('SELECT payload_json FROM users ORDER BY created_at ASC')
          .all() as Array<{ payload_json: string }>;
        const sessionRows = this.sqliteDb
          .prepare('SELECT token, user_id, created_at, expires_at FROM sessions')
          .all() as Array<{
            token: string;
            user_id: string;
            created_at: number;
            expires_at?: number | null;
          }>;
        const spaceRows = this.sqliteDb
          .prepare('SELECT payload_json FROM spaces ORDER BY created_at ASC')
          .all() as Array<{ payload_json: string }>;
        const roomRows = this.sqliteDb
          .prepare('SELECT payload_json FROM rooms ORDER BY created_at ASC')
          .all() as Array<{ payload_json: string }>;
        const roleRows = this.sqliteDb
          .prepare('SELECT payload_json FROM roles ORDER BY power_level DESC')
          .all() as Array<{ payload_json: string }>;
        const stickerRows = this.sqliteDb
          .prepare('SELECT payload_json FROM stickers ORDER BY created_at ASC')
          .all() as Array<{ payload_json: string }>;
        const eventRows = this.sqliteDb
          .prepare('SELECT payload_json FROM events ORDER BY timestamp ASC')
          .all() as Array<{ payload_json: string }>;
        const logRows = this.sqliteDb
          .prepare('SELECT payload_json FROM audit_logs ORDER BY timestamp DESC')
          .all() as Array<{ payload_json: string }>;
        const gifsKv = this.sqliteDb
          .prepare("SELECT v FROM kv_config WHERE k = 'gifs_json'")
          .get() as { v: string } | undefined;

        if (
          userRows.length > 0 ||
          spaceRows.length > 0 ||
          roomRows.length > 0 ||
          roleRows.length > 0
        ) {
          this.state.users = userRows.map((r) => JSON.parse(r.payload_json));
          this.state.sessions = sessionRows.map((s) => ({
            token: s.token,
            userId: s.user_id,
            createdAt: s.created_at,
            expiresAt: typeof s.expires_at === 'number' ? s.expires_at : undefined,
          }));
          this.state.spaces = spaceRows.map((r) => JSON.parse(r.payload_json));
          this.state.rooms = roomRows.map((r) => JSON.parse(r.payload_json));
          if (roleRows.length > 0) {
            this.state.roles = roleRows.map((r) => JSON.parse(r.payload_json));
          }
          this.state.stickers = stickerRows.map((r) => JSON.parse(r.payload_json));
          this.state.events = eventRows.map((r) => JSON.parse(r.payload_json));
          this.state.verificationLogs = logRows.map((r) => JSON.parse(r.payload_json));
          if (gifsKv?.v) {
            try {
              this.state.gifs = JSON.parse(gifsKv.v);
            } catch {}
          }
          const joinReqsKv = this.sqliteDb
            .prepare("SELECT v FROM kv_config WHERE k = 'join_requests_json'")
            .get() as { v: string } | undefined;
          const secPolKv = this.sqliteDb
            .prepare("SELECT v FROM kv_config WHERE k = 'security_policy_json'")
            .get() as { v: string } | undefined;
          const migKv = this.sqliteDb
            .prepare("SELECT v FROM kv_config WHERE k = 'last_migration_json'")
            .get() as { v: string } | undefined;
          const driverKv = this.sqliteDb
            .prepare("SELECT v FROM kv_config WHERE k = 'active_driver'")
            .get() as { v: string } | undefined;
          const pgUrlKv = this.sqliteDb
            .prepare("SELECT v FROM kv_config WHERE k = 'postgres_url'")
            .get() as { v: string } | undefined;
          const myUrlKv = this.sqliteDb
            .prepare("SELECT v FROM kv_config WHERE k = 'mysql_url'")
            .get() as { v: string } | undefined;
          const initKv = this.sqliteDb
            .prepare("SELECT v FROM kv_config WHERE k = 'workspace_initialized'")
            .get() as { v: string } | undefined;
          const wrappedKeysKv = this.sqliteDb
            .prepare("SELECT v FROM kv_config WHERE k = 'wrapped_room_keys_json'")
            .get() as { v: string } | undefined;
          const readWatermarksKv = this.sqliteDb
            .prepare("SELECT v FROM kv_config WHERE k = 'read_watermarks_json'")
            .get() as { v: string } | undefined;
          const callsKv = this.sqliteDb
            .prepare("SELECT v FROM kv_config WHERE k = 'calls_by_room_json'")
            .get() as { v: string } | undefined;

          if (wrappedKeysKv?.v) {
            try {
              this.state.wrappedRoomKeys = JSON.parse(wrappedKeysKv.v);
            } catch {}
          }
          if (readWatermarksKv?.v) {
            try {
              this.state.readWatermarks = JSON.parse(readWatermarksKv.v);
            } catch {}
          }
          if (callsKv?.v) {
            try {
              this.state.callsByRoom = JSON.parse(callsKv.v);
            } catch {}
          }

          if (joinReqsKv?.v) {
            try {
              this.state.joinRequests = JSON.parse(joinReqsKv.v);
            } catch {}
          }
          if (secPolKv?.v) {
            try {
              this.state.securityPolicy = {
                ...DEFAULT_SECURITY_POLICY,
                ...JSON.parse(secPolKv.v),
              };
            } catch {}
          }
          if (migKv?.v) {
            try {
              this.state.lastMigration = JSON.parse(migKv.v);
            } catch {}
          }
          if (pgUrlKv?.v && !this.postgresUrl) {
            this.postgresUrl = pgUrlKv.v;
          }
          if (myUrlKv?.v && !this.mysqlUrl) {
            this.mysqlUrl = myUrlKv.v;
          }
          if (initKv?.v === '1') {
            this.state.workspaceInitialized = true;
          }
          if (
            driverKv?.v &&
            (driverKv.v === 'sqlite' ||
              driverKv.v === 'json' ||
              driverKv.v === 'postgres' ||
              driverKv.v === 'mysql')
          ) {
            this.activeDriver = driverKv.v as DatabaseDriverType;
          }
          this.state.workspaceInitialized =
            this.state.workspaceInitialized ||
            userRows.length > 0 ||
            spaceRows.length > 0 ||
            roomRows.length > 0;
          loaded = true;
        }
      } catch (err) {
        console.error('Error reading SQLite tables:', err);
      }
    }

    if (fs.existsSync(this.jsonPath)) {
      try {
        const raw = fs.readFileSync(this.jsonPath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<TiziDatabaseSnapshot>;
        if (!loaded || parsed.activeDriver === 'json') {
          if (parsed.users) this.state.users = parsed.users;
          if (parsed.sessions) this.state.sessions = parsed.sessions;
          if (parsed.spaces) this.state.spaces = parsed.spaces;
          if (parsed.rooms) this.state.rooms = parsed.rooms;
          if (parsed.roles && parsed.roles.length > 0) this.state.roles = parsed.roles;
          if (parsed.stickers) this.state.stickers = parsed.stickers;
          if (parsed.gifs) this.state.gifs = parsed.gifs;
          if (parsed.events) this.state.events = parsed.events;
          if (parsed.verificationLogs) this.state.verificationLogs = parsed.verificationLogs;
          if (typeof parsed.workspaceInitialized === 'boolean') {
            this.state.workspaceInitialized = parsed.workspaceInitialized;
          }
          if (Array.isArray(parsed.wrappedRoomKeys)) {
            this.state.wrappedRoomKeys = parsed.wrappedRoomKeys;
          }
          if (parsed.readWatermarks) this.state.readWatermarks = parsed.readWatermarks;
          if (parsed.callsByRoom) this.state.callsByRoom = parsed.callsByRoom;
        }
        if (parsed.joinRequests) this.state.joinRequests = parsed.joinRequests;
        if (parsed.securityPolicy) {
          this.state.securityPolicy = {
            ...DEFAULT_SECURITY_POLICY,
            ...parsed.securityPolicy,
          };
        }
        if (parsed.lastMigration) this.state.lastMigration = parsed.lastMigration;
        if (parsed.activeDriver) this.activeDriver = parsed.activeDriver;
        if (parsed.postgresUrl && !this.postgresUrl) this.postgresUrl = parsed.postgresUrl;
        if (parsed.mysqlUrl && !this.mysqlUrl) this.mysqlUrl = parsed.mysqlUrl;
      } catch (err) {
        console.error('Error reading JSON database:', err);
      }
    }
  }

  private ensureDefaultWorkspaceStructure() {
    if (this.state.roles.length === 0) {
      this.state.roles = [...DEFAULT_SERVER_ROLES];
    }
    if (!this.state.securityPolicy) {
      this.state.securityPolicy = { ...DEFAULT_SECURITY_POLICY };
    }
    if (!Array.isArray(this.state.joinRequests)) {
      this.state.joinRequests = [];
    }
    // Ensure sortOrder and categoryOrder exist on all rooms
    this.state.rooms.forEach((rm, idx) => {
      if (typeof rm.sortOrder !== 'number') rm.sortOrder = idx;
      if (typeof rm.categoryOrder !== 'number') {
        rm.categoryOrder = rm.category === 'Information' ? 1 : 0;
      }
    });
    this.state.spaces.forEach((sp) => {
      if (!sp.categoryLevels) {
        sp.categoryLevels = {
          'Text Channels': 0,
          Information: 1,
          'Voice Channels': 2,
        };
      }
      if (!Array.isArray(sp.customCategories)) {
        sp.customCategories = ['Text Channels', 'Information', 'Voice Channels'];
      }
    });
    if (
      !this.state.workspaceInitialized &&
      this.state.spaces.length === 0 &&
      this.state.rooms.length === 0
    ) {
      const now = Date.now();
      const generalId = '!general:tizi.local';
      const announceId = '!announcements:tizi.local';
      const spaceId = '!hq:tizi.local';

      this.state.spaces.push({
        spaceId,
        name: 'General Server',
        alias: '#server:local',
        topic: 'Main community server',
        avatarText: 'GS',
        bannerGradient: '',
        ownerId: '',
        roomIds: [generalId, announceId],
        memberIds: [],
        bannedUserIds: [],
        createdAt: now,
      });

      this.state.rooms.push(
        {
          roomId: generalId,
          spaceId,
          name: 'general',
          alias: '#general:local',
          topic: 'General discussion',
          category: 'Text Channels',
          isDirect: false,
          isEncrypted: true,
          joinRule: 'public',
          bannerGradient: '',
          slowmodeSeconds: 0,
          minSendPowerLevel: 0,
          sessionId: `megolm_${crypto.randomBytes(6).toString('hex')}`,
          ratchetGeneration: 1,
          memberIds: [],
          pinnedEventIds: [],
          unreadCount: 0,
          highlightCount: 0,
          createdAt: now,
        },
        {
          roomId: announceId,
          spaceId,
          name: 'announcements',
          alias: '#announcements:local',
          topic: 'Important updates and announcements',
          category: 'Information',
          isDirect: false,
          isEncrypted: true,
          joinRule: 'public',
          bannerGradient: '',
          slowmodeSeconds: 0,
          minSendPowerLevel: 0,
          sessionId: `megolm_${crypto.randomBytes(6).toString('hex')}`,
          ratchetGeneration: 1,
          memberIds: [],
          bannedUserIds: [],
          pinnedEventIds: [],
          unreadCount: 0,
          highlightCount: 0,
          createdAt: now,
        }
      );
    }

    // Ensure default #announcements channel does not block Level 0 members unless explicitly restricted above 50
    // and ensure bannedUserIds arrays exist on all spaces and rooms
    for (const sp of this.state.spaces) {
      if (!Array.isArray(sp.bannedUserIds)) sp.bannedUserIds = [];
    }
    for (const rm of this.state.rooms) {
      if (!Array.isArray(rm.bannedUserIds)) rm.bannedUserIds = [];
      if (rm.roomId === '!announcements:tizi.local' && rm.minSendPowerLevel === 50) {
        rm.minSendPowerLevel = 0;
      }
    }

    // Ensure Server Owner and true legacy accounts belong to primary space (respecting bans & isolation)
    const primarySpace = this.state.spaces[0];
    const ownerId = this.state.users[0]?.userId;
    for (const u of this.state.users) {
      if (u.banned || u.approvalStatus === 'pending' || u.approvalStatus === 'rejected') {
        continue;
      }
      const isLegacyUnmigrated = !u.approvalStatus;
      if (isLegacyUnmigrated) {
        u.approvalStatus = 'approved';
      }
      if (u.userId === ownerId || isLegacyUnmigrated) {
        if (
          primarySpace &&
          !primarySpace.bannedUserIds?.includes(u.userId) &&
          !primarySpace.memberIds.includes(u.userId)
        ) {
          primarySpace.memberIds.push(u.userId);
        }
        for (const rm of this.state.rooms) {
          const parentSpace = rm.spaceId
            ? this.state.spaces.find((s) => s.spaceId === rm.spaceId)
            : undefined;
          if (
            !rm.isDirect &&
            rm.joinRule === 'public' &&
            !rm.bannedUserIds?.includes(u.userId) &&
            !parentSpace?.bannedUserIds?.includes(u.userId) &&
            !rm.memberIds.includes(u.userId)
          ) {
            rm.memberIds.push(u.userId);
          }
        }
      }
    }
    this.state.workspaceInitialized = true;
  }

  private writeJsonSnapshotSync() {
    if (this.jsonWriteTimer) {
      clearTimeout(this.jsonWriteTimer);
      this.jsonWriteTimer = null;
    }
    try {
      if (!fs.existsSync(path.dirname(this.jsonPath))) return;
      const tmpPath = `${this.jsonPath}.tmp`;
      fs.writeFileSync(
        tmpPath,
        JSON.stringify({
          ...this.state,
          activeDriver: this.activeDriver,
          postgresUrl: this.postgresUrl,
          mysqlUrl: this.mysqlUrl,
        }),
        'utf-8'
      );
      fs.renameSync(tmpPath, this.jsonPath);
    } catch (err) {
      console.error('JSON sync error:', err);
    }
  }

  private scheduleJsonSnapshotWrite() {
    if (!this.sqliteDb) {
      this.writeJsonSnapshotSync();
      return;
    }
    if (this.jsonWriteTimer) return;
    this.jsonWriteTimer = setTimeout(() => {
      this.jsonWriteTimer = null;
      this.writeJsonSnapshotSync();
    }, 150);
    if (typeof (this.jsonWriteTimer as { unref?: () => void }).unref === 'function') {
      (this.jsonWriteTimer as { unref: () => void }).unref();
    }
  }

  private trackExternalQuery(promise: Promise<unknown>) {
    const tracked = promise
      .catch(() => {})
      .finally(() => {
        this.pendingExternalQueries = this.pendingExternalQueries.filter((p) => p !== tracked);
      });
    this.pendingExternalQueries.push(tracked);
  }

  private syncSessionMutation(params: {
    sessionOp?: 'upsert' | 'delete' | 'replace-all';
    session?: StoredSessionRecord;
    token?: string;
    user?: StoredUserRecord;
  }) {
    this.lastSyncAt = Date.now();
    this.bumpRevision();
    this.scheduleJsonSnapshotWrite();
    for (const dbInst of [this.sqliteDb, this.pgEmbeddedDb, this.mysqlEmbeddedDb]) {
      if (!dbInst) continue;
      try {
        if (params.user) {
          dbInst
            .prepare(
              'INSERT OR REPLACE INTO users (user_id, username, display_name, power_level, verified, device_id, fingerprint, created_at, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )
            .run(
              params.user.userId,
              params.user.username,
              params.user.displayName,
              params.user.powerLevel,
              params.user.verified ? 1 : 0,
              params.user.deviceId,
              params.user.fingerprint,
              params.user.createdAt,
              JSON.stringify(params.user)
            );
        }
        if (params.sessionOp === 'upsert' && params.session) {
          dbInst
            .prepare(
              'INSERT OR REPLACE INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
            )
            .run(
              params.session.token,
              params.session.userId,
              params.session.createdAt,
              params.session.expiresAt ?? null
            );
        } else if (params.sessionOp === 'delete' && params.token) {
          const hashed = params.token.startsWith('sha512:')
            ? params.token
            : hashSessionToken(params.token);
          dbInst
            .prepare('DELETE FROM sessions WHERE token = ? OR token = ?')
            .run(params.token, hashed);
        } else if (params.sessionOp === 'replace-all') {
          dbInst.exec('BEGIN TRANSACTION;');
          dbInst.exec('DELETE FROM sessions;');
          const insSess = dbInst.prepare(
            'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
          );
          for (const s of this.state.sessions) {
            insSess.run(s.token, s.userId, s.createdAt, s.expiresAt ?? null);
          }
          dbInst.exec('COMMIT;');
        }
      } catch {
        try {
          dbInst.exec('ROLLBACK;');
        } catch {}
      }
    }
    if (this.pgPool && this.pgConnected) {
      if (params.user) {
        const u = params.user;
        this.trackExternalQuery(
          this.pgPool.query(
            `INSERT INTO users (user_id, username, display_name, power_level, verified, device_id, fingerprint, banned, created_at, payload_json)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
             ON CONFLICT (user_id) DO UPDATE SET
               username = EXCLUDED.username,
               display_name = EXCLUDED.display_name,
               power_level = EXCLUDED.power_level,
               verified = EXCLUDED.verified,
               device_id = EXCLUDED.device_id,
               fingerprint = EXCLUDED.fingerprint,
               banned = EXCLUDED.banned,
               payload_json = EXCLUDED.payload_json`,
            [
              u.userId,
              u.username,
              u.displayName,
              u.powerLevel,
              u.verified ? 1 : 0,
              u.deviceId || '',
              u.fingerprint || '',
              u.banned ? 1 : 0,
              u.createdAt,
              JSON.stringify(u),
            ]
          )
        );
      }
      if (params.sessionOp === 'upsert' && params.session) {
        const s = params.session;
        this.trackExternalQuery(
          this.pgPool.query(
            `INSERT INTO sessions (token, user_id, created_at, expires_at)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id, expires_at = EXCLUDED.expires_at`,
            [s.token, s.userId, s.createdAt, s.expiresAt ?? null]
          )
        );
      } else if (params.sessionOp === 'delete' && params.token) {
        const hashed = params.token.startsWith('sha512:')
          ? params.token
          : hashSessionToken(params.token);
        this.trackExternalQuery(
          this.pgPool.query('DELETE FROM sessions WHERE token = $1 OR token = $2', [
            params.token,
            hashed,
          ])
        );
      } else if (params.sessionOp === 'replace-all') {
        this.enqueueExternalSqlSync();
      }
      return;
    }
    this.enqueueExternalSqlSync();
  }

  public syncAllSync() {
    this.lastSyncAt = Date.now();
    this.bumpRevision();
    // 1. Always write compact atomic JSON snapshot
    this.writeJsonSnapshotSync();

    // 2. Sync relational SQLite tables
    if (this.sqliteDb) {
      try {
        this.sqliteDb.exec('BEGIN TRANSACTION;');

        this.sqliteDb.exec('DELETE FROM users;');
        const insUser = this.sqliteDb.prepare(
          'INSERT INTO users (user_id, username, display_name, power_level, verified, device_id, fingerprint, created_at, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        for (const u of this.state.users) {
          insUser.run(
            u.userId,
            u.username,
            u.displayName,
            u.powerLevel,
            u.verified ? 1 : 0,
            u.deviceId,
            u.fingerprint,
            u.createdAt,
            JSON.stringify(u)
          );
        }

        this.sqliteDb.exec('DELETE FROM sessions;');
        const insSess = this.sqliteDb.prepare(
          'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
        );
        for (const s of this.state.sessions) {
          insSess.run(s.token, s.userId, s.createdAt, s.expiresAt ?? null);
        }

        this.sqliteDb.exec('DELETE FROM spaces;');
        const insSpace = this.sqliteDb.prepare(
          'INSERT INTO spaces (space_id, name, alias, owner_id, created_at, payload_json) VALUES (?, ?, ?, ?, ?, ?)'
        );
        for (const sp of this.state.spaces) {
          insSpace.run(
            sp.spaceId,
            sp.name,
            sp.alias,
            sp.ownerId,
            sp.createdAt,
            JSON.stringify(sp)
          );
        }

        this.sqliteDb.exec('DELETE FROM rooms;');
        const insRoom = this.sqliteDb.prepare(
          'INSERT INTO rooms (room_id, space_id, name, alias, category, is_direct, ratchet_generation, created_at, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        for (const rm of this.state.rooms) {
          insRoom.run(
            rm.roomId,
            rm.spaceId || null,
            rm.name,
            rm.alias,
            rm.category,
            rm.isDirect ? 1 : 0,
            rm.ratchetGeneration,
            rm.createdAt,
            JSON.stringify(rm)
          );
        }

        this.sqliteDb.exec('DELETE FROM roles;');
        const insRole = this.sqliteDb.prepare(
          'INSERT INTO roles (role_id, name, power_level, payload_json) VALUES (?, ?, ?, ?)'
        );
        for (const rl of this.state.roles) {
          insRole.run(rl.roleId, rl.name, rl.powerLevel, JSON.stringify(rl));
        }

        this.sqliteDb.exec('DELETE FROM stickers;');
        const insSticker = this.sqliteDb.prepare(
          'INSERT INTO stickers (sticker_id, pack_name, name, shortcode, created_at, payload_json) VALUES (?, ?, ?, ?, ?, ?)'
        );
        for (const st of this.state.stickers) {
          insSticker.run(
            st.stickerId,
            st.packName || 'Uploaded',
            st.name || 'Sticker',
            st.shortcode || ':sticker:',
            st.createdAt || Date.now(),
            JSON.stringify(st)
          );
        }

        this.sqliteDb.exec('DELETE FROM events;');
        const insEv = this.sqliteDb.prepare(
          'INSERT INTO events (event_id, room_id, sender_id, msgtype, timestamp, payload_json) VALUES (?, ?, ?, ?, ?, ?)'
        );
        for (const ev of this.state.events) {
          insEv.run(
            ev.eventId,
            ev.roomId,
            ev.senderId,
            ev.msgtype,
            ev.timestamp,
            JSON.stringify(ev)
          );
        }

        this.sqliteDb.exec('DELETE FROM audit_logs;');
        const insLog = this.sqliteDb.prepare(
          'INSERT INTO audit_logs (id, timestamp, actor_user_id, method, status, details, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        for (const lg of this.state.verificationLogs) {
          insLog.run(
            lg.id,
            lg.timestamp,
            lg.actorUserId,
            lg.method,
            lg.status,
            lg.details,
            JSON.stringify(lg)
          );
        }

        const insKv = this.sqliteDb.prepare(
          'INSERT OR REPLACE INTO kv_config (k, v) VALUES (?, ?)'
        );
        insKv.run('gifs_json', JSON.stringify(this.state.gifs));
        insKv.run('join_requests_json', JSON.stringify(this.state.joinRequests));
        insKv.run('security_policy_json', JSON.stringify(this.state.securityPolicy));
        insKv.run('active_driver', this.activeDriver);
        insKv.run('postgres_url', this.postgresUrl || '');
        insKv.run('mysql_url', this.mysqlUrl || '');
        insKv.run('workspace_initialized', this.state.workspaceInitialized ? '1' : '0');
        insKv.run('wrapped_room_keys_json', JSON.stringify(this.state.wrappedRoomKeys || []));
        insKv.run('read_watermarks_json', JSON.stringify(this.state.readWatermarks || {}));
        insKv.run('calls_by_room_json', JSON.stringify(this.state.callsByRoom || {}));
        if (this.state.lastMigration) {
          insKv.run('last_migration_json', JSON.stringify(this.state.lastMigration));
        }

        this.sqliteDb.exec('COMMIT;');
      } catch (err) {
        try {
          this.sqliteDb.exec('ROLLBACK;');
        } catch {}
        console.error('SQLite sync error:', err);
      }
    }

    // 3. Sync embedded PostgreSQL / MySQL engines if initialized
    if (this.pgEmbeddedDb) {
      this.syncToSqliteInstance(this.pgEmbeddedDb);
    }
    if (this.mysqlEmbeddedDb) {
      this.syncToSqliteInstance(this.mysqlEmbeddedDb);
    }

    // 4. Coalesced async mirror to remote PostgreSQL / MySQL pools if connected
    this.enqueueExternalSqlSync();
  }

  private enqueueExternalSqlSync() {
    if (!this.hasExternalSqlPool()) return;
    if (this.externalSyncInFlight) {
      this.externalSyncPending = true;
      return;
    }
    this.externalSyncInFlight = (async () => {
      do {
        this.externalSyncPending = false;
        await this.syncExternalSqlAsync().catch(() => {});
      } while (this.externalSyncPending);
    })().finally(() => {
      this.externalSyncInFlight = null;
    });
  }

  public async flushExternalSqlAsync(): Promise<void> {
    while (this.externalSyncInFlight || this.pendingExternalQueries.length > 0) {
      if (this.externalSyncInFlight) {
        await this.externalSyncInFlight.catch(() => {});
      }
      if (this.pendingExternalQueries.length > 0) {
        const batch = [...this.pendingExternalQueries];
        await Promise.allSettled(batch);
      }
    }
  }

  private initRelationalSqliteSchema(dbInstance: SqliteDatabaseLike) {
    dbInstance.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS users (
        user_id TEXT PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        display_name TEXT NOT NULL,
        power_level INTEGER NOT NULL DEFAULT 0,
        verified INTEGER NOT NULL DEFAULT 1,
        device_id TEXT NOT NULL,
        fingerprint TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS spaces (
        space_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        alias TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS rooms (
        room_id TEXT PRIMARY KEY,
        space_id TEXT,
        name TEXT NOT NULL,
        alias TEXT NOT NULL,
        category TEXT NOT NULL,
        is_direct INTEGER NOT NULL DEFAULT 0,
        ratchet_generation INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS roles (
        role_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        power_level INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS stickers (
        sticker_id TEXT PRIMARY KEY,
        pack_name TEXT NOT NULL,
        name TEXT NOT NULL,
        shortcode TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS events (
        event_id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        sender_id TEXT NOT NULL,
        msgtype TEXT NOT NULL,
        timestamp INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        timestamp INTEGER NOT NULL,
        actor_user_id TEXT NOT NULL,
        method TEXT NOT NULL,
        status TEXT NOT NULL,
        details TEXT NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS join_requests (
        request_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS kv_config (
        k TEXT PRIMARY KEY,
        v TEXT NOT NULL
      );
    `);
  }

  private syncToSqliteInstance(dbInstance: SqliteDatabaseLike) {
    try {
      this.initRelationalSqliteSchema(dbInstance);
      dbInstance.exec('BEGIN TRANSACTION;');
      dbInstance.exec('DELETE FROM users;');
      const insUser = dbInstance.prepare(
        'INSERT INTO users (user_id, username, display_name, power_level, verified, device_id, fingerprint, created_at, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      );
      for (const u of this.state.users) {
        insUser.run(
          u.userId,
          u.username,
          u.displayName,
          u.powerLevel,
          u.verified ? 1 : 0,
          u.deviceId,
          u.fingerprint,
          u.createdAt,
          JSON.stringify(u)
        );
      }

      try {
        dbInstance.exec('ALTER TABLE sessions ADD COLUMN expires_at INTEGER;');
      } catch {}
      dbInstance.exec('DELETE FROM sessions;');
      const insSess = dbInstance.prepare(
        'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
      );
      for (const s of this.state.sessions) {
        insSess.run(s.token, s.userId, s.createdAt, s.expiresAt ?? null);
      }

      dbInstance.exec('DELETE FROM spaces;');
      const insSpace = dbInstance.prepare(
        'INSERT INTO spaces (space_id, name, alias, owner_id, created_at, payload_json) VALUES (?, ?, ?, ?, ?, ?)'
      );
      for (const sp of this.state.spaces) {
        insSpace.run(sp.spaceId, sp.name, sp.alias, sp.ownerId, sp.createdAt, JSON.stringify(sp));
      }

      dbInstance.exec('DELETE FROM rooms;');
      const insRoom = dbInstance.prepare(
        'INSERT INTO rooms (room_id, space_id, name, alias, category, is_direct, ratchet_generation, created_at, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      );
      for (const rm of this.state.rooms) {
        insRoom.run(
          rm.roomId,
          rm.spaceId || null,
          rm.name,
          rm.alias,
          rm.category,
          rm.isDirect ? 1 : 0,
          rm.ratchetGeneration,
          rm.createdAt,
          JSON.stringify(rm)
        );
      }

      dbInstance.exec('DELETE FROM roles;');
      const insRole = dbInstance.prepare(
        'INSERT INTO roles (role_id, name, power_level, payload_json) VALUES (?, ?, ?, ?)'
      );
      for (const rl of this.state.roles) {
        insRole.run(rl.roleId, rl.name, rl.powerLevel, JSON.stringify(rl));
      }

      dbInstance.exec('DELETE FROM stickers;');
      const insSticker = dbInstance.prepare(
        'INSERT INTO stickers (sticker_id, pack_name, name, shortcode, created_at, payload_json) VALUES (?, ?, ?, ?, ?, ?)'
      );
      for (const st of this.state.stickers) {
        insSticker.run(st.stickerId, st.packName, st.name, st.shortcode, st.createdAt, JSON.stringify(st));
      }

      dbInstance.exec('DELETE FROM events;');
      const insEv = dbInstance.prepare(
        'INSERT INTO events (event_id, room_id, sender_id, msgtype, timestamp, payload_json) VALUES (?, ?, ?, ?, ?, ?)'
      );
      for (const ev of this.state.events) {
        insEv.run(ev.eventId, ev.roomId, ev.senderId, ev.msgtype, ev.timestamp, JSON.stringify(ev));
      }

      dbInstance.exec('DELETE FROM audit_logs;');
      const insLog = dbInstance.prepare(
        'INSERT INTO audit_logs (id, timestamp, actor_user_id, method, status, details, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      for (const lg of this.state.verificationLogs) {
        insLog.run(lg.id, lg.timestamp, lg.actorUserId, lg.method, lg.status, lg.details, JSON.stringify(lg));
      }

      dbInstance.exec('DELETE FROM join_requests;');
      const insJr = dbInstance.prepare(
        'INSERT INTO join_requests (request_id, user_id, username, target_type, target_id, status, created_at, payload_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      );
      for (const jr of this.state.joinRequests) {
        insJr.run(
          jr.requestId,
          jr.userId,
          jr.username,
          jr.targetType,
          jr.targetId,
          jr.status,
          jr.createdAt,
          JSON.stringify(jr)
        );
      }

      const insKv = dbInstance.prepare('INSERT OR REPLACE INTO kv_config (k, v) VALUES (?, ?)');
      insKv.run('gifs_json', JSON.stringify(this.state.gifs));
      insKv.run('join_requests_json', JSON.stringify(this.state.joinRequests));
      insKv.run('security_policy_json', JSON.stringify(this.state.securityPolicy));
      insKv.run('active_driver', this.activeDriver);
      dbInstance.exec('COMMIT;');
    } catch (err) {
      try {
        dbInstance.exec('ROLLBACK;');
      } catch {}
      console.error('Embedded relational sync error:', err);
    }
  }

  private async ensurePostgresSchema(pool: pg.Pool): Promise<void> {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS tizi_snapshots (
        id TEXT PRIMARY KEY,
        updated_at BIGINT NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS users (
        user_id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        display_name TEXT NOT NULL,
        power_level INTEGER NOT NULL DEFAULT 0,
        verified INTEGER NOT NULL DEFAULT 1,
        device_id TEXT NOT NULL DEFAULT '',
        fingerprint TEXT NOT NULL DEFAULT '',
        banned INTEGER NOT NULL DEFAULT 0,
        created_at BIGINT NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        created_at BIGINT NOT NULL,
        expires_at BIGINT
      );
      CREATE TABLE IF NOT EXISTS spaces (
        space_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        alias TEXT NOT NULL,
        owner_id TEXT NOT NULL DEFAULT '',
        created_at BIGINT NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS rooms (
        room_id TEXT PRIMARY KEY,
        space_id TEXT,
        name TEXT NOT NULL,
        alias TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL,
        is_direct INTEGER NOT NULL DEFAULT 0,
        ratchet_generation INTEGER NOT NULL DEFAULT 1,
        created_at BIGINT NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS roles (
        role_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        power_level INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS stickers (
        sticker_id TEXT PRIMARY KEY,
        pack_name TEXT NOT NULL,
        name TEXT NOT NULL,
        shortcode TEXT NOT NULL,
        created_at BIGINT NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS events (
        event_id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        sender_id TEXT NOT NULL,
        timestamp BIGINT NOT NULL,
        msgtype TEXT NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_events_room_ts ON events (room_id, timestamp DESC);
      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        timestamp BIGINT NOT NULL,
        actor_user_id TEXT NOT NULL,
        method TEXT NOT NULL,
        status TEXT NOT NULL,
        details TEXT NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS join_requests (
        request_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at BIGINT NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS kv_config (
        k TEXT PRIMARY KEY,
        v TEXT NOT NULL
      );
      ALTER TABLE users ADD COLUMN IF NOT EXISTS verified INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS device_id TEXT NOT NULL DEFAULT '';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS fingerprint TEXT NOT NULL DEFAULT '';
      ALTER TABLE rooms ADD COLUMN IF NOT EXISTS alias TEXT NOT NULL DEFAULT '';
      ALTER TABLE rooms ADD COLUMN IF NOT EXISTS ratchet_generation INTEGER NOT NULL DEFAULT 1;
    `);
  }

  private createPgPool(connectionString: string): pg.Pool {
    const ssl = resolvePostgresSslConfig(connectionString);
    const isNeon = isNeonConnectionString(connectionString);
    const pool = new pg.Pool({
      connectionString,
      connectionTimeoutMillis: isNeon ? 10000 : 6000,
      idleTimeoutMillis: this.isServerless ? 10000 : 30000,
      max: this.isServerless ? 3 : 10,
      ssl,
    });
    pool.on('error', (err) => {
      console.error('PostgreSQL pool idle client error:', err?.message || err);
    });
    return pool;
  }

  private async syncExternalSqlAsync() {
    const syncTimestamp = Date.now();
    const snapshotJson = JSON.stringify({
      ...this.state,
      activeDriver: this.activeDriver,
      postgresUrl: maskUrl(this.postgresUrl),
      mysqlUrl: maskUrl(this.mysqlUrl),
    });

    if (this.pgPool && this.pgConnected) {
      await this.pgPool.query(
        `INSERT INTO tizi_snapshots (id, updated_at, payload_json)
         VALUES ('primary', $1, $2)
         ON CONFLICT (id) DO UPDATE SET updated_at = EXCLUDED.updated_at, payload_json = EXCLUDED.payload_json`,
        [syncTimestamp, snapshotJson]
      );
      this.remoteSyncedAt = syncTimestamp;

      // Batch relational upserts via UNNEST so all 11 tables stay populated & queryable in 1 round-trip per table (even on Vercel/Neon!)
      const users = this.state.users;
      const sessions = this.state.sessions;
      const spaces = this.state.spaces;
      const rooms = this.state.rooms;
      const roles = this.state.roles;
      const stickers = this.state.stickers;
      const events = this.state.events;
      const logs = this.state.verificationLogs.slice(0, 200);
      const joinReqs = this.state.joinRequests;

      const kvEntries: Array<[string, string]> = [
        ['gifs_json', JSON.stringify(this.state.gifs || [])],
        ['security_policy_json', JSON.stringify(this.state.securityPolicy || DEFAULT_SECURITY_POLICY)],
        ['read_watermarks_json', JSON.stringify(this.state.readWatermarks || {})],
        ['wrapped_room_keys_json', JSON.stringify(this.state.wrappedRoomKeys || [])],
        ['calls_by_room_json', JSON.stringify(this.state.callsByRoom || {})],
        ['active_driver', this.activeDriver],
        ['workspace_initialized', this.state.workspaceInitialized ? '1' : '0'],
      ];

      await Promise.all([
        this.pgPool.query(
          `INSERT INTO kv_config (k, v)
           SELECT * FROM UNNEST($1::text[], $2::text[])
           ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v`,
          [kvEntries.map((e) => e[0]), kvEntries.map((e) => e[1])]
        ),
        users.length > 0
          ? this.pgPool.query(
              `INSERT INTO users (user_id, username, display_name, power_level, verified, device_id, fingerprint, banned, created_at, payload_json)
               SELECT * FROM UNNEST($1::text[], $2::text[], $3::text[], $4::int[], $5::int[], $6::text[], $7::text[], $8::int[], $9::bigint[], $10::text[])
               ON CONFLICT (user_id) DO UPDATE SET
                 username = EXCLUDED.username,
                 display_name = EXCLUDED.display_name,
                 power_level = EXCLUDED.power_level,
                 verified = EXCLUDED.verified,
                 device_id = EXCLUDED.device_id,
                 fingerprint = EXCLUDED.fingerprint,
                 banned = EXCLUDED.banned,
                 payload_json = EXCLUDED.payload_json`,
              [
                users.map((u) => u.userId),
                users.map((u) => u.username),
                users.map((u) => u.displayName),
                users.map((u) => u.powerLevel),
                users.map((u) => (u.verified ? 1 : 0)),
                users.map((u) => u.deviceId || ''),
                users.map((u) => u.fingerprint || ''),
                users.map((u) => (u.banned ? 1 : 0)),
                users.map((u) => u.createdAt),
                users.map((u) => JSON.stringify(u)),
              ]
            )
          : Promise.resolve(),
        sessions.length > 0
          ? this.pgPool.query(
              `INSERT INTO sessions (token, user_id, created_at, expires_at)
               SELECT * FROM UNNEST($1::text[], $2::text[], $3::bigint[], $4::bigint[])
               ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id, expires_at = EXCLUDED.expires_at`,
              [
                sessions.map((s) => s.token),
                sessions.map((s) => s.userId),
                sessions.map((s) => s.createdAt),
                sessions.map((s) => s.expiresAt ?? null),
              ]
            )
          : Promise.resolve(),
        spaces.length > 0
          ? this.pgPool
              .query(
                `INSERT INTO spaces (space_id, name, alias, owner_id, created_at, payload_json)
                 SELECT * FROM UNNEST($1::text[], $2::text[], $3::text[], $4::text[], $5::bigint[], $6::text[])
                 ON CONFLICT (space_id) DO UPDATE SET
                   name = EXCLUDED.name,
                   alias = EXCLUDED.alias,
                   owner_id = EXCLUDED.owner_id,
                   payload_json = EXCLUDED.payload_json`,
                [
                  spaces.map((sp) => sp.spaceId),
                  spaces.map((sp) => sp.name),
                  spaces.map((sp) => sp.alias),
                  spaces.map((sp) => sp.ownerId || ''),
                  spaces.map((sp) => sp.createdAt),
                  spaces.map((sp) => JSON.stringify(sp)),
                ]
              )
              .then(() =>
                this.pgPool!.query(`DELETE FROM spaces WHERE NOT (space_id = ANY($1::text[]))`, [
                  spaces.map((sp) => sp.spaceId),
                ])
              )
          : this.pgPool.query(`DELETE FROM spaces`),
        rooms.length > 0
          ? this.pgPool
              .query(
                `INSERT INTO rooms (room_id, space_id, name, alias, category, is_direct, ratchet_generation, created_at, payload_json)
                 SELECT * FROM UNNEST($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::int[], $7::int[], $8::bigint[], $9::text[])
                 ON CONFLICT (room_id) DO UPDATE SET
                   space_id = EXCLUDED.space_id,
                   name = EXCLUDED.name,
                   alias = EXCLUDED.alias,
                   category = EXCLUDED.category,
                   is_direct = EXCLUDED.is_direct,
                   ratchet_generation = EXCLUDED.ratchet_generation,
                   payload_json = EXCLUDED.payload_json`,
                [
                  rooms.map((rm) => rm.roomId),
                  rooms.map((rm) => rm.spaceId || null),
                  rooms.map((rm) => rm.name),
                  rooms.map((rm) => rm.alias || ''),
                  rooms.map((rm) => rm.category),
                  rooms.map((rm) => (rm.isDirect ? 1 : 0)),
                  rooms.map((rm) => rm.ratchetGeneration || 1),
                  rooms.map((rm) => rm.createdAt),
                  rooms.map((rm) => JSON.stringify(rm)),
                ]
              )
              .then(() =>
                this.pgPool!.query(`DELETE FROM rooms WHERE NOT (room_id = ANY($1::text[]))`, [
                  rooms.map((rm) => rm.roomId),
                ])
              )
          : this.pgPool.query(`DELETE FROM rooms`),
        roles.length > 0
          ? this.pgPool.query(
              `INSERT INTO roles (role_id, name, power_level, payload_json)
               SELECT * FROM UNNEST($1::text[], $2::text[], $3::int[], $4::text[])
               ON CONFLICT (role_id) DO UPDATE SET
                 name = EXCLUDED.name,
                 power_level = EXCLUDED.power_level,
                 payload_json = EXCLUDED.payload_json`,
              [
                roles.map((rl) => rl.roleId),
                roles.map((rl) => rl.name),
                roles.map((rl) => rl.powerLevel),
                roles.map((rl) => JSON.stringify(rl)),
              ]
            )
          : Promise.resolve(),
        stickers.length > 0
          ? this.pgPool.query(
              `INSERT INTO stickers (sticker_id, pack_name, name, shortcode, created_at, payload_json)
               SELECT * FROM UNNEST($1::text[], $2::text[], $3::text[], $4::text[], $5::bigint[], $6::text[])
               ON CONFLICT (sticker_id) DO UPDATE SET payload_json = EXCLUDED.payload_json`,
              [
                stickers.map((st) => st.stickerId),
                stickers.map((st) => st.packName || 'Uploaded'),
                stickers.map((st) => st.name || 'Sticker'),
                stickers.map((st) => st.shortcode || ':sticker:'),
                stickers.map((st) => st.createdAt || syncTimestamp),
                stickers.map((st) => JSON.stringify(st)),
              ]
            )
          : Promise.resolve(),
        events.length > 0
          ? this.pgPool.query(
              `INSERT INTO events (event_id, room_id, sender_id, timestamp, msgtype, payload_json)
               SELECT * FROM UNNEST($1::text[], $2::text[], $3::text[], $4::bigint[], $5::text[], $6::text[])
               ON CONFLICT (event_id) DO UPDATE SET payload_json = EXCLUDED.payload_json`,
              [
                events.map((ev) => ev.eventId),
                events.map((ev) => ev.roomId),
                events.map((ev) => ev.senderId),
                events.map((ev) => ev.timestamp),
                events.map((ev) => ev.msgtype),
                events.map((ev) => JSON.stringify(ev)),
              ]
            )
          : Promise.resolve(),
        logs.length > 0
          ? this.pgPool.query(
              `INSERT INTO audit_logs (id, timestamp, actor_user_id, method, status, details, payload_json)
               SELECT * FROM UNNEST($1::text[], $2::bigint[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[])
               ON CONFLICT (id) DO UPDATE SET payload_json = EXCLUDED.payload_json`,
              [
                logs.map((lg) => lg.id),
                logs.map((lg) => lg.timestamp),
                logs.map((lg) => lg.actorUserId),
                logs.map((lg) => lg.method),
                logs.map((lg) => lg.status),
                logs.map((lg) => lg.details),
                logs.map((lg) => JSON.stringify(lg)),
              ]
            )
          : Promise.resolve(),
        joinReqs.length > 0
          ? this.pgPool.query(
              `INSERT INTO join_requests (request_id, user_id, username, target_type, target_id, status, created_at, payload_json)
               SELECT * FROM UNNEST($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::bigint[], $8::text[])
               ON CONFLICT (request_id) DO UPDATE SET status = EXCLUDED.status, payload_json = EXCLUDED.payload_json`,
              [
                joinReqs.map((jr) => jr.requestId),
                joinReqs.map((jr) => jr.userId),
                joinReqs.map((jr) => jr.username),
                joinReqs.map((jr) => jr.targetType),
                joinReqs.map((jr) => jr.targetId),
                joinReqs.map((jr) => jr.status),
                joinReqs.map((jr) => jr.createdAt),
                joinReqs.map((jr) => JSON.stringify(jr)),
              ]
            )
          : Promise.resolve(),
      ]).catch((err) => {
        console.error('Postgres relational mirror warning:', err instanceof Error ? err.message : err);
      });
    }

    if (this.mysqlPool && this.mysqlConnected) {
      await this.mysqlPool.execute(
        `INSERT INTO tizi_snapshots (id, updated_at, payload_json)
         VALUES ('primary', ?, ?)
         ON DUPLICATE KEY UPDATE updated_at = VALUES(updated_at), payload_json = VALUES(payload_json)`,
        [syncTimestamp, snapshotJson]
      );
      this.remoteSyncedAt = syncTimestamp;
      if (!this.isServerless) {
        await Promise.all(
          this.state.users.map((u) =>
            this.mysqlPool!.execute(
              `INSERT INTO users (user_id, username, display_name, power_level, banned, created_at, payload_json)
               VALUES (?, ?, ?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE
                 username = VALUES(username),
                 display_name = VALUES(display_name),
                 power_level = VALUES(power_level),
                 banned = VALUES(banned),
                 payload_json = VALUES(payload_json)`,
              [u.userId, u.username, u.displayName, u.powerLevel, u.banned ? 1 : 0, u.createdAt, JSON.stringify(u)]
            )
          )
        ).catch(() => {});
      }
    }
  }

  public async testPostgresConnection(rawUrl?: string): Promise<{
    ok: boolean;
    latencyMs?: number;
    version?: string;
    isNeon: boolean;
    maskedUrl?: string;
    message: string;
  }> {
    const cleanUrl = normalizePostgresConnectionString(rawUrl || this.postgresUrl || resolveEnvPostgresUrl());
    if (!cleanUrl || cleanUrl.startsWith('postgres://local-embedded') || cleanUrl.startsWith('postgresql://local-embedded')) {
      return {
        ok: Boolean(SqliteDatabaseSync),
        latencyMs: 1,
        version: 'Embedded PostgreSQL Engine',
        isNeon: false,
        maskedUrl: cleanUrl || 'postgresql://local-embedded:5432/tizi_pg',
        message: SqliteDatabaseSync
          ? 'Local Embedded PostgreSQL mirror is ready. Paste a Neon URI (neon.tech) to connect to cloud Postgres.'
          : 'No PostgreSQL URI configured.',
      };
    }

    const isNeon = isNeonConnectionString(cleanUrl);
    const maskedUrl = maskUrl(cleanUrl);
    const testPool = this.createPgPool(cleanUrl);
    const t0 = Date.now();
    try {
      const res = await testPool.query('SELECT version() AS ver, current_database() AS db, current_user AS usr');
      const latencyMs = Math.max(1, Date.now() - t0);
      const row = res.rows?.[0] as { ver?: string; db?: string; usr?: string } | undefined;
      const version = String(row?.ver || 'PostgreSQL').split(',')[0];
      return {
        ok: true,
        latencyMs,
        version,
        isNeon,
        maskedUrl,
        message: `${isNeon ? 'Neon PostgreSQL' : 'PostgreSQL'} connected (${latencyMs}ms) · db=${row?.db || 'neondb'} · ${version}`,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - t0,
        isNeon,
        maskedUrl,
        message: err instanceof Error ? `Connection failed: ${err.message}` : 'Connection failed',
      };
    } finally {
      await testPool.end().catch(() => {});
    }
  }

  public async syncPostgresDirection(direction: 'push' | 'pull'): Promise<{
    ok: boolean;
    message: string;
    status: DatabaseStatusInfo;
  }> {
    if (!this.pgPool || !this.pgConnected) {
      return {
        ok: false,
        message: 'Connect a remote PostgreSQL or Neon URI first before syncing.',
        status: this.getStatus(),
      };
    }
    const t0 = Date.now();
    try {
      await this.ensurePostgresSchema(this.pgPool);
      if (direction === 'pull') {
        const relState = await this.readPostgresRelationalState(this.pgPool);
        if (!relState.hasData) {
          return {
            ok: false,
            message: 'No existing Tizi snapshot found in Neon yet. Click "Push Local → Neon" to initialize it.',
            status: this.getStatus(),
          };
        }
        const recoveredUsersCount = relState.snapshot.users?.length || 0;
        const recoveredEventsCount = relState.snapshot.events?.length || 0;
        // Preserve any still-valid active local session tokens whose users exist in recovered set
        const recoveredUserIds = new Set((relState.snapshot.users || []).map((u) => u.userId));
        const localValidSessions = this.state.sessions.filter((s) => recoveredUserIds.has(s.userId));
        this.applyRemoteSnapshot(relState.snapshot, relState.updatedAt, {
          replaceEvents: true,
          mergeState: false,
        });
        if (localValidSessions.length > 0) {
          this.state.sessions = this.mergeRecordsByKey(
            this.state.sessions,
            localValidSessions,
            (s) => s.token
          );
        }
        this.syncAllSync();
        if (relState.missingFromSnapshot || localValidSessions.length > 0) {
          await this.syncExternalSqlAsync().catch(() => {});
        }
        this.postgresLatencyMs = Math.max(1, Date.now() - t0);
        return {
          ok: true,
          message: `Pulled snapshot from ${isNeonConnectionString(this.postgresUrl) ? 'Neon' : 'PostgreSQL'} (${this.postgresLatencyMs}ms): ${recoveredUsersCount} users, ${this.state.rooms.length} channels, ${recoveredEventsCount} messages.`,
          status: this.getStatus(),
        };
      }

      await this.syncExternalSqlAsync();
      this.postgresLatencyMs = Math.max(1, Date.now() - t0);
      return {
        ok: true,
        message: `Pushed all tables & snapshot to ${isNeonConnectionString(this.postgresUrl) ? 'Neon' : 'PostgreSQL'} (${this.postgresLatencyMs}ms).`,
        status: this.getStatus(),
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? `Sync failed: ${err.message}` : 'PostgreSQL sync failed',
        status: this.getStatus(),
      };
    }
  }

  public async connectPostgres(
    url: string,
    options?: { hydrateFirst?: boolean }
  ): Promise<{ ok: boolean; message: string }> {
    const cleanUrl = normalizePostgresConnectionString(url || resolveEnvPostgresUrl());
    if (
      !cleanUrl ||
      cleanUrl.startsWith('postgres://local-embedded') ||
      cleanUrl.startsWith('postgresql://local-embedded')
    ) {
      if (!SqliteDatabaseSync) {
        this.pgConnected = false;
        return {
          ok: false,
          message:
            'Embedded SQLite driver unavailable in this runtime. Set DATABASE_URL (or POSTGRES_URL) to a Neon / PostgreSQL URI.',
        };
      }
      try {
        if (this.pgPool) {
          await this.pgPool.end().catch(() => {});
          this.pgPool = null;
        }
        if (!this.pgEmbeddedDb) {
          this.pgEmbeddedDb = new SqliteDatabaseSync(this.pgEmbeddedPath);
        }
        this.syncToSqliteInstance(this.pgEmbeddedDb);
        this.postgresUrl = cleanUrl || 'postgresql://local-embedded:5432/tizi_pg';
        this.pgConnected = true;
        this.postgresLatencyMs = 1;
        this.postgresVersion = 'Local Embedded PostgreSQL Mirror';
        this.activeDriver = 'postgres';
        this.syncAllSync();
        return {
          ok: true,
          message: `Connected to Local Embedded PostgreSQL Engine (${this.pgEmbeddedPath}) and synced all relational tables.`,
        };
      } catch (err) {
        this.pgConnected = false;
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Failed to initialize PostgreSQL engine',
        };
      }
    }

    const isNeon = isNeonConnectionString(cleanUrl);
    const t0 = Date.now();
    const pool = this.createPgPool(cleanUrl);
    try {
      const verRes = await pool.query('SELECT version() AS ver');
      const rawVer = String((verRes.rows?.[0] as { ver?: string } | undefined)?.ver || 'PostgreSQL');
      this.postgresVersion = rawVer.split(',')[0];
      await this.ensurePostgresSchema(pool);
      this.postgresLatencyMs = Math.max(1, Date.now() - t0);

      if (this.pgPool) {
        await this.pgPool.end().catch(() => {});
      }
      this.pgPool = pool;
      this.postgresUrl = cleanUrl;
      this.pgConnected = true;
      this.activeDriver = 'postgres';
      this.state.activeDriver = 'postgres';
      this.state.postgresUrl = cleanUrl;

      let hydratedFromRemote = false;
      let shouldPushMergedBack = false;
      if (options?.hydrateFirst !== false) {
        try {
          const relState = await this.readPostgresRelationalState(pool);
          if (relState.hasData) {
            const localHadExtra =
              this.state.users.some(
                (lu) => !(relState.snapshot.users || []).some((ru) => ru.userId === lu.userId)
              ) ||
              this.state.sessions.some(
                (ls) => !(relState.snapshot.sessions || []).some((rs) => rs.token === ls.token)
              ) ||
              this.state.events.some(
                (le) => !(relState.snapshot.events || []).some((re) => re.eventId === le.eventId)
              );

            this.applyRemoteSnapshot(relState.snapshot, relState.updatedAt, {
              replaceEvents: false,
              mergeState: true,
            });
            hydratedFromRemote = true;
            shouldPushMergedBack = localHadExtra || relState.missingFromSnapshot;
          }
        } catch {}
      }

      if (!hydratedFromRemote || shouldPushMergedBack) {
        await this.syncExternalSqlAsync();
      }
      this.syncAllSync();
      return {
        ok: true,
        message: `Connected to ${isNeon ? 'Neon Serverless PostgreSQL' : 'External PostgreSQL'} (${this.postgresLatencyMs}ms) — ${this.state.users.length} users, ${this.state.rooms.length} channels, ${this.state.events.length} messages synced across all 11 tables.`,
      };
    } catch (err) {
      await pool.end().catch(() => {});
      this.pgConnected = false;
      this.pgPool = null;
      return {
        ok: false,
        message:
          err instanceof Error
            ? `${isNeon ? 'Neon' : 'PostgreSQL'} connection failed: ${err.message}`
            : 'PostgreSQL connection failed',
      };
    }
  }

  public async connectMysql(
    url: string,
    options?: { hydrateFirst?: boolean }
  ): Promise<{ ok: boolean; message: string }> {
    const cleanUrl = (url || process.env.MYSQL_URL || '').trim();
    if (!cleanUrl || cleanUrl.startsWith('mysql://local-embedded')) {
      if (!SqliteDatabaseSync) {
        this.mysqlConnected = false;
        return {
          ok: false,
          message: 'Embedded SQLite driver unavailable in this runtime. Set MYSQL_URL to an external MySQL URI.',
        };
      }
      try {
        if (!this.mysqlEmbeddedDb) {
          this.mysqlEmbeddedDb = new SqliteDatabaseSync(this.mysqlEmbeddedPath);
        }
        this.syncToSqliteInstance(this.mysqlEmbeddedDb);
        this.mysqlUrl = cleanUrl || 'mysql://local-embedded:3306/tizi_mysql';
        this.mysqlConnected = true;
        this.activeDriver = 'mysql';
        this.syncAllSync();
        return {
          ok: true,
          message: `Connected to Local Embedded MySQL Engine (${this.mysqlEmbeddedPath}) and synced all relational tables.`,
        };
      } catch (err) {
        this.mysqlConnected = false;
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Failed to initialize MySQL engine',
        };
      }
    }
    try {
      if (this.mysqlPool) {
        await this.mysqlPool.end().catch(() => {});
      }
      const pool = mysql.createPool(cleanUrl);
      await pool.execute(`
        CREATE TABLE IF NOT EXISTS tizi_snapshots (
          id VARCHAR(64) PRIMARY KEY,
          updated_at BIGINT NOT NULL,
          payload_json LONGTEXT NOT NULL
        );
      `);
      await pool.execute(`
        CREATE TABLE IF NOT EXISTS users (
          user_id VARCHAR(128) PRIMARY KEY,
          username VARCHAR(128) NOT NULL,
          display_name VARCHAR(128) NOT NULL,
          power_level INT NOT NULL,
          banned INT NOT NULL DEFAULT 0,
          created_at BIGINT NOT NULL,
          payload_json LONGTEXT NOT NULL
        );
      `);
      this.mysqlPool = pool;
      this.mysqlUrl = cleanUrl;
      this.mysqlConnected = true;
      this.activeDriver = 'mysql';

      let hydratedFromRemote = false;
      if (options?.hydrateFirst) {
        try {
          const [rows] = await pool.query(
            `SELECT updated_at, payload_json FROM tizi_snapshots WHERE id = 'primary' LIMIT 1`
          );
          const row = Array.isArray(rows)
            ? (rows[0] as { updated_at?: string | number; payload_json?: string } | undefined)
            : undefined;
          if (row?.payload_json) {
            const parsed = JSON.parse(row.payload_json) as Partial<TiziDatabaseSnapshot>;
            const remoteHasData =
              (Array.isArray(parsed.users) && parsed.users.length > 0) ||
              (Array.isArray(parsed.sessions) && parsed.sessions.length > 0) ||
              (Array.isArray(parsed.spaces) && parsed.spaces.length > 0) ||
              (Array.isArray(parsed.rooms) && parsed.rooms.length > 0) ||
              (Array.isArray(parsed.events) && parsed.events.length > 0);
            const remoteTs = Number(row.updated_at || 0);
            if (
              remoteHasData &&
              (this.state.users.length === 0 || remoteTs > this.remoteSyncedAt)
            ) {
              this.applyRemoteSnapshot(parsed, remoteTs || Date.now(), { replaceEvents: false });
              hydratedFromRemote = true;
            }
          }
        } catch {}
      }

      if (!hydratedFromRemote) {
        await this.syncExternalSqlAsync();
      }
      this.syncAllSync();
      return {
        ok: true,
        message: 'Connected to External MySQL Pool and synced relational tables (users, tizi_snapshots).',
      };
    } catch (err) {
      if (!SqliteDatabaseSync) {
        this.mysqlConnected = false;
        return {
          ok: false,
          message: err instanceof Error ? `MySQL connection failed: ${err.message}` : 'MySQL connection failed',
        };
      }
      try {
        if (!this.mysqlEmbeddedDb) {
          this.mysqlEmbeddedDb = new SqliteDatabaseSync(this.mysqlEmbeddedPath);
        }
        this.syncToSqliteInstance(this.mysqlEmbeddedDb);
        this.mysqlUrl = cleanUrl;
        this.mysqlConnected = true;
        this.activeDriver = 'mysql';
        this.syncAllSync();
        return {
          ok: true,
          message: `Remote MySQL host unreachable (${err instanceof Error ? err.message : 'timeout'}); provisioned Local Embedded MySQL Engine at ${this.mysqlEmbeddedPath} and migrated all tables.`,
        };
      } catch {
        this.mysqlConnected = false;
        return {
          ok: false,
          message: err instanceof Error ? `MySQL connection failed: ${err.message}` : 'MySQL connection failed',
        };
      }
    }
  }

  public setDriver(driver: DatabaseDriverType) {
    this.activeDriver = driver;
    this.state.activeDriver = driver;
    if (driver === 'postgres' && !this.pgConnected && SqliteDatabaseSync) {
      try {
        if (!this.pgEmbeddedDb) {
          this.pgEmbeddedDb = new SqliteDatabaseSync(this.pgEmbeddedPath);
        }
        this.syncToSqliteInstance(this.pgEmbeddedDb);
        if (!this.postgresUrl) {
          this.postgresUrl = 'postgresql://local-embedded:5432/tizi_pg';
        }
        this.pgConnected = true;
      } catch {}
    } else if (driver === 'mysql' && !this.mysqlConnected && SqliteDatabaseSync) {
      try {
        if (!this.mysqlEmbeddedDb) {
          this.mysqlEmbeddedDb = new SqliteDatabaseSync(this.mysqlEmbeddedPath);
        }
        this.syncToSqliteInstance(this.mysqlEmbeddedDb);
        if (!this.mysqlUrl) {
          this.mysqlUrl = 'mysql://local-embedded:3306/tizi_mysql';
        }
        this.mysqlConnected = true;
      } catch {}
    }
    this.syncAllSync();
  }

  public async migrateDatabaseEngine(params: {
    sourceDriver: DatabaseDriverType;
    targetDriver: DatabaseDriverType;
    postgresUrl?: string;
    mysqlUrl?: string;
    actorUserId?: string;
    switchActiveToTarget?: boolean;
  }): Promise<{ ok: boolean; receipt: DatabaseMigrationReceipt; status: DatabaseStatusInfo; message: string }> {
    const startedAt = Date.now();
    const prevDriver = this.activeDriver;
    const { sourceDriver, targetDriver } = params;

    // 1. Ensure target engine is connected and initialized
    let engineOk = true;
    let engineMessage = '';
    if (targetDriver === 'postgres') {
      const targetPgUrl =
        params.postgresUrl || this.postgresUrl || resolveEnvPostgresUrl() || 'postgresql://local-embedded:5432/tizi_pg';
      const res = await this.connectPostgres(targetPgUrl, { hydrateFirst: true });
      engineOk = res.ok;
      engineMessage = res.message;
    } else if (targetDriver === 'mysql') {
      const res = await this.connectMysql(
        params.mysqlUrl || this.mysqlUrl || 'mysql://local-embedded:3306/tizi_mysql',
        { hydrateFirst: true }
      );
      engineOk = res.ok;
      engineMessage = res.message;
    } else if (targetDriver === 'sqlite') {
      if (!this.sqliteDb) {
        this.initSqlite();
      }
      this.activeDriver = 'sqlite';
      engineMessage = `Switched active primary storage to SQLite WAL (${this.sqlitePath}).`;
    } else if (targetDriver === 'json') {
      this.activeDriver = 'json';
      engineMessage = `Switched active primary storage to JSON Document Engine (${this.jsonPath}).`;
    }

    const rowsMigrated: Record<string, number> = {
      users: this.state.users.length,
      sessions: this.state.sessions.length,
      spaces: this.state.spaces.length,
      rooms: this.state.rooms.length,
      events: this.state.events.length,
      roles: this.state.roles.length,
      stickers: this.state.stickers.length,
      gifs: this.state.gifs.length,
      audit_logs: this.state.verificationLogs.length,
      join_requests: this.state.joinRequests.length,
    };

    const canonicalPayload = JSON.stringify({
      users: this.state.users.map((u) => u.userId),
      spaces: this.state.spaces.map((s) => s.spaceId),
      rooms: this.state.rooms.map((r) => r.roomId),
      eventsCount: this.state.events.length,
      rolesCount: this.state.roles.length,
    });
    const checksumSha256 = crypto.createHash('sha256').update(canonicalPayload).digest('hex');

    if (!engineOk) {
      this.activeDriver = prevDriver;
      this.state.activeDriver = prevDriver;
      const completedAt = Date.now();
      const failedReceipt: DatabaseMigrationReceipt = {
        migrationId: `mig_${crypto.randomBytes(4).toString('hex')}`,
        sourceDriver,
        targetDriver,
        startedAt,
        completedAt,
        durationMs: Math.max(1, completedAt - startedAt),
        rowsMigrated,
        checksumSha256,
        status: 'failed',
        details: engineMessage,
      };
      return {
        ok: false,
        receipt: failedReceipt,
        status: this.getStatus(),
        message: engineMessage,
      };
    }

    const completedAt = Date.now();
    const receipt: DatabaseMigrationReceipt = {
      migrationId: `mig_${crypto.randomBytes(4).toString('hex')}`,
      sourceDriver,
      targetDriver,
      startedAt,
      completedAt,
      durationMs: Math.max(1, completedAt - startedAt),
      rowsMigrated,
      checksumSha256,
      status: 'success',
      details: `Migrated all tables from ${sourceDriver.toUpperCase()} to ${targetDriver.toUpperCase()}. ${engineMessage}`,
    };

    const finalDriver =
      params.switchActiveToTarget === false ? prevDriver : targetDriver;
    this.activeDriver = finalDriver;
    this.state.activeDriver = finalDriver;
    this.state.lastMigration = receipt;

    this.addAuditLog({
      actorUserId: params.actorUserId || '@admin:tizi.local',
      peerUserId: '@database:tizi.local',
      peerDeviceId: targetDriver.toUpperCase(),
      method: 'db-engine',
      status: 'verified',
      details: `Full database migration ${sourceDriver.toUpperCase()} -> ${targetDriver.toUpperCase()} completed (SHA-256: ${checksumSha256.slice(0, 12)})`,
    });

    this.syncAllSync();
    await this.syncExternalSqlAsync().catch(() => {});

    return {
      ok: true,
      receipt,
      status: this.getStatus(),
      message: receipt.details,
    };
  }

  public importDatabaseSnapshot(
    rawSnapshot: Partial<TiziDatabaseSnapshot>,
    targetDriver?: DatabaseDriverType,
    actorUserId?: string
  ): { ok: boolean; status: DatabaseStatusInfo; message: string } {
    if (Array.isArray(rawSnapshot.users) && rawSnapshot.users.length > 0) {
      this.state.users = rawSnapshot.users;
    }
    if (Array.isArray(rawSnapshot.spaces) && rawSnapshot.spaces.length > 0) {
      this.state.spaces = rawSnapshot.spaces;
    }
    if (Array.isArray(rawSnapshot.rooms) && rawSnapshot.rooms.length > 0) {
      this.state.rooms = rawSnapshot.rooms;
    }
    if (Array.isArray(rawSnapshot.roles) && rawSnapshot.roles.length > 0) {
      this.state.roles = rawSnapshot.roles;
    }
    if (Array.isArray(rawSnapshot.events)) {
      this.state.events = rawSnapshot.events;
    }
    if (Array.isArray(rawSnapshot.stickers)) {
      this.state.stickers = rawSnapshot.stickers;
    }
    if (Array.isArray(rawSnapshot.gifs)) {
      this.state.gifs = rawSnapshot.gifs;
    }
    if (Array.isArray(rawSnapshot.joinRequests)) {
      this.state.joinRequests = rawSnapshot.joinRequests;
    }
    if (rawSnapshot.securityPolicy) {
      this.state.securityPolicy = {
        ...DEFAULT_SECURITY_POLICY,
        ...rawSnapshot.securityPolicy,
      };
    }
    if (targetDriver) {
      this.activeDriver = targetDriver;
      this.state.activeDriver = targetDriver;
    }
    this.ensureDefaultWorkspaceStructure();
    this.addAuditLog({
      actorUserId: actorUserId || '@admin:tizi.local',
      peerUserId: '@database:tizi.local',
      peerDeviceId: this.activeDriver.toUpperCase(),
      method: 'db-engine',
      status: 'verified',
      details: `Restored database snapshot into ${this.activeDriver.toUpperCase()} (${this.state.users.length} users, ${this.state.rooms.length} rooms, ${this.state.events.length} events)`,
    });
    this.syncAllSync();
    return {
      ok: true,
      status: this.getStatus(),
      message: `Imported snapshot into ${this.activeDriver.toUpperCase()} (${this.state.users.length} users, ${this.state.rooms.length} channels, ${this.state.events.length} messages).`,
    };
  }

  public executeSqlQuery(
    sql: string,
    targetDb?: SqliteDatabaseLike | null
  ): { columns: string[]; rows: Record<string, unknown>[]; error?: string } {
    const dbConn =
      targetDb ||
      (this.activeDriver === 'postgres' && this.pgEmbeddedDb
        ? this.pgEmbeddedDb
        : this.activeDriver === 'mysql' && this.mysqlEmbeddedDb
        ? this.mysqlEmbeddedDb
        : this.sqliteDb);
    if (!dbConn) {
      return { columns: [], rows: [], error: 'Relational SQLite engine not available' };
    }
    const trimmed = sql.trim();
    // Security guard: block dangerous filesystem/extension attachment statements
    if (/\b(ATTACH\s+DATABASE|DETACH\s+DATABASE|LOAD_EXTENSION|COPY\s+.*\s+TO\s+PROGRAM)\b/i.test(trimmed)) {
      return {
        columns: [],
        rows: [],
        error: 'Security Policy Violation: Filesystem/extension SQL statements are blocked.',
      };
    }
    try {
      // Support PostgreSQL / MySQL dialect inspection & system queries seamlessly
      if (/^(\\dt|SHOW\s+TABLES)/i.test(trimmed)) {
        const stmt = dbConn.prepare(
          "SELECT name AS table_name, type FROM sqlite_master WHERE type='table' ORDER BY name ASC;"
        );
        const rows = stmt.all() as Record<string, unknown>[];
        return { columns: ['table_name', 'type'], rows };
      }
      if (/pg_catalog\.pg_tables|pg_tables|information_schema\.tables/i.test(trimmed)) {
        const stmt = dbConn.prepare(
          "SELECT 'public' AS schemaname, 'public' AS table_schema, name AS tablename, name AS table_name, 'tizi' AS tableowner, 'BASE TABLE' AS table_type FROM sqlite_master WHERE type='table' ORDER BY name ASC;"
        );
        const rows = stmt.all() as Record<string, unknown>[];
        return {
          columns: ['schemaname', 'table_schema', 'tablename', 'table_name', 'tableowner', 'table_type'],
          rows,
        };
      }
      if (/^SELECT\s+version\(\)/i.test(trimmed)) {
        let sqliteVer = '3.x';
        try {
          const verRow = dbConn.prepare('SELECT sqlite_version() AS v').get() as
            | { v?: string }
            | undefined;
          if (verRow?.v) sqliteVer = verRow.v;
        } catch {}
        return {
          columns: ['version'],
          rows: [
            {
              version:
                this.activeDriver === 'postgres'
                  ? `SQLite ${sqliteVer} (Local Embedded Mirror — connect a Neon/PostgreSQL URI for live PostgreSQL)`
                  : this.activeDriver === 'mysql'
                  ? `SQLite ${sqliteVer} (Local Embedded Mirror — connect a MySQL URI for live MySQL)`
                  : `SQLite ${sqliteVer} (WAL Relational Engine)`,
            },
          ],
        };
      }
      if (/^SELECT\s+(current_database\(\)|current_user|now\(\))/i.test(trimmed)) {
        return {
          columns: ['current_database', 'current_user', 'now'],
          rows: [
            {
              current_database: this.activeDriver === 'postgres' ? 'tizi_pg' : 'tizi_db',
              current_user: 'tizi_admin',
              now: new Date().toISOString(),
            },
          ],
        };
      }

      // Normalize common PostgreSQL casts/operators (::text, ::int, ILIKE, NOW()) for embedded execution
      const normalizedSql = trimmed
        .replace(/::(text|varchar|int|integer|bigint|jsonb|json)\b/gi, '')
        .replace(/\bILIKE\b/gi, 'LIKE')
        .replace(/\bNOW\(\)/gi, "datetime('now')");

      if (/^(SELECT|PRAGMA|EXPLAIN|WITH)/i.test(normalizedSql)) {
        const stmt = dbConn.prepare(normalizedSql);
        const rows = stmt.all() as Record<string, unknown>[];
        const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
        return { columns, rows };
      }
      const stmt = dbConn.prepare(normalizedSql);
      const res = stmt.run();
      return {
        columns: ['changes', 'lastInsertRowid'],
        rows: [{ changes: Number(res.changes), lastInsertRowid: Number(res.lastInsertRowid) }],
      };
    } catch (err) {
      return {
        columns: [],
        rows: [],
        error: err instanceof Error ? err.message : 'SQL execution error',
      };
    }
  }

  public async executeSqlQueryAsync(
    sql: string
  ): Promise<{ columns: string[]; rows: Record<string, unknown>[]; engine: string; error?: string }> {
    const trimmed = sql.trim();
    if (/\b(ATTACH\s+DATABASE|DETACH\s+DATABASE|LOAD_EXTENSION|COPY\s+.*\s+TO\s+PROGRAM)\b/i.test(trimmed)) {
      return {
        columns: [],
        rows: [],
        engine: this.activeDriver.toUpperCase(),
        error: 'Security Policy Violation: Filesystem/extension SQL statements are blocked.',
      };
    }
    if (this.activeDriver === 'postgres') {
      if (this.pgPool && this.pgConnected && !this.postgresUrl.includes('local-embedded')) {
        const isNeon = isNeonConnectionString(this.postgresUrl);
        const engineLabel = isNeon ? 'Neon PostgreSQL (Pool)' : 'PostgreSQL (Pool)';
        try {
          let pgSql = trimmed;
          if (/^(\\dt|SHOW\s+TABLES)/i.test(trimmed) || /FROM\s+sqlite_master/i.test(trimmed)) {
            pgSql = `SELECT table_name AS name, table_type AS type FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name ASC;`;
          }
          const res = await this.pgPool.query(pgSql);
          const rows = (res.rows || []) as Record<string, unknown>[];
          const columns =
            res.fields && res.fields.length > 0
              ? res.fields.map((f) => f.name)
              : rows.length > 0
              ? Object.keys(rows[0])
              : ['rowCount'];
          return {
            columns,
            rows: rows.length > 0 ? rows : [{ rowCount: res.rowCount ?? 0 }],
            engine: engineLabel,
          };
        } catch (err) {
          return {
            columns: [],
            rows: [],
            engine: engineLabel,
            error: err instanceof Error ? err.message : 'PostgreSQL query execution error',
          };
        }
      }
      if (this.pgEmbeddedDb) {
        const pgRes = this.executeSqlQuery(sql, this.pgEmbeddedDb);
        return { ...pgRes, engine: 'PostgreSQL (Embedded Engine)' };
      }
    }
    if (this.activeDriver === 'mysql') {
      if (this.mysqlPool && this.mysqlConnected && !this.mysqlUrl.includes('local-embedded')) {
        try {
          const [result] = await this.mysqlPool.query(trimmed);
          if (Array.isArray(result)) {
            const rows = result as Record<string, unknown>[];
            const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
            return { columns, rows, engine: 'MySQL (Pool)' };
          }
          return {
            columns: ['affectedRows'],
            rows: [{ affectedRows: (result as { affectedRows?: number }).affectedRows ?? 0 }],
            engine: 'MySQL (Pool)',
          };
        } catch (err) {
          return {
            columns: [],
            rows: [],
            engine: 'MySQL (Pool)',
            error: err instanceof Error ? err.message : 'MySQL query execution error',
          };
        }
      }
      if (this.mysqlEmbeddedDb) {
        const myRes = this.executeSqlQuery(sql, this.mysqlEmbeddedDb);
        return { ...myRes, engine: 'MySQL (Embedded Engine)' };
      }
    }
    const sqliteResult = this.executeSqlQuery(sql, this.sqliteDb);
    return {
      ...sqliteResult,
      engine: this.activeDriver === 'json' ? 'JSON Store (SQL Mirror)' : 'SQLite WAL',
    };
  }

  public getStatus(): DatabaseStatusInfo {
    let storageBytes = 0;
    let sqliteSizeBytes = 0;
    let jsonSizeBytes = 0;
    try {
      if (fs.existsSync(this.sqlitePath)) {
        sqliteSizeBytes = fs.statSync(this.sqlitePath).size;
      }
      if (fs.existsSync(this.jsonPath)) {
        jsonSizeBytes = fs.statSync(this.jsonPath).size;
      }
      for (const p of [this.sqlitePath, this.jsonPath, this.pgEmbeddedPath, this.mysqlEmbeddedPath]) {
        if (fs.existsSync(p)) {
          storageBytes += fs.statSync(p).size;
        }
      }
    } catch {}

    const pgMasked = maskUrl(this.postgresUrl) || 'postgresql://tizi_admin:****@127.0.0.1:5432/tizi_db';
    const myMasked = maskUrl(this.mysqlUrl) || 'mysql://tizi_admin:****@127.0.0.1:3306/tizi_db';
    const isNeon = isNeonConnectionString(this.postgresUrl);

    const postgresMode: 'remote-pool' | 'embedded-local' | 'disconnected' =
      this.pgPool && this.pgConnected
        ? 'remote-pool'
        : this.pgEmbeddedDb
          ? 'embedded-local'
          : 'disconnected';

    const mysqlMode: 'remote-pool' | 'embedded-local' | 'disconnected' =
      this.mysqlPool && this.mysqlConnected
        ? 'remote-pool'
        : this.mysqlEmbeddedDb
          ? 'embedded-local'
          : 'disconnected';

    const postgresTarget =
      this.pgPool && this.pgConnected
        ? `${pgMasked} (${isNeon ? 'Neon Serverless' : 'Live pg.Pool'})`
        : this.pgEmbeddedDb
          ? `${pgMasked} -> ${this.pgEmbeddedPath} (Local Embedded Engine)`
          : 'Not connected';

    const mysqlTarget =
      this.mysqlPool && this.mysqlConnected
        ? `${myMasked} (Live mysql2 Pool)`
        : this.mysqlEmbeddedDb
          ? `${myMasked} -> ${this.mysqlEmbeddedPath} (Local Embedded Engine)`
          : 'Not connected';

    return {
      activeDriver: this.activeDriver,
      sqlitePath: this.sqlitePath,
      jsonPath: this.jsonPath,
      postgresUrlMasked: pgMasked,
      mysqlUrlMasked: myMasked,
      postgresTarget,
      postgresMode,
      mysqlTarget,
      mysqlMode,
      isNeon,
      isServerless: this.isServerless,
      postgresEnvConfigured: Boolean(resolveEnvPostgresUrl()),
      ephemeralWarning:
        this.isServerless && !resolveEnvPostgresUrl() && !(Boolean(this.pgPool) && this.pgConnected),
      postgresLatencyMs: this.postgresLatencyMs,
      postgresVersion: this.postgresVersion,
      sqliteSizeBytes,
      jsonSizeBytes,
      postgresConnected: (Boolean(this.pgPool) && this.pgConnected) || Boolean(this.pgEmbeddedDb),
      mysqlConnected: (Boolean(this.mysqlPool) && this.mysqlConnected) || Boolean(this.mysqlEmbeddedDb),
      sqliteConnected: Boolean(this.sqliteDb),
      jsonConnected: fs.existsSync(this.jsonPath),
      lastSyncAt: this.lastSyncAt,
      engineVersion: `Node ${process.version} · Active: ${this.activeDriver.toUpperCase()}`,
      storageBytes,
      lastMigration: this.state.lastMigration,
      tableCounts: {
        users: this.state.users.length,
        sessions: this.state.sessions.length,
        spaces: this.state.spaces.length,
        rooms: this.state.rooms.length,
        events: this.state.events.length,
        roles: this.state.roles.length,
        stickers: this.state.stickers.length,
        audit_logs: this.state.verificationLogs.length,
        join_requests: this.state.joinRequests.length,
      },
    };
  }

  // --- Auth & Users ---
  public sanitizeUser(u: StoredUserRecord): UserProfile {
    const { passwordHash: _h, passwordSalt: _s, ...profile } = u;
    const now = Date.now();
    const lastSeen = typeof u.lastSeenAt === 'number' ? u.lastSeenAt : undefined;
    let derivedPresence: PresenceState = u.presence;
    if (lastSeen && u.presence !== 'offline' && u.presence !== 'dnd') {
      const idleMs = now - lastSeen;
      if (idleMs > 5 * 60 * 1000) {
        derivedPresence = 'offline';
      } else if (idleMs > 2 * 60 * 1000 && u.presence === 'online') {
        derivedPresence = 'away';
      }
    }
    return {
      ...profile,
      presence: derivedPresence,
      lastSeenAt: lastSeen || u.createdAt,
    };
  }

  public touchUserActivity(userId: string, presence?: PresenceState): UserProfile | null {
    const u = this.state.users.find((item) => item.userId === userId);
    if (!u) return null;
    u.lastSeenAt = Date.now();
    if (presence) {
      u.presence = presence;
    } else if (u.presence === 'offline') {
      u.presence = 'online';
    }
    this.syncSessionMutation({ user: u });
    return this.sanitizeUser(u);
  }

  public getPublicUsers(): UserProfile[] {
    return this.state.users.map((u) => this.sanitizeUser(u));
  }

  public getUserByToken(token?: string): UserProfile | null {
    if (!token) return null;
    const now = Date.now();
    const hashed = hashSessionToken(token);
    const sess = this.state.sessions.find((s) => s.token === hashed || s.token === token);
    if (!sess) return null;
    if (sess.expiresAt && sess.expiresAt < now) {
      this.state.sessions = this.state.sessions.filter(
        (s) => s.token !== hashed && s.token !== token
      );
      this.syncSessionMutation({ sessionOp: 'delete', token: hashed });
      return null;
    }
    if (sess.token !== hashed) {
      // Transparently upgrade legacy unhashed session record to SHA-512 hashed token at rest
      sess.token = hashed;
      this.syncSessionMutation({ sessionOp: 'replace-all' });
    }
    const user = this.state.users.find((u) => u.userId === sess.userId);
    if (!user || user.banned) return null;
    return this.sanitizeUser(user);
  }

  public revokeAllSessionsForUser(userId: string, keepToken?: string): number {
    const before = this.state.sessions.length;
    const keepHashed = keepToken ? hashSessionToken(keepToken) : undefined;
    this.state.sessions = this.state.sessions.filter(
      (s) =>
        s.userId !== userId ||
        Boolean(keepToken && (s.token === keepHashed || s.token === keepToken))
    );
    this.syncSessionMutation({ sessionOp: 'replace-all' });
    return before - this.state.sessions.length;
  }

  public getSecurityPolicy(includeSecret = false): ServerSecurityPolicy {
    const pol = this.state.securityPolicy || DEFAULT_SECURITY_POLICY;
    return {
      requireRegistrationKey: Boolean(pol.requireRegistrationKey),
      registrationKeyHint: pol.registrationKeyHint || DEFAULT_SECURITY_POLICY.registrationKeyHint,
      registrationKeyConfigured: Boolean(pol.registrationKeyValue && pol.registrationKeyValue.trim()),
      registrationKeyValue: includeSecret ? pol.registrationKeyValue : undefined,
      requireJoinApproval: Boolean(pol.requireJoinApproval),
      autoJoinDefaultRooms: Boolean(pol.autoJoinDefaultRooms),
      strictRoomIsolation: pol.strictRoomIsolation !== false,
      rateLimitPerMinute: pol.rateLimitPerMinute || 90,
      sessionTtlHours: pol.sessionTtlHours || 168,
      updatedAt: pol.updatedAt || Date.now(),
    };
  }

  public updateSecurityPolicy(
    patch: Partial<ServerSecurityPolicy>,
    actorUserId?: string
  ): ServerSecurityPolicy {
    const cur = this.state.securityPolicy || { ...DEFAULT_SECURITY_POLICY };
    if (typeof patch.requireRegistrationKey === 'boolean') {
      cur.requireRegistrationKey = patch.requireRegistrationKey;
    }
    if (typeof patch.registrationKeyValue === 'string' && patch.registrationKeyValue.trim()) {
      cur.registrationKeyValue = patch.registrationKeyValue.trim();
      cur.registrationKeyConfigured = true;
    }
    if (typeof patch.registrationKeyHint === 'string') {
      cur.registrationKeyHint = patch.registrationKeyHint.trim();
    }
    if (typeof patch.requireJoinApproval === 'boolean') {
      cur.requireJoinApproval = patch.requireJoinApproval;
    }
    if (typeof patch.autoJoinDefaultRooms === 'boolean') {
      cur.autoJoinDefaultRooms = patch.autoJoinDefaultRooms;
    }
    if (typeof patch.strictRoomIsolation === 'boolean') {
      cur.strictRoomIsolation = patch.strictRoomIsolation;
    }
    if (typeof patch.rateLimitPerMinute === 'number' && patch.rateLimitPerMinute >= 10) {
      cur.rateLimitPerMinute = patch.rateLimitPerMinute;
    }
    if (typeof patch.sessionTtlHours === 'number' && patch.sessionTtlHours >= 1) {
      cur.sessionTtlHours = patch.sessionTtlHours;
    }
    cur.updatedAt = Date.now();
    this.state.securityPolicy = cur;

    this.addAuditLog({
      actorUserId: actorUserId || '@admin:tizi.local',
      peerUserId: '@security:tizi.local',
      peerDeviceId: 'SECURITY_GATE',
      method: 'security-gate',
      status: 'verified',
      details: `Updated security policy: regKey=${cur.requireRegistrationKey ? 'ON' : 'OFF'}, joinApproval=${cur.requireJoinApproval ? 'ON' : 'OFF'}, strictIsolation=${cur.strictRoomIsolation ? 'ON' : 'OFF'}`,
    });

    this.syncAllSync();
    return this.getSecurityPolicy(true);
  }

  public getJoinRequests(): JoinRequestItem[] {
    return this.state.joinRequests || [];
  }

  public createJoinRequest(params: {
    userId: string;
    targetType: 'server' | 'space' | 'room';
    targetId: string;
    message?: string;
  }): JoinRequestItem {
    const user = this.state.users.find((u) => u.userId === params.userId);
    if (!user) {
      throw new Error('User not found');
    }
    const existing = this.state.joinRequests.find(
      (r) =>
        r.userId === params.userId &&
        r.targetType === params.targetType &&
        r.targetId === params.targetId &&
        r.status === 'pending'
    );
    if (existing) return existing;

    let targetName = params.targetId;
    if (params.targetType === 'space' || params.targetType === 'server') {
      const sp = this.state.spaces.find((s) => s.spaceId === params.targetId) || this.state.spaces[0];
      if (sp) targetName = sp.name;
    } else if (params.targetType === 'room') {
      const rm = this.state.rooms.find((r) => r.roomId === params.targetId);
      if (rm) targetName = `#${rm.name}`;
    }

    const reqItem: JoinRequestItem = {
      requestId: `jreq_${crypto.randomBytes(5).toString('hex')}`,
      userId: user.userId,
      username: user.username,
      displayName: user.displayName,
      avatarColor: user.avatarColor,
      targetType: params.targetType,
      targetId: params.targetId,
      targetName,
      message: params.message?.trim() || `Requesting access to ${targetName}`,
      status: 'pending',
      createdAt: Date.now(),
    };

    this.state.joinRequests.unshift(reqItem);
    this.addAuditLog({
      actorUserId: user.userId,
      peerUserId: params.targetId,
      peerDeviceId: user.deviceId,
      method: 'security-gate',
      status: 'warning',
      details: `${user.displayName} (@${user.username}) requested to join ${targetName}`,
    });
    this.syncAllSync();
    return reqItem;
  }

  public resolveJoinRequest(params: {
    requestId: string;
    decision: 'approved' | 'rejected';
    adminUserId: string;
  }): JoinRequestItem | null {
    const reqItem = this.state.joinRequests.find((r) => r.requestId === params.requestId);
    if (!reqItem) return null;

    reqItem.status = params.decision;
    reqItem.resolvedAt = Date.now();
    reqItem.resolvedBy = params.adminUserId;

    const user = this.state.users.find((u) => u.userId === reqItem.userId);
    if (params.decision === 'approved') {
      if (user) {
        user.approvalStatus = 'approved';
      }
      if (reqItem.targetType === 'server' || reqItem.targetType === 'space') {
        const sp =
          this.state.spaces.find((s) => s.spaceId === reqItem.targetId) || this.state.spaces[0];
        if (sp) {
          if (!sp.memberIds.includes(reqItem.userId)) {
            sp.memberIds.push(reqItem.userId);
          }
          // Add to public rooms inside that space
          for (const rm of this.state.rooms) {
            if (
              rm.spaceId === sp.spaceId &&
              !rm.isDirect &&
              rm.joinRule === 'public' &&
              !rm.memberIds.includes(reqItem.userId)
            ) {
              rm.memberIds.push(reqItem.userId);
            }
          }
        }
      } else if (reqItem.targetType === 'room') {
        const rm = this.state.rooms.find((r) => r.roomId === reqItem.targetId);
        if (rm) {
          if (!rm.memberIds.includes(reqItem.userId)) {
            rm.memberIds.push(reqItem.userId);
          }
          if (rm.spaceId) {
            const sp = this.state.spaces.find((s) => s.spaceId === rm.spaceId);
            if (sp && !sp.memberIds.includes(reqItem.userId)) {
              sp.memberIds.push(reqItem.userId);
            }
          }
        }
      }
    } else if (params.decision === 'rejected') {
      if (user && reqItem.targetType === 'server') {
        user.approvalStatus = 'rejected';
      }
    }

    this.addAuditLog({
      actorUserId: params.adminUserId,
      peerUserId: reqItem.userId,
      peerDeviceId: 'SECURITY_GATE',
      method: 'security-gate',
      status: params.decision === 'approved' ? 'verified' : 'warning',
      details: `Admin ${params.decision.toUpperCase()} join request from @${reqItem.username} for ${reqItem.targetName}`,
    });

    this.syncAllSync();
    return reqItem;
  }

  public registerUser(params: {
    username: string;
    displayName?: string;
    password: string;
    avatarColor?: string;
    bio?: string;
    registrationKey?: string;
    joinReason?: string;
  }): { user: UserProfile; token: string } {
    const cleanUsername = params.username
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_.-]/g, '');
    if (!cleanUsername || cleanUsername.length < 2) {
      throw new Error('Username must be at least 2 alphanumeric characters');
    }
    if (!params.password || params.password.length < 4) {
      throw new Error('Password must be at least 4 characters');
    }

    const userId = `@${cleanUsername}:tizi.local`;
    if (this.state.users.some((u) => u.userId === userId || u.username === cleanUsername)) {
      throw new Error(`Username "${cleanUsername}" is already registered`);
    }

    const isFirstUser = this.state.users.length === 0;
    const pol = this.state.securityPolicy || DEFAULT_SECURITY_POLICY;

    // Enforce registration key gate for non-founder registrations when enabled
    if (!isFirstUser && pol.requireRegistrationKey && pol.registrationKeyValue) {
      const providedKey = (params.registrationKey || '').trim();
      if (!providedKey || !verifySecretTimingSafe(providedKey, pol.registrationKeyValue)) {
        this.addAuditLog({
          actorUserId: userId,
          peerUserId: '@security:tizi.local',
          peerDeviceId: 'REG_KEY_GATE',
          method: 'security-gate',
          status: 'warning',
          details: `Blocked registration attempt for @${cleanUsername}: invalid or missing registration key`,
        });
        throw new Error(
          'Invalid or missing Registration Key. Please enter the registration key set by the administrator.'
        );
      }
    }

    const powerLevel = isFirstUser ? 100 : 0;
    const roleIds = isFirstUser ? ['role_admin', 'role_member'] : ['role_member'];
    const approvalStatus: 'approved' | 'pending' | 'rejected' =
      isFirstUser || !pol.requireJoinApproval ? 'approved' : 'pending';

    const { hash, salt } = hashPassword(params.password);
    const deviceId = `TIZI_${cleanUsername.toUpperCase().slice(0, 6)}_${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;
    const fingerprint = formatKeyFingerprint(
      crypto.createHash('sha512').update(`${userId}|${deviceId}|${Date.now()}`).digest('hex')
    );

    const palette = ['#85E0BA', '#BDB6EC', '#F5C065', '#6EC8FA', '#F48FB1', '#A5D6A7'];
    const avatarColor =
      params.avatarColor || palette[this.state.users.length % palette.length];

    const newUser: StoredUserRecord = {
      userId,
      username: cleanUsername,
      displayName: (params.displayName || cleanUsername).trim(),
      avatarColor,
      bannerGradient: '',
      bio: params.bio || (isFirstUser ? 'Server Owner' : 'Member'),
      statusText: 'Online',
      presence: 'online',
      deviceId,
      fingerprint,
      verified: true,
      powerLevel,
      roleIds,
      banned: false,
      approvalStatus,
      lastSeenAt: Date.now(),
      createdAt: Date.now(),
      passwordHash: hash,
      passwordSalt: salt,
    };

    this.state.users.push(newUser);

    if (isFirstUser) {
      // Only the initial Founder/Admin owns and joins the initial server and channels
      for (const sp of this.state.spaces) {
        if (!sp.ownerId) sp.ownerId = userId;
        if (!sp.memberIds.includes(userId)) sp.memberIds.push(userId);
      }
      for (const rm of this.state.rooms) {
        if (!rm.isDirect && !rm.memberIds.includes(userId)) {
          rm.memberIds.push(userId);
        }
      }
    } else if (pol.requireJoinApproval) {
      // Create a pending join request for the administrator's Yes/No queue
      const primarySpace = this.state.spaces[0];
      this.createJoinRequest({
        userId,
        targetType: 'server',
        targetId: primarySpace?.spaceId || '!hq:tizi.local',
        message: params.joinReason || `New account @${cleanUsername} requesting server access`,
      });
    } else {
      // Approved user (requireJoinApproval is false): join primary server and public channels so Level 0 members can chat immediately
      const primarySpace = this.state.spaces[0];
      if (primarySpace && !primarySpace.memberIds.includes(userId)) {
        primarySpace.memberIds.push(userId);
      }
      for (const rm of this.state.rooms) {
        if (!rm.isDirect && rm.joinRule === 'public' && !rm.memberIds.includes(userId)) {
          rm.memberIds.push(userId);
        }
      }
    }

    const ttlMs = (pol.sessionTtlHours || 168) * 3600 * 1000;
    const token = generateSessionToken();
    this.state.sessions.push({
      token: hashSessionToken(token),
      userId,
      createdAt: Date.now(),
      expiresAt: Date.now() + ttlMs,
    });

    this.addAuditLog({
      actorUserId: userId,
      peerUserId: userId,
      peerDeviceId: deviceId,
      method: 'admin-action',
      status: approvalStatus === 'pending' ? 'warning' : 'verified',
      details: `Registered account ${userId} (${isFirstUser ? 'Instance Admin PL 100' : `Member PL 0 · Approval: ${approvalStatus}`}) with device ${deviceId}`,
    });

    this.syncAllSync();
    return { user: this.sanitizeUser(newUser), token };
  }

  public adminCreateUser(params: {
    username: string;
    displayName?: string;
    password?: string;
    powerLevel?: number;
    roleIds?: string[];
    actorUserId?: string;
  }): UserProfile {
    const cleanUsername = params.username
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_.-]/g, '');
    if (!cleanUsername || cleanUsername.length < 2) {
      throw new Error('Username must be at least 2 alphanumeric characters.');
    }
    const userId = `@${cleanUsername}:tizi.local`;
    if (
      this.state.users.some(
        (u) => u.username === cleanUsername || u.userId.toLowerCase() === userId
      )
    ) {
      throw new Error(`Account @${cleanUsername} already exists.`);
    }

    const rawPass = params.password && params.password.length >= 4 ? params.password : 'tizi1234';
    const { hash, salt } = hashPassword(rawPass);
    const deviceId = `TIZI_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const pl = typeof params.powerLevel === 'number' ? params.powerLevel : 0;
    const defaultRole = pl >= 100 ? 'role_admin' : pl >= 50 ? 'role_moderator' : 'role_member';
    const roleIds =
      Array.isArray(params.roleIds) && params.roleIds.length > 0
        ? params.roleIds
        : [defaultRole];
    const palette = ['#10b981', '#0ea5e9', '#6366f1', '#ec4899', '#f59e0b', '#14b8a6'];
    const avatarColor = palette[this.state.users.length % palette.length];

    const fingerprint = formatKeyFingerprint(
      crypto.createHash('sha512').update(`${userId}|${deviceId}|${Date.now()}`).digest('hex')
    );

    const newUser: StoredUserRecord = {
      userId,
      username: cleanUsername,
      displayName: params.displayName?.trim() || cleanUsername,
      avatarColor,
      bannerGradient: '',
      presence: 'online',
      statusText: pl >= 100 ? 'Server Administrator' : pl >= 50 ? 'Moderator' : 'Verified Member',
      bio: 'Provisioned via Admin Control Center',
      deviceId,
      fingerprint,
      verified: true,
      powerLevel: pl,
      roleIds,
      banned: false,
      approvalStatus: 'approved',
      createdAt: Date.now(),
      passwordHash: hash,
      passwordSalt: salt,
    };

    this.state.users.push(newUser);

    // Join admin-created user to primary space and public rooms so they can participate right away
    const primarySpace = this.state.spaces[0];
    if (primarySpace && !primarySpace.memberIds.includes(userId)) {
      primarySpace.memberIds.push(userId);
    }
    for (const room of this.state.rooms) {
      if (!room.isDirect && room.joinRule === 'public' && !room.memberIds.includes(userId)) {
        room.memberIds.push(userId);
      }
    }

    this.addAuditLog({
      actorUserId: params.actorUserId || '@admin:tizi.local',
      peerUserId: userId,
      peerDeviceId: deviceId,
      method: 'admin-action',
      status: 'verified',
      details: `Admin created account ${userId} (PL ${pl})`,
    });

    this.syncAllSync();
    return this.sanitizeUser(newUser);
  }

  public loginUser(params: { username: string; password: string; clientIp?: string }): {
    user: UserProfile;
    token: string;
  } {
    const raw = params.username.trim().toLowerCase();
    const clean = (raw.startsWith('@') ? raw.split(':')[0].slice(1) : raw).replace(
      /[^a-z0-9_.-]/g,
      ''
    );
    const lockKey = `${clean || 'unknown'}|${params.clientIp || 'local'}`;
    const now = Date.now();
    const lockState = this.failedLoginAttempts.get(lockKey);
    if (lockState && lockState.lockedUntil > now) {
      const waitSec = Math.max(1, Math.ceil((lockState.lockedUntil - now) / 1000));
      this.addAuditLog({
        actorUserId: clean ? `@${clean}:tizi.local` : '@unknown:tizi.local',
        peerUserId: '@security:tizi.local',
        peerDeviceId: 'BRUTE_FORCE_LOCK',
        method: 'security-gate',
        status: 'warning',
        details: `Blocked sign-in during cooldown for @${clean || 'unknown'} (${waitSec}s left)`,
      });
      throw new Error(
        `Too many failed sign-in attempts. Account temporarily locked for ${waitSec}s.`
      );
    }

    const user = this.state.users.find(
      (u) => u.username === clean || u.userId.toLowerCase() === raw
    );
    if (!user) {
      const nextCount = (lockState?.count || 0) + 1;
      const lockedUntil =
        nextCount >= 5 ? now + Math.min(15 * 60_000, 15_000 * Math.pow(2, nextCount - 5)) : 0;
      this.failedLoginAttempts.set(lockKey, { count: nextCount, lastAttemptAt: now, lockedUntil });
      throw new Error('Invalid username or password.');
    }
    if (user.banned) {
      throw new Error('This account has been suspended by an administrator.');
    }
    if (!verifyPassword(params.password, user.passwordSalt, user.passwordHash)) {
      const nextCount = (lockState?.count || 0) + 1;
      const lockedUntil =
        nextCount >= 5 ? now + Math.min(15 * 60_000, 15_000 * Math.pow(2, nextCount - 5)) : 0;
      this.failedLoginAttempts.set(lockKey, { count: nextCount, lastAttemptAt: now, lockedUntil });
      this.addAuditLog({
        actorUserId: user.userId,
        peerUserId: user.userId,
        peerDeviceId: user.deviceId,
        method: 'security-gate',
        status: 'warning',
        details: `Failed sign-in attempt #${nextCount} for @${user.username}${lockedUntil > now ? ' (lockout engaged)' : ''}`,
      });
      throw new Error(
        lockedUntil > now
          ? 'Too many failed sign-in attempts. Account temporarily locked.'
          : 'Invalid username or password.'
      );
    }

    this.failedLoginAttempts.delete(lockKey);
    // Transparently upgrade legacy PBKDF2 password hashes to scrypt N=32768 on successful sign-in
    if (!user.passwordHash.startsWith('scrypt$')) {
      const upgraded = hashPassword(params.password);
      user.passwordHash = upgraded.hash;
      user.passwordSalt = upgraded.salt;
    }

    user.presence = 'online';
    user.lastSeenAt = now;
    const pol = this.state.securityPolicy || DEFAULT_SECURITY_POLICY;
    const ttlMs = (pol.sessionTtlHours || 168) * 3600 * 1000;
    const token = generateSessionToken();
    const sessionRecord: StoredSessionRecord = {
      token: hashSessionToken(token),
      userId: user.userId,
      createdAt: now,
      expiresAt: now + ttlMs,
    };
    this.state.sessions.push(sessionRecord);
    this.syncSessionMutation({ sessionOp: 'upsert', session: sessionRecord, user });
    return { user: this.sanitizeUser(user), token };
  }

  public resumeSavedAccount(params: {
    token?: string;
    username?: string;
    userId?: string;
    displayName?: string;
    avatarColor?: string;
  }): { user: UserProfile; token: string } {
    if (params.token) {
      const existingByToken = this.getUserByToken(params.token);
      if (existingByToken) {
        const record = this.state.users.find((u) => u.userId === existingByToken.userId);
        if (record) {
          record.lastSeenAt = Date.now();
          if (record.presence === 'offline') {
            record.presence = 'online';
          }
          this.syncSessionMutation({ user: record });
          return { user: this.sanitizeUser(record), token: params.token };
        }
        return { user: existingByToken, token: params.token };
      }
    }

    throw new Error('Session expired or invalid token. Please sign in again.');
  }

  public resetUserPassword(params: {
    username: string;
    newPassword: string;
    actorUserId?: string;
  }): {
    user: UserProfile;
    token: string;
  } {
    const raw = params.username.trim().toLowerCase();
    const clean = (raw.startsWith('@') ? raw.split(':')[0].slice(1) : raw).replace(
      /[^a-z0-9_.-]/g,
      ''
    );
    if (!params.newPassword || params.newPassword.length < 4) {
      throw new Error('Password must be at least 4 characters');
    }
    const user = this.state.users.find(
      (u) => u.username === clean || u.userId.toLowerCase() === raw
    );
    if (!user) {
      throw new Error('Account not found');
    }
    const { hash, salt } = hashPassword(params.newPassword);
    user.passwordHash = hash;
    user.passwordSalt = salt;
    user.presence = 'online';
    user.lastSeenAt = Date.now();
    // Revoke all older sessions when password changes to mitigate token theft
    this.state.sessions = this.state.sessions.filter((s) => s.userId !== user.userId);
    const token = generateSessionToken();
    const pol = this.state.securityPolicy || DEFAULT_SECURITY_POLICY;
    const ttlMs = (pol.sessionTtlHours || 168) * 3600 * 1000;
    const sessionRecord: StoredSessionRecord = {
      token: hashSessionToken(token),
      userId: user.userId,
      createdAt: Date.now(),
      expiresAt: Date.now() + ttlMs,
    };
    this.state.sessions.push(sessionRecord);
    this.addAuditLog({
      actorUserId: params.actorUserId || user.userId,
      peerUserId: user.userId,
      peerDeviceId: user.deviceId,
      method: 'security-gate',
      status: 'rotated',
      details: `Password updated and prior sessions revoked for @${user.username}`,
    });
    this.syncSessionMutation({ sessionOp: 'replace-all', user });
    return { user: this.sanitizeUser(user), token };
  }

  public verifyUserPassword(userId: string, password: string): boolean {
    const user = this.state.users.find((u) => u.userId === userId);
    if (!user) return false;
    return verifyPassword(password, user.passwordSalt, user.passwordHash);
  }

  public logoutToken(token: string) {
    const hashed = hashSessionToken(token);
    this.state.sessions = this.state.sessions.filter(
      (s) => s.token !== hashed && s.token !== token
    );
    this.syncSessionMutation({ sessionOp: 'delete', token: hashed });
  }

  public updateUserProfile(
    userId: string,
    patch: Partial<
      Pick<
        UserProfile,
        | 'displayName'
        | 'pronouns'
        | 'statusEmoji'
        | 'statusText'
        | 'statusMessage'
        | 'bio'
        | 'presence'
        | 'avatarColor'
        | 'avatarUrl'
        | 'bannerUrl'
        | 'bannerGradient'
        | 'customAccentColor'
        | 'verified'
        | 'powerLevel'
        | 'roleIds'
        | 'banned'
        | 'approvalStatus'
      >
    >
  ): UserProfile | null {
    const u = this.state.users.find((item) => item.userId === userId);
    if (!u) return null;
    const isFounder = this.state.users[0]?.userId === userId;

    if (typeof patch.displayName === 'string' && patch.displayName.trim()) {
      u.displayName = patch.displayName.trim();
    }
    if (typeof patch.pronouns === 'string') u.pronouns = patch.pronouns.trim();
    if (typeof patch.statusEmoji === 'string') u.statusEmoji = patch.statusEmoji.trim();
    if (typeof patch.statusText === 'string') u.statusText = patch.statusText.trim();
    if (typeof patch.statusMessage === 'string') {
      u.statusMessage = patch.statusMessage.trim();
      u.statusText = patch.statusMessage.trim() || 'Online';
    }
    if (typeof patch.bio === 'string') u.bio = patch.bio.trim();
    if (patch.presence) {
      u.presence = patch.presence;
      if (patch.presence !== 'offline') {
        u.lastSeenAt = Date.now();
      }
    }
    if (patch.avatarColor) u.avatarColor = patch.avatarColor;
    if (patch.avatarUrl !== undefined) u.avatarUrl = patch.avatarUrl;
    if (patch.bannerUrl !== undefined) u.bannerUrl = patch.bannerUrl;
    if (patch.bannerGradient !== undefined) u.bannerGradient = patch.bannerGradient;
    if (patch.customAccentColor !== undefined) u.customAccentColor = patch.customAccentColor;
    if (typeof patch.verified === 'boolean') u.verified = patch.verified;
    if (patch.approvalStatus) {
      u.approvalStatus = patch.approvalStatus;
      if (patch.approvalStatus === 'approved') {
        const primarySpace = this.state.spaces[0];
        if (primarySpace && !primarySpace.memberIds.includes(userId)) {
          primarySpace.memberIds.push(userId);
        }
        for (const rm of this.state.rooms) {
          if (!rm.isDirect && rm.joinRule === 'public' && !rm.memberIds.includes(userId)) {
            rm.memberIds.push(userId);
          }
        }
      }
    }

    if (isFounder) {
      u.powerLevel = 100;
      u.roleIds = ['role_admin', 'role_member'];
      u.banned = false;
      u.approvalStatus = 'approved';
    } else {
      if (typeof patch.powerLevel === 'number') {
        u.powerLevel = Math.min(99, Math.max(0, patch.powerLevel));
      }
      if (Array.isArray(patch.roleIds)) {
        u.roleIds = patch.roleIds.filter((r) => r !== 'role_admin');
      }
      if (typeof patch.banned === 'boolean') {
        u.banned = patch.banned;
        if (patch.banned) {
          this.revokeAllSessionsForUser(userId);
        }
      }
    }

    this.syncAllSync();
    return this.sanitizeUser(u);
  }

  public deleteUser(userId: string): boolean {
    if (this.state.users[0]?.userId === userId) {
      return false;
    }
    const before = this.state.users.length;
    this.state.users = this.state.users.filter((u) => u.userId !== userId);
    this.state.sessions = this.state.sessions.filter((s) => s.userId !== userId);
    for (const rm of this.state.rooms) {
      rm.memberIds = rm.memberIds.filter((id) => id !== userId);
    }
    for (const sp of this.state.spaces) {
      sp.memberIds = sp.memberIds.filter((id) => id !== userId);
    }
    if (this.pgPool && this.pgConnected) {
      this.pgPool.query('DELETE FROM sessions WHERE user_id = $1', [userId]).catch(() => {});
      this.pgPool.query('DELETE FROM users WHERE user_id = $1', [userId]).catch(() => {});
    }
    this.syncAllSync();
    return this.state.users.length < before;
  }

  // --- Spaces, Rooms, Events, Roles, Stickers ---
  public getSpaces(): SpaceItem[] {
    return this.state.spaces;
  }

  public getSpacesForUser(user: UserProfile | null): SpaceItem[] {
    if (!user) return [];
    if (user.banned || user.approvalStatus === 'pending' || user.approvalStatus === 'rejected') {
      return [];
    }
    const isAdmin = user.powerLevel >= 100 || user.roleIds?.includes('role_admin');
    if (isAdmin) return this.state.spaces;
    const nonBanned = this.state.spaces.filter(
      (sp) => !sp.bannedUserIds?.includes(user.userId)
    );
    const strict = this.state.securityPolicy?.strictRoomIsolation !== false;
    if (!strict) return nonBanned;
    return nonBanned.filter(
      (sp) => sp.ownerId === user.userId || sp.memberIds.includes(user.userId)
    );
  }

  public getDiscoverableSpacesForUser(user: UserProfile | null): DiscoverableSpaceSummary[] {
    if (!user || user.banned) return [];
    return this.state.spaces
      .filter(
        (sp) =>
          sp.joinRule !== 'invite' &&
          !sp.bannedUserIds?.includes(user.userId) &&
          !sp.memberIds.includes(user.userId)
      )
      .map((sp) => ({
        spaceId: sp.spaceId,
        name: sp.name,
        alias: sp.alias,
        topic: sp.topic,
        avatarText: sp.avatarText,
        avatarUrl: sp.avatarUrl,
        joinRule: sp.joinRule || 'public',
        memberCount: sp.memberIds.length,
      }));
  }

  public getRooms(): RoomItem[] {
    return [...this.state.rooms].sort((a, b) => {
      const catDiff = (a.categoryOrder ?? 0) - (b.categoryOrder ?? 0);
      if (catDiff !== 0) return catDiff;
      return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    });
  }

  public getRoomsForUser(user: UserProfile | null): RoomItem[] {
    if (!user) return [];
    if (user.banned || user.approvalStatus === 'pending' || user.approvalStatus === 'rejected') {
      return [];
    }
    const sorted = this.getRooms();
    const isAdmin = user.powerLevel >= 100 || user.roleIds?.includes('role_admin');
    const filtered = isAdmin
      ? sorted.filter((rm) => !rm.isDirect || rm.memberIds.includes(user.userId))
      : sorted.filter((rm) => {
          if (rm.bannedUserIds?.includes(user.userId)) return false;
          if (rm.spaceId) {
            const sp = this.state.spaces.find((s) => s.spaceId === rm.spaceId);
            if (sp?.bannedUserIds?.includes(user.userId)) return false;
          }
          return rm.memberIds.includes(user.userId);
        });

    const watermarks = this.state.readWatermarks || {};
    return filtered.map((rm) => {
      const lastRead = watermarks[rm.roomId]?.[user.userId] || 0;
      let unreadCount = 0;
      for (const ev of this.state.events) {
        if (
          ev.roomId === rm.roomId &&
          !ev.redacted &&
          ev.senderId !== user.userId &&
          ev.timestamp > lastRead
        ) {
          unreadCount += 1;
        }
      }
      return {
        ...rm,
        unreadCount,
        lastReadTimestamp: lastRead,
      };
    });
  }

  public getReadWatermarksForUser(user: UserProfile | null): Record<string, Record<string, number>> {
    if (!user) return {};
    const allowedRoomIds = new Set(this.getRoomsForUser(user).map((r) => r.roomId));
    const result: Record<string, Record<string, number>> = {};
    const watermarks = this.state.readWatermarks || {};
    for (const [roomId, map] of Object.entries(watermarks)) {
      if (allowedRoomIds.has(roomId) && map && typeof map === 'object') {
        result[roomId] = { ...map };
      }
    }
    return result;
  }

  public markRoomRead(params: {
    roomId: string;
    userId: string;
    upToTimestamp?: number;
  }): { changed: boolean; lastReadAt: number; updatedEvents: TimelineEvent[] } {
    if (!this.state.readWatermarks || typeof this.state.readWatermarks !== 'object') {
      this.state.readWatermarks = {};
    }
    const roomEvents = this.state.events.filter((e) => e.roomId === params.roomId && !e.redacted);
    const maxEventTs = roomEvents.reduce((acc, ev) => Math.max(acc, ev.timestamp), 0);
    const targetTs =
      typeof params.upToTimestamp === 'number' && Number.isFinite(params.upToTimestamp)
        ? Math.min(params.upToTimestamp, maxEventTs || params.upToTimestamp)
        : maxEventTs;

    if (!this.state.readWatermarks[params.roomId]) {
      this.state.readWatermarks[params.roomId] = {};
    }
    const prevWatermark = this.state.readWatermarks[params.roomId][params.userId] || 0;
    const nextWatermark = Math.max(prevWatermark, targetTs);

    const updatedEvents: TimelineEvent[] = [];
    for (const ev of roomEvents) {
      if (ev.timestamp <= nextWatermark) {
        if (!Array.isArray(ev.readBy)) ev.readBy = [];
        if (!ev.readBy.includes(params.userId)) {
          ev.readBy.push(params.userId);
          updatedEvents.push(ev);
        }
      }
    }

    const userRecord = this.state.users.find((u) => u.userId === params.userId);
    if (userRecord) {
      userRecord.lastSeenAt = Date.now();
    }

    const changed = nextWatermark > prevWatermark || updatedEvents.length > 0;
    if (changed) {
      this.state.readWatermarks[params.roomId][params.userId] = nextWatermark;
      this.lastSyncAt = Date.now();
      this.bumpRevision();
      const wmJson = JSON.stringify(this.state.readWatermarks);

      for (const dbInst of [this.sqliteDb, this.pgEmbeddedDb, this.mysqlEmbeddedDb]) {
        if (!dbInst) continue;
        try {
          if (updatedEvents.length > 0) {
            const stmt = dbInst.prepare(
              'INSERT OR REPLACE INTO events (event_id, room_id, sender_id, msgtype, timestamp, payload_json) VALUES (?, ?, ?, ?, ?, ?)'
            );
            for (const ev of updatedEvents) {
              stmt.run(
                ev.eventId,
                ev.roomId,
                ev.senderId,
                ev.msgtype,
                ev.timestamp,
                JSON.stringify(ev)
              );
            }
          }
          dbInst
            .prepare('INSERT OR REPLACE INTO kv_config (k, v) VALUES (?, ?)')
            .run('read_watermarks_json', wmJson);
        } catch {}
      }

      if (this.pgPool && this.pgConnected) {
        if (updatedEvents.length > 0) {
          this.trackExternalQuery(
            this.pgPool.query(
              `INSERT INTO events (event_id, room_id, sender_id, timestamp, msgtype, payload_json)
               SELECT * FROM UNNEST($1::text[], $2::text[], $3::text[], $4::bigint[], $5::text[], $6::text[])
               ON CONFLICT (event_id) DO UPDATE SET payload_json = EXCLUDED.payload_json`,
              [
                updatedEvents.map((ev) => ev.eventId),
                updatedEvents.map((ev) => ev.roomId),
                updatedEvents.map((ev) => ev.senderId),
                updatedEvents.map((ev) => ev.timestamp),
                updatedEvents.map((ev) => ev.msgtype),
                updatedEvents.map((ev) => JSON.stringify(ev)),
              ]
            )
          );
        }
        this.trackExternalQuery(
          this.pgPool.query(
            `INSERT INTO kv_config (k, v) VALUES ('read_watermarks_json', $1)
             ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v`,
            [wmJson]
          )
        );
      } else if (this.mysqlPool && this.mysqlConnected) {
        this.enqueueExternalSqlSync();
      }
      this.scheduleJsonSnapshotWrite();
    }
    return { changed, lastReadAt: nextWatermark, updatedEvents };
  }

  public setTypingState(params: {
    roomId: string;
    userId: string;
    displayName: string;
    isTyping: boolean;
  }): string[] {
    if (!this.state.typingByRoom || typeof this.state.typingByRoom !== 'object') {
      this.state.typingByRoom = {};
    }
    const now = Date.now();
    if (!this.state.typingByRoom[params.roomId]) {
      this.state.typingByRoom[params.roomId] = {};
    }
    if (params.isTyping) {
      this.state.typingByRoom[params.roomId][params.userId] = {
        userId: params.userId,
        displayName: params.displayName,
        expiresAt: now + 6000,
      };
    } else {
      delete this.state.typingByRoom[params.roomId][params.userId];
    }
    const userRecord = this.state.users.find((u) => u.userId === params.userId);
    if (userRecord) userRecord.lastSeenAt = now;
    return this.getTypingNamesForRoom(params.roomId);
  }

  public getTypingNamesForRoom(roomId: string): string[] {
    const now = Date.now();
    const roomMap = this.state.typingByRoom?.[roomId];
    if (!roomMap) return [];
    const activeIds: string[] = [];
    for (const [uid, entry] of Object.entries(roomMap)) {
      if (!entry || entry.expiresAt <= now) {
        delete roomMap[uid];
      } else {
        activeIds.push(entry.userId);
      }
    }
    return activeIds;
  }

  public getTypingByRoomForUser(user: UserProfile | null): Record<string, string[]> {
    if (!user) return {};
    const out: Record<string, string[]> = {};
    for (const rm of this.getRoomsForUser(user)) {
      const names = this.getTypingNamesForRoom(rm.roomId);
      if (names.length > 0) {
        out[rm.roomId] = names;
      }
    }
    return out;
  }

  public getCallsByRoom(): Record<string, CallParticipantState[]> {
    if (!this.state.callsByRoom || typeof this.state.callsByRoom !== 'object') {
      this.state.callsByRoom = {};
    }
    return this.state.callsByRoom;
  }

  public updateCallParticipant(params: {
    roomId: string;
    userId: string;
    action?: 'join_or_update' | 'leave';
    muted?: boolean;
    deafened?: boolean;
    cameraOn?: boolean;
    screenSharing?: boolean;
    speaking?: boolean;
  }): CallParticipantState[] {
    if (!this.state.callsByRoom || typeof this.state.callsByRoom !== 'object') {
      this.state.callsByRoom = {};
    }
    const list = this.state.callsByRoom[params.roomId] || [];
    if (params.action === 'leave') {
      this.state.callsByRoom[params.roomId] = list.filter((p) => p.userId !== params.userId);
    } else {
      const existing = list.find((p) => p.userId === params.userId);
      const nextParticipant: CallParticipantState = {
        userId: params.userId,
        muted: params.muted !== undefined ? Boolean(params.muted) : existing?.muted ?? false,
        deafened:
          params.deafened !== undefined ? Boolean(params.deafened) : existing?.deafened ?? false,
        cameraOn:
          params.cameraOn !== undefined ? Boolean(params.cameraOn) : existing?.cameraOn ?? false,
        screenSharing:
          params.screenSharing !== undefined
            ? Boolean(params.screenSharing)
            : existing?.screenSharing ?? false,
        speaking:
          params.speaking !== undefined ? Boolean(params.speaking) : existing?.speaking ?? false,
        joinedAt: existing?.joinedAt || Date.now(),
      };
      this.state.callsByRoom[params.roomId] = existing
        ? list.map((p) => (p.userId === params.userId ? nextParticipant : p))
        : [...list, nextParticipant];
    }
    const u = this.state.users.find((item) => item.userId === params.userId);
    if (u) u.lastSeenAt = Date.now();
    this.syncAllSync();
    return this.state.callsByRoom[params.roomId];
  }

  public addWebRtcSignal(packet: WebRtcSignalPacket): WebRtcSignalPacket {
    if (!this.state.webrtcSignalsByRoom || typeof this.state.webrtcSignalsByRoom !== 'object') {
      this.state.webrtcSignalsByRoom = {};
    }
    if (!this.state.webrtcSignalsByRoom[packet.roomId]) {
      this.state.webrtcSignalsByRoom[packet.roomId] = [];
    }
    this.state.webrtcSignalsByRoom[packet.roomId].push(packet);
    if (this.state.webrtcSignalsByRoom[packet.roomId].length > 100) {
      this.state.webrtcSignalsByRoom[packet.roomId] =
        this.state.webrtcSignalsByRoom[packet.roomId].slice(-100);
    }
    this.writeJsonSnapshotSync();
    this.enqueueExternalSqlSync();
    return packet;
  }

  public getWebRtcSignals(roomId: string, since = 0): WebRtcSignalPacket[] {
    const list = this.state.webrtcSignalsByRoom?.[roomId] || [];
    return list.filter((s) => Number(s.timestamp || 0) > since);
  }

  public getDiscoverableRoomsForUser(user: UserProfile | null): DiscoverableRoomSummary[] {
    if (!user || user.banned) return [];
    return this.getRooms()
      .filter((rm) => {
        if (rm.isDirect || rm.joinRule === 'invite') return false;
        if (rm.memberIds.includes(user.userId)) return false;
        if (rm.bannedUserIds?.includes(user.userId)) return false;
        if (rm.spaceId) {
          const sp = this.state.spaces.find((s) => s.spaceId === rm.spaceId);
          if (sp?.bannedUserIds?.includes(user.userId)) return false;
        }
        return true;
      })
      .map((rm) => ({
        roomId: rm.roomId,
        spaceId: rm.spaceId,
        name: rm.name,
        alias: rm.alias,
        topic: rm.topic,
        category: rm.category,
        joinRule: rm.joinRule,
        isEncrypted: rm.isEncrypted,
        memberCount: rm.memberIds.length,
      }));
  }

  public getRoles(): ServerRole[] {
    return this.state.roles;
  }

  public getStickers(): StickerItem[] {
    return this.state.stickers;
  }

  public getGifs(): GifItem[] {
    return this.state.gifs;
  }

  public getEventsByRoom(forUser?: UserProfile | null): Record<string, TimelineEvent[]> {
    const allowedRoomIds = forUser
      ? new Set(this.getRoomsForUser(forUser).map((r) => r.roomId))
      : null;
    const map: Record<string, TimelineEvent[]> = {};
    for (const rm of this.state.rooms) {
      if (!allowedRoomIds || allowedRoomIds.has(rm.roomId)) {
        map[rm.roomId] = [];
      }
    }
    for (const ev of this.state.events) {
      if (!allowedRoomIds || allowedRoomIds.has(ev.roomId)) {
        if (!map[ev.roomId]) map[ev.roomId] = [];
        map[ev.roomId].push(ev);
      }
    }
    return map;
  }

  public getVerificationLogs(): VerificationLog[] {
    return this.state.verificationLogs;
  }

  public createSpace(params: {
    name: string;
    topic?: string;
    avatarText?: string;
    avatarUrl?: string;
    bannerUrl?: string;
    bannerGradient?: string;
    joinRule?: 'public' | 'invite' | 'restricted';
    ownerId: string;
  }): { space: SpaceItem; defaultRoom: RoomItem } {
    const slug =
      params.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-_]/g, '-')
        .replace(/-+/g, '-') || `space-${Date.now()}`;
    const spaceId = `!${slug}-${crypto.randomBytes(2).toString('hex')}:tizi.local`;
    const roomId = `!general-${slug}-${crypto.randomBytes(2).toString('hex')}:tizi.local`;

    // Strictly add ONLY the creator/owner (and Founder if different) — never auto-add all users!
    const founderId = this.state.users[0]?.userId;
    const initialMembers = Array.from(
      new Set([params.ownerId, ...(founderId ? [founderId] : [])].filter(Boolean))
    );

    const space: SpaceItem = {
      spaceId,
      name: params.name.trim(),
      alias: `#${slug}:local`,
      topic: params.topic?.trim() || `${params.name.trim()} server`,
      avatarText:
        params.avatarText?.trim().slice(0, 2).toUpperCase() ||
        params.name.trim().slice(0, 2).toUpperCase(),
      avatarUrl: params.avatarUrl,
      bannerUrl: params.bannerUrl,
      bannerGradient: params.bannerGradient || '',
      ownerId: params.ownerId,
      joinRule: params.joinRule || 'public',
      customCategories: ['Text Channels', 'Information', 'Voice Channels'],
      categoryLevels: { 'Text Channels': 0, Information: 1, 'Voice Channels': 2 },
      roomIds: [roomId],
      memberIds: initialMembers,
      bannedUserIds: [],
      createdAt: Date.now(),
    };

    const defaultRoom: RoomItem = {
      roomId,
      spaceId,
      name: 'general',
      alias: `#general-${slug}:local`,
      topic: `General channel for ${space.name}`,
      category: 'Text Channels',
      sortOrder: 0,
      categoryOrder: 0,
      isDirect: false,
      isEncrypted: true,
      joinRule: params.joinRule || 'public',
      bannerGradient: '',
      slowmodeSeconds: 0,
      minSendPowerLevel: 0,
      sessionId: `megolm_${crypto.randomBytes(6).toString('hex')}`,
      ratchetGeneration: 1,
      memberIds: [...initialMembers],
      pinnedEventIds: [],
      unreadCount: 0,
      highlightCount: 0,
      createdAt: Date.now(),
    };

    this.state.spaces.push(space);
    this.state.rooms.push(defaultRoom);
    this.syncAllSync();
    return { space, defaultRoom };
  }

  public updateSpace(spaceId: string, patch: Partial<SpaceItem>): SpaceItem | null {
    const sp = this.state.spaces.find((s) => s.spaceId === spaceId);
    if (!sp) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) sp.name = patch.name.trim();
    if (typeof patch.topic === 'string') sp.topic = patch.topic.trim();
    if (typeof patch.avatarText === 'string' && patch.avatarText.trim()) {
      sp.avatarText = patch.avatarText.trim().slice(0, 2).toUpperCase();
    }
    if (patch.avatarUrl !== undefined) sp.avatarUrl = patch.avatarUrl;
    if (patch.bannerUrl !== undefined) sp.bannerUrl = patch.bannerUrl;
    if (patch.bannerGradient !== undefined) sp.bannerGradient = patch.bannerGradient;
    if (patch.joinRule) sp.joinRule = patch.joinRule;
    if (Array.isArray(patch.customCategories)) sp.customCategories = patch.customCategories;
    if (patch.categoryLevels) sp.categoryLevels = patch.categoryLevels;
    if (Array.isArray(patch.memberIds)) sp.memberIds = patch.memberIds;
    this.syncAllSync();
    return sp;
  }

  public deleteSpace(spaceId: string): boolean {
    const sp = this.state.spaces.find((s) => s.spaceId === spaceId);
    if (!sp) return false;
    const spaceRoomIds = new Set(
      this.state.rooms
        .filter((r) => !r.isDirect && (r.spaceId === spaceId || sp.roomIds.includes(r.roomId)))
        .map((r) => r.roomId)
    );
    this.state.workspaceInitialized = true;
    this.state.spaces = this.state.spaces.filter((s) => s.spaceId !== spaceId);
    this.state.rooms = this.state.rooms.filter((r) => !spaceRoomIds.has(r.roomId));
    this.state.events = this.state.events.filter((e) => !spaceRoomIds.has(e.roomId));
    this.syncAllSync();
    return true;
  }

  public createRoom(params: {
    name: string;
    topic?: string;
    category?: string;
    sortOrder?: number;
    categoryOrder?: number;
    spaceId?: string;
    isDirect?: boolean;
    directUserId?: string;
    joinRule?: 'public' | 'invite' | 'restricted';
    bannerGradient?: string;
    bannerUrl?: string;
    creatorId: string;
  }): RoomItem {
    if (params.isDirect && params.directUserId) {
      const existingDm = this.state.rooms.find(
        (r) =>
          r.isDirect &&
          r.memberIds.includes(params.creatorId) &&
          r.memberIds.includes(params.directUserId!)
      );
      if (existingDm) return existingDm;
    }

    const slug =
      params.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-_]/g, '-')
        .replace(/-+/g, '-') || `room-${Date.now()}`;
    const roomId = `!${slug}-${crypto.randomBytes(2).toString('hex')}:tizi.local`;
    const targetSpaceId = params.isDirect
      ? undefined
      : params.spaceId || this.state.spaces[0]?.spaceId;
    const parentSpace = targetSpaceId
      ? this.state.spaces.find((s) => s.spaceId === targetSpaceId)
      : undefined;

    const effectiveJoinRule = params.joinRule || (params.isDirect ? 'invite' : 'public');
    // Strictly scope initial room members:
    // - Direct messages: creator + directUserId
    // - Invite/Restricted rooms: creator (+ space owner) only
    // - Public rooms inside a space: only members of that parent space (never random non-space users!)
    const memberIds = params.isDirect
      ? Array.from(new Set([params.creatorId, params.directUserId || params.creatorId]))
      : effectiveJoinRule === 'invite' || effectiveJoinRule === 'restricted'
      ? Array.from(new Set([params.creatorId, ...(parentSpace?.ownerId ? [parentSpace.ownerId] : [])]))
      : Array.from(
          new Set([
            params.creatorId,
            ...(parentSpace ? parentSpace.memberIds : []),
          ])
        );

    const catName = params.isDirect
      ? 'Direct Messages'
      : (params.category || 'Text Channels').trim();

    if (parentSpace) {
      if (!Array.isArray(parentSpace.customCategories)) {
        parentSpace.customCategories = ['Text Channels', 'Information', 'Voice Channels'];
      }
      if (!parentSpace.customCategories.includes(catName)) {
        parentSpace.customCategories.push(catName);
      }
      if (!parentSpace.categoryLevels) {
        parentSpace.categoryLevels = {};
      }
      if (typeof parentSpace.categoryLevels[catName] !== 'number') {
        const maxLevel = Math.max(
          -1,
          ...Object.values(parentSpace.categoryLevels).filter((v) => typeof v === 'number')
        );
        parentSpace.categoryLevels[catName] = maxLevel + 1;
      }
    }

    const existingInCat = this.state.rooms.filter(
      (r) => r.spaceId === targetSpaceId && r.category === catName
    );
    const sortOrder =
      typeof params.sortOrder === 'number' ? params.sortOrder : existingInCat.length;
    const categoryOrder =
      typeof params.categoryOrder === 'number'
        ? params.categoryOrder
        : parentSpace?.categoryLevels?.[catName] ?? 0;

    const newRoom: RoomItem = {
      roomId,
      spaceId: targetSpaceId,
      name: params.isDirect ? params.name.trim() : slug,
      alias: `#${slug}:local`,
      topic:
        params.topic?.trim() ||
        (params.isDirect ? `Direct message with ${params.name}` : ''),
      category: catName,
      sortOrder,
      categoryOrder,
      isDirect: Boolean(params.isDirect),
      directUserId: params.directUserId,
      isEncrypted: true,
      joinRule: effectiveJoinRule,
      bannerGradient: params.bannerGradient || '',
      bannerUrl: params.bannerUrl,
      slowmodeSeconds: 0,
      minSendPowerLevel: 0,
      sessionId: `megolm_${crypto.randomBytes(6).toString('hex')}`,
      ratchetGeneration: 1,
      memberIds,
      bannedUserIds: [],
      pinnedEventIds: [],
      unreadCount: 0,
      highlightCount: 0,
      createdAt: Date.now(),
    };

    this.state.rooms.push(newRoom);
    if (newRoom.spaceId && parentSpace) {
      if (!parentSpace.roomIds.includes(newRoom.roomId)) {
        parentSpace.roomIds.push(newRoom.roomId);
      }
    }
    this.syncAllSync();
    return newRoom;
  }

  public reorderRoomsAndCategories(params: {
    spaceId?: string | null;
    roomOrders?: Array<{
      roomId: string;
      category?: string;
      sortOrder: number;
      categoryOrder?: number;
    }>;
    categoryLevels?: Record<string, number>;
    customCategories?: string[];
  }): { rooms: RoomItem[]; spaces: SpaceItem[] } {
    if (params.spaceId) {
      const sp = this.state.spaces.find((s) => s.spaceId === params.spaceId);
      if (sp) {
        if (params.categoryLevels) {
          sp.categoryLevels = { ...(sp.categoryLevels || {}), ...params.categoryLevels };
        }
        if (Array.isArray(params.customCategories)) {
          sp.customCategories = Array.from(new Set(params.customCategories));
        }
      }
    } else if (params.categoryLevels) {
      for (const sp of this.state.spaces) {
        sp.categoryLevels = { ...(sp.categoryLevels || {}), ...params.categoryLevels };
        if (Array.isArray(params.customCategories)) {
          sp.customCategories = Array.from(new Set(params.customCategories));
        }
      }
    }

    if (Array.isArray(params.roomOrders)) {
      for (const item of params.roomOrders) {
        const rm = this.state.rooms.find((r) => r.roomId === item.roomId);
        if (rm) {
          if (typeof item.category === 'string' && item.category.trim()) {
            rm.category = item.category.trim();
          }
          if (typeof item.sortOrder === 'number') {
            rm.sortOrder = item.sortOrder;
          }
          if (typeof item.categoryOrder === 'number') {
            rm.categoryOrder = item.categoryOrder;
          }
        }
      }
    }

    if (params.categoryLevels) {
      for (const rm of this.state.rooms) {
        if (!params.spaceId || rm.spaceId === params.spaceId) {
          if (typeof params.categoryLevels[rm.category] === 'number') {
            rm.categoryOrder = params.categoryLevels[rm.category];
          }
        }
      }
    }

    this.syncAllSync();
    return {
      rooms: this.getRooms(),
      spaces: this.getSpaces(),
    };
  }

  public updateRoom(roomId: string, patch: Partial<RoomItem>): RoomItem | null {
    const rm = this.state.rooms.find((r) => r.roomId === roomId);
    if (!rm) return null;
    if (typeof patch.name === 'string' && patch.name.trim()) rm.name = patch.name.trim();
    if (typeof patch.topic === 'string') rm.topic = patch.topic.trim();
    if (typeof patch.category === 'string' && patch.category.trim()) {
      rm.category = patch.category.trim();
    }
    if (typeof patch.sortOrder === 'number') rm.sortOrder = patch.sortOrder;
    if (typeof patch.categoryOrder === 'number') rm.categoryOrder = patch.categoryOrder;
    if (patch.joinRule) rm.joinRule = patch.joinRule;
    if (patch.bannerUrl !== undefined) rm.bannerUrl = patch.bannerUrl;
    if (patch.bannerGradient !== undefined) rm.bannerGradient = patch.bannerGradient;
    if (patch.avatarUrl !== undefined) rm.avatarUrl = patch.avatarUrl;
    if (typeof patch.slowmodeSeconds === 'number') rm.slowmodeSeconds = patch.slowmodeSeconds;
    if (typeof patch.minSendPowerLevel === 'number') {
      rm.minSendPowerLevel = patch.minSendPowerLevel;
    }
    if (typeof patch.ratchetGeneration === 'number') {
      rm.ratchetGeneration = patch.ratchetGeneration;
    }
    if (typeof patch.sessionId === 'string') rm.sessionId = patch.sessionId;
    if (typeof patch.isFavorite === 'boolean') rm.isFavorite = patch.isFavorite;
    if (Array.isArray(patch.pinnedEventIds)) rm.pinnedEventIds = patch.pinnedEventIds;
    if (Array.isArray(patch.memberIds)) rm.memberIds = patch.memberIds;
    if (Array.isArray(patch.bannedUserIds)) rm.bannedUserIds = patch.bannedUserIds;

    this.syncAllSync();
    return rm;
  }

  public moderateMember(params: {
    actorUserId: string;
    targetUserId: string;
    scope: 'room' | 'space' | 'global';
    targetId?: string;
    action: 'kick' | 'ban' | 'unban' | 'add';
    reason?: string;
  }): {
    ok: boolean;
    error?: string;
    user?: UserProfile;
    room?: RoomItem;
    space?: SpaceItem;
    verificationLog?: VerificationLog;
  } {
    const actor = this.state.users.find((u) => u.userId === params.actorUserId);
    const target = this.state.users.find((u) => u.userId === params.targetUserId);
    if (!actor || !target) {
      return { ok: false, error: 'Target member or moderator not found.' };
    }
    if (actor.userId === target.userId) {
      return { ok: false, error: 'You cannot kick or ban yourself.' };
    }
    const isFounder =
      this.state.users[0]?.userId === target.userId || target.powerLevel >= 100;
    if (isFounder) {
      return { ok: false, error: 'The Server Owner cannot be kicked or banned.' };
    }
    const actorIsOwner =
      this.state.users[0]?.userId === actor.userId || actor.powerLevel >= 100;
    if (!actorIsOwner && target.powerLevel >= actor.powerLevel) {
      return {
        ok: false,
        error: 'You cannot moderate a member with equal or higher power level.',
      };
    }

    const reasonSuffix = params.reason?.trim() ? ` (${params.reason.trim()})` : '';
    let updatedRoom: RoomItem | undefined;
    let updatedSpace: SpaceItem | undefined;
    let detailMsg = '';

    if (params.scope === 'room') {
      const rm = this.state.rooms.find((r) => r.roomId === params.targetId);
      if (!rm) return { ok: false, error: 'Channel or group not found.' };
      if (rm.isDirect) {
        return { ok: false, error: 'Cannot kick or ban inside a 1:1 direct message.' };
      }
      if (!Array.isArray(rm.bannedUserIds)) rm.bannedUserIds = [];

      if (params.action === 'kick') {
        rm.memberIds = rm.memberIds.filter((id) => id !== target.userId);
        detailMsg = `Kicked @${target.username} from #${rm.name}${reasonSuffix}`;
      } else if (params.action === 'ban') {
        rm.memberIds = rm.memberIds.filter((id) => id !== target.userId);
        if (!rm.bannedUserIds.includes(target.userId)) {
          rm.bannedUserIds.push(target.userId);
        }
        detailMsg = `Banned @${target.username} from #${rm.name}${reasonSuffix}`;
      } else if (params.action === 'unban') {
        rm.bannedUserIds = rm.bannedUserIds.filter((id) => id !== target.userId);
        detailMsg = `Unbanned @${target.username} from #${rm.name}${reasonSuffix}`;
      } else if (params.action === 'add') {
        rm.bannedUserIds = rm.bannedUserIds.filter((id) => id !== target.userId);
        if (!rm.memberIds.includes(target.userId)) {
          rm.memberIds.push(target.userId);
        }
        detailMsg = `Added @${target.username} to #${rm.name}${reasonSuffix}`;
      }
      updatedRoom = rm;
    } else if (params.scope === 'space') {
      const sp = this.state.spaces.find((s) => s.spaceId === params.targetId);
      if (!sp) return { ok: false, error: 'Server not found.' };
      if (!Array.isArray(sp.bannedUserIds)) sp.bannedUserIds = [];
      const spaceRooms = this.state.rooms.filter(
        (r) => !r.isDirect && (r.spaceId === sp.spaceId || sp.roomIds.includes(r.roomId))
      );

      if (params.action === 'kick') {
        sp.memberIds = sp.memberIds.filter((id) => id !== target.userId);
        for (const rm of spaceRooms) {
          rm.memberIds = rm.memberIds.filter((id) => id !== target.userId);
        }
        detailMsg = `Kicked @${target.username} from server ${sp.name}${reasonSuffix}`;
      } else if (params.action === 'ban') {
        sp.memberIds = sp.memberIds.filter((id) => id !== target.userId);
        if (!sp.bannedUserIds.includes(target.userId)) {
          sp.bannedUserIds.push(target.userId);
        }
        for (const rm of spaceRooms) {
          rm.memberIds = rm.memberIds.filter((id) => id !== target.userId);
        }
        detailMsg = `Banned @${target.username} from server ${sp.name}${reasonSuffix}`;
      } else if (params.action === 'unban') {
        sp.bannedUserIds = sp.bannedUserIds.filter((id) => id !== target.userId);
        detailMsg = `Unbanned @${target.username} from server ${sp.name}${reasonSuffix}`;
      } else if (params.action === 'add') {
        sp.bannedUserIds = sp.bannedUserIds.filter((id) => id !== target.userId);
        if (!sp.memberIds.includes(target.userId)) {
          sp.memberIds.push(target.userId);
        }
        for (const rm of spaceRooms) {
          if (rm.joinRule === 'public' && !rm.bannedUserIds?.includes(target.userId) && !rm.memberIds.includes(target.userId)) {
            rm.memberIds.push(target.userId);
          }
        }
        detailMsg = `Added @${target.username} to server ${sp.name}${reasonSuffix}`;
      }
      updatedSpace = sp;
    } else if (params.scope === 'global') {
      if (params.action === 'ban' || params.action === 'kick') {
        target.banned = true;
        this.revokeAllSessionsForUser(target.userId);
        detailMsg = `Globally banned @${target.username}${reasonSuffix}`;
      } else if (params.action === 'unban' || params.action === 'add') {
        target.banned = false;
        detailMsg = `Unbanned @${target.username} globally${reasonSuffix}`;
      }
    } else {
      return { ok: false, error: 'Invalid moderation scope.' };
    }

    const logEntry = this.addAuditLog({
      actorUserId: actor.userId,
      peerUserId: target.userId,
      peerDeviceId: target.deviceId,
      method: 'moderation',
      status: params.action === 'ban' || params.action === 'kick' ? 'warning' : 'verified',
      details: detailMsg,
    });

    this.syncAllSync();
    return {
      ok: true,
      user: this.sanitizeUser(target),
      room: updatedRoom,
      space: updatedSpace,
      verificationLog: logEntry,
    };
  }

  public deleteRoom(roomId: string): boolean {
    if (this.state.rooms.length <= 1) return false;
    this.state.rooms = this.state.rooms.filter((r) => r.roomId !== roomId);
    this.state.events = this.state.events.filter((e) => e.roomId !== roomId);
    for (const sp of this.state.spaces) {
      sp.roomIds = sp.roomIds.filter((id) => id !== roomId);
    }
    this.syncAllSync();
    return true;
  }

  private upsertEventRowIncremental(
    event: TimelineEvent,
    options?: { updateWatermarks?: boolean }
  ) {
    this.lastSyncAt = Date.now();
    this.bumpRevision();
    const wmJson = options?.updateWatermarks
      ? JSON.stringify(this.state.readWatermarks || {})
      : null;

    // 1. Incremental single-row upsert in SQLite WAL + Embedded Postgres/MySQL engines
    for (const dbInst of [this.sqliteDb, this.pgEmbeddedDb, this.mysqlEmbeddedDb]) {
      if (!dbInst) continue;
      try {
        dbInst
          .prepare(
            'INSERT OR REPLACE INTO events (event_id, room_id, sender_id, msgtype, timestamp, payload_json) VALUES (?, ?, ?, ?, ?, ?)'
          )
          .run(
            event.eventId,
            event.roomId,
            event.senderId,
            event.msgtype,
            event.timestamp,
            JSON.stringify(event)
          );
        if (wmJson !== null) {
          dbInst
            .prepare('INSERT OR REPLACE INTO kv_config (k, v) VALUES (?, ?)')
            .run('read_watermarks_json', wmJson);
        }
      } catch {
        // Fallback if schema wasn't initialized on embedded instance
      }
    }
    // 2. Targeted non-blocking incremental SQL upserts for remote PostgreSQL/Neon
    if (this.pgPool && this.pgConnected) {
      this.trackExternalQuery(
        this.pgPool.query(
          `INSERT INTO events (event_id, room_id, sender_id, timestamp, msgtype, payload_json)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (event_id) DO UPDATE SET payload_json = EXCLUDED.payload_json`,
          [
            event.eventId,
            event.roomId,
            event.senderId,
            event.timestamp,
            event.msgtype,
            JSON.stringify(event),
          ]
        )
      );
      if (wmJson !== null) {
        this.trackExternalQuery(
          this.pgPool.query(
            `INSERT INTO kv_config (k, v) VALUES ('read_watermarks_json', $1)
             ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v`,
            [wmJson]
          )
        );
      }
    } else if (this.mysqlPool && this.mysqlConnected) {
      this.enqueueExternalSqlSync();
    }
    // 3. Persist JSON mirror snapshot (debounced when SQLite WAL is active)
    this.scheduleJsonSnapshotWrite();
  }

  public addEvent(event: TimelineEvent): TimelineEvent {
    if (!Array.isArray(event.readBy)) {
      event.readBy = [event.senderId];
    } else if (!event.readBy.includes(event.senderId)) {
      event.readBy.push(event.senderId);
    }
    if (!this.state.readWatermarks || typeof this.state.readWatermarks !== 'object') {
      this.state.readWatermarks = {};
    }
    if (!this.state.readWatermarks[event.roomId]) {
      this.state.readWatermarks[event.roomId] = {};
    }
    this.state.readWatermarks[event.roomId][event.senderId] = Math.max(
      this.state.readWatermarks[event.roomId][event.senderId] || 0,
      event.timestamp
    );
    const senderRecord = this.state.users.find((u) => u.userId === event.senderId);
    if (senderRecord) {
      senderRecord.lastSeenAt = Date.now();
      if (senderRecord.presence === 'offline') {
        senderRecord.presence = 'online';
      }
    }
    if (this.state.typingByRoom?.[event.roomId]?.[event.senderId]) {
      delete this.state.typingByRoom[event.roomId][event.senderId];
    }
    const existingIdx = this.state.events.findIndex((e) => e.eventId === event.eventId);
    if (existingIdx >= 0) {
      this.state.events[existingIdx] = event;
    } else {
      this.state.events.push(event);
    }
    this.upsertEventRowIncremental(event, { updateWatermarks: true });
    return event;
  }

  public deleteEvent(roomId: string, eventId: string): boolean {
    const beforeLen = this.state.events.length;
    this.state.events = this.state.events.filter(
      (e) => !(e.roomId === roomId && e.eventId === eventId)
    );
    if (this.state.events.length === beforeLen) return false;
    this.lastSyncAt = Date.now();
    this.bumpRevision();
    for (const dbInst of [this.sqliteDb, this.pgEmbeddedDb, this.mysqlEmbeddedDb]) {
      if (!dbInst) continue;
      try {
        dbInst
          .prepare('DELETE FROM events WHERE event_id = ? AND room_id = ?')
          .run(eventId, roomId);
      } catch {}
    }
    if (this.pgPool && this.pgConnected) {
      this.trackExternalQuery(
        this.pgPool.query('DELETE FROM events WHERE event_id = $1 AND room_id = $2', [
          eventId,
          roomId,
        ])
      );
    } else if (this.mysqlPool && this.mysqlConnected) {
      this.enqueueExternalSqlSync();
    }
    this.scheduleJsonSnapshotWrite();
    return true;
  }

  public getPaginatedRoomEvents(params: {
    roomId: string;
    beforeTimestamp?: number;
    limit?: number;
  }): PaginatedEventsResponse {
    const pageSize = Math.max(1, Math.min(200, Number(params.limit) || 50));
    const beforeTs =
      typeof params.beforeTimestamp === 'number' && Number.isFinite(params.beforeTimestamp)
        ? params.beforeTimestamp
        : Number.MAX_SAFE_INTEGER;

    // Query directly via indexed SQLite table when available for O(log N) cursor pagination
    if (this.sqliteDb) {
      try {
        const totalRow = this.sqliteDb
          .prepare('SELECT COUNT(*) as cnt FROM events WHERE room_id = ?')
          .get(params.roomId) as { cnt: number } | undefined;
        const totalCount = Number(totalRow?.cnt ?? 0);

        const rows = this.sqliteDb
          .prepare(
            `SELECT payload_json FROM events
             WHERE room_id = ? AND timestamp < ?
             ORDER BY timestamp DESC
             LIMIT ?`
          )
          .all(params.roomId, beforeTs, pageSize + 1) as Array<{ payload_json: string }>;

        const hasMore = rows.length > pageSize;
        const sliced = rows.slice(0, pageSize);
        const events = sliced
          .map((r) => JSON.parse(r.payload_json) as TimelineEvent)
          .reverse();
        const nextCursor = events.length > 0 ? events[0].timestamp : null;

        return {
          roomId: params.roomId,
          events,
          totalCount,
          hasMore,
          nextCursor,
        };
      } catch {
        // Fallback to in-memory filter below
      }
    }

    const roomEvents = this.state.events
      .filter((e) => e.roomId === params.roomId)
      .sort((a, b) => a.timestamp - b.timestamp);
    const totalCount = roomEvents.length;
    const filtered = roomEvents.filter((e) => e.timestamp < beforeTs);
    const hasMore = filtered.length > pageSize;
    const events = filtered.slice(Math.max(0, filtered.length - pageSize));
    const nextCursor = events.length > 0 ? events[0].timestamp : null;

    return {
      roomId: params.roomId,
      events,
      totalCount,
      hasMore,
      nextCursor,
    };
  }

  public registerDeviceEcdhKey(params: {
    userId: string;
    deviceId?: string;
    publicKeyJwk: JsonWebKey;
    pqKemPublicKeyB64?: string;
    pqDsaPublicKeyB64?: string;
    pqAlgorithm?: string;
    fingerprint?: string;
  }): UserProfile | null {
    const u = this.state.users.find((item) => item.userId === params.userId);
    if (!u) return null;
    u.ecdhPublicKeyJwk = params.publicKeyJwk;
    if (typeof params.pqKemPublicKeyB64 === 'string' && params.pqKemPublicKeyB64.trim()) {
      u.pqKemPublicKeyB64 = params.pqKemPublicKeyB64.trim();
    }
    if (typeof params.pqDsaPublicKeyB64 === 'string' && params.pqDsaPublicKeyB64.trim()) {
      u.pqDsaPublicKeyB64 = params.pqDsaPublicKeyB64.trim();
    }
    if (typeof params.pqAlgorithm === 'string' && params.pqAlgorithm.trim()) {
      u.pqAlgorithm = params.pqAlgorithm.trim();
    }
    if (params.deviceId && params.deviceId.trim()) {
      u.deviceId = params.deviceId.trim();
    }
    if (params.fingerprint && params.fingerprint.trim()) {
      u.fingerprint = params.fingerprint.trim();
    }
    this.syncAllSync();
    return this.sanitizeUser(u);
  }

  public storeWrappedRoomKeyEnvelope(envelope: WrappedRoomKeyEnvelope): WrappedRoomKeyEnvelope {
    if (!Array.isArray(this.state.wrappedRoomKeys)) {
      this.state.wrappedRoomKeys = [];
    }
    const existingIdx = this.state.wrappedRoomKeys.findIndex(
      (k) =>
        k.roomId === envelope.roomId &&
        k.sessionId === envelope.sessionId &&
        k.ratchetIndex === envelope.ratchetIndex &&
        k.senderUserId === envelope.senderUserId &&
        k.recipientUserId === envelope.recipientUserId &&
        k.recipientDeviceId === envelope.recipientDeviceId
    );
    if (existingIdx >= 0) {
      this.state.wrappedRoomKeys[existingIdx] = envelope;
    } else {
      this.state.wrappedRoomKeys.push(envelope);
    }
    this.lastSyncAt = Date.now();
    this.bumpRevision();
    const wkJson = JSON.stringify(this.state.wrappedRoomKeys);
    for (const dbInst of [this.sqliteDb, this.pgEmbeddedDb, this.mysqlEmbeddedDb]) {
      if (!dbInst) continue;
      try {
        dbInst
          .prepare('INSERT OR REPLACE INTO kv_config (k, v) VALUES (?, ?)')
          .run('wrapped_room_keys_json', wkJson);
      } catch {}
    }
    if (this.pgPool && this.pgConnected) {
      this.trackExternalQuery(
        this.pgPool.query(
          `INSERT INTO kv_config (k, v) VALUES ('wrapped_room_keys_json', $1)
           ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v`,
          [wkJson]
        )
      );
    } else if (this.mysqlPool && this.mysqlConnected) {
      this.enqueueExternalSqlSync();
    }
    this.scheduleJsonSnapshotWrite();
    return envelope;
  }

  public getWrappedRoomKeyEnvelopes(
    recipientUserId: string,
    roomId?: string
  ): WrappedRoomKeyEnvelope[] {
    const list = this.state.wrappedRoomKeys || [];
    return list.filter(
      (k) =>
        k.recipientUserId === recipientUserId &&
        (!roomId || k.roomId === roomId)
    );
  }

  public findEvent(roomId: string, eventId: string): TimelineEvent | undefined {
    return this.state.events.find((e) => e.roomId === roomId && e.eventId === eventId);
  }

  public saveEvents(changedEvent?: TimelineEvent) {
    if (changedEvent) {
      this.upsertEventRowIncremental(changedEvent);
      return;
    }
    this.syncAllSync();
  }

  public upsertRole(role: ServerRole): ServerRole {
    const idx = this.state.roles.findIndex((r) => r.roleId === role.roleId);
    if (idx >= 0) {
      this.state.roles[idx] = role;
    } else {
      this.state.roles.push(role);
    }
    this.syncAllSync();
    return role;
  }

  public deleteRole(roleId: string): boolean {
    const target = this.state.roles.find((r) => r.roleId === roleId);
    if (!target || target.isDefault) return false;
    this.state.roles = this.state.roles.filter((r) => r.roleId !== roleId);
    for (const u of this.state.users) {
      u.roleIds = u.roleIds.filter((id) => id !== roleId);
    }
    this.syncAllSync();
    return true;
  }

  public addSticker(sticker: StickerItem): StickerItem {
    this.state.stickers.push(sticker);
    this.syncAllSync();
    return sticker;
  }

  public deleteSticker(stickerId: string): boolean {
    const before = this.state.stickers.length;
    this.state.stickers = this.state.stickers.filter((s) => s.stickerId !== stickerId);
    this.syncAllSync();
    return this.state.stickers.length < before;
  }

  public addGif(gif: GifItem): GifItem {
    this.state.gifs.unshift(gif);
    this.syncAllSync();
    return gif;
  }

  public deleteGif(gifId: string): boolean {
    const before = this.state.gifs.length;
    this.state.gifs = this.state.gifs.filter((g) => g.gifId !== gifId);
    this.syncAllSync();
    return this.state.gifs.length < before;
  }

  public addAuditLog(params: Omit<VerificationLog, 'id' | 'timestamp'>): VerificationLog {
    const log: VerificationLog = {
      id: `log_${crypto.randomBytes(5).toString('hex')}`,
      timestamp: Date.now(),
      ...params,
    };
    this.state.verificationLogs.unshift(log);
    this.syncAllSync();
    return log;
  }

  public exportSnapshot(): TiziDatabaseSnapshot {
    return {
      ...this.state,
      activeDriver: this.activeDriver,
      postgresUrl: maskUrl(this.postgresUrl),
      mysqlUrl: maskUrl(this.mysqlUrl),
    };
  }
}
