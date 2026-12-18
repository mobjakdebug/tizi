import express from 'express';
import crypto from 'crypto';
import type {
  AttachmentMetadata,
  BootstrapResponse,
  CallParticipantState,
  DatabaseDriverType,
  EncryptedWirePayload,
  GifItem,
  PollData,
  ServerRole,
  StickerItem,
  TimelineEvent,
  UserProfile,
  WebRtcSignalPacket,
} from '../shared/types.js';
import { computeEffectivePermissions } from '../shared/mediaCatalog.js';
import { isServerlessEnvironment, TiziDatabase } from './db.js';
import { apiSecurity, extractBearerToken, isAdministrator, canAccessRoom, publicDatabaseStatus, scopeWorkspacePayload } from './security.js';
import { isAllowedBrowserOrigin } from './requestOrigin.js';

export interface CreateTiziAppOptions {
  db?: TiziDatabase;
  broadcast?: (payload: Record<string, unknown>) => void;
  flushBeforeResponse?: boolean;
}

export interface CreateTiziAppResult {
  app: express.Express;
  db: TiziDatabase;
  callsByRoom: Record<string, CallParticipantState[]>;
  broadcast: (payload: Record<string, unknown>) => void;
}

export function sanitizeTextInput(raw?: string, maxLen = 4000): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/\bon\w+\s*=/gi, '')
    .slice(0, maxLen)
    .trim();
}

export function sanitizeSafeUrl(raw?: string): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  const trimmed = String(raw).trim();
  if (!trimmed) return '';
  if (/^(javascript|vbscript|file):/i.test(trimmed)) {
    return undefined;
  }
  if (/^data:/i.test(trimmed)) {
    if (
      /^data:(image\/(png|jpe?g|gif|webp|avif|bmp|ico)|audio\/[a-z0-9.+-]+|video\/[a-z0-9.+-]+);base64,/i.test(
        trimmed
      )
    ) {
      return trimmed;
    }
    return undefined;
  }
  return trimmed;
}

function extractToken(req: express.Request): string | undefined {
  return extractBearerToken(req);
}

export function createTiziApp(options: CreateTiziAppOptions = {}): CreateTiziAppResult {
  const db = options.db || new TiziDatabase();
  const broadcast = options.broadcast || (() => {});

  // Sliding-window rate limiter per IP + endpoint bucket
  const rateBuckets = new Map<string, number[]>();
  function checkRateLimit(key: string, maxRequests: number, windowMs = 60000): boolean {
    const now = Date.now();
    if (rateBuckets.size > 5000) {
      for (const [bucket, times] of rateBuckets) {
        if (!times.length || now - times[times.length - 1] >= windowMs) rateBuckets.delete(bucket);
      }
      if (rateBuckets.size > 5000 && !rateBuckets.has(key)) return false;
    }
    const timestamps = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
    if (timestamps.length >= maxRequests) {
      rateBuckets.set(key, timestamps);
      return false;
    }
    timestamps.push(now);
    rateBuckets.set(key, timestamps);
    return true;
  }

  function isAdminActor(user: UserProfile | null): boolean {
    return Boolean(user && (user.powerLevel >= 100 || user.roleIds?.includes('role_admin')));
  }

  function requireAuth(req: express.Request, res: express.Response): UserProfile | null {
    const actor = db.getUserByToken(extractToken(req));
    if (!actor) {
      res.status(401).json({ error: 'Authentication required' });
      return null;
    }
    return actor;
  }

  function requireRoomAccess(
    actor: UserProfile,
    roomId: string,
    res: express.Response
  ): ReturnType<typeof db.getRooms>[number] | null {
    const room = db.getRooms().find((r) => r.roomId === roomId);
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return null;
    }
    const allowedRooms = db.getRoomsForUser(actor);
    if (!allowedRooms.some((r) => r.roomId === roomId)) {
      res.status(403).json({ error: `Access denied for #${room.name}.` });
      return null;
    }
    return room;
  }

  function buildBootstrap(token?: string): BootstrapResponse {
    const currentUser = db.getUserByToken(token);
    const isAdmin = Boolean(currentUser && isAdministrator(db, currentUser));
    return {
      authenticated: Boolean(currentUser),
      currentUser,
      users: currentUser ? db.getPublicUsers() : [],
      spaces: currentUser ? db.getSpacesForUser(currentUser) : [],
      rooms: currentUser ? db.getRoomsForUser(currentUser) : [],
      roles: currentUser ? db.getRoles() : [],
      stickers: currentUser ? db.getStickers() : [],
      gifs: currentUser ? db.getGifs() : [],
      eventsByRoom: currentUser ? db.getEventsByRoom(currentUser) : {},
      readWatermarks: currentUser ? db.getReadWatermarksForUser(currentUser) : {},
      typingByRoom: currentUser ? db.getTypingByRoomForUser(currentUser) : {},
      callsByRoom: currentUser ? Object.fromEntries(Object.entries(db.getCallsByRoom()).filter(([id]) => canAccessRoom(db, currentUser, id))) : {},
      verificationLogs: isAdmin ? db.getVerificationLogs() : [],
      dbStatus: isAdmin ? db.getStatus() : publicDatabaseStatus(db),
      securityPolicy: db.getSecurityPolicy(isAdmin),
      joinRequests: currentUser ? db.getJoinRequests().filter((request) => isAdmin || request.userId === currentUser.userId) : [],
      discoverableSpaces: currentUser ? db.getDiscoverableSpacesForUser(currentUser) : [],
      discoverableRooms: currentUser ? db.getDiscoverableRoomsForUser(currentUser) : [],
    };
  }

  const app = express();
  app.disable('x-powered-by');
  // Keep route matching identical to authorization policy matching.
  app.set('case sensitive routing', true);
  app.set('strict routing', true);
  if (process.env.TRUST_PROXY_HOPS && /^\d+$/.test(process.env.TRUST_PROXY_HOPS)) {
    app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS));
  }
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Permissions-Policy', 'microphone=(self), camera=(self), display-capture=(self), geolocation=()');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; connect-src 'self' ws: wss: https:; font-src 'self' data: https:; frame-ancestors 'none'; object-src 'none'; base-uri 'self'"
    );
    res.setHeader('X-XSS-Protection', '0');
    next();
  });
  app.use(express.json({ limit: '25mb' }));
  app.use('/api', (req, res, next) => {
    const origin = req.get('origin');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && origin && !isAllowedBrowserOrigin(origin, { host: req.get('host'), protocol: req.protocol })) {
      res.status(403).json({ error: 'Cross-origin requests are not allowed.' });
      return;
    }
    if (req.body === undefined) req.body = {};
    next();
  });

  // In serverless environments (Vercel), sync latest remote snapshot before handling the request
  // and flush any queued Postgres/MySQL snapshot writes before finishing the HTTP response.
  if (options.flushBeforeResponse) {
    app.use('/api', async (_req, res, next) => {
      try {
        await db.syncBeforeServerlessRequest();
      } catch {
        // Continue with in-memory state if remote check transiently fails
      }
      const origEnd = res.end.bind(res) as (...args: unknown[]) => express.Response;
      let flushed = false;
      (res as unknown as { end: (...args: unknown[]) => express.Response }).end = (
        ...args: unknown[]
      ) => {
        if (flushed) {
          return origEnd(...args);
        }
        flushed = true;
        if (db.hasExternalSqlPool()) {
          db.flushExternalSqlAsync()
            .catch(() => {})
            .finally(() => {
              origEnd(...args);
            });
          return res;
        }
        return origEnd(...args);
      };
      next();
    });
  }

  app.use('/api', apiSecurity(db));
  app.use('/api', (req, res, next) => {
    const actor = db.getUserByToken(extractToken(req));
    if (actor && !isAdministrator(db, actor)) {
      const json = res.json.bind(res);
      res.json = ((payload: Record<string, unknown>) => json(scopeWorkspacePayload(db, actor, payload) || {})) as typeof res.json;
    }
    next();
  });

  // --- Health ---
  app.get('/api/health', (_req, res) => {
    const status = db.getStatus();
    res.json({
      ok: true,
      serverless: isServerlessEnvironment(),
      activeDriver: status.activeDriver,
      externalSqlConnected: db.hasExternalSqlPool(),
      timestamp: Date.now(),
    });
  });

  // --- Bootstrap & Call Endpoints ---
  app.get('/api/bootstrap', (req, res) => {
    const token = extractToken(req);
    res.json(buildBootstrap(token));
  });

  app.post('/api/rooms/:roomId/call', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId } = req.params;
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;
    const { action, muted, deafened, cameraOn, screenSharing, speaking } = req.body as {
      action?: 'join_or_update' | 'leave';
      muted?: boolean;
      deafened?: boolean;
      cameraOn?: boolean;
      screenSharing?: boolean;
      speaking?: boolean;
    };

    const participants = db.updateCallParticipant({
      roomId,
      userId: actor.userId,
      action,
      muted,
      deafened,
      cameraOn,
      screenSharing,
      speaking,
    });

    broadcast({
      type: 'call_updated',
      roomId,
      participants,
    });
    res.json({ roomId, participants });
  });

  app.post('/api/rooms/call', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId, action, muted, deafened, cameraOn, screenSharing, speaking } = req.body as {
      roomId?: string;
      action?: 'join_or_update' | 'leave';
      muted?: boolean;
      deafened?: boolean;
      cameraOn?: boolean;
      screenSharing?: boolean;
      speaking?: boolean;
    };
    if (!roomId) {
      res.status(400).json({ error: 'roomId is required' });
      return;
    }
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;

    const participants = db.updateCallParticipant({
      roomId,
      userId: actor.userId,
      action,
      muted,
      deafened,
      cameraOn,
      screenSharing,
      speaking,
    });

    broadcast({
      type: 'call_updated',
      roomId,
      participants,
    });
    res.json({ roomId, participants });
  });

  app.post('/api/rooms/:roomId/read', (req, res) => {
    const actor = db.getUserByToken(extractToken(req));
    if (!actor) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const { roomId } = req.params;
    const allowedRooms = db.getRoomsForUser(actor);
    if (!allowedRooms.some((r) => r.roomId === roomId)) {
      res.status(403).json({ error: 'Access denied for this room' });
      return;
    }
    const { timestamp } = (req.body || {}) as { timestamp?: number };
    const result = db.markRoomRead({
      roomId,
      userId: actor.userId,
      upToTimestamp: timestamp,
    });
    if (result.changed) {
      broadcast({
        type: 'room_read',
        roomId,
        userId: actor.userId,
        lastReadAt: result.lastReadAt,
        updatedEventIds: result.updatedEvents.map((e) => e.eventId),
      });
    }
    res.json({ ok: true, roomId, userId: actor.userId, lastReadAt: result.lastReadAt, unreadCount: 0 });
  });

  app.post('/api/rooms/read', (req, res) => {
    const actor = db.getUserByToken(extractToken(req));
    if (!actor) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const { roomId, timestamp } = (req.body || {}) as { roomId?: string; timestamp?: number };
    if (!roomId) {
      res.status(400).json({ error: 'roomId is required' });
      return;
    }
    const allowedRooms = db.getRoomsForUser(actor);
    if (!allowedRooms.some((r) => r.roomId === roomId)) {
      res.status(403).json({ error: 'Access denied for this room' });
      return;
    }
    const result = db.markRoomRead({
      roomId,
      userId: actor.userId,
      upToTimestamp: timestamp,
    });
    if (result.changed) {
      broadcast({
        type: 'room_read',
        roomId,
        userId: actor.userId,
        lastReadAt: result.lastReadAt,
        updatedEventIds: result.updatedEvents.map((e) => e.eventId),
      });
    }
    res.json({ ok: true, roomId, userId: actor.userId, lastReadAt: result.lastReadAt, unreadCount: 0 });
  });

  app.post('/api/rooms/typing', (req, res) => {
    const actor = db.getUserByToken(extractToken(req));
    if (!actor) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const { roomId, isTyping } = (req.body || {}) as { roomId?: string; isTyping?: boolean };
    if (!roomId) {
      res.status(400).json({ error: 'roomId is required' });
      return;
    }
    const allowedRooms = db.getRoomsForUser(actor);
    if (!allowedRooms.some((r) => r.roomId === roomId)) {
      res.status(403).json({ error: 'Access denied for this room' });
      return;
    }
    const typingUsers = db.setTypingState({
      roomId,
      userId: actor.userId,
      displayName: actor.displayName,
      isTyping: Boolean(isTyping),
    });
    broadcast({
      type: 'typing',
      roomId,
      userId: actor.userId,
      displayName: actor.displayName,
      isTyping: Boolean(isTyping),
    });
    res.json({ ok: true, roomId, typingUsers });
  });

  app.post('/api/users/heartbeat', (req, res) => {
    const actor = db.getUserByToken(extractToken(req));
    if (!actor) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const { presence } = (req.body || {}) as { presence?: UserProfile['presence'] };
    const updated = db.touchUserActivity(actor.userId, presence);
    const users = db.getPublicUsers();
    broadcast({ type: 'user_updated', user: updated, users });
    res.json({ ok: true, user: updated, users });
  });

  app.get('/api/auth/policy', (_req, res) => {
    const policy = db.getSecurityPolicy(false);
    res.json({
      ...policy,
      isFirstUser: db.getPublicUsers().length === 0,
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const clientIp = req.ip || 'local';
    const maxRate = db.getSecurityPolicy(false).rateLimitPerMinute || 90;
    if (!checkRateLimit(`reg:${clientIp}`, Math.min(10, Math.floor(maxRate / 2)))) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({ error: 'Too many registration attempts. Please wait a moment.' });
      return;
    }
    try {
      const {
        username,
        displayName,
        password,
        avatarColor,
        bio,
        registrationKey,
        joinReason,
      } = req.body as {
        username?: string;
        displayName?: string;
        password?: string;
        avatarColor?: string;
        bio?: string;
        registrationKey?: string;
        joinReason?: string;
      };
      const { user, token } = db.registerUser({
        username: sanitizeTextInput(username, 64),
        displayName: sanitizeTextInput(displayName, 80),
        password: password || '',
        avatarColor,
        bio: sanitizeTextInput(bio, 300),
        registrationKey: registrationKey?.trim(),
        joinReason: sanitizeTextInput(joinReason, 300),
      });
      broadcast({
        type: 'users_updated',
        users: db.getPublicUsers(),
        spaces: db.getSpaces(),
        rooms: db.getRooms(),
        joinRequests: db.getJoinRequests(),
        verificationLogs: db.getVerificationLogs(),
        dbStatus: db.getStatus(),
      });
      res.status(201).json({
        user,
        token,
        bootstrap: buildBootstrap(token),
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Registration failed',
      });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const clientIp = req.ip || 'local';
    const maxRate = db.getSecurityPolicy(false).rateLimitPerMinute || 90;
    if (!checkRateLimit(`login:${clientIp}`, Math.min(10, maxRate))) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute.' });
      return;
    }
    try {
      const { username, password } = req.body as {
        username?: string;
        password?: string;
      };
      const { user, token } = db.loginUser({
        username: username || '',
        password: password || '',
        clientIp,
      });
      broadcast({
        type: 'users_updated',
        users: db.getPublicUsers(),
        spaces: db.getSpaces(),
        rooms: db.getRooms(),
        joinRequests: db.getJoinRequests(),
        verificationLogs: db.getVerificationLogs(),
        dbStatus: db.getStatus(),
      });
      res.json({
        user,
        token,
        bootstrap: buildBootstrap(token),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login failed';
      const status = /temporarily locked|too many failed/i.test(msg) ? 429 : 401;
      res.status(status).json({
        error: msg,
      });
    }
  });

  app.post('/api/auth/resume', (req, res) => {
    try {
      const { token: bodyToken, username, userId, displayName, avatarColor } = req.body as {
        token?: string;
        username?: string;
        userId?: string;
        displayName?: string;
        avatarColor?: string;
      };
      const headerToken = extractToken(req);
      const { user, token } = db.resumeSavedAccount({
        token: bodyToken || headerToken,
        username,
        userId,
        displayName,
        avatarColor,
      });
      broadcast({
        type: 'users_updated',
        users: db.getPublicUsers(),
        spaces: db.getSpaces(),
        rooms: db.getRooms(),
        joinRequests: db.getJoinRequests(),
        verificationLogs: db.getVerificationLogs(),
        dbStatus: db.getStatus(),
      });
      res.json({
        user,
        token,
        bootstrap: buildBootstrap(token),
      });
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Failed to resume saved session',
      });
    }
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const clientIp = req.ip || 'local';
    if (!checkRateLimit(`reset:${clientIp}`, 12)) {
      res.status(429).json({ error: 'Too many password reset attempts. Please wait a moment.' });
      return;
    }
    const actor = db.getUserByToken(extractToken(req));
    if (!actor) {
      res.status(401).json({ error: 'Sign in to change your password. Ask the server owner if you cannot sign in.' });
      return;
    }
    if (!checkRateLimit(`password:${actor.userId}`, 5)) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({ error: 'Too many password change attempts. Try again in a minute.' });
      return;
    }
    try {
      const { username, newPassword, currentPassword } = req.body as {
        username?: string;
        newPassword?: string;
        currentPassword?: string;
      };
      const targetUsername = username || actor.username;
      const target = db.getPublicUsers().find((user) => user.username === targetUsername || user.userId === targetUsername);
      const changingOwnPassword = target?.userId === actor.userId;
      if (!changingOwnPassword && !isAdministrator(db, actor)) {
        res.status(403).json({ error: 'You can only change your own password.' });
        return;
      }
      if (!changingOwnPassword && actor.powerLevel < 100 && (!target || target.powerLevel >= actor.powerLevel)) {
        res.status(403).json({ error: 'You cannot reset credentials for an account at or above your own power level.' });
        return;
      }
      if (changingOwnPassword && !db.verifyUserPassword(actor.userId, currentPassword || '')) {
        res.status(403).json({ error: 'Enter your current password to confirm this change.' });
        return;
      }
      const { user, token } = db.resetUserPassword({
        username: targetUsername,
        newPassword: newPassword || '',
        actorUserId: actor.userId,
      });
      if (!changingOwnPassword) {
        // An administrator resets credentials, but never receives the member's session.
        db.logoutToken(token);
        res.json({ ok: true, user });
        return;
      }
      res.json({
        user,
        token,
        bootstrap: buildBootstrap(token),
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Password reset failed',
      });
    }
  });

  app.post('/api/auth/revoke-sessions', (req, res) => {
    const token = extractToken(req);
    const actor = db.getUserByToken(token);
    if (!actor) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    const targetUserId =
      actor.powerLevel >= 100 && typeof req.body?.userId === 'string'
        ? req.body.userId
        : actor.userId;
    const keepToken = targetUserId === actor.userId ? token : undefined;
    const revokedCount = db.revokeAllSessionsForUser(targetUserId, keepToken);
    res.json({ ok: true, revokedCount, dbStatus: db.getStatus() });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractToken(req);
    if (token) {
      db.logoutToken(token);
    }
    res.json({ ok: true });
  });

  // --- Spaces (Servers / Groups) ---
  app.post('/api/spaces', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    if (actor.approvalStatus === 'pending' || actor.approvalStatus === 'rejected') {
      res.status(403).json({ error: 'Account approval is required before creating a server.' });
      return;
    }
    const { name, topic, avatarText, avatarUrl, bannerUrl, bannerGradient } = req.body as {
      name?: string;
      topic?: string;
      avatarText?: string;
      avatarUrl?: string;
      bannerUrl?: string;
      bannerGradient?: string;
    };
    if (!name || !name.trim()) {
      res.status(400).json({ error: 'Space name is required' });
      return;
    }
    const { space, defaultRoom } = db.createSpace({
      name: sanitizeTextInput(name, 80),
      topic: sanitizeTextInput(topic, 280),
      avatarText: sanitizeTextInput(avatarText, 8),
      avatarUrl: sanitizeSafeUrl(avatarUrl),
      bannerUrl: sanitizeSafeUrl(bannerUrl),
      bannerGradient,
      ownerId: actor.userId,
    });
    broadcast({
      type: 'space_created',
      space,
      defaultRoom,
      spaces: db.getSpaces(),
      rooms: db.getRooms(),
      dbStatus: db.getStatus(),
    });
    res.status(201).json({ space, defaultRoom });
  });

  app.patch('/api/spaces/:spaceId', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { spaceId } = req.params;
    const targetSpace = db.getSpaces().find((s) => s.spaceId === spaceId);
    if (!targetSpace) {
      res.status(404).json({ error: 'Space not found' });
      return;
    }
    const perms = computeEffectivePermissions(actor.powerLevel, actor.roleIds || [], db.getRoles());
    if (!isAdminActor(actor) && !perms.manageRooms && targetSpace.ownerId !== actor.userId) {
      res.status(403).json({ error: 'Insufficient permissions to modify this server' });
      return;
    }
    const patch = { ...(req.body || {}) };
    if (patch.avatarUrl !== undefined) patch.avatarUrl = sanitizeSafeUrl(patch.avatarUrl);
    if (patch.bannerUrl !== undefined) patch.bannerUrl = sanitizeSafeUrl(patch.bannerUrl);
    const updated = db.updateSpace(spaceId, patch);
    if (!updated) {
      res.status(404).json({ error: 'Space not found' });
      return;
    }
    broadcast({ type: 'space_updated', space: updated, spaces: db.getSpaces() });
    res.json(updated);
  });

  app.delete('/api/spaces/:spaceId', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { spaceId } = req.params;
    const targetSpace = db.getSpaces().find((s) => s.spaceId === spaceId);
    if (!targetSpace) {
      res.status(404).json({ error: 'Server not found' });
      return;
    }
    const actorPerms = computeEffectivePermissions(
      actor.powerLevel,
      actor.roleIds || [],
      db.getRoles()
    );
    const canDelete =
      actor.powerLevel >= 100 ||
      actor.roleIds?.includes('role_admin') ||
      actorPerms.manageRooms ||
      targetSpace.ownerId === actor.userId;
    if (!canDelete) {
      res.status(403).json({ error: 'Insufficient permissions to delete this server' });
      return;
    }
    const ok = db.deleteSpace(spaceId);
    if (!ok) {
      res.status(404).json({ error: 'Server not found' });
      return;
    }
    db.addAuditLog({
      actorUserId: actor.userId,
      peerUserId: spaceId,
      peerDeviceId: 'SERVER_ADMIN',
      method: 'admin-action',
      status: 'verified',
      details: `Deleted server ${targetSpace.name} (${spaceId})`,
    });
    broadcast({
      type: 'spaces_updated',
      spaces: db.getSpaces(),
      rooms: db.getRooms(),
      dbStatus: db.getStatus(),
    });
    res.json({
      ok: true,
      spaces: db.getSpacesForUser(actor),
      rooms: db.getRoomsForUser(actor),
      dbStatus: db.getStatus(),
    });
  });

  app.post('/api/spaces/update', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { spaceId, ...patch } = req.body as { spaceId?: string } & Record<string, unknown>;
    if (!spaceId) {
      res.status(400).json({ error: 'spaceId is required' });
      return;
    }
    const targetSpace = db.getSpaces().find((s) => s.spaceId === spaceId);
    if (!targetSpace) {
      res.status(404).json({ error: 'Space not found' });
      return;
    }
    const perms = computeEffectivePermissions(actor.powerLevel, actor.roleIds || [], db.getRoles());
    if (!isAdminActor(actor) && !perms.manageRooms && targetSpace.ownerId !== actor.userId) {
      res.status(403).json({ error: 'Insufficient permissions to modify this server' });
      return;
    }
    if (typeof patch.avatarUrl === 'string' || patch.avatarUrl === null) {
      patch.avatarUrl = sanitizeSafeUrl(patch.avatarUrl as string | undefined);
    }
    if (typeof patch.bannerUrl === 'string' || patch.bannerUrl === null) {
      patch.bannerUrl = sanitizeSafeUrl(patch.bannerUrl as string | undefined);
    }
    const updated = db.updateSpace(spaceId, patch);
    if (!updated) {
      res.status(404).json({ error: 'Space not found' });
      return;
    }
    broadcast({ type: 'space_updated', space: updated, spaces: db.getSpaces() });
    res.json(updated);
  });

  app.post('/api/spaces/delete', (req, res) => {
    const actor = db.getUserByToken(extractToken(req));
    if (!actor) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const { spaceId } = req.body as { spaceId?: string };
    if (!spaceId) {
      res.status(400).json({ error: 'spaceId is required' });
      return;
    }
    const targetSpace = db.getSpaces().find((s) => s.spaceId === spaceId);
    if (!targetSpace) {
      res.status(404).json({ error: 'Server not found' });
      return;
    }
    const actorPerms = computeEffectivePermissions(
      actor.powerLevel,
      actor.roleIds || [],
      db.getRoles()
    );
    const canDelete =
      actor.powerLevel >= 100 ||
      actor.roleIds?.includes('role_admin') ||
      actorPerms.manageRooms ||
      targetSpace.ownerId === actor.userId;
    if (!canDelete) {
      res.status(403).json({ error: 'Insufficient permissions to delete this server' });
      return;
    }
    const ok = db.deleteSpace(spaceId);
    if (!ok) {
      res.status(404).json({ error: 'Server not found' });
      return;
    }
    db.addAuditLog({
      actorUserId: actor.userId,
      peerUserId: spaceId,
      peerDeviceId: 'SERVER_ADMIN',
      method: 'admin-action',
      status: 'verified',
      details: `Deleted server ${targetSpace.name} (${spaceId})`,
    });
    broadcast({
      type: 'spaces_updated',
      spaces: db.getSpaces(),
      rooms: db.getRooms(),
      dbStatus: db.getStatus(),
    });
    res.json({
      ok: true,
      spaces: db.getSpacesForUser(actor),
      rooms: db.getRoomsForUser(actor),
      dbStatus: db.getStatus(),
    });
  });

  // --- Rooms & DMs ---
  app.post('/api/rooms', (req, res) => {
    const actor = db.getUserByToken(extractToken(req));
    if (!actor) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const {
      name,
      topic,
      category,
      sortOrder,
      categoryOrder,
      spaceId,
      isDirect,
      directUserId,
      joinRule,
      bannerGradient,
      bannerUrl,
    } = req.body as {
      name?: string;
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
    };

    if (!name || !name.trim()) {
      res.status(400).json({ error: 'Room name is required' });
      return;
    }

    const newRoom = db.createRoom({
      name: sanitizeTextInput(name, 80),
      topic: sanitizeTextInput(topic, 280),
      category: sanitizeTextInput(category, 60) || 'Text Channels',
      sortOrder: typeof sortOrder === 'number' ? sortOrder : undefined,
      categoryOrder: typeof categoryOrder === 'number' ? categoryOrder : undefined,
      spaceId,
      isDirect,
      directUserId,
      joinRule,
      bannerGradient,
      bannerUrl,
      creatorId: actor.userId,
    });

    broadcast({
      type: 'room_created',
      room: newRoom,
      spaces: db.getSpaces(),
      rooms: db.getRooms(),
      dbStatus: db.getStatus(),
    });
    res.status(201).json(newRoom);
  });

  app.post('/api/rooms/reorder', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const perms = computeEffectivePermissions(actor.powerLevel, actor.roleIds || [], db.getRoles());
    const { spaceId, roomOrders, categoryLevels, customCategories } = req.body as {
      spaceId?: string | null;
      roomOrders?: Array<{
        roomId: string;
        category?: string;
        sortOrder: number;
        categoryOrder?: number;
      }>;
      categoryLevels?: Record<string, number>;
      customCategories?: string[];
    };
    const sp = spaceId ? db.getSpaces().find((s) => s.spaceId === spaceId) : undefined;
    if (!isAdminActor(actor) && !perms.manageRooms && (!sp || sp.ownerId !== actor.userId)) {
      res.status(403).json({ error: 'Insufficient permissions to reorder channels' });
      return;
    }
    const result = db.reorderRoomsAndCategories({
      spaceId,
      roomOrders,
      categoryLevels,
      customCategories,
    });
    broadcast({
      type: 'rooms_updated',
      rooms: result.rooms,
      spaces: result.spaces,
      dbStatus: db.getStatus(),
    });
    res.json(result);
  });

  app.patch('/api/rooms/:roomId', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId } = req.params;
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;
    const perms = computeEffectivePermissions(actor.powerLevel, actor.roleIds || [], db.getRoles());
    const isOnlyFavToggle =
      Object.keys(req.body || {}).length === 1 && typeof req.body?.isFavorite === 'boolean';
    if (!isOnlyFavToggle && !isAdminActor(actor) && !perms.manageRooms && !room.isDirect) {
      res.status(403).json({ error: 'Insufficient permissions to update this channel' });
      return;
    }
    const patch = { ...(req.body || {}) };
    if (patch.avatarUrl !== undefined) patch.avatarUrl = sanitizeSafeUrl(patch.avatarUrl);
    if (patch.bannerUrl !== undefined) patch.bannerUrl = sanitizeSafeUrl(patch.bannerUrl);
    const updated = db.updateRoom(roomId, patch);
    if (!updated) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    broadcast({ type: 'room_updated', room: updated, rooms: db.getRooms() });
    res.json(updated);
  });

  app.delete('/api/rooms/:roomId', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId } = req.params;
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;
    const perms = computeEffectivePermissions(actor.powerLevel, actor.roleIds || [], db.getRoles());
    if (!isAdminActor(actor) && !perms.manageRooms && !room.isDirect) {
      res.status(403).json({ error: 'Insufficient permissions to delete this channel' });
      return;
    }
    const ok = db.deleteRoom(roomId);
    if (!ok) {
      res.status(400).json({ error: 'Cannot delete the last remaining room' });
      return;
    }
    broadcast({
      type: 'rooms_updated',
      rooms: db.getRooms(),
      spaces: db.getSpaces(),
      dbStatus: db.getStatus(),
    });
    res.json({ ok: true });
  });

  app.post('/api/rooms/update', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId, ...patch } = req.body as { roomId?: string } & Record<string, unknown>;
    if (!roomId) {
      res.status(400).json({ error: 'roomId is required' });
      return;
    }
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;
    const perms = computeEffectivePermissions(actor.powerLevel, actor.roleIds || [], db.getRoles());
    const isOnlyFavToggle =
      Object.keys(patch).length === 1 && typeof patch.isFavorite === 'boolean';
    if (!isOnlyFavToggle && !isAdminActor(actor) && !perms.manageRooms && !room.isDirect) {
      res.status(403).json({ error: 'Insufficient permissions to update this channel' });
      return;
    }
    if (typeof patch.avatarUrl === 'string' || patch.avatarUrl === null) {
      patch.avatarUrl = sanitizeSafeUrl(patch.avatarUrl as string | undefined);
    }
    if (typeof patch.bannerUrl === 'string' || patch.bannerUrl === null) {
      patch.bannerUrl = sanitizeSafeUrl(patch.bannerUrl as string | undefined);
    }
    const updated = db.updateRoom(roomId, patch);
    if (!updated) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    broadcast({ type: 'room_updated', room: updated, rooms: db.getRooms() });
    res.json(updated);
  });

  app.post('/api/rooms/delete', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId } = req.body as { roomId?: string };
    if (!roomId) {
      res.status(400).json({ error: 'roomId is required' });
      return;
    }
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;
    const perms = computeEffectivePermissions(actor.powerLevel, actor.roleIds || [], db.getRoles());
    if (!isAdminActor(actor) && !perms.manageRooms && !room.isDirect) {
      res.status(403).json({ error: 'Insufficient permissions to delete this channel' });
      return;
    }
    const ok = db.deleteRoom(roomId);
    if (!ok) {
      res.status(400).json({ error: 'Cannot delete the last remaining room' });
      return;
    }
    broadcast({
      type: 'rooms_updated',
      rooms: db.getRooms(),
      spaces: db.getSpaces(),
      dbStatus: db.getStatus(),
    });
    res.json({ ok: true, rooms: db.getRooms(), spaces: db.getSpaces() });
  });

  // --- Timeline Events (Encrypted Messages, Stickers, GIFs, Files) ---
  app.post('/api/rooms/:roomId/events', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId } = req.params;
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;

    const {
      msgtype = 'm.text',
      encryptedPayload,
      plaintextFallback,
      replyTo,
      forwardedFrom,
      pollData,
      attachment,
      stickerData,
      gifData,
    } = req.body as {
      msgtype?: TimelineEvent['msgtype'];
      encryptedPayload?: EncryptedWirePayload;
      plaintextFallback?: string;
      replyTo?: TimelineEvent['replyTo'];
      forwardedFrom?: TimelineEvent['forwardedFrom'];
      pollData?: PollData;
      attachment?: AttachmentMetadata;
      stickerData?: StickerItem;
      gifData?: GifItem;
    };

    if (!encryptedPayload || !encryptedPayload.ciphertext || !encryptedPayload.iv) {
      res.status(400).json({ error: 'Encrypted payload (ciphertext + iv) is required' });
      return;
    }

    const senderUser = db.getPublicUsers().find((u) => u.userId === actor.userId);
    if (!senderUser || senderUser.banned) {
      res.status(403).json({ error: 'This account has been banned from the server.' });
      return;
    }
    const isRoomAdmin = isAdminActor(senderUser);
    const parentSpace = room.spaceId
      ? db.getSpaces().find((s) => s.spaceId === room.spaceId)
      : undefined;
    if (
      !isRoomAdmin &&
      (room.bannedUserIds?.includes(senderUser.userId) ||
        parentSpace?.bannedUserIds?.includes(senderUser.userId))
    ) {
      res.status(403).json({ error: `You are banned from #${room.name}.` });
      return;
    }
    if (!isRoomAdmin && !room.memberIds.includes(senderUser.userId)) {
      res.status(403).json({ error: `You are no longer a member of #${room.name}.` });
      return;
    }
    const perms = computeEffectivePermissions(
      senderUser.powerLevel,
      senderUser.roleIds || [],
      db.getRoles()
    );
    if (!perms.sendMessages) {
      res.status(403).json({ error: 'Your role does not permit sending messages.' });
      return;
    }
    if ((msgtype === 'm.sticker' || msgtype === 'm.gif') && !perms.sendStickersGifs) {
      res.status(403).json({ error: 'Your role does not permit sending stickers or GIFs.' });
      return;
    }
    if (
      (msgtype === 'm.file' ||
        msgtype === 'm.image' ||
        msgtype === 'm.audio' ||
        msgtype === 'm.video' ||
        attachment) &&
      !perms.attachFiles
    ) {
      res.status(403).json({ error: 'Your role does not permit uploading files or voice recordings.' });
      return;
    }
    if (
      typeof room.minSendPowerLevel === 'number' &&
      senderUser.powerLevel < room.minSendPowerLevel &&
      !perms.manageRooms
    ) {
      res.status(403).json({
        error: `Requires power level ${room.minSendPowerLevel}+ to post in #${room.name}.`,
      });
      return;
    }
    if (
      typeof room.slowmodeSeconds === 'number' &&
      room.slowmodeSeconds > 0 &&
      senderUser.powerLevel < 50
    ) {
      const roomEvents = db.getEventsByRoom()[roomId] || [];
      const lastByUser = [...roomEvents]
        .reverse()
        .find((ev) => ev.senderId === senderUser.userId && !ev.redacted);
      if (lastByUser) {
        const elapsedSec = (Date.now() - lastByUser.timestamp) / 1000;
        if (elapsedSec < room.slowmodeSeconds) {
          const waitSec = Math.ceil(room.slowmodeSeconds - elapsedSec);
          res.status(429).json({
            error: `Slowmode active in #${room.name}: please wait ${waitSec}s before sending another message.`,
          });
          return;
        }
      }
    }

    const safeAttachment = attachment
      ? {
          ...attachment,
          dataUrl: sanitizeSafeUrl(attachment.dataUrl) || '',
        }
      : undefined;

    const newEvent: TimelineEvent = {
      eventId: `$ev_${crypto.randomBytes(8).toString('hex')}`,
      roomId,
      senderId: actor.userId,
      timestamp: Date.now(),
      type: 'm.room.encrypted',
      msgtype,
      encryptedPayload,
      plaintextFallback: undefined,
      replyTo: replyTo ? { ...replyTo, previewText: '[Encrypted message]' } : undefined,
      forwardedFrom,
      pollData,
      bookmarkedBy: [],
      reactions: {},
      attachment: safeAttachment,
      stickerData,
      gifData,
    };

    db.addEvent(newEvent);
    broadcast({ type: 'event_created', roomId, event: newEvent, dbStatus: db.getStatus() });
    res.status(201).json(newEvent);
  });

  app.patch('/api/rooms/:roomId/events/:eventId', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId, eventId } = req.params;
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;
    const target = db.findEvent(roomId, eventId);
    if (!target) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }

    const {
      encryptedPayload,
      plaintextFallback,
      reactionKey,
      pollOptionId,
      closePoll,
      bookmark,
      bookmarkUserId,
    } = req.body as {
      encryptedPayload?: EncryptedWirePayload;
      plaintextFallback?: string;
      reactionKey?: string;
      pollOptionId?: string;
      closePoll?: boolean;
      bookmark?: boolean;
      bookmarkUserId?: string;
    };

    if (encryptedPayload && encryptedPayload.ciphertext) {
      if (target.senderId !== actor.userId && !isAdminActor(actor)) {
        res.status(403).json({ error: 'Cannot edit another member message' });
        return;
      }
      target.encryptedPayload = encryptedPayload;
      target.plaintextFallback = undefined;
      target.editedAt = Date.now();
    }

    if (reactionKey) {
      const current = target.reactions[reactionKey] || [];
      if (current.includes(actor.userId)) {
        target.reactions[reactionKey] = current.filter((u) => u !== actor.userId);
        if (target.reactions[reactionKey].length === 0) {
          delete target.reactions[reactionKey];
        }
      } else {
        target.reactions[reactionKey] = [...current, actor.userId];
      }
    }

    if (pollOptionId && target.pollData && !target.pollData.closed) {
      const voter = actor.userId;
      const allowMultiple = Boolean(target.pollData.allowMultiple);
      target.pollData.options = target.pollData.options.map((opt) => {
        const hasVoted = opt.voterIds.includes(voter);
        if (opt.id === pollOptionId) {
          return {
            ...opt,
            voterIds: hasVoted
              ? opt.voterIds.filter((id) => id !== voter)
              : [...opt.voterIds, voter],
          };
        }
        if (!allowMultiple && hasVoted) {
          return {
            ...opt,
            voterIds: opt.voterIds.filter((id) => id !== voter),
          };
        }
        return opt;
      });
    }

    if (typeof closePoll === 'boolean' && target.pollData) {
      const perms = computeEffectivePermissions(actor.powerLevel, actor.roleIds || [], db.getRoles());
      if (target.senderId !== actor.userId && !isAdminActor(actor) && !perms.manageRooms) {
        res.status(403).json({ error: 'Insufficient permissions to close this poll' });
        return;
      }
      target.pollData.closed = closePoll;
    }

    if (bookmark || bookmarkUserId) {
      const list = target.bookmarkedBy || [];
      target.bookmarkedBy = list.includes(actor.userId)
        ? list.filter((u) => u !== actor.userId)
        : [...list, actor.userId];
    }

    db.saveEvents(target);
    broadcast({ type: 'event_updated', roomId, event: target });
    res.json(target);
  });

  app.delete('/api/rooms/:roomId/events/:eventId', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId, eventId } = req.params;
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;
    const target = db.findEvent(roomId, eventId);
    if (!target) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }

    if (target.senderId !== actor.userId && !isAdminActor(actor)) {
      const perms = computeEffectivePermissions(actor.powerLevel, actor.roleIds || [], db.getRoles());
      if (!perms.deleteOthersMessages) {
        res.status(403).json({ error: 'Your role does not permit deleting messages from other members.' });
        return;
      }
    }

    target.redacted = true;
    target.plaintextFallback = '[Message redacted]';
    target.attachment = undefined;
    target.stickerData = undefined;
    target.gifData = undefined;
    db.saveEvents(target);

    broadcast({ type: 'event_updated', roomId, event: target });
    res.json(target);
  });

  app.post('/api/rooms/:roomId/pin', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId } = req.params;
    const { eventId } = req.body as { eventId?: string };
    const room = requireRoomAccess(actor, roomId, res);
    if (!room || !eventId) {
      if (!eventId && room) {
        res.status(404).json({ error: 'Room or eventId not found' });
      }
      return;
    }

    const perms = computeEffectivePermissions(actor.powerLevel, actor.roleIds || [], db.getRoles());
    if (!perms.pinMessages && !isAdminActor(actor) && !room.isDirect) {
      res.status(403).json({ error: 'Your role does not permit pinning or unpinning messages.' });
      return;
    }

    const pinned = room.pinnedEventIds.includes(eventId)
      ? room.pinnedEventIds.filter((id) => id !== eventId)
      : [...room.pinnedEventIds, eventId];

    const updated = db.updateRoom(roomId, { pinnedEventIds: pinned });
    broadcast({ type: 'room_updated', roomId, room: updated });
    res.json(updated);
  });

  app.post('/api/rooms/:roomId/ratchet', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId } = req.params;
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;

    const nextGen = room.ratchetGeneration + 1;
    const nextSessionId = `pq_ratchet_${crypto.randomBytes(8).toString('hex')}`;
    const updated = db.updateRoom(roomId, {
      ratchetGeneration: nextGen,
      sessionId: nextSessionId,
    });

    const logEntry = db.addAuditLog({
      actorUserId: actor.userId,
      peerUserId: roomId,
      peerDeviceId: nextSessionId,
      method: 'megolm-ratchet',
      status: 'rotated',
      details: `Rotated ML-KEM-1024 session key for #${room.name} to generation #${nextGen}`,
    });

    broadcast({ type: 'room_updated', roomId, room: updated, verificationLog: logEntry });
    res.json({ room: updated, verificationLog: logEntry });
  });

  app.patch('/api/rooms/:roomId/topic', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId } = req.params;
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;
    const perms = computeEffectivePermissions(actor.powerLevel, actor.roleIds || [], db.getRoles());
    if (!isAdminActor(actor) && !perms.manageRooms && !room.isDirect) {
      res.status(403).json({ error: 'Insufficient permissions to update topic' });
      return;
    }
    const { topic, name } = req.body as { topic?: string; name?: string };
    const updated = db.updateRoom(roomId, {
      topic: topic !== undefined ? sanitizeTextInput(topic, 280) : undefined,
      name: name !== undefined ? sanitizeTextInput(name, 80) : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    broadcast({ type: 'room_updated', roomId, room: updated });
    res.json(updated);
  });

  app.post('/api/rooms/:roomId/join', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId } = req.params;
    const { userId, message } = req.body as { userId?: string; message?: string };
    const room = db.getRooms().find((r) => r.roomId === roomId);
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    const isAdmin = isAdminActor(actor);
    const uid = isAdmin && userId ? userId : actor.userId;
    const parentSpace = room.spaceId
      ? db.getSpaces().find((s) => s.spaceId === room.spaceId)
      : undefined;
    if (
      !isAdmin &&
      (room.bannedUserIds?.includes(uid) || parentSpace?.bannedUserIds?.includes(uid))
    ) {
      res.status(403).json({ error: `You are banned from #${room.name}.` });
      return;
    }
    const pol = db.getSecurityPolicy(false);

    if (!isAdmin && uid === actor.userId && (pol.requireJoinApproval || room.joinRule !== 'public')) {
      const joinReq = db.createJoinRequest({
        userId: uid,
        targetType: 'room',
        targetId: roomId,
        message: sanitizeTextInput(message, 280) || `Requesting access to #${room.name}`,
      });
      broadcast({
        type: 'join_requests_updated',
        joinRequests: db.getJoinRequests(),
      });
      res.status(202).json({
        pendingApproval: true,
        joinRequest: joinReq,
        message: `Join request sent to administrators for #${room.name}.`,
      });
      return;
    }

    if (!room.memberIds.includes(uid)) {
      db.updateRoom(roomId, { memberIds: [...room.memberIds, uid] });
      if (room.spaceId) {
        const sp = db.getSpaces().find((s) => s.spaceId === room.spaceId);
        if (sp && !sp.memberIds.includes(uid)) {
          db.updateSpace(sp.spaceId, { memberIds: [...sp.memberIds, uid] });
        }
      }
    }
    const updated = db.getRooms().find((r) => r.roomId === roomId);
    broadcast({
      type: 'room_updated',
      room: updated,
      rooms: db.getRooms(),
      spaces: db.getSpaces(),
    });
    res.json(updated);
  });

  // --- Flat POST Endpoints for Events & Room Actions (Safe for Preview Proxy / Serverless) ---
  app.post('/api/events/send', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const {
      roomId,
      msgtype = 'm.text',
      encryptedPayload,
      plaintextFallback,
      replyTo,
      forwardedFrom,
      pollData,
      attachment,
      stickerData,
      gifData,
    } = req.body as {
      roomId?: string;
      msgtype?: TimelineEvent['msgtype'];
      encryptedPayload?: EncryptedWirePayload;
      plaintextFallback?: string;
      replyTo?: TimelineEvent['replyTo'];
      forwardedFrom?: TimelineEvent['forwardedFrom'];
      pollData?: PollData;
      attachment?: AttachmentMetadata;
      stickerData?: StickerItem;
      gifData?: GifItem;
    };

    if (!roomId) {
      res.status(400).json({ error: 'roomId is required' });
      return;
    }
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;

    if (!encryptedPayload || !encryptedPayload.ciphertext || !encryptedPayload.iv) {
      res.status(400).json({ error: 'Encrypted payload (ciphertext + iv) is required' });
      return;
    }

    const senderUser = db.getPublicUsers().find((u) => u.userId === actor.userId);
    if (!senderUser || senderUser.banned) {
      res.status(403).json({ error: 'This account has been banned from the server.' });
      return;
    }
    const perms = computeEffectivePermissions(
      senderUser.powerLevel,
      senderUser.roleIds || [],
      db.getRoles()
    );
    if (!perms.sendMessages) {
      res.status(403).json({ error: 'Your role does not permit sending messages.' });
      return;
    }
    if ((msgtype === 'm.sticker' || msgtype === 'm.gif') && !perms.sendStickersGifs) {
      res.status(403).json({ error: 'Your role does not permit sending stickers or GIFs.' });
      return;
    }
    if (
      (msgtype === 'm.file' ||
        msgtype === 'm.image' ||
        msgtype === 'm.audio' ||
        msgtype === 'm.video' ||
        attachment) &&
      !perms.attachFiles
    ) {
      res
        .status(403)
        .json({ error: 'Your role does not permit uploading files or voice recordings.' });
      return;
    }
    if (
      typeof room.minSendPowerLevel === 'number' &&
      room.minSendPowerLevel > 0 &&
      senderUser.powerLevel < room.minSendPowerLevel &&
      !perms.manageRooms
    ) {
      res.status(403).json({
        error: `Requires power level ${room.minSendPowerLevel}+ to post in #${room.name}.`,
      });
      return;
    }
    if (
      typeof room.slowmodeSeconds === 'number' &&
      room.slowmodeSeconds > 0 &&
      senderUser.powerLevel < 50
    ) {
      const roomEvents = db.getEventsByRoom()[roomId] || [];
      const lastByUser = [...roomEvents]
        .reverse()
        .find((ev) => ev.senderId === senderUser.userId && !ev.redacted);
      if (lastByUser) {
        const elapsedSec = (Date.now() - lastByUser.timestamp) / 1000;
        if (elapsedSec < room.slowmodeSeconds) {
          const waitSec = Math.ceil(room.slowmodeSeconds - elapsedSec);
          res.status(429).json({
            error: `Slowmode active in #${room.name}: please wait ${waitSec}s before sending another message.`,
          });
          return;
        }
      }
    }

    const safeAttachment = attachment
      ? {
          ...attachment,
          dataUrl: sanitizeSafeUrl(attachment.dataUrl) || '',
        }
      : undefined;

    const newEvent: TimelineEvent = {
      eventId: `$ev_${crypto.randomBytes(8).toString('hex')}`,
      roomId,
      senderId: actor.userId,
      timestamp: Date.now(),
      type: 'm.room.encrypted',
      msgtype,
      encryptedPayload,
      plaintextFallback: undefined,
      replyTo: replyTo ? { ...replyTo, previewText: '[Encrypted message]' } : undefined,
      forwardedFrom,
      pollData,
      bookmarkedBy: [],
      reactions: {},
      attachment: safeAttachment,
      stickerData,
      gifData,
    };

    db.addEvent(newEvent);
    broadcast({ type: 'event_created', roomId, event: newEvent, dbStatus: db.getStatus() });
    res.status(201).json(newEvent);
  });

  app.post('/api/events/update', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const {
      roomId,
      eventId,
      encryptedPayload,
      plaintextFallback,
      reactionKey,
      pollOptionId,
      closePoll,
      bookmark,
      bookmarkUserId,
    } = req.body as {
      roomId?: string;
      eventId?: string;
      encryptedPayload?: EncryptedWirePayload;
      plaintextFallback?: string;
      reactionKey?: string;
      pollOptionId?: string;
      closePoll?: boolean;
      bookmark?: boolean;
      bookmarkUserId?: string;
    };

    if (!roomId || !eventId) {
      res.status(400).json({ error: 'roomId and eventId are required' });
      return;
    }
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;
    const target = db.findEvent(roomId, eventId);
    if (!target) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }

    if (encryptedPayload && encryptedPayload.ciphertext) {
      if (target.senderId !== actor.userId && !isAdminActor(actor)) {
        res.status(403).json({ error: 'Cannot edit another member message' });
        return;
      }
      target.encryptedPayload = encryptedPayload;
      target.plaintextFallback = undefined;
      target.editedAt = Date.now();
    }

    if (reactionKey) {
      const current = target.reactions[reactionKey] || [];
      if (current.includes(actor.userId)) {
        target.reactions[reactionKey] = current.filter((u) => u !== actor.userId);
        if (target.reactions[reactionKey].length === 0) {
          delete target.reactions[reactionKey];
        }
      } else {
        target.reactions[reactionKey] = [...current, actor.userId];
      }
    }

    if (pollOptionId && target.pollData && !target.pollData.closed) {
      const voter = actor.userId;
      const allowMultiple = Boolean(target.pollData.allowMultiple);
      target.pollData.options = target.pollData.options.map((opt) => {
        const hasVoted = opt.voterIds.includes(voter);
        if (opt.id === pollOptionId) {
          return {
            ...opt,
            voterIds: hasVoted
              ? opt.voterIds.filter((id) => id !== voter)
              : [...opt.voterIds, voter],
          };
        }
        if (!allowMultiple && hasVoted) {
          return {
            ...opt,
            voterIds: opt.voterIds.filter((id) => id !== voter),
          };
        }
        return opt;
      });
    }

    if (typeof closePoll === 'boolean' && target.pollData) {
      const perms = computeEffectivePermissions(actor.powerLevel, actor.roleIds || [], db.getRoles());
      if (target.senderId !== actor.userId && !isAdminActor(actor) && !perms.manageRooms) {
        res.status(403).json({ error: 'Insufficient permissions to close this poll' });
        return;
      }
      target.pollData.closed = closePoll;
    }

    if (bookmark || bookmarkUserId) {
      const list = target.bookmarkedBy || [];
      target.bookmarkedBy = list.includes(actor.userId)
        ? list.filter((u) => u !== actor.userId)
        : [...list, actor.userId];
    }

    db.saveEvents(target);
    broadcast({ type: 'event_updated', roomId, event: target });
    res.json(target);
  });

  app.post('/api/events/delete', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId, eventId } = req.body as { roomId?: string; eventId?: string };
    if (!roomId || !eventId) {
      res.status(400).json({ error: 'roomId and eventId are required' });
      return;
    }
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;
    const target = db.findEvent(roomId, eventId);
    if (!target) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }

    if (target.senderId !== actor.userId && !isAdminActor(actor)) {
      const perms = computeEffectivePermissions(
        actor.powerLevel,
        actor.roleIds || [],
        db.getRoles()
      );
      if (!perms.deleteOthersMessages) {
        res
          .status(403)
          .json({ error: 'Your role does not permit deleting messages from other members.' });
        return;
      }
    }

    target.redacted = true;
    target.plaintextFallback = '[Message redacted]';
    target.attachment = undefined;
    target.stickerData = undefined;
    target.gifData = undefined;
    db.saveEvents(target);

    broadcast({ type: 'event_updated', roomId, event: target });
    res.json(target);
  });

  app.post('/api/rooms/pin', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId, eventId } = req.body as { roomId?: string; eventId?: string };
    if (!roomId || !eventId) {
      res.status(400).json({ error: 'roomId and eventId are required' });
      return;
    }
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;

    const perms = computeEffectivePermissions(
      actor.powerLevel,
      actor.roleIds || [],
      db.getRoles()
    );
    if (!perms.pinMessages && !isAdminActor(actor) && !room.isDirect) {
      res.status(403).json({ error: 'Your role does not permit pinning or unpinning messages.' });
      return;
    }

    const pinned = room.pinnedEventIds.includes(eventId)
      ? room.pinnedEventIds.filter((id) => id !== eventId)
      : [...room.pinnedEventIds, eventId];

    const updated = db.updateRoom(roomId, { pinnedEventIds: pinned });
    broadcast({ type: 'room_updated', roomId, room: updated });
    res.json(updated);
  });

  app.post('/api/rooms/ratchet', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId } = req.body as { roomId?: string };
    if (!roomId) {
      res.status(400).json({ error: 'roomId is required' });
      return;
    }
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;

    const nextGen = room.ratchetGeneration + 1;
    const nextSessionId = `pq_ratchet_${crypto.randomBytes(8).toString('hex')}`;
    const updated = db.updateRoom(roomId, {
      ratchetGeneration: nextGen,
      sessionId: nextSessionId,
    });

    const logEntry = db.addAuditLog({
      actorUserId: actor.userId,
      peerUserId: roomId,
      peerDeviceId: nextSessionId,
      method: 'megolm-ratchet',
      status: 'rotated',
      details: `Rotated ML-KEM-1024 session key for #${room.name} to generation #${nextGen}`,
    });

    broadcast({ type: 'room_updated', roomId, room: updated, verificationLog: logEntry });
    res.json({ room: updated, verificationLog: logEntry });
  });

  app.post('/api/rooms/topic', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId, topic, name } = req.body as {
      roomId?: string;
      topic?: string;
      name?: string;
    };
    if (!roomId) {
      res.status(400).json({ error: 'roomId is required' });
      return;
    }
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;
    const perms = computeEffectivePermissions(actor.powerLevel, actor.roleIds || [], db.getRoles());
    if (!isAdminActor(actor) && !perms.manageRooms && !room.isDirect) {
      res.status(403).json({ error: 'Insufficient permissions to update topic' });
      return;
    }
    const updated = db.updateRoom(roomId, {
      topic: topic !== undefined ? sanitizeTextInput(topic, 280) : undefined,
      name: name !== undefined ? sanitizeTextInput(name, 80) : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    broadcast({ type: 'room_updated', roomId, room: updated });
    res.json(updated);
  });

  app.post('/api/rooms/join', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId, userId, message } = req.body as {
      roomId?: string;
      userId?: string;
      message?: string;
    };
    const room = db.getRooms().find((r) => r.roomId === roomId);
    if (!room || !roomId) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    const isAdmin = isAdminActor(actor);
    const uid = isAdmin && userId ? userId : actor.userId;
    const parentSpace = room.spaceId
      ? db.getSpaces().find((s) => s.spaceId === room.spaceId)
      : undefined;
    if (
      !isAdmin &&
      (room.bannedUserIds?.includes(uid) || parentSpace?.bannedUserIds?.includes(uid))
    ) {
      res.status(403).json({ error: `You are banned from #${room.name}.` });
      return;
    }
    const pol = db.getSecurityPolicy(false);

    if (
      !isAdmin &&
      uid === actor.userId &&
      (pol.requireJoinApproval || room.joinRule !== 'public')
    ) {
      const joinReq = db.createJoinRequest({
        userId: uid,
        targetType: 'room',
        targetId: roomId,
        message: sanitizeTextInput(message, 280) || `Requesting access to #${room.name}`,
      });
      broadcast({
        type: 'join_requests_updated',
        joinRequests: db.getJoinRequests(),
      });
      res.status(202).json({
        pendingApproval: true,
        joinRequest: joinReq,
        message: `Join request sent to administrators for #${room.name}.`,
      });
      return;
    }

    if (!room.memberIds.includes(uid)) {
      db.updateRoom(roomId, { memberIds: [...room.memberIds, uid] });
      if (room.spaceId) {
        const sp = db.getSpaces().find((s) => s.spaceId === room.spaceId);
        if (sp && !sp.memberIds.includes(uid)) {
          db.updateSpace(sp.spaceId, { memberIds: [...sp.memberIds, uid] });
        }
      }
    }
    const updated = db.getRooms().find((r) => r.roomId === roomId);
    broadcast({
      type: 'room_updated',
      room: updated,
      rooms: db.getRooms(),
      spaces: db.getSpaces(),
    });
    res.json(updated);
  });

  // --- Join Requests & Security Gate ---
  app.get('/api/join-requests', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const list = isAdminActor(actor)
      ? db.getJoinRequests()
      : db.getJoinRequests().filter((jr) => jr.userId === actor.userId);
    res.json({ joinRequests: list });
  });

  app.post('/api/join-requests', (req, res) => {
    const actor = db.getUserByToken(extractToken(req));
    if (!actor) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const { targetType = 'server', targetId, message } = req.body as {
      targetType?: 'server' | 'space' | 'room';
      targetId?: string;
      message?: string;
    };
    const joinReq = db.createJoinRequest({
      userId: actor.userId,
      targetType,
      targetId: targetId || db.getSpaces()[0]?.spaceId || '!hq:tizi.local',
      message: sanitizeTextInput(message, 280),
    });
    broadcast({
      type: 'join_requests_updated',
      joinRequests: db.getJoinRequests(),
      verificationLogs: db.getVerificationLogs(),
    });
    res.status(201).json({ joinRequest: joinReq, joinRequests: db.getJoinRequests() });
  });

  const requireAdmin = (req: express.Request, res: express.Response): UserProfile | null => {
    const actor = db.getUserByToken(extractToken(req));
    if (!actor) {
      res.status(401).json({ error: 'Authentication required' });
      return null;
    }
    const perms = computeEffectivePermissions(
      actor.powerLevel,
      actor.roleIds || [],
      db.getRoles()
    );
    if (!perms.adminPanel && actor.powerLevel < 100 && !actor.roleIds?.includes('role_admin')) {
      res.status(403).json({ error: 'Administrator privileges required' });
      return null;
    }
    return actor;
  };

  app.post('/api/admin/join-requests/:requestId/resolve', (req, res) => {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const { decision } = req.body as { decision?: 'approved' | 'rejected' };
    if (decision !== 'approved' && decision !== 'rejected') {
      res.status(400).json({ error: 'Decision must be "approved" or "rejected"' });
      return;
    }
    const resolved = db.resolveJoinRequest({
      requestId: req.params.requestId,
      decision,
      adminUserId: actor.userId,
    });
    if (!resolved) {
      res.status(404).json({ error: 'Join request not found' });
      return;
    }
    broadcast({
      type: 'join_requests_updated',
      joinRequests: db.getJoinRequests(),
      users: db.getPublicUsers(),
      spaces: db.getSpaces(),
      rooms: db.getRooms(),
      verificationLogs: db.getVerificationLogs(),
      dbStatus: db.getStatus(),
    });
    res.json({
      ok: true,
      joinRequest: resolved,
      joinRequests: db.getJoinRequests(),
      users: db.getPublicUsers(),
      spaces: db.getSpaces(),
      rooms: db.getRooms(),
    });
  });

  app.get('/api/admin/security-policy', (req, res) => {
    const actor = db.getUserByToken(extractToken(req));
    const isAdmin = Boolean(
      actor && (actor.powerLevel >= 100 || actor.roleIds?.includes('role_admin'))
    );
    res.json(db.getSecurityPolicy(isAdmin));
  });

  app.patch('/api/admin/security-policy', (req, res) => {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const updated = db.updateSecurityPolicy(req.body || {}, actor.userId);
    broadcast({
      type: 'security_policy_updated',
      securityPolicy: db.getSecurityPolicy(false),
      verificationLogs: db.getVerificationLogs(),
    });
    res.json({ ok: true, securityPolicy: updated });
  });

  app.post('/api/admin/security-policy', (req, res) => {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const updated = db.updateSecurityPolicy(req.body || {}, actor.userId);
    broadcast({
      type: 'security_policy_updated',
      securityPolicy: db.getSecurityPolicy(false),
      verificationLogs: db.getVerificationLogs(),
    });
    res.json({ ok: true, securityPolicy: updated });
  });

  app.post('/api/admin/join-requests/resolve', (req, res) => {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const { requestId, decision } = req.body as {
      requestId?: string;
      decision?: 'approved' | 'rejected';
    };
    if (!requestId || (decision !== 'approved' && decision !== 'rejected')) {
      res
        .status(400)
        .json({ error: 'requestId and decision ("approved" or "rejected") are required' });
      return;
    }
    const resolved = db.resolveJoinRequest({
      requestId,
      decision,
      adminUserId: actor.userId,
    });
    if (!resolved) {
      res.status(404).json({ error: 'Join request not found' });
      return;
    }
    broadcast({
      type: 'join_requests_updated',
      joinRequests: db.getJoinRequests(),
      users: db.getPublicUsers(),
      spaces: db.getSpaces(),
      rooms: db.getRooms(),
      verificationLogs: db.getVerificationLogs(),
      dbStatus: db.getStatus(),
    });
    res.json({
      ok: true,
      joinRequest: resolved,
      joinRequests: db.getJoinRequests(),
      users: db.getPublicUsers(),
      spaces: db.getSpaces(),
      rooms: db.getRooms(),
    });
  });

  // --- Roles & Permissions ---
  app.post('/api/roles', (req, res) => {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const role = req.body as ServerRole;
    if (!role || !role.name) {
      res.status(400).json({ error: 'Role name is required' });
      return;
    }
    const saved = db.upsertRole({
      ...role,
      roleId: role.roleId || `role_${crypto.randomBytes(4).toString('hex')}`,
    });
    const roles = db.getRoles();
    broadcast({ type: 'roles_updated', roles });
    res.json({ role: saved, roles });
  });

  app.delete('/api/roles/:roleId', (req, res) => {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const ok = db.deleteRole(req.params.roleId);
    if (!ok) {
      res.status(400).json({ error: 'Cannot delete default role' });
      return;
    }
    const roles = db.getRoles();
    const users = db.getPublicUsers();
    broadcast({ type: 'roles_updated', roles, users });
    res.json({ ok: true, roles, users });
  });

  app.post('/api/roles/delete', (req, res) => {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const { roleId } = req.body as { roleId?: string };
    if (!roleId) {
      res.status(400).json({ error: 'roleId is required' });
      return;
    }
    const ok = db.deleteRole(roleId);
    if (!ok) {
      res.status(400).json({ error: 'Cannot delete default role' });
      return;
    }
    const roles = db.getRoles();
    const users = db.getPublicUsers();
    broadcast({ type: 'roles_updated', roles, users });
    res.json({ ok: true, roles, users });
  });

  // --- Stickers & GIFs ---
  app.post('/api/stickers', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { packName, name, shortcode, svgOrUrl } = req.body as Partial<StickerItem>;
    const safeUrl = sanitizeSafeUrl(svgOrUrl);
    if (!name || !safeUrl) {
      res.status(400).json({ error: 'Valid sticker name and safe image are required' });
      return;
    }
    const sticker = db.addSticker({
      stickerId: `stk_${crypto.randomBytes(5).toString('hex')}`,
      packName: sanitizeTextInput(packName, 60) || 'Uploaded',
      name: sanitizeTextInput(name, 60),
      shortcode:
        sanitizeTextInput(shortcode, 60) ||
        `:${name.trim().toLowerCase().replace(/\s+/g, '_')}:`,
      svgOrUrl: safeUrl,
      createdBy: actor.userId,
      createdAt: Date.now(),
    });
    const stickers = db.getStickers();
    const dbStatus = db.getStatus();
    broadcast({ type: 'stickers_updated', stickers, dbStatus });
    res.status(201).json({ sticker, stickers, dbStatus });
  });

  app.delete('/api/stickers/:stickerId', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const target = db.getStickers().find((s) => s.stickerId === req.params.stickerId);
    const perms = computeEffectivePermissions(actor.powerLevel, actor.roleIds || [], db.getRoles());
    if (
      target &&
      target.createdBy &&
      target.createdBy !== actor.userId &&
      !isAdminActor(actor) &&
      !perms.manageRooms
    ) {
      res.status(403).json({ error: 'Insufficient permissions to remove this sticker' });
      return;
    }
    db.deleteSticker(req.params.stickerId);
    const stickers = db.getStickers();
    const dbStatus = db.getStatus();
    broadcast({ type: 'stickers_updated', stickers, dbStatus });
    res.json({ ok: true, stickers, dbStatus });
  });

  app.post('/api/stickers/delete', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { stickerId } = req.body as { stickerId?: string };
    if (stickerId) {
      const target = db.getStickers().find((s) => s.stickerId === stickerId);
      const perms = computeEffectivePermissions(actor.powerLevel, actor.roleIds || [], db.getRoles());
      if (
        target &&
        target.createdBy &&
        target.createdBy !== actor.userId &&
        !isAdminActor(actor) &&
        !perms.manageRooms
      ) {
        res.status(403).json({ error: 'Insufficient permissions to remove this sticker' });
        return;
      }
      db.deleteSticker(stickerId);
    }
    const stickers = db.getStickers();
    const dbStatus = db.getStatus();
    broadcast({ type: 'stickers_updated', stickers, dbStatus });
    res.json({ ok: true, stickers, dbStatus });
  });

  app.post('/api/gifs', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { title, category, tags, url } = req.body as Partial<GifItem>;
    const safeUrl = sanitizeSafeUrl(url);
    if (!title || !safeUrl) {
      res.status(400).json({ error: 'Valid GIF title and safe image are required' });
      return;
    }
    const gif = db.addGif({
      gifId: `gif_${crypto.randomBytes(5).toString('hex')}`,
      title: sanitizeTextInput(title, 80),
      category: sanitizeTextInput(category, 60) || 'Uploaded',
      tags: Array.isArray(tags) ? tags : [title.toLowerCase()],
      url: safeUrl,
      createdBy: actor.userId,
      width: 260,
      height: 150,
    });
    const gifs = db.getGifs();
    broadcast({ type: 'gifs_updated', gifs });
    res.status(201).json({ gif, gifs });
  });

  app.delete('/api/gifs/:gifId', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const target = db.getGifs().find((g) => g.gifId === req.params.gifId);
    const perms = computeEffectivePermissions(actor.powerLevel, actor.roleIds || [], db.getRoles());
    if (
      target &&
      target.createdBy &&
      target.createdBy !== actor.userId &&
      !isAdminActor(actor) &&
      !perms.manageRooms
    ) {
      res.status(403).json({ error: 'Insufficient permissions to remove this GIF' });
      return;
    }
    db.deleteGif(req.params.gifId);
    const gifs = db.getGifs();
    broadcast({ type: 'gifs_updated', gifs });
    res.json({ ok: true, gifs });
  });

  app.post('/api/gifs/delete', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { gifId } = req.body as { gifId?: string };
    if (gifId) {
      const target = db.getGifs().find((g) => g.gifId === gifId);
      const perms = computeEffectivePermissions(actor.powerLevel, actor.roleIds || [], db.getRoles());
      if (
        target &&
        target.createdBy &&
        target.createdBy !== actor.userId &&
        !isAdminActor(actor) &&
        !perms.manageRooms
      ) {
        res.status(403).json({ error: 'Insufficient permissions to remove this GIF' });
        return;
      }
      db.deleteGif(gifId);
    }
    const gifs = db.getGifs();
    broadcast({ type: 'gifs_updated', gifs });
    res.json({ ok: true, gifs });
  });

  // --- Users, Profiles, Verification, Admin Role Assignment ---
  app.post('/api/users/verify', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { userId, method = 'sas-7-emoji' } = req.body as {
      userId?: string;
      method?: 'sas-7-emoji' | 'fingerprint-qr';
    };
    if (!userId) {
      res.status(400).json({ error: 'userId is required' });
      return;
    }
    const updated = db.updateUserProfile(userId, { verified: true });
    if (!updated) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const logEntry = db.addAuditLog({
      actorUserId: actor.userId,
      peerUserId: updated.userId,
      peerDeviceId: updated.deviceId,
      method,
      status: 'verified',
      details: `Verified ${updated.displayName} (${updated.deviceId})`,
    });

    broadcast({ type: 'user_updated', user: updated, verificationLog: logEntry });
    res.json({ user: updated, verificationLog: logEntry });
  });

  const handleUpdateUserProfile = (req: express.Request, res: express.Response) => {
    const actor = db.getUserByToken(extractToken(req));
    if (!actor) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    const perms = computeEffectivePermissions(
      actor.powerLevel,
      actor.roleIds || [],
      db.getRoles()
    );
    const isAdminOrRoleManager = Boolean(
      perms.adminPanel ||
        perms.manageRoles ||
        actor.powerLevel >= 100 ||
        actor.roleIds?.includes('role_admin')
    );
    const targetUserId = (req.body.userId as string) || actor.userId;
    if (targetUserId !== actor.userId && !isAdminOrRoleManager) {
      res
        .status(403)
        .json({ error: 'Cannot modify another member profile without administrator privileges' });
      return;
    }
    const patch = { ...(req.body || {}) };
    if (patch.avatarUrl !== undefined) patch.avatarUrl = sanitizeSafeUrl(patch.avatarUrl);
    if (patch.bannerUrl !== undefined) patch.bannerUrl = sanitizeSafeUrl(patch.bannerUrl);
    if (!isAdminOrRoleManager) {
      delete patch.powerLevel;
      delete patch.roleIds;
      delete patch.banned;
      delete patch.approvalStatus;
      delete patch.verified;
    }
    const target = db.getPublicUsers().find((user) => user.userId === targetUserId);
    const changesPrivilege = ['powerLevel', 'roleIds', 'banned', 'approvalStatus', 'verified'].some((key) => key in patch);
    if (changesPrivilege && actor.powerLevel < 100) {
      const assignedRoles = Array.isArray(patch.roleIds) ? db.getRoles().filter((role) => patch.roleIds.includes(role.roleId)) : [];
      if (targetUserId === actor.userId || (target?.powerLevel || 0) >= actor.powerLevel || Number(patch.powerLevel || 0) >= actor.powerLevel || assignedRoles.some((role) => role.powerLevel >= actor.powerLevel || role.permissions.adminPanel || role.permissions.manageRoles)) {
        res.status(403).json({ error: 'You cannot grant or modify privileges at or above your own role.' });
        return;
      }
    }
    const updated = db.updateUserProfile(targetUserId, patch);
    if (!updated) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const users = db.getPublicUsers();
    broadcast({ type: 'user_updated', user: updated, users });
    res.json(updated);
  };

  app.patch('/api/users/profile', handleUpdateUserProfile);
  app.post('/api/users/profile', handleUpdateUserProfile);

  app.post('/api/admin/users/create', (req, res) => {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    try {
      const { username, displayName, password, powerLevel, roleIds } = req.body as {
        username?: string;
        displayName?: string;
        password?: string;
        powerLevel?: number;
        roleIds?: string[];
      };
      if (!username || !username.trim()) {
        res.status(400).json({ error: 'Username is required' });
        return;
      }
      const created = db.adminCreateUser({
        username: sanitizeTextInput(username, 64),
        displayName: sanitizeTextInput(displayName, 80),
        password: password || '',
        powerLevel: typeof powerLevel === 'number' ? powerLevel : 0,
        roleIds,
        actorUserId: actor.userId,
      });
      const payload = {
        user: created,
        users: db.getPublicUsers(),
        spaces: db.getSpaces(),
        rooms: db.getRooms(),
        verificationLogs: db.getVerificationLogs(),
        dbStatus: db.getStatus(),
      };
      broadcast({
        type: 'users_updated',
        ...payload,
      });
      res.status(201).json({ ok: true, ...payload });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to create account',
      });
    }
  });

  app.delete('/api/users/:userId', (req, res) => {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const ok = db.deleteUser(req.params.userId);
    if (!ok) {
      res.status(400).json({ error: 'Cannot delete server owner or user not found' });
      return;
    }
    const payload = {
      users: db.getPublicUsers(),
      spaces: db.getSpaces(),
      rooms: db.getRooms(),
      dbStatus: db.getStatus(),
    };
    broadcast({
      type: 'users_updated',
      ...payload,
    });
    res.json({ ok: true, ...payload });
  });

  app.post('/api/users/delete', (req, res) => {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const { userId } = req.body as { userId?: string };
    if (!userId) {
      res.status(400).json({ error: 'userId is required' });
      return;
    }
    const ok = db.deleteUser(userId);
    if (!ok) {
      res.status(400).json({ error: 'Cannot delete server owner or user not found' });
      return;
    }
    const payload = {
      users: db.getPublicUsers(),
      spaces: db.getSpaces(),
      rooms: db.getRooms(),
      dbStatus: db.getStatus(),
    };
    broadcast({
      type: 'users_updated',
      ...payload,
    });
    res.json({ ok: true, ...payload });
  });

  // --- Moderation: Kick, Ban, Unban & Re-Add Across Channels, Servers & Global ---
  const handleModerationRequest = (
    req: express.Request,
    res: express.Response,
    forcedScope?: 'room' | 'space',
    forcedTargetId?: string
  ) => {
    const actor = db.getUserByToken(extractToken(req));
    if (!actor) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const perms = computeEffectivePermissions(
      actor.powerLevel,
      actor.roleIds || [],
      db.getRoles()
    );
    const canModerate = Boolean(
      actor.powerLevel >= 100 ||
        actor.roleIds?.includes('role_admin') ||
        perms.kickBanMembers ||
        perms.adminPanel
    );
    if (!canModerate) {
      res.status(403).json({ error: 'Moderator or administrator privileges required' });
      return;
    }

    const body = (req.body || {}) as {
      targetUserId?: string;
      userId?: string;
      scope?: 'room' | 'space' | 'global';
      targetId?: string;
      action?: 'kick' | 'ban' | 'unban' | 'add';
      reason?: string;
    };
    const targetUserId = body.targetUserId || body.userId;
    const scope = forcedScope || body.scope || 'room';
    const targetId = forcedTargetId || body.targetId;
    const action = body.action;

    if (!targetUserId || !action || !['kick', 'ban', 'unban', 'add'].includes(action)) {
      res
        .status(400)
        .json({ error: 'targetUserId and valid action (kick|ban|unban|add) are required' });
      return;
    }

    const result = db.moderateMember({
      actorUserId: actor.userId,
      targetUserId,
      scope,
      targetId,
      action,
      reason: body.reason ? sanitizeTextInput(body.reason, 180) : undefined,
    });

    if (!result.ok) {
      res.status(400).json({ error: result.error || 'Moderation action failed' });
      return;
    }

    const payload = {
      ok: true,
      user: result.user,
      room: result.room,
      space: result.space,
      verificationLog: result.verificationLog,
      users: db.getPublicUsers(),
      spaces: db.getSpaces(),
      rooms: db.getRooms(),
      verificationLogs: db.getVerificationLogs(),
      dbStatus: db.getStatus(),
    };

    if (result.user) {
      broadcast({
        type: 'user_updated',
        user: result.user,
        users: payload.users,
        verificationLog: result.verificationLog,
      });
    }
    broadcast({
      type: 'users_updated',
      users: payload.users,
      spaces: payload.spaces,
      rooms: payload.rooms,
      verificationLogs: payload.verificationLogs,
      dbStatus: payload.dbStatus,
    });
    res.json(payload);
  };

  app.post('/api/moderation', (req, res) => handleModerationRequest(req, res));
  app.post('/api/rooms/:roomId/moderate', (req, res) =>
    handleModerationRequest(req, res, 'room', req.params.roomId)
  );
  app.post('/api/spaces/:spaceId/moderate', (req, res) =>
    handleModerationRequest(req, res, 'space', req.params.spaceId)
  );

  // --- Admin Database Engine Management & Live Migration ---
  app.get('/api/admin/db/status', (req, res) => {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    res.json(db.getStatus());
  });

  app.post('/api/admin/db/config', async (req, res) => {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const { driver, postgresUrl, mysqlUrl } = req.body as {
      driver?: DatabaseDriverType;
      postgresUrl?: string;
      mysqlUrl?: string;
    };

    const currentDriver = db.getStatus().activeDriver;
    const targetDriver = driver || currentDriver;
    const migResult = await db.migrateDatabaseEngine({
      sourceDriver: currentDriver,
      targetDriver,
      postgresUrl,
      mysqlUrl,
      actorUserId: actor.userId,
      switchActiveToTarget: true,
    });

    broadcast({
      type: 'users_updated',
      users: db.getPublicUsers(),
      spaces: db.getSpaces(),
      rooms: db.getRooms(),
      joinRequests: db.getJoinRequests(),
      verificationLogs: db.getVerificationLogs(),
      dbStatus: migResult.status,
    });
    res.status(migResult.ok ? 200 : 400).json({
      ok: migResult.ok,
      error: migResult.ok ? undefined : migResult.message,
      message: migResult.message,
      receipt: migResult.receipt,
      dbStatus: migResult.status,
    });
  });

  app.post('/api/admin/db/test', async (req, res) => {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const { postgresUrl } = req.body as { postgresUrl?: string };
    const result = await db.testPostgresConnection(postgresUrl);
    res.status(result.ok ? 200 : 400).json({
      ...result,
      dbStatus: db.getStatus(),
    });
  });

  app.post('/api/admin/db/sync', async (req, res) => {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const { direction } = req.body as { direction?: 'push' | 'pull' };
    const cleanDir = direction === 'pull' ? 'pull' : 'push';
    const result = await db.syncPostgresDirection(cleanDir);
    if (result.ok) {
      if (cleanDir === 'pull') {
        broadcast({
          type: 'users_updated',
          users: db.getPublicUsers(),
          spaces: db.getSpaces(),
          rooms: db.getRooms(),
          joinRequests: db.getJoinRequests(),
          verificationLogs: db.getVerificationLogs(),
          dbStatus: result.status,
        });
      } else {
        broadcast({
          type: 'db_status_updated',
          dbStatus: result.status,
          verificationLogs: db.getVerificationLogs(),
        });
      }
    }
    res.status(result.ok ? 200 : 400).json({
      ok: result.ok,
      error: result.ok ? undefined : result.message,
      message: result.message,
      dbStatus: result.status,
    });
  });

  app.post('/api/admin/db/migrate', async (req, res) => {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const { sourceDriver, targetDriver, postgresUrl, mysqlUrl, switchActiveToTarget } = req.body as {
      sourceDriver?: DatabaseDriverType;
      targetDriver?: DatabaseDriverType;
      postgresUrl?: string;
      mysqlUrl?: string;
      switchActiveToTarget?: boolean;
    };
    if (!targetDriver) {
      res.status(400).json({ error: 'targetDriver is required' });
      return;
    }
    const result = await db.migrateDatabaseEngine({
      sourceDriver: sourceDriver || db.getStatus().activeDriver,
      targetDriver,
      postgresUrl,
      mysqlUrl,
      actorUserId: actor.userId,
      switchActiveToTarget,
    });
    broadcast({
      type: 'users_updated',
      users: db.getPublicUsers(),
      spaces: db.getSpaces(),
      rooms: db.getRooms(),
      joinRequests: db.getJoinRequests(),
      verificationLogs: db.getVerificationLogs(),
      dbStatus: result.status,
    });
    res.status(result.ok ? 200 : 400).json({
      ...result,
      error: result.ok ? undefined : result.message,
      dbStatus: result.status,
    });
  });

  app.post('/api/admin/db/import', (req, res) => {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const { snapshot, targetDriver } = req.body as {
      snapshot?: Record<string, unknown>;
      targetDriver?: DatabaseDriverType;
    };
    if (!snapshot || typeof snapshot !== 'object') {
      res.status(400).json({ error: 'Valid snapshot JSON object is required' });
      return;
    }
    const result = db.importDatabaseSnapshot(snapshot, targetDriver, actor.userId);
    broadcast({
      type: 'users_updated',
      users: db.getPublicUsers(),
      spaces: db.getSpaces(),
      rooms: db.getRooms(),
      joinRequests: db.getJoinRequests(),
      verificationLogs: db.getVerificationLogs(),
      dbStatus: result.status,
    });
    res.json(result);
  });

  app.post('/api/admin/db/query', async (req, res) => {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const { sql } = req.body as { sql?: string };
    if (!sql || !sql.trim()) {
      res.status(400).json({ error: 'SQL query is required' });
      return;
    }
    const result = await db.executeSqlQueryAsync(sql);
    res.json({ ...result, dbStatus: db.getStatus() });
  });

  app.get('/api/admin/db/export', (req, res) => {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    res.json(db.exportSnapshot());
  });

  // --- Cursor-Paginated Room Event History ---
  app.get('/api/rooms/events', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const roomId = String(req.query.roomId || '');
    const beforeTimestamp = req.query.before ? Number(req.query.before) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 50;
    if (!roomId) {
      res.status(400).json({ error: 'roomId is required' });
      return;
    }
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;
    res.json(db.getPaginatedRoomEvents({ roomId, beforeTimestamp, limit }));
  });

  app.post('/api/rooms/events/page', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { roomId, beforeTimestamp, limit = 50 } = req.body as {
      roomId?: string;
      beforeTimestamp?: number;
      limit?: number;
    };
    if (!roomId) {
      res.status(400).json({ error: 'roomId is required' });
      return;
    }
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;
    res.json(db.getPaginatedRoomEvents({ roomId, beforeTimestamp, limit }));
  });

  // --- Per-Device Post-Quantum Hybrid (ML-KEM-1024 + P-384 + ML-DSA-87 + ECDH P-256) Registry ---
  app.post('/api/users/device-key', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const { deviceId, publicKeyJwk, pqKemPublicKeyB64, pqDsaPublicKeyB64, pqAlgorithm, fingerprint } =
      req.body as {
        deviceId?: string;
        publicKeyJwk?: JsonWebKey;
        pqKemPublicKeyB64?: string;
        pqDsaPublicKeyB64?: string;
        pqAlgorithm?: string;
        fingerprint?: string;
      };
    if (!publicKeyJwk || typeof publicKeyJwk !== 'object') {
      res.status(400).json({ error: 'publicKeyJwk is required' });
      return;
    }
    const updated = db.registerDeviceEcdhKey({
      userId: actor.userId,
      deviceId,
      publicKeyJwk,
      pqKemPublicKeyB64,
      pqDsaPublicKeyB64,
      pqAlgorithm,
      fingerprint,
    });
    if (!updated) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const users = db.getPublicUsers();
    broadcast({ type: 'user_updated', user: updated, users });
    res.json({ ok: true, user: updated, users });
  });

  app.post('/api/e2ee/wrap-key', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const envelope = req.body;
    if (
      !envelope ||
      !envelope.roomId ||
      !envelope.recipientUserId ||
      !envelope.wrappedKeyCiphertext
    ) {
      res.status(400).json({ error: 'Valid WrappedRoomKeyEnvelope is required' });
      return;
    }
    const room = requireRoomAccess(actor, String(envelope.roomId), res);
    if (!room) return;
    const saved = db.storeWrappedRoomKeyEnvelope({
      ...envelope,
      senderUserId: actor.userId,
    });
    broadcast({
      type: 'room_key_wrapped',
      roomId: saved.roomId,
      targetUserIds: [saved.recipientUserId],
      envelope: saved,
    });
    res.json({ ok: true, envelope: saved });
  });

  app.get('/api/e2ee/wrapped-keys', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const roomId = req.query.roomId ? String(req.query.roomId) : undefined;
    if (roomId) {
      const room = requireRoomAccess(actor, roomId, res);
      if (!room) return;
    }
    res.json({ envelopes: db.getWrappedRoomKeyEnvelopes(actor.userId, roomId).filter((envelope) => canAccessRoom(db, actor, envelope.roomId)) });
  });

  // --- Real-Time WebRTC P2P Audio Signaling (SDP Offer/Answer + ICE Candidates) ---
  app.post('/api/webrtc/signal', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const {
      roomId,
      fromDeviceId,
      toUserId = '*',
      signalType,
      sdp,
      candidate,
    } = req.body as {
      roomId?: string;
      fromDeviceId?: string;
      toUserId?: string;
      signalType?: 'offer' | 'answer' | 'ice-candidate' | 'peer-ready' | 'peer-leave';
      sdp?: string;
      candidate?: {
        candidate: string;
        sdpMid?: string | null;
        sdpMLineIndex?: number | null;
      };
    };

    if (!roomId || !signalType) {
      res.status(400).json({ error: 'roomId and signalType are required' });
      return;
    }
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;

    const packet: WebRtcSignalPacket = {
      signalId: `sig_${crypto.randomBytes(6).toString('hex')}`,
      roomId,
      fromUserId: actor.userId,
      fromDeviceId: fromDeviceId || actor.deviceId || 'WEB_DEVICE',
      toUserId,
      signalType,
      sdp,
      candidate,
      timestamp: Date.now(),
    };

    db.addWebRtcSignal(packet);

    broadcast({
      type: 'webrtc_signal',
      roomId,
      targetUserIds:
        toUserId && toUserId !== '*' ? [toUserId, actor.userId] : undefined,
      signal: packet,
    });

    res.json({ ok: true, signal: packet });
  });

  app.get('/api/webrtc/signals', (req, res) => {
    const actor = requireAuth(req, res);
    if (!actor) return;
    const roomId = String(req.query.roomId || '');
    if (!roomId) {
      res.status(400).json({ error: 'roomId is required' });
      return;
    }
    const room = requireRoomAccess(actor, roomId, res);
    if (!room) return;
    const since = Number(req.query.since || 0);
    const list = db
      .getWebRtcSignals(roomId, since)
      .filter(
        (sig) =>
          sig.toUserId === '*' ||
          sig.toUserId === actor.userId ||
          sig.fromUserId === actor.userId
      );
    res.json({ roomId, signals: list });
  });

  // Ensure any unmatched /api/* route returns JSON 404 instead of falling through to HTML
  app.use('/api', (req, res) => {
    res.status(404).json({
      error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
    });
  });

  // Express error middleware to return JSON instead of HTML stack traces on /api/*
  app.use(
    (
      err: Error,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (req.originalUrl.startsWith('/api')) {
        const status = (err as Error & { status?: number }).status;
        const safeStatus = status && status >= 400 && status < 500 ? status : 500;
        res.status(safeStatus).json({ error: safeStatus === 413 ? 'Upload is too large. The request limit is 25 MB.' : safeStatus === 400 ? 'Invalid request body.' : 'Something went wrong. Please try again.' });
        return;
      }
      next(err);
    }
  );

  return { app, db, callsByRoom: db.getCallsByRoom(), broadcast };
}
