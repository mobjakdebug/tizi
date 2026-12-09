import React, { useMemo, useState } from 'react';
import { Icon, Icons, Text, config } from 'folds';
import { nameInitials } from '../utils/common';
import { timeHourMinute } from '../utils/time';
import { useCinnyNode } from './CinnyNodeContext';

const SERVER_SWATCHES = [
  { bg: 'linear-gradient(135deg, #4F5CD6 0%, #3742A8 100%)', fg: '#FFFFFF' },
  { bg: 'linear-gradient(135deg, #0D9488 0%, #0F766E 100%)', fg: '#FFFFFF' },
  { bg: 'linear-gradient(135deg, #7C3AED 0%, #5B21B6 100%)', fg: '#FFFFFF' },
  { bg: 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)', fg: '#FFFFFF' },
  { bg: 'linear-gradient(135deg, #D97706 0%, #B45309 100%)', fg: '#FFFFFF' },
];

export function TiziMobileChatsList({
  openServerId,
  onOpenServer,
  onOpenChat,
}: {
  openServerId: string | null;
  onOpenServer: (serverId: string | null) => void;
  onOpenChat: () => void;
}) {
  const {
    currentUser,
    users,
    spaces,
    rooms,
    eventsByRoom,
    decryptedMap,
    callsByRoom,
    selectedRoomId,
    setSelectedSpaceId,
    setSelectedRoomId,
    setActiveTab,
    setIsCreateRoomOpen,
    setIsCreateSpaceOpen,
    setIsSpaceSettingsOpen,
    startDirectMessage,
  } = useCinnyNode();

  const [segment, setSegment] = useState<'all' | 'dms' | 'servers'>('all');
  const [searchText, setSearchText] = useState('');
  const [showComposeMenu, setShowComposeMenu] = useState(false);
  const [collapsedCats, setCollapsedCats] = useState<Set<string>>(new Set());

  const activeServer = useMemo(
    () => (openServerId ? spaces.find((s) => s.spaceId === openServerId) || null : null),
    [openServerId, spaces]
  );

  // Compute server summaries: group count, latest activity preview, active voice calls
  const serverSummaries = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return spaces
      .map((space, idx) => {
        const spaceRooms = rooms.filter(
          (r) =>
            !r.isDirect &&
            (r.spaceId === space.spaceId || space.roomIds.includes(r.roomId))
        );

        let latestTs = 0;
        let latestRoomName = '';
        let latestSenderName = '';
        let latestText = '';
        let voiceCount = 0;

        for (const r of spaceRooms) {
          voiceCount += (callsByRoom[r.roomId] || []).length;
          const evs = eventsByRoom[r.roomId] || [];
          if (evs.length > 0) {
            const ev = evs[evs.length - 1];
            if (ev.timestamp > latestTs) {
              latestTs = ev.timestamp;
              latestRoomName = r.name;
              const sender = users.find((u) => u.userId === ev.senderId);
              latestSenderName =
                ev.senderId === currentUser?.userId
                  ? 'You'
                  : sender?.displayName || 'Member';
              latestText =
                decryptedMap[ev.eventId]?.plaintext ||
                ev.plaintextFallback ||
                (ev.attachment ? `Sent ${ev.attachment.name}` : 'Encrypted message');
            }
          }
        }

        const swatch = SERVER_SWATCHES[idx % SERVER_SWATCHES.length];
        return {
          space,
          groups: spaceRooms,
          groupCount: spaceRooms.length,
          latestTs,
          latestRoomName,
          latestSenderName,
          latestText,
          voiceCount,
          swatch,
        };
      })
      .filter((item) => {
        if (!q) return true;
        if (item.space.name.toLowerCase().includes(q)) return true;
        return item.groups.some((g) => g.name.toLowerCase().includes(q));
      })
      .sort((a, b) => {
        if (a.latestTs !== b.latestTs) return b.latestTs - a.latestTs;
        return a.space.name.localeCompare(b.space.name);
      });
  }, [spaces, rooms, eventsByRoom, decryptedMap, callsByRoom, users, currentUser, searchText]);

  // Direct Messages list sorted by latest message
  const dmRooms = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return rooms
      .filter((r) => Boolean(r.isDirect))
      .filter((r) => {
        if (!q) return true;
        return r.name.toLowerCase().includes(q) || (r.topic || '').toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const evsA = eventsByRoom[a.roomId] || [];
        const evsB = eventsByRoom[b.roomId] || [];
        const tsA = evsA.length > 0 ? evsA[evsA.length - 1].timestamp : 0;
        const tsB = evsB.length > 0 ? evsB[evsB.length - 1].timestamp : 0;
        if (tsA !== tsB) return tsB - tsA;
        return a.name.localeCompare(b.name);
      });
  }, [rooms, eventsByRoom, searchText]);

  // Contacts available to start a quick DM with
  const quickContacts = useMemo(() => {
    return users
      .filter((u) => u.userId !== currentUser?.userId)
      .filter((u) => {
        const q = searchText.trim().toLowerCase();
        if (!q) return true;
        return (
          u.displayName.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q)
        );
      })
      .slice(0, 8);
  }, [users, currentUser, searchText]);

  // Groups inside the currently opened Server (grouped by category)
  const activeServerGroupsByCategory = useMemo(() => {
    if (!activeServer) return [];
    const q = searchText.trim().toLowerCase();
    const serverRooms = rooms
      .filter(
        (r) =>
          !r.isDirect &&
          (r.spaceId === activeServer.spaceId || activeServer.roomIds.includes(r.roomId))
      )
      .filter((r) => {
        if (!q) return true;
        return (
          r.name.toLowerCase().includes(q) ||
          (r.topic || '').toLowerCase().includes(q) ||
          (r.category || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const orderA = typeof a.sortOrder === 'number' ? a.sortOrder : 999;
        const orderB = typeof b.sortOrder === 'number' ? b.sortOrder : 999;
        if (orderA !== orderB) return orderA - orderB;
        return a.name.localeCompare(b.name);
      });

    const map = new Map<string, typeof serverRooms>();
    for (const r of serverRooms) {
      const cat = r.category || 'Groups';
      const arr = map.get(cat) || [];
      arr.push(r);
      map.set(cat, arr);
    }
    return Array.from(map.entries());
  }, [activeServer, rooms, searchText]);

  const handleOpenGroup = (roomId: string, spaceId?: string) => {
    if (spaceId) setSelectedSpaceId(spaceId);
    setSelectedRoomId(roomId);
    setActiveTab('space');
    onOpenChat();
  };

  const handleOpenDm = (roomId: string) => {
    onOpenServer(null);
    setSelectedRoomId(roomId);
    setActiveTab('direct');
    onOpenChat();
  };

  // =========================================================================
  // LEVEL 2: INSIDE A SERVER -> GROUPS LIST
  // =========================================================================
  if (activeServer) {
    const serverIdx = Math.max(
      0,
      spaces.findIndex((s) => s.spaceId === activeServer.spaceId)
    );
    const swatch = SERVER_SWATCHES[serverIdx % SERVER_SWATCHES.length];
    const totalGroups = activeServerGroupsByCategory.reduce((acc, [, g]) => acc + g.length, 0);

    return (
      <div
        data-testid="mobile-server-groups-view"
        style={{
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          height: '100%',
          backgroundColor: '#13151C',
          color: '#F3F4F6',
          fontFamily: config.font.Inter,
          overflow: 'hidden',
        }}
      >
        {/* Server Top App Bar */}
        <header
          style={{
            position: 'relative',
            flexShrink: 0,
            background: activeServer.bannerUrl
              ? `linear-gradient(180deg, rgba(13,15,22,0.55) 0%, rgba(19,21,28,0.96) 100%), url(${activeServer.bannerUrl}) center/cover no-repeat`
              : '#191C26',
            borderBottom: '1px solid rgba(255,255,255,0.07)',
          }}
        >
          <div
            style={{
              height: 58,
              padding: '0 12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
              <button
                type="button"
                data-testid="mobile-server-back-btn"
                aria-label="Back to Chats"
                onClick={() => {
                  setSearchText('');
                  onOpenServer(null);
                }}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: '12px',
                  border: 'none',
                  backgroundColor: 'rgba(255,255,255,0.06)',
                  color: '#FFFFFF',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M19 12H5" />
                  <path d="M12 19l-7-7 7-7" />
                </svg>
              </button>

              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: '11px',
                  background: activeServer.avatarUrl ? '#222634' : swatch.bg,
                  color: swatch.fg,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '13px',
                  overflow: 'hidden',
                  flexShrink: 0,
                }}
              >
                {activeServer.avatarUrl ? (
                  <img
                    src={activeServer.avatarUrl}
                    alt={activeServer.name}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  nameInitials(activeServer.avatarText || activeServer.name, 2)
                )}
              </div>

              <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <span
                  style={{
                    fontSize: '16px',
                    fontWeight: 800,
                    letterSpacing: '-0.02em',
                    color: '#FFFFFF',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {activeServer.name}
                </span>
                <span style={{ fontSize: '12px', color: '#9CA3AF', fontVariantNumeric: 'tabular-nums' }}>
                  {totalGroups} {totalGroups === 1 ? 'group' : 'groups'} · {users.length} members
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
              <button
                type="button"
                aria-label="Server Settings"
                onClick={() => {
                  setSelectedSpaceId(activeServer.spaceId);
                  setIsSpaceSettingsOpen(true);
                }}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: '11px',
                  border: 'none',
                  backgroundColor: 'rgba(255,255,255,0.06)',
                  color: '#D1D5DB',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <Icon size="100" src={Icons.Setting} />
              </button>
              <button
                type="button"
                aria-label="Create Group"
                onClick={() => {
                  setSelectedSpaceId(activeServer.spaceId);
                  setIsCreateRoomOpen(true);
                }}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: '11px',
                  border: 'none',
                  backgroundColor: 'var(--tizi-accent)',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <Icon size="100" src={Icons.Plus} />
              </button>
            </div>
          </div>

          {activeServer.topic && (
            <div
              style={{
                padding: '0 16px 12px',
                fontSize: '12.5px',
                color: '#A1A7B8',
                lineHeight: 1.4,
              }}
            >
              {activeServer.topic}
            </div>
          )}
        </header>

        {/* Scrollable Groups List */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            WebkitOverflowScrolling: 'touch',
            padding: '12px 12px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
        >
          {activeServerGroupsByCategory.length === 0 ? (
            <div
              style={{
                padding: '44px 20px',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <Text size="H5" style={{ fontWeight: 700, color: '#FFFFFF' }}>
                No groups in {activeServer.name} yet
              </Text>
              <Text size="T200" style={{ color: '#9CA3AF' }}>
                Tap the + button above to create the first group in this server.
              </Text>
            </div>
          ) : (
            activeServerGroupsByCategory.map(([category, groupList]) => {
              const isCollapsed = collapsedCats.has(category);
              return (
                <section
                  key={category}
                  style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}
                >
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() => {
                      setCollapsedCats((prev) => {
                        const next = new Set(prev);
                        if (next.has(category)) next.delete(category);
                        else next.add(category);
                        return next;
                      });
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '4px 8px 6px',
                      border: 'none',
                      background: 'transparent',
                      color: '#8F96A8',
                      cursor: 'pointer',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: 700,
                        letterSpacing: '0.02em',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <span>{category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tizi-tabular">{groupList.length}</span>
                    </span>
                    <Icon
                      size="50"
                      src={isCollapsed ? Icons.ChevronRight : Icons.ChevronBottom}
                      style={{ color: '#6B7280' }}
                    />
                  </button>

                  {!isCollapsed && (
                    <div
                      style={{
                        backgroundColor: '#1B1E28',
                        borderRadius: '16px',
                        border: '1px solid rgba(255,255,255,0.06)',
                        overflow: 'hidden',
                      }}
                    >
                      {groupList.map((room, rIdx) => {
                        const evs = eventsByRoom[room.roomId] || [];
                        const lastEv = evs[evs.length - 1];
                        const lastSender = lastEv
                          ? users.find((u) => u.userId === lastEv.senderId)
                          : undefined;
                        const lastText = lastEv
                          ? decryptedMap[lastEv.eventId]?.plaintext ||
                            lastEv.plaintextFallback ||
                            (lastEv.attachment
                              ? `Sent ${lastEv.attachment.name}`
                              : 'Encrypted message')
                          : room.topic || 'No messages yet';
                        const callCount = (callsByRoom[room.roomId] || []).length;
                        const isSelected = selectedRoomId === room.roomId;

                        return (
                          <button
                            key={room.roomId}
                            type="button"
                            data-testid={`mobile-group-row-${room.name}`}
                            onClick={() => handleOpenGroup(room.roomId, activeServer.spaceId)}
                            style={{
                              width: '100%',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '12px',
                              padding: '12px 14px',
                              border: 'none',
                              borderTop:
                                rIdx > 0 ? '1px solid rgba(255,255,255,0.05)' : 'none',
                              backgroundColor: isSelected
                                ? 'rgba(114, 137, 218, 0.14)'
                                : 'transparent',
                              color: '#F3F4F6',
                              textAlign: 'left',
                              cursor: 'pointer',
                            }}
                          >
                            <div
                              style={{
                                width: 44,
                                height: 44,
                                borderRadius: '13px',
                                backgroundColor: isSelected
                                  ? 'rgba(114, 137, 218, 0.25)'
                                  : '#252938',
                                color: isSelected ? '#C7D2FE' : '#9AA5CE',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                                overflow: 'hidden',
                              }}
                            >
                              {room.avatarUrl ? (
                                <img
                                  src={room.avatarUrl}
                                  alt={room.name}
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                              ) : (
                                <Icon
                                  size="200"
                                  src={room.joinRule === 'invite' ? Icons.Lock : Icons.Hash}
                                />
                              )}
                            </div>

                            <div
                              style={{
                                flex: 1,
                                minWidth: 0,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '3px',
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'baseline',
                                  justifyContent: 'space-between',
                                  gap: '8px',
                                }}
                              >
                                <span
                                  style={{
                                    fontSize: '15px',
                                    fontWeight: 700,
                                    color: '#FFFFFF',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                  }}
                                >
                                  #{room.name}
                                </span>
                                <span
                                  className="tizi-tabular"
                                  style={{
                                    fontSize: '11.5px',
                                    color: callCount > 0 ? '#10B981' : '#8B92A5',
                                    fontWeight: callCount > 0 ? 700 : 500,
                                    flexShrink: 0,
                                  }}
                                >
                                  {callCount > 0
                                    ? `${callCount} in voice`
                                    : lastEv
                                    ? timeHourMinute(lastEv.timestamp, true)
                                    : ''}
                                </span>
                              </div>

                              <div
                                style={{
                                  fontSize: '13px',
                                  color: '#9BA3B5',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                {lastEv && lastSender ? (
                                  <>
                                    <span style={{ color: '#D1D5DB', fontWeight: 600 }}>
                                      {lastEv.senderId === currentUser?.userId
                                        ? 'You'
                                        : lastSender.displayName}
                                      :{' '}
                                    </span>
                                    {lastText}
                                  </>
                                ) : (
                                  lastText
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // LEVEL 1: CHATS HOME (DMS & SERVERS)
  // =========================================================================
  return (
    <div
      data-testid="mobile-chats-list"
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        backgroundColor: '#13151C',
        color: '#F3F4F6',
        fontFamily: config.font.Inter,
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      {/* Top App Bar */}
      <header
        style={{
          height: 56,
          minHeight: 56,
          padding: '0 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          backgroundColor: '#181B24',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          <img
            src="/assets/aistudio/Gemini_Generated_Image_e4ldkpe4ldkpe4ld_4cc7d410.jpg"
            alt="tizi"
            draggable={false}
            style={{
              width: 30,
              height: 30,
              borderRadius: '9px',
              objectFit: 'cover',
              border: '1px solid rgba(255,255,255,0.14)',
              flexShrink: 0,
            }}
          />
          <span
            style={{
              fontSize: '20px',
              fontWeight: 800,
              letterSpacing: '-0.03em',
              color: '#FFFFFF',
            }}
          >
            Chats
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          <button
            type="button"
            aria-label="Global Search"
            onClick={() => setActiveTab('search')}
            style={{
              width: 38,
              height: 38,
              borderRadius: '50%',
              border: 'none',
              backgroundColor: 'rgba(255,255,255,0.06)',
              color: '#D1D5DB',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            <Icon size="100" src={Icons.Search} />
          </button>

          <button
            type="button"
            data-testid="mobile-compose-btn"
            aria-label="New Server or Chat"
            aria-expanded={showComposeMenu}
            onClick={() => setShowComposeMenu((v) => !v)}
            style={{
              width: 38,
              height: 38,
              borderRadius: '50%',
              border: 'none',
              backgroundColor: 'var(--tizi-accent)',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              padding: 0,
              transform: showComposeMenu ? 'rotate(45deg)' : 'none',
              transition: 'transform 160ms ease',
            }}
          >
            <Icon size="100" src={Icons.Plus} />
          </button>
        </div>
      </header>

      {/* Compose Quick Action Sheet */}
      {showComposeMenu && (
        <div
          onClick={() => setShowComposeMenu(false)}
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 60,
            backgroundColor: 'rgba(0,0,0,0.45)',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'absolute',
              top: 62,
              right: 14,
              width: 230,
              padding: '8px',
              borderRadius: '16px',
              backgroundColor: '#1E222E',
              border: '1px solid rgba(255,255,255,0.10)',
              boxShadow: '0 16px 40px rgba(0,0,0,0.5)',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <button
              type="button"
              onClick={() => {
                setShowComposeMenu(false);
                setIsCreateSpaceOpen(true);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '10px 12px',
                borderRadius: '11px',
                border: 'none',
                backgroundColor: 'transparent',
                color: '#FFFFFF',
                fontSize: '14px',
                fontWeight: 600,
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <Icon size="100" src={Icons.Plus} style={{ color: '#8BA0FF' }} />
              <span>Create Server</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowComposeMenu(false);
                setIsCreateRoomOpen(true);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '10px 12px',
                borderRadius: '11px',
                border: 'none',
                backgroundColor: 'transparent',
                color: '#FFFFFF',
                fontSize: '14px',
                fontWeight: 600,
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <Icon size="100" src={Icons.Hash} style={{ color: '#34D399' }} />
              <span>New Group</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowComposeMenu(false);
                setActiveTab('home');
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '10px 12px',
                borderRadius: '11px',
                border: 'none',
                backgroundColor: 'transparent',
                color: '#FFFFFF',
                fontSize: '14px',
                fontWeight: 600,
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <Icon size="100" src={Icons.User} style={{ color: '#A855F7' }} />
              <span>New Direct Message</span>
            </button>
          </div>
        </div>
      )}

      {/* Search Bar + Tactile Segmented Control (All | DMs | Servers) */}
      <div
        style={{
          padding: '10px 14px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          backgroundColor: '#181B24',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            height: 38,
            padding: '0 12px',
            borderRadius: '12px',
            backgroundColor: '#12141B',
            border: '1px solid rgba(255,255,255,0.07)',
          }}
        >
          <Icon size="100" src={Icons.Search} style={{ color: '#7D8496', flexShrink: 0 }} />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search servers or direct messages..."
            aria-label="Search servers or direct messages"
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              background: 'transparent',
              color: '#F3F4F6',
              fontSize: '14px',
            }}
          />
          {searchText && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearchText('')}
              style={{
                border: 'none',
                background: 'transparent',
                color: '#8B92A5',
                cursor: 'pointer',
                padding: 2,
                display: 'inline-flex',
              }}
            >
              <Icon size="50" src={Icons.Cross} />
            </button>
          )}
        </div>

        {/* Clean 3-Segment Control */}
        <div
          role="tablist"
          aria-label="Filter chats"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '4px',
            padding: '4px',
            borderRadius: '12px',
            backgroundColor: '#11131A',
            border: '1px solid rgba(255,255,255,0.05)',
          }}
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'dms', label: `DMs · ${dmRooms.length}` },
              { id: 'servers', label: `Servers · ${serverSummaries.length}` },
            ] as const
          ).map((tab) => {
            const active = segment === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSegment(tab.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: 32,
                  borderRadius: '9px',
                  border: 'none',
                  backgroundColor: active ? '#272C3D' : 'transparent',
                  color: active ? '#FFFFFF' : '#8B92A5',
                  fontSize: '12.5px',
                  fontWeight: active ? 700 : 600,
                  fontVariantNumeric: 'tabular-nums',
                  cursor: 'pointer',
                  transition: 'background-color 140ms ease, color 140ms ease',
                  whiteSpace: 'nowrap',
                  textAlign: 'center',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Scrollable Content: Servers (tap to open Groups) & Direct Messages */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          padding: '14px 12px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '20px',
        }}
      >
        {/* SECTION 1: SERVERS */}
        {(segment === 'all' || segment === 'servers') && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 6px',
              }}
            >
              <span
                style={{
                  fontSize: '12.5px',
                  fontWeight: 700,
                  color: '#9BA3B8',
                  letterSpacing: '0.01em',
                }}
              >
                Servers · {serverSummaries.length}
              </span>
              <button
                type="button"
                onClick={() => setIsCreateSpaceOpen(true)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: '#8BA0FF',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: '2px 4px',
                }}
              >
                + New Server
              </button>
            </div>

            {serverSummaries.length === 0 ? (
              <div
                style={{
                  padding: '20px 16px',
                  borderRadius: '16px',
                  backgroundColor: '#1B1E28',
                  border: '1px solid rgba(255,255,255,0.06)',
                  textAlign: 'center',
                  color: '#9CA3AF',
                  fontSize: '13px',
                }}
              >
                No servers match your search.
              </div>
            ) : (
              <div
                style={{
                  backgroundColor: '#1B1E28',
                  borderRadius: '18px',
                  border: '1px solid rgba(255,255,255,0.06)',
                  overflow: 'hidden',
                }}
              >
                {serverSummaries.map((item, idx) => (
                  <button
                    key={item.space.spaceId}
                    type="button"
                    data-testid={`mobile-server-row-${item.space.spaceId}`}
                    onClick={() => {
                      setSelectedSpaceId(item.space.spaceId);
                      setSearchText('');
                      onOpenServer(item.space.spaceId);
                    }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      padding: '12px 14px',
                      border: 'none',
                      borderTop: idx > 0 ? '1px solid rgba(255,255,255,0.05)' : 'none',
                      backgroundColor: 'transparent',
                      color: '#F3F4F6',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    {/* Server Squircle Avatar */}
                    <div style={{ position: 'relative', width: 50, height: 50, flexShrink: 0 }}>
                      <div
                        style={{
                          width: 50,
                          height: 50,
                          borderRadius: '16px',
                          background: item.space.avatarUrl ? '#222634' : item.swatch.bg,
                          color: item.swatch.fg,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                          fontSize: '16px',
                          letterSpacing: '-0.02em',
                          overflow: 'hidden',
                          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
                        }}
                      >
                        {item.space.avatarUrl ? (
                          <img
                            src={item.space.avatarUrl}
                            alt={item.space.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        ) : (
                          nameInitials(item.space.avatarText || item.space.name, 2)
                        )}
                      </div>
                      {item.voiceCount > 0 && (
                        <span
                          title={`${item.voiceCount} in voice`}
                          style={{
                            position: 'absolute',
                            right: -2,
                            bottom: -2,
                            width: 14,
                            height: 14,
                            borderRadius: '50%',
                            backgroundColor: '#10B981',
                            border: '2.5px solid #1B1E28',
                          }}
                        />
                      )}
                    </div>

                    {/* Server Name & Latest Group Activity */}
                    <div
                      style={{
                        flex: 1,
                        minWidth: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '3px',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'baseline',
                          justifyContent: 'space-between',
                          gap: '8px',
                        }}
                      >
                        <span
                          style={{
                            fontSize: '15.5px',
                            fontWeight: 700,
                            color: '#FFFFFF',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {item.space.name}
                        </span>
                        <span
                          style={{
                            fontSize: '11.5px',
                            color: item.voiceCount > 0 ? '#10B981' : '#8B92A5',
                            fontWeight: item.voiceCount > 0 ? 700 : 500,
                            fontVariantNumeric: 'tabular-nums',
                            flexShrink: 0,
                          }}
                        >
                          {item.voiceCount > 0
                            ? `${item.voiceCount} live`
                            : item.latestTs > 0
                            ? timeHourMinute(item.latestTs, true)
                            : `${item.groupCount} ${item.groupCount === 1 ? 'group' : 'groups'}`}
                        </span>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                        }}
                      >
                        <span
                          style={{
                            fontSize: '13px',
                            color: '#9BA3B5',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            minWidth: 0,
                          }}
                        >
                          {item.latestTs > 0 ? (
                            <>
                              <span style={{ color: '#A5B4FC', fontWeight: 600 }}>
                                #{item.latestRoomName}
                              </span>{' '}
                              <span style={{ color: '#D1D5DB', fontWeight: 600 }}>
                                {item.latestSenderName}:
                              </span>{' '}
                              {item.latestText}
                            </>
                          ) : (
                            item.space.topic || 'Tap to view server groups'
                          )}
                        </span>

                        <Icon
                          size="50"
                          src={Icons.ChevronRight}
                          style={{ color: '#6E758A', flexShrink: 0 }}
                        />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* SECTION 2: DIRECT MESSAGES */}
        {(segment === 'all' || segment === 'dms') && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 6px',
              }}
            >
              <span
                style={{
                  fontSize: '12.5px',
                  fontWeight: 700,
                  color: '#9BA3B8',
                  letterSpacing: '0.01em',
                }}
              >
                Direct Messages · {dmRooms.length}
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: '#8BA0FF',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: '2px 4px',
                }}
              >
                All People
              </button>
            </div>

            {dmRooms.length === 0 ? (
              <div
                style={{
                  padding: '22px 16px',
                  borderRadius: '18px',
                  backgroundColor: '#1B1E28',
                  border: '1px solid rgba(255,255,255,0.06)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '10px',
                  textAlign: 'center',
                }}
              >
                <span style={{ fontSize: '13.5px', color: '#9BA3B5' }}>
                  No direct conversations yet.
                </span>
                {quickContacts.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '8px' }}>
                    {quickContacts.slice(0, 4).map((u) => (
                      <button
                        key={u.userId}
                        type="button"
                        onClick={async () => {
                          await startDirectMessage(u);
                          onOpenServer(null);
                          onOpenChat();
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '7px',
                          padding: '6px 12px',
                          borderRadius: '10px',
                          border: '1px solid rgba(255,255,255,0.08)',
                          backgroundColor: '#252938',
                          color: '#FFFFFF',
                          fontSize: '12.5px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        <span>Message {u.displayName}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div
                style={{
                  backgroundColor: '#1B1E28',
                  borderRadius: '18px',
                  border: '1px solid rgba(255,255,255,0.06)',
                  overflow: 'hidden',
                }}
              >
                {dmRooms.map((room, idx) => {
                  const evs = eventsByRoom[room.roomId] || [];
                  const lastEv = evs[evs.length - 1];
                  const isOwnLast = lastEv && lastEv.senderId === currentUser?.userId;
                  const lastText = lastEv
                    ? decryptedMap[lastEv.eventId]?.plaintext ||
                      lastEv.plaintextFallback ||
                      (lastEv.attachment ? `Sent ${lastEv.attachment.name}` : 'Encrypted message')
                    : 'Encrypted direct chat';
                  const peerUser = users.find(
                    (u) => u.userId !== currentUser?.userId && room.memberIds.includes(u.userId)
                  );
                  const callCount = (callsByRoom[room.roomId] || []).length;

                  return (
                    <button
                      key={room.roomId}
                      type="button"
                      data-testid={`mobile-dm-row-${room.name}`}
                      onClick={() => handleOpenDm(room.roomId)}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        padding: '12px 14px',
                        border: 'none',
                        borderTop: idx > 0 ? '1px solid rgba(255,255,255,0.05)' : 'none',
                        backgroundColor: 'transparent',
                        color: '#F3F4F6',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ position: 'relative', width: 48, height: 48, flexShrink: 0 }}>
                        {room.avatarUrl || peerUser?.avatarUrl ? (
                          <img
                            src={room.avatarUrl || peerUser?.avatarUrl}
                            alt={room.name}
                            style={{
                              width: 48,
                              height: 48,
                              borderRadius: '50%',
                              objectFit: 'cover',
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: 48,
                              height: 48,
                              borderRadius: '50%',
                              backgroundColor: peerUser?.avatarColor || 'var(--tizi-accent)',
                              color: '#FFFFFF',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 800,
                              fontSize: '15px',
                            }}
                          >
                            {nameInitials(room.name, 2)}
                          </div>
                        )}
                        {peerUser && (
                          <span
                            style={{
                              position: 'absolute',
                              right: 0,
                              bottom: 0,
                              width: 13,
                              height: 13,
                              borderRadius: '50%',
                              backgroundColor:
                                peerUser.presence === 'online'
                                  ? '#10B981'
                                  : peerUser.presence === 'dnd'
                                  ? '#EF4444'
                                  : peerUser.presence === 'idle'
                                  ? '#F59E0B'
                                  : '#64748B',
                              border: '2.5px solid #1B1E28',
                            }}
                          />
                        )}
                      </div>

                      <div
                        style={{
                          flex: 1,
                          minWidth: 0,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '3px',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'baseline',
                            justifyContent: 'space-between',
                            gap: '8px',
                          }}
                        >
                          <span
                            style={{
                              fontSize: '15px',
                              fontWeight: 700,
                              color: '#FFFFFF',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {room.name}
                          </span>
                          <span
                            className="tizi-tabular"
                            style={{
                              fontSize: '11.5px',
                              color: callCount > 0 ? '#10B981' : '#8B92A5',
                              fontWeight: callCount > 0 ? 700 : 500,
                              flexShrink: 0,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                            }}
                          >
                            {isOwnLast && (
                              <Icon
                                size="50"
                                src={Icons.CheckTwice}
                                style={{ color: '#8BA0FF' }}
                              />
                            )}
                            {callCount > 0
                              ? 'In call'
                              : lastEv
                              ? timeHourMinute(lastEv.timestamp, true)
                              : ''}
                          </span>
                        </div>

                        <span
                          style={{
                            fontSize: '13px',
                            color: '#9BA3B5',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {isOwnLast ? `You: ${lastText}` : lastText}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
