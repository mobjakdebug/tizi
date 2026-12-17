import type express from 'express';
import type { RoomItem, UserProfile } from '../shared/types.js';
import { computeEffectivePermissions } from '../shared/mediaCatalog.js';
import type { TiziDatabase } from './db.js';

export function extractBearerToken(req: express.Request): string | undefined {
  const auth = req.headers.authorization;
  return typeof auth === 'string' && /^Bearer /i.test(auth) ? auth.slice(7).trim() : undefined;
}

export function isAdministrator(db: TiziDatabase, user: UserProfile): boolean {
  return (
    user.powerLevel >= 100 ||
    computeEffectivePermissions(user.powerLevel, user.roleIds, db.getRoles()).adminPanel
  );
}

export function canAccessRoom(db: TiziDatabase, user: UserProfile, roomId: string): boolean {
  if (user.banned || (user.approvalStatus && user.approvalStatus !== 'approved')) return false;
  const room = db.getRooms().find((item) => item.roomId === roomId);
  if (!room) return false;
  // Even an instance administrator cannot read somebody else's direct messages.
  if (room.isDirect) return room.memberIds.includes(user.userId);
  if (user.powerLevel >= 100 || user.roleIds.includes('role_admin')) return true;
  const space = db.getSpaces().find((item) => item.spaceId === room.spaceId);
  return (
    room.memberIds.includes(user.userId) &&
    !room.bannedUserIds?.includes(user.userId) &&
    !space?.bannedUserIds?.includes(user.userId)
  );
}

export function canManageRoom(db: TiziDatabase, user: UserProfile, room: RoomItem): boolean {
  if (!canAccessRoom(db, user, room.roomId)) return false;
  const space = db.getSpaces().find((item) => item.spaceId === room.spaceId);
  return (
    !room.isDirect &&
    (space?.ownerId === user.userId ||
      computeEffectivePermissions(user.powerLevel, user.roleIds, db.getRoles()).manageRooms)
  );
}

const PUBLIC_ROUTES = new Set([
  'GET /health',
  'GET /auth/policy',
  'GET /bootstrap',
  'POST /auth/register',
  'POST /auth/login',
  'POST /auth/resume',
]);
const WAITING_ROOM_ROUTES = new Set([
  '/bootstrap',
  '/auth/logout',
  '/auth/revoke-sessions',
  '/auth/reset-password',
  '/users/profile',
  '/users/heartbeat',
  '/join-requests',
]);

/** Default-deny authentication, shared by both REST and flat proxy-compatible routes. */
export function apiSecurity(db: TiziDatabase): express.RequestHandler {
  return (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Vary', 'Authorization');
    if (PUBLIC_ROUTES.has(`${req.method} ${req.path}`)) return next();
    const actor = db.getUserByToken(extractBearerToken(req));
    const deny = (message = 'Access denied', status = 403) => {
      res.status(status).json({ error: message });
    };
    if (!actor) return deny('Sign in to continue.', 401);
    if (
      actor.approvalStatus &&
      actor.approvalStatus !== 'approved' &&
      !WAITING_ROOM_ROUTES.has(req.path)
    ) {
      return deny('Your account is awaiting administrator approval.');
    }
    const permissions = computeEffectivePermissions(actor.powerLevel, actor.roleIds, db.getRoles());
    const admin = isAdministrator(db, actor);
    const body = req.body || {};
    if (typeof body !== 'object' || Array.isArray(body))
      return deny('A JSON object is required.', 400);
    const parts = req.path
      .split('/')
      .filter(Boolean)
      .map((part) => decodeURIComponent(part));
    if (req.path.includes('//') || parts.some((part) => part.includes('/') || part.includes('\\')))
      return deny('Invalid API path.', 400);

    if ((parts[0] === 'admin' || parts[0] === 'roles') && !admin)
      return deny('Administrator privileges required.');

    // Client-provided identity is never an authorization credential.
    const identityFields =
      parts[0] === 'events' || parts[0] === 'rooms'
        ? ['senderId', 'reactionUserId', 'pollVoterId', 'bookmarkUserId']
        : [];
    if (parts[0] === 'webrtc') identityFields.push('fromUserId');
    if (parts[0] === 'users' && parts[1] === 'device-key') identityFields.push('userId');
    if (identityFields.some((key) => body[key] !== undefined && body[key] !== actor.userId))
      return deny('You cannot act as another member.');

    let roomId =
      typeof body.roomId === 'string'
        ? body.roomId
        : typeof req.query.roomId === 'string'
        ? req.query.roomId
        : undefined;
    const flatRoomActions = new Set([
      'call',
      'read',
      'typing',
      'update',
      'delete',
      'reorder',
      'pin',
      'ratchet',
      'topic',
      'join',
      'events',
    ]);
    if (parts[0] === 'rooms' && parts[1] && !flatRoomActions.has(parts[1])) roomId = parts[1];
    const joining = parts[0] === 'rooms' && parts[parts.length - 1] === 'join';
    const room = roomId ? db.getRooms().find((item) => item.roomId === roomId) : undefined;
    if (roomId && !joining && !canAccessRoom(db, actor, roomId))
      return deny('You do not have access to this chat.');
    if (joining) {
      if (body.userId && body.userId !== actor.userId)
        return deny('Use moderation tools to invite another member.');
      if (room?.isDirect) return deny('Direct messages are invite-only.');
      body.userId = actor.userId;
    }

    const roomAction = parts[0] === 'rooms' ? (parts.length > 2 ? parts[2] : parts[1]) : undefined;
    if (room && parts[0] === 'rooms') {
      const genericUpdate =
        (req.method === 'PATCH' && parts.length === 2) || roomAction === 'update';
      const favoriteOnly =
        genericUpdate && Object.keys(body).every((key) => ['roomId', 'isFavorite'].includes(key));
      const managementAction =
        (genericUpdate && !favoriteOnly) ||
        roomAction === 'topic' ||
        roomAction === 'delete' ||
        (req.method === 'DELETE' && parts.length === 2);
      if (managementAction && !canManageRoom(db, actor, room))
        return deny('You cannot manage this chat.');
      if (genericUpdate) {
        const allowed = new Set([
          'roomId',
          'name',
          'topic',
          'category',
          'sortOrder',
          'categoryOrder',
          'isFavorite',
          'joinRule',
          'avatarUrl',
          'bannerUrl',
          'bannerGradient',
          'slowmodeSeconds',
          'minSendPowerLevel',
          'memberIds',
          'bannedUserIds',
        ]);
        if (Object.keys(body).some((key) => !allowed.has(key)))
          return deny('This chat property cannot be changed here.', 400);
      }
      if (roomAction === 'ratchet' && !room.isDirect && !canManageRoom(db, actor, room))
        return deny('Chat management permission required.');
      if (roomAction === 'pin' && !permissions.pinMessages)
        return deny('Your role does not allow pinning messages.');
      if (roomAction === 'call') body.userId = actor.userId;
    }

    if (
      room &&
      ((parts[0] === 'events' && parts[1] === 'send') ||
        (parts[0] === 'rooms' &&
          parts[2] === 'events' &&
          parts.length === 3 &&
          req.method === 'POST'))
    ) {
      if (!permissions.sendMessages) return deny('Your role does not allow sending messages.');
      if ((room.minSendPowerLevel || 0) > actor.powerLevel)
        return deny('This chat requires a higher posting power level.');
      if (
        !permissions.attachFiles &&
        (body.attachment || ['m.file', 'm.image', 'm.audio', 'm.video'].includes(body.msgtype))
      )
        return deny('Your role does not allow attachments.');
      if (
        !permissions.sendStickersGifs &&
        (body.stickerData || body.gifData || ['m.sticker', 'm.gif'].includes(body.msgtype))
      )
        return deny('Your role does not allow stickers or GIFs.');
    }

    if (parts[0] === 'rooms' && parts[1] === 'reorder') {
      if (
        body.spaceId &&
        !db.getSpacesForUser(actor).some((space) => space.spaceId === body.spaceId)
      )
        return deny('Server access required.');
      if (
        !Array.isArray(body.roomOrders) ||
        body.roomOrders.some((order: { roomId: string }) => {
          const target = db.getRooms().find((item) => item.roomId === order?.roomId);
          return !target || !canManageRoom(db, actor, target);
        })
      )
        return deny('Chat management permission required.');
      if (!permissions.manageRooms) return deny('Chat management permission required.');
    }

    if (parts[0] === 'rooms' && parts.length === 1 && req.method === 'POST') {
      if (body.isDirect) {
        const partner = db.getPublicUsers().find((user) => user.userId === body.directUserId);
        if (
          !partner ||
          partner.banned ||
          (partner.approvalStatus && partner.approvalStatus !== 'approved')
        )
          return deny('This member is unavailable.', 400);
      } else {
        const space = db.getSpaces().find((item) => item.spaceId === body.spaceId);
        if (!permissions.manageRooms && space?.ownerId !== actor.userId)
          return deny('Chat management permission required.');
        if (space && !db.getSpacesForUser(actor).some((item) => item.spaceId === space.spaceId))
          return deny();
      }
    }

    if (parts[0] === 'spaces' && parts[2] !== 'moderate' && (parts[1] || req.method !== 'POST')) {
      const spaceId = parts[1] === 'update' || parts[1] === 'delete' ? body.spaceId : parts[1];
      const space = db.getSpaces().find((item) => item.spaceId === spaceId);
      if (
        !space ||
        !db.getSpacesForUser(actor).some((item) => item.spaceId === spaceId) ||
        (!permissions.manageRooms && space.ownerId !== actor.userId)
      )
        return deny('Server management permission required.');
      if (req.method === 'PATCH' || parts[1] === 'update') {
        const allowed = new Set([
          'spaceId',
          'name',
          'topic',
          'avatarText',
          'avatarUrl',
          'bannerUrl',
          'bannerGradient',
          'joinRule',
          'customCategories',
          'categoryLevels',
          'memberIds',
          'bannedUserIds',
        ]);
        if (Object.keys(body).some((key) => !allowed.has(key)))
          return deny('This server property cannot be changed here.', 400);
      }
    }

    const eventId = parts[0] === 'rooms' && parts[2] === 'events' ? parts[3] : body.eventId;
    const event = roomId && eventId ? db.findEvent(roomId, eventId) : undefined;
    if (
      typeof body.reactionKey === 'string' &&
      (body.reactionKey.length > 32 ||
        ['__proto__', 'constructor', 'prototype'].includes(body.reactionKey))
    )
      return deny('Invalid reaction.', 400);
    if (
      body.encryptedPayload &&
      (typeof body.encryptedPayload.ciphertext !== 'string' ||
        typeof body.encryptedPayload.iv !== 'string' ||
        body.encryptedPayload.ciphertext.length > 1000000)
    )
      return deny('Invalid encrypted message.', 400);
    if (event) {
      if (
        (body.encryptedPayload || typeof body.closePoll === 'boolean') &&
        event.senderId !== actor.userId
      )
        return deny('Only the author can edit this message or close its poll.');
      if (
        (req.method === 'DELETE' || parts[1] === 'delete') &&
        event.senderId !== actor.userId &&
        !permissions.deleteOthersMessages
      )
        return deny('You cannot delete this message.');
    }
    if (
      (parts[0] === 'stickers' || parts[0] === 'gifs') &&
      (req.method === 'DELETE' || parts[1] === 'delete') &&
      !admin
    )
      return deny('Administrator privileges required to remove shared media.');
    if (parts[0] === 'users' && parts[1] === 'verify' && !admin)
      return deny('Verification labels can only be changed by an administrator.');

    if (parts[0] === 'e2ee') {
      if (parts[1] === 'wrapped-keys' && req.query.userId && req.query.userId !== actor.userId)
        return deny();
      if (parts[1] === 'wrap-key') {
        if (
          body.senderUserId !== actor.userId ||
          !room ||
          !room.memberIds.includes(body.recipientUserId)
        )
          return deny('Key envelopes must belong to members of this chat.');
      }
    }
    next();
  };
}

/** Scope global workspace notifications separately for each authenticated recipient. */
export function scopeWorkspacePayload(
  db: TiziDatabase,
  user: UserProfile,
  payload: Record<string, unknown>
): Record<string, unknown> | null {
  const admin = isAdministrator(db, user);
  const event = payload.event as { roomId?: string } | undefined;
  const signal = payload.signal as
    | { roomId?: string; toUserId?: string; fromUserId?: string }
    | undefined;
  const envelope = payload.envelope as
    | { roomId?: string; recipientUserId?: string; senderUserId?: string }
    | undefined;
  const roomId =
    event?.roomId || signal?.roomId || envelope?.roomId || (payload.roomId as string | undefined);
  if (roomId && !canAccessRoom(db, user, roomId)) return null;
  if (
    signal &&
    signal.toUserId !== '*' &&
    signal.toUserId !== user.userId &&
    signal.fromUserId !== user.userId
  )
    return null;
  if (envelope && envelope.recipientUserId !== user.userId && envelope.senderUserId !== user.userId)
    return null;
  const scoped = { ...payload };
  if ('rooms' in scoped) scoped.rooms = db.getRoomsForUser(user);
  if ('spaces' in scoped) scoped.spaces = db.getSpacesForUser(user);
  if ('callsByRoom' in scoped)
    scoped.callsByRoom = Object.fromEntries(
      Object.entries(db.getCallsByRoom()).filter(([id]) => canAccessRoom(db, user, id))
    );
  if ('joinRequests' in scoped)
    scoped.joinRequests = db
      .getJoinRequests()
      .filter((request) => admin || request.userId === user.userId);
  if (!admin) {
    delete scoped.verificationLog;
    if ('verificationLogs' in scoped) scoped.verificationLogs = [];
    if ('dbStatus' in scoped) scoped.dbStatus = publicDatabaseStatus(db);
  }
  for (const key of ['room', 'defaultRoom']) {
    const value = scoped[key] as { roomId?: string } | undefined;
    if (value?.roomId && !canAccessRoom(db, user, value.roomId)) delete scoped[key];
  }
  const space = scoped.space as { spaceId?: string } | undefined;
  if (space && !db.getSpacesForUser(user).some((item) => item.spaceId === space.spaceId))
    delete scoped.space;
  return scoped;
}

export function publicDatabaseStatus(db: TiziDatabase) {
  const status = db.getStatus();
  return {
    ...status,
    sqlitePath: '',
    jsonPath: '',
    postgresUrlMasked: undefined,
    mysqlUrlMasked: undefined,
    postgresTarget: undefined,
    mysqlTarget: undefined,
    lastMigration: undefined,
    tableCounts: {
      users: 0,
      sessions: 0,
      spaces: 0,
      rooms: 0,
      events: 0,
      roles: 0,
      stickers: 0,
      audit_logs: 0,
    },
  };
}
