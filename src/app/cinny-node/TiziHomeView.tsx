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

const SERVER_SWATCHES = [
  'linear-gradient(135deg, #4F5CD6 0%, #3742A8 100%)',
  'linear-gradient(135deg, #0D9488 0%, #0F766E 100%)',
  'linear-gradient(135deg, #7C3AED 0%, #5B21B6 100%)',
  'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)',
  'linear-gradient(135deg, #D97706 0%, #B45309 100%)',
];

interface TiziHomeViewProps {
  onOpenChat?: () => void;
  onOpenServer?: (serverId: string) => void;
}

export function TiziHomeView({ onOpenChat, onOpenServer }: TiziHomeViewProps = {}) {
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

  const filteredDirectRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return directRooms;
    return directRooms.filter(
      (dm) =>
        dm.name.toLowerCase().includes(q) ||
        (dm.topic || '').toLowerCase().includes(q)
    );
  }, [directRooms, searchQuery]);

  const filteredSpaces = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return spaces;
    return spaces.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.topic || '').toLowerCase().includes(q)
    );
  }, [spaces, searchQuery]);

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
    onOpenChat?.();
  };

  const handleStartDm = (member: UserProfile) => {
    startDirectMessage(member);
    onOpenChat?.();
  };

  return (
    <Box
      grow="Yes"
      direction="Column"
      data-testid="tizi-home-view"
      style={{
        minHeight: 0,
        height: '100%',
        width: '100%',
        maxWidth: '100%',
        overflow: 'hidden',
        backgroundColor: 'var(--tizi-bg-canvas)',
        color: 'var(--tizi-text-primary)',
        fontFamily: config.font.Inter,
      }}
    >
      <style>{`
        .tizi-home-body {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 310px;
          flex: 1;
          min-height: 0;
          width: 100%;
          overflow: hidden;
        }
        .tizi-home-header {
          padding: 12px 24px;
          background-color: var(--tizi-bg-canvas);
          border-bottom: 1px solid rgba(255, 255, 255, 0.06);
          display: flex;
          flex-direction: column;
          gap: 12px;
          flex-shrink: 0;
        }
        .tizi-home-header-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          min-width: 0;
        }
        .tizi-home-segmented {
          display: flex;
          align-items: center;
          gap: 3px;
          padding: 3px;
          border-radius: 11px;
          background-color: #161822;
          border: 1px solid rgba(255, 255, 255, 0.05);
          width: fit-content;
          max-width: 100%;
        }
        .tizi-home-seg-btn {
          height: 32px;
          padding: 0 13px;
          border-radius: 8px;
          border: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          font-size: 12.5px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: background-color 140ms ease, color 140ms ease;
          font-variant-numeric: tabular-nums;
        }
        .tizi-home-content {
          padding: 20px 24px 28px;
          display: flex;
          flex-direction: column;
          gap: 16px;
          min-width: 0;
        }
        .tizi-people-card {
          background-color: #1B1E28;
          border: 1px solid rgba(255, 255, 255, 0.06);
          border-radius: 16px;
          overflow: hidden;
          display: flex;
          flex-direction: column;
        }
        .tizi-member-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          padding: 13px 16px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          transition: background-color 120ms ease;
          min-width: 0;
        }
        .tizi-member-row:last-child {
          border-bottom: none;
        }
        .tizi-member-row:hover {
          background-color: rgba(255, 255, 255, 0.025);
        }
        .tizi-member-identity {
          flex: 1 1 0%;
          min-width: 0;
          overflow: hidden;
          display: flex;
          align-items: center;
          gap: 12px;
          background: transparent;
          border: none;
          padding: 0;
          margin: 0;
          text-align: left;
          color: inherit;
          cursor: pointer;
        }
        .tizi-member-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }
        .tizi-member-action-btn {
          height: 34px;
          padding: 0 12px;
          border-radius: 9px;
          font-size: 12.5px;
          font-weight: 600;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          cursor: pointer;
          white-space: nowrap;
          flex-shrink: 0;
          transition: background-color 120ms ease, border-color 120ms ease;
        }
        .tizi-dm-row {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 13px 16px;
          background: transparent;
          border: none;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          color: inherit;
          text-align: left;
          cursor: pointer;
          min-width: 0;
          transition: background-color 120ms ease;
        }
        .tizi-dm-row:last-child {
          border-bottom: none;
        }
        .tizi-dm-row:hover {
          background-color: rgba(255, 255, 255, 0.03);
        }
        @media (max-width: 1024px) {
          .tizi-home-body {
            grid-template-columns: minmax(0, 1fr);
          }
          .tizi-home-active-column {
            display: none !important;
          }
        }
        @media (max-width: 768px) {
          .tizi-home-header {
            padding: 12px 14px 10px;
            gap: 10px;
          }
          .tizi-home-segmented {
            width: 100%;
          }
          .tizi-home-seg-btn {
            flex: 1 1 0%;
            min-width: 0;
            padding: 0 6px;
            height: 34px;
            font-size: 12px;
          }
          .tizi-home-content {
            padding: 14px 14px 28px;
            gap: 14px;
          }
        }
        @media (max-width: 680px) {
          .tizi-member-row {
            flex-direction: column;
            align-items: stretch;
            gap: 12px;
            padding: 14px;
          }
          .tizi-member-identity {
            width: 100%;
            flex: none;
          }
          .tizi-member-actions {
            width: 100%;
            display: flex;
            align-items: center;
            gap: 8px;
          }
          .tizi-member-action-btn {
            flex: 1 1 0%;
            min-width: 0;
            height: 38px;
            padding: 0 10px;
            border-radius: 10px;
            font-size: 13px;
          }
        }
      `}</style>

      {/* Responsive Header Bar */}
      <header className="tizi-home-header">
        <div className="tizi-home-header-top">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <img
              src="/assets/aistudio/Gemini_Generated_Image_e4ldkpe4ldkpe4ld_4cc7d410.jpg"
              alt="tizi"
              draggable={false}
              style={{
                width: 28,
                height: 28,
                borderRadius: '8px',
                objectFit: 'cover',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                flexShrink: 0,
              }}
            />
            <div style={{ minWidth: 0 }}>
              <h1
                style={{
                  margin: 0,
                  fontSize: '18px',
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                  color: '#F8FAFC',
                  lineHeight: 1.2,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                People
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsCreateRoomOpen(true)}
            style={{
              height: 36,
              padding: '0 13px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: 'var(--tizi-accent)',
              color: '#FFFFFF',
              fontSize: '13px',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              cursor: 'pointer',
              flexShrink: 0,
              whiteSpace: 'nowrap',
            }}
          >
            <Icon size="50" src={Icons.Plus} />
            <span>New Group</span>
          </button>
        </div>

        <nav aria-label="People directory tabs" className="tizi-home-segmented">
          {(
            [
              { id: 'all', label: 'All', count: users.length },
              { id: 'online', label: 'Online', count: onlineMembers.length },
              { id: 'dms', label: 'DMs', count: directRooms.length },
              { id: 'servers', label: 'Servers', count: spaces.length },
            ] as const
          ).map((item) => {
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSubTab(item.id)}
                className="tizi-home-seg-btn"
                style={{
                  backgroundColor: active ? '#282E42' : 'transparent',
                  color: active ? '#F8FAFC' : '#94A3B8',
                  fontWeight: active ? 700 : 600,
                }}
              >
                <span>{item.label}</span>
                <span
                  style={{
                    fontSize: '11px',
                    color: active ? '#C7D2FE' : '#64748B',
                    fontWeight: 700,
                  }}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main 2-Column Body */}
      <div className="tizi-home-body">
        {/* Left/Center Directory Column */}
        <Scroll variant="Background" size="300" visibility="Hover" hideTrack>
          <div className="tizi-home-content">
            {/* Search Filter Input */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                height: 42,
                padding: '0 13px',
                borderRadius: '12px',
                backgroundColor: '#161822',
                border: '1px solid rgba(255, 255, 255, 0.06)',
              }}
            >
              <Icon
                size="100"
                src={Icons.Search}
                style={{ color: '#64748B', flexShrink: 0 }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search people, DMs, or servers..."
                aria-label="Search people directory"
                style={{
                  flex: 1,
                  minWidth: 0,
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  color: '#F8FAFC',
                  fontSize: '13.5px',
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: '50%',
                    border: 'none',
                    backgroundColor: 'rgba(255, 255, 255, 0.08)',
                    color: '#CBD5E1',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <Icon size="50" src={Icons.Cross} />
                </button>
              )}
            </div>

            {/* MEMBERS VIEW (ALL / ONLINE) */}
            {(subTab === 'all' || subTab === 'online') && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0 4px',
                  }}
                >
                  <span
                    style={{
                      fontSize: '12px',
                      fontWeight: 700,
                      letterSpacing: '0.04em',
                      textTransform: 'uppercase',
                      color: '#8A93A6',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {subTab === 'online'
                      ? `Online Members · ${filteredMembers.length}`
                      : `Directory · ${filteredMembers.length}`}
                  </span>
                </div>

                {filteredMembers.length === 0 ? (
                  <div
                    className="tizi-people-card"
                    style={{
                      padding: '28px 20px',
                      alignItems: 'center',
                      textAlign: 'center',
                      gap: '10px',
                    }}
                  >
                    <div style={{ fontSize: '14.5px', fontWeight: 700, color: '#F8FAFC' }}>
                      No matching members
                    </div>
                    <div style={{ fontSize: '13px', color: '#94A3B8' }}>
                      {searchQuery
                        ? `No one matched "${searchQuery}".`
                        : 'No members are currently online.'}
                    </div>
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        style={{
                          height: 34,
                          padding: '0 14px',
                          borderRadius: '9px',
                          border: '1px solid rgba(255,255,255,0.1)',
                          backgroundColor: '#242938',
                          color: '#F8FAFC',
                          fontSize: '12.5px',
                          fontWeight: 600,
                          cursor: 'pointer',
                          marginTop: '4px',
                        }}
                      >
                        Clear search
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="tizi-people-card" data-testid="people-directory-list">
                    {filteredMembers.map((member) => {
                      const isSelf = member.userId === currentUser?.userId;
                      const roleLabel =
                        member.powerLevel >= 100
                          ? 'Owner'
                          : member.powerLevel >= 50
                          ? 'Moderator'
                          : 'Member';
                      const statusLine = member.statusText || PRESENCE_LABELS[member.presence];
                      return (
                        <div
                          key={member.userId}
                          className="tizi-member-row"
                          data-testid={`member-row-${member.username}`}
                        >
                          <button
                            type="button"
                            className="tizi-member-identity"
                            aria-label={`View profile for ${member.displayName}`}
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
                                  width: 11,
                                  height: 11,
                                  borderRadius: '50%',
                                  backgroundColor: PRESENCE_COLORS[member.presence] || '#10B981',
                                  border: '2px solid #1B1E28',
                                }}
                              />
                            </div>

                            <div
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '2px',
                                flex: 1,
                                minWidth: 0,
                                overflow: 'hidden',
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'baseline',
                                  gap: '6px',
                                  minWidth: 0,
                                  overflow: 'hidden',
                                }}
                              >
                                <span
                                  data-testid={`member-name-${member.username}`}
                                  style={{
                                    fontSize: '14.5px',
                                    fontWeight: 700,
                                    color: '#F8FAFC',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    minWidth: 0,
                                  }}
                                >
                                  {member.displayName}
                                </span>
                                {isSelf && (
                                  <span
                                    style={{
                                      fontSize: '11.5px',
                                      fontWeight: 600,
                                      color: '#94A3B8',
                                      flexShrink: 0,
                                    }}
                                  >
                                    (You)
                                  </span>
                                )}
                                <span
                                  style={{
                                    fontSize: '11.5px',
                                    fontWeight: 600,
                                    color:
                                      member.powerLevel >= 100
                                        ? '#818CF8'
                                        : member.powerLevel >= 50
                                        ? '#34D399'
                                        : '#64748B',
                                    whiteSpace: 'nowrap',
                                    flexShrink: 0,
                                  }}
                                >
                                  · {roleLabel}
                                </span>
                              </div>
                              <div
                                style={{
                                  fontSize: '12.5px',
                                  color: '#94A3B8',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  minWidth: 0,
                                }}
                              >
                                @{member.username} · {statusLine}
                              </div>
                            </div>
                          </button>

                          <div className="tizi-member-actions">
                            {!member.verified && !isSelf && (
                              <button
                                type="button"
                                className="tizi-member-action-btn"
                                aria-label={`Verify ${member.displayName}`}
                                onClick={() => verifyUserDevice(member.userId)}
                                style={{
                                  border: '1px solid rgba(255, 255, 255, 0.08)',
                                  backgroundColor: '#232736',
                                  color: '#CBD5E1',
                                }}
                              >
                                <Icon size="50" src={Icons.ShieldLock} />
                                <span>Verify</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className="tizi-member-action-btn"
                              aria-label={`Profile for ${member.displayName}`}
                              onClick={() => setViewingProfileUser(member)}
                              style={{
                                border: '1px solid rgba(255, 255, 255, 0.08)',
                                backgroundColor: '#232736',
                                color: '#E2E8F0',
                              }}
                            >
                              <Icon size="50" src={Icons.User} />
                              <span>Profile</span>
                            </button>
                            <button
                              type="button"
                              className="tizi-member-action-btn"
                              aria-label={
                                isSelf
                                  ? 'Open channels'
                                  : `Message ${member.displayName}`
                              }
                              onClick={() => {
                                if (isSelf) {
                                  const firstRoom = rooms.find((r) => !r.isDirect);
                                  if (firstRoom) {
                                    handleOpenChannel(firstRoom.roomId, firstRoom.spaceId);
                                  } else {
                                    setActiveTab('space');
                                  }
                                } else {
                                  handleStartDm(member);
                                }
                              }}
                              style={{
                                border: 'none',
                                backgroundColor: isSelf ? '#2D344A' : 'var(--tizi-accent)',
                                color: '#FFFFFF',
                                fontWeight: 700,
                              }}
                            >
                              <Icon size="50" src={Icons.Message} />
                              <span>{isSelf ? 'Channels' : 'Message'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* DIRECT MESSAGES TAB */}
            {subTab === 'dms' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '12px',
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                    color: '#8A93A6',
                    padding: '0 4px',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  Direct Messages · {filteredDirectRooms.length}
                </div>

                {filteredDirectRooms.length === 0 ? (
                  <div
                    className="tizi-people-card"
                    style={{
                      padding: '24px 18px',
                      gap: '8px',
                    }}
                  >
                    <div style={{ fontSize: '14.5px', fontWeight: 700, color: '#F8FAFC' }}>
                      No direct conversations yet
                    </div>
                    <div style={{ fontSize: '13px', color: '#94A3B8', lineHeight: 1.5 }}>
                      Select any member from the directory to start an end-to-end encrypted 1:1
                      chat.
                    </div>
                  </div>
                ) : (
                  <div className="tizi-people-card">
                    {filteredDirectRooms.map((dm) => {
                      const evs = eventsByRoom[dm.roomId] || [];
                      const lastEv = evs[evs.length - 1];
                      const preview = lastEv
                        ? decryptedMap[lastEv.eventId]?.plaintext ||
                          lastEv.plaintextFallback ||
                          'Encrypted message'
                        : dm.topic || 'Direct encrypted conversation';
                      return (
                        <button
                          key={dm.roomId}
                          type="button"
                          className="tizi-dm-row"
                          onClick={() => {
                            setSelectedRoomId(dm.roomId);
                            setActiveTab('direct');
                            onOpenChat?.();
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '12px',
                              flex: 1,
                              minWidth: 0,
                              overflow: 'hidden',
                            }}
                          >
                            <Avatar size="300" radii="Pill" style={{ flexShrink: 0 }}>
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
                            <div
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '2px',
                                flex: 1,
                                minWidth: 0,
                                overflow: 'hidden',
                              }}
                            >
                              <span
                                style={{
                                  fontSize: '14.5px',
                                  fontWeight: 700,
                                  color: '#F8FAFC',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                {dm.name}
                              </span>
                              <span
                                style={{
                                  fontSize: '12.5px',
                                  color: '#94A3B8',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                {preview}
                              </span>
                            </div>
                          </div>
                          <div
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '12.5px',
                              fontWeight: 600,
                              color: '#818CF8',
                              flexShrink: 0,
                            }}
                          >
                            <span>Open</span>
                            <Icon size="50" src={Icons.ChevronRight} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* SERVERS TAB */}
            {subTab === 'servers' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0 4px',
                    gap: '10px',
                  }}
                >
                  <span
                    style={{
                      fontSize: '12px',
                      fontWeight: 700,
                      letterSpacing: '0.04em',
                      textTransform: 'uppercase',
                      color: '#8A93A6',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    Joined Servers · {filteredSpaces.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsCreateSpaceOpen(true)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#818CF8',
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      padding: '4px 6px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    + Create Server
                  </button>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(min(260px, 100%), 1fr))',
                    gap: '12px',
                  }}
                >
                  {filteredSpaces.map((space, idx) => {
                    const spaceRooms = rooms.filter(
                      (r) =>
                        !r.isDirect &&
                        (r.spaceId === space.spaceId || space.roomIds.includes(r.roomId))
                    );
                    const swatch = SERVER_SWATCHES[idx % SERVER_SWATCHES.length];
                    return (
                      <div
                        key={space.spaceId}
                        style={{
                          padding: '16px',
                          borderRadius: '16px',
                          backgroundColor: '#1B1E28',
                          border: '1px solid rgba(255, 255, 255, 0.06)',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: '14px',
                          minWidth: 0,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                          <div
                            style={{
                              width: 44,
                              height: 44,
                              borderRadius: '13px',
                              background: swatch,
                              color: '#FFFFFF',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 800,
                              fontSize: '15px',
                              flexShrink: 0,
                            }}
                          >
                            {nameInitials(space.avatarText || space.name, 2)}
                          </div>
                          <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                            <div
                              style={{
                                fontSize: '15px',
                                fontWeight: 700,
                                color: '#F8FAFC',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {space.name}
                            </div>
                            <div
                              style={{
                                fontSize: '12.5px',
                                color: '#94A3B8',
                                fontVariantNumeric: 'tabular-nums',
                              }}
                            >
                              {space.memberIds.length} members · {spaceRooms.length} groups
                            </div>
                          </div>
                        </div>

                        <div
                          style={{
                            fontSize: '13px',
                            color: '#94A3B8',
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
                            onOpenServer?.(space.spaceId);
                          }}
                          style={{
                            height: 38,
                            width: '100%',
                            borderRadius: '10px',
                            border: '1px solid rgba(255, 255, 255, 0.08)',
                            backgroundColor: '#252A3A',
                            color: '#F8FAFC',
                            fontSize: '13px',
                            fontWeight: 700,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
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

        {/* Right Active Now & Security Column (Desktop) */}
        <aside
          className="tizi-home-active-column"
          style={{
            borderLeft: '1px solid rgba(255, 255, 255, 0.06)',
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
                fontSize: '12px',
                fontWeight: 700,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                color: '#8A93A6',
              }}
            >
              Voice Lounges
            </div>

            {voiceRooms.map((vr) => {
              const participants = callsByRoom[vr.roomId] || [];
              return (
                <div
                  key={vr.roomId}
                  style={{
                    padding: '12px',
                    borderRadius: '12px',
                    backgroundColor: '#1B1E28',
                    border: '1px solid rgba(255, 255, 255, 0.06)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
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
                      <Icon size="100" src={Icons.VolumeHigh} style={{ color: '#10B981', flexShrink: 0 }} />
                      <span
                        style={{
                          fontSize: '13.5px',
                          fontWeight: 700,
                          color: '#F8FAFC',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {vr.name}
                      </span>
                    </div>
                    <span
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 600,
                        color: participants.length > 0 ? '#10B981' : '#8A93A6',
                        flexShrink: 0,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {participants.length > 0 ? `${participants.length} live` : 'Ready'}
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
                        height: 32,
                        borderRadius: '8px',
                        border: 'none',
                        backgroundColor: 'var(--tizi-accent)',
                        color: '#FFFFFF',
                        fontSize: '12px',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      Join Voice
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenChannel(vr.roomId, vr.spaceId)}
                      style={{
                        height: 32,
                        padding: '0 12px',
                        borderRadius: '8px',
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                        backgroundColor: '#232736',
                        color: '#CBD5E1',
                        fontSize: '12px',
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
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
                borderRadius: '12px',
                backgroundColor: '#1B1E28',
                border: '1px solid rgba(255, 255, 255, 0.06)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#F8FAFC' }}>
                  Device Key Identity
                </span>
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
                  color: '#8A93A6',
                  wordBreak: 'break-all',
                }}
              >
                {currentUser.deviceId} · {currentUser.fingerprint.slice(0, 19)}
              </div>
              <button
                type="button"
                onClick={() => setIsSessionSecurityOpen(true)}
                style={{
                  height: 34,
                  borderRadius: '8px',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  backgroundColor: '#232736',
                  color: '#E2E8F0',
                  fontSize: '12px',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  marginTop: '2px',
                }}
              >
                Inspect &amp; Rotate Keys
              </button>
            </div>
          )}

          {/* Quick Workspace Links */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div
              style={{
                fontSize: '12px',
                fontWeight: 700,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                color: '#8A93A6',
              }}
            >
              Quick Actions
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('space')}
              style={{
                height: 36,
                padding: '0 12px',
                borderRadius: '10px',
                border: '1px solid rgba(255, 255, 255, 0.06)',
                backgroundColor: '#1B1E28',
                color: '#E2E8F0',
                fontSize: '12.5px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer',
              }}
            >
              <Icon size="100" src={Icons.Message} />
              <span>Open Servers &amp; Groups</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('inbox')}
              style={{
                height: 36,
                padding: '0 12px',
                borderRadius: '10px',
                border: '1px solid rgba(255, 255, 255, 0.06)',
                backgroundColor: '#1B1E28',
                color: '#E2E8F0',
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
                  height: 36,
                  padding: '0 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--tizi-accent-border)',
                  backgroundColor: 'var(--tizi-accent-soft)',
                  color: '#F8FAFC',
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
