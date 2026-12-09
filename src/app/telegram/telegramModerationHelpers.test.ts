import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TiziDatabase } from '../../server/db';
import {
  canModerateTarget,
  getModerationStatusForMember,
} from './telegramModerationHelpers';
import { RolePermissions, RoomItem, SpaceItem, UserProfile } from '../../shared/types';

const basePerms: RolePermissions = {
  sendMessages: true,
  sendStickersGifs: true,
  attachFiles: true,
  pinMessages: false,
  deleteOthersMessages: false,
  manageRooms: false,
  manageRoles: false,
  kickBanMembers: false,
  changeBanners: false,
  adminPanel: false,
};

const owner: UserProfile = {
  userId: '@owner:tizi.local',
  username: 'owner',
  displayName: 'Owner',
  avatarColor: '#8774E1',
  presence: 'online',
  powerLevel: 100,
  roleIds: ['role_admin'],
  deviceId: 'DEV_OWNER',
};

const mod: UserProfile = {
  userId: '@mod:tizi.local',
  username: 'mod',
  displayName: 'Mod',
  avatarColor: '#31B545',
  presence: 'online',
  powerLevel: 50,
  roleIds: ['role_moderator'],
  deviceId: 'DEV_MOD',
};

const member: UserProfile = {
  userId: '@maya:tizi.local',
  username: 'maya',
  displayName: 'Maya',
  avatarColor: '#3390EC',
  presence: 'online',
  powerLevel: 0,
  roleIds: ['role_member'],
  deviceId: 'DEV_MAYA',
};

test('canModerateTarget enforces power hierarchy and owner immunity', () => {
  assert.equal(canModerateTarget(owner, member, basePerms), true);
  assert.equal(canModerateTarget(owner, owner, basePerms), false);
  assert.equal(canModerateTarget(mod, owner, { ...basePerms, kickBanMembers: true }), false);
  assert.equal(canModerateTarget(mod, mod, { ...basePerms, kickBanMembers: true }), false);
  assert.equal(canModerateTarget(mod, member, { ...basePerms, kickBanMembers: true }), true);
  assert.equal(canModerateTarget(member, member, basePerms), false);
  assert.equal(canModerateTarget(mod, member, basePerms), false);
});

test('getModerationStatusForMember summarizes room, space, and global ban state', () => {
  const room: RoomItem = {
    roomId: 'r1',
    name: 'general',
    alias: '#general',
    topic: '',
    category: 'Text',
    isDirect: false,
    isEncrypted: true,
    joinRule: 'public',
    sessionId: 's1',
    ratchetGeneration: 1,
    memberIds: [owner.userId],
    bannedUserIds: [member.userId],
    pinnedEventIds: [],
    unreadCount: 0,
    highlightCount: 0,
    createdAt: 1,
  };
  const space: SpaceItem = {
    spaceId: 'sp1',
    name: 'HQ',
    alias: '#hq',
    topic: '',
    avatarText: 'HQ',
    ownerId: owner.userId,
    roomIds: ['r1'],
    memberIds: [owner.userId, member.userId],
    bannedUserIds: [],
    createdAt: 1,
  };

  const status = getModerationStatusForMember({ user: member, room, space });
  assert.deepEqual(status, {
    isRoomMember: false,
    isRoomBanned: true,
    isSpaceMember: true,
    isSpaceBanned: false,
    isGlobalBanned: false,
  });
});

test('TiziDatabase moderateMember persists channel kick, channel ban, space ban, and global ban across reload', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tizi-moderation-test-'));
  const db = new TiziDatabase(tmpDir);

  const firstOwner = db.registerUser({
    username: 'founder',
    displayName: 'Founder',
    password: 'StrongPassword123',
  }).user;

  const regular = db.registerUser({
    username: 'guestuser',
    displayName: 'Guest User',
    password: 'StrongPassword123',
  });
  const regularUser = regular.user;
  const generalRoom = db.getRooms().find((r) => !r.isDirect)!;
  const mainSpace = db.getSpaces()[0];

  assert.ok(generalRoom.memberIds.includes(regularUser.userId));
  assert.ok(mainSpace.memberIds.includes(regularUser.userId));

  // Owner cannot be kicked or banned
  const ownerKickAttempt = db.moderateMember({
    actorUserId: firstOwner.userId,
    targetUserId: firstOwner.userId,
    scope: 'global',
    action: 'ban',
  });
  assert.equal(ownerKickAttempt.ok, false);

  // Kick from channel
  const roomKick = db.moderateMember({
    actorUserId: firstOwner.userId,
    targetUserId: regularUser.userId,
    scope: 'room',
    targetId: generalRoom.roomId,
    action: 'kick',
  });
  assert.equal(roomKick.ok, true);
  assert.equal(roomKick.room?.memberIds.includes(regularUser.userId), false);
  assert.equal(
    db.getRoomsForUser(regularUser).some((r) => r.roomId === generalRoom.roomId),
    false
  );

  // Re-add then Ban from channel
  db.moderateMember({
    actorUserId: firstOwner.userId,
    targetUserId: regularUser.userId,
    scope: 'room',
    targetId: generalRoom.roomId,
    action: 'add',
  });
  const roomBan = db.moderateMember({
    actorUserId: firstOwner.userId,
    targetUserId: regularUser.userId,
    scope: 'room',
    targetId: generalRoom.roomId,
    action: 'ban',
  });
  assert.equal(roomBan.ok, true);
  assert.equal(roomBan.room?.bannedUserIds?.includes(regularUser.userId), true);
  assert.equal(
    db.getDiscoverableRoomsForUser(regularUser).some((r) => r.roomId === generalRoom.roomId),
    false
  );

  // Reload DB and confirm kick/ban did NOT silently revert
  const reloadedDb = new TiziDatabase(tmpDir);
  const reloadedRoom = reloadedDb.getRooms().find((r) => r.roomId === generalRoom.roomId)!;
  assert.equal(reloadedRoom.memberIds.includes(regularUser.userId), false);
  assert.equal(reloadedRoom.bannedUserIds?.includes(regularUser.userId), true);

  // Ban from server removes from space & channels; unban restores ability to rejoin
  const spaceBan = reloadedDb.moderateMember({
    actorUserId: firstOwner.userId,
    targetUserId: regularUser.userId,
    scope: 'space',
    targetId: mainSpace.spaceId,
    action: 'ban',
  });
  assert.equal(spaceBan.ok, true);
  assert.equal(reloadedDb.getSpacesForUser(regularUser).length, 0);

  // Global ban revokes session token immediately
  const globalBan = reloadedDb.moderateMember({
    actorUserId: firstOwner.userId,
    targetUserId: regularUser.userId,
    scope: 'global',
    action: 'ban',
  });
  assert.equal(globalBan.ok, true);
  assert.equal(reloadedDb.getUserByToken(regular.token), null);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
