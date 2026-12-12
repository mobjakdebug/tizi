import React, { useEffect } from 'react';
import {
  Bookmark,
  Code,
  Copy,
  CornerUpLeft,
  Folder,
  Forward,
  Hash,
  Link2,
  MessageCircle,
  Pencil,
  Pin,
  Plus,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sliders,
  Trash2,
  User,
} from 'lucide-react';
import { useCinnyNode } from '../cinny-node/CinnyNodeContext';
import { clampContextMenuPosition, estimateContextMenuHeight } from './telegramModalHelpers';

const QUICK_REACTION_EMOJIS = ['👍', '❤️', '🔥', '🚀', '🎉', '👀'];

export function TelegramContextMenu() {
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
  const menuHeight = estimateContextMenuHeight(contextMenu.kind);
  const { left: clampedX, top: clampedY } = clampContextMenuPosition(
    contextMenu.x,
    contextMenu.y,
    menuWidth,
    menuHeight,
    typeof window !== 'undefined' ? window.innerWidth : 1280,
    typeof window !== 'undefined' ? window.innerHeight : 800
  );

  const ev = contextMenu.event;
  const rm = contextMenu.room;
  const sp = contextMenu.space;
  const mem = contextMenu.member;

  const isOwnEvent = Boolean(ev && currentUser && ev.senderId === currentUser.userId);
  const canDeleteEvent = isOwnEvent || effectivePermissions.deleteOthersMessages;
  const eventPlaintext = ev
    ? decryptedMap[ev.eventId]?.plaintext || ev.plaintextFallback || ''
    : '';
  const isFounderMember = Boolean(mem && users[0]?.userId === mem.userId);
  const isBookmarked = Boolean(
    ev && currentUser && (ev.bookmarkedBy || []).includes(currentUser.userId)
  );

  const dividerStyle: React.CSSProperties = {
    height: 1,
    margin: '4px 6px',
    backgroundColor: 'var(--tg-border)',
  };

  const sectionTitleStyle: React.CSSProperties = {
    padding: '6px 10px 4px',
    fontSize: '12px',
    fontWeight: 700,
    color: 'var(--tg-text-muted)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  };

  return (
    <div
      role="menu"
      aria-label="Context Menu"
      data-testid="tg-context-menu"
      className="tg-menu-popover tg-scroll"
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      style={{
        position: 'fixed',
        top: clampedY,
        left: clampedX,
        zIndex: 9999,
        width: menuWidth,
        maxHeight: 'calc(100vh - 24px)',
      }}
    >
      {/* MESSAGE CONTEXT MENU */}
      {contextMenu.kind === 'message' && ev && (
        <>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '4px',
              padding: '4px 6px 6px',
            }}
          >
            {QUICK_REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                aria-label={`React with ${emoji}`}
                onClick={() => {
                  toggleReaction(ev.eventId, emoji);
                  closeContextMenu();
                }}
                style={{
                  width: 34,
                  height: 32,
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: 'var(--tg-bg-hover)',
                  fontSize: '16px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                {emoji}
              </button>
            ))}
          </div>
          <div style={dividerStyle} />

          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              setReplyingToEvent(ev);
              closeContextMenu();
            }}
          >
            <CornerUpLeft size={16} />
            <span>Reply</span>
          </button>

          {isOwnEvent && !ev.redacted && (
            <button
              type="button"
              role="menuitem"
              className="tg-menu-item"
              onClick={() => {
                setEditingEvent({ eventId: ev.eventId, text: eventPlaintext });
                closeContextMenu();
              }}
            >
              <Pencil size={16} />
              <span>Edit Message</span>
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              setForwardingEvent(ev);
              closeContextMenu();
            }}
          >
            <Forward size={16} />
            <span>Forward Message</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              toggleBookmarkEvent(ev.roomId, ev.eventId);
              closeContextMenu();
            }}
          >
            <Bookmark size={16} fill={isBookmarked ? 'currentColor' : 'none'} />
            <span>{isBookmarked ? 'Remove Bookmark' : 'Bookmark Message'}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              togglePinEvent(ev.eventId);
              closeContextMenu();
            }}
          >
            <Pin size={16} />
            <span>Pin / Unpin Message</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              navigator.clipboard?.writeText(eventPlaintext).catch(() => {});
              closeContextMenu();
            }}
          >
            <Copy size={16} />
            <span>Copy Text</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              setInspectedEvent(ev);
              closeContextMenu();
            }}
          >
            <Code size={16} />
            <span>View Event Source</span>
          </button>

          {canDeleteEvent && !ev.redacted && (
            <>
              <div style={dividerStyle} />
              <button
                type="button"
                role="menuitem"
                className="tg-menu-item tg-menu-item-danger"
                onClick={() => {
                  deleteMessage(ev.eventId);
                  closeContextMenu();
                }}
              >
                <Trash2 size={16} />
                <span>Delete Message</span>
              </button>
            </>
          )}
        </>
      )}

      {/* ROOM / CHAT CONTEXT MENU */}
      {contextMenu.kind === 'room' && rm && (
        <>
          <div style={sectionTitleStyle}>{rm.isDirect ? rm.name : `#${rm.name}`}</div>
          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              setSelectedRoomId(rm.roomId);
              setActiveTab(rm.isDirect ? 'direct' : 'home');
              closeContextMenu();
            }}
          >
            <Hash size={16} />
            <span>Open {rm.isDirect ? rm.name : `#${rm.name}`}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              setSelectedRoomId(rm.roomId);
              setIsRoomSettingsOpen(true);
              closeContextMenu();
            }}
          >
            <Settings size={16} />
            <span>Channel Settings</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              navigator.clipboard?.writeText(rm.alias).catch(() => {});
              closeContextMenu();
            }}
          >
            <Link2 size={16} />
            <span>Copy Address</span>
          </button>

          {effectivePermissions.manageRooms && (
            <>
              <div style={dividerStyle} />
              <button
                type="button"
                role="menuitem"
                className="tg-menu-item tg-menu-item-danger"
                onClick={() => {
                  deleteRoomById(rm.roomId);
                  closeContextMenu();
                }}
              >
                <Trash2 size={16} />
                <span>Delete Channel</span>
              </button>
            </>
          )}
        </>
      )}

      {/* SPACE / SERVER FOLDER CONTEXT MENU */}
      {contextMenu.kind === 'space' && sp && (
        <>
          <div style={sectionTitleStyle}>{sp.name}</div>
          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              setSelectedSpaceId(sp.spaceId);
              setActiveTab('space');
              closeContextMenu();
            }}
          >
            <Folder size={16} />
            <span>Open {sp.name}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              setSelectedSpaceId(sp.spaceId);
              setIsSpaceSettingsOpen(true);
              closeContextMenu();
            }}
          >
            <Settings size={16} />
            <span>Server Settings</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              setSelectedSpaceId(sp.spaceId);
              setIsCreateRoomOpen(true);
              closeContextMenu();
            }}
          >
            <Plus size={16} />
            <span>Create Channel</span>
          </button>

          {effectivePermissions.manageRooms && (
            <>
              <div style={dividerStyle} />
              <button
                type="button"
                role="menuitem"
                className="tg-menu-item tg-menu-item-danger"
                onClick={() => {
                  deleteSpaceById(sp.spaceId);
                  closeContextMenu();
                }}
              >
                <Trash2 size={16} />
                <span>Delete Server</span>
              </button>
            </>
          )}
        </>
      )}

      {/* MEMBER CONTEXT MENU */}
      {contextMenu.kind === 'member' && mem && (
        <>
          <div style={sectionTitleStyle}>{mem.displayName}</div>
          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              setViewingProfileUser(mem);
              closeContextMenu();
            }}
          >
            <User size={16} />
            <span>View Profile</span>
          </button>

          {mem.userId !== currentUser?.userId && (
            <button
              type="button"
              role="menuitem"
              className="tg-menu-item"
              onClick={() => {
                startDirectMessage(mem);
                closeContextMenu();
              }}
            >
              <MessageCircle size={16} />
              <span>Direct Message</span>
            </button>
          )}

          {effectivePermissions.manageRoles && !isFounderMember && (
            <>
              <div style={dividerStyle} />
              <button
                type="button"
                role="menuitem"
                className="tg-menu-item"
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
                <Shield size={16} />
                <span>{mem.powerLevel === 50 ? 'Demote to Member' : 'Promote to Moderator'}</span>
              </button>
            </>
          )}
        </>
      )}

      {/* GLOBAL WORKSPACE CONTEXT MENU */}
      {contextMenu.kind === 'global' && (
        <>
          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              setIsQuickSwitcherOpen(true);
              closeContextMenu();
            }}
          >
            <Search size={16} />
            <span>Quick Switcher (Ctrl+K)</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              setIsCreateRoomOpen(true);
              closeContextMenu();
            }}
          >
            <Plus size={16} />
            <span>Create Channel</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              setIsCreateSpaceOpen(true);
              closeContextMenu();
            }}
          >
            <Folder size={16} />
            <span>Create Server Folder</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              setIsRoomSettingsOpen(true);
              closeContextMenu();
            }}
          >
            <Sliders size={16} />
            <span>Channel Settings</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              setIsAccountSwitcherOpen(true);
              closeContextMenu();
            }}
          >
            <User size={16} />
            <span>Switch Account</span>
          </button>

          {effectivePermissions.adminPanel && (
            <button
              type="button"
              role="menuitem"
              className="tg-menu-item"
              onClick={() => {
                setActiveTab('admin');
                closeContextMenu();
              }}
            >
              <ShieldCheck size={16} />
              <span>Admin &amp; Database</span>
            </button>
          )}

          <div style={dividerStyle} />

          <button
            type="button"
            role="menuitem"
            className="tg-menu-item"
            onClick={() => {
              setIsSettingsOpen(true);
              closeContextMenu();
            }}
          >
            <Settings size={16} />
            <span>User Settings</span>
          </button>
        </>
      )}
    </div>
  );
}
