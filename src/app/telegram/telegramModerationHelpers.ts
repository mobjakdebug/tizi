import { RolePermissions, RoomItem, SpaceItem, UserProfile } from '../../shared/types';

export function canModerateTarget(
  actor: UserProfile | null | undefined,
  target: UserProfile | null | undefined,
  effectivePermissions: RolePermissions
): boolean {
  if (!actor || !target) return false;
  if (actor.userId === target.userId) return false;
  if (target.powerLevel >= 100) return false;

  const isOwnerOrAdmin =
    actor.powerLevel >= 100 || (actor.roleIds || []).includes('role_admin');
  if (isOwnerOrAdmin) return true;

  if (!effectivePermissions.kickBanMembers && !effectivePermissions.adminPanel) {
    return false;
  }
  return actor.powerLevel > target.powerLevel;
}

export interface MemberModerationStatus {
  isRoomMember: boolean;
  isRoomBanned: boolean;
  isSpaceMember: boolean;
  isSpaceBanned: boolean;
  isGlobalBanned: boolean;
}

export function getModerationStatusForMember(params: {
  user: UserProfile;
  room?: RoomItem | null;
  space?: SpaceItem | null;
}): MemberModerationStatus {
  const { user, room, space } = params;
  return {
    isRoomMember: Boolean(room && room.memberIds.includes(user.userId)),
    isRoomBanned: Boolean(room?.bannedUserIds?.includes(user.userId)),
    isSpaceMember: Boolean(space && space.memberIds.includes(user.userId)),
    isSpaceBanned: Boolean(space?.bannedUserIds?.includes(user.userId)),
    isGlobalBanned: Boolean(user.banned),
  };
}
