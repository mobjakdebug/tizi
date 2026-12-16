import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
  Download,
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
import { getDownloadableMedia, triggerMediaDownload } from './telegramMessageHelpers';

const QUICK_REACTION_EMOJIS = ['👍', '❤️', '🔥', '😂', '🎉', '👀'];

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
  const [measuredSize, setMeasuredSize] = useState<{ w: number; h: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    setSeenExpanded(false);
    setMeasuredSize(null);
  }, [contextMenu?.event?.eventId, contextMenu?.kind, contextMenu?.x, contextMenu?.y]);

  useLayoutEffect(() => {
    if (!contextMenu || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setMeasuredSize({ w: rect.width, h: rect.height });
    }
  }, [contextMenu, seenExpanded]);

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

  const downloadable = useMemo(() => getDownloadableMedia(ev), [ev]);
  const isCompactMobile = viewport.width <= 640;

  const isOwnEvent = Boolean(ev && currentUser && ev.senderId === currentUser.userId);
  const canDeleteEvent = isOwnEvent || effectivePermissions.deleteOthersMessages;
  const eventPlaintext = ev
    ? decryptedMap[ev.eventId]?.plaintext || ev.plaintextFallback || ''
    : '';
  const isFounderMember = Boolean(mem && users[0]?.userId === mem.userId);
  const isBookmarked = Boolean(
    ev && currentUser && (ev.bookmarkedBy || []).includes(currentUser.userId)
  );
  const hasReactionsPill = Boolean(contextMenu?.kind === 'message' && ev && !ev.redacted);

  const fallbackWidth = isCompactMobile ? Math.min(304, viewport.width - 32) : 232;
  const fallbackHeight = contextMenu
    ? estimateContextMenuHeight(contextMenu.kind) + (hasReactionsPill ? 48 : 0)
    : 340;
  const effectiveW = measuredSize?.w || fallbackWidth;
  const effectiveH = measuredSize?.h || fallbackHeight;

  const desktopPos = contextMenu
    ? clampContextMenuPosition(
        contextMenu.x,
        contextMenu.y,
        effectiveW,
        effectiveH,
        viewport.width,
        viewport.height,
        12
      )
    : { left: 0, top: 0 };

  const mobileCenterLeft = Math.max(16, Math.round((viewport.width - effectiveW) / 2));
  const mobileTop = contextMenu
    ? Math.max(
        16,
        Math.min(
          Math.round(contextMenu.y - Math.min(effectiveH * 0.45, 160)),
          Math.max(16, viewport.height - effectiveH - 16)
        )
      )
    : 16;

  const positionedLeft = isCompactMobile ? mobileCenterLeft : desktopPos.left;
  const positionedTop = isCompactMobile ? mobileTop : desktopPos.top;

  const alignRightEdge = !isCompactMobile && contextMenu ? contextMenu.x > viewport.width * 0.65 : false;
  const transformOrigin = isCompactMobile
    ? 'center center'
    : `${alignRightEdge ? 'right' : 'left'} top`;

  return (
    <AnimatePresence>
      {contextMenu && (
        <>
          {/* Click-outside / mobile blur overlay matching Telegram Web K */}
          <motion.div
            key="tweb-menu-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="tweb-contextmenu-overlay"
            onClick={() => closeContextMenu()}
            onContextMenu={(e: React.MouseEvent) => {
              e.preventDefault();
              closeContextMenu();
            }}
          />

          <motion.div
            ref={wrapRef}
            key="tweb-contextmenu-wrap"
            className="tweb-contextmenu-wrap"
            initial={{ opacity: 0, scale: 0.86 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.88 }}
            transition={{ duration: 0.14, ease: [0.32, 0.72, 0, 1] }}
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
            onContextMenu={(e: React.MouseEvent) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            style={{
              left: positionedLeft,
              top: positionedTop,
              transformOrigin,
              alignItems: isCompactMobile
                ? 'center'
                : alignRightEdge
                ? 'flex-end'
                : 'flex-start',
            }}
          >
            {/* Floating Detached Reaction Capsule (tweb .btn-menu-reactions-container) */}
            {hasReactionsPill && ev && (
              <div
                className="tweb-btn-menu-reactions-container"
                role="group"
                aria-label="Quick reactions"
              >
                {QUICK_REACTION_EMOJIS.map((emoji) => {
                  const reacted = Boolean(
                    currentUser && (ev.reactions?.[emoji] || []).includes(currentUser.userId)
                  );
                  return (
                    <button
                      key={emoji}
                      type="button"
                      className="tweb-btn-menu-reaction"
                      data-reacted={reacted ? 'true' : 'false'}
                      aria-label={`React with ${emoji}`}
                      onClick={() => {
                        toggleReaction(ev.eventId, emoji);
                        closeContextMenu();
                      }}
                    >
                      <span>{emoji}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Main tweb .btn-menu Card */}
            <div
              role="menu"
              aria-label="Context Menu"
              data-testid="tg-context-menu"
              className="tweb-btn-menu tg-scroll"
              style={{
                maxHeight: isCompactMobile ? 'calc(100dvh - 88px)' : 'calc(100dvh - 76px)',
              }}
            >
              {/* MESSAGE CONTEXT MENU */}
              {contextMenu.kind === 'message' && ev && (
                <>
                  {/* Seen By Row (Top, exact Telegram style) */}
                  {!ev.redacted && (
                    <>
                      {seenUsers.length === 0 ? (
                        <div
                          data-testid="tg-seen-by-empty"
                          className="tweb-btn-menu-item is-static"
                        >
                          <span className="tweb-btn-menu-item-icon">
                            <Check size={17} />
                          </span>
                          <span style={{ flex: 1, fontSize: '13.5px' }}>Not seen yet</span>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            role="menuitem"
                            data-testid="tg-seen-by-toggle"
                            className="tweb-btn-menu-item"
                            onClick={() => setSeenExpanded((v) => !v)}
                            style={{ gap: '12px' }}
                          >
                            <span
                              className="tweb-btn-menu-item-icon"
                              style={{ color: 'var(--tg-accent)', opacity: 1 }}
                            >
                              <CheckCheck size={17} />
                            </span>
                            <span
                              style={{
                                flex: 1,
                                minWidth: 0,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                fontSize: '13.5px',
                              }}
                            >
                              {seenUsers.length === 1
                                ? `Seen by ${seenUsers[0].displayName}`
                                : `${seenUsers.length} Seen`}
                            </span>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                flexShrink: 0,
                              }}
                            >
                              <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                                {seenUsers.slice(0, 3).map((u, idx) => (
                                  <span
                                    key={u.userId}
                                    style={{
                                      marginLeft: idx === 0 ? 0 : -6,
                                      borderRadius: '50%',
                                      border: '1.5px solid var(--tg-bg-primary)',
                                      display: 'inline-flex',
                                    }}
                                  >
                                    <TelegramAvatar
                                      name={u.displayName}
                                      seed={u.userId}
                                      avatarUrl={u.avatarUrl}
                                      avatarColor={u.avatarColor}
                                      size={18}
                                    />
                                  </span>
                                ))}
                              </span>
                              {seenExpanded ? (
                                <ChevronUp size={14} style={{ opacity: 0.7 }} />
                              ) : (
                                <ChevronDown size={14} style={{ opacity: 0.7 }} />
                              )}
                            </span>
                          </button>

                          {seenExpanded && (
                            <div data-testid="tg-seen-by-list" className="tweb-seen-inline-list tg-scroll">
                              {seenUsers.map((viewer) => (
                                <button
                                  key={viewer.userId}
                                  type="button"
                                  className="tweb-btn-menu-item"
                                  style={{ gap: '10px', height: isCompactMobile ? 40 : 32 }}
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
                                    size={22}
                                    online={viewer.presence !== 'offline'}
                                  />
                                  <span
                                    style={{
                                      flex: 1,
                                      minWidth: 0,
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      fontSize: '13px',
                                    }}
                                  >
                                    {viewer.displayName}
                                  </span>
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
                        </>
                      )}
                      <hr className="tweb-btn-menu-hr" />
                    </>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    className="tweb-btn-menu-item"
                    onClick={() => {
                      setReplyingToEvent(ev);
                      closeContextMenu();
                    }}
                  >
                    <span className="tweb-btn-menu-item-icon">
                      <CornerUpLeft size={17} />
                    </span>
                    <span>Reply</span>
                  </button>

                  {isOwnEvent && !ev.redacted && eventPlaintext && (
                    <button
                      type="button"
                      role="menuitem"
                      className="tweb-btn-menu-item"
                      onClick={() => {
                        setEditingEvent({ eventId: ev.eventId, text: eventPlaintext });
                        closeContextMenu();
                      }}
                    >
                      <span className="tweb-btn-menu-item-icon">
                        <Pencil size={17} />
                      </span>
                      <span>Edit</span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    className="tweb-btn-menu-item"
                    onClick={() => {
                      setForwardingEvent(ev);
                      closeContextMenu();
                    }}
                  >
                    <span className="tweb-btn-menu-item-icon">
                      <Forward size={17} />
                    </span>
                    <span>Forward</span>
                  </button>

                  {downloadable && (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="tg-menu-download"
                      className="tweb-btn-menu-item"
                      onClick={() => {
                        triggerMediaDownload(downloadable.url, downloadable.filename);
                        closeContextMenu();
                      }}
                    >
                      <span className="tweb-btn-menu-item-icon">
                        <Download size={17} />
                      </span>
                      <span>{downloadable.label}</span>
                    </button>
                  )}

                  {eventPlaintext && (
                    <button
                      type="button"
                      role="menuitem"
                      className="tweb-btn-menu-item"
                      onClick={() => {
                        navigator.clipboard?.writeText(eventPlaintext).catch(() => {});
                        closeContextMenu();
                      }}
                    >
                      <span className="tweb-btn-menu-item-icon">
                        <Copy size={17} />
                      </span>
                      <span>Copy Text</span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    className="tweb-btn-menu-item"
                    onClick={() => {
                      togglePinEvent(ev.eventId);
                      closeContextMenu();
                    }}
                  >
                    <span className="tweb-btn-menu-item-icon">
                      <Pin size={17} />
                    </span>
                    <span>Pin / Unpin</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className="tweb-btn-menu-item"
                    onClick={() => {
                      toggleBookmarkEvent(ev.roomId, ev.eventId);
                      closeContextMenu();
                    }}
                  >
                    <span className="tweb-btn-menu-item-icon">
                      <Bookmark size={17} fill={isBookmarked ? 'currentColor' : 'none'} />
                    </span>
                    <span>{isBookmarked ? 'Remove Bookmark' : 'Save Message'}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className="tweb-btn-menu-item"
                    onClick={() => {
                      setInspectedEvent(ev);
                      closeContextMenu();
                    }}
                  >
                    <span className="tweb-btn-menu-item-icon">
                      <Code size={17} />
                    </span>
                    <span>Message Info</span>
                  </button>

                  {canDeleteEvent && !ev.redacted && (
                    <>
                      <hr className="tweb-btn-menu-hr" />
                      <button
                        type="button"
                        role="menuitem"
                        className="tweb-btn-menu-item danger"
                        onClick={() => {
                          deleteMessage(ev.eventId);
                          closeContextMenu();
                        }}
                      >
                        <span className="tweb-btn-menu-item-icon">
                          <Trash2 size={17} />
                        </span>
                        <span>Delete</span>
                      </button>
                    </>
                  )}
                </>
              )}

              {/* ROOM / CHAT CONTEXT MENU */}
              {contextMenu.kind === 'room' && rm && (
                <>
                  <div className="tweb-btn-menu-header">
                    {rm.isDirect ? rm.name : `#${rm.name}`}
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    className="tweb-btn-menu-item"
                    onClick={() => {
                      setSelectedRoomId(rm.roomId);
                      setActiveTab(rm.isDirect ? 'direct' : 'home');
                      closeContextMenu();
                    }}
                  >
                    <span className="tweb-btn-menu-item-icon">
                      <Hash size={17} />
                    </span>
                    <span>Open Chat</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className="tweb-btn-menu-item"
                    onClick={() => {
                      setSelectedRoomId(rm.roomId);
                      setIsRoomSettingsOpen(true);
                      closeContextMenu();
                    }}
                  >
                    <span className="tweb-btn-menu-item-icon">
                      <Settings size={17} />
                    </span>
                    <span>Channel Settings</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className="tweb-btn-menu-item"
                    onClick={() => {
                      navigator.clipboard?.writeText(rm.alias).catch(() => {});
                      closeContextMenu();
                    }}
                  >
                    <span className="tweb-btn-menu-item-icon">
                      <Link2 size={17} />
                    </span>
                    <span>Copy Address</span>
                  </button>

                  {effectivePermissions.manageRooms && (
                    <>
                      <hr className="tweb-btn-menu-hr" />
                      <button
                        type="button"
                        role="menuitem"
                        className="tweb-btn-menu-item danger"
                        onClick={() => {
                          deleteRoomById(rm.roomId);
                          closeContextMenu();
                        }}
                      >
                        <span className="tweb-btn-menu-item-icon">
                          <Trash2 size={17} />
                        </span>
                        <span>Delete Channel</span>
                      </button>
                    </>
                  )}
                </>
              )}

              {/* SPACE / SERVER FOLDER CONTEXT MENU */}
              {contextMenu.kind === 'space' && sp && (
                <>
                  <div className="tweb-btn-menu-header">{sp.name}</div>
                  <button
                    type="button"
                    role="menuitem"
                    className="tweb-btn-menu-item"
                    onClick={() => {
                      setSelectedSpaceId(sp.spaceId);
                      setActiveTab('space');
                      closeContextMenu();
                    }}
                  >
                    <span className="tweb-btn-menu-item-icon">
                      <Folder size={17} />
                    </span>
                    <span>Open Server</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className="tweb-btn-menu-item"
                    onClick={() => {
                      setSelectedSpaceId(sp.spaceId);
                      setIsSpaceSettingsOpen(true);
                      closeContextMenu();
                    }}
                  >
                    <span className="tweb-btn-menu-item-icon">
                      <Settings size={17} />
                    </span>
                    <span>Server Settings</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className="tweb-btn-menu-item"
                    onClick={() => {
                      setSelectedSpaceId(sp.spaceId);
                      setIsCreateRoomOpen(true);
                      closeContextMenu();
                    }}
                  >
                    <span className="tweb-btn-menu-item-icon">
                      <Plus size={17} />
                    </span>
                    <span>Create Channel</span>
                  </button>

                  {effectivePermissions.manageRooms && (
                    <>
                      <hr className="tweb-btn-menu-hr" />
                      <button
                        type="button"
                        role="menuitem"
                        className="tweb-btn-menu-item danger"
                        onClick={() => {
                          deleteSpaceById(sp.spaceId);
                          closeContextMenu();
                        }}
                      >
                        <span className="tweb-btn-menu-item-icon">
                          <Trash2 size={17} />
                        </span>
                        <span>Delete Server</span>
                      </button>
                    </>
                  )}
                </>
              )}

              {/* MEMBER CONTEXT MENU */}
              {contextMenu.kind === 'member' && mem && (
                <>
                  <div className="tweb-btn-menu-header">{mem.displayName}</div>
                  <button
                    type="button"
                    role="menuitem"
                    className="tweb-btn-menu-item"
                    onClick={() => {
                      setViewingProfileUser(mem);
                      closeContextMenu();
                    }}
                  >
                    <span className="tweb-btn-menu-item-icon">
                      <User size={17} />
                    </span>
                    <span>View Profile</span>
                  </button>

                  {mem.userId !== currentUser?.userId && (
                    <button
                      type="button"
                      role="menuitem"
                      className="tweb-btn-menu-item"
                      onClick={() => {
                        startDirectMessage(mem);
                        closeContextMenu();
                      }}
                    >
                      <span className="tweb-btn-menu-item-icon">
                        <MessageCircle size={17} />
                      </span>
                      <span>Send Message</span>
                    </button>
                  )}

                  {effectivePermissions.manageRoles && !isFounderMember && (
                    <>
                      <hr className="tweb-btn-menu-hr" />
                      <button
                        type="button"
                        role="menuitem"
                        className="tweb-btn-menu-item"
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
                        <span className="tweb-btn-menu-item-icon">
                          <Shield size={17} />
                        </span>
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
                    className="tweb-btn-menu-item"
                    onClick={() => {
                      setIsQuickSwitcherOpen(true);
                      closeContextMenu();
                    }}
                  >
                    <span className="tweb-btn-menu-item-icon">
                      <Search size={17} />
                    </span>
                    <span>Quick Switcher</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className="tweb-btn-menu-item"
                    onClick={() => {
                      setIsCreateRoomOpen(true);
                      closeContextMenu();
                    }}
                  >
                    <span className="tweb-btn-menu-item-icon">
                      <Plus size={17} />
                    </span>
                    <span>Create Channel</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className="tweb-btn-menu-item"
                    onClick={() => {
                      setIsCreateSpaceOpen(true);
                      closeContextMenu();
                    }}
                  >
                    <span className="tweb-btn-menu-item-icon">
                      <Folder size={17} />
                    </span>
                    <span>Create Server</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className="tweb-btn-menu-item"
                    onClick={() => {
                      setIsRoomSettingsOpen(true);
                      closeContextMenu();
                    }}
                  >
                    <span className="tweb-btn-menu-item-icon">
                      <Sliders size={17} />
                    </span>
                    <span>Channel Settings</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className="tweb-btn-menu-item"
                    onClick={() => {
                      setIsAccountSwitcherOpen(true);
                      closeContextMenu();
                    }}
                  >
                    <span className="tweb-btn-menu-item-icon">
                      <User size={17} />
                    </span>
                    <span>Switch Account</span>
                  </button>

                  {effectivePermissions.adminPanel && (
                    <button
                      type="button"
                      role="menuitem"
                      className="tweb-btn-menu-item"
                      onClick={() => {
                        setActiveTab('admin');
                        closeContextMenu();
                      }}
                    >
                      <span className="tweb-btn-menu-item-icon">
                        <ShieldCheck size={17} />
                      </span>
                      <span>Admin &amp; Database</span>
                    </button>
                  )}

                  <hr className="tweb-btn-menu-hr" />

                  <button
                    type="button"
                    role="menuitem"
                    className="tweb-btn-menu-item"
                    onClick={() => {
                      setIsSettingsOpen(true);
                      closeContextMenu();
                    }}
                  >
                    <span className="tweb-btn-menu-item-icon">
                      <Settings size={17} />
                    </span>
                    <span>Settings</span>
                  </button>
                </>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
