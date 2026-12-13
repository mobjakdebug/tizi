import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bookmark,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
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
import { UserProfile } from '../../shared/types';
import { useCinnyNode } from '../cinny-node/CinnyNodeContext';
import { TelegramAvatar } from './TelegramAvatar';
import { clampContextMenuPosition, estimateContextMenuHeight } from './telegramModalHelpers';

const QUICK_REACTION_EMOJIS = ['👍', '❤️', '🔥', '🚀', '🎉', '👀'];

export function TelegramContextMenu() {
  const {
    contextMenu,
    closeContextMenu,
    currentUser,
    users,
    readWatermarks,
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

  const [seenExpanded, setSeenExpanded] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  useEffect(() => {
    const onResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    setSeenExpanded(false);
  }, [contextMenu?.event?.eventId, contextMenu?.kind, contextMenu?.x, contextMenu?.y]);

  useEffect(() => {
    if (!contextMenu) return undefined;
    const handleClickOutside = () => closeContextMenu();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeContextMenu();
    };
    const timer = setTimeout(() => {
      window.addEventListener('click', handleClickOutside);
    }, 0);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('click', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [contextMenu, closeContextMenu]);

  const ev = contextMenu?.event;
  const rm = contextMenu?.room;
  const sp = contextMenu?.space;
  const mem = contextMenu?.member;

  const seenUsers = useMemo(() => {
    if (!ev || ev.redacted) return [];
    const roomWatermarks = (ev.roomId && readWatermarks[ev.roomId]) || {};
    const seenIds = new Set<string>(
      (ev.readBy || []).filter((uid) => uid !== ev.senderId)
    );
    for (const [uid, ts] of Object.entries(roomWatermarks)) {
      if (uid !== ev.senderId && typeof ts === 'number' && ts >= ev.timestamp) {
        seenIds.add(uid);
      }
    }
    return Array.from(seenIds).map((uid): UserProfile => {
      const existing = users.find((u) => u.userId === uid);
      if (existing) return existing;
      const fallbackName = uid.split(':')[0].replace(/^@/, '') || 'Member';
      return {
        userId: uid,
        username: fallbackName,
        displayName: fallbackName,
        avatarColor: '#8774E1',
        powerLevel: 0,
        roleIds: ['role_member'],
        presence: 'offline',
        statusText: '',
        verified: false,
        deviceId: 'UNKNOWN',
        fingerprint: '',
        createdAt: ev.timestamp,
      };
    });
  }, [ev, readWatermarks, users]);

  const isCompactMobile = viewport.width <= 640;
  const menuWidth = isCompactMobile ? Math.min(440, viewport.width) : 262;
  const baseMenuHeight = contextMenu ? estimateContextMenuHeight(contextMenu.kind) + 56 : 360;
  const { left: clampedX, top: clampedY } = contextMenu
    ? clampContextMenuPosition(
        contextMenu.x,
        contextMenu.y,
        menuWidth,
        baseMenuHeight,
        viewport.width,
        viewport.height
      )
    : { left: 0, top: 0 };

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
    <AnimatePresence>
      {contextMenu && (
        <>
          {isCompactMobile && (
            <motion.div
              key="tg-menu-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => closeContextMenu()}
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 9998,
                backgroundColor: 'rgba(0, 0, 0, 0.5)',
                backdropFilter: 'blur(3px)',
              }}
            />
          )}

          <motion.div
            key="tg-context-menu-panel"
            role="menu"
            aria-label="Context Menu"
            data-testid="tg-context-menu"
            className="tg-menu-popover tg-scroll"
            initial={
              isCompactMobile
                ? { opacity: 0, y: 44 }
                : { opacity: 0, scale: 0.92, y: -4 }
            }
            animate={
              isCompactMobile
                ? { opacity: 1, y: 0 }
                : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              isCompactMobile
                ? { opacity: 0, y: 36 }
                : { opacity: 0, scale: 0.94, y: -2 }
            }
            transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
            onContextMenu={(e: React.MouseEvent) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            style={
              isCompactMobile
                ? {
                    position: 'fixed',
                    left: 0,
                    right: 0,
                    bottom: 0,
                    margin: '0 auto',
                    zIndex: 9999,
                    width: '100%',
                    maxWidth: 460,
                    maxHeight: '78vh',
                    borderRadius: '18px 18px 0 0',
                    padding: '8px 10px max(16px, env(safe-area-inset-bottom))',
                    transformOrigin: 'bottom center',
                  }
                : {
                    position: 'fixed',
                    top: clampedY,
                    left: clampedX,
                    zIndex: 9999,
                    width: menuWidth,
                    maxHeight: 'calc(100vh - 24px)',
                    transformOrigin: 'top left',
                  }
            }
          >
            {isCompactMobile && (
              <div
                aria-hidden="true"
                style={{
                  width: 38,
                  height: 4,
                  borderRadius: '999px',
                  backgroundColor: 'var(--tg-border-strong)',
                  margin: '2px auto 8px',
                  flexShrink: 0,
                }}
              />
            )}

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
                    <motion.button
                      key={emoji}
                      type="button"
                      whileTap={{ scale: 0.84 }}
                      aria-label={`React with ${emoji}`}
                      onClick={() => {
                        toggleReaction(ev.eventId, emoji);
                        closeContextMenu();
                      }}
                      style={{
                        flex: 1,
                        height: isCompactMobile ? 40 : 34,
                        borderRadius: '10px',
                        border: 'none',
                        backgroundColor: 'var(--tg-bg-hover)',
                        fontSize: isCompactMobile ? '19px' : '16px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      {emoji}
                    </motion.button>
                  ))}
                </div>

                {/* Real "Seen by" Viewer Status & Expandable List */}
                {!ev.redacted && (
                  <>
                    <div style={dividerStyle} />
                    {seenUsers.length === 0 ? (
                      <div
                        data-testid="tg-seen-by-empty"
                        style={{
                          height: 36,
                          padding: '0 12px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          fontSize: '13px',
                          color: 'var(--tg-text-muted)',
                        }}
                      >
                        <Check size={16} />
                        <span>Not seen yet</span>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="tg-seen-by-toggle"
                          className="tg-menu-item"
                          onClick={() => setSeenExpanded((v) => !v)}
                          style={{ justifyContent: 'space-between' }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                            <CheckCheck
                              size={16}
                              style={{ color: 'var(--tg-accent)', flexShrink: 0 }}
                            />
                            <span
                              style={{
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {seenUsers.length === 1
                                ? `Seen by ${seenUsers[0].displayName}`
                                : `${seenUsers.length} Seen`}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center' }}>
                              {seenUsers.slice(0, 3).map((u, idx) => (
                                <div
                                  key={u.userId}
                                  style={{
                                    marginLeft: idx === 0 ? 0 : -7,
                                    borderRadius: '50%',
                                    border: '1.5px solid var(--tg-bg-primary)',
                                  }}
                                >
                                  <TelegramAvatar
                                    name={u.displayName}
                                    seed={u.userId}
                                    avatarUrl={u.avatarUrl}
                                    avatarColor={u.avatarColor}
                                    size={19}
                                  />
                                </div>
                              ))}
                            </div>
                            {seenExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                          </div>
                        </button>

                        {seenExpanded && (
                          <div
                            data-testid="tg-seen-by-list"
                            className="tg-scroll"
                            style={{
                              maxHeight: 168,
                              margin: '2px 6px 4px',
                              padding: '4px',
                              borderRadius: '10px',
                              backgroundColor: 'var(--tg-bg-secondary)',
                              border: '1px solid var(--tg-border)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '2px',
                            }}
                          >
                            {seenUsers.map((viewer) => (
                              <button
                                key={viewer.userId}
                                type="button"
                                className="tg-menu-item"
                                style={{ height: 36, padding: '0 8px', gap: '9px' }}
                                onClick={() => {
                                  const matched = users.find((u) => u.userId === viewer.userId);
                                  if (matched) setViewingProfileUser(matched);
                                  closeContextMenu();
                                }}
                              >
                                <TelegramAvatar
                                  name={viewer.displayName}
                                  seed={viewer.userId}
                                  avatarUrl={viewer.avatarUrl}
                                  avatarColor={viewer.avatarColor}
                                  size={24}
                                  online={viewer.presence !== 'offline'}
                                />
                                <div style={{ minWidth: 0, flex: 1, textAlign: 'left' }}>
                                  <div
                                    style={{
                                      fontSize: '13px',
                                      fontWeight: 600,
                                      whiteSpace: 'nowrap',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                    }}
                                  >
                                    {viewer.displayName}
                                  </div>
                                </div>
                                <span
                                  style={{
                                    fontSize: '11.5px',
                                    color: 'var(--tg-text-muted)',
                                    flexShrink: 0,
                                  }}
                                >
                                  @{viewer.username}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}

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
                      <span>
                        {mem.powerLevel === 50 ? 'Demote to Member' : 'Promote to Moderator'}
                      </span>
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
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
