import React, { useEffect, useMemo, useState } from 'react';
import classNames from 'classnames';
import {
  Avatar,
  Box,
  Header,
  Icon,
  IconButton,
  Icons,
  Input,
  Line,
  Scroll,
  Text,
  Tooltip,
  TooltipProvider,
  config,
  toRem,
} from 'folds';
import * as css from '../features/room/MembersDrawer.css';
import { ContainerColor } from '../styles/ContainerColor.css';
import { TypingIndicator } from '../components/typing-indicator';
import { nameInitials } from '../utils/common';
import { timeDayMonthYear, timeHourMinute } from '../utils/time';
import { useCinnyNode } from './CinnyNodeContext';
import { RichMarkdownBody } from './CinnyRichMediaComponents';
import { UserProfile } from '../../shared/types';

const PRESENCE_COLORS: Record<string, string> = {
  online: '#10B981',
  idle: '#F59E0B',
  dnd: '#EF4444',
  offline: '#64748B',
};

const PRESENCE_LABELS: Record<string, string> = {
  online: 'Online',
  idle: 'Idle',
  dnd: 'Do Not Disturb',
  offline: 'Offline',
};

type RightDrawerTab = 'people' | 'profile' | 'room';
type RoomMediaSubTab = 'overview' | 'pins' | 'files' | 'polls';

export function CinnyMembersDrawer() {
  const {
    rooms,
    spaces,
    selectedRoomId,
    users,
    roles,
    currentUser,
    eventsByRoom,
    decryptedMap,
    typingByRoom,
    setShowMembersDrawer,
    viewingProfileUser,
    setViewingProfileUser,
    setVerifyingUser,
    setIsSettingsOpen,
    setIsRoomSettingsOpen,
    setIsSessionSecurityOpen,
    setSelectedRoomId,
    startDirectMessage,
    toggleFavoriteRoom,
    togglePinEvent,
    openContextMenu,
    rightDrawerWidth,
    setRightDrawerWidth,
    deviceKeyBundle,
    rotateDeviceEcdhKeys,
  } = useCinnyNode();

  const [activeTab, setActiveTabState] = useState<RightDrawerTab>('people');
  const [roomSubTab, setRoomSubTab] = useState<RoomMediaSubTab>('overview');
  const [query, setQuery] = useState('');
  const [hoveredMemberId, setHoveredMemberId] = useState<string | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [memberNote, setMemberNote] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedFp, setCopiedFp] = useState(false);
  const [isResizingRight, setIsResizingRight] = useState(false);
  const [rotatingEcdh, setRotatingEcdh] = useState(false);

  const currentRoom = useMemo(
    () => rooms.find((r) => r.roomId === selectedRoomId) || rooms[0],
    [rooms, selectedRoomId]
  );

  // Determine the inspected member for the inline "Profile" tab in the right menu
  const inspectedMember = useMemo(() => {
    if (viewingProfileUser) {
      const fresh = users.find((u) => u.userId === viewingProfileUser.userId);
      if (fresh) return fresh;
    }
    if (selectedMemberId) {
      const found = users.find((u) => u.userId === selectedMemberId);
      if (found) return found;
    }
    if (currentRoom?.isDirect && currentRoom.directUserId) {
      const dmPartner = users.find((u) => u.userId === currentRoom.directUserId);
      if (dmPartner) return dmPartner;
    }
    const otherUser = users.find((u) => u.userId !== currentUser?.userId);
    return otherUser || currentUser || users[0] || null;
  }, [viewingProfileUser, selectedMemberId, currentRoom, users, currentUser]);

  // Sync local personal note for the inspected member
  useEffect(() => {
    if (!inspectedMember) return;
    try {
      const saved = localStorage.getItem(`tizi_user_note_${inspectedMember.userId}`) || '';
      setMemberNote(saved);
    } catch {
      setMemberNote('');
    }
  }, [inspectedMember?.userId]);

  const handleSaveNote = (val: string) => {
    setMemberNote(val);
    if (!inspectedMember) return;
    try {
      localStorage.setItem(`tizi_user_note_${inspectedMember.userId}`, val);
    } catch {
      // ignore storage errors
    }
  };

  const roomEvents = useMemo(
    () => (currentRoom ? eventsByRoom[currentRoom.roomId] || [] : []),
    [eventsByRoom, currentRoom]
  );

  const pinnedEvents = useMemo(
    () =>
      roomEvents.filter((ev) => (currentRoom?.pinnedEventIds || []).includes(ev.eventId)),
    [roomEvents, currentRoom]
  );

  const fileEvents = useMemo(
    () => roomEvents.filter((ev) => Boolean(ev.attachment)),
    [roomEvents]
  );

  const pollEvents = useMemo(
    () => roomEvents.filter((ev) => Boolean(ev.pollData)),
    [roomEvents]
  );

  const roomMembers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) =>
      q
        ? u.displayName.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          (u.statusText && u.statusText.toLowerCase().includes(q))
        : true
    );
  }, [users, query]);

  const groupedByRole = useMemo(() => {
    const admins = roomMembers.filter((m) => m.powerLevel >= 100);
    const moderators = roomMembers.filter((m) => m.powerLevel >= 50 && m.powerLevel < 100);
    const onlineRegular = roomMembers.filter(
      (m) => m.powerLevel < 50 && (m.presence || 'online') !== 'offline'
    );
    const offlineRegular = roomMembers.filter(
      (m) => m.powerLevel < 50 && m.presence === 'offline'
    );

    const groups: Array<{ label: string; badge: string; accent: string; items: UserProfile[] }> = [];
    if (admins.length > 0) {
      groups.push({
        label: `SERVER OWNER — ${admins.length}`,
        badge: 'Owner',
        accent: '#F59E0B',
        items: admins,
      });
    }
    if (moderators.length > 0) {
      groups.push({
        label: `MODERATORS — ${moderators.length}`,
        badge: 'Mod',
        accent: '#818CF8',
        items: moderators,
      });
    }
    if (onlineRegular.length > 0) {
      groups.push({
        label: `ONLINE MEMBERS — ${onlineRegular.length}`,
        badge: 'Member',
        accent: '#10B981',
        items: onlineRegular,
      });
    }
    if (offlineRegular.length > 0) {
      groups.push({
        label: `OFFLINE — ${offlineRegular.length}`,
        badge: 'Offline',
        accent: '#64748B',
        items: offlineRegular,
      });
    }
    return groups;
  }, [roomMembers]);

  const typingUsers = typingByRoom[selectedRoomId] || [];

  const mutualChannelsForInspected = useMemo(() => {
    if (!inspectedMember) return [];
    return rooms.filter(
      (r) => !r.isDirect && r.memberIds.includes(inspectedMember.userId)
    );
  }, [rooms, inspectedMember]);

  const inspectedRoles = useMemo(() => {
    if (!inspectedMember) return [];
    return roles.filter(
      (r) =>
        (inspectedMember.roleIds || []).includes(r.roleId) ||
        (inspectedMember.powerLevel >= 100 && r.powerLevel >= 100) ||
        (inspectedMember.powerLevel < 50 && r.isDefault)
    );
  }, [roles, inspectedMember]);

  const handleTagUserInComposer = (username: string) => {
    window.dispatchEvent(
      new CustomEvent('tizi:insert-mention', {
        detail: { username },
      })
    );
  };

  const handleExportChat = () => {
    if (!currentRoom) return;
    const lines = roomEvents.map((ev) => {
      const sender = users.find((u) => u.userId === ev.senderId);
      const name = sender?.displayName || ev.senderId;
      const text =
        decryptedMap[ev.eventId]?.plaintext ||
        ev.plaintextFallback ||
        (ev.attachment ? `[Attachment: ${ev.attachment.name}]` : '');
      return `[${new Date(ev.timestamp).toISOString()}] ${name}: ${text}`;
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentRoom.name}-export.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const startRightDrawerResize = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsResizingRight(true);
    const startX = e.clientX;
    const startWidth = rightDrawerWidth;
    const onMove = (moveEvent: MouseEvent) => {
      setRightDrawerWidth(startWidth - (moveEvent.clientX - startX));
    };
    const onUp = () => {
      setIsResizingRight(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <Box
      className={classNames(css.MembersDrawer, ContainerColor({ variant: 'Background' }))}
      shrink="No"
      direction="Column"
      style={{
        width: toRem(rightDrawerWidth),
        minWidth: toRem(rightDrawerWidth),
        maxWidth: toRem(rightDrawerWidth),
        position: 'relative',
        backgroundColor: 'var(--tizi-bg-sidebar)',
        color: 'var(--tizi-text-primary)',
        borderLeft: '1px solid var(--tizi-border-subtle)',
        transition: 'background-color 180ms ease, color 180ms ease',
      }}
    >
      {/* Left-Edge Resizer Handle */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize right room info menu"
        data-testid="right-drawer-resizer"
        data-dragging={isResizingRight ? 'true' : 'false'}
        className="tizi-resizer-handle"
        onMouseDown={startRightDrawerResize}
        onDoubleClick={() => setRightDrawerWidth(300)}
        title="Drag to resize right menu (double-click to reset)"
        style={{
          position: 'absolute',
          top: 0,
          left: -2,
          bottom: 0,
          width: 6,
          zIndex: 10,
        }}
      />

      {/* Stoat-Inspired Right Menu 3-Lens Header */}
      <Header
        className={css.MembersDrawerHeader}
        variant="Background"
        size="600"
        style={{
          backgroundColor: 'var(--tizi-bg-sidebar)',
          borderBottom: '1px solid var(--tizi-border-subtle)',
          padding: '0 10px',
          flexShrink: 0,
        }}
      >
        <Box grow="Yes" alignItems="Center" justifyContent="SpaceBetween" gap="100">
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '2px',
              padding: '3px',
              borderRadius: '9px',
              backgroundColor: 'var(--tizi-bg-elevated)',
              border: '1px solid var(--tizi-border-subtle)',
            }}
          >
            <button
              type="button"
              data-testid="right-tab-people"
              onClick={() => setActiveTabState('people')}
              style={{
                padding: '4px 9px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: activeTab === 'people' ? 'var(--tizi-accent)' : 'transparent',
                color: activeTab === 'people' ? '#FFFFFF' : 'var(--tizi-text-secondary)',
                fontWeight: 700,
                fontSize: '11.5px',
                cursor: 'pointer',
                transition: 'all 120ms ease',
              }}
            >
              Members · {users.length}
            </button>
            <button
              type="button"
              data-testid="right-tab-profile"
              onClick={() => setActiveTabState('profile')}
              style={{
                padding: '4px 9px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: activeTab === 'profile' ? 'var(--tizi-accent)' : 'transparent',
                color: activeTab === 'profile' ? '#FFFFFF' : 'var(--tizi-text-secondary)',
                fontWeight: 700,
                fontSize: '11.5px',
                cursor: 'pointer',
                transition: 'all 120ms ease',
              }}
            >
              Profile
            </button>
            <button
              type="button"
              data-testid="right-tab-room"
              onClick={() => setActiveTabState('room')}
              style={{
                padding: '4px 9px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: activeTab === 'room' ? 'var(--tizi-accent)' : 'transparent',
                color: activeTab === 'room' ? '#FFFFFF' : 'var(--tizi-text-secondary)',
                fontWeight: 700,
                fontSize: '11.5px',
                cursor: 'pointer',
                transition: 'all 120ms ease',
              }}
            >
              Room Info
            </button>
          </div>

          <TooltipProvider
            position="Bottom"
            align="End"
            offset={4}
            tooltip={
              <Tooltip>
                <Text>Close Right Menu</Text>
              </Tooltip>
            }
          >
            {(triggerRef) => (
              <IconButton
                ref={triggerRef}
                size="300"
                radii="300"
                variant="Background"
                aria-label="Close Members Drawer"
                onClick={() => setShowMembersDrawer(false)}
              >
                <Icon size="100" src={Icons.Cross} />
              </IconButton>
            )}
          </TooltipProvider>
        </Box>
      </Header>

      <Box className={css.MemberDrawerContentBase} grow="Yes" direction="Column" style={{ minHeight: 0 }}>
        <Scroll variant="Background" size="300" visibility="Hover" hideTrack>
          {/* TAB 1: STOAT ROLE-GROUPED MEMBERS & QUICK ACTIONS */}
          {activeTab === 'people' && (
            <Box
              className={css.MemberDrawerContent}
              direction="Column"
              gap="300"
              style={{ padding: '12px 10px' }}
            >
              {/* Search Filter */}
              <div style={{ padding: '0 2px' }}>
                <Input
                  value={query}
                  onChange={(e: any) => setQuery(e.target.value)}
                  placeholder="Filter room members..."
                  aria-label="Search members"
                  variant="Surface"
                  size="300"
                  radii="300"
                  before={<Icon size="50" src={Icons.Search} />}
                  after={
                    query ? (
                      <IconButton
                        size="300"
                        radii="300"
                        variant="Surface"
                        aria-label="Clear member search"
                        onClick={() => setQuery('')}
                      >
                        <Icon size="50" src={Icons.Cross} />
                      </IconButton>
                    ) : undefined
                  }
                />
              </div>

              {/* Channel Quick Summary Strip */}
              {currentRoom && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '6px',
                    padding: '8px 10px',
                    borderRadius: '10px',
                    backgroundColor: 'var(--tizi-bg-elevated)',
                    border: '1px solid var(--tizi-border-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                    <Icon
                      size="50"
                      src={currentRoom.isDirect ? Icons.User : Icons.Hash}
                      style={{ color: 'var(--tizi-accent)', flexShrink: 0 }}
                    />
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: 700,
                        color: 'var(--tizi-text-primary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {currentRoom.name}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTabState('room');
                        setRoomSubTab('pins');
                      }}
                      style={{
                        padding: '2px 7px',
                        borderRadius: '6px',
                        border: '1px solid var(--tizi-border-subtle)',
                        backgroundColor: 'var(--tizi-bg-canvas)',
                        color: 'var(--tizi-text-secondary)',
                        fontSize: '10.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      📌 {pinnedEvents.length}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTabState('room');
                        setRoomSubTab('files');
                      }}
                      style={{
                        padding: '2px 7px',
                        borderRadius: '6px',
                        border: '1px solid var(--tizi-border-subtle)',
                        backgroundColor: 'var(--tizi-bg-canvas)',
                        color: 'var(--tizi-text-secondary)',
                        fontSize: '10.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      📎 {fileEvents.length}
                    </button>
                  </div>
                </div>
              )}

              {/* Role Groups */}
              {groupedByRole.map((group) => (
                <Box key={group.label} direction="Column" gap="100">
                  <Box
                    alignItems="Center"
                    justifyContent="SpaceBetween"
                    style={{ padding: '2px 6px 2px' }}
                  >
                    <Box alignItems="Center" gap="100">
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: '50%',
                          backgroundColor: group.accent,
                          display: 'inline-block',
                        }}
                      />
                      <span
                        style={{
                          fontSize: '10.5px',
                          fontWeight: 800,
                          letterSpacing: '0.06em',
                          color: 'var(--tizi-text-muted)',
                        }}
                      >
                        {group.label}
                      </span>
                    </Box>
                  </Box>

                  {group.items.map((member) => {
                    const isTyping = typingUsers.includes(member.userId);
                    const isHovered = hoveredMemberId === member.userId;
                    const isSelected = inspectedMember?.userId === member.userId;
                    const presenceColor =
                      PRESENCE_COLORS[member.presence || 'online'] || PRESENCE_COLORS.online;

                    return (
                      <div
                        key={member.userId}
                        role="button"
                        tabIndex={0}
                        data-testid={`drawer-member-row-${member.username}`}
                        aria-label={member.displayName}
                        onMouseEnter={() => setHoveredMemberId(member.userId)}
                        onMouseLeave={() =>
                          setHoveredMemberId((prev) => (prev === member.userId ? null : prev))
                        }
                        onClick={() => {
                          setSelectedMemberId(member.userId);
                          setViewingProfileUser(member);
                        }}
                        onKeyDown={(e: any) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedMemberId(member.userId);
                            setViewingProfileUser(member);
                          }
                        }}
                        onContextMenu={(e: any) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openContextMenu({
                            x: e.clientX,
                            y: e.clientY,
                            kind: 'member',
                            member,
                          });
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          padding: '7px 8px',
                          borderRadius: '10px',
                          cursor: 'pointer',
                          backgroundColor: isHovered
                            ? 'var(--tizi-bg-hover)'
                            : isSelected
                              ? 'var(--tizi-accent-soft)'
                              : 'transparent',
                          border: isHovered
                            ? '1px solid var(--tizi-border-subtle)'
                            : '1px solid transparent',
                          transition: 'all 120ms ease',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                          <div style={{ position: 'relative', flexShrink: 0 }}>
                            <Avatar size="300" radii="Pill" style={{ width: 34, height: 34 }}>
                              {member.avatarUrl ? (
                                <img
                                  src={member.avatarUrl}
                                  alt={member.displayName}
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                              ) : (
                                <Box
                                  alignItems="Center"
                                  justifyContent="Center"
                                  style={{
                                    width: '100%',
                                    height: '100%',
                                    backgroundColor: member.avatarColor || 'var(--tizi-accent)',
                                    color: '#FFFFFF',
                                    fontWeight: 800,
                                  }}
                                >
                                  <Text as="span" size="L400">
                                    {nameInitials(member.displayName, 2)}
                                  </Text>
                                </Box>
                              )}
                            </Avatar>
                            <span
                              style={{
                                position: 'absolute',
                                right: -1,
                                bottom: -1,
                                width: 10,
                                height: 10,
                                borderRadius: '50%',
                                backgroundColor: presenceColor,
                                border: '2px solid var(--tizi-bg-sidebar)',
                              }}
                            />
                          </div>

                          <Box grow="Yes" direction="Column" style={{ minWidth: 0 }}>
                            <Box alignItems="Center" gap="100" style={{ minWidth: 0 }}>
                              <Text
                                as="span"
                                size="T300"
                                truncate
                                style={{
                                  fontWeight: 700,
                                  fontSize: '13px',
                                  color:
                                    member.powerLevel >= 100
                                      ? '#F59E0B'
                                      : member.powerLevel >= 50
                                        ? '#818CF8'
                                        : 'var(--tizi-text-primary)',
                                }}
                              >
                                {member.displayName}
                              </Text>
                              {member.powerLevel >= 100 && (
                                <span
                                  style={{
                                    padding: '1px 5px',
                                    borderRadius: '4px',
                                    backgroundColor: 'rgba(245, 158, 11, 0.14)',
                                    color: '#F59E0B',
                                    fontSize: '9.5px',
                                    fontWeight: 800,
                                    flexShrink: 0,
                                  }}
                                >
                                  OWNER
                                </span>
                              )}
                              {member.powerLevel >= 50 && member.powerLevel < 100 && (
                                <span
                                  style={{
                                    padding: '1px 5px',
                                    borderRadius: '4px',
                                    backgroundColor: 'rgba(99, 102, 241, 0.14)',
                                    color: '#818CF8',
                                    fontSize: '9.5px',
                                    fontWeight: 800,
                                    flexShrink: 0,
                                  }}
                                >
                                  MOD
                                </span>
                              )}
                            </Box>

                            {isTyping ? (
                              <Box alignItems="Center" gap="100">
                                <TypingIndicator size="300" />
                                <Text size="T200" priority="300" style={{ fontSize: '11px' }}>
                                  typing...
                                </Text>
                              </Box>
                            ) : (
                              <Text
                                size="T200"
                                truncate
                                style={{ color: 'var(--tizi-text-muted)', fontSize: '11.5px' }}
                              >
                                {member.statusText
                                  ? `${member.statusEmoji ? `${member.statusEmoji} ` : ''}${member.statusText}`
                                  : `@${member.username}`}
                              </Text>
                            )}
                          </Box>
                        </div>

                        {/* Stoat Hover Quick-Action Cluster: @Tag, DM, Inspect */}
                        {isHovered && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '3px',
                              flexShrink: 0,
                            }}
                          >
                            <button
                              type="button"
                              title={`Tag @${member.username} in message`}
                              aria-label={`Tag @${member.username}`}
                              data-testid={`drawer-tag-${member.username}`}
                              onClick={() => handleTagUserInComposer(member.username)}
                              style={{
                                width: 24,
                                height: 24,
                                borderRadius: '6px',
                                border: '1px solid var(--tizi-border-subtle)',
                                backgroundColor: 'var(--tizi-bg-canvas)',
                                color: 'var(--tizi-accent)',
                                fontWeight: 800,
                                fontSize: '12px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              @
                            </button>
                            {member.userId !== currentUser?.userId && (
                              <button
                                type="button"
                                title={`Direct Message ${member.displayName}`}
                                aria-label={`Direct Message ${member.displayName}`}
                                onClick={() => startDirectMessage(member)}
                                style={{
                                  width: 24,
                                  height: 24,
                                  borderRadius: '6px',
                                  border: '1px solid var(--tizi-border-subtle)',
                                  backgroundColor: 'var(--tizi-bg-canvas)',
                                  color: 'var(--tizi-text-primary)',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <Icon size="50" src={Icons.Message} />
                              </button>
                            )}
                            <button
                              type="button"
                              title="Inspect Profile in Right Panel"
                              aria-label={`Inspect ${member.displayName}`}
                              onClick={() => {
                                setSelectedMemberId(member.userId);
                                setActiveTabState('profile');
                              }}
                              style={{
                                width: 24,
                                height: 24,
                                borderRadius: '6px',
                                border: '1px solid var(--tizi-border-subtle)',
                                backgroundColor: 'var(--tizi-bg-canvas)',
                                color: 'var(--tizi-text-secondary)',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Icon size="50" src={Icons.User} />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </Box>
              ))}
            </Box>
          )}

          {/* TAB 2: STOAT INLINE PROFILE INSPECTOR IN RIGHT MENU */}
          {activeTab === 'profile' && inspectedMember && (
            <Box direction="Column" gap="300" style={{ padding: '12px' }}>
              {/* Member Switcher Pill Strip at Top of Profile Inspector */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  overflowX: 'auto',
                  paddingBottom: '4px',
                }}
              >
                {users.map((u) => {
                  const active = u.userId === inspectedMember.userId;
                  return (
                    <button
                      key={u.userId}
                      type="button"
                      onClick={() => setSelectedMemberId(u.userId)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '4px 9px',
                        borderRadius: '999px',
                        border: active
                          ? '1px solid var(--tizi-accent)'
                          : '1px solid var(--tizi-border-subtle)',
                        backgroundColor: active
                          ? 'var(--tizi-accent-soft)'
                          : 'var(--tizi-bg-elevated)',
                        color: active ? 'var(--tizi-accent)' : 'var(--tizi-text-secondary)',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      <span>{u.displayName}</span>
                    </button>
                  );
                })}
              </div>

              {/* Stoat Profile Hero Card */}
              <div
                data-testid="right-drawer-profile-card"
                style={{
                  borderRadius: '14px',
                  overflow: 'hidden',
                  backgroundColor: 'var(--tizi-bg-elevated)',
                  border: '1px solid var(--tizi-border-subtle)',
                  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.2)',
                }}
              >
                {/* Banner */}
                <div
                  style={{
                    height: 92,
                    background: inspectedMember.bannerUrl
                      ? `url(${inspectedMember.bannerUrl}) center/cover no-repeat`
                      : inspectedMember.bannerGradient ||
                        'linear-gradient(135deg, #0DBD8B 0%, #0F172A 100%)',
                    position: 'relative',
                  }}
                >
                  <span
                    style={{
                      position: 'absolute',
                      top: 8,
                      right: 8,
                      padding: '2px 8px',
                      borderRadius: '6px',
                      backgroundColor: 'rgba(10, 14, 20, 0.72)',
                      backdropFilter: 'blur(6px)',
                      color: '#FFFFFF',
                      fontSize: '10px',
                      fontWeight: 800,
                      letterSpacing: '0.04em',
                    }}
                  >
                    {inspectedMember.powerLevel >= 100
                      ? 'OWNER · PL 100'
                      : inspectedMember.powerLevel >= 50
                        ? `MOD · PL ${inspectedMember.powerLevel}`
                        : 'MEMBER'}
                  </span>
                </div>

                {/* Overlapping Avatar + Identity */}
                <div style={{ padding: '0 14px 14px', marginTop: -32 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-end',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}
                  >
                    <div style={{ position: 'relative', width: 64, height: 64, flexShrink: 0 }}>
                      <div
                        style={{
                          width: 64,
                          height: 64,
                          borderRadius: '50%',
                          overflow: 'hidden',
                          backgroundColor: inspectedMember.avatarColor || 'var(--tizi-accent)',
                          color: '#FFFFFF',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                          fontSize: '20px',
                          border: '4px solid var(--tizi-bg-elevated)',
                        }}
                      >
                        {inspectedMember.avatarUrl ? (
                          <img
                            src={inspectedMember.avatarUrl}
                            alt={inspectedMember.displayName}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        ) : (
                          nameInitials(inspectedMember.displayName, 2)
                        )}
                      </div>
                      <span
                        title={PRESENCE_LABELS[inspectedMember.presence || 'online']}
                        style={{
                          position: 'absolute',
                          right: 2,
                          bottom: 2,
                          width: 14,
                          height: 14,
                          borderRadius: '50%',
                          backgroundColor:
                            PRESENCE_COLORS[inspectedMember.presence || 'online'] || '#10B981',
                          border: '3px solid var(--tizi-bg-elevated)',
                        }}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => setViewingProfileUser(inspectedMember)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '8px',
                        border: '1px solid var(--tizi-border-strong)',
                        backgroundColor: 'var(--tizi-bg-canvas)',
                        color: 'var(--tizi-text-primary)',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Expand Card ↗
                    </button>
                  </div>

                  <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: '16px',
                          fontWeight: 800,
                          color: 'var(--tizi-text-primary)',
                        }}
                      >
                        {inspectedMember.displayName}
                      </span>
                      {inspectedMember.pronouns && (
                        <span
                          style={{
                            padding: '1px 7px',
                            borderRadius: '999px',
                            backgroundColor: 'var(--tizi-bg-canvas)',
                            border: '1px solid var(--tizi-border-subtle)',
                            color: 'var(--tizi-text-secondary)',
                            fontSize: '10.5px',
                            fontWeight: 600,
                          }}
                        >
                          {inspectedMember.pronouns}
                        </span>
                      )}
                    </div>
                    <span
                      style={{
                        fontSize: '12px',
                        color: 'var(--tizi-text-muted)',
                        fontFamily: 'monospace',
                      }}
                    >
                      @{inspectedMember.username} · {PRESENCE_LABELS[inspectedMember.presence || 'online']}
                    </span>
                  </div>

                  {(inspectedMember.statusText || inspectedMember.statusEmoji) && (
                    <div
                      style={{
                        marginTop: '10px',
                        padding: '7px 10px',
                        borderRadius: '9px',
                        backgroundColor: 'var(--tizi-bg-canvas)',
                        border: '1px solid var(--tizi-border-subtle)',
                        fontSize: '12px',
                        color: 'var(--tizi-text-primary)',
                      }}
                    >
                      {inspectedMember.statusEmoji ? `${inspectedMember.statusEmoji} ` : ''}
                      {inspectedMember.statusText}
                    </div>
                  )}

                  {/* Quick Actions Row */}
                  <div
                    style={{
                      marginTop: '12px',
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '6px',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => handleTagUserInComposer(inspectedMember.username)}
                      style={{
                        padding: '7px 10px',
                        borderRadius: '8px',
                        border: '1px solid var(--tizi-accent-border)',
                        backgroundColor: 'var(--tizi-accent-soft)',
                        color: 'var(--tizi-accent)',
                        fontWeight: 700,
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      @ Mention
                    </button>
                    {inspectedMember.userId === currentUser?.userId ? (
                      <button
                        type="button"
                        onClick={() => setIsSettingsOpen(true)}
                        style={{
                          padding: '7px 10px',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: 'var(--tizi-accent)',
                          color: '#FFFFFF',
                          fontWeight: 700,
                          fontSize: '12px',
                          cursor: 'pointer',
                        }}
                      >
                        Edit Profile
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startDirectMessage(inspectedMember)}
                        style={{
                          padding: '7px 10px',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: 'var(--tizi-accent)',
                          color: '#FFFFFF',
                          fontWeight: 700,
                          fontSize: '12px',
                          cursor: 'pointer',
                        }}
                      >
                        Message
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Bio & Roles Card */}
              <div
                style={{
                  padding: '12px',
                  borderRadius: '12px',
                  backgroundColor: 'var(--tizi-bg-elevated)',
                  border: '1px solid var(--tizi-border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 800,
                      letterSpacing: '0.06em',
                      color: 'var(--tizi-text-muted)',
                      marginBottom: '4px',
                    }}
                  >
                    ABOUT ME
                  </div>
                  <div style={{ fontSize: '12.5px', color: 'var(--tizi-text-secondary)', lineHeight: 1.45 }}>
                    {inspectedMember.bio || 'No bio set yet.'}
                  </div>
                </div>

                <Line variant="Surface" size="300" />

                <div>
                  <div
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 800,
                      letterSpacing: '0.06em',
                      color: 'var(--tizi-text-muted)',
                      marginBottom: '6px',
                    }}
                  >
                    SERVER ROLES ({inspectedRoles.length})
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                    {inspectedRoles.map((r) => (
                      <span
                        key={r.roleId}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '3px 8px',
                          borderRadius: '6px',
                          backgroundColor: 'var(--tizi-bg-canvas)',
                          border: '1px solid var(--tizi-border-subtle)',
                          fontSize: '11px',
                          fontWeight: 700,
                          color: 'var(--tizi-text-primary)',
                        }}
                      >
                        <span
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            backgroundColor: r.color || 'var(--tizi-accent)',
                          }}
                        />
                        <span>{r.name}</span>
                      </span>
                    ))}
                  </div>
                </div>

                <Line variant="Surface" size="300" />

                {/* Mutual Channels */}
                <div>
                  <div
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 800,
                      letterSpacing: '0.06em',
                      color: 'var(--tizi-text-muted)',
                      marginBottom: '6px',
                    }}
                  >
                    MUTUAL CHANNELS ({mutualChannelsForInspected.length})
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                    {mutualChannelsForInspected.map((rm) => (
                      <button
                        key={rm.roomId}
                        type="button"
                        onClick={() => setSelectedRoomId(rm.roomId)}
                        style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          border:
                            rm.roomId === selectedRoomId
                              ? '1px solid var(--tizi-accent)'
                              : '1px solid var(--tizi-border-subtle)',
                          backgroundColor:
                            rm.roomId === selectedRoomId
                              ? 'var(--tizi-accent-soft)'
                              : 'var(--tizi-bg-canvas)',
                          color:
                            rm.roomId === selectedRoomId
                              ? 'var(--tizi-accent)'
                              : 'var(--tizi-text-secondary)',
                          fontSize: '11px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        #{rm.name}
                      </button>
                    ))}
                  </div>
                </div>

                <Line variant="Surface" size="300" />

                {/* Personal Note */}
                <div>
                  <div
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 800,
                      letterSpacing: '0.06em',
                      color: 'var(--tizi-text-muted)',
                      marginBottom: '4px',
                    }}
                  >
                    NOTE (PRIVATE TO YOU)
                  </div>
                  <textarea
                    value={memberNote}
                    onChange={(e) => handleSaveNote(e.target.value)}
                    placeholder={`Click to add a private note about ${inspectedMember.displayName}...`}
                    rows={2}
                    style={{
                      width: '100%',
                      padding: '7px 9px',
                      borderRadius: '8px',
                      border: '1px solid var(--tizi-border-subtle)',
                      backgroundColor: 'var(--tizi-bg-canvas)',
                      color: 'var(--tizi-text-primary)',
                      fontSize: '12px',
                      fontFamily: 'inherit',
                      resize: 'vertical',
                      outline: 'none',
                    }}
                  />
                </div>
              </div>
            </Box>
          )}

          {/* TAB 3: ROOM INFO, PINS, FILES & POLLS */}
          {activeTab === 'room' && currentRoom && (
            <Box direction="Column" gap="300" style={{ padding: '12px' }}>
              {/* Sub-navigation pills */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: '4px',
                  padding: '3px',
                  borderRadius: '9px',
                  backgroundColor: 'var(--tizi-bg-elevated)',
                  border: '1px solid var(--tizi-border-subtle)',
                }}
              >
                {(
                  [
                    { id: 'overview', label: 'Info' },
                    { id: 'pins', label: `Pins (${pinnedEvents.length})` },
                    { id: 'files', label: `Files (${fileEvents.length})` },
                    { id: 'polls', label: `Polls (${pollEvents.length})` },
                  ] as const
                ).map((st) => {
                  const active = roomSubTab === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setRoomSubTab(st.id)}
                      style={{
                        padding: '5px 4px',
                        borderRadius: '6px',
                        border: 'none',
                        backgroundColor: active ? 'var(--tizi-bg-canvas)' : 'transparent',
                        color: active ? 'var(--tizi-text-primary)' : 'var(--tizi-text-muted)',
                        fontWeight: active ? 700 : 600,
                        fontSize: '11px',
                        cursor: 'pointer',
                      }}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>

              {roomSubTab === 'overview' && (
                <>
                  {/* Channel Header Card */}
                  <div
                    style={{
                      padding: '16px',
                      borderRadius: '14px',
                      backgroundColor: 'var(--tizi-bg-elevated)',
                      border: '1px solid var(--tizi-border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      textAlign: 'center',
                      gap: '8px',
                    }}
                  >
                    <div
                      style={{
                        width: 56,
                        height: 56,
                        borderRadius: '16px',
                        overflow: 'hidden',
                        backgroundColor: 'var(--tizi-accent)',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                        fontSize: '20px',
                      }}
                    >
                      {currentRoom.avatarUrl ? (
                        <img
                          src={currentRoom.avatarUrl}
                          alt={currentRoom.name}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <span>{nameInitials(currentRoom.name, 2)}</span>
                      )}
                    </div>

                    <div>
                      <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--tizi-text-primary)' }}>
                        {currentRoom.isDirect ? currentRoom.name : `#${currentRoom.name}`}
                      </div>
                      <div style={{ fontSize: '11.5px', color: 'var(--tizi-text-muted)', fontFamily: 'monospace' }}>
                        {currentRoom.alias || `#${currentRoom.name}:tizi.local`}
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '3px 9px',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(16, 185, 129, 0.14)',
                        color: '#10B981',
                        fontSize: '11px',
                        fontWeight: 700,
                      }}
                    >
                      <Icon size="50" src={Icons.ShieldLock} />
                      <span>AES-256-GCM · Ratchet Gen #{currentRoom.ratchetGeneration}</span>
                    </div>

                    <div
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        backgroundColor: 'var(--tizi-bg-canvas)',
                        border: '1px solid var(--tizi-border-subtle)',
                        fontSize: '12px',
                        color: 'var(--tizi-text-secondary)',
                      }}
                    >
                      {currentRoom.topic || 'No channel topic configured.'}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleFavoriteRoom(currentRoom.roomId)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: '1px solid var(--tizi-border-subtle)',
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        color: 'var(--tizi-text-primary)',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <Box alignItems="Center" gap="200">
                        <Icon
                          size="100"
                          src={Icons.Heart}
                          filled={Boolean(currentRoom.isFavorite)}
                          style={{
                            color: currentRoom.isFavorite
                              ? 'var(--tizi-accent)'
                              : 'var(--tizi-text-secondary)',
                          }}
                        />
                        <span>Favourite Channel</span>
                      </Box>
                      <span style={{ fontSize: '11px', color: 'var(--tizi-text-muted)' }}>
                        {currentRoom.isFavorite ? 'Starred ★' : 'Off'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard
                          ?.writeText(`${window.location.origin}/#${currentRoom.alias}`)
                          .catch(() => {});
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 1600);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: '1px solid var(--tizi-border-subtle)',
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        color: 'var(--tizi-text-primary)',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <Box alignItems="Center" gap="200">
                        <Icon size="100" src={Icons.Link} />
                        <span>{copiedLink ? 'Channel Link Copied ✓' : 'Copy Channel Link'}</span>
                      </Box>
                    </button>

                    <button
                      type="button"
                      onClick={handleExportChat}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: '1px solid var(--tizi-border-subtle)',
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        color: 'var(--tizi-text-primary)',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <Box alignItems="Center" gap="200">
                        <Icon size="100" src={Icons.Download} />
                        <span>Export Decrypted Transcript</span>
                      </Box>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsSessionSecurityOpen(true)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: '1px solid var(--tizi-border-subtle)',
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        color: 'var(--tizi-text-primary)',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <Box alignItems="Center" gap="200">
                        <Icon size="100" src={Icons.ShieldLock} style={{ color: '#10B981' }} />
                        <span>E2EE Session &amp; Ratchet Keys</span>
                      </Box>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsRoomSettingsOpen(true)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: '1px solid var(--tizi-border-subtle)',
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        color: 'var(--tizi-text-primary)',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <Box alignItems="Center" gap="200">
                        <Icon size="100" src={Icons.Setting} />
                        <span>Channel Settings</span>
                      </Box>
                    </button>
                  </div>
                </>
              )}

              {roomSubTab === 'pins' && (
                <Box direction="Column" gap="200">
                  {pinnedEvents.length === 0 ? (
                    <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                      No pinned messages in this channel yet.
                    </Text>
                  ) : (
                    pinnedEvents.map((ev) => {
                      const sender = users.find((u) => u.userId === ev.senderId);
                      const plain =
                        decryptedMap[ev.eventId]?.plaintext || ev.plaintextFallback || '';
                      return (
                        <div
                          key={ev.eventId}
                          style={{
                            padding: '10px 12px',
                            borderRadius: '10px',
                            backgroundColor: 'var(--tizi-bg-elevated)',
                            border: '1px solid var(--tizi-border-subtle)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '6px',
                          }}
                        >
                          <Box alignItems="Center" justifyContent="SpaceBetween">
                            <button
                              type="button"
                              onClick={() => {
                                if (sender) setViewingProfileUser(sender);
                              }}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                color: 'var(--tizi-text-primary)',
                                fontWeight: 700,
                                fontSize: '12.5px',
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            >
                              {sender?.displayName || ev.senderId}
                            </button>
                            <button
                              type="button"
                              onClick={() => togglePinEvent(ev.eventId)}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                color: 'var(--tizi-text-muted)',
                                fontSize: '11px',
                                cursor: 'pointer',
                              }}
                            >
                              Unpin
                            </button>
                          </Box>
                          <div style={{ fontSize: '12.5px', color: 'var(--tizi-text-secondary)' }}>
                            <RichMarkdownBody
                              text={plain}
                              users={users}
                              currentUserId={currentUser?.userId}
                              onMentionClick={(u) => setViewingProfileUser(u)}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </Box>
              )}

              {roomSubTab === 'files' && (
                <Box direction="Column" gap="200">
                  {fileEvents.length === 0 ? (
                    <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                      No files or media shared in this channel yet.
                    </Text>
                  ) : (
                    fileEvents.map((ev) => (
                      <div
                        key={ev.eventId}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--tizi-bg-elevated)',
                          border: '1px solid var(--tizi-border-subtle)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                        }}
                      >
                        <Box direction="Column" style={{ minWidth: 0 }}>
                          <Text
                            size="T200"
                            truncate
                            style={{ color: 'var(--tizi-text-primary)', fontWeight: 600 }}
                          >
                            {ev.attachment?.name}
                          </Text>
                          <Text size="T200" style={{ color: 'var(--tizi-text-muted)', fontSize: '11px' }}>
                            {timeHourMinute(ev.timestamp)}
                          </Text>
                        </Box>
                        {ev.attachment?.dataUrl && (
                          <a
                            href={ev.attachment.dataUrl}
                            download={ev.attachment.name}
                            style={{ color: 'var(--tizi-accent)', fontSize: '12px', fontWeight: 700 }}
                          >
                            Download
                          </a>
                        )}
                      </div>
                    ))
                  )}
                </Box>
              )}

              {roomSubTab === 'polls' && (
                <Box direction="Column" gap="200">
                  {pollEvents.length === 0 ? (
                    <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                      No polls created in this channel yet.
                    </Text>
                  ) : (
                    pollEvents.map((ev) => (
                      <div
                        key={ev.eventId}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--tizi-bg-elevated)',
                          border: '1px solid var(--tizi-border-subtle)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
                        }}
                      >
                        <Text
                          size="T200"
                          style={{ color: 'var(--tizi-text-primary)', fontWeight: 700 }}
                        >
                          {ev.pollData?.question}
                        </Text>
                        <Text size="T200" style={{ color: 'var(--tizi-text-muted)', fontSize: '11px' }}>
                          {ev.pollData?.options.length || 0} options
                        </Text>
                      </div>
                    ))
                  )}
                </Box>
              )}
            </Box>
          )}
        </Scroll>

        {/* Compact Stoat E2EE Device Key Footer */}
        {deviceKeyBundle && (
          <div
            data-testid="drawer-ecdh-key-vault"
            style={{
              padding: '10px 12px',
              borderTop: '1px solid var(--tizi-border-subtle)',
              backgroundColor: 'var(--tizi-bg-sidebar)',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              flexShrink: 0,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '6px',
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '11px',
                  fontWeight: 700,
                  color: 'var(--tizi-text-secondary)',
                }}
              >
                <Icon size="50" src={Icons.ShieldLock} style={{ color: '#10B981' }} />
                <span>E2EE Device Key</span>
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(deviceKeyBundle.fingerprint).catch(() => {});
                    setCopiedFp(true);
                    setTimeout(() => setCopiedFp(false), 1500);
                  }}
                  style={{
                    padding: '3px 7px',
                    borderRadius: '5px',
                    border: '1px solid var(--tizi-border-subtle)',
                    backgroundColor: 'var(--tizi-bg-elevated)',
                    color: 'var(--tizi-text-secondary)',
                    fontSize: '10px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {copiedFp ? 'Copied ✓' : 'Copy'}
                </button>
                <button
                  type="button"
                  data-testid="rotate-device-ecdh-btn"
                  disabled={rotatingEcdh}
                  onClick={async () => {
                    setRotatingEcdh(true);
                    try {
                      await rotateDeviceEcdhKeys();
                    } finally {
                      setRotatingEcdh(false);
                    }
                  }}
                  style={{
                    padding: '3px 8px',
                    borderRadius: '5px',
                    border: '1px solid var(--tizi-border-subtle)',
                    backgroundColor: 'var(--tizi-bg-elevated)',
                    color: 'var(--tizi-text-primary)',
                    fontSize: '10.5px',
                    fontWeight: 600,
                    cursor: rotatingEcdh ? 'wait' : 'pointer',
                  }}
                >
                  {rotatingEcdh ? 'Rotating...' : 'Rotate Key'}
                </button>
              </div>
            </div>
            <div
              title={deviceKeyBundle.fingerprint}
              style={{
                fontFamily: 'monospace',
                fontSize: '10px',
                color: 'var(--tizi-text-muted)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {deviceKeyBundle.deviceId} · {deviceKeyBundle.fingerprint}
            </div>
          </div>
        )}
      </Box>
    </Box>
  );
}
