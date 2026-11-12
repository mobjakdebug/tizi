import React, { useMemo, useState } from 'react';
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
import { timeHourMinute } from '../utils/time';
import { useCinnyNode } from './CinnyNodeContext';
import { UserProfile } from '../../shared/types';

const PRESENCE_COLORS: Record<string, string> = {
  online: '#10B981',
  idle: '#F59E0B',
  dnd: '#EF4444',
  offline: '#64748B',
};

type RightPanelPhase = 'summary' | 'people' | 'pins' | 'files' | 'polls';

export function CinnyMembersDrawer() {
  const {
    rooms,
    selectedRoomId,
    users,
    eventsByRoom,
    decryptedMap,
    typingByRoom,
    setShowMembersDrawer,
    setViewingProfileUser,
    setIsRoomSettingsOpen,
    setIsSessionSecurityOpen,
    toggleFavoriteRoom,
    togglePinEvent,
    openContextMenu,
    rightDrawerWidth,
    setRightDrawerWidth,
    deviceKeyBundle,
    rotateDeviceEcdhKeys,
  } = useCinnyNode();

  const [phase, setPhase] = useState<RightPanelPhase>('people');
  const [query, setQuery] = useState('');
  const [topicExpanded, setTopicExpanded] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isResizingRight, setIsResizingRight] = useState(false);
  const [rotatingEcdh, setRotatingEcdh] = useState(false);

  const currentRoom = useMemo(
    () => rooms.find((r) => r.roomId === selectedRoomId) || rooms[0],
    [rooms, selectedRoomId]
  );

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
        ? u.displayName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q)
        : true
    );
  }, [users, query]);

  const groupedByRole = useMemo(() => {
    const admins = roomMembers.filter((m) => m.powerLevel >= 100);
    const moderators = roomMembers.filter((m) => m.powerLevel >= 50 && m.powerLevel < 100);
    const regular = roomMembers.filter((m) => m.powerLevel < 50);

    const groups: Array<{ label: string; badge: string; accent: string; items: UserProfile[] }> = [];
    if (admins.length > 0) {
      groups.push({
        label: `Core Team · ${admins.length}`,
        badge: 'Owner',
        accent: 'var(--tizi-accent)',
        items: admins,
      });
    }
    if (moderators.length > 0) {
      groups.push({
        label: `Moderators · ${moderators.length}`,
        badge: 'Mod',
        accent: '#6366F1',
        items: moderators,
      });
    }
    if (regular.length > 0) {
      groups.push({
        label: `Members · ${regular.length}`,
        badge: 'Member',
        accent: '#10B981',
        items: regular,
      });
    }
    return groups;
  }, [roomMembers]);

  const typingUsers = typingByRoom[selectedRoomId] || [];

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
      {/* Interactive Left-Edge Resizer Handle for Right Drawer */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize right room info menu"
        data-testid="right-drawer-resizer"
        data-dragging={isResizingRight ? 'true' : 'false'}
        className="tizi-resizer-handle"
        onMouseDown={startRightDrawerResize}
        onDoubleClick={() => setRightDrawerWidth(288)}
        title="Drag to resize right menu (double-click to reset)"
        style={{
          position: 'absolute',
          top: 0,
          left: -2,
          bottom: 0,
          width: 6,
        }}
      />
      {/* Element X BaseCard Header with Info / People Segmented Switcher */}
      <Header
        className={css.MembersDrawerHeader}
        variant="Background"
        size="600"
        style={{
          backgroundColor: 'var(--tizi-bg-sidebar)',
          borderBottom: '1px solid var(--tizi-border-subtle)',
          padding: `0 ${config.space.S300}`,
        }}
      >
        <Box grow="Yes" alignItems="Center" justifyContent="SpaceBetween" gap="100">
          {phase !== 'summary' && phase !== 'people' ? (
            <button
              type="button"
              onClick={() => setPhase('summary')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                border: 'none',
                background: 'transparent',
                color: 'var(--tizi-text-primary)',
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: '13px',
                padding: '4px 6px',
                borderRadius: '6px',
              }}
            >
              <Icon size="100" src={Icons.ChevronLeft} />
              <span>
                {phase === 'pins' && `Pinned (${pinnedEvents.length})`}
                {phase === 'files' && `Files (${fileEvents.length})`}
                {phase === 'polls' && `Polls (${pollEvents.length})`}
              </span>
            </button>
          ) : (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '2px',
                padding: '3px',
                borderRadius: '8px',
                backgroundColor: 'var(--tizi-bg-elevated)',
                border: '1px solid var(--tizi-border-subtle)',
              }}
            >
              <button
                type="button"
                onClick={() => setPhase('people')}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: phase === 'people' ? 'var(--tizi-bg-canvas)' : 'transparent',
                  color:
                    phase === 'people' ? 'var(--tizi-text-primary)' : 'var(--tizi-text-muted)',
                  fontWeight: phase === 'people' ? 600 : 500,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                Members · {users.length}
              </button>
              <button
                type="button"
                onClick={() => setPhase('summary')}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: phase === 'summary' ? 'var(--tizi-bg-canvas)' : 'transparent',
                  color:
                    phase === 'summary' ? 'var(--tizi-text-primary)' : 'var(--tizi-text-muted)',
                  fontWeight: phase === 'summary' ? 600 : 500,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                Room Info
              </button>
            </div>
          )}

          <Box shrink="No" alignItems="Center">
            <TooltipProvider
              position="Bottom"
              align="End"
              offset={4}
              tooltip={
                <Tooltip>
                  <Text>Close panel</Text>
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
        </Box>
      </Header>

      <Box className={css.MemberDrawerContentBase} grow="Yes" direction="Column">
        <Scroll variant="Background" size="300" visibility="Hover" hideTrack>
          {/* PHASE 1: ELEMENT X RoomSummaryCardView */}
          {phase === 'summary' && currentRoom && (
            <Box
              direction="Column"
              gap="300"
              style={{ padding: `${config.space.S400} ${config.space.S300}` }}
            >
              {/* Centered 72px Room Avatar + Heading + Alias + Encryption/Public Badges */}
              <Box
                as="header"
                direction="Column"
                alignItems="Center"
                gap="100"
                style={{ textAlign: 'center' }}
              >
                <div
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: '50%',
                    overflow: 'hidden',
                    backgroundColor: 'var(--tizi-accent)',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    fontSize: '24px',
                    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.14)',
                    marginBottom: '4px',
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

                <Text
                  size="H4"
                  style={{
                    color: 'var(--tizi-text-primary)',
                    fontWeight: 700,
                    fontSize: '18px',
                  }}
                >
                  {currentRoom.name}
                </Text>

                <Text
                  size="T200"
                  style={{
                    color: 'var(--tizi-text-muted)',
                    fontFamily: 'monospace',
                    fontSize: '12px',
                  }}
                >
                  {currentRoom.alias || `#${currentRoom.name}:tizi`}
                </Text>

                {/* Element X RoomSummaryCard inline metadata (zero static pills) */}
                <Box
                  alignItems="Center"
                  justifyContent="Center"
                  wrap="Wrap"
                  gap="100"
                  style={{
                    marginTop: '4px',
                    color: 'var(--tizi-text-secondary)',
                    fontSize: '12px',
                    fontWeight: 500,
                  }}
                >
                  {!currentRoom.isDirect && (
                    <>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Icon size="50" src={Icons.Hash} />
                        <span>{currentRoom.joinRule === 'invite' ? 'Private room' : 'Public room'}</span>
                      </span>
                      <span aria-hidden="true" style={{ color: 'var(--tizi-text-muted)' }}>·</span>
                    </>
                  )}
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      color: 'var(--tizi-accent)',
                      fontWeight: 600,
                    }}
                  >
                    <Icon size="50" src={Icons.ShieldLock} />
                    <span>Encrypted</span>
                  </span>
                </Box>

                {/* Element X RoomTopic Section */}
                {currentRoom.topic ? (
                  <button
                    type="button"
                    onClick={() => setTopicExpanded((v) => !v)}
                    aria-expanded={topicExpanded}
                    style={{
                      marginTop: '8px',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      backgroundColor: 'var(--tizi-bg-elevated)',
                      border: '1px solid var(--tizi-border-subtle)',
                      width: '100%',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <Text
                      size="T200"
                      style={{
                        color: 'var(--tizi-text-secondary)',
                        fontSize: '12.5px',
                        lineHeight: 1.4,
                        display: topicExpanded ? 'block' : '-webkit-box',
                        WebkitLineClamp: topicExpanded ? undefined : 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {currentRoom.topic}
                    </Text>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsRoomSettingsOpen(true)}
                    style={{
                      marginTop: '6px',
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--tizi-accent)',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    + Add room topic
                  </button>
                )}
              </Box>

              <Line variant="Surface" size="300" />

              {/* Element X RoomSummaryCard Vertical Menu Items */}
              <Box direction="Column" gap="100" role="menubar" aria-orientation="vertical">
                {/* Favourite Toggle */}
                <button
                  type="button"
                  onClick={() => toggleFavoriteRoom(currentRoom.roomId)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '9px 10px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: 'var(--tizi-text-primary)',
                    cursor: 'pointer',
                    fontSize: '13.5px',
                    fontWeight: 500,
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
                    <span>Favourite</span>
                  </Box>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 600,
                      color: currentRoom.isFavorite
                        ? 'var(--tizi-accent)'
                        : 'var(--tizi-text-muted)',
                    }}
                  >
                    {currentRoom.isFavorite ? 'On' : 'Off'}
                  </span>
                </button>

                <Line variant="Surface" size="300" />

                {/* People */}
                <button
                  type="button"
                  onClick={() => setPhase('people')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '9px 10px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: 'var(--tizi-text-primary)',
                    cursor: 'pointer',
                    fontSize: '13.5px',
                    fontWeight: 500,
                  }}
                >
                  <Box alignItems="Center" gap="200">
                    <Icon
                      size="100"
                      src={Icons.User}
                      style={{ color: 'var(--tizi-text-secondary)' }}
                    />
                    <span>People</span>
                  </Box>
                  <Box alignItems="Center" gap="100">
                    <span
                      style={{
                        fontSize: '12px',
                        color: 'var(--tizi-text-muted)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {users.length}
                    </span>
                    <Icon
                      size="50"
                      src={Icons.ChevronRight}
                      style={{ color: 'var(--tizi-text-muted)' }}
                    />
                  </Box>
                </button>

                {/* Pinned Messages */}
                <button
                  type="button"
                  onClick={() => setPhase('pins')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '9px 10px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: 'var(--tizi-text-primary)',
                    cursor: 'pointer',
                    fontSize: '13.5px',
                    fontWeight: 500,
                  }}
                >
                  <Box alignItems="Center" gap="200">
                    <Icon
                      size="100"
                      src={Icons.Pin}
                      style={{ color: 'var(--tizi-text-secondary)' }}
                    />
                    <span>Pinned messages</span>
                  </Box>
                  <Box alignItems="Center" gap="100">
                    <span
                      style={{
                        fontSize: '12px',
                        color: 'var(--tizi-text-muted)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {pinnedEvents.length}
                    </span>
                    <Icon
                      size="50"
                      src={Icons.ChevronRight}
                      style={{ color: 'var(--tizi-text-muted)' }}
                    />
                  </Box>
                </button>

                {/* Files & Media */}
                <button
                  type="button"
                  onClick={() => setPhase('files')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '9px 10px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: 'var(--tizi-text-primary)',
                    cursor: 'pointer',
                    fontSize: '13.5px',
                    fontWeight: 500,
                  }}
                >
                  <Box alignItems="Center" gap="200">
                    <Icon
                      size="100"
                      src={Icons.File}
                      style={{ color: 'var(--tizi-text-secondary)' }}
                    />
                    <span>Files &amp; media</span>
                  </Box>
                  <Box alignItems="Center" gap="100">
                    <span
                      style={{
                        fontSize: '12px',
                        color: 'var(--tizi-text-muted)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {fileEvents.length}
                    </span>
                    <Icon
                      size="50"
                      src={Icons.ChevronRight}
                      style={{ color: 'var(--tizi-text-muted)' }}
                    />
                  </Box>
                </button>

                {/* Polls */}
                <button
                  type="button"
                  onClick={() => setPhase('polls')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '9px 10px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: 'var(--tizi-text-primary)',
                    cursor: 'pointer',
                    fontSize: '13.5px',
                    fontWeight: 500,
                  }}
                >
                  <Box alignItems="Center" gap="200">
                    <Icon
                      size="100"
                      src={Icons.Check}
                      style={{ color: 'var(--tizi-text-secondary)' }}
                    />
                    <span>Polls</span>
                  </Box>
                  <Box alignItems="Center" gap="100">
                    <span
                      style={{
                        fontSize: '12px',
                        color: 'var(--tizi-text-muted)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {pollEvents.length}
                    </span>
                    <Icon
                      size="50"
                      src={Icons.ChevronRight}
                      style={{ color: 'var(--tizi-text-muted)' }}
                    />
                  </Box>
                </button>

                <Line variant="Surface" size="300" />

                {/* Copy Room Link */}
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
                    padding: '9px 10px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: 'var(--tizi-text-primary)',
                    cursor: 'pointer',
                    fontSize: '13.5px',
                    fontWeight: 500,
                  }}
                >
                  <Box alignItems="Center" gap="200">
                    <Icon
                      size="100"
                      src={Icons.Link}
                      style={{ color: 'var(--tizi-text-secondary)' }}
                    />
                    <span>{copiedLink ? 'Room link copied!' : 'Copy room link'}</span>
                  </Box>
                </button>

                {/* Export Chat */}
                <button
                  type="button"
                  onClick={handleExportChat}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '9px 10px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: 'var(--tizi-text-primary)',
                    cursor: 'pointer',
                    fontSize: '13.5px',
                    fontWeight: 500,
                  }}
                >
                  <Box alignItems="Center" gap="200">
                    <Icon
                      size="100"
                      src={Icons.Download}
                      style={{ color: 'var(--tizi-text-secondary)' }}
                    />
                    <span>Export chat</span>
                  </Box>
                </button>

                {/* Encryption & Keys */}
                <button
                  type="button"
                  onClick={() => setIsSessionSecurityOpen(true)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '9px 10px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: 'var(--tizi-text-primary)',
                    cursor: 'pointer',
                    fontSize: '13.5px',
                    fontWeight: 500,
                  }}
                >
                  <Box alignItems="Center" gap="200">
                    <Icon
                      size="100"
                      src={Icons.ShieldLock}
                      style={{ color: '#10B981' }}
                    />
                    <span>Encryption info</span>
                  </Box>
                  <span style={{ fontSize: '11px', color: 'var(--tizi-text-muted)' }}>
                    Gen #{currentRoom.ratchetGeneration}
                  </span>
                </button>

                {/* Room Settings */}
                <button
                  type="button"
                  onClick={() => setIsRoomSettingsOpen(true)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '9px 10px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: 'var(--tizi-text-primary)',
                    cursor: 'pointer',
                    fontSize: '13.5px',
                    fontWeight: 500,
                  }}
                >
                  <Box alignItems="Center" gap="200">
                    <Icon
                      size="100"
                      src={Icons.Setting}
                      style={{ color: 'var(--tizi-text-secondary)' }}
                    />
                    <span>Room settings</span>
                  </Box>
                </button>
              </Box>
            </Box>
          )}

          {/* PHASE 2: ELEMENT X People / MemberList */}
          {phase === 'people' && (
            <Box
              className={css.MemberDrawerContent}
              direction="Column"
              gap="300"
              style={{ padding: `${config.space.S300} ${config.space.S200}` }}
            >
              <Box direction="Column" style={{ padding: `0 ${config.space.S100}` }}>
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
              </Box>

              {groupedByRole.map((group) => (
                <Box key={group.label} direction="Column" gap="100">
                  <Box
                    alignItems="Center"
                    gap="100"
                    style={{ padding: `0 ${config.space.S200} ${config.space.S100}` }}
                  >
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        backgroundColor: group.accent,
                        display: 'inline-block',
                      }}
                    />
                    <Text
                      size="L400"
                      style={{
                        fontSize: toRem(11),
                        fontWeight: 700,
                        letterSpacing: '0.03em',
                        color: 'var(--tizi-text-muted)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {group.label}
                    </Text>
                  </Box>

                  {group.items.map((member) => {
                    const isTyping = typingUsers.includes(member.userId);
                    const presenceColor =
                      PRESENCE_COLORS[member.presence || 'online'] || PRESENCE_COLORS.online;

                    return (
                      <div
                        key={member.userId}
                        role="button"
                        tabIndex={0}
                        aria-label={member.displayName}
                        onClick={() => setViewingProfileUser(member)}
                        onKeyDown={(e: any) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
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
                          gap: '10px',
                          padding: '6px 8px',
                          borderRadius: '9px',
                          cursor: 'pointer',
                          transition: 'background-color 120ms ease',
                        }}
                        onMouseEnter={(e: any) => {
                          e.currentTarget.style.backgroundColor = 'var(--tizi-bg-hover)';
                        }}
                        onMouseLeave={(e: any) => {
                          e.currentTarget.style.backgroundColor = 'transparent';
                        }}
                      >
                        <div style={{ position: 'relative', flexShrink: 0 }}>
                          <Avatar size="300" radii="Pill" style={{ width: 32, height: 32 }}>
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
                                  fontWeight: 700,
                                }}
                              >
                                <Text as="span" size="L400">
                                  {nameInitials(member.displayName)}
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
                                fontWeight: 600,
                                fontSize: '13.5px',
                                color:
                                  member.powerLevel >= 100
                                    ? 'var(--tizi-accent)'
                                    : member.powerLevel >= 50
                                      ? '#6366F1'
                                      : 'var(--tizi-text-primary)',
                              }}
                            >
                              {member.displayName}
                            </Text>
                          </Box>
                          {isTyping ? (
                            <Box alignItems="Center" gap="100">
                              <TypingIndicator size="300" />
                              <Text size="T200" priority="300">
                                typing...
                              </Text>
                            </Box>
                          ) : (
                            member.statusText && (
                              <Text
                                size="T200"
                                truncate
                                style={{ color: 'var(--tizi-text-muted)', fontSize: '12px' }}
                              >
                                {member.statusEmoji ? `${member.statusEmoji} ` : ''}
                                {member.statusText}
                              </Text>
                            )
                          )}
                        </Box>
                      </div>
                    );
                  })}
                </Box>
              ))}
            </Box>
          )}

          {/* PHASE 3: PinnedMessagesCard */}
          {phase === 'pins' && (
            <Box direction="Column" gap="200" style={{ padding: config.space.S300 }}>
              {pinnedEvents.length === 0 ? (
                <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                  No pinned messages in this room yet.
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
                        <Text
                          size="T200"
                          style={{ color: 'var(--tizi-text-primary)', fontWeight: 600 }}
                        >
                          {sender?.displayName || ev.senderId}
                        </Text>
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
                      <Text size="T200" style={{ color: 'var(--tizi-text-secondary)' }}>
                        {plain}
                      </Text>
                    </div>
                  );
                })
              )}
            </Box>
          )}

          {/* PHASE 4: FilePanel */}
          {phase === 'files' && (
            <Box direction="Column" gap="200" style={{ padding: config.space.S300 }}>
              {fileEvents.length === 0 ? (
                <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                  No files or media shared in this room yet.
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
                        style={{ color: 'var(--tizi-accent)', fontSize: '12px', fontWeight: 600 }}
                      >
                        Download
                      </a>
                    )}
                  </div>
                ))
              )}
            </Box>
          )}

          {/* PHASE 5: Polls */}
          {phase === 'polls' && (
            <Box direction="Column" gap="200" style={{ padding: config.space.S300 }}>
              {pollEvents.length === 0 ? (
                <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                  No polls created in this room yet.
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
                      style={{ color: 'var(--tizi-text-primary)', fontWeight: 600 }}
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
                  fontWeight: 600,
                  color: 'var(--tizi-text-secondary)',
                }}
              >
                <Icon size="50" src={Icons.ShieldLock} style={{ color: '#10B981' }} />
                <span>E2EE Device Key</span>
              </span>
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
