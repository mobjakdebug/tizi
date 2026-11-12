import React, { useMemo, useState } from 'react';
import {
  Avatar,
  Box,
  Icon,
  Icons,
  Scroll,
  Text,
  config,
} from 'folds';
import { nameInitials } from '../utils/common';
import { useCinnyNode } from './CinnyNodeContext';
import { UserProfile } from '../../shared/types';

const PRESENCE_COLORS: Record<UserProfile['presence'], string> = {
  online: '#10B981',
  idle: '#F59E0B',
  away: '#F59E0B',
  dnd: '#EF4444',
  offline: '#64748B',
};

const PRESENCE_LABELS: Record<UserProfile['presence'], string> = {
  online: 'Online',
  idle: 'Idle',
  away: 'Away',
  dnd: 'Do Not Disturb',
  offline: 'Offline',
};

export function TiziHomeView() {
  const {
    currentUser,
    effectivePermissions,
    users,
    spaces,
    rooms,
    eventsByRoom,
    decryptedMap,
    callsByRoom,
    setSelectedSpaceId,
    setSelectedRoomId,
    setActiveTab,
    startDirectMessage,
    setViewingProfileUser,
    verifyUserDevice,
    joinOrUpdateRoomCall,
    setIsCreateRoomOpen,
    setIsCreateSpaceOpen,
    setIsSessionSecurityOpen,
  } = useCinnyNode();

  const [subTab, setSubTab] = useState<'online' | 'all' | 'dms' | 'servers'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const canAccessAdmin = Boolean(
    currentUser && (currentUser.powerLevel >= 100 || effectivePermissions.adminPanel)
  );

  const onlineMembers = useMemo(
    () => users.filter((u) => u.presence !== 'offline'),
    [users]
  );

  const directRooms = useMemo(
    () => rooms.filter((r) => Boolean(r.isDirect)),
    [rooms]
  );

  const filteredMembers = useMemo(() => {
    const base = subTab === 'online' ? onlineMembers : users;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.userId.toLowerCase().includes(q)
    );
  }, [subTab, onlineMembers, users, searchQuery]);

  const voiceRooms = useMemo(() => {
    return rooms.filter(
      (r) =>
        !r.isDirect &&
        ((r.category || '').toLowerCase().includes('voice') ||
          r.name.toLowerCase().includes('lounge') ||
          r.name.toLowerCase().includes('voice') ||
          (callsByRoom[r.roomId]?.length || 0) > 0)
    );
  }, [rooms, callsByRoom]);

  const handleOpenChannel = (roomId: string, spaceId?: string) => {
    if (spaceId) {
      setSelectedSpaceId(spaceId);
    }
    setSelectedRoomId(roomId);
    setActiveTab('space');
  };

  return (
    <Box
      grow="Yes"
      direction="Column"
      data-testid="tizi-home-view"
      style={{
        minHeight: 0,
        height: '100%',
        backgroundColor: 'var(--tizi-bg-canvas)',
        color: 'var(--tizi-text-primary)',
        fontFamily: config.font.Inter,
      }}
    >
      <style>{`
        .tizi-home-body {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 310px;
          height: calc(100% - 48px);
          min-height: 0;
        }
        @media (max-width: 1024px) {
          .tizi-home-body {
            grid-template-columns: 1fr;
          }
          .tizi-home-active-column {
            display: none !important;
          }
        }
      `}</style>

      {/* Strict 3-Zone 48px Top Header Bar */}
      <header
        style={{
          height: 48,
          minHeight: 48,
          padding: '0 20px',
          backgroundColor: 'var(--tizi-bg-canvas)',
          borderBottom: '1px solid var(--tizi-border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
        }}
      >
        {/* Zone 1: Context Title */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          <img
            src="/assets/aistudio/Gemini_Generated_Image_e4ldkpe4ldkpe4ld_4cc7d410.jpg"
            alt="tizi"
            draggable={false}
            style={{
              width: 26,
              height: 26,
              borderRadius: '7px',
              objectFit: 'cover',
              border: '1px solid var(--tizi-border-subtle)',
              flexShrink: 0,
            }}
          />
          <span
            style={{
              fontSize: '15px',
              fontWeight: 800,
              letterSpacing: '-0.02em',
              color: 'var(--tizi-text-primary)',
            }}
          >
            Home &amp; Friends
          </span>
          <span
            style={{
              width: 1,
              height: 16,
              backgroundColor: 'var(--tizi-border-subtle)',
              margin: '0 4px',
            }}
          />
          <nav
            aria-label="Home directory tabs"
            style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}
          >
            {(
              [
                { id: 'all', label: `All Members (${users.length})` },
                { id: 'online', label: `Online (${onlineMembers.length})` },
                { id: 'dms', label: `Direct Messages (${directRooms.length})` },
                { id: 'servers', label: `Servers (${spaces.length})` },
              ] as const
            ).map((item) => {
              const active = subTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSubTab(item.id)}
                  style={{
                    height: 28,
                    padding: '0 10px',
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: active ? 'var(--tizi-bg-selected)' : 'transparent',
                    color: active ? 'var(--tizi-text-primary)' : 'var(--tizi-text-secondary)',
                    fontSize: '12.5px',
                    fontWeight: active ? 700 : 600,
                    cursor: 'pointer',
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Zone 3: Single Primary Action */}
        <button
          type="button"
          onClick={() => setIsCreateRoomOpen(true)}
          style={{
            height: 30,
            padding: '0 12px',
            borderRadius: '7px',
            border: 'none',
            backgroundColor: 'var(--tizi-accent)',
            color: '#FFFFFF',
            fontSize: '12.5px',
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <Icon size="50" src={Icons.Plus} />
          <span>New Channel</span>
        </button>
      </header>

      {/* Main 2-Column Body */}
      <div className="tizi-home-body">
        {/* Left/Center Directory Column */}
        <Scroll variant="Background" size="300" visibility="Hover" hideTrack>
          <div
            style={{
              padding: '20px 24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
            }}
          >
            {/* Search Filter Input */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                height: 38,
                padding: '0 12px',
                borderRadius: '9px',
                backgroundColor: 'var(--tizi-bg-sidebar)',
                border: '1px solid var(--tizi-border-subtle)',
              }}
            >
              <Icon
                size="100"
                src={Icons.Search}
                style={{ color: 'var(--tizi-text-muted)', flexShrink: 0 }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search members, conversations, or channels..."
                aria-label="Search home directory"
                style={{
                  flex: 1,
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  color: 'var(--tizi-text-primary)',
                  fontSize: '13px',
                }}
              />
            </div>

            {/* MEMBERS VIEW (ALL / ONLINE) */}
            {(subTab === 'all' || subTab === 'online') && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div
                  className="tizi-tabular"
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    color: 'var(--tizi-text-muted)',
                    padding: '0 4px',
                  }}
                >
                  {subTab === 'online'
                    ? `Online Members — ${filteredMembers.length}`
                    : `Server Directory — ${filteredMembers.length}`}
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    borderTop: '1px solid var(--tizi-border-subtle)',
                  }}
                >
                  {filteredMembers.map((member) => {
                    const isSelf = member.userId === currentUser?.userId;
                    const roleLabel =
                      member.powerLevel >= 100
                        ? 'Server Owner'
                        : member.powerLevel >= 50
                        ? 'Moderator'
                        : 'Member';
                    return (
                      <div
                        key={member.userId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '12px',
                          padding: '10px 8px',
                          borderBottom: '1px solid var(--tizi-border-subtle)',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '12px',
                            minWidth: 0,
                            cursor: 'pointer',
                          }}
                          onClick={() => setViewingProfileUser(member)}
                        >
                          <div style={{ position: 'relative', flexShrink: 0 }}>
                            <Avatar size="300" radii="Pill">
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
                                    backgroundColor: member.avatarColor,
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
                                backgroundColor: PRESENCE_COLORS[member.presence] || '#10B981',
                                border: '2px solid var(--tizi-bg-canvas)',
                              }}
                            />
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span
                                style={{
                                  fontSize: '14px',
                                  fontWeight: 700,
                                  color: 'var(--tizi-text-primary)',
                                }}
                              >
                                {member.displayName}
                              </span>
                              <span
                                style={{
                                  fontSize: '12px',
                                  color: 'var(--tizi-text-muted)',
                                }}
                              >
                                @{member.username}
                              </span>
                              <span
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 600,
                                  color:
                                    member.powerLevel >= 100
                                      ? 'var(--tizi-accent)'
                                      : 'var(--tizi-text-muted)',
                                }}
                              >
                                · {roleLabel}
                              </span>
                            </div>
                            <div
                              style={{
                                fontSize: '12px',
                                color: 'var(--tizi-text-secondary)',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {member.statusText || PRESENCE_LABELS[member.presence]} · Device{' '}
                              {member.deviceId}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                          {!member.verified && !isSelf && (
                            <button
                              type="button"
                              onClick={() => verifyUserDevice(member.userId)}
                              style={{
                                height: 30,
                                padding: '0 10px',
                                borderRadius: '7px',
                                border: '1px solid var(--tizi-border-subtle)',
                                backgroundColor: 'var(--tizi-bg-sidebar)',
                                color: 'var(--tizi-text-secondary)',
                                fontSize: '12px',
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              Verify E2EE
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setViewingProfileUser(member)}
                            style={{
                              height: 30,
                              padding: '0 10px',
                              borderRadius: '7px',
                              border: '1px solid var(--tizi-border-subtle)',
                              backgroundColor: 'var(--tizi-bg-sidebar)',
                              color: 'var(--tizi-text-primary)',
                              fontSize: '12px',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            Profile
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (isSelf) {
                                const firstRoom = rooms.find((r) => !r.isDirect);
                                if (firstRoom) {
                                  handleOpenChannel(firstRoom.roomId, firstRoom.spaceId);
                                }
                              } else {
                                startDirectMessage(member);
                              }
                            }}
                            style={{
                              height: 30,
                              padding: '0 12px',
                              borderRadius: '7px',
                              border: 'none',
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              color: 'var(--tizi-text-primary)',
                              fontSize: '12px',
                              fontWeight: 700,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              cursor: 'pointer',
                            }}
                          >
                            <Icon size="50" src={Icons.Message} />
                            <span>{isSelf ? 'Open Channels' : 'Message'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* DIRECT MESSAGES TAB */}
            {subTab === 'dms' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    color: 'var(--tizi-text-muted)',
                  }}
                >
                  Encrypted Direct Conversations ({directRooms.length})
                </div>

                {directRooms.length === 0 ? (
                  <div
                    style={{
                      padding: '24px',
                      borderRadius: '12px',
                      backgroundColor: 'var(--tizi-bg-sidebar)',
                      border: '1px solid var(--tizi-border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div style={{ fontSize: '14px', fontWeight: 700 }}>
                      No direct conversations yet
                    </div>
                    <div style={{ fontSize: '13px', color: 'var(--tizi-text-muted)' }}>
                      Select any member from the directory to start an end-to-end encrypted 1:1
                      conversation.
                    </div>
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      borderTop: '1px solid var(--tizi-border-subtle)',
                    }}
                  >
                    {directRooms.map((dm) => {
                      const evs = eventsByRoom[dm.roomId] || [];
                      const lastEv = evs[evs.length - 1];
                      const preview = lastEv
                        ? decryptedMap[lastEv.eventId]?.plaintext ||
                          lastEv.plaintextFallback ||
                          'Encrypted message'
                        : dm.topic || 'Direct encrypted conversation';
                      return (
                        <div
                          key={dm.roomId}
                          onClick={() => {
                            setSelectedRoomId(dm.roomId);
                            setActiveTab('direct');
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '12px 8px',
                            borderBottom: '1px solid var(--tizi-border-subtle)',
                            cursor: 'pointer',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <Avatar size="300" radii="Pill">
                              <Box
                                alignItems="Center"
                                justifyContent="Center"
                                style={{
                                  width: '100%',
                                  height: '100%',
                                  backgroundColor: 'var(--tizi-accent)',
                                  color: '#FFFFFF',
                                  fontWeight: 700,
                                }}
                              >
                                <Text as="span" size="L400">
                                  {nameInitials(dm.name)}
                                </Text>
                              </Box>
                            </Avatar>
                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                              <span style={{ fontSize: '14px', fontWeight: 700 }}>{dm.name}</span>
                              <span
                                style={{
                                  fontSize: '12.5px',
                                  color: 'var(--tizi-text-muted)',
                                }}
                              >
                                {preview}
                              </span>
                            </div>
                          </div>
                          <span
                            style={{
                              fontSize: '12px',
                              fontWeight: 600,
                              color: 'var(--tizi-accent)',
                            }}
                          >
                            Open Chat →
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* SERVERS TAB */}
            {subTab === 'servers' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      color: 'var(--tizi-text-muted)',
                    }}
                  >
                    Joined Servers ({spaces.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsCreateSpaceOpen(true)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--tizi-accent)',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    + Create Server
                  </button>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                    gap: '12px',
                  }}
                >
                  {spaces.map((space) => {
                    const spaceRooms = rooms.filter(
                      (r) =>
                        !r.isDirect &&
                        (r.spaceId === space.spaceId || space.roomIds.includes(r.roomId))
                    );
                    return (
                      <div
                        key={space.spaceId}
                        style={{
                          padding: '16px',
                          borderRadius: '12px',
                          backgroundColor: 'var(--tizi-bg-sidebar)',
                          border: '1px solid var(--tizi-border-subtle)',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: '14px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <div
                            style={{
                              width: 42,
                              height: 42,
                              borderRadius: '12px',
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 800,
                              fontSize: '14px',
                              flexShrink: 0,
                            }}
                          >
                            {nameInitials(space.avatarText || space.name, 2)}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: '14.5px',
                                fontWeight: 800,
                                color: 'var(--tizi-text-primary)',
                              }}
                            >
                              {space.name}
                            </div>
                            <div
                              className="tizi-tabular"
                              style={{ fontSize: '12px', color: 'var(--tizi-text-muted)' }}
                            >
                              {space.memberIds.length} members · {spaceRooms.length} channels
                            </div>
                          </div>
                        </div>

                        <div
                          style={{
                            fontSize: '12.5px',
                            color: 'var(--tizi-text-secondary)',
                            lineHeight: 1.45,
                          }}
                        >
                          {space.topic || 'Encrypted team server'}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSpaceId(space.spaceId);
                            if (spaceRooms[0]) {
                              setSelectedRoomId(spaceRooms[0].roomId);
                            }
                            setActiveTab('space');
                          }}
                          style={{
                            height: 34,
                            borderRadius: '8px',
                            border: '1px solid var(--tizi-border-subtle)',
                            backgroundColor: 'var(--tizi-bg-elevated)',
                            color: 'var(--tizi-text-primary)',
                            fontSize: '12.5px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Open Server
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </Scroll>

        {/* Right Active Now & Security Column */}
        <aside
          className="tizi-home-active-column"
          style={{
            borderLeft: '1px solid var(--tizi-border-subtle)',
            backgroundColor: 'var(--tizi-bg-sidebar)',
            padding: '20px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '22px',
            overflowY: 'auto',
          }}
        >
          {/* Active Now / Voice Lounges */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: 'var(--tizi-text-muted)',
              }}
            >
              Voice Lounges &amp; Active Now
            </div>

            {voiceRooms.map((vr) => {
              const participants = callsByRoom[vr.roomId] || [];
              return (
                <div
                  key={vr.roomId}
                  style={{
                    padding: '12px',
                    borderRadius: '10px',
                    backgroundColor: 'var(--tizi-bg-elevated)',
                    border: '1px solid var(--tizi-border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                      <Icon size="100" src={Icons.VolumeHigh} style={{ color: '#10B981' }} />
                      <span
                        style={{
                          fontSize: '13px',
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {vr.name}
                      </span>
                    </div>
                    <span
                      className="tizi-tabular"
                      style={{
                        fontSize: '11px',
                        fontWeight: 600,
                        color: participants.length > 0 ? '#10B981' : 'var(--tizi-text-muted)',
                      }}
                    >
                      {participants.length > 0 ? `${participants.length} in voice` : 'Ready'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        joinOrUpdateRoomCall(vr.roomId, { muted: false });
                        handleOpenChannel(vr.roomId, vr.spaceId);
                      }}
                      style={{
                        flex: 1,
                        height: 28,
                        borderRadius: '6px',
                        border: 'none',
                        backgroundColor: 'var(--tizi-accent)',
                        color: '#FFFFFF',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Join Voice
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenChannel(vr.roomId, vr.spaceId)}
                      style={{
                        height: 28,
                        padding: '0 10px',
                        borderRadius: '6px',
                        border: '1px solid var(--tizi-border-subtle)',
                        backgroundColor: 'var(--tizi-bg-sidebar)',
                        color: 'var(--tizi-text-secondary)',
                        fontSize: '11.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Open
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Current Device E2EE Status */}
          {currentUser && (
            <div
              style={{
                padding: '14px',
                borderRadius: '10px',
                backgroundColor: 'var(--tizi-bg-elevated)',
                border: '1px solid var(--tizi-border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '12px', fontWeight: 700 }}>Device Key Identity</span>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    color: '#10B981',
                  }}
                >
                  ECDH P-256
                </span>
              </div>
              <div
                style={{
                  fontSize: '11.5px',
                  fontFamily: 'monospace',
                  color: 'var(--tizi-text-muted)',
                  wordBreak: 'break-all',
                }}
              >
                {currentUser.deviceId} · {currentUser.fingerprint.slice(0, 19)}
              </div>
              <button
                type="button"
                onClick={() => setIsSessionSecurityOpen(true)}
                style={{
                  height: 30,
                  borderRadius: '7px',
                  border: '1px solid var(--tizi-border-subtle)',
                  backgroundColor: 'var(--tizi-bg-sidebar)',
                  color: 'var(--tizi-text-primary)',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  marginTop: '2px',
                }}
              >
                Inspect &amp; Rotate Keys
              </button>
            </div>
          )}

          {/* Quick Workspace Links */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: 'var(--tizi-text-muted)',
              }}
            >
              Quick Actions
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('explore')}
              style={{
                height: 34,
                padding: '0 10px',
                borderRadius: '8px',
                border: '1px solid var(--tizi-border-subtle)',
                backgroundColor: 'var(--tizi-bg-elevated)',
                color: 'var(--tizi-text-primary)',
                fontSize: '12.5px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer',
              }}
            >
              <Icon size="100" src={Icons.Explore} />
              <span>Discover Public Channels</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('inbox')}
              style={{
                height: 34,
                padding: '0 10px',
                borderRadius: '8px',
                border: '1px solid var(--tizi-border-subtle)',
                backgroundColor: 'var(--tizi-bg-elevated)',
                color: 'var(--tizi-text-primary)',
                fontSize: '12.5px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer',
              }}
            >
              <Icon size="100" src={Icons.Bookmark} />
              <span>Saved Bookmarks &amp; Mentions</span>
            </button>
            {canAccessAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                style={{
                  height: 34,
                  padding: '0 10px',
                  borderRadius: '8px',
                  border: '1px solid var(--tizi-accent-border)',
                  backgroundColor: 'var(--tizi-accent-soft)',
                  color: 'var(--tizi-text-primary)',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: 'pointer',
                }}
              >
                <Icon size="100" src={Icons.ShieldLock} />
                <span>Server Administration &amp; DB</span>
              </button>
            )}
          </div>
        </aside>
      </div>
    </Box>
  );
}
