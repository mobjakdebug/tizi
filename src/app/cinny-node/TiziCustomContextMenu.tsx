import React, { useEffect } from 'react';
import {
  Box,
  Chip,
  Icon,
  Icons,
  Line,
  Menu,
  MenuItem,
  Text,
  color,
  config,
  toRem,
} from 'folds';
import { useCinnyNode } from './CinnyNodeContext';

const QUICK_REACTION_EMOJIS = ['👍', '❤️', '🔥', '🚀', '🎉', '👀'];

export function TiziCustomContextMenu() {
  const {
    contextMenu,
    closeContextMenu,
    currentUser,
    users,
    decryptedMap,
    effectivePermissions,
    setReplyingToEvent,
    setEditingEvent,
    setForwardingEvent,
    toggleReaction,
    togglePinEvent,
    toggleBookmarkEvent,
    setInspectedEvent,
    deleteMessage,
    setSelectedRoomId,
    setSelectedSpaceId,
    setActiveTab,
    setIsRoomSettingsOpen,
    setIsSpaceSettingsOpen,
    setIsCreateRoomOpen,
    setIsCreateSpaceOpen,
    setIsAccountSwitcherOpen,
    setIsSettingsOpen,
    setIsQuickSwitcherOpen,
    deleteRoomById,
    deleteSpaceById,
    startDirectMessage,
    setViewingProfileUser,
    updateCurrentUserProfile,
  } = useCinnyNode();

  useEffect(() => {
    if (!contextMenu) return undefined;
    const handleClickOutside = () => closeContextMenu();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeContextMenu();
    };
    window.addEventListener('click', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('click', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [contextMenu, closeContextMenu]);

  if (!contextMenu) return null;

  const menuWidth = 248;
  const menuHeight = 320;
  const clampedX = Math.min(contextMenu.x, Math.max(12, window.innerWidth - menuWidth - 16));
  const clampedY = Math.min(contextMenu.y, Math.max(12, window.innerHeight - menuHeight - 16));

  const ev = contextMenu.event;
  const rm = contextMenu.room;
  const sp = contextMenu.space;
  const mem = contextMenu.member;

  const isOwnEvent = ev && currentUser && ev.senderId === currentUser.userId;
  const canDeleteEvent = isOwnEvent || effectivePermissions.deleteOthersMessages;
  const eventPlaintext = ev
    ? decryptedMap[ev.eventId]?.plaintext || ev.plaintextFallback || ''
    : '';
  const isFounderMember = mem && users[0]?.userId === mem.userId;

  return (
    <div
      role="menu"
      aria-label="Context Menu"
      onClick={(e: any) => e.stopPropagation()}
      onContextMenu={(e: any) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      style={{
        position: 'fixed',
        top: clampedY,
        left: clampedX,
        zIndex: 9999,
        width: toRem(menuWidth),
        boxShadow: '0 16px 48px rgba(0, 0, 0, 0.55)',
      }}
    >
      <Menu
        variant="Surface"
        style={{
          padding: config.space.S200,
          borderRadius: config.radii.R400,
          border: `${config.borderWidth.B300} solid ${color.Surface.ContainerLine}`,
        }}
      >
        <Box direction="Column" gap="100">
          {/* MESSAGE CONTEXT MENU */}
          {contextMenu.kind === 'message' && ev && (
            <>
              <Box
                justifyContent="SpaceBetween"
                alignItems="Center"
                style={{ padding: `${config.space.S100} ${config.space.S100}` }}
              >
                {QUICK_REACTION_EMOJIS.map((emoji) => (
                  <Chip
                    key={emoji}
                    size="400"
                    radii="300"
                    variant="SurfaceVariant"
                    onClick={() => {
                      toggleReaction(ev.eventId, emoji);
                      closeContextMenu();
                    }}
                  >
                    <Text as="span" size="T300">
                      {emoji}
                    </Text>
                  </Chip>
                ))}
              </Box>
              <Line variant="Surface" size="400" />
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={<Icon size="100" src={Icons.ReplyArrow} />}
                onClick={() => {
                  setReplyingToEvent(ev);
                  closeContextMenu();
                }}
              >
                <Text size="T200">Reply</Text>
              </MenuItem>
              {isOwnEvent && !ev.redacted && (
                <MenuItem
                  size="300"
                  radii="300"
                  variant="Surface"
                  before={<Icon size="100" src={Icons.Pencil} />}
                  onClick={() => {
                    setEditingEvent({ eventId: ev.eventId, text: eventPlaintext });
                    closeContextMenu();
                  }}
                >
                  <Text size="T200">Edit Message</Text>
                </MenuItem>
              )}
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={<Icon size="100" src={Icons.ArrowGoRight} />}
                onClick={() => {
                  setForwardingEvent(ev);
                  closeContextMenu();
                }}
              >
                <Text size="T200">Forward Message</Text>
              </MenuItem>
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={
                  <Icon
                    size="100"
                    src={Icons.Bookmark}
                    filled={Boolean(
                      currentUser && (ev.bookmarkedBy || []).includes(currentUser.userId)
                    )}
                  />
                }
                onClick={() => {
                  toggleBookmarkEvent(ev.roomId, ev.eventId);
                  closeContextMenu();
                }}
              >
                <Text size="T200">
                  {currentUser && (ev.bookmarkedBy || []).includes(currentUser.userId)
                    ? 'Remove Bookmark'
                    : 'Bookmark Message'}
                </Text>
              </MenuItem>
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={<Icon size="100" src={Icons.Pin} />}
                onClick={() => {
                  togglePinEvent(ev.eventId);
                  closeContextMenu();
                }}
              >
                <Text size="T200">Pin / Unpin Message</Text>
              </MenuItem>
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={<Icon size="100" src={Icons.File} />}
                onClick={() => {
                  navigator.clipboard?.writeText(eventPlaintext).catch(() => {});
                  closeContextMenu();
                }}
              >
                <Text size="T200">Copy Text</Text>
              </MenuItem>
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={<Icon size="100" src={Icons.Code} />}
                onClick={() => {
                  setInspectedEvent(ev);
                  closeContextMenu();
                }}
              >
                <Text size="T200">View Event Source</Text>
              </MenuItem>
              {canDeleteEvent && !ev.redacted && (
                <>
                  <Line variant="Surface" size="300" />
                  <MenuItem
                    size="300"
                    radii="300"
                    variant="Critical"
                    before={<Icon size="100" src={Icons.Delete} />}
                    onClick={() => {
                      deleteMessage(ev.eventId);
                      closeContextMenu();
                    }}
                  >
                    <Text size="T200">Delete Message</Text>
                  </MenuItem>
                </>
              )}
            </>
          )}

          {/* ROOM CONTEXT MENU */}
          {contextMenu.kind === 'room' && rm && (
            <>
              <Box style={{ padding: `${config.space.S100} ${config.space.S200}` }}>
                <Text size="L400" priority="300">
                  #{rm.name}
                </Text>
              </Box>
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={<Icon size="100" src={Icons.Hash} />}
                onClick={() => {
                  setSelectedRoomId(rm.roomId);
                  setActiveTab(rm.isDirect ? 'direct' : 'home');
                  closeContextMenu();
                }}
              >
                <Text size="T200">Open #{rm.name}</Text>
              </MenuItem>
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={<Icon size="100" src={Icons.Setting} />}
                onClick={() => {
                  setSelectedRoomId(rm.roomId);
                  setIsRoomSettingsOpen(true);
                  closeContextMenu();
                }}
              >
                <Text size="T200">Channel Settings &amp; Icon</Text>
              </MenuItem>
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={<Icon size="100" src={Icons.Link} />}
                onClick={() => {
                  navigator.clipboard?.writeText(rm.alias).catch(() => {});
                  closeContextMenu();
                }}
              >
                <Text size="T200">Copy Address</Text>
              </MenuItem>
              {effectivePermissions.manageRooms && (
                <>
                  <Line variant="Surface" size="300" />
                  <MenuItem
                    size="300"
                    radii="300"
                    variant="Critical"
                    before={<Icon size="100" src={Icons.Delete} />}
                    onClick={() => {
                      deleteRoomById(rm.roomId);
                      closeContextMenu();
                    }}
                  >
                    <Text size="T200">Delete Channel</Text>
                  </MenuItem>
                </>
              )}
            </>
          )}

          {/* SPACE / SERVER CONTEXT MENU */}
          {contextMenu.kind === 'space' && sp && (
            <>
              <Box style={{ padding: `${config.space.S100} ${config.space.S200}` }}>
                <Text size="L400" priority="300">
                  {sp.name}
                </Text>
              </Box>
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={<Icon size="100" src={Icons.Space} />}
                onClick={() => {
                  setSelectedSpaceId(sp.spaceId);
                  setActiveTab('space');
                  closeContextMenu();
                }}
              >
                <Text size="T200">Open {sp.name}</Text>
              </MenuItem>
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={<Icon size="100" src={Icons.Setting} />}
                onClick={() => {
                  setSelectedSpaceId(sp.spaceId);
                  setIsSpaceSettingsOpen(true);
                  closeContextMenu();
                }}
              >
                <Text size="T200">Server Settings &amp; Icon</Text>
              </MenuItem>
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={<Icon size="100" src={Icons.Plus} />}
                onClick={() => {
                  setSelectedSpaceId(sp.spaceId);
                  setIsCreateRoomOpen(true);
                  closeContextMenu();
                }}
              >
                <Text size="T200">Create Channel</Text>
              </MenuItem>
              {effectivePermissions.manageRooms && (
                <>
                  <Line variant="Surface" size="300" />
                  <MenuItem
                    size="300"
                    radii="300"
                    variant="Critical"
                    before={<Icon size="100" src={Icons.Delete} />}
                    onClick={() => {
                      deleteSpaceById(sp.spaceId);
                      closeContextMenu();
                    }}
                  >
                    <Text size="T200">Delete Server</Text>
                  </MenuItem>
                </>
              )}
            </>
          )}

          {/* MEMBER CONTEXT MENU */}
          {contextMenu.kind === 'member' && mem && (
            <>
              <Box style={{ padding: `${config.space.S100} ${config.space.S200}` }}>
                <Text size="L400" priority="300">
                  {mem.displayName}
                </Text>
              </Box>
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={<Icon size="100" src={Icons.User} />}
                onClick={() => {
                  setViewingProfileUser(mem);
                  closeContextMenu();
                }}
              >
                <Text size="T200">View Profile</Text>
              </MenuItem>
              {mem.userId !== currentUser?.userId && (
                <MenuItem
                  size="300"
                  radii="300"
                  variant="Surface"
                  before={<Icon size="100" src={Icons.Message} />}
                  onClick={() => {
                    startDirectMessage(mem);
                    closeContextMenu();
                  }}
                >
                  <Text size="T200">Direct Message</Text>
                </MenuItem>
              )}
              {effectivePermissions.manageRoles && !isFounderMember && (
                <>
                  <Line variant="Surface" size="300" />
                  <MenuItem
                    size="300"
                    radii="300"
                    variant="Surface"
                    before={<Icon size="100" src={Icons.Shield} />}
                    onClick={() => {
                      const nextLevel = mem.powerLevel === 50 ? 0 : 50;
                      const nextRoles =
                        nextLevel === 50 ? ['role_moderator', 'role_member'] : ['role_member'];
                      updateCurrentUserProfile({
                        userId: mem.userId,
                        powerLevel: nextLevel,
                        roleIds: nextRoles,
                      });
                      closeContextMenu();
                    }}
                  >
                    <Text size="T200">
                      {mem.powerLevel === 50 ? 'Demote to Member' : 'Promote to Moderator'}
                    </Text>
                  </MenuItem>
                </>
              )}
            </>
          )}

          {/* GLOBAL WORKSPACE CONTEXT MENU */}
          {contextMenu.kind === 'global' && (
            <>
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={<Icon size="100" src={Icons.Search} />}
                onClick={() => {
                  setIsQuickSwitcherOpen(true);
                  closeContextMenu();
                }}
              >
                <Text size="T200">Quick Switcher (Ctrl+K)</Text>
              </MenuItem>
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={<Icon size="100" src={Icons.Plus} />}
                onClick={() => {
                  setIsCreateRoomOpen(true);
                  closeContextMenu();
                }}
              >
                <Text size="T200">Create Channel</Text>
              </MenuItem>
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={<Icon size="100" src={Icons.Space} />}
                onClick={() => {
                  setIsCreateSpaceOpen(true);
                  closeContextMenu();
                }}
              >
                <Text size="T200">Create Server</Text>
              </MenuItem>
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={<Icon size="100" src={Icons.Setting} />}
                onClick={() => {
                  setIsRoomSettingsOpen(true);
                  closeContextMenu();
                }}
              >
                <Text size="T200">Channel Settings</Text>
              </MenuItem>
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={<Icon size="100" src={Icons.User} />}
                onClick={() => {
                  setIsAccountSwitcherOpen(true);
                  closeContextMenu();
                }}
              >
                <Text size="T200">Switch Account</Text>
              </MenuItem>
              {effectivePermissions.adminPanel && (
                <MenuItem
                  size="300"
                  radii="300"
                  variant="Surface"
                  before={<Icon size="100" src={Icons.ShieldLock} />}
                  onClick={() => {
                    setActiveTab('admin');
                    closeContextMenu();
                  }}
                >
                  <Text size="T200">Admin &amp; Database</Text>
                </MenuItem>
              )}
              <Line variant="Surface" size="300" />
              <MenuItem
                size="300"
                radii="300"
                variant="Surface"
                before={<Icon size="100" src={Icons.Setting} />}
                onClick={() => {
                  setIsSettingsOpen(true);
                  closeContextMenu();
                }}
              >
                <Text size="T200">User Settings</Text>
              </MenuItem>
            </>
          )}
        </Box>
      </Menu>
    </div>
  );
}
