import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Avatar,
  Box,
  Dialog,
  Icon,
  IconButton,
  Icons,
  Input,
  Line,
  Overlay,
  OverlayBackdrop,
  OverlayCenter,
  Scroll,
  Text,
  Tooltip,
  TooltipProvider,
  color,
  config,
  toRem,
} from 'folds';
import { nameInitials } from '../utils/common';
import { timeDayMonthYear, timeHourMinute } from '../utils/time';
import { computeSasEmojis } from '../../crypto/e2ee';
import { BANNER_PRESETS } from '../../shared/mediaCatalog';
import { SasEmojiItem, UserProfile } from '../../shared/types';
import {
  MessageLayoutMode,
  TIZI_THEMES,
  fileToDataUrl,
  useCinnyNode,
} from './CinnyNodeContext';

export function CinnyExploreView() {
  const {
    rooms,
    discoverableSpaces,
    discoverableRooms,
    joinRequests,
    securityPolicy,
    currentUser,
    joinRoom,
    submitJoinRequest,
    setSelectedRoomId,
    setActiveTab,
    setIsCreateRoomOpen,
  } = useCinnyNode();
  const [searchQuery, setSearchQuery] = useState('');
  const [requestFeedback, setRequestFeedback] = useState('');

  const uid = currentUser?.userId || '';
  const isUserPending = currentUser?.approvalStatus === 'pending';

  const mergedDiscoverableRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const map = new Map<
      string,
      {
        roomId: string;
        name: string;
        alias: string;
        topic: string;
        category: string;
        memberCount: number;
        joinRule: 'public' | 'restricted' | 'invite';
        isMember: boolean;
        hasPendingRequest: boolean;
        avatarUrl?: string;
      }
    >();

    for (const r of rooms.filter((rm) => !rm.isDirect)) {
      map.set(r.roomId, {
        roomId: r.roomId,
        name: r.name,
        alias: r.alias,
        topic: r.topic,
        category: r.category,
        memberCount: r.memberIds.length,
        joinRule: r.joinRule || 'public',
        isMember: r.memberIds.includes(uid),
        hasPendingRequest: joinRequests.some(
          (jr) => jr.userId === uid && jr.targetId === r.roomId && jr.status === 'pending'
        ),
        avatarUrl: r.avatarUrl,
      });
    }

    for (const dr of discoverableRooms) {
      if (!map.has(dr.roomId)) {
        map.set(dr.roomId, {
          roomId: dr.roomId,
          name: dr.name,
          alias: dr.alias,
          topic: dr.topic,
          category: dr.category,
          memberCount: dr.memberCount,
          joinRule: dr.joinRule,
          isMember: Boolean(dr.isMember),
          hasPendingRequest: Boolean(dr.hasPendingRequest),
          avatarUrl: dr.avatarUrl,
        });
      }
    }

    return Array.from(map.values()).filter((r) =>
      q
        ? r.name.toLowerCase().includes(q) ||
          r.topic.toLowerCase().includes(q) ||
          r.alias.toLowerCase().includes(q)
        : true
    );
  }, [rooms, discoverableRooms, joinRequests, uid, searchQuery]);

  return (
    <Box
      grow="Yes"
      direction="Column"
      style={{
        minHeight: 0,
        height: '100%',
        backgroundColor: 'var(--tizi-bg-canvas)',
        color: 'var(--tizi-text-primary)',
      }}
    >
      {/* Bespoke Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          padding: '14px 24px',
          backgroundColor: 'var(--tizi-bg-header)',
          borderBottom: '1px solid var(--tizi-border-subtle)',
        }}
      >
        <Box alignItems="Center" gap="200">
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: '10px',
              backgroundColor: 'var(--tizi-accent-soft)',
              border: '1px solid var(--tizi-accent-border)',
              color: 'var(--tizi-accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon size="300" src={Icons.Explore} />
          </div>
          <Box direction="Column">
            <Text size="H5" style={{ fontWeight: 700, color: 'var(--tizi-text-primary)' }}>
              Explore &amp; Request Access
            </Text>
            <Text size="T200" style={{ color: 'var(--tizi-text-muted)', fontSize: '12px' }}>
              Discover workspaces and channels or request invite approval
            </Text>
          </Box>
        </Box>
        <button
          type="button"
          onClick={() => setIsCreateRoomOpen(true)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 16px',
            borderRadius: '10px',
            border: 'none',
            backgroundColor: 'var(--tizi-accent)',
            color: '#FFFFFF',
            fontWeight: 700,
            fontSize: '13px',
            cursor: 'pointer',
          }}
        >
          <Icon size="100" src={Icons.Plus} />
          <span>New Channel</span>
        </button>
      </div>

      <Box grow="Yes" direction="Column" style={{ minHeight: 0 }}>
        <Scroll variant="Surface" size="300" visibility="Hover" hideTrack>
          <div
            style={{
              maxWidth: 880,
              margin: '0 auto',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '24px',
            }}
          >
            {isUserPending && (
              <div
                style={{
                  padding: '16px 18px',
                  borderRadius: '14px',
                  border: '1px solid rgba(245, 158, 11, 0.45)',
                  backgroundColor: 'rgba(245, 158, 11, 0.1)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <Text size="H5" style={{ color: '#F59E0B', fontWeight: 700 }}>
                  Account Pending Administrator Approval
                </Text>
                <Text size="T200" style={{ color: 'var(--tizi-text-secondary)' }}>
                  Your account is isolated until the server administrator approves your join request
                  in the Security &amp; Join Gate panel.
                </Text>
              </div>
            )}

            {requestFeedback && (
              <div
                style={{
                  padding: '12px 16px',
                  borderRadius: '12px',
                  backgroundColor: 'rgba(16, 185, 129, 0.14)',
                  border: '1px solid rgba(16, 185, 129, 0.4)',
                  color: '#10B981',
                  fontSize: '13px',
                  fontWeight: 600,
                }}
              >
                {requestFeedback}
              </div>
            )}

            {discoverableSpaces.length > 0 && (
              <Box direction="Column" gap="200">
                <Text
                  size="L400"
                  style={{
                    color: 'var(--tizi-text-muted)',
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    fontWeight: 700,
                  }}
                >
                  Servers &amp; Workspaces ({discoverableSpaces.length})
                </Text>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
                    gap: '12px',
                  }}
                >
                  {discoverableSpaces.map((sp) => (
                    <div
                      key={sp.spaceId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '14px',
                        padding: '16px',
                        borderRadius: '14px',
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        border: '1px solid var(--tizi-border-subtle)',
                      }}
                    >
                      <Box alignItems="Center" gap="200" style={{ minWidth: 0 }}>
                        <div
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: '12px',
                            backgroundColor: 'var(--tizi-accent-soft)',
                            border: '1px solid var(--tizi-accent-border)',
                            color: 'var(--tizi-accent)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 800,
                            fontSize: '15px',
                            flexShrink: 0,
                          }}
                        >
                          {nameInitials(sp.name, 2)}
                        </div>
                        <Box direction="Column" style={{ minWidth: 0 }}>
                          <Box alignItems="Center" gap="100">
                            <Text size="T400" truncate style={{ fontWeight: 700 }}>
                              {sp.name}
                            </Text>
                            <Text
                              size="T200"
                              truncate
                              style={{ color: 'var(--tizi-text-muted)', fontSize: '12px' }}
                            >
                              {sp.alias}
                            </Text>
                          </Box>
                          <Text
                            size="T200"
                            truncate
                            style={{ color: 'var(--tizi-text-secondary)', fontSize: '12.5px' }}
                          >
                            {sp.topic || 'Workspace'} · {sp.memberCount} members
                          </Text>
                        </Box>
                      </Box>

                      {sp.isMember ? (
                        <span
                          style={{
                            padding: '6px 12px',
                            borderRadius: '8px',
                            backgroundColor: 'rgba(16, 185, 129, 0.14)',
                            border: '1px solid rgba(16, 185, 129, 0.35)',
                            color: '#10B981',
                            fontWeight: 700,
                            fontSize: '12px',
                            flexShrink: 0,
                          }}
                        >
                          Joined ✓
                        </span>
                      ) : sp.hasPendingRequest ? (
                        <span
                          style={{
                            padding: '6px 12px',
                            borderRadius: '8px',
                            backgroundColor: 'rgba(245, 158, 11, 0.14)',
                            border: '1px solid rgba(245, 158, 11, 0.35)',
                            color: '#F59E0B',
                            fontWeight: 700,
                            fontSize: '12px',
                            flexShrink: 0,
                          }}
                        >
                          Pending Admin Yes/No
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            await submitJoinRequest({
                              targetType: 'space',
                              targetId: sp.spaceId,
                              targetName: sp.name,
                              reason: `Requesting access to server ${sp.name}`,
                            });
                            setRequestFeedback(
                              `Sent join request for ${sp.name} to Administrator.`
                            );
                          }}
                          style={{
                            padding: '8px 14px',
                            borderRadius: '10px',
                            border: 'none',
                            backgroundColor: 'var(--tizi-accent)',
                            color: '#FFFFFF',
                            fontWeight: 700,
                            fontSize: '12.5px',
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        >
                          Request to Join
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </Box>
            )}

            <Box direction="Column" gap="200">
              <Box alignItems="Center" justifyContent="SpaceBetween" wrap="Wrap" gap="200">
                <Text
                  size="L400"
                  style={{
                    color: 'var(--tizi-text-muted)',
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    fontWeight: 700,
                  }}
                >
                  Directory Channels ({mergedDiscoverableRooms.length})
                </Text>
              </Box>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '0 14px',
                  height: 44,
                  borderRadius: '12px',
                  backgroundColor: 'var(--tizi-bg-elevated)',
                  border: '1px solid var(--tizi-border-subtle)',
                }}
              >
                <Icon size="100" src={Icons.Search} />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search channels by name, alias, or topic..."
                  aria-label="Search public rooms"
                  style={{
                    flex: 1,
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    color: 'var(--tizi-text-primary)',
                    fontSize: '14px',
                  }}
                />
              </div>
            </Box>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {mergedDiscoverableRooms.map((room) => {
                const requiresRequest =
                  !room.isMember &&
                  (Boolean(securityPolicy?.requireJoinApproval) ||
                    Boolean(securityPolicy?.strictRoomIsolation) ||
                    room.joinRule === 'restricted' ||
                    room.joinRule === 'invite');

                return (
                  <div
                    key={room.roomId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '16px',
                      padding: '14px 18px',
                      borderRadius: '14px',
                      backgroundColor: 'var(--tizi-bg-elevated)',
                      border: '1px solid var(--tizi-border-subtle)',
                    }}
                  >
                    <Box alignItems="Center" gap="200" style={{ minWidth: 0 }}>
                      <div
                        style={{
                          width: 42,
                          height: 42,
                          borderRadius: '12px',
                          overflow: 'hidden',
                          backgroundColor: 'var(--tizi-accent-soft)',
                          border: '1px solid var(--tizi-accent-border)',
                          color: 'var(--tizi-accent)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                          fontSize: '15px',
                          flexShrink: 0,
                        }}
                      >
                        {room.avatarUrl ? (
                          <img
                            src={room.avatarUrl}
                            alt={room.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        ) : (
                          <span>#{nameInitials(room.name, 1)}</span>
                        )}
                      </div>

                      <Box direction="Column" style={{ minWidth: 0 }}>
                        <Box alignItems="Center" gap="100" wrap="Wrap">
                          <Text size="T400" style={{ fontWeight: 700 }}>
                            #{room.name}
                          </Text>
                          <Text
                            size="T200"
                            style={{ color: 'var(--tizi-text-muted)', fontSize: '12px' }}
                          >
                            {room.alias}
                          </Text>
                          <span
                            style={{
                              padding: '2px 7px',
                              borderRadius: '6px',
                              backgroundColor: 'var(--tizi-bg-sidebar)',
                              border: '1px solid var(--tizi-border-subtle)',
                              color: 'var(--tizi-text-muted)',
                              fontSize: '11px',
                              fontWeight: 600,
                            }}
                          >
                            {room.category}
                          </span>
                        </Box>
                        <Text
                          size="T200"
                          truncate
                          style={{ color: 'var(--tizi-text-secondary)', fontSize: '12.5px' }}
                        >
                          {room.topic || 'General channel'} · {room.memberCount} members
                        </Text>
                      </Box>
                    </Box>

                    {room.isMember ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRoomId(room.roomId);
                          setActiveTab('home');
                        }}
                        style={{
                          padding: '8px 16px',
                          borderRadius: '10px',
                          border: '1px solid var(--tizi-border-strong)',
                          backgroundColor: 'var(--tizi-bg-sidebar)',
                          color: 'var(--tizi-text-primary)',
                          fontWeight: 700,
                          fontSize: '12.5px',
                          cursor: 'pointer',
                          flexShrink: 0,
                        }}
                      >
                        Open
                      </button>
                    ) : room.hasPendingRequest ? (
                      <span
                        style={{
                          padding: '6px 12px',
                          borderRadius: '8px',
                          backgroundColor: 'rgba(245, 158, 11, 0.14)',
                          border: '1px solid rgba(245, 158, 11, 0.35)',
                          color: '#F59E0B',
                          fontWeight: 700,
                          fontSize: '12px',
                          flexShrink: 0,
                        }}
                      >
                        Requested (Pending)
                      </span>
                    ) : requiresRequest ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await submitJoinRequest({
                            targetType: 'room',
                            targetId: room.roomId,
                            targetName: `#${room.name}`,
                            reason: `Requesting access to #${room.name}`,
                          });
                          setRequestFeedback(
                            `Sent join request for #${room.name}. Waiting for Admin Yes/No.`
                          );
                        }}
                        style={{
                          padding: '8px 14px',
                          borderRadius: '10px',
                          border: 'none',
                          backgroundColor: 'var(--tizi-accent)',
                          color: '#FFFFFF',
                          fontWeight: 700,
                          fontSize: '12.5px',
                          cursor: 'pointer',
                          flexShrink: 0,
                        }}
                      >
                        Request to Join
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => joinRoom(room.roomId)}
                        style={{
                          padding: '8px 16px',
                          borderRadius: '10px',
                          border: 'none',
                          backgroundColor: 'var(--tizi-accent)',
                          color: '#FFFFFF',
                          fontWeight: 700,
                          fontSize: '12.5px',
                          cursor: 'pointer',
                          flexShrink: 0,
                        }}
                      >
                        Join
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </Scroll>
      </Box>
    </Box>
  );
}

export function CinnyInboxView() {
  const {
    users,
    rooms,
    currentUser,
    eventsByRoom,
    decryptedMap,
    verificationLogs,
    setVerifyingUser,
    setSelectedRoomId,
    setActiveTab,
    toggleBookmarkEvent,
  } = useCinnyNode();
  const unverifiedList = users.filter((u) => !u.verified);

  const bookmarkedEvents = useMemo(() => {
    if (!currentUser) return [];
    const list: Array<{
      ev: (typeof eventsByRoom)[string][number];
      roomName: string;
      text: string;
    }> = [];
    for (const [rId, evs] of Object.entries(eventsByRoom)) {
      const rm = rooms.find((r) => r.roomId === rId);
      for (const ev of evs) {
        if ((ev.bookmarkedBy || []).includes(currentUser.userId)) {
          list.push({
            ev,
            roomName: rm?.name || rId,
            text: decryptedMap[ev.eventId]?.plaintext || ev.plaintextFallback || '',
          });
        }
      }
    }
    return list.sort((a, b) => b.ev.timestamp - a.ev.timestamp);
  }, [currentUser, eventsByRoom, rooms, decryptedMap]);

  return (
    <Box
      grow="Yes"
      direction="Column"
      style={{
        minHeight: 0,
        height: '100%',
        backgroundColor: 'var(--tizi-bg-canvas)',
        color: 'var(--tizi-text-primary)',
      }}
    >
      {/* Bespoke Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          padding: '14px 24px',
          backgroundColor: 'var(--tizi-bg-header)',
          borderBottom: '1px solid var(--tizi-border-subtle)',
        }}
      >
        <Box alignItems="Center" gap="200">
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: '10px',
              backgroundColor: 'var(--tizi-accent-soft)',
              border: '1px solid var(--tizi-accent-border)',
              color: 'var(--tizi-accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon size="300" src={Icons.Inbox} />
          </div>
          <Box direction="Column">
            <Text size="H5" style={{ fontWeight: 700 }}>
              Saved Messages &amp; Security Inbox
            </Text>
            <Text size="T200" style={{ color: 'var(--tizi-text-muted)', fontSize: '12px' }}>
              Bookmarked dispatches, peer device verifications, and cryptographic audit trail
            </Text>
          </Box>
        </Box>
      </div>

      <Box grow="Yes" direction="Column" style={{ minHeight: 0 }}>
        <Scroll variant="Surface" size="300" visibility="Hover" hideTrack>
          <div
            style={{
              maxWidth: 880,
              margin: '0 auto',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '28px',
            }}
          >
            {/* Saved / Bookmarked Messages */}
            <Box direction="Column" gap="200">
              <Text
                size="L400"
                style={{
                  color: 'var(--tizi-text-muted)',
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  fontWeight: 700,
                }}
              >
                Saved Bookmarks ({bookmarkedEvents.length})
              </Text>
              {bookmarkedEvents.length === 0 ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '14px',
                    padding: '18px',
                    borderRadius: '14px',
                    backgroundColor: 'var(--tizi-bg-elevated)',
                    border: '1px solid var(--tizi-border-subtle)',
                  }}
                >
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: '10px',
                      backgroundColor: 'var(--tizi-accent-soft)',
                      color: 'var(--tizi-accent)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Icon size="300" src={Icons.Bookmark} />
                  </div>
                  <Box direction="Column">
                    <Text size="T300" style={{ fontWeight: 700 }}>
                      No Saved Messages Yet
                    </Text>
                    <Text size="T200" style={{ color: 'var(--tizi-text-secondary)' }}>
                      Bookmark any message from its hover actions or right-click menu to keep it
                      here.
                    </Text>
                  </Box>
                </div>
              ) : (
                bookmarkedEvents.map(({ ev, roomName, text }) => {
                  const sender = users.find((u) => u.userId === ev.senderId);
                  return (
                    <div
                      key={ev.eventId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '16px',
                        padding: '14px 18px',
                        borderRadius: '14px',
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        border: '1px solid var(--tizi-border-subtle)',
                      }}
                    >
                      <Box alignItems="Center" gap="200" style={{ minWidth: 0 }}>
                        <div
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: '10px',
                            backgroundColor: 'var(--tizi-accent-soft)',
                            color: 'var(--tizi-accent)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <Icon size="200" src={Icons.Bookmark} filled />
                        </div>
                        <Box direction="Column" style={{ minWidth: 0 }}>
                          <Box alignItems="Center" gap="100" wrap="Wrap">
                            <Text size="T300" style={{ fontWeight: 700 }}>
                              {sender?.displayName || ev.senderId}
                            </Text>
                            <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                              in #{roomName} · {timeHourMinute(ev.timestamp, true)}
                            </Text>
                          </Box>
                          <Text
                            size="T200"
                            style={{ color: 'var(--tizi-text-secondary)', marginTop: 2 }}
                          >
                            {text}
                          </Text>
                        </Box>
                      </Box>
                      <Box gap="100" alignItems="Center" shrink="No">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRoomId(ev.roomId);
                            setActiveTab('home');
                          }}
                          style={{
                            padding: '7px 14px',
                            borderRadius: '8px',
                            border: '1px solid var(--tizi-border-strong)',
                            backgroundColor: 'var(--tizi-bg-sidebar)',
                            color: 'var(--tizi-text-primary)',
                            fontWeight: 700,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          Open
                        </button>
                        <IconButton
                          size="300"
                          variant="Surface"
                          radii="300"
                          aria-label="Remove Bookmark"
                          onClick={() => toggleBookmarkEvent(ev.roomId, ev.eventId)}
                        >
                          <Icon size="50" src={Icons.Cross} />
                        </IconButton>
                      </Box>
                    </div>
                  );
                })
              )}
            </Box>

            {/* Pending Device Verifications */}
            <Box direction="Column" gap="200">
              <Text
                size="L400"
                style={{
                  color: 'var(--tizi-text-muted)',
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  fontWeight: 700,
                }}
              >
                Pending Device Verifications ({unverifiedList.length})
              </Text>
              {unverifiedList.length === 0 ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '14px',
                    padding: '18px',
                    borderRadius: '14px',
                    backgroundColor: 'var(--tizi-bg-elevated)',
                    border: '1px solid var(--tizi-border-subtle)',
                  }}
                >
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: '10px',
                      backgroundColor: 'rgba(16, 185, 129, 0.14)',
                      color: '#10B981',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Icon size="300" src={Icons.CheckTwice} />
                  </div>
                  <Box direction="Column">
                    <Text size="T300" style={{ fontWeight: 700 }}>
                      All Peer Devices Verified
                    </Text>
                    <Text size="T200" style={{ color: 'var(--tizi-text-secondary)' }}>
                      All active peer devices in your workspaces have been cryptographically
                      verified.
                    </Text>
                  </Box>
                </div>
              ) : (
                unverifiedList.map((u) => (
                  <div
                    key={u.userId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '16px',
                      padding: '14px 18px',
                      borderRadius: '14px',
                      backgroundColor: 'var(--tizi-bg-elevated)',
                      border: '1px solid var(--tizi-border-subtle)',
                    }}
                  >
                    <Box alignItems="Center" gap="200" style={{ minWidth: 0 }}>
                      <div
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: '50%',
                          overflow: 'hidden',
                          backgroundColor: u.avatarColor,
                          color: '#FFFFFF',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          flexShrink: 0,
                        }}
                      >
                        {u.avatarUrl ? (
                          <img
                            src={u.avatarUrl}
                            alt={u.displayName}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        ) : (
                          <span>{nameInitials(u.displayName, 2)}</span>
                        )}
                      </div>
                      <Box direction="Column" style={{ minWidth: 0 }}>
                        <Text size="T300" truncate style={{ fontWeight: 700 }}>
                          {u.displayName} ({u.deviceId})
                        </Text>
                        <Text
                          size="T200"
                          truncate
                          style={{
                            color: 'var(--tizi-text-muted)',
                            fontFamily: 'monospace',
                            fontSize: '12px',
                          }}
                        >
                          Fingerprint: {u.fingerprint}
                        </Text>
                      </Box>
                    </Box>

                    <button
                      type="button"
                      onClick={() => setVerifyingUser(u)}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '10px',
                        border: '1px solid rgba(245, 158, 11, 0.45)',
                        backgroundColor: 'rgba(245, 158, 11, 0.14)',
                        color: '#F59E0B',
                        fontWeight: 700,
                        fontSize: '12.5px',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      Verify Device
                    </button>
                  </div>
                ))
              )}
            </Box>

            {/* Security Log */}
            <Box direction="Column" gap="200">
              <Text
                size="L400"
                style={{
                  color: 'var(--tizi-text-muted)',
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  fontWeight: 700,
                }}
              >
                Cryptographic Security Log ({verificationLogs.length})
              </Text>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {verificationLogs.map((log) => (
                  <div
                    key={log.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '14px',
                      padding: '12px 16px',
                      borderRadius: '12px',
                      backgroundColor: 'var(--tizi-bg-elevated)',
                      border: '1px solid var(--tizi-border-subtle)',
                    }}
                  >
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: '10px',
                        backgroundColor:
                          log.status === 'verified'
                            ? 'rgba(16, 185, 129, 0.14)'
                            : 'var(--tizi-accent-soft)',
                        color: log.status === 'verified' ? '#10B981' : 'var(--tizi-accent)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Icon
                        size="200"
                        src={log.status === 'verified' ? Icons.ShieldUser : Icons.ShieldLock}
                      />
                    </div>
                    <Box direction="Column" style={{ minWidth: 0 }}>
                      <Text size="T300" style={{ fontWeight: 700 }}>
                        {log.details}
                      </Text>
                      <Text size="T200" style={{ color: 'var(--tizi-text-muted)', fontSize: '12px' }}>
                        Device: {log.peerDeviceId} · {timeDayMonthYear(log.timestamp)}{' '}
                        {timeHourMinute(log.timestamp, true)}
                      </Text>
                    </Box>
                  </div>
                ))}
              </div>
            </Box>
          </div>
        </Scroll>
      </Box>
    </Box>
  );
}

export function CinnySearchView() {
  const { rooms, eventsByRoom, decryptedMap, users, setSelectedRoomId, setActiveTab } =
    useCinnyNode();
  const [query, setQuery] = useState('');

  const userMap = useMemo(() => new Map(users.map((u) => [u.userId, u])), [users]);
  const roomMap = useMemo(() => new Map(rooms.map((r) => [r.roomId, r])), [rooms]);

  const matchingEvents = useMemo(() => {
    const q = query.trim().toLowerCase();
    const results = [];
    for (const [rId, evList] of Object.entries(eventsByRoom)) {
      for (const ev of evList) {
        const dec = decryptedMap[ev.eventId];
        const text = dec?.plaintext || ev.plaintextFallback || '';
        if (!q || text.toLowerCase().includes(q)) {
          results.push({ ev, text, room: roomMap.get(rId) });
        }
      }
    }
    return results.sort((a, b) => b.ev.timestamp - a.ev.timestamp);
  }, [eventsByRoom, decryptedMap, query, roomMap]);

  return (
    <Box
      grow="Yes"
      direction="Column"
      style={{
        minHeight: 0,
        height: '100%',
        backgroundColor: 'var(--tizi-bg-canvas)',
        color: 'var(--tizi-text-primary)',
      }}
    >
      {/* Bespoke Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          padding: '14px 24px',
          backgroundColor: 'var(--tizi-bg-header)',
          borderBottom: '1px solid var(--tizi-border-subtle)',
        }}
      >
        <Box alignItems="Center" gap="200">
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: '10px',
              backgroundColor: 'var(--tizi-accent-soft)',
              border: '1px solid var(--tizi-accent-border)',
              color: 'var(--tizi-accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon size="300" src={Icons.Search} />
          </div>
          <Box direction="Column">
            <Text size="H5" style={{ fontWeight: 700 }}>
              Search Encrypted Timeline
            </Text>
            <Text size="T200" style={{ color: 'var(--tizi-text-muted)', fontSize: '12px' }}>
              Instant client-side search across decrypted room messages
            </Text>
          </Box>
        </Box>
      </div>

      <Box grow="Yes" direction="Column" style={{ minHeight: 0 }}>
        <Scroll variant="Surface" size="300" visibility="Hover" hideTrack>
          <div
            style={{
              maxWidth: 880,
              margin: '0 auto',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '20px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '0 14px',
                height: 46,
                borderRadius: '12px',
                backgroundColor: 'var(--tizi-bg-elevated)',
                border: '1px solid var(--tizi-border-strong)',
              }}
            >
              <Icon size="100" src={Icons.Search} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type keyword to search messages..."
                aria-label="Search messages"
                style={{
                  flex: 1,
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--tizi-text-primary)',
                  fontSize: '14px',
                }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {matchingEvents.map(({ ev, text, room }) => {
                const sender = userMap.get(ev.senderId);
                return (
                  <div
                    key={ev.eventId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '16px',
                      padding: '14px 18px',
                      borderRadius: '14px',
                      backgroundColor: 'var(--tizi-bg-elevated)',
                      border: '1px solid var(--tizi-border-subtle)',
                    }}
                  >
                    <Box alignItems="Center" gap="200" style={{ minWidth: 0 }}>
                      <div
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: '50%',
                          backgroundColor: sender?.avatarColor || 'var(--tizi-accent)',
                          color: '#FFFFFF',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: '13px',
                          flexShrink: 0,
                        }}
                      >
                        {nameInitials(sender?.displayName || ev.senderId, 2)}
                      </div>
                      <Box direction="Column" style={{ minWidth: 0 }}>
                        <Box alignItems="Center" gap="100" wrap="Wrap">
                          <Text size="T300" style={{ fontWeight: 700 }}>
                            {sender?.displayName || ev.senderId}
                          </Text>
                          <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                            in #{room?.name || ev.roomId} · {timeHourMinute(ev.timestamp, true)}
                          </Text>
                        </Box>
                        <Text
                          size="T200"
                          style={{ color: 'var(--tizi-text-secondary)', marginTop: 2 }}
                        >
                          {text}
                        </Text>
                      </Box>
                    </Box>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRoomId(ev.roomId);
                        setActiveTab('home');
                      }}
                      style={{
                        padding: '8px 16px',
                        borderRadius: '10px',
                        border: '1px solid var(--tizi-border-strong)',
                        backgroundColor: 'var(--tizi-bg-sidebar)',
                        color: 'var(--tizi-text-primary)',
                        fontWeight: 700,
                        fontSize: '12.5px',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      Jump
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </Scroll>
      </Box>
    </Box>
  );
}

export function CinnyGlobalModals() {
  const {
    rooms,
    spaces,
    selectedRoomId,
    selectedSpaceId,
    currentUser,
    savedAccounts,
    decryptedMap,
    inspectedEvent,
    setInspectedEvent,
    forwardingEvent,
    setForwardingEvent,
    forwardMessageToRoom,
    verifyingUser,
    setVerifyingUser,
    viewingProfileUser,
    setViewingProfileUser,
    verifyUserDevice,
    isSettingsOpen,
    setIsSettingsOpen,
    isCreateRoomOpen,
    setIsCreateRoomOpen,
    isCreateSpaceOpen,
    setIsCreateSpaceOpen,
    isRoomSettingsOpen,
    setIsRoomSettingsOpen,
    isSpaceSettingsOpen,
    setIsSpaceSettingsOpen,
    isAccountSwitcherOpen,
    setIsAccountSwitcherOpen,
    isSessionSecurityOpen,
    setIsSessionSecurityOpen,
    isQuickSwitcherOpen,
    setIsQuickSwitcherOpen,
    setSelectedRoomId,
    setSelectedSpaceId,
    setActiveTab,
    themeId,
    setThemeId,
    messageLayout,
    setMessageLayout,
    chatFontScale,
    setChatFontScale,
    messageSpacing,
    setMessageSpacing,
    reducedMotion,
    setReducedMotion,
    highContrast,
    setHighContrast,
    accentColor,
    setAccentColor,
    noiseSuppression,
    setNoiseSuppression,
    echoCancellation,
    setEchoCancellation,
    inputVolume = 100,
    setInputVolume,
    outputVolume = 100,
    setOutputVolume,
    leftPanelWidth,
    setLeftPanelWidth,
    rightDrawerWidth,
    setRightDrawerWidth,
    rotateRoomRatchet,
    createRoom,
    updateRoomSettings,
    deleteRoomById,
    createSpace,
    updateSpaceSettings,
    deleteSpaceById,
    reorderRoomsAndCategories,
    startDirectMessage,
    updateCurrentUserProfile,
    registerAccount,
    loginAccount,
    switchAccount,
    removeSavedAccount,
    logoutAccount,
    securityPolicy,
    deviceKeyBundle,
    rotateDeviceEcdhKeys,
    roles,
  } = useCinnyNode();

  const [sasEmojis, setSasEmojis] = useState<SasEmojiItem[]>([]);
  const [forwardFilter, setForwardFilter] = useState('');
  const [quickSwitchQuery, setQuickSwitchQuery] = useState('');
  const [profileModalTab, setProfileModalTab] = useState<'about' | 'mutual' | 'security'>('about');
  const [profileModalNote, setProfileModalNote] = useState('');
  const [copiedProfileField, setCopiedProfileField] = useState<string | null>(null);
  const [settingsTab, setSettingsTab] = useState<
    'my-account' | 'profile' | 'appearance' | 'voice' | 'keybinds' | 'security'
  >('my-account');
  const [revealAccountEmail, setRevealAccountEmail] = useState(false);
  const [showRecoveryCodes, setShowRecoveryCodes] = useState(false);
  const [isTestingMic, setIsTestingMic] = useState(false);
  const [micTestLevel, setMicTestLevel] = useState(0);
  const [micHardwareStatus, setMicHardwareStatus] = useState<
    'idle' | 'live' | 'no-hardware' | 'permission-denied'
  >('idle');
  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputDevices, setAudioOutputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedInputDeviceId, setSelectedInputDeviceId] = useState<string>('default');
  const [selectedOutputDeviceId, setSelectedOutputDeviceId] = useState<string>('default');
  const [sampleAudioUrl, setSampleAudioUrl] = useState<string | null>(null);
  const [isRecordingSample, setIsRecordingSample] = useState(false);

  // Create Room state
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomTopic, setNewRoomTopic] = useState('');
  const [newRoomCategory, setNewRoomCategory] = useState('Text Channels');
  const [newRoomLevel, setNewRoomLevel] = useState('1');
  const [newRoomJoinRule, setNewRoomJoinRule] = useState<'public' | 'restricted' | 'invite'>(
    'public'
  );
  const [isAddingCustomCategory, setIsAddingCustomCategory] = useState(false);
  const [customCategoryDraft, setCustomCategoryDraft] = useState('');
  const [customCategoryList, setCustomCategoryList] = useState<string[]>([]);
  const [newRoomAvatarUrl, setNewRoomAvatarUrl] = useState('');
  const [newRoomBannerUrl, setNewRoomBannerUrl] = useState('');
  const [newRoomBanner, setNewRoomBanner] = useState('');
  const [newRoomError, setNewRoomError] = useState('');

  // Create Space state
  const [newSpaceName, setNewSpaceName] = useState('');
  const [newSpaceTopic, setNewSpaceTopic] = useState('');
  const [newSpaceAvatarText, setNewSpaceAvatarText] = useState('');
  const [newSpaceAvatarUrl, setNewSpaceAvatarUrl] = useState('');
  const [newSpaceBannerUrl, setNewSpaceBannerUrl] = useState('');
  const [newSpaceBanner, setNewSpaceBanner] = useState('');

  // Room Settings state
  const [editRoomName, setEditRoomName] = useState('');
  const [editRoomTopic, setEditRoomTopic] = useState('');
  const [editRoomCategory, setEditRoomCategory] = useState('');
  const [editRoomMinPl, setEditRoomMinPl] = useState('0');
  const [editRoomAvatarUrl, setEditRoomAvatarUrl] = useState('');
  const [editRoomBannerUrl, setEditRoomBannerUrl] = useState('');
  const [editRoomBannerGradient, setEditRoomBannerGradient] = useState('');

  // Space Settings state
  const [editSpaceName, setEditSpaceName] = useState('');
  const [editSpaceTopic, setEditSpaceTopic] = useState('');
  const [editSpaceAvatarText, setEditSpaceAvatarText] = useState('');
  const [editSpaceAvatarUrl, setEditSpaceAvatarUrl] = useState('');
  const [editSpaceBannerUrl, setEditSpaceBannerUrl] = useState('');
  const [editSpaceBannerGradient, setEditSpaceBannerGradient] = useState('');

  // Profile Settings state
  const [profileName, setProfileName] = useState('');
  const [profilePronouns, setProfilePronouns] = useState('');
  const [profileStatusEmoji, setProfileStatusEmoji] = useState('');
  const [profileStatusText, setProfileStatusText] = useState('');
  const [profilePresence, setProfilePresence] = useState<UserProfile['presence']>('online');
  const [profileBio, setProfileBio] = useState('');
  const [profileAvatarUrl, setProfileAvatarUrl] = useState('');
  const [profileBannerUrl, setProfileBannerUrl] = useState('');
  const [profileBannerGradient, setProfileBannerGradient] = useState('');
  const [profileSavedNotice, setProfileSavedNotice] = useState(false);

  // Account Switcher Quick Register / Login
  const [accUsername, setAccUsername] = useState('');
  const [accDisplayName, setAccDisplayName] = useState('');
  const [accPassword, setAccPassword] = useState('');
  const [accRegKey, setAccRegKey] = useState('');
  const [accMode, setAccMode] = useState<'register' | 'login'>('register');
  const [accError, setAccError] = useState('');

  // File Input Refs for Upload Buttons
  const createRoomIconRef = useRef<HTMLInputElement | null>(null);
  const createRoomBannerRef = useRef<HTMLInputElement | null>(null);
  const createSpaceIconRef = useRef<HTMLInputElement | null>(null);
  const createSpaceBannerRef = useRef<HTMLInputElement | null>(null);
  const editRoomIconRef = useRef<HTMLInputElement | null>(null);
  const editRoomBannerRef = useRef<HTMLInputElement | null>(null);
  const editSpaceIconRef = useRef<HTMLInputElement | null>(null);
  const editSpaceBannerRef = useRef<HTMLInputElement | null>(null);
  const profileAvatarRef = useRef<HTMLInputElement | null>(null);
  const profileBannerRef = useRef<HTMLInputElement | null>(null);

  const currentRoom = useMemo(
    () => rooms.find((r) => r.roomId === selectedRoomId) || rooms[0],
    [rooms, selectedRoomId]
  );

  const currentSpace = useMemo(
    () => spaces.find((s) => s.spaceId === selectedSpaceId) || spaces[0],
    [spaces, selectedSpaceId]
  );

  useEffect(() => {
    if (currentUser) {
      setProfileName(currentUser.displayName);
      setProfilePronouns(currentUser.pronouns || '');
      setProfileStatusEmoji(currentUser.statusEmoji || '');
      setProfileStatusText(currentUser.statusText);
      setProfilePresence(currentUser.presence || 'online');
      setProfileBio(currentUser.bio || '');
      setProfileAvatarUrl(currentUser.avatarUrl || '');
      setProfileBannerUrl(currentUser.bannerUrl || '');
      setProfileBannerGradient(currentUser.bannerGradient || '');
    }
  }, [currentUser]);

  useEffect(() => {
    if (viewingProfileUser) {
      setProfileModalTab('about');
      try {
        const saved = localStorage.getItem(`tizi_user_note_${viewingProfileUser.userId}`) || '';
        setProfileModalNote(saved);
      } catch {
        setProfileModalNote('');
      }
    }
  }, [viewingProfileUser]);

  // Enumerate real hardware audio input/output devices when Voice tab or Settings opens
  useEffect(() => {
    if (!isSettingsOpen) return;
    let mounted = true;
    const loadDevices = async () => {
      try {
        if (navigator.mediaDevices?.enumerateDevices) {
          const list = await navigator.mediaDevices.enumerateDevices();
          if (!mounted) return;
          setAudioInputDevices(list.filter((d) => d.kind === 'audioinput'));
          setAudioOutputDevices(list.filter((d) => d.kind === 'audiooutput'));
        }
      } catch {
        // Ignore if enumerateDevices is restricted
      }
    };
    loadDevices();
    return () => {
      mounted = false;
    };
  }, [isSettingsOpen, settingsTab]);

  // Real WebAudio + getUserMedia Microphone Level Meter (zero fake Math.sin)
  useEffect(() => {
    if (!isTestingMic || !isSettingsOpen) {
      setMicTestLevel(0);
      if (!isTestingMic) setMicHardwareStatus('idle');
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const startRealMicTest = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setMicHardwareStatus('no-hardware');
          setMicTestLevel(0);
          return;
        }
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId:
              selectedInputDeviceId && selectedInputDeviceId !== 'default'
                ? { exact: selectedInputDeviceId }
                : undefined,
            echoCancellation,
            noiseSuppression,
            autoGainControl: true,
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        setMicHardwareStatus('live');
        if (navigator.mediaDevices?.enumerateDevices) {
          navigator.mediaDevices
            .enumerateDevices()
            .then((list) => {
              if (!cancelled) {
                setAudioInputDevices(list.filter((d) => d.kind === 'audioinput'));
                setAudioOutputDevices(list.filter((d) => d.kind === 'audiooutput'));
              }
            })
            .catch(() => {});
        }
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }
        const source = audioCtx.createMediaStreamSource(stream);
        const gainNode = audioCtx.createGain();
        gainNode.gain.value = Math.max(0.1, inputVolume / 100);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.65;
        source.connect(gainNode);
        gainNode.connect(analyser);

        const freqData = new Uint8Array(analyser.frequencyBinCount);
        intervalId = setInterval(() => {
          analyser.getByteFrequencyData(freqData);
          const avg = freqData.reduce((a, b) => a + b, 0) / freqData.length;
          const scaled = Math.min(100, Math.round((avg / 128) * 100));
          setMicTestLevel(scaled);
        }, 85);
      } catch (err) {
        if (!cancelled) {
          const isDenied =
            err instanceof DOMException &&
            (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
          setMicHardwareStatus(isDenied ? 'permission-denied' : 'no-hardware');
          setMicTestLevel(0);
        }
      }
    };

    startRealMicTest();

    return () => {
      cancelled = true;
      if (intervalId) clearInterval(intervalId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      if (audioCtx) audioCtx.close().catch(() => {});
    };
  }, [
    isTestingMic,
    isSettingsOpen,
    selectedInputDeviceId,
    echoCancellation,
    noiseSuppression,
    inputVolume,
  ]);

  const recordThreeSecondSample = async () => {
    if (isRecordingSample) return;
    setIsRecordingSample(true);
    setSampleAudioUrl(null);
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId:
              selectedInputDeviceId && selectedInputDeviceId !== 'default'
                ? { exact: selectedInputDeviceId }
                : undefined,
            echoCancellation,
            noiseSuppression,
          },
        });
        setMicHardwareStatus('live');
        const chunks: Blob[] = [];
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
        };
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          if (chunks.length > 0) {
            const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
            const url = URL.createObjectURL(blob);
            setSampleAudioUrl(url);
          }
          setIsRecordingSample(false);
        };
        recorder.start();
        setTimeout(() => {
          if (recorder.state !== 'inactive') recorder.stop();
        }, 3000);
        return;
      }
    } catch {
      setMicHardwareStatus('no-hardware');
    }
    setIsRecordingSample(false);
  };

  useEffect(() => {
    if (currentRoom) {
      setEditRoomName(currentRoom.name);
      setEditRoomTopic(currentRoom.topic);
      setEditRoomCategory(currentRoom.category);
      setEditRoomMinPl(String(currentRoom.minSendPowerLevel || 0));
      setEditRoomAvatarUrl(currentRoom.avatarUrl || '');
      setEditRoomBannerUrl(currentRoom.bannerUrl || '');
      setEditRoomBannerGradient(currentRoom.bannerGradient || '');
    }
  }, [currentRoom, isRoomSettingsOpen]);

  useEffect(() => {
    if (currentSpace) {
      setEditSpaceName(currentSpace.name);
      setEditSpaceTopic(currentSpace.topic);
      setEditSpaceAvatarText(currentSpace.avatarText);
      setEditSpaceAvatarUrl(currentSpace.avatarUrl || '');
      setEditSpaceBannerUrl(currentSpace.bannerUrl || '');
      setEditSpaceBannerGradient(currentSpace.bannerGradient || '');
    }
  }, [currentSpace, isSpaceSettingsOpen]);

  useEffect(() => {
    if (verifyingUser && currentUser) {
      computeSasEmojis(currentUser.fingerprint, verifyingUser.fingerprint).then(setSasEmojis);
    }
  }, [verifyingUser, currentUser]);

  const availableCategories = useMemo(() => {
    const base = ['Text Channels', 'General', 'Projects', 'Voice & Media'];
    const fromRooms = rooms
      .filter((r) => !r.isDirect && r.category)
      .map((r) => r.category);
    const fromSpace = currentSpace?.customCategories || [];
    return Array.from(new Set([...base, ...fromSpace, ...fromRooms, ...customCategoryList]));
  }, [rooms, currentSpace, customCategoryList]);

  const handleAddCustomCategory = async () => {
    const trimmed = customCategoryDraft.trim();
    if (!trimmed) return;
    setCustomCategoryList((prev) => Array.from(new Set([...prev, trimmed])));
    setNewRoomCategory(trimmed);
    setCustomCategoryDraft('');
    setIsAddingCustomCategory(false);
    if (currentSpace) {
      await reorderRoomsAndCategories({
        spaceId: currentSpace.spaceId,
        customCategories: [trimmed],
      });
    }
  };

  const handleCreateRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) {
      setNewRoomError('Please enter a channel name');
      return;
    }
    setNewRoomError('');
    const resolvedCategory = customCategoryDraft.trim() || newRoomCategory;
    await createRoom({
      name: newRoomName.trim(),
      topic: newRoomTopic.trim(),
      category: resolvedCategory,
      spaceId: currentSpace?.spaceId,
      joinRule: newRoomJoinRule,
      sortOrder: Math.max(1, Number(newRoomLevel) || 1),
      avatarUrl: newRoomAvatarUrl || undefined,
      bannerUrl: newRoomBannerUrl || undefined,
      bannerGradient: newRoomBanner || undefined,
    });
    setNewRoomName('');
    setNewRoomTopic('');
    setNewRoomAvatarUrl('');
    setNewRoomBannerUrl('');
    setNewRoomBanner('');
    setCustomCategoryDraft('');
    setIsAddingCustomCategory(false);
    setIsCreateRoomOpen(false);
  };

  const handleCreateSpaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSpaceName.trim()) return;
    await createSpace({
      name: newSpaceName.trim(),
      topic: newSpaceTopic.trim(),
      avatarText: newSpaceAvatarText.trim() || newSpaceName.trim().slice(0, 2).toUpperCase(),
      avatarUrl: newSpaceAvatarUrl || undefined,
      bannerUrl: newSpaceBannerUrl || undefined,
      bannerGradient: newSpaceBanner || undefined,
    });
    setNewSpaceName('');
    setNewSpaceTopic('');
    setNewSpaceAvatarText('');
    setNewSpaceAvatarUrl('');
    setNewSpaceBannerUrl('');
    setNewSpaceBanner('');
    setIsCreateSpaceOpen(false);
  };

  const handleSaveRoomSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentRoom) return;
    await updateRoomSettings(currentRoom.roomId, {
      name: editRoomName.trim() || currentRoom.name,
      topic: editRoomTopic.trim(),
      category: editRoomCategory.trim() || 'Text Channels',
      minSendPowerLevel: Number(editRoomMinPl) || 0,
      avatarUrl: editRoomAvatarUrl.trim() || '',
      bannerUrl: editRoomBannerUrl.trim() || '',
      bannerGradient: editRoomBannerGradient,
    });
    setIsRoomSettingsOpen(false);
  };

  const handleSaveSpaceSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSpace) return;
    await updateSpaceSettings(currentSpace.spaceId, {
      name: editSpaceName.trim() || currentSpace.name,
      topic: editSpaceTopic.trim(),
      avatarText: editSpaceAvatarText.trim().slice(0, 2).toUpperCase() || currentSpace.avatarText,
      avatarUrl: editSpaceAvatarUrl.trim() || '',
      bannerUrl: editSpaceBannerUrl.trim() || '',
      bannerGradient: editSpaceBannerGradient,
    });
    setIsSpaceSettingsOpen(false);
  };

  const handleQuickAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccError('');
    try {
      if (accMode === 'register') {
        await registerAccount({
          username: accUsername.trim(),
          displayName: accDisplayName.trim() || accUsername.trim(),
          password: accPassword,
          registrationKey: accRegKey.trim() || undefined,
        });
      } else {
        await loginAccount({
          username: accUsername.trim(),
          password: accPassword,
        });
      }
      setAccUsername('');
      setAccDisplayName('');
      setAccPassword('');
      setAccRegKey('');
      setIsAccountSwitcherOpen(false);
    } catch (err) {
      setAccError(err instanceof Error ? err.message : 'Account action failed');
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsQuickSwitcherOpen(true);
        return;
      }
      if (e.key === 'Escape') {
        setInspectedEvent(null);
        setForwardingEvent(null);
        setVerifyingUser(null);
        setIsSessionSecurityOpen(false);
        setIsCreateRoomOpen(false);
        setIsCreateSpaceOpen(false);
        setIsRoomSettingsOpen(false);
        setIsSpaceSettingsOpen(false);
        setViewingProfileUser(null);
        setIsAccountSwitcherOpen(false);
        setIsSettingsOpen(false);
        setIsQuickSwitcherOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    setInspectedEvent,
    setVerifyingUser,
    setIsSessionSecurityOpen,
    setIsCreateRoomOpen,
    setIsCreateSpaceOpen,
    setIsRoomSettingsOpen,
    setIsSpaceSettingsOpen,
    setViewingProfileUser,
    setIsAccountSwitcherOpen,
    setIsSettingsOpen,
  ]);

  return (
    <>
      {/* 1. Message Source / Payload Inspector Modal */}
      <Overlay
        open={inspectedEvent !== null}
        backdrop={<OverlayBackdrop onClick={() => setInspectedEvent(null)} />}
      >
        <OverlayCenter>
          {inspectedEvent && (
            <Dialog
              variant="Surface"
              style={{
                width: '92vw',
                maxWidth: toRem(620),
                padding: '24px',
                borderRadius: '18px',
                backgroundColor: 'var(--tizi-bg-popover)',
                border: '1px solid var(--tizi-border-strong)',
                boxShadow: 'var(--tizi-shadow-float)',
              }}
            >
              <Box direction="Column" gap="300">
                <Box alignItems="Center" justifyContent="SpaceBetween">
                  <Box alignItems="Center" gap="200">
                    <div
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: '10px',
                        backgroundColor: 'var(--tizi-accent-soft)',
                        border: '1px solid var(--tizi-accent-border)',
                        color: 'var(--tizi-accent)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon size="300" src={Icons.Lock} />
                    </div>
                    <Box direction="Column">
                      <Text size="H4" style={{ fontWeight: 700 }}>
                        Message Source Inspector
                      </Text>
                      <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                        Cryptographic event payload &amp; decrypted plaintext
                      </Text>
                    </Box>
                  </Box>
                  <IconButton
                    size="300"
                    variant="Surface"
                    aria-label="Close Inspector"
                    onClick={() => setInspectedEvent(null)}
                  >
                    <Icon src={Icons.Cross} />
                  </IconButton>
                </Box>

                <div
                  style={{
                    padding: '14px 16px',
                    borderRadius: '12px',
                    backgroundColor: 'var(--tizi-bg-elevated)',
                    border: '1px solid var(--tizi-border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <Text
                    size="L400"
                    style={{
                      color: 'var(--tizi-text-muted)',
                      fontSize: '11px',
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      fontWeight: 700,
                    }}
                  >
                    Decrypted Content
                  </Text>
                  <Text size="T300" style={{ fontWeight: 700, color: 'var(--tizi-text-primary)' }}>
                    {decryptedMap[inspectedEvent.eventId]?.plaintext}
                  </Text>
                </div>

                <Box direction="Column" gap="100">
                  <Text
                    size="L400"
                    style={{
                      color: 'var(--tizi-text-muted)',
                      fontSize: '11px',
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      fontWeight: 700,
                    }}
                  >
                    Raw Wire Event Payload
                  </Text>
                  <pre
                    style={{
                      margin: 0,
                      padding: '14px 16px',
                      borderRadius: '12px',
                      backgroundColor: 'var(--tizi-bg-sidebar)',
                      border: '1px solid var(--tizi-border-subtle)',
                      color: 'var(--tizi-text-primary)',
                      overflowX: 'auto',
                      fontSize: toRem(12),
                      fontFamily: 'monospace',
                      maxHeight: toRem(240),
                    }}
                  >
                    {JSON.stringify(
                      {
                        event_id: inspectedEvent.eventId,
                        room_id: inspectedEvent.roomId,
                        sender: inspectedEvent.senderId,
                        type: inspectedEvent.type,
                        content: inspectedEvent.encryptedPayload,
                      },
                      null,
                      2
                    )}
                  </pre>
                </Box>

                <Box justifyContent="End" alignItems="Center">
                  <button
                    type="button"
                    onClick={() => setInspectedEvent(null)}
                    style={{
                      padding: '9px 18px',
                      borderRadius: '10px',
                      border: 'none',
                      backgroundColor: 'var(--tizi-accent)',
                      color: '#FFFFFF',
                      fontWeight: 700,
                      fontSize: '13px',
                      cursor: 'pointer',
                    }}
                  >
                    Done
                  </button>
                </Box>
              </Box>
            </Dialog>
          )}
        </OverlayCenter>
      </Overlay>

      {/* 2. Interactive 7-Emoji Device Verification Modal */}
      <Overlay
        open={verifyingUser !== null}
        backdrop={<OverlayBackdrop onClick={() => setVerifyingUser(null)} />}
      >
        <OverlayCenter>
          {verifyingUser && (
            <Dialog
              variant="Surface"
              style={{
                width: '92vw',
                maxWidth: toRem(540),
                padding: '24px',
                borderRadius: '18px',
                backgroundColor: 'var(--tizi-bg-popover)',
                border: '1px solid var(--tizi-border-strong)',
                boxShadow: 'var(--tizi-shadow-float)',
              }}
            >
              <Box direction="Column" gap="300">
                <Box alignItems="Center" justifyContent="SpaceBetween">
                  <Box alignItems="Center" gap="200">
                    <div
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: '10px',
                        backgroundColor: 'var(--tizi-accent-soft)',
                        border: '1px solid var(--tizi-accent-border)',
                        color: 'var(--tizi-accent)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon size="300" src={Icons.ShieldUser} />
                    </div>
                    <Box direction="Column">
                      <Text size="H4" style={{ fontWeight: 700 }}>
                        Device Verification
                      </Text>
                      <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                        7-Emoji Short Authentication String (SAS)
                      </Text>
                    </Box>
                  </Box>
                  <IconButton
                    size="300"
                    variant="Surface"
                    aria-label="Close Verification"
                    onClick={() => setVerifyingUser(null)}
                  >
                    <Icon src={Icons.Cross} />
                  </IconButton>
                </Box>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '14px',
                    padding: '14px 16px',
                    borderRadius: '14px',
                    backgroundColor: 'var(--tizi-bg-elevated)',
                    border: '1px solid var(--tizi-border-subtle)',
                  }}
                >
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: '50%',
                      overflow: 'hidden',
                      backgroundColor: verifyingUser.avatarColor,
                      color: '#FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 700,
                      fontSize: '15px',
                      flexShrink: 0,
                    }}
                  >
                    {verifyingUser.avatarUrl ? (
                      <img
                        src={verifyingUser.avatarUrl}
                        alt={verifyingUser.displayName}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <span>{nameInitials(verifyingUser.displayName, 2)}</span>
                    )}
                  </div>
                  <Box direction="Column" style={{ minWidth: 0 }}>
                    <Text size="T400" style={{ fontWeight: 700 }}>
                      {verifyingUser.displayName} ({verifyingUser.userId})
                    </Text>
                    <Text size="T200" style={{ color: 'var(--tizi-text-secondary)' }}>
                      Device ID: <b>{verifyingUser.deviceId}</b> · Status:{' '}
                      <b style={{ color: verifyingUser.verified ? '#10B981' : '#F59E0B' }}>
                        {verifyingUser.verified ? 'Verified' : 'Unverified'}
                      </b>
                    </Text>
                  </Box>
                </div>

                <div
                  style={{
                    padding: '12px 16px',
                    borderRadius: '12px',
                    backgroundColor: 'var(--tizi-bg-sidebar)',
                    border: '1px solid var(--tizi-border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <Text
                    size="L400"
                    style={{
                      color: 'var(--tizi-text-muted)',
                      fontSize: '11px',
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      fontWeight: 700,
                    }}
                  >
                    Key Fingerprint
                  </Text>
                  <Text
                    size="T200"
                    style={{ fontFamily: 'monospace', color: 'var(--tizi-text-primary)' }}
                  >
                    {verifyingUser.fingerprint}
                  </Text>
                </div>

                <Box direction="Column" gap="200">
                  <Text size="T200" style={{ color: 'var(--tizi-text-secondary)' }}>
                    Compare these 7 emojis on both devices:
                  </Text>

                  <Box
                    justifyContent="SpaceBetween"
                    wrap="Wrap"
                    gap="100"
                    style={{
                      padding: '16px',
                      borderRadius: '14px',
                      backgroundColor: 'var(--tizi-bg-elevated)',
                      border: '1px solid var(--tizi-border-subtle)',
                    }}
                  >
                    {sasEmojis.map((item, i) => (
                      <Box
                        // eslint-disable-next-line react/no-array-index-key
                        key={i}
                        direction="Column"
                        alignItems="Center"
                        gap="100"
                        style={{ minWidth: toRem(58) }}
                      >
                        <Text size="H2">{item.emoji}</Text>
                        <Text
                          size="T200"
                          style={{ color: 'var(--tizi-text-muted)', fontSize: '11.5px' }}
                        >
                          {item.name}
                        </Text>
                      </Box>
                    ))}
                  </Box>
                </Box>

                <Box justifyContent="End" gap="200">
                  <button
                    type="button"
                    onClick={() => setVerifyingUser(null)}
                    style={{
                      padding: '9px 16px',
                      borderRadius: '10px',
                      border: '1px solid var(--tizi-border-subtle)',
                      backgroundColor: 'var(--tizi-bg-elevated)',
                      color: 'var(--tizi-text-primary)',
                      fontWeight: 600,
                      fontSize: '13px',
                      cursor: 'pointer',
                    }}
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await verifyUserDevice(verifyingUser.userId);
                      setVerifyingUser({ ...verifyingUser, verified: true });
                    }}
                    style={{
                      padding: '9px 18px',
                      borderRadius: '10px',
                      border: 'none',
                      backgroundColor: '#10B981',
                      color: '#FFFFFF',
                      fontWeight: 700,
                      fontSize: '13px',
                      cursor: 'pointer',
                    }}
                  >
                    {verifyingUser.verified ? 'Verified ✓' : 'They Match · Verify'}
                  </button>
                </Box>
              </Box>
            </Dialog>
          )}
        </OverlayCenter>
      </Overlay>

      {/* 3. Room Security & Keys Modal */}
      <Overlay
        open={isSessionSecurityOpen}
        backdrop={<OverlayBackdrop onClick={() => setIsSessionSecurityOpen(false)} />}
      >
        <OverlayCenter>
          <Dialog
            variant="Surface"
            style={{
              width: '92vw',
              maxWidth: toRem(540),
              padding: '24px',
              borderRadius: '18px',
              backgroundColor: 'var(--tizi-bg-popover)',
              border: '1px solid var(--tizi-border-strong)',
              boxShadow: 'var(--tizi-shadow-float)',
            }}
          >
            <Box direction="Column" gap="300">
              <Box alignItems="Center" justifyContent="SpaceBetween">
                <Box alignItems="Center" gap="200">
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: '10px',
                      backgroundColor: 'var(--tizi-accent-soft)',
                      border: '1px solid var(--tizi-accent-border)',
                      color: 'var(--tizi-accent)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon size="300" src={Icons.ShieldLock} />
                  </div>
                  <Box direction="Column">
                    <Text size="H4" style={{ fontWeight: 700 }}>
                      Channel Security
                    </Text>
                    <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                      Megolm room ratchet &amp; active device key
                    </Text>
                  </Box>
                </Box>
                <IconButton
                  size="300"
                  variant="Surface"
                  aria-label="Close Security"
                  onClick={() => setIsSessionSecurityOpen(false)}
                >
                  <Icon src={Icons.Cross} />
                </IconButton>
              </Box>

              {currentRoom && (
                <div
                  style={{
                    padding: '16px',
                    borderRadius: '14px',
                    backgroundColor: 'var(--tizi-bg-elevated)',
                    border: '1px solid var(--tizi-border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <Text size="L400" style={{ fontWeight: 700, color: 'var(--tizi-text-primary)' }}>
                    Active Session (#{currentRoom.name})
                  </Text>
                  <Text size="T200" style={{ color: 'var(--tizi-text-secondary)' }}>
                    Session ID: <code>{currentRoom.sessionId}</code>
                  </Text>
                  <Text size="T200" style={{ color: 'var(--tizi-text-secondary)' }}>
                    Key Index: <b>#{currentRoom.ratchetGeneration}</b>
                  </Text>
                </div>
              )}

              {currentUser && (
                <div
                  style={{
                    padding: '16px',
                    borderRadius: '14px',
                    backgroundColor: 'var(--tizi-bg-sidebar)',
                    border: '1px solid var(--tizi-border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <Text size="L400" style={{ fontWeight: 700, color: 'var(--tizi-text-primary)' }}>
                    Per-Device ECDH P-256 Vault ({deviceKeyBundle?.deviceId || currentUser.deviceId})
                  </Text>
                  <Text size="T200" style={{ color: 'var(--tizi-text-muted)', fontSize: '12px' }}>
                    WebCrypto ECDH P-256 Diffie-Hellman · AES-GCM-256 Key Wrapping
                  </Text>
                  <Text
                    size="T200"
                    style={{ fontFamily: 'monospace', color: 'var(--tizi-text-secondary)' }}
                  >
                    {deviceKeyBundle?.fingerprint || currentUser.fingerprint}
                  </Text>
                </div>
              )}

              <Box justifyContent="SpaceBetween" alignItems="Center" wrap="Wrap" gap="200">
                <Box alignItems="Center" gap="200" wrap="Wrap">
                  <button
                    type="button"
                    onClick={() => rotateRoomRatchet(currentRoom?.roomId)}
                    style={{
                      padding: '9px 14px',
                      borderRadius: '10px',
                      border: '1px solid rgba(245, 158, 11, 0.4)',
                      backgroundColor: 'rgba(245, 158, 11, 0.14)',
                      color: '#F59E0B',
                      fontWeight: 700,
                      fontSize: '12.5px',
                      cursor: 'pointer',
                    }}
                  >
                    Rotate Session Key
                  </button>
                  <button
                    type="button"
                    onClick={() => rotateDeviceEcdhKeys()}
                    style={{
                      padding: '9px 14px',
                      borderRadius: '10px',
                      border: '1px solid var(--tizi-border-subtle)',
                      backgroundColor: 'var(--tizi-bg-elevated)',
                      color: 'var(--tizi-text-primary)',
                      fontWeight: 700,
                      fontSize: '12.5px',
                      cursor: 'pointer',
                    }}
                  >
                    Rotate Device ECDH Keypair
                  </button>
                </Box>
                <button
                  type="button"
                  onClick={() => setIsSessionSecurityOpen(false)}
                  style={{
                    padding: '9px 18px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: 'var(--tizi-accent)',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  Done
                </button>
              </Box>
            </Box>
          </Dialog>
        </OverlayCenter>
      </Overlay>

      {/* 4. Telegram & Element X Inspired Create Channel Modal */}
      <Overlay
        open={isCreateRoomOpen}
        backdrop={<OverlayBackdrop onClick={() => setIsCreateRoomOpen(false)} />}
      >
        <OverlayCenter>
          <Dialog
            variant="Surface"
            style={{
              width: '92vw',
              maxWidth: toRem(520),
              padding: '24px',
              borderRadius: '18px',
              backgroundColor: 'var(--tizi-bg-popover)',
              border: '1px solid var(--tizi-border-strong)',
              boxShadow: 'var(--tizi-shadow-float)',
            }}
          >
            <form onSubmit={handleCreateRoomSubmit}>
              <Box direction="Column" gap="300">
                <Box alignItems="Center" justifyContent="SpaceBetween">
                  <Box alignItems="Center" gap="200">
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: '50%',
                        backgroundColor: 'var(--tizi-accent)',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                      }}
                    >
                      #
                    </div>
                    <Box direction="Column">
                      <Text size="H4" style={{ fontWeight: 700 }}>
                        New Channel
                      </Text>
                      <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                        in {currentSpace?.name || 'Workspace'}
                      </Text>
                    </Box>
                  </Box>
                  <IconButton
                    type="button"
                    size="300"
                    variant="Surface"
                    aria-label="Close Create Channel"
                    onClick={() => setIsCreateRoomOpen(false)}
                  >
                    <Icon src={Icons.Cross} />
                  </IconButton>
                </Box>

                <Box direction="Column" gap="100">
                  <Text size="L400">Channel Name</Text>
                  <Input
                    value={newRoomName}
                    onChange={(e: any) => {
                      setNewRoomName(e.target.value);
                      if (newRoomError) setNewRoomError('');
                    }}
                    placeholder="e.g. announcements"
                    aria-label="Room Name"
                    variant="SurfaceVariant"
                    size="400"
                    radii="300"
                    before={<Icon size="50" src={Icons.Hash} />}
                  />
                  {newRoomError && (
                    <Text size="T200" style={{ color: color.Critical.Main }}>
                      {newRoomError}
                    </Text>
                  )}
                </Box>

                <Box direction="Column" gap="100">
                  <Text size="L400">Topic &amp; Purpose (Optional)</Text>
                  <Input
                    value={newRoomTopic}
                    onChange={(e: any) => setNewRoomTopic(e.target.value)}
                    placeholder="What happens in this channel?"
                    aria-label="Room Topic"
                    variant="SurfaceVariant"
                    size="400"
                    radii="300"
                  />
                </Box>

                {/* Category Selector with "+" Button in Front of Categories */}
                <Box direction="Column" gap="100">
                  <Box alignItems="Center" justifyContent="SpaceBetween">
                    <Text size="L400">Category</Text>
                    <Text size="T200" style={{ color: 'var(--tizi-text-muted)', fontSize: '11px' }}>
                      Click + to create a custom category
                    </Text>
                  </Box>
                  <Box gap="100" wrap="Wrap" alignItems="Center">
                    <button
                      type="button"
                      data-testid="add-custom-category-btn"
                      aria-label="Add Custom Category"
                      title="Create custom category"
                      onClick={() => setIsAddingCustomCategory((v) => !v)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                        height: 30,
                        padding: '0 10px',
                        borderRadius: '8px',
                        border: '1px dashed var(--tizi-accent)',
                        backgroundColor: 'var(--tizi-accent-soft)',
                        color: 'var(--tizi-accent)',
                        fontWeight: 700,
                        fontSize: '12.5px',
                        cursor: 'pointer',
                      }}
                    >
                      <span>+</span>
                      <span>New Category</span>
                    </button>

                    {availableCategories.map((cat) => {
                      const active = newRoomCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setNewRoomCategory(cat)}
                          style={{
                            height: 30,
                            padding: '0 12px',
                            borderRadius: '8px',
                            border: active
                              ? '1px solid var(--tizi-accent)'
                              : '1px solid var(--tizi-border-subtle)',
                            backgroundColor: active
                              ? 'var(--tizi-accent)'
                              : 'var(--tizi-bg-elevated)',
                            color: active ? '#FFFFFF' : 'var(--tizi-text-primary)',
                            fontWeight: active ? 600 : 500,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </Box>

                  {isAddingCustomCategory && (
                    <Box
                      gap="100"
                      alignItems="Center"
                      style={{
                        marginTop: '6px',
                        padding: '8px 10px',
                        borderRadius: '10px',
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        border: '1px solid var(--tizi-border-subtle)',
                      }}
                    >
                      <Box grow="Yes">
                        <input
                          value={customCategoryDraft}
                          onChange={(e: any) => setCustomCategoryDraft(e.target.value)}
                          placeholder="Custom category name (e.g. Core Engineering)..."
                          aria-label="Custom Category Name"
                          style={{
                            width: '100%',
                            height: '34px',
                            padding: '0 10px',
                            borderRadius: '8px',
                            border: '1px solid var(--tizi-border-subtle)',
                            backgroundColor: 'var(--tizi-bg-elevated)',
                            color: 'var(--tizi-text-primary)',
                            fontSize: '12px',
                            outline: 'none',
                          }}
                        />
                      </Box>
                      <button
                        type="button"
                        onClick={handleAddCustomCategory}
                        style={{
                          height: '34px',
                          padding: '0 14px',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: 'var(--tizi-accent)',
                          color: '#FFFFFF',
                          fontSize: '12px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        Add
                      </button>
                    </Box>
                  )}
                </Box>

                {/* Channel Level / Sort Order & Privacy Rule */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '120px 1fr',
                    gap: '12px',
                  }}
                >
                  <Box direction="Column" gap="100">
                    <Text size="L400">Channel Level</Text>
                    <Input
                      value={newRoomLevel}
                      onChange={(e: any) => setNewRoomLevel(e.target.value)}
                      placeholder="1"
                      aria-label="Channel Level"
                      variant="SurfaceVariant"
                      size="400"
                      radii="300"
                    />
                  </Box>
                  <Box direction="Column" gap="100">
                    <Text size="L400">Access Rule</Text>
                    <Box gap="100" wrap="Wrap">
                      {(
                        [
                          { id: 'public', label: 'Space Members' },
                          { id: 'restricted', label: 'Approval Required' },
                          { id: 'invite', label: 'Private Invite' },
                        ] as const
                      ).map((rule) => (
                        <button
                          key={rule.id}
                          type="button"
                          onClick={() => setNewRoomJoinRule(rule.id)}
                          style={{
                            flex: 1,
                            height: 36,
                            padding: '0 8px',
                            borderRadius: '8px',
                            border:
                              newRoomJoinRule === rule.id
                                ? '1px solid var(--tizi-accent)'
                                : '1px solid var(--tizi-border-subtle)',
                            backgroundColor:
                              newRoomJoinRule === rule.id
                                ? 'var(--tizi-accent-soft)'
                                : 'var(--tizi-bg-elevated)',
                            color:
                              newRoomJoinRule === rule.id
                                ? 'var(--tizi-accent)'
                                : 'var(--tizi-text-secondary)',
                            fontWeight: 600,
                            fontSize: '11.5px',
                            cursor: 'pointer',
                          }}
                        >
                          {rule.label}
                        </button>
                      ))}
                    </Box>
                  </Box>
                </div>

                {/* Upload Channel Icon & Banner */}
                <Box direction="Column" gap="100">
                  <Text size="L400">Channel Appearance (Optional)</Text>
                  <input
                    ref={createRoomIconRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setNewRoomAvatarUrl(await fileToDataUrl(f));
                      e.target.value = '';
                    }}
                  />
                  <input
                    ref={createRoomBannerRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setNewRoomBannerUrl(await fileToDataUrl(f));
                      e.target.value = '';
                    }}
                  />
                  <Box gap="200" alignItems="Center" wrap="Wrap">
                    <button
                      type="button"
                      onClick={() => createRoomIconRef.current?.click()}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 14px',
                        borderRadius: '10px',
                        border: '1px solid var(--tizi-border-subtle)',
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        color: 'var(--tizi-text-primary)',
                        fontWeight: 600,
                        fontSize: '12.5px',
                        cursor: 'pointer',
                      }}
                    >
                      <Icon size="100" src={Icons.Photo} />
                      <span>{newRoomAvatarUrl ? 'Change Icon' : 'Upload Icon'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => createRoomBannerRef.current?.click()}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 14px',
                        borderRadius: '10px',
                        border: '1px solid var(--tizi-border-subtle)',
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        color: 'var(--tizi-text-primary)',
                        fontWeight: 600,
                        fontSize: '12.5px',
                        cursor: 'pointer',
                      }}
                    >
                      <Icon size="100" src={Icons.Photo} />
                      <span>{newRoomBannerUrl ? 'Change Banner' : 'Upload Banner'}</span>
                    </button>
                  </Box>
                </Box>

                <Box justifyContent="End" gap="200">
                  <button
                    type="button"
                    onClick={() => setIsCreateRoomOpen(false)}
                    style={{
                      padding: '9px 16px',
                      borderRadius: '10px',
                      border: '1px solid var(--tizi-border-subtle)',
                      backgroundColor: 'var(--tizi-bg-elevated)',
                      color: 'var(--tizi-text-primary)',
                      fontWeight: 600,
                      fontSize: '13px',
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    style={{
                      padding: '9px 18px',
                      borderRadius: '10px',
                      border: 'none',
                      backgroundColor: 'var(--tizi-accent)',
                      color: '#FFFFFF',
                      fontWeight: 700,
                      fontSize: '13px',
                      cursor: 'pointer',
                    }}
                  >
                    Create Channel
                  </button>
                </Box>
              </Box>
            </form>
          </Dialog>
        </OverlayCenter>
      </Overlay>

      {/* 5. Create New Space / Server Studio Modal */}
      <Overlay
        open={isCreateSpaceOpen}
        backdrop={<OverlayBackdrop onClick={() => setIsCreateSpaceOpen(false)} />}
      >
        <OverlayCenter>
          <Dialog
            variant="Surface"
            style={{
              width: '92vw',
              maxWidth: toRem(520),
              padding: '24px',
              borderRadius: '18px',
              backgroundColor: 'var(--tizi-bg-popover)',
              border: '1px solid var(--tizi-border-strong)',
              boxShadow: 'var(--tizi-shadow-float)',
            }}
          >
            <form onSubmit={handleCreateSpaceSubmit}>
              <Box direction="Column" gap="300">
                <Box alignItems="Center" justifyContent="SpaceBetween">
                  <Box alignItems="Center" gap="200">
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: '12px',
                        backgroundColor: 'var(--tizi-accent)',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                        fontSize: '14px',
                      }}
                    >
                      {newSpaceAvatarText.trim().slice(0, 2).toUpperCase() ||
                        nameInitials(newSpaceName || 'SV', 2)}
                    </div>
                    <Box direction="Column">
                      <Text size="H4" style={{ fontWeight: 700 }}>
                        Create Server
                      </Text>
                      <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                        Launch a new encrypted workspace
                      </Text>
                    </Box>
                  </Box>
                  <IconButton
                    type="button"
                    size="300"
                    variant="Surface"
                    aria-label="Close Create Space"
                    onClick={() => setIsCreateSpaceOpen(false)}
                  >
                    <Icon src={Icons.Cross} />
                  </IconButton>
                </Box>

                {/* Live Banner & Icon Preview */}
                <div
                  style={{
                    height: 82,
                    borderRadius: '14px',
                    background: newSpaceBannerUrl
                      ? `url(${newSpaceBannerUrl}) center/cover no-repeat`
                      : newSpaceBanner ||
                        'linear-gradient(135deg, var(--tizi-accent) 0%, #0D161E 100%)',
                    border: '1px solid var(--tizi-border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    padding: '0 16px',
                    gap: '12px',
                  }}
                >
                  <div
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: '14px',
                      overflow: 'hidden',
                      backgroundColor: 'var(--tizi-bg-popover)',
                      border: '2px solid rgba(255,255,255,0.35)',
                      color: 'var(--tizi-text-primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      fontSize: '16px',
                    }}
                  >
                    {newSpaceAvatarUrl ? (
                      <img
                        src={newSpaceAvatarUrl}
                        alt="Server icon"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <span>
                        {newSpaceAvatarText.trim().slice(0, 2).toUpperCase() ||
                          nameInitials(newSpaceName || 'SV', 2)}
                      </span>
                    )}
                  </div>
                  <Box direction="Column">
                    <Text size="T400" style={{ color: '#FFFFFF', fontWeight: 800 }}>
                      {newSpaceName.trim() || 'New Server Workspace'}
                    </Text>
                    <Text size="T200" style={{ color: 'rgba(255,255,255,0.8)', fontSize: '12px' }}>
                      {newSpaceTopic.trim() || 'Encrypted tizi Server'}
                    </Text>
                  </Box>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: '12px' }}>
                  <Box direction="Column" gap="100">
                    <Text size="L400">Server Name</Text>
                    <Input
                      value={newSpaceName}
                      onChange={(e: any) => setNewSpaceName(e.target.value)}
                      placeholder="e.g. Design Studio"
                      aria-label="Space Name"
                      variant="SurfaceVariant"
                      size="400"
                      radii="300"
                    />
                  </Box>

                  <Box direction="Column" gap="100">
                    <Text size="L400">Initials (2 chars)</Text>
                    <Input
                      value={newSpaceAvatarText}
                      onChange={(e: any) => setNewSpaceAvatarText(e.target.value)}
                      placeholder="e.g. DS"
                      variant="SurfaceVariant"
                      size="400"
                      radii="300"
                    />
                  </Box>
                </div>

                <Box direction="Column" gap="100">
                  <Text size="L400">Description (Optional)</Text>
                  <Input
                    value={newSpaceTopic}
                    onChange={(e: any) => setNewSpaceTopic(e.target.value)}
                    placeholder="Describe this server..."
                    variant="SurfaceVariant"
                    size="400"
                    radii="300"
                  />
                </Box>

                <Box direction="Column" gap="100">
                  <Text size="L400">Server Icon &amp; Banner</Text>
                  <input
                    ref={createSpaceIconRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setNewSpaceAvatarUrl(await fileToDataUrl(f));
                      e.target.value = '';
                    }}
                  />
                  <input
                    ref={createSpaceBannerRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setNewSpaceBannerUrl(await fileToDataUrl(f));
                      e.target.value = '';
                    }}
                  />
                  <Box gap="200" alignItems="Center" wrap="Wrap">
                    <button
                      type="button"
                      onClick={() => createSpaceIconRef.current?.click()}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 14px',
                        borderRadius: '10px',
                        border: '1px solid var(--tizi-border-subtle)',
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        color: 'var(--tizi-text-primary)',
                        fontWeight: 600,
                        fontSize: '12.5px',
                        cursor: 'pointer',
                      }}
                    >
                      <Icon size="100" src={Icons.Photo} />
                      <span>{newSpaceAvatarUrl ? 'Change Icon' : 'Upload Icon'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => createSpaceBannerRef.current?.click()}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 14px',
                        borderRadius: '10px',
                        border: '1px solid var(--tizi-border-subtle)',
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        color: 'var(--tizi-text-primary)',
                        fontWeight: 600,
                        fontSize: '12.5px',
                        cursor: 'pointer',
                      }}
                    >
                      <Icon size="100" src={Icons.Photo} />
                      <span>{newSpaceBannerUrl ? 'Change Banner' : 'Upload Banner'}</span>
                    </button>
                  </Box>
                </Box>

                <Box justifyContent="End" gap="200">
                  <button
                    type="button"
                    onClick={() => setIsCreateSpaceOpen(false)}
                    style={{
                      padding: '9px 16px',
                      borderRadius: '10px',
                      border: '1px solid var(--tizi-border-subtle)',
                      backgroundColor: 'var(--tizi-bg-elevated)',
                      color: 'var(--tizi-text-primary)',
                      fontWeight: 600,
                      fontSize: '13px',
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    style={{
                      padding: '9px 18px',
                      borderRadius: '10px',
                      border: 'none',
                      backgroundColor: 'var(--tizi-accent)',
                      color: '#FFFFFF',
                      fontWeight: 700,
                      fontSize: '13px',
                      cursor: 'pointer',
                    }}
                  >
                    Create Server
                  </button>
                </Box>
              </Box>
            </form>
          </Dialog>
        </OverlayCenter>
      </Overlay>

      {/* 6. Channel Settings, Icon & Banner Studio Modal */}
      <Overlay
        open={isRoomSettingsOpen}
        backdrop={<OverlayBackdrop onClick={() => setIsRoomSettingsOpen(false)} />}
      >
        <OverlayCenter>
          {currentRoom && (
            <Dialog
              variant="Surface"
              style={{
                width: '92vw',
                maxWidth: toRem(540),
                padding: '24px',
                borderRadius: '18px',
                backgroundColor: 'var(--tizi-bg-popover)',
                border: '1px solid var(--tizi-border-strong)',
                boxShadow: 'var(--tizi-shadow-float)',
              }}
            >
              <form onSubmit={handleSaveRoomSettings}>
                <Box direction="Column" gap="300">
                  <Box alignItems="Center" justifyContent="SpaceBetween">
                    <Box alignItems="Center" gap="200">
                      <div
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: '10px',
                          backgroundColor: 'var(--tizi-accent-soft)',
                          border: '1px solid var(--tizi-accent-border)',
                          color: 'var(--tizi-accent)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                        }}
                      >
                        #
                      </div>
                      <Box direction="Column">
                        <Text size="H4" style={{ fontWeight: 700 }}>
                          Channel Settings
                        </Text>
                        <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                          #{currentRoom.name} · {currentRoom.category}
                        </Text>
                      </Box>
                    </Box>
                    <IconButton
                      type="button"
                      size="300"
                      variant="Surface"
                      aria-label="Close Room Settings"
                      onClick={() => setIsRoomSettingsOpen(false)}
                    >
                      <Icon src={Icons.Cross} />
                    </IconButton>
                  </Box>

                  <Box direction="Column" gap="100">
                    <Text size="L400">Channel Name</Text>
                    <Input
                      value={editRoomName}
                      onChange={(e: any) => setEditRoomName(e.target.value)}
                      variant="SurfaceVariant"
                      size="400"
                      radii="300"
                    />
                  </Box>

                  <Box direction="Column" gap="100">
                    <Text size="L400">Topic</Text>
                    <Input
                      value={editRoomTopic}
                      onChange={(e: any) => setEditRoomTopic(e.target.value)}
                      variant="SurfaceVariant"
                      size="400"
                      radii="300"
                    />
                  </Box>

                  <Box direction="Column" gap="100">
                    <Text size="L400">Who Can Send Messages</Text>
                    <Box gap="100" wrap="Wrap">
                      {[
                        { pl: '0', label: 'Everyone' },
                        { pl: '50', label: 'Moderators & Owner' },
                        { pl: '100', label: 'Owner Only' },
                      ].map((opt) => {
                        const active = editRoomMinPl === opt.pl;
                        return (
                          <button
                            key={opt.pl}
                            type="button"
                            onClick={() => setEditRoomMinPl(opt.pl)}
                            style={{
                              flex: 1,
                              padding: '8px 12px',
                              borderRadius: '10px',
                              border: active
                                ? '1px solid var(--tizi-accent)'
                                : '1px solid var(--tizi-border-subtle)',
                              backgroundColor: active
                                ? 'var(--tizi-accent)'
                                : 'var(--tizi-bg-elevated)',
                              color: active ? '#FFFFFF' : 'var(--tizi-text-primary)',
                              fontWeight: 600,
                              fontSize: '12px',
                              cursor: 'pointer',
                            }}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </Box>
                  </Box>

                  {/* Upload Channel Icon & Banner */}
                  <Box direction="Column" gap="100">
                    <Text size="L400">Channel Icon &amp; Banner</Text>
                    <input
                      ref={editRoomIconRef}
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) setEditRoomAvatarUrl(await fileToDataUrl(f));
                        e.target.value = '';
                      }}
                    />
                    <input
                      ref={editRoomBannerRef}
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) setEditRoomBannerUrl(await fileToDataUrl(f));
                        e.target.value = '';
                      }}
                    />
                    <Box gap="200" alignItems="Center" wrap="Wrap">
                      {editRoomAvatarUrl && (
                        <img
                          src={editRoomAvatarUrl}
                          alt="Channel icon"
                          style={{
                            width: toRem(34),
                            height: toRem(34),
                            borderRadius: toRem(8),
                            objectFit: 'cover',
                          }}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => editRoomIconRef.current?.click()}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '8px 14px',
                          borderRadius: '10px',
                          border: '1px solid var(--tizi-border-subtle)',
                          backgroundColor: 'var(--tizi-bg-elevated)',
                          color: 'var(--tizi-text-primary)',
                          fontWeight: 600,
                          fontSize: '12.5px',
                          cursor: 'pointer',
                        }}
                      >
                        <Icon size="100" src={Icons.Photo} />
                        <span>Upload Icon</span>
                      </button>
                      {editRoomAvatarUrl && (
                        <button
                          type="button"
                          onClick={() => setEditRoomAvatarUrl('')}
                          style={{
                            padding: '8px 12px',
                            borderRadius: '10px',
                            border: '1px solid rgba(239, 68, 68, 0.35)',
                            backgroundColor: 'rgba(239, 68, 68, 0.12)',
                            color: '#EF4444',
                            fontWeight: 600,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          Remove Icon
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => editRoomBannerRef.current?.click()}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '8px 14px',
                          borderRadius: '10px',
                          border: '1px solid var(--tizi-border-subtle)',
                          backgroundColor: 'var(--tizi-bg-elevated)',
                          color: 'var(--tizi-text-primary)',
                          fontWeight: 600,
                          fontSize: '12.5px',
                          cursor: 'pointer',
                        }}
                      >
                        <Icon size="100" src={Icons.Photo} />
                        <span>Upload Banner</span>
                      </button>
                      {(editRoomBannerUrl || editRoomBannerGradient) && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditRoomBannerUrl('');
                            setEditRoomBannerGradient('');
                          }}
                          style={{
                            padding: '8px 12px',
                            borderRadius: '10px',
                            border: '1px solid rgba(239, 68, 68, 0.35)',
                            backgroundColor: 'rgba(239, 68, 68, 0.12)',
                            color: '#EF4444',
                            fontWeight: 600,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          Clear Banner
                        </button>
                      )}
                    </Box>
                  </Box>

                  <Box direction="Column" gap="100">
                    <Text size="L400">Or Choose Banner Gradient</Text>
                    <Box gap="100" wrap="Wrap">
                      {BANNER_PRESETS.map((preset) => {
                        const active = editRoomBannerGradient === preset.css;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setEditRoomBannerGradient(preset.css)}
                            style={{
                              padding: '6px 12px',
                              borderRadius: '8px',
                              border: active
                                ? '1.5px solid var(--tizi-accent)'
                                : '1px solid var(--tizi-border-subtle)',
                              backgroundColor: active
                                ? 'var(--tizi-accent-soft)'
                                : 'var(--tizi-bg-elevated)',
                              color: active ? 'var(--tizi-accent)' : 'var(--tizi-text-primary)',
                              fontWeight: 600,
                              fontSize: '12px',
                              cursor: 'pointer',
                            }}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </Box>
                  </Box>

                  <Box justifyContent="SpaceBetween" alignItems="Center" style={{ marginTop: 4 }}>
                    <button
                      type="button"
                      onClick={() => {
                        deleteRoomById(currentRoom.roomId);
                        setIsRoomSettingsOpen(false);
                      }}
                      style={{
                        padding: '9px 14px',
                        borderRadius: '10px',
                        border: '1px solid rgba(239, 68, 68, 0.35)',
                        backgroundColor: 'rgba(239, 68, 68, 0.12)',
                        color: '#EF4444',
                        fontWeight: 700,
                        fontSize: '12.5px',
                        cursor: 'pointer',
                      }}
                    >
                      Delete Channel
                    </button>
                    <Box gap="200">
                      <button
                        type="button"
                        onClick={() => setIsRoomSettingsOpen(false)}
                        style={{
                          padding: '9px 16px',
                          borderRadius: '10px',
                          border: '1px solid var(--tizi-border-subtle)',
                          backgroundColor: 'var(--tizi-bg-elevated)',
                          color: 'var(--tizi-text-primary)',
                          fontWeight: 600,
                          fontSize: '13px',
                          cursor: 'pointer',
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        style={{
                          padding: '9px 18px',
                          borderRadius: '10px',
                          border: 'none',
                          backgroundColor: 'var(--tizi-accent)',
                          color: '#FFFFFF',
                          fontWeight: 700,
                          fontSize: '13px',
                          cursor: 'pointer',
                        }}
                      >
                        Save
                      </button>
                    </Box>
                  </Box>
                </Box>
              </form>
            </Dialog>
          )}
        </OverlayCenter>
      </Overlay>

      {/* 7. Server / Space Settings Studio Modal */}
      <Overlay
        open={isSpaceSettingsOpen}
        backdrop={<OverlayBackdrop onClick={() => setIsSpaceSettingsOpen(false)} />}
      >
        <OverlayCenter>
          {currentSpace && (
            <Dialog
              variant="Surface"
              style={{
                width: '92vw',
                maxWidth: toRem(540),
                padding: '24px',
                borderRadius: '18px',
                backgroundColor: 'var(--tizi-bg-popover)',
                border: '1px solid var(--tizi-border-strong)',
                boxShadow: 'var(--tizi-shadow-float)',
              }}
            >
              <form onSubmit={handleSaveSpaceSettings}>
                <Box direction="Column" gap="300">
                  <Box alignItems="Center" justifyContent="SpaceBetween">
                    <Box alignItems="Center" gap="200">
                      <div
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: '10px',
                          backgroundColor: 'var(--tizi-accent-soft)',
                          border: '1px solid var(--tizi-accent-border)',
                          color: 'var(--tizi-accent)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                        }}
                      >
                        {currentSpace.avatarText}
                      </div>
                      <Box direction="Column">
                        <Text size="H4" style={{ fontWeight: 700 }}>
                          Server Settings
                        </Text>
                        <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                          {currentSpace.name} ({currentSpace.alias})
                        </Text>
                      </Box>
                    </Box>
                    <IconButton
                      type="button"
                      size="300"
                      variant="Surface"
                      aria-label="Close Space Settings"
                      onClick={() => setIsSpaceSettingsOpen(false)}
                    >
                      <Icon src={Icons.Cross} />
                    </IconButton>
                  </Box>

                  <Box direction="Column" gap="100">
                    <Text size="L400">Server Name</Text>
                    <Input
                      value={editSpaceName}
                      onChange={(e: any) => setEditSpaceName(e.target.value)}
                      variant="SurfaceVariant"
                      size="400"
                      radii="300"
                    />
                  </Box>

                  <Box direction="Column" gap="100">
                    <Text size="L400">Server Topic</Text>
                    <Input
                      value={editSpaceTopic}
                      onChange={(e: any) => setEditSpaceTopic(e.target.value)}
                      variant="SurfaceVariant"
                      size="400"
                      radii="300"
                    />
                  </Box>

                  {/* Upload Server Icon & Banner */}
                  <Box direction="Column" gap="100">
                    <Text size="L400">Server Icon &amp; Banner</Text>
                    <input
                      ref={editSpaceIconRef}
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) setEditSpaceAvatarUrl(await fileToDataUrl(f));
                        e.target.value = '';
                      }}
                    />
                    <input
                      ref={editSpaceBannerRef}
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) setEditSpaceBannerUrl(await fileToDataUrl(f));
                        e.target.value = '';
                      }}
                    />
                    <Box gap="200" alignItems="Center" wrap="Wrap">
                      {editSpaceAvatarUrl && (
                        <img
                          src={editSpaceAvatarUrl}
                          alt="Server icon"
                          style={{
                            width: toRem(34),
                            height: toRem(34),
                            borderRadius: toRem(8),
                            objectFit: 'cover',
                          }}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => editSpaceIconRef.current?.click()}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '8px 14px',
                          borderRadius: '10px',
                          border: '1px solid var(--tizi-border-subtle)',
                          backgroundColor: 'var(--tizi-bg-elevated)',
                          color: 'var(--tizi-text-primary)',
                          fontWeight: 600,
                          fontSize: '12.5px',
                          cursor: 'pointer',
                        }}
                      >
                        <Icon size="100" src={Icons.Photo} />
                        <span>Upload Icon</span>
                      </button>
                      {editSpaceAvatarUrl && (
                        <button
                          type="button"
                          onClick={() => setEditSpaceAvatarUrl('')}
                          style={{
                            padding: '8px 12px',
                            borderRadius: '10px',
                            border: '1px solid rgba(239, 68, 68, 0.35)',
                            backgroundColor: 'rgba(239, 68, 68, 0.12)',
                            color: '#EF4444',
                            fontWeight: 600,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          Remove Icon
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => editSpaceBannerRef.current?.click()}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '8px 14px',
                          borderRadius: '10px',
                          border: '1px solid var(--tizi-border-subtle)',
                          backgroundColor: 'var(--tizi-bg-elevated)',
                          color: 'var(--tizi-text-primary)',
                          fontWeight: 600,
                          fontSize: '12.5px',
                          cursor: 'pointer',
                        }}
                      >
                        <Icon size="100" src={Icons.Photo} />
                        <span>Upload Banner</span>
                      </button>
                      {(editSpaceBannerUrl || editSpaceBannerGradient) && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditSpaceBannerUrl('');
                            setEditSpaceBannerGradient('');
                          }}
                          style={{
                            padding: '8px 12px',
                            borderRadius: '10px',
                            border: '1px solid rgba(239, 68, 68, 0.35)',
                            backgroundColor: 'rgba(239, 68, 68, 0.12)',
                            color: '#EF4444',
                            fontWeight: 600,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          Clear Banner
                        </button>
                      )}
                    </Box>
                  </Box>

                  <Box direction="Column" gap="100">
                    <Text size="L400">Or Choose Banner Gradient</Text>
                    <Box gap="100" wrap="Wrap">
                      {BANNER_PRESETS.map((preset) => {
                        const active = editSpaceBannerGradient === preset.css;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setEditSpaceBannerGradient(preset.css)}
                            style={{
                              padding: '6px 12px',
                              borderRadius: '8px',
                              border: active
                                ? '1.5px solid var(--tizi-accent)'
                                : '1px solid var(--tizi-border-subtle)',
                              backgroundColor: active
                                ? 'var(--tizi-accent-soft)'
                                : 'var(--tizi-bg-elevated)',
                              color: active ? 'var(--tizi-accent)' : 'var(--tizi-text-primary)',
                              fontWeight: 600,
                              fontSize: '12px',
                              cursor: 'pointer',
                            }}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </Box>
                  </Box>

                  <Box justifyContent="SpaceBetween" alignItems="Center" style={{ marginTop: 4 }}>
                    {spaces.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => {
                          deleteSpaceById(currentSpace.spaceId);
                          setIsSpaceSettingsOpen(false);
                        }}
                        style={{
                          padding: '9px 14px',
                          borderRadius: '10px',
                          border: '1px solid rgba(239, 68, 68, 0.35)',
                          backgroundColor: 'rgba(239, 68, 68, 0.12)',
                          color: '#EF4444',
                          fontWeight: 700,
                          fontSize: '12.5px',
                          cursor: 'pointer',
                        }}
                      >
                        Delete Server
                      </button>
                    ) : (
                      <span />
                    )}
                    <Box gap="200">
                      <button
                        type="button"
                        onClick={() => setIsSpaceSettingsOpen(false)}
                        style={{
                          padding: '9px 16px',
                          borderRadius: '10px',
                          border: '1px solid var(--tizi-border-subtle)',
                          backgroundColor: 'var(--tizi-bg-elevated)',
                          color: 'var(--tizi-text-primary)',
                          fontWeight: 600,
                          fontSize: '13px',
                          cursor: 'pointer',
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        style={{
                          padding: '9px 18px',
                          borderRadius: '10px',
                          border: 'none',
                          backgroundColor: 'var(--tizi-accent)',
                          color: '#FFFFFF',
                          fontWeight: 700,
                          fontSize: '13px',
                          cursor: 'pointer',
                        }}
                      >
                        Save
                      </button>
                    </Box>
                  </Box>
                </Box>
              </form>
            </Dialog>
          )}
        </OverlayCenter>
      </Overlay>

      {/* 8. Stoat-Inspired Multi-Tab User Profile Card Modal */}
      <Overlay
        open={viewingProfileUser !== null}
        backdrop={<OverlayBackdrop onClick={() => setViewingProfileUser(null)} />}
      >
        <OverlayCenter>
          {viewingProfileUser && (() => {
            const presence = viewingProfileUser.presence || 'online';
            const presenceDotColor =
              presence === 'online'
                ? '#10B981'
                : presence === 'idle'
                  ? '#F59E0B'
                  : presence === 'dnd'
                    ? '#EF4444'
                    : '#6E7785';
            const presenceLabel =
              presence === 'online'
                ? 'Online'
                : presence === 'idle'
                  ? 'Idle'
                  : presence === 'dnd'
                    ? 'Do Not Disturb'
                    : 'Offline';
            const isSelf = currentUser?.userId === viewingProfileUser.userId;
            const assignedRoles = roles.filter((r) => (viewingProfileUser.roleIds || []).includes(r.roleId));
            const sharedSpaces = spaces.filter((s) => s.roomIds.length > 0);
            const sharedRooms = rooms.filter((r) => !r.isDirect);

            return (
              <Dialog
                variant="Surface"
                data-testid="user-profile-modal"
                style={{
                  width: '94vw',
                  maxWidth: toRem(510),
                  overflow: 'hidden',
                  borderRadius: '20px',
                  backgroundColor: 'var(--tizi-bg-popover)',
                  border: '1px solid var(--tizi-border-strong)',
                  boxShadow: 'var(--tizi-shadow-float)',
                }}
              >
                {/* Stoat Profile Hero Banner */}
                <Box
                  style={{
                    height: toRem(136),
                    background: viewingProfileUser.bannerUrl
                      ? `url(${viewingProfileUser.bannerUrl}) center/cover no-repeat`
                      : viewingProfileUser.bannerGradient ||
                        'linear-gradient(135deg, #E11D48 0%, #31102F 55%, #0F172A 100%)',
                    position: 'relative',
                  }}
                >
                  {/* Top-Right Badges & Close */}
                  <div
                    style={{
                      position: 'absolute',
                      top: 12,
                      right: 12,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <span
                      style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(10, 12, 16, 0.72)',
                        backdropFilter: 'blur(8px)',
                        border: '1px solid rgba(255,255,255,0.16)',
                        color: viewingProfileUser.powerLevel >= 100 ? '#F59E0B' : '#F2F4F8',
                        fontSize: '10.5px',
                        fontWeight: 800,
                        letterSpacing: '0.04em',
                      }}
                    >
                      {viewingProfileUser.powerLevel >= 100
                        ? '👑 SERVER OWNER · PL 100'
                        : viewingProfileUser.powerLevel >= 50
                          ? '🛡️ MODERATOR · PL 50'
                          : 'MEMBER'}
                    </span>
                    <IconButton
                      size="300"
                      variant="Surface"
                      aria-label="Close User Profile"
                      onClick={() => setViewingProfileUser(null)}
                      style={{
                        backgroundColor: 'rgba(10, 12, 16, 0.65)',
                        color: '#FFFFFF',
                        borderRadius: '999px',
                      }}
                    >
                      <Icon src={Icons.Cross} />
                    </IconButton>
                  </div>
                </Box>

                {/* Overlapping Stoat Avatar + Quick Action Bar */}
                <Box direction="Column" style={{ padding: '0 24px 22px' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-end',
                      justifyContent: 'space-between',
                      marginTop: '-42px',
                      marginBottom: '14px',
                      gap: '12px',
                      flexWrap: 'wrap',
                    }}
                  >
                    {/* Avatar with Presence Status Ring */}
                    <div
                      style={{
                        position: 'relative',
                        width: 84,
                        height: 84,
                        borderRadius: '50%',
                        backgroundColor: 'var(--tizi-bg-popover)',
                        padding: 5,
                        boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
                      }}
                    >
                      <div
                        style={{
                          width: '100%',
                          height: '100%',
                          borderRadius: '50%',
                          overflow: 'hidden',
                          backgroundColor: viewingProfileUser.avatarColor,
                          color: '#FFFFFF',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                          fontSize: '24px',
                        }}
                      >
                        {viewingProfileUser.avatarUrl ? (
                          <img
                            src={viewingProfileUser.avatarUrl}
                            alt={viewingProfileUser.displayName}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        ) : (
                          <span>{nameInitials(viewingProfileUser.displayName, 2)}</span>
                        )}
                      </div>
                      <span
                        title={presenceLabel}
                        style={{
                          position: 'absolute',
                          bottom: 3,
                          right: 3,
                          width: 20,
                          height: 20,
                          borderRadius: '50%',
                          backgroundColor: presenceDotColor,
                          border: '3.5px solid var(--tizi-bg-popover)',
                        }}
                      />
                    </div>

                    {/* Stoat Quick Action Toolbar */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        data-testid="profile-modal-mention-btn"
                        onClick={() => {
                          const targetUsername = viewingProfileUser.username;
                          setViewingProfileUser(null);
                          window.dispatchEvent(
                            new CustomEvent('tizi:insert-mention', {
                              detail: { username: targetUsername },
                            })
                          );
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '8px 13px',
                          borderRadius: '10px',
                          border: '1px solid var(--tizi-border-subtle)',
                          backgroundColor: 'var(--tizi-bg-elevated)',
                          color: 'var(--tizi-text-primary)',
                          fontWeight: 700,
                          fontSize: '12px',
                          cursor: 'pointer',
                        }}
                      >
                        <span style={{ color: 'var(--tizi-accent)', fontWeight: 800 }}>@</span>
                        <span>Mention</span>
                      </button>

                      {!isSelf && (
                        <button
                          type="button"
                          data-testid="profile-modal-verify-btn"
                          onClick={() => {
                            const target = viewingProfileUser;
                            setViewingProfileUser(null);
                            setVerifyingUser(target);
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '8px 13px',
                            borderRadius: '10px',
                            border: '1px solid var(--tizi-border-subtle)',
                            backgroundColor: 'var(--tizi-bg-elevated)',
                            color: 'var(--tizi-text-primary)',
                            fontWeight: 700,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          <Icon size="100" src={Icons.ShieldUser} />
                          <span>Verify E2EE</span>
                        </button>
                      )}

                      {isSelf ? (
                        <button
                          type="button"
                          data-testid="profile-modal-edit-btn"
                          onClick={() => {
                            setViewingProfileUser(null);
                            setSettingsTab('profile');
                            setIsSettingsOpen(true);
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '8px 15px',
                            borderRadius: '10px',
                            border: 'none',
                            backgroundColor: 'var(--tizi-accent)',
                            color: '#FFFFFF',
                            fontWeight: 700,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          <Icon size="100" src={Icons.Pencil} />
                          <span>Edit Profile</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-testid="profile-modal-dm-btn"
                          onClick={() => {
                            const target = viewingProfileUser;
                            setViewingProfileUser(null);
                            startDirectMessage(target);
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '8px 15px',
                            borderRadius: '10px',
                            border: 'none',
                            backgroundColor: 'var(--tizi-accent)',
                            color: '#FFFFFF',
                            fontWeight: 700,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          <Icon size="100" src={Icons.Message} />
                          <span>Message</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Identity Block (Display Name, Pronouns, Handle, Status Bubble) */}
                  <div
                    style={{
                      padding: '14px 16px',
                      borderRadius: '14px',
                      backgroundColor: 'var(--tizi-bg-sidebar)',
                      border: '1px solid var(--tizi-border-subtle)',
                      marginBottom: '12px',
                    }}
                  >
                    <Box alignItems="Center" justifyContent="SpaceBetween" gap="200" wrap="Wrap">
                      <Box alignItems="Center" gap="100" wrap="Wrap">
                        <Text size="H4" style={{ fontWeight: 800, color: 'var(--tizi-text-primary)' }}>
                          {viewingProfileUser.displayName}
                        </Text>
                        {viewingProfileUser.pronouns && (
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: '999px',
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              border: '1px solid var(--tizi-border-subtle)',
                              color: 'var(--tizi-text-secondary)',
                              fontSize: '11px',
                              fontWeight: 700,
                            }}
                          >
                            {viewingProfileUser.pronouns}
                          </span>
                        )}
                        {viewingProfileUser.verified && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 8px',
                              borderRadius: '999px',
                              backgroundColor: 'rgba(16, 185, 129, 0.14)',
                              border: '1px solid rgba(16, 185, 129, 0.35)',
                              color: '#10B981',
                              fontSize: '10.5px',
                              fontWeight: 700,
                            }}
                          >
                            ✓ E2EE Verified
                          </span>
                        )}
                      </Box>

                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          color: presenceDotColor,
                        }}
                      >
                        <span
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            backgroundColor: presenceDotColor,
                          }}
                        />
                        {presenceLabel}
                      </span>
                    </Box>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        marginTop: '4px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '12.5px',
                          fontWeight: 600,
                          color: 'var(--tizi-text-secondary)',
                        }}
                      >
                        @{viewingProfileUser.username}
                      </span>
                      <span style={{ color: 'var(--tizi-text-muted)' }}>·</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(viewingProfileUser.userId);
                          setCopiedProfileField('id');
                          setTimeout(() => setCopiedProfileField(null), 1500);
                        }}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: 'var(--tizi-text-muted)',
                          fontSize: '11.5px',
                          fontFamily: 'var(--tizi-font-mono)',
                          cursor: 'pointer',
                          padding: 0,
                        }}
                        title="Click to copy User ID"
                      >
                        {copiedProfileField === 'id' ? '✓ Copied User ID' : viewingProfileUser.userId}
                      </button>
                    </div>

                    {(viewingProfileUser.statusText || viewingProfileUser.statusEmoji) && (
                      <div
                        style={{
                          marginTop: '10px',
                          padding: '8px 12px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--tizi-bg-elevated)',
                          border: '1px solid var(--tizi-border-subtle)',
                          color: 'var(--tizi-text-primary)',
                          fontSize: '12.5px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        {viewingProfileUser.statusEmoji && (
                          <span style={{ fontSize: '14px' }}>{viewingProfileUser.statusEmoji}</span>
                        )}
                        <span>{viewingProfileUser.statusText}</span>
                      </div>
                    )}
                  </div>

                  {/* Stoat 3-Tab Profile Switcher */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 1fr)',
                      gap: '4px',
                      padding: '4px',
                      borderRadius: '11px',
                      backgroundColor: 'var(--tizi-bg-sidebar)',
                      border: '1px solid var(--tizi-border-subtle)',
                      marginBottom: '12px',
                    }}
                  >
                    {(
                      [
                        { id: 'about', label: 'About & Roles' },
                        { id: 'mutual', label: `Mutual (${sharedRooms.length})` },
                        { id: 'security', label: 'E2EE & Note' },
                      ] as const
                    ).map((t) => {
                      const active = profileModalTab === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          data-testid={`profile-modal-tab-${t.id}`}
                          onClick={() => setProfileModalTab(t.id)}
                          style={{
                            padding: '7px 8px',
                            borderRadius: '8px',
                            border: 'none',
                            backgroundColor: active ? 'var(--tizi-accent)' : 'transparent',
                            color: active ? '#FFFFFF' : 'var(--tizi-text-secondary)',
                            fontSize: '11.5px',
                            fontWeight: active ? 700 : 600,
                            cursor: 'pointer',
                          }}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* TAB 1: ABOUT & ROLES */}
                  {profileModalTab === 'about' && (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                        maxHeight: '250px',
                        overflowY: 'auto',
                      }}
                    >
                      <div
                        style={{
                          padding: '12px 14px',
                          borderRadius: '12px',
                          backgroundColor: 'var(--tizi-bg-sidebar)',
                          border: '1px solid var(--tizi-border-subtle)',
                        }}
                      >
                        <div
                          style={{
                            fontSize: '10px',
                            fontWeight: 800,
                            letterSpacing: '0.07em',
                            color: 'var(--tizi-text-muted)',
                            textTransform: 'uppercase',
                            marginBottom: '5px',
                          }}
                        >
                          About Me
                        </div>
                        <div
                          style={{
                            fontSize: '12.5px',
                            lineHeight: 1.5,
                            color: viewingProfileUser.bio
                              ? 'var(--tizi-text-primary)'
                              : 'var(--tizi-text-muted)',
                          }}
                        >
                          {viewingProfileUser.bio || 'No bio set yet.'}
                        </div>
                      </div>

                      {/* Server Roles */}
                      <div
                        style={{
                          padding: '12px 14px',
                          borderRadius: '12px',
                          backgroundColor: 'var(--tizi-bg-sidebar)',
                          border: '1px solid var(--tizi-border-subtle)',
                        }}
                      >
                        <div
                          style={{
                            fontSize: '10px',
                            fontWeight: 800,
                            letterSpacing: '0.07em',
                            color: 'var(--tizi-text-muted)',
                            textTransform: 'uppercase',
                            marginBottom: '8px',
                          }}
                        >
                          Roles &amp; Permissions
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                          {viewingProfileUser.powerLevel >= 100 && (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '4px 10px',
                                borderRadius: '999px',
                                backgroundColor: 'rgba(245, 158, 11, 0.14)',
                                border: '1px solid rgba(245, 158, 11, 0.35)',
                                color: '#F59E0B',
                                fontSize: '11.5px',
                                fontWeight: 700,
                              }}
                            >
                              <span
                                style={{
                                  width: 7,
                                  height: 7,
                                  borderRadius: '50%',
                                  backgroundColor: '#F59E0B',
                                }}
                              />
                              Server Owner
                            </span>
                          )}
                          {assignedRoles.map((r) => (
                            <span
                              key={r.roleId}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '4px 10px',
                                borderRadius: '999px',
                                backgroundColor: 'var(--tizi-bg-elevated)',
                                border: '1px solid var(--tizi-border-subtle)',
                                color: 'var(--tizi-text-primary)',
                                fontSize: '11.5px',
                                fontWeight: 700,
                              }}
                            >
                              <span
                                style={{
                                  width: 7,
                                  height: 7,
                                  borderRadius: '50%',
                                  backgroundColor: r.color,
                                }}
                              />
                              {r.name}
                            </span>
                          ))}
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '4px 10px',
                              borderRadius: '999px',
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              border: '1px solid var(--tizi-border-subtle)',
                              color: 'var(--tizi-text-secondary)',
                              fontSize: '11.5px',
                              fontWeight: 600,
                            }}
                          >
                            Power Level {viewingProfileUser.powerLevel}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: MUTUAL CHANNELS & SERVERS */}
                  {profileModalTab === 'mutual' && (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        maxHeight: '250px',
                        overflowY: 'auto',
                      }}
                    >
                      <div
                        style={{
                          padding: '10px 12px',
                          borderRadius: '12px',
                          backgroundColor: 'var(--tizi-bg-sidebar)',
                          border: '1px solid var(--tizi-border-subtle)',
                        }}
                      >
                        <div
                          style={{
                            fontSize: '10px',
                            fontWeight: 800,
                            letterSpacing: '0.07em',
                            color: 'var(--tizi-text-muted)',
                            textTransform: 'uppercase',
                            marginBottom: '6px',
                          }}
                        >
                          Mutual Servers ({sharedSpaces.length})
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                          {sharedSpaces.map((sp) => (
                            <button
                              key={sp.spaceId}
                              type="button"
                              onClick={() => {
                                setSelectedSpaceId(sp.spaceId);
                                setViewingProfileUser(null);
                              }}
                              style={{
                                padding: '5px 10px',
                                borderRadius: '8px',
                                border: '1px solid var(--tizi-border-subtle)',
                                backgroundColor: 'var(--tizi-bg-elevated)',
                                color: 'var(--tizi-text-primary)',
                                fontSize: '11.5px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {sp.name}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div
                        style={{
                          padding: '10px 12px',
                          borderRadius: '12px',
                          backgroundColor: 'var(--tizi-bg-sidebar)',
                          border: '1px solid var(--tizi-border-subtle)',
                        }}
                      >
                        <div
                          style={{
                            fontSize: '10px',
                            fontWeight: 800,
                            letterSpacing: '0.07em',
                            color: 'var(--tizi-text-muted)',
                            textTransform: 'uppercase',
                            marginBottom: '6px',
                          }}
                        >
                          Mutual Channels ({sharedRooms.length})
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          {sharedRooms.slice(0, 6).map((rm) => (
                            <button
                              key={rm.roomId}
                              type="button"
                              onClick={() => {
                                setSelectedRoomId(rm.roomId);
                                setViewingProfileUser(null);
                              }}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '6px 10px',
                                borderRadius: '8px',
                                border: 'none',
                                backgroundColor:
                                  rm.roomId === selectedRoomId
                                    ? 'var(--tizi-accent-soft)'
                                    : 'var(--tizi-bg-elevated)',
                                color: 'var(--tizi-text-primary)',
                                fontSize: '12px',
                                fontWeight: 600,
                                cursor: 'pointer',
                                textAlign: 'left',
                              }}
                            >
                              <span># {rm.name}</span>
                              <span style={{ fontSize: '11px', color: 'var(--tizi-text-muted)' }}>
                                Jump →
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 3: E2EE SECURITY & PRIVATE NOTE */}
                  {profileModalTab === 'security' && (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                        maxHeight: '250px',
                        overflowY: 'auto',
                      }}
                    >
                      <div
                        style={{
                          padding: '12px 14px',
                          borderRadius: '12px',
                          backgroundColor: 'var(--tizi-bg-sidebar)',
                          border: '1px solid var(--tizi-border-subtle)',
                        }}
                      >
                        <Box alignItems="Center" justifyContent="SpaceBetween" style={{ marginBottom: '6px' }}>
                          <span
                            style={{
                              fontSize: '10px',
                              fontWeight: 800,
                              letterSpacing: '0.07em',
                              color: 'var(--tizi-text-muted)',
                              textTransform: 'uppercase',
                            }}
                          >
                            E2EE Device Identity ({viewingProfileUser.deviceId})
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(viewingProfileUser.fingerprint);
                              setCopiedProfileField('fp');
                              setTimeout(() => setCopiedProfileField(null), 1500);
                            }}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: 'var(--tizi-accent)',
                              fontSize: '11px',
                              fontWeight: 700,
                              cursor: 'pointer',
                              padding: 0,
                            }}
                          >
                            {copiedProfileField === 'fp' ? '✓ Copied' : 'Copy Key'}
                          </button>
                        </Box>
                        <div
                          style={{
                            padding: '8px 10px',
                            borderRadius: '8px',
                            backgroundColor: 'var(--tizi-bg-canvas)',
                            border: '1px solid var(--tizi-border-subtle)',
                            fontFamily: 'var(--tizi-font-mono)',
                            fontSize: '11px',
                            color: 'var(--tizi-text-secondary)',
                            wordBreak: 'break-all',
                          }}
                        >
                          {viewingProfileUser.fingerprint}
                        </div>
                      </div>

                      <div
                        style={{
                          padding: '12px 14px',
                          borderRadius: '12px',
                          backgroundColor: 'var(--tizi-bg-sidebar)',
                          border: '1px solid var(--tizi-border-subtle)',
                        }}
                      >
                        <div
                          style={{
                            fontSize: '10px',
                            fontWeight: 800,
                            letterSpacing: '0.07em',
                            color: 'var(--tizi-text-muted)',
                            textTransform: 'uppercase',
                            marginBottom: '6px',
                          }}
                        >
                          Private Note (Only visible to you)
                        </div>
                        <textarea
                          value={profileModalNote}
                          onChange={(e) => {
                            const next = e.target.value;
                            setProfileModalNote(next);
                            try {
                              localStorage.setItem(
                                `tizi_user_note_${viewingProfileUser.userId}`,
                                next
                              );
                            } catch {
                              // ignore storage quota
                            }
                          }}
                          placeholder={`Click to add a private note for @${viewingProfileUser.username}...`}
                          rows={2}
                          style={{
                            width: '100%',
                            padding: '8px 10px',
                            borderRadius: '8px',
                            border: '1px solid var(--tizi-border-subtle)',
                            backgroundColor: 'var(--tizi-bg-canvas)',
                            color: 'var(--tizi-text-primary)',
                            fontSize: '12px',
                            resize: 'vertical',
                            fontFamily: 'inherit',
                          }}
                        />
                      </div>
                    </div>
                  )}
                </Box>
              </Dialog>
            );
          })()}
        </OverlayCenter>
      </Overlay>

      {/* 9. Telegram-Inspired Multi-Account Switcher Modal */}
      <Overlay
        open={isAccountSwitcherOpen}
        backdrop={<OverlayBackdrop onClick={() => setIsAccountSwitcherOpen(false)} />}
      >
        <OverlayCenter>
          <Dialog
            variant="Surface"
            style={{
              width: '92vw',
              maxWidth: toRem(480),
              padding: '24px',
              borderRadius: '18px',
              backgroundColor: 'var(--tizi-bg-popover)',
              border: '1px solid var(--tizi-border-strong)',
              boxShadow: 'var(--tizi-shadow-float)',
            }}
          >
            <Box direction="Column" gap="300">
              <Box alignItems="Center" justifyContent="SpaceBetween">
                <Box direction="Column">
                  <Text size="H4" style={{ fontWeight: 700 }}>
                    Switch Account
                  </Text>
                  <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                    Instant multi-account session switcher
                  </Text>
                </Box>
                <IconButton
                  size="300"
                  variant="Surface"
                  aria-label="Close Account Switcher"
                  onClick={() => setIsAccountSwitcherOpen(false)}
                >
                  <Icon src={Icons.Cross} />
                </IconButton>
              </Box>

              {savedAccounts.length > 0 && (
                <Box direction="Column" gap="100">
                  <Text size="L400" style={{ color: 'var(--tizi-text-muted)' }}>
                    CONNECTED ACCOUNTS ({savedAccounts.length})
                  </Text>
                  {savedAccounts.map((acc) => {
                    const isCurrent = currentUser?.userId === acc.userId;
                    return (
                      <div
                        key={acc.userId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '12px',
                          padding: '10px 12px',
                          borderRadius: '12px',
                          backgroundColor: isCurrent
                            ? 'var(--tizi-accent-soft)'
                            : 'var(--tizi-bg-elevated)',
                          border: isCurrent
                            ? '1px solid var(--tizi-accent-border)'
                            : '1px solid var(--tizi-border-subtle)',
                        }}
                      >
                        <Box alignItems="Center" gap="200" style={{ minWidth: 0 }}>
                          <div style={{ position: 'relative', width: 38, height: 38, flexShrink: 0 }}>
                            <div
                              style={{
                                width: 38,
                                height: 38,
                                borderRadius: '50%',
                                backgroundColor: acc.avatarColor,
                                color: '#FFFFFF',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 700,
                                fontSize: '13px',
                              }}
                            >
                              {nameInitials(acc.displayName, 2)}
                            </div>
                            {isCurrent && (
                              <span
                                style={{
                                  position: 'absolute',
                                  right: -2,
                                  bottom: -2,
                                  width: 14,
                                  height: 14,
                                  borderRadius: '50%',
                                  backgroundColor: '#10B981',
                                  border: '2px solid var(--tizi-bg-popover)',
                                }}
                              />
                            )}
                          </div>
                          <Box direction="Column" style={{ minWidth: 0 }}>
                            <Text size="T300" truncate style={{ fontWeight: 700 }}>
                              {acc.displayName}
                            </Text>
                            <Text size="T200" truncate style={{ color: 'var(--tizi-text-muted)' }}>
                              {acc.userId}
                            </Text>
                          </Box>
                        </Box>

                        {isCurrent ? (
                          <span
                            style={{
                              padding: '4px 10px',
                              borderRadius: '8px',
                              backgroundColor: 'rgba(16, 185, 129, 0.16)',
                              color: '#10B981',
                              fontSize: '11.5px',
                              fontWeight: 700,
                            }}
                          >
                            Active ✓
                          </span>
                        ) : (
                          <Box alignItems="Center" gap="100">
                            <button
                              type="button"
                              onClick={async () => {
                                setAccError('');
                                try {
                                  await switchAccount(acc.token || acc.userId);
                                  setIsAccountSwitcherOpen(false);
                                } catch (err) {
                                  setAccMode('login');
                                  setAccUsername(acc.username);
                                  setAccError(
                                    err instanceof Error
                                      ? err.message
                                      : 'Session expired. Please enter password to sign in.'
                                  );
                                }
                              }}
                              style={{
                                padding: '6px 14px',
                                borderRadius: '8px',
                                border: 'none',
                                backgroundColor: 'var(--tizi-accent)',
                                color: '#FFFFFF',
                                fontWeight: 700,
                                fontSize: '12px',
                                cursor: 'pointer',
                              }}
                            >
                              Switch
                            </button>
                            <IconButton
                              type="button"
                              size="300"
                              variant="Surface"
                              radii="300"
                              aria-label={`Remove ${acc.displayName}`}
                              onClick={() => removeSavedAccount(acc.userId)}
                            >
                              <Icon size="50" src={Icons.Cross} />
                            </IconButton>
                          </Box>
                        )}
                      </div>
                    );
                  })}
                </Box>
              )}

              <Line variant="Surface" size="300" />

              <form onSubmit={handleQuickAccountSubmit}>
                <Box direction="Column" gap="200">
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '4px',
                      padding: '4px',
                      borderRadius: '10px',
                      backgroundColor: 'var(--tizi-bg-elevated)',
                      border: '1px solid var(--tizi-border-subtle)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setAccMode('register');
                        setAccError('');
                      }}
                      style={{
                        padding: '7px 10px',
                        borderRadius: '7px',
                        border: 'none',
                        backgroundColor:
                          accMode === 'register' ? 'var(--tizi-accent)' : 'transparent',
                        color: accMode === 'register' ? '#FFFFFF' : 'var(--tizi-text-secondary)',
                        fontWeight: 600,
                        fontSize: '12.5px',
                        cursor: 'pointer',
                      }}
                    >
                      + New Account
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAccMode('login');
                        setAccError('');
                      }}
                      style={{
                        padding: '7px 10px',
                        borderRadius: '7px',
                        border: 'none',
                        backgroundColor: accMode === 'login' ? 'var(--tizi-accent)' : 'transparent',
                        color: accMode === 'login' ? '#FFFFFF' : 'var(--tizi-text-secondary)',
                        fontWeight: 600,
                        fontSize: '12.5px',
                        cursor: 'pointer',
                      }}
                    >
                      Existing Account
                    </button>
                  </div>

                  <Input
                    value={accUsername}
                    onChange={(e: any) => setAccUsername(e.target.value)}
                    placeholder="Username"
                    variant="SurfaceVariant"
                    size="400"
                    radii="300"
                  />
                  {accMode === 'register' && (
                    <Input
                      value={accDisplayName}
                      onChange={(e: any) => setAccDisplayName(e.target.value)}
                      placeholder="Display Name"
                      variant="SurfaceVariant"
                      size="400"
                      radii="300"
                    />
                  )}
                  <Input
                    type="password"
                    value={accPassword}
                    onChange={(e: any) => setAccPassword(e.target.value)}
                    placeholder="Password (min 4 chars)"
                    variant="SurfaceVariant"
                    size="400"
                    radii="300"
                  />
                  {accMode === 'register' && securityPolicy?.requireRegistrationKey && (
                    <Input
                      value={accRegKey}
                      onChange={(e: any) => setAccRegKey(e.target.value)}
                      placeholder="Registration Key (Required by Admin)"
                      variant="SurfaceVariant"
                      size="400"
                      radii="300"
                      style={{ fontFamily: 'monospace' }}
                    />
                  )}

                  {accError && (
                    <Text size="T200" style={{ color: color.Critical.Main }}>
                      {accError}
                    </Text>
                  )}

                  <Box justifyContent="SpaceBetween" alignItems="Center" style={{ marginTop: 4 }}>
                    <button
                      type="button"
                      onClick={async () => {
                        setIsAccountSwitcherOpen(false);
                        await logoutAccount();
                      }}
                      style={{
                        padding: '9px 14px',
                        borderRadius: '10px',
                        border: '1px solid rgba(239, 68, 68, 0.35)',
                        backgroundColor: 'rgba(239, 68, 68, 0.12)',
                        color: '#EF4444',
                        fontWeight: 700,
                        fontSize: '12.5px',
                        cursor: 'pointer',
                      }}
                    >
                      Log Out
                    </button>
                    <button
                      type="submit"
                      style={{
                        padding: '9px 18px',
                        borderRadius: '10px',
                        border: 'none',
                        backgroundColor: 'var(--tizi-accent)',
                        color: '#FFFFFF',
                        fontWeight: 700,
                        fontSize: '12.5px',
                        cursor: 'pointer',
                      }}
                    >
                      {accMode === 'register' ? 'Create & Switch' : 'Sign In & Switch'}
                    </button>
                  </Box>
                </Box>
              </form>
            </Box>
          </Dialog>
        </OverlayCenter>
      </Overlay>

      {/* 10. Stoat-Style Full Settings Studio Modal */}
      <Overlay
        open={isSettingsOpen}
        backdrop={<OverlayBackdrop onClick={() => setIsSettingsOpen(false)} />}
      >
        <OverlayCenter>
          <style>{`
            @media (max-width: 768px) {
              .tizi-settings-dialog {
                width: 100vw !important;
                max-width: 100vw !important;
                height: 100vh !important;
                max-height: 100vh !important;
                border-radius: 0 !important;
                border: none !important;
              }
              .tizi-settings-layout {
                flex-direction: column !important;
              }
              .tizi-settings-sidebar {
                width: 100% !important;
                max-height: 120px !important;
                padding: 10px 12px !important;
                border-right: none !important;
                border-bottom: 1px solid rgba(255,255,255,0.08) !important;
                overflow-x: auto !important;
                overflow-y: hidden !important;
              }
              .tizi-settings-sidebar-inner {
                flex-direction: row !important;
                align-items: center !important;
                gap: 6px !important;
                width: max-content !important;
              }
              .tizi-settings-sidebar-inner > div {
                display: none !important;
              }
              .tizi-settings-sidebar-inner button {
                width: auto !important;
                white-space: nowrap !important;
                margin-bottom: 0 !important;
                padding: 7px 11px !important;
              }
            }
          `}</style>
          <Dialog
            className="tizi-settings-dialog"
            variant="Surface"
            style={{
              width: '96vw',
              maxWidth: toRem(1040),
              height: '90vh',
              maxHeight: toRem(760),
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              borderRadius: '18px',
              backgroundColor: '#181A20',
              border: '1px solid rgba(255,255,255,0.08)',
              boxShadow: '0 28px 70px rgba(0,0,0,0.68)',
            }}
          >
            <Box className="tizi-settings-layout" grow="Yes" style={{ minHeight: 0, height: '100%' }}>
              {/* Stoat Left Navigation Sidebar (#24262E) */}
              <Box
                className="tizi-settings-sidebar"
                shrink="No"
                direction="Column"
                justifyContent="SpaceBetween"
                style={{
                  width: toRem(248),
                  padding: '22px 16px',
                  backgroundColor: '#24262E',
                  borderRight: '1px solid rgba(255,255,255,0.05)',
                  overflowY: 'auto',
                }}
              >
                <Box className="tizi-settings-sidebar-inner" direction="Column" gap="100">
                  {/* Top Stoat My Account Card Button (#3B4268) */}
                  {currentUser && (
                    <button
                      type="button"
                      onClick={() => setSettingsTab('my-account')}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        width: '100%',
                        padding: '10px 12px',
                        marginBottom: '12px',
                        borderRadius: '10px',
                        border: 'none',
                        backgroundColor:
                          settingsTab === 'my-account' ? '#3B4268' : 'rgba(255,255,255,0.04)',
                        color: '#FFFFFF',
                        cursor: 'pointer',
                        textAlign: 'left',
                        transition: 'background-color 120ms ease',
                      }}
                    >
                      <div
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: '50%',
                          overflow: 'hidden',
                          backgroundColor: '#9F9CF7',
                          color: '#FFFFFF',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                          fontSize: '13px',
                          flexShrink: 0,
                        }}
                      >
                        {profileAvatarUrl || currentUser.avatarUrl ? (
                          <img
                            src={profileAvatarUrl || currentUser.avatarUrl}
                            alt={currentUser.displayName}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        ) : (
                          <span>{nameInitials(currentUser.displayName, 2)}</span>
                        )}
                      </div>
                      <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                        <span
                          style={{
                            fontSize: '11.5px',
                            fontWeight: 700,
                            color: '#D1D5DB',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {currentUser.username}
                        </span>
                        <span
                          style={{
                            fontSize: '14.5px',
                            fontWeight: 700,
                            color: '#FFFFFF',
                            lineHeight: 1.2,
                          }}
                        >
                          My Account
                        </span>
                      </div>
                    </button>
                  )}

                  <div style={{ padding: '6px 10px 4px' }}>
                    <span
                      style={{
                        color: '#8E929E',
                        fontSize: '11px',
                        letterSpacing: '0.06em',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                      }}
                    >
                      USER SETTINGS
                    </span>
                  </div>

                  {(
                    [
                      { id: 'profile', label: 'Profile', icon: Icons.User },
                      { id: 'security', label: 'Sessions', icon: Icons.ShieldLock },
                    ] as const
                  ).map((item) => {
                    const active = settingsTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSettingsTab(item.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px',
                          width: '100%',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: active ? '#3B4268' : 'transparent',
                          color: active ? '#FFFFFF' : '#D1D5DB',
                          fontWeight: active ? 700 : 600,
                          fontSize: '14px',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <Icon size="100" src={item.icon} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}

                  <div style={{ padding: '14px 10px 4px' }}>
                    <span
                      style={{
                        color: '#8E929E',
                        fontSize: '11px',
                        letterSpacing: '0.06em',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                      }}
                    >
                      TIZI
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSettingsTab('keybinds')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: 'transparent',
                      color: '#D1D5DB',
                      fontWeight: 600,
                      fontSize: '14px',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <Icon size="100" src={Icons.Terminal} />
                    <span>My Bots</span>
                  </button>

                  <div style={{ padding: '14px 10px 4px' }}>
                    <span
                      style={{
                        color: '#8E929E',
                        fontSize: '11px',
                        letterSpacing: '0.06em',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                      }}
                    >
                      CLIENT SETTINGS
                    </span>
                  </div>

                  {(
                    [
                      { id: 'voice', label: 'Voice & Video', icon: Icons.Mic },
                      { id: 'appearance', label: 'Appearance', icon: Icons.Sun },
                      { id: 'keybinds', label: 'Notifications & Keys', icon: Icons.Bell },
                    ] as const
                  ).map((item) => {
                    const active = settingsTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSettingsTab(item.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px',
                          width: '100%',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: active ? '#3B4268' : 'transparent',
                          color: active ? '#FFFFFF' : '#D1D5DB',
                          fontWeight: active ? 700 : 600,
                          fontSize: '14px',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <Icon size="100" src={item.icon} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </Box>

                <Box direction="Column" gap="200" style={{ marginTop: '16px' }}>
                  <div style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.06)' }} />
                  <button
                    type="button"
                    onClick={async () => {
                      setIsSettingsOpen(false);
                      await logoutAccount();
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: 'rgba(239, 68, 68, 0.12)',
                      color: '#F87171',
                      fontWeight: 700,
                      fontSize: '13.5px',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <Icon size="100" src={Icons.Cross} />
                    <span>Log Out</span>
                  </button>
                </Box>
              </Box>

              {/* Right Content Stage (#181A20) */}
              <Box
                grow="Yes"
                direction="Column"
                style={{
                  position: 'relative',
                  minWidth: 0,
                  minHeight: 0,
                  height: '100%',
                  backgroundColor: '#181A20',
                }}
              >
                {/* Stoat Floating Circular Close Button + ESC Caption */}
                <div
                  style={{
                    position: 'absolute',
                    top: '26px',
                    right: '28px',
                    zIndex: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <button
                    type="button"
                    aria-label="Close Settings"
                    onClick={() => setIsSettingsOpen(false)}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: '50%',
                      border: 'none',
                      backgroundColor: '#353849',
                      color: '#E5E7EB',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <Icon size="100" src={Icons.Cross} />
                  </button>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 800,
                      color: '#D1D5DB',
                      letterSpacing: '0.04em',
                    }}
                  >
                    ESC
                  </span>
                </div>

                <Scroll variant="Surface" size="300" visibility="Hover" hideTrack>
                  <Box
                    direction="Column"
                    gap="400"
                    style={{ padding: '32px 84px 40px 40px', maxWidth: 780 }}
                  >
                    {/* TAB 0: STOAT MY ACCOUNT OVERVIEW (image_9f65446a.png) */}
                    {settingsTab === 'my-account' && currentUser && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                        {/* Top Hero Card (#3B4268) */}
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '18px',
                            padding: '22px 26px',
                            borderRadius: '18px',
                            backgroundColor: '#3B4268',
                            backgroundImage:
                              profileBannerUrl || currentUser.bannerUrl
                                ? `linear-gradient(rgba(59, 66, 104, 0.82), rgba(59, 66, 104, 0.92)), url(${
                                    profileBannerUrl || currentUser.bannerUrl
                                  })`
                                : undefined,
                            backgroundSize: 'cover',
                            backgroundPosition: 'center',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
                            <div
                              onClick={() => setSettingsTab('profile')}
                              title="Edit avatar & profile"
                              style={{
                                width: 72,
                                height: 72,
                                borderRadius: '50%',
                                overflow: 'hidden',
                                backgroundColor: '#9F9CF7',
                                color: '#FFFFFF',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 800,
                                fontSize: '24px',
                                cursor: 'pointer',
                                flexShrink: 0,
                              }}
                            >
                              {profileAvatarUrl || currentUser.avatarUrl ? (
                                <img
                                  src={profileAvatarUrl || currentUser.avatarUrl}
                                  alt={currentUser.displayName}
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                              ) : (
                                <span>{nameInitials(currentUser.displayName, 2)}</span>
                              )}
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              <div
                                style={{
                                  fontSize: '20px',
                                  fontWeight: 800,
                                  color: '#FFFFFF',
                                  lineHeight: 1.2,
                                }}
                              >
                                {currentUser.displayName}
                              </div>
                              <div
                                style={{
                                  fontSize: '14px',
                                  fontWeight: 600,
                                  color: '#D1D5DB',
                                }}
                              >
                                {currentUser.username}#
                                {String(
                                  Math.abs(
                                    currentUser.userId
                                      .split('')
                                      .reduce((acc, c) => acc + c.charCodeAt(0), 2300)
                                  ) % 9000 + 1000
                                )}
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                                <div
                                  title="Verified tizi Member"
                                  style={{
                                    width: 32,
                                    height: 30,
                                    borderRadius: '10px',
                                    backgroundColor: 'rgba(255, 255, 255, 0.65)',
                                    color: '#1E2029',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '14px',
                                    fontWeight: 800,
                                  }}
                                >
                                  🎂
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Lavender Pencil Button (#A5B4FC) */}
                          <button
                            type="button"
                            aria-label="Edit Profile"
                            title="Edit Profile"
                            onClick={() => setSettingsTab('profile')}
                            style={{
                              width: 44,
                              height: 44,
                              borderRadius: '12px',
                              border: 'none',
                              backgroundColor: '#A5B4FC',
                              color: '#1E2029',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              flexShrink: 0,
                            }}
                          >
                            <Icon size="200" src={Icons.Pencil} />
                          </button>
                        </div>

                        {/* Group 1: Username, Email, Password (#353849) */}
                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '2px',
                            borderRadius: '16px',
                            overflow: 'hidden',
                          }}
                        >
                          {/* Username Row */}
                          <button
                            type="button"
                            onClick={() => setSettingsTab('profile')}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              width: '100%',
                              padding: '16px 20px',
                              backgroundColor: '#353849',
                              border: 'none',
                              color: '#FFFFFF',
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                              <div
                                style={{
                                  width: 36,
                                  height: 36,
                                  borderRadius: '50%',
                                  backgroundColor: '#111217',
                                  color: '#FFFFFF',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontWeight: 800,
                                  fontSize: '16px',
                                }}
                              >
                                @
                              </div>
                              <div>
                                <div style={{ fontSize: '14px', fontWeight: 700, color: '#E5E7EB' }}>
                                  Username
                                </div>
                                <div style={{ fontSize: '13px', color: '#D1D5DB', marginTop: '2px' }}>
                                  {currentUser.username}
                                </div>
                              </div>
                            </div>
                            <span style={{ color: '#D1D5DB', fontSize: '18px' }}>›</span>
                          </button>

                          {/* Email Row */}
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              width: '100%',
                              padding: '16px 20px',
                              backgroundColor: '#353849',
                              color: '#FFFFFF',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                              <div
                                style={{
                                  width: 36,
                                  height: 36,
                                  borderRadius: '50%',
                                  backgroundColor: '#111217',
                                  color: '#FFFFFF',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: '15px',
                                }}
                              >
                                ✉️
                              </div>
                              <div>
                                <div style={{ fontSize: '14px', fontWeight: 700, color: '#E5E7EB' }}>
                                  Email
                                </div>
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    fontSize: '13px',
                                    color: '#D1D5DB',
                                    marginTop: '2px',
                                  }}
                                >
                                  <span>
                                    {revealAccountEmail
                                      ? `${currentUser.username}@tizi.local`
                                      : '•••••••••••@•••••••••••'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setRevealAccountEmail((v) => !v)}
                                    style={{
                                      border: 'none',
                                      background: 'transparent',
                                      color: '#FFFFFF',
                                      fontWeight: 700,
                                      fontSize: '12.5px',
                                      cursor: 'pointer',
                                      padding: 0,
                                    }}
                                  >
                                    {revealAccountEmail ? 'Hide' : 'Reveal'}
                                  </button>
                                </div>
                              </div>
                            </div>
                            <span style={{ color: '#D1D5DB', fontSize: '18px' }}>›</span>
                          </div>

                          {/* Password Row */}
                          <button
                            type="button"
                            onClick={() => setSettingsTab('security')}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              width: '100%',
                              padding: '16px 20px',
                              backgroundColor: '#353849',
                              border: 'none',
                              color: '#FFFFFF',
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                              <div
                                style={{
                                  width: 36,
                                  height: 36,
                                  borderRadius: '50%',
                                  backgroundColor: '#111217',
                                  color: '#FFFFFF',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: '12px',
                                  fontWeight: 800,
                                }}
                              >
                                ***
                              </div>
                              <div>
                                <div style={{ fontSize: '14px', fontWeight: 700, color: '#E5E7EB' }}>
                                  Password
                                </div>
                                <div style={{ fontSize: '13px', color: '#D1D5DB', marginTop: '2px' }}>
                                  •••••••••
                                </div>
                              </div>
                            </div>
                            <span style={{ color: '#D1D5DB', fontSize: '18px' }}>›</span>
                          </button>
                        </div>

                        {/* Group 2: Recovery Codes & Authenticator App (#353849) */}
                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '2px',
                            borderRadius: '16px',
                            overflow: 'hidden',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => setShowRecoveryCodes((v) => !v)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              width: '100%',
                              padding: '16px 20px',
                              backgroundColor: '#353849',
                              border: 'none',
                              color: '#FFFFFF',
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                              <div
                                style={{
                                  width: 36,
                                  height: 36,
                                  borderRadius: '50%',
                                  backgroundColor: '#111217',
                                  color: '#FFFFFF',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <Icon size="100" src={Icons.ShieldUser} />
                              </div>
                              <div>
                                <div style={{ fontSize: '14px', fontWeight: 700, color: '#E5E7EB' }}>
                                  Recovery Codes
                                </div>
                                <div style={{ fontSize: '12.5px', color: '#D1D5DB', marginTop: '2px' }}>
                                  Configure a way to get back into your account in case your 2FA is lost
                                </div>
                              </div>
                            </div>
                            <span style={{ color: '#D1D5DB', fontSize: '14px' }}>
                              {showRecoveryCodes ? '⌃' : '⌄'}
                            </span>
                          </button>

                          {showRecoveryCodes && (
                            <div
                              style={{
                                padding: '14px 20px',
                                backgroundColor: '#2B2E3D',
                                color: '#D1D5DB',
                                fontSize: '12px',
                                fontFamily: 'monospace',
                              }}
                            >
                              E2EE Recovery Key Fingerprint: {currentUser.fingerprint}
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => setSettingsTab('security')}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              width: '100%',
                              padding: '16px 20px',
                              backgroundColor: '#353849',
                              border: 'none',
                              color: '#FFFFFF',
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                              <div
                                style={{
                                  width: 36,
                                  height: 36,
                                  borderRadius: '50%',
                                  backgroundColor: '#111217',
                                  color: '#FFFFFF',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <Icon size="100" src={Icons.Lock} />
                              </div>
                              <div>
                                <div style={{ fontSize: '14px', fontWeight: 700, color: '#E5E7EB' }}>
                                  Authenticator App
                                </div>
                                <div style={{ fontSize: '12.5px', color: '#D1D5DB', marginTop: '2px' }}>
                                  Configure one-time password authentication
                                </div>
                              </div>
                            </div>
                            <span style={{ color: '#D1D5DB', fontSize: '14px' }}>⌄</span>
                          </button>
                        </div>

                        {/* Group 3: Disable Account & Delete Account (#353849) */}
                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '2px',
                            borderRadius: '16px',
                            overflow: 'hidden',
                          }}
                        >
                          <button
                            type="button"
                            onClick={async () => {
                              setIsSettingsOpen(false);
                              await logoutAccount();
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              width: '100%',
                              padding: '16px 20px',
                              backgroundColor: '#353849',
                              border: 'none',
                              color: '#FFFFFF',
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                              <div
                                style={{
                                  width: 36,
                                  height: 36,
                                  borderRadius: '50%',
                                  backgroundColor: '#111217',
                                  color: '#F87171',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontWeight: 800,
                                }}
                              >
                                ⊘
                              </div>
                              <div>
                                <div style={{ fontSize: '14px', fontWeight: 700, color: '#E5E7EB' }}>
                                  Disable Account
                                </div>
                                <div style={{ fontSize: '12.5px', color: '#D1D5DB', marginTop: '2px' }}>
                                  You won&apos;t be able to access your account unless you contact
                                  support - however, your data will not be deleted.
                                </div>
                              </div>
                            </div>
                            <span style={{ color: '#D1D5DB', fontSize: '18px' }}>›</span>
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              setIsSettingsOpen(false);
                              await logoutAccount();
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              width: '100%',
                              padding: '16px 20px',
                              backgroundColor: '#353849',
                              border: 'none',
                              color: '#FFFFFF',
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                              <div
                                style={{
                                  width: 36,
                                  height: 36,
                                  borderRadius: '50%',
                                  backgroundColor: '#111217',
                                  color: '#F87171',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <Icon size="100" src={Icons.Delete} />
                              </div>
                              <div>
                                <div style={{ fontSize: '14px', fontWeight: 700, color: '#E5E7EB' }}>
                                  Delete Account
                                </div>
                                <div style={{ fontSize: '12.5px', color: '#D1D5DB', marginTop: '2px' }}>
                                  Your account and all of your data (including your messages and
                                  friends list) will be queued for deletion. A confirmation email
                                  will be sent - you can cancel this within 7 days
                                </div>
                              </div>
                            </div>
                            <span style={{ color: '#D1D5DB', fontSize: '18px' }}>›</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* TAB 1: MY PROFILE STUDIO */}
                    {settingsTab === 'profile' && (
                      <Box wrap="Wrap" gap="400" alignItems="Start">
                        {/* Hidden File Inputs for Avatar & Banner */}
                        <input
                          ref={profileAvatarRef}
                          type="file"
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (f) setProfileAvatarUrl(await fileToDataUrl(f));
                            e.target.value = '';
                          }}
                        />
                        <input
                          ref={profileBannerRef}
                          type="file"
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (f) setProfileBannerUrl(await fileToDataUrl(f));
                            e.target.value = '';
                          }}
                        />

                        {/* Left Studio Column: Visual Avatar/Banner Cards & Identity Fields */}
                        <Box
                          grow="Yes"
                          direction="Column"
                          gap="300"
                          style={{ minWidth: toRem(270), flex: '1 1 300px' }}
                        >
                          {/* Side-by-Side Square Avatar & Banner Upload Cards */}
                          <Box direction="Column" gap="100">
                            <Text size="L400">Avatar &amp; Banner Studio</Text>
                            <Box gap="200" wrap="Wrap">
                              {/* Square Avatar Upload Tile */}
                              <div
                                role="button"
                                tabIndex={0}
                                aria-label="Upload Avatar"
                                onClick={() => profileAvatarRef.current?.click()}
                                onKeyDown={(e: any) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    profileAvatarRef.current?.click();
                                  }
                                }}
                                style={{
                                  width: 112,
                                  height: 112,
                                  borderRadius: '12px',
                                  backgroundColor: 'var(--tizi-bg-elevated)',
                                  border: '1px solid var(--tizi-border-subtle)',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '6px',
                                  cursor: 'pointer',
                                  position: 'relative',
                                }}
                              >
                                <div
                                  style={{
                                    width: 60,
                                    height: 60,
                                    borderRadius: '50%',
                                    overflow: 'hidden',
                                    backgroundColor: currentUser?.avatarColor || '#E11D48',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    position: 'relative',
                                  }}
                                >
                                  {profileAvatarUrl ? (
                                    <img
                                      src={profileAvatarUrl}
                                      alt={profileName}
                                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                    />
                                  ) : (
                                    <Text size="H5" style={{ color: '#FFFFFF', fontWeight: 700 }}>
                                      {nameInitials(profileName || 'U')}
                                    </Text>
                                  )}
                                  <span
                                    style={{
                                      position: 'absolute',
                                      inset: 0,
                                      backgroundColor: 'rgba(0, 0, 0, 0.35)',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      color: '#FFFFFF',
                                    }}
                                  >
                                    <Icon size="100" src={Icons.Plus} />
                                  </span>
                                </div>
                                <Text
                                  size="T200"
                                  style={{ color: 'var(--tizi-text-secondary)', fontSize: '11px' }}
                                >
                                  Avatar
                                </Text>
                              </div>

                              {/* Square Banner Upload Tile */}
                              <div
                                role="button"
                                tabIndex={0}
                                aria-label="Upload Banner"
                                onClick={() => profileBannerRef.current?.click()}
                                onKeyDown={(e: any) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    profileBannerRef.current?.click();
                                  }
                                }}
                                style={{
                                  width: 112,
                                  height: 112,
                                  borderRadius: '12px',
                                  backgroundColor: 'var(--tizi-bg-elevated)',
                                  border: '1px solid var(--tizi-border-subtle)',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '6px',
                                  cursor: 'pointer',
                                  position: 'relative',
                                }}
                              >
                                <div
                                  style={{
                                    width: 76,
                                    height: 60,
                                    borderRadius: '8px',
                                    overflow: 'hidden',
                                    background: profileBannerUrl
                                      ? `url(${profileBannerUrl}) center/cover no-repeat`
                                      : profileBannerGradient ||
                                        'linear-gradient(135deg, #E11D48 0%, #9F1239 100%)',
                                    border: '1px dashed rgba(255, 255, 255, 0.25)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: '#FFFFFF',
                                  }}
                                >
                                  <Icon size="100" src={Icons.Plus} />
                                </div>
                                <Text
                                  size="T200"
                                  style={{ color: 'var(--tizi-text-secondary)', fontSize: '11px' }}
                                >
                                  Banner Image
                                </Text>
                              </div>
                            </Box>

                            {(profileAvatarUrl || profileBannerUrl || profileBannerGradient) && (
                              <Box gap="100" wrap="Wrap" style={{ marginTop: '4px' }}>
                                {profileAvatarUrl && (
                                  <button
                                    type="button"
                                    aria-label="Remove Avatar"
                                    onClick={() => setProfileAvatarUrl('')}
                                    style={{
                                      padding: '6px 12px',
                                      borderRadius: '8px',
                                      border: '1px solid var(--tizi-border-subtle)',
                                      backgroundColor: 'var(--tizi-bg-elevated)',
                                      color: 'var(--tizi-text-secondary)',
                                      fontWeight: 600,
                                      fontSize: '12px',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    Reset Avatar
                                  </button>
                                )}
                                {(profileBannerUrl || profileBannerGradient) && (
                                  <button
                                    type="button"
                                    aria-label="Clear Banner"
                                    onClick={() => {
                                      setProfileBannerUrl('');
                                      setProfileBannerGradient('');
                                    }}
                                    style={{
                                      padding: '6px 12px',
                                      borderRadius: '8px',
                                      border: '1px solid var(--tizi-border-subtle)',
                                      backgroundColor: 'var(--tizi-bg-elevated)',
                                      color: 'var(--tizi-text-secondary)',
                                      fontWeight: 600,
                                      fontSize: '12px',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    Reset Banner
                                  </button>
                                )}
                              </Box>
                            )}
                          </Box>

                          {/* Banner Color Bar & Presets */}
                          <Box direction="Column" gap="100">
                            <Text size="L400">Banner Color &amp; Atmosphere</Text>
                            <div
                              style={{
                                height: 38,
                                borderRadius: '8px',
                                background:
                                  profileBannerGradient ||
                                  'linear-gradient(135deg, #E11D48 0%, #9F1239 100%)',
                                border: '1px solid rgba(255, 255, 255, 0.12)',
                              }}
                            />
                            <Box gap="100" wrap="Wrap">
                              {BANNER_PRESETS.map((preset) => {
                                const active = profileBannerGradient === preset.css;
                                return (
                                  <button
                                    key={preset.id}
                                    type="button"
                                    onClick={() => setProfileBannerGradient(preset.css)}
                                    style={{
                                      padding: '6px 12px',
                                      borderRadius: '8px',
                                      border: active
                                        ? '1.5px solid var(--tizi-accent)'
                                        : '1px solid var(--tizi-border-subtle)',
                                      backgroundColor: active
                                        ? 'var(--tizi-accent-soft)'
                                        : 'var(--tizi-bg-elevated)',
                                      color: active
                                        ? 'var(--tizi-accent)'
                                        : 'var(--tizi-text-primary)',
                                      fontWeight: 600,
                                      fontSize: '12px',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    {preset.label}
                                  </button>
                                );
                              })}
                            </Box>
                          </Box>

                          <Box direction="Column" gap="100">
                            <Text size="L400">Display Name</Text>
                            <Input
                              value={profileName}
                              onChange={(e: any) => setProfileName(e.target.value)}
                              aria-label="Profile Display Name"
                              variant="SurfaceVariant"
                              size="400"
                              radii="300"
                            />
                          </Box>

                          <Box direction="Column" gap="100">
                            <Text size="L400">Pronouns</Text>
                            <Input
                              value={profilePronouns}
                              onChange={(e: any) => setProfilePronouns(e.target.value)}
                              placeholder="e.g. they/them, he/him, she/her"
                              aria-label="Profile Pronouns"
                              variant="SurfaceVariant"
                              size="400"
                              radii="300"
                            />
                          </Box>

                          <Box direction="Column" gap="100">
                            <Text size="L400">Online Presence</Text>
                            <Box wrap="Wrap" gap="100">
                              {(
                                [
                                  { id: 'online', label: 'Online', dot: '#23A55A' },
                                  { id: 'idle', label: 'Idle', dot: '#F0B232' },
                                  { id: 'dnd', label: 'Do Not Disturb', dot: '#F23F43' },
                                  { id: 'offline', label: 'Invisible', dot: '#80848E' },
                                ] as const
                              ).map((st) => {
                                const active = profilePresence === st.id;
                                return (
                                  <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => setProfilePresence(st.id)}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      padding: '7px 12px',
                                      borderRadius: '8px',
                                      border: active
                                        ? '1.5px solid var(--tizi-accent)'
                                        : '1px solid var(--tizi-border-subtle)',
                                      backgroundColor: active
                                        ? 'var(--tizi-accent-soft)'
                                        : 'var(--tizi-bg-elevated)',
                                      color: active
                                        ? 'var(--tizi-accent)'
                                        : 'var(--tizi-text-primary)',
                                      fontWeight: 600,
                                      fontSize: '12px',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    <span
                                      style={{
                                        width: 8,
                                        height: 8,
                                        borderRadius: '50%',
                                        backgroundColor: st.dot,
                                        display: 'inline-block',
                                      }}
                                    />
                                    <span>{st.label}</span>
                                  </button>
                                );
                              })}
                            </Box>
                          </Box>

                          <Box direction="Column" gap="100">
                            <Text size="L400">Custom Status Bubble</Text>
                            <Box gap="100" alignItems="Center">
                              <Box style={{ width: toRem(68) }} direction="Column">
                                <Input
                                  value={profileStatusEmoji}
                                  onChange={(e: any) => setProfileStatusEmoji(e.target.value)}
                                  placeholder="⚡"
                                  aria-label="Status Emoji"
                                  variant="SurfaceVariant"
                                  size="400"
                                  radii="300"
                                />
                              </Box>
                              <Box grow="Yes" direction="Column">
                                <Input
                                  value={profileStatusText}
                                  onChange={(e: any) => setProfileStatusText(e.target.value)}
                                  placeholder="What have you been listening to?"
                                  aria-label="Profile Status Message"
                                  variant="SurfaceVariant"
                                  size="400"
                                  radii="300"
                                />
                              </Box>
                            </Box>
                          </Box>

                          <Box direction="Column" gap="100">
                            <Text size="L400">About Me / Bio</Text>
                            <Input
                              value={profileBio}
                              onChange={(e: any) => setProfileBio(e.target.value)}
                              placeholder="Describe yourself in a few words..."
                              aria-label="Profile Bio"
                              variant="SurfaceVariant"
                              size="400"
                              radii="300"
                            />
                          </Box>
                        </Box>

                        {/* Center/Right Live Profile Card Preview */}
                        <Box
                          direction="Column"
                          gap="200"
                          style={{ width: toRem(310), flexShrink: 0 }}
                        >
                          <Text
                            size="L400"
                            style={{ color: 'var(--tizi-text-muted)', fontWeight: 700 }}
                          >
                            LIVE PROFILE CARD
                          </Text>
                          <Box
                            direction="Column"
                            style={{
                              borderRadius: '16px',
                              overflow: 'hidden',
                              backgroundColor: 'var(--tizi-bg-sidebar)',
                              border: '1px solid var(--tizi-border-subtle)',
                              boxShadow: 'var(--tizi-shadow-float)',
                            }}
                          >
                            {/* Banner with overlay camera icon */}
                            <div
                              style={{
                                height: toRem(104),
                                background: profileBannerUrl
                                  ? `url(${profileBannerUrl}) center/cover no-repeat`
                                  : profileBannerGradient ||
                                    'linear-gradient(135deg, #E11D48 0%, #9F1239 100%)',
                                position: 'relative',
                              }}
                            >
                              <Box
                                gap="100"
                                alignItems="Center"
                                style={{ position: 'absolute', top: 8, right: 8, zIndex: 10 }}
                              >
                                <IconButton
                                  type="button"
                                  size="400"
                                  radii="Pill"
                                  variant="Surface"
                                  aria-label="Change banner image"
                                  title="Change Banner"
                                  onClick={() => profileBannerRef.current?.click()}
                                >
                                  <Icon size="50" src={Icons.Photo} />
                                </IconButton>
                              </Box>
                            </div>

                            {/* Avatar + Status Thought-Bubble + Identity Details */}
                            <Box
                              direction="Column"
                              gap="200"
                              style={{
                                padding: `0 ${config.space.S300} ${config.space.S300}`,
                                marginTop: toRem(-38),
                              }}
                            >
                              <Box alignItems="End" justifyContent="SpaceBetween" gap="200">
                                <div
                                  style={{
                                    position: 'relative',
                                    width: toRem(76),
                                    height: toRem(76),
                                    flexShrink: 0,
                                  }}
                                >
                                  <Avatar
                                    size="400"
                                    radii="Pill"
                                    style={{
                                      width: toRem(76),
                                      height: toRem(76),
                                      border: '5px solid var(--tizi-bg-sidebar)',
                                      overflow: 'hidden',
                                      position: 'relative',
                                    }}
                                  >
                                    {profileAvatarUrl ? (
                                      <img
                                        src={profileAvatarUrl}
                                        alt={profileName}
                                        style={{
                                          width: '100%',
                                          height: '100%',
                                          objectFit: 'cover',
                                        }}
                                      />
                                    ) : (
                                      <Box
                                        alignItems="Center"
                                        justifyContent="Center"
                                        style={{
                                          width: '100%',
                                          height: '100%',
                                          backgroundColor:
                                            currentUser?.avatarColor || '#E11D48',
                                          color: '#FFFFFF',
                                          fontWeight: 800,
                                        }}
                                      >
                                        <Text size="H4">{nameInitials(profileName || 'U')}</Text>
                                      </Box>
                                    )}
                                  </Avatar>

                                  <IconButton
                                    type="button"
                                    size="300"
                                    radii="Pill"
                                    variant="Primary"
                                    aria-label="Upload Avatar Photo"
                                    title="Change Photo"
                                    style={{
                                      position: 'absolute',
                                      top: -2,
                                      right: -2,
                                      width: toRem(24),
                                      height: toRem(24),
                                      zIndex: 10,
                                      border: '2px solid var(--tizi-bg-sidebar)',
                                    }}
                                    onClick={() => profileAvatarRef.current?.click()}
                                  >
                                    <Icon size="50" src={Icons.Photo} />
                                  </IconButton>

                                  <span
                                    style={{
                                      position: 'absolute',
                                      right: 2,
                                      bottom: 2,
                                      width: 16,
                                      height: 16,
                                      borderRadius: '50%',
                                      backgroundColor:
                                        profilePresence === 'online'
                                          ? '#23A55A'
                                          : profilePresence === 'idle'
                                          ? '#F0B232'
                                          : profilePresence === 'dnd'
                                          ? '#F23F43'
                                          : '#80848E',
                                      border: '3px solid var(--tizi-bg-sidebar)',
                                    }}
                                  />
                                </div>

                                {/* Thought-Bubble Status Preview */}
                                <div
                                  style={{
                                    flex: 1,
                                    padding: '8px 10px',
                                    borderRadius: '12px',
                                    backgroundColor: 'var(--tizi-bg-elevated)',
                                    border: '1px solid var(--tizi-border-subtle)',
                                    fontSize: '12px',
                                    color:
                                      profileStatusText || profileStatusEmoji
                                        ? 'var(--tizi-text-primary)'
                                        : 'var(--tizi-text-muted)',
                                    fontStyle:
                                      profileStatusText || profileStatusEmoji
                                        ? 'normal'
                                        : 'italic',
                                  }}
                                >
                                  {profileStatusText || profileStatusEmoji
                                    ? `${profileStatusEmoji ? `${profileStatusEmoji} ` : ''}${profileStatusText}`
                                    : '+ What have you been listening to?'}
                                </div>
                              </Box>

                              <Box direction="Column" gap="100">
                                <Text
                                  size="H4"
                                  style={{ color: 'var(--tizi-text-primary)', fontWeight: 800 }}
                                >
                                  {profileName || 'Display Name'}
                                </Text>
                                <Box alignItems="Center" gap="100" wrap="Wrap">
                                  <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                                    {currentUser?.username || 'user'}
                                  </Text>
                                  {profilePronouns && (
                                    <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                                      · {profilePronouns}
                                    </Text>
                                  )}
                                  <span
                                    style={{
                                      fontSize: '10px',
                                      fontWeight: 700,
                                      padding: '2px 6px',
                                      borderRadius: '5px',
                                      backgroundColor: 'var(--tizi-accent-soft)',
                                      color: 'var(--tizi-accent)',
                                      border: '1px solid var(--tizi-accent-border)',
                                    }}
                                  >
                                    OWNER
                                  </span>
                                </Box>
                              </Box>

                              <Line variant="Surface" size="300" />

                              <Box direction="Column" gap="100">
                                <Text
                                  size="L400"
                                  style={{
                                    color: 'var(--tizi-text-muted)',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                  }}
                                >
                                  BIO
                                </Text>
                                <Text size="T200" style={{ color: 'var(--tizi-text-secondary)' }}>
                                  {profileBio || 'Describe yourself in a few words...'}
                                </Text>
                              </Box>

                              <Box direction="Column" gap="100">
                                <Text
                                  size="L400"
                                  style={{
                                    color: 'var(--tizi-text-muted)',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                  }}
                                >
                                  DEVICE FINGERPRINT
                                </Text>
                                <Text
                                  size="T200"
                                  style={{
                                    color: 'var(--tizi-text-muted)',
                                    fontFamily: 'monospace',
                                    fontSize: '11px',
                                  }}
                                >
                                  {currentUser?.deviceId || 'TIZI-NODE'}
                                </Text>
                              </Box>
                            </Box>
                          </Box>

                          <button
                            type="button"
                            onClick={async () => {
                              await updateCurrentUserProfile({
                                displayName: profileName,
                                pronouns: profilePronouns,
                                statusEmoji: profileStatusEmoji,
                                statusText: profileStatusText,
                                presence: profilePresence,
                                bio: profileBio,
                                avatarUrl: profileAvatarUrl || '',
                                bannerUrl: profileBannerUrl || '',
                                bannerGradient: profileBannerGradient,
                              });
                              setProfileSavedNotice(true);
                              setTimeout(() => setProfileSavedNotice(false), 2200);
                            }}
                            style={{
                              width: '100%',
                              padding: '11px 16px',
                              borderRadius: '10px',
                              border: 'none',
                              backgroundColor: 'var(--tizi-accent)',
                              color: '#FFFFFF',
                              fontWeight: 700,
                              fontSize: '13.5px',
                              cursor: 'pointer',
                            }}
                          >
                            {profileSavedNotice ? 'Profile Saved ✓' : 'Save Profile Changes'}
                          </button>
                        </Box>
                      </Box>
                    )}

                    {/* TAB 2: APPEARANCE & DENSITY */}
                    {settingsTab === 'appearance' && (
                      <Box direction="Column" gap="400">
                        {/* Live Message Preview Box */}
                        <div
                          style={{
                            padding: '16px',
                            borderRadius: '14px',
                            backgroundColor: 'var(--tizi-bg-elevated)',
                            border: '1px solid var(--tizi-border-subtle)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '10px',
                          }}
                        >
                          <Text
                            size="L400"
                            style={{ color: 'var(--tizi-text-muted)', fontWeight: 700 }}
                          >
                            LIVE CHAT RENDERING PREVIEW
                          </Text>
                          <Box
                            direction="Column"
                            style={{
                              padding: '12px 14px',
                              borderRadius: '12px',
                              backgroundColor: 'var(--tizi-bg-canvas)',
                              border: '1px solid var(--tizi-border-subtle)',
                            }}
                          >
                            <Box alignItems="Center" gap="200">
                              <div
                                style={{
                                  width: 28,
                                  height: 28,
                                  borderRadius: '50%',
                                  backgroundColor: currentUser?.avatarColor || '#85E0BA',
                                  color: '#1A1A1A',
                                  fontWeight: 700,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: '12px',
                                }}
                              >
                                {nameInitials(currentUser?.displayName || 'T')}
                              </div>
                              <Text size="T300" style={{ fontWeight: 700 }}>
                                {currentUser?.displayName || 'You'}
                              </Text>
                              <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                                12:42 PM
                              </Text>
                            </Box>
                            <div
                              style={{
                                fontSize: `${chatFontScale}px`,
                                marginTop: '4px',
                                lineHeight: 1.46,
                              }}
                            >
                              Designing a clean, soulful workspace with <b>{messageLayout}</b> layout
                              at <b>{chatFontScale}px</b> font scale.
                            </div>
                            <div
                              style={{
                                fontSize: `${chatFontScale}px`,
                                marginTop: `${Math.max(2, messageSpacing)}px`,
                                opacity: 0.85,
                              }}
                            >
                              Every setting updates immediately across your session.
                            </div>
                          </Box>
                        </div>

                        {/* Global Theme Selector */}
                        <Box direction="Column" gap="200">
                          <Box alignItems="Center" justifyContent="SpaceBetween">
                            <Text size="L400">Workspace Color Theme</Text>
                            <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                              Applies across all rails, channels, chat canvas, modals, and admin
                              panels
                            </Text>
                          </Box>
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                              gap: '10px',
                            }}
                          >
                            {TIZI_THEMES.map((t) => {
                              const isSelected = themeId === t.id;
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  data-testid={`settings-theme-${t.id}`}
                                  aria-pressed={isSelected}
                                  onClick={() => setThemeId(t.id)}
                                  style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'flex-start',
                                    gap: '6px',
                                    padding: '10px 12px',
                                    borderRadius: '10px',
                                    cursor: 'pointer',
                                    backgroundColor: isSelected
                                      ? 'var(--tizi-accent-soft)'
                                      : 'var(--tizi-bg-elevated)',
                                    border: isSelected
                                      ? '1.5px solid var(--tizi-accent)'
                                      : '1px solid var(--tizi-border-subtle)',
                                    color: 'var(--tizi-text-primary)',
                                    textAlign: 'left',
                                  }}
                                >
                                  <Box
                                    alignItems="Center"
                                    justifyContent="SpaceBetween"
                                    style={{ width: '100%' }}
                                  >
                                    <span
                                      style={{
                                        width: 20,
                                        height: 20,
                                        borderRadius: '50%',
                                        backgroundColor: t.swatch,
                                        border: '2px solid rgba(128,128,128,0.45)',
                                        display: 'inline-block',
                                      }}
                                    />
                                    {isSelected && (
                                      <span
                                        style={{
                                          fontSize: '11px',
                                          fontWeight: 700,
                                          color: 'var(--tizi-accent)',
                                        }}
                                      >
                                        Active ✓
                                      </span>
                                    )}
                                  </Box>
                                  <span style={{ fontSize: '13px', fontWeight: 700 }}>
                                    {t.label}
                                  </span>
                                  <span
                                    style={{
                                      fontSize: '11px',
                                      color: 'var(--tizi-text-muted)',
                                    }}
                                  >
                                    {t.badge}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </Box>

                        {/* Brand Accent Color Studio */}
                        <Box direction="Column" gap="200">
                          <Text size="L400">Studio Accent Color</Text>
                          <Box gap="200" wrap="Wrap">
                            {[
                              { hex: '#0DBD8B', label: 'Element Emerald' },
                              { hex: '#2563EB', label: 'Cobalt Blue' },
                              { hex: '#D97706', label: 'Warm Amber' },
                              { hex: '#7C3AED', label: 'Royal Violet' },
                              { hex: '#E11D48', label: 'Crimson Rose' },
                            ].map((acc) => {
                              const active = accentColor === acc.hex;
                              return (
                                <button
                                  key={acc.hex}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => setAccentColor(acc.hex)}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    padding: '8px 14px',
                                    borderRadius: '10px',
                                    border: active
                                      ? `1.5px solid ${acc.hex}`
                                      : '1px solid var(--tizi-border-subtle)',
                                    backgroundColor: active
                                      ? 'var(--tizi-accent-soft)'
                                      : 'var(--tizi-bg-elevated)',
                                    color: 'var(--tizi-text-primary)',
                                    fontWeight: active ? 700 : 600,
                                    fontSize: '12.5px',
                                    cursor: 'pointer',
                                  }}
                                >
                                  <span
                                    style={{
                                      width: 12,
                                      height: 12,
                                      borderRadius: '50%',
                                      backgroundColor: acc.hex,
                                      border: '1px solid rgba(255,255,255,0.4)',
                                      display: 'inline-block',
                                    }}
                                  />
                                  <span>{acc.label}</span>
                                </button>
                              );
                            })}
                          </Box>
                        </Box>

                        {/* Message Layout Selector */}
                        <Box direction="Column" gap="200">
                          <Text size="L400">Message Display Layout</Text>
                          <Box gap="200" wrap="Wrap">
                            {(
                              [
                                { id: 'modern', label: 'Modern (Cozy Avatars)' },
                                { id: 'compact', label: 'Compact (IRC)' },
                                { id: 'bubble', label: 'Chat Bubbles' },
                              ] as Array<{ id: MessageLayoutMode; label: string }>
                            ).map((m) => {
                              const active = messageLayout === m.id;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => setMessageLayout(m.id)}
                                  style={{
                                    padding: '9px 16px',
                                    borderRadius: '10px',
                                    border: active
                                      ? '1.5px solid var(--tizi-accent)'
                                      : '1px solid var(--tizi-border-subtle)',
                                    backgroundColor: active
                                      ? 'var(--tizi-accent)'
                                      : 'var(--tizi-bg-elevated)',
                                    color: active ? '#FFFFFF' : 'var(--tizi-text-primary)',
                                    fontWeight: 700,
                                    fontSize: '12.5px',
                                    cursor: 'pointer',
                                  }}
                                >
                                  {m.label}
                                </button>
                              );
                            })}
                          </Box>
                        </Box>

                        {/* Customizable Menu Sizes (Left Navigation & Right Drawer) */}
                        <Box wrap="Wrap" gap="300">
                          <div
                            style={{
                              flex: '1 1 240px',
                              padding: '16px',
                              borderRadius: '14px',
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              border: '1px solid var(--tizi-border-subtle)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '8px',
                            }}
                          >
                            <Box justifyContent="SpaceBetween" alignItems="Center">
                              <Text size="L400">Left Menu Width</Text>
                              <Box alignItems="Center" gap="100">
                                <Text size="T200">
                                  <b>{leftPanelWidth}px</b>
                                </Text>
                                <button
                                  type="button"
                                  onClick={() => setLeftPanelWidth(264)}
                                  style={{
                                    padding: '4px 10px',
                                    borderRadius: '6px',
                                    border: '1px solid var(--tizi-border-subtle)',
                                    backgroundColor: 'var(--tizi-bg-sidebar)',
                                    color: 'var(--tizi-text-secondary)',
                                    fontSize: '11.5px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Reset
                                </button>
                              </Box>
                            </Box>
                            <input
                              type="range"
                              min={200}
                              max={420}
                              step={4}
                              value={leftPanelWidth}
                              aria-label="Left Menu Width"
                              onChange={(e: any) => setLeftPanelWidth(Number(e.target.value))}
                              style={{ width: '100%', accentColor: 'var(--tizi-accent)' }}
                            />
                            <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                              Drag the right edge of the channel list or adjust here (200px to
                              420px).
                            </Text>
                          </div>

                          <div
                            style={{
                              flex: '1 1 240px',
                              padding: '16px',
                              borderRadius: '14px',
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              border: '1px solid var(--tizi-border-subtle)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '8px',
                            }}
                          >
                            <Box justifyContent="SpaceBetween" alignItems="Center">
                              <Text size="L400">Right Info &amp; People Width</Text>
                              <Box alignItems="Center" gap="100">
                                <Text size="T200">
                                  <b>{rightDrawerWidth}px</b>
                                </Text>
                                <button
                                  type="button"
                                  onClick={() => setRightDrawerWidth(284)}
                                  style={{
                                    padding: '4px 10px',
                                    borderRadius: '6px',
                                    border: '1px solid var(--tizi-border-subtle)',
                                    backgroundColor: 'var(--tizi-bg-sidebar)',
                                    color: 'var(--tizi-text-secondary)',
                                    fontSize: '11.5px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Reset
                                </button>
                              </Box>
                            </Box>
                            <input
                              type="range"
                              min={220}
                              max={460}
                              step={4}
                              value={rightDrawerWidth}
                              aria-label="Right Drawer Width"
                              onChange={(e: any) => setRightDrawerWidth(Number(e.target.value))}
                              style={{ width: '100%', accentColor: 'var(--tizi-accent)' }}
                            />
                            <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                              Drag the left edge of the members drawer or adjust here (220px to
                              460px).
                            </Text>
                          </div>
                        </Box>

                        {/* Font Scale & Spacing Sliders */}
                        <Box wrap="Wrap" gap="300">
                          <div
                            style={{
                              flex: '1 1 240px',
                              padding: '16px',
                              borderRadius: '14px',
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              border: '1px solid var(--tizi-border-subtle)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '8px',
                            }}
                          >
                            <Box justifyContent="SpaceBetween">
                              <Text size="L400">Chat Font Scaling</Text>
                              <Text size="T200">
                                <b>{chatFontScale}px</b>
                              </Text>
                            </Box>
                            <input
                              type="range"
                              min={12}
                              max={20}
                              step={1}
                              value={chatFontScale}
                              onChange={(e: any) => setChatFontScale(Number(e.target.value))}
                              style={{ width: '100%', accentColor: 'var(--tizi-accent)' }}
                            />
                            <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                              Adjusts timeline &amp; composer text size (default 15px).
                            </Text>
                          </div>

                          <div
                            style={{
                              flex: '1 1 240px',
                              padding: '16px',
                              borderRadius: '14px',
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              border: '1px solid var(--tizi-border-subtle)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '8px',
                            }}
                          >
                            <Box justifyContent="SpaceBetween">
                              <Text size="L400">Message Group Spacing</Text>
                              <Text size="T200">
                                <b>{messageSpacing}px</b>
                              </Text>
                            </Box>
                            <input
                              type="range"
                              min={0}
                              max={16}
                              step={2}
                              value={messageSpacing}
                              onChange={(e: any) => setMessageSpacing(Number(e.target.value))}
                              style={{ width: '100%', accentColor: 'var(--tizi-accent)' }}
                            />
                            <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                              Vertical breathing room between message groups.
                            </Text>
                          </div>
                        </Box>

                        {/* Accessibility Toggles */}
                        <Box direction="Column" gap="200">
                          <Text size="L400">Accessibility &amp; Contrast</Text>
                          <Box wrap="Wrap" gap="200">
                            <button
                              type="button"
                              onClick={() => setHighContrast(!highContrast)}
                              style={{
                                padding: '9px 16px',
                                borderRadius: '10px',
                                border: highContrast
                                  ? '1.5px solid var(--tizi-accent)'
                                  : '1px solid var(--tizi-border-subtle)',
                                backgroundColor: highContrast
                                  ? 'var(--tizi-accent-soft)'
                                  : 'var(--tizi-bg-elevated)',
                                color: highContrast
                                  ? 'var(--tizi-accent)'
                                  : 'var(--tizi-text-primary)',
                                fontWeight: 700,
                                fontSize: '12.5px',
                                cursor: 'pointer',
                              }}
                            >
                              {highContrast ? '✓ ' : ''}High Contrast Mode
                            </button>
                            <button
                              type="button"
                              onClick={() => setReducedMotion(!reducedMotion)}
                              style={{
                                padding: '9px 16px',
                                borderRadius: '10px',
                                border: reducedMotion
                                  ? '1.5px solid var(--tizi-accent)'
                                  : '1px solid var(--tizi-border-subtle)',
                                backgroundColor: reducedMotion
                                  ? 'var(--tizi-accent-soft)'
                                  : 'var(--tizi-bg-elevated)',
                                color: reducedMotion
                                  ? 'var(--tizi-accent)'
                                  : 'var(--tizi-text-primary)',
                                fontWeight: 700,
                                fontSize: '12.5px',
                                cursor: 'pointer',
                              }}
                            >
                              {reducedMotion ? '✓ ' : ''}Reduced Motion (Skip Intro)
                            </button>
                          </Box>
                        </Box>
                      </Box>
                    )}

                    {/* TAB 3: VOICE & AUDIO (Real WebAudio & MediaDevices Hardware Pipeline) */}
                    {settingsTab === 'voice' && (
                      <Box direction="Column" gap="400">
                        {/* Hardware Input & Output Device Selectors */}
                        <Box wrap="Wrap" gap="300">
                          <div
                            style={{
                              flex: '1 1 240px',
                              padding: '16px',
                              borderRadius: '14px',
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              border: '1px solid var(--tizi-border-subtle)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '8px',
                            }}
                          >
                            <Text size="L400">Input Device (Microphone)</Text>
                            <select
                              value={selectedInputDeviceId}
                              onChange={(e: any) => setSelectedInputDeviceId(e.target.value)}
                              aria-label="Microphone Input Device"
                              style={{
                                width: '100%',
                                padding: '8px 10px',
                                borderRadius: '8px',
                                backgroundColor: 'var(--tizi-bg-input)',
                                color: 'var(--tizi-text-primary)',
                                border: '1px solid var(--tizi-border-subtle)',
                                fontSize: '13px',
                              }}
                            >
                              <option value="default">
                                System Default Microphone ({audioInputDevices.length} detected)
                              </option>
                              {audioInputDevices.map((dev, i) => (
                                <option key={dev.deviceId || i} value={dev.deviceId}>
                                  {dev.label || `Microphone #${i + 1}`}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div
                            style={{
                              flex: '1 1 240px',
                              padding: '16px',
                              borderRadius: '14px',
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              border: '1px solid var(--tizi-border-subtle)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '8px',
                            }}
                          >
                            <Text size="L400">Output Device (Speakers / Headphones)</Text>
                            <select
                              value={selectedOutputDeviceId}
                              onChange={(e: any) => setSelectedOutputDeviceId(e.target.value)}
                              aria-label="Audio Output Device"
                              style={{
                                width: '100%',
                                padding: '8px 10px',
                                borderRadius: '8px',
                                backgroundColor: 'var(--tizi-bg-input)',
                                color: 'var(--tizi-text-primary)',
                                border: '1px solid var(--tizi-border-subtle)',
                                fontSize: '13px',
                              }}
                            >
                              <option value="default">
                                System Default Output ({audioOutputDevices.length} detected)
                              </option>
                              {audioOutputDevices.map((dev, i) => (
                                <option key={dev.deviceId || i} value={dev.deviceId}>
                                  {dev.label || `Audio Output #${i + 1}`}
                                </option>
                              ))}
                            </select>
                          </div>
                        </Box>

                        <Box wrap="Wrap" gap="300">
                          <div
                            style={{
                              flex: '1 1 240px',
                              padding: '16px',
                              borderRadius: '14px',
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              border: '1px solid var(--tizi-border-subtle)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '8px',
                            }}
                          >
                            <Box justifyContent="SpaceBetween">
                              <Text size="L400">Input Sensitivity / Gain</Text>
                              <Text size="T200">
                                <b>{inputVolume}%</b>
                              </Text>
                            </Box>
                            <input
                              type="range"
                              min={0}
                              max={200}
                              value={inputVolume}
                              onChange={(e: any) => setInputVolume(Number(e.target.value))}
                              style={{ width: '100%', accentColor: 'var(--tizi-accent)' }}
                            />
                          </div>

                          <div
                            style={{
                              flex: '1 1 240px',
                              padding: '16px',
                              borderRadius: '14px',
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              border: '1px solid var(--tizi-border-subtle)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '8px',
                            }}
                          >
                            <Box justifyContent="SpaceBetween">
                              <Text size="L400">Output / Call Volume</Text>
                              <Text size="T200">
                                <b>{outputVolume}%</b>
                              </Text>
                            </Box>
                            <input
                              type="range"
                              min={0}
                              max={200}
                              value={outputVolume}
                              onChange={(e: any) => setOutputVolume(Number(e.target.value))}
                              style={{ width: '100%', accentColor: 'var(--tizi-accent)' }}
                            />
                          </div>
                        </Box>

                        {/* Real Hardware WebAudio Microphone Analyser & Loopback Test */}
                        <div
                          style={{
                            padding: '16px',
                            borderRadius: '14px',
                            backgroundColor: 'var(--tizi-bg-elevated)',
                            border: '1px solid var(--tizi-border-subtle)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '12px',
                          }}
                        >
                          <Box
                            alignItems="Center"
                            justifyContent="SpaceBetween"
                            gap="200"
                            wrap="Wrap"
                          >
                            <Box direction="Column" gap="100">
                              <Box alignItems="Center" gap="100">
                                <Text size="L400">Hardware Microphone Analyser</Text>
                                <span
                                  style={{
                                    fontSize: '11px',
                                    fontWeight: 600,
                                    color:
                                      micHardwareStatus === 'live'
                                        ? '#23A55A'
                                        : micHardwareStatus === 'idle'
                                        ? 'var(--tizi-text-muted)'
                                        : '#F59E0B',
                                  }}
                                >
                                  {micHardwareStatus === 'live'
                                    ? `· Live Hardware Stream (${micTestLevel}% RMS)`
                                    : micHardwareStatus === 'permission-denied'
                                    ? '· Microphone Permission Blocked in Browser'
                                    : micHardwareStatus === 'no-hardware'
                                    ? '· No Physical Microphone Detected'
                                    : '· Ready to Check'}
                                </span>
                              </Box>
                              <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                                Connects directly to navigator.mediaDevices.getUserMedia and
                                WebAudio AnalyserNode.
                              </Text>
                            </Box>
                            <Box alignItems="Center" gap="100">
                              <button
                                type="button"
                                onClick={async () => {
                                  if (isTestingMic) {
                                    setIsTestingMic(false);
                                    return;
                                  }
                                  // Request microphone permission synchronously inside user click gesture
                                  if (navigator.mediaDevices?.getUserMedia) {
                                    try {
                                      const s = await navigator.mediaDevices.getUserMedia({
                                        audio: true,
                                      });
                                      s.getTracks().forEach((t) => t.stop());
                                      setMicHardwareStatus('live');
                                    } catch (err) {
                                      const isDenied =
                                        err instanceof DOMException &&
                                        (err.name === 'NotAllowedError' ||
                                          err.name === 'PermissionDeniedError');
                                      setMicHardwareStatus(
                                        isDenied ? 'permission-denied' : 'no-hardware'
                                      );
                                      return;
                                    }
                                  }
                                  setIsTestingMic(true);
                                }}
                                style={{
                                  padding: '8px 16px',
                                  borderRadius: '10px',
                                  border: 'none',
                                  backgroundColor: isTestingMic ? '#EF4444' : 'var(--tizi-accent)',
                                  color: '#FFFFFF',
                                  fontWeight: 700,
                                  fontSize: '12.5px',
                                  cursor: 'pointer',
                                }}
                              >
                                {isTestingMic ? 'Stop Mic Test' : 'Request & Test Mic'}
                              </button>
                              <button
                                type="button"
                                disabled={isRecordingSample}
                                onClick={recordThreeSecondSample}
                                style={{
                                  padding: '8px 14px',
                                  borderRadius: '10px',
                                  border: '1px solid var(--tizi-border-subtle)',
                                  backgroundColor: 'var(--tizi-bg-sidebar)',
                                  color: 'var(--tizi-text-primary)',
                                  fontWeight: 600,
                                  fontSize: '12.5px',
                                  cursor: isRecordingSample ? 'wait' : 'pointer',
                                }}
                              >
                                {isRecordingSample ? 'Recording 3s...' : 'Record 3s Loopback'}
                              </button>
                            </Box>
                          </Box>

                          <Box alignItems="Center" gap="100" style={{ height: toRem(22) }}>
                            {Array.from({ length: 28 }, (_, idx) => {
                              const threshold = ((idx + 1) / 28) * 100;
                              const active =
                                isTestingMic &&
                                micHardwareStatus === 'live' &&
                                micTestLevel >= threshold;
                              return (
                                <div
                                  key={idx}
                                  style={{
                                    flex: 1,
                                    height: '100%',
                                    borderRadius: '3px',
                                    backgroundColor: active
                                      ? idx > 22
                                        ? '#F0B232'
                                        : '#23A55A'
                                      : 'var(--tizi-border-strong)',
                                    transition: 'background-color 80ms ease',
                                  }}
                                />
                              );
                            })}
                          </Box>

                          {sampleAudioUrl && (
                            <Box
                              alignItems="Center"
                              justifyContent="SpaceBetween"
                              gap="200"
                              style={{
                                padding: '8px 12px',
                                borderRadius: '8px',
                                backgroundColor: 'var(--tizi-bg-sidebar)',
                                border: '1px solid var(--tizi-border-subtle)',
                              }}
                            >
                              <Text size="T200">Recorded Microphone Loopback Sample:</Text>
                              <audio controls src={sampleAudioUrl} style={{ height: '32px' }} />
                            </Box>
                          )}
                        </div>

                        {/* Voice Processing */}
                        <Box direction="Column" gap="200">
                          <Text size="L400">Voice Processing Studio</Text>
                          <Box wrap="Wrap" gap="200">
                            <button
                              type="button"
                              onClick={() => setNoiseSuppression(!noiseSuppression)}
                              style={{
                                padding: '9px 16px',
                                borderRadius: '10px',
                                border: noiseSuppression
                                  ? '1.5px solid var(--tizi-accent)'
                                  : '1px solid var(--tizi-border-subtle)',
                                backgroundColor: noiseSuppression
                                  ? 'var(--tizi-accent-soft)'
                                  : 'var(--tizi-bg-elevated)',
                                color: noiseSuppression
                                  ? 'var(--tizi-accent)'
                                  : 'var(--tizi-text-primary)',
                                fontWeight: 700,
                                fontSize: '12.5px',
                                cursor: 'pointer',
                              }}
                            >
                              {noiseSuppression ? '✓ ' : ''}WebRTC Noise Suppression
                            </button>
                            <button
                              type="button"
                              onClick={() => setEchoCancellation(!echoCancellation)}
                              style={{
                                padding: '9px 16px',
                                borderRadius: '10px',
                                border: echoCancellation
                                  ? '1.5px solid var(--tizi-accent)'
                                  : '1px solid var(--tizi-border-subtle)',
                                backgroundColor: echoCancellation
                                  ? 'var(--tizi-accent-soft)'
                                  : 'var(--tizi-bg-elevated)',
                                color: echoCancellation
                                  ? 'var(--tizi-accent)'
                                  : 'var(--tizi-text-primary)',
                                fontWeight: 700,
                                fontSize: '12.5px',
                                cursor: 'pointer',
                              }}
                            >
                              {echoCancellation ? '✓ ' : ''}Acoustic Echo Cancellation
                            </button>
                          </Box>
                        </Box>
                      </Box>
                    )}

                    {/* TAB 4: KEYBINDS & SLASH COMMANDS */}
                    {settingsTab === 'keybinds' && (
                      <Box direction="Column" gap="200">
                        {[
                          {
                            keys: 'Ctrl + K / Cmd + K',
                            desc: 'Open Quick Switcher to jump between channels, servers, or DMs',
                          },
                          {
                            keys: 'ArrowUp (Empty Input)',
                            desc: 'Immediately edit your last sent message in the active channel',
                          },
                          {
                            keys: 'Escape',
                            desc: 'Close active modal, lightbox, or cancel message reply/edit',
                          },
                          {
                            keys: '/shrug · /tableflip',
                            desc: 'Send instant kaomoji macros in chat',
                          },
                          {
                            keys: '/me <action>',
                            desc: 'Send an italicized emote action message',
                          },
                          {
                            keys: '/spoiler <text>',
                            desc: 'Wrap message content in a click-to-reveal spoiler tag',
                          },
                          {
                            keys: '/call',
                            desc: 'Join or start the current channel voice & video stage',
                          },
                          {
                            keys: 'Right-Click',
                            desc: 'Open custom context menu on messages, channels, servers, or members',
                          },
                        ].map((kb) => (
                          <div
                            key={kb.keys}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '16px',
                              padding: '12px 16px',
                              borderRadius: '12px',
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              border: '1px solid var(--tizi-border-subtle)',
                            }}
                          >
                            <Text size="T300">{kb.desc}</Text>
                            <span
                              style={{
                                padding: '4px 10px',
                                borderRadius: '8px',
                                backgroundColor: 'var(--tizi-bg-sidebar)',
                                border: '1px solid var(--tizi-border-strong)',
                                color: 'var(--tizi-accent)',
                                fontFamily: 'monospace',
                                fontSize: '12px',
                                fontWeight: 700,
                              }}
                            >
                              {kb.keys}
                            </span>
                          </div>
                        ))}
                      </Box>
                    )}

                    {/* TAB 5: SECURITY & SESSION KEYS */}
                    {settingsTab === 'security' && (
                      <Box direction="Column" gap="300">
                        {currentUser && (
                          <div
                            style={{
                              padding: '16px',
                              borderRadius: '14px',
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              border: '1px solid var(--tizi-border-subtle)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '6px',
                            }}
                          >
                            <Text size="L400" style={{ fontWeight: 700 }}>
                              Active Device Identity ({currentUser.deviceId})
                            </Text>
                            <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                              Ed25519 / Curve25519 Fingerprint:
                            </Text>
                            <Text size="T300" style={{ fontFamily: 'monospace', fontWeight: 700 }}>
                              {currentUser.fingerprint}
                            </Text>
                          </div>
                        )}

                        {currentRoom && (
                          <div
                            style={{
                              padding: '16px',
                              borderRadius: '14px',
                              backgroundColor: 'var(--tizi-bg-elevated)',
                              border: '1px solid var(--tizi-border-subtle)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '10px',
                            }}
                          >
                            <Text size="L400" style={{ fontWeight: 700 }}>
                              Current Channel Megolm Ratchet (#{currentRoom.name})
                            </Text>
                            <Text size="T200" style={{ color: 'var(--tizi-text-secondary)' }}>
                              Session ID: <code>{currentRoom.sessionId}</code> · Generation:{' '}
                              <b>#{currentRoom.ratchetGeneration}</b>
                            </Text>
                            <Box>
                              <button
                                type="button"
                                onClick={() => rotateRoomRatchet(currentRoom.roomId)}
                                style={{
                                  padding: '9px 16px',
                                  borderRadius: '10px',
                                  border: '1px solid rgba(245, 158, 11, 0.4)',
                                  backgroundColor: 'rgba(245, 158, 11, 0.14)',
                                  color: '#F59E0B',
                                  fontWeight: 700,
                                  fontSize: '12.5px',
                                  cursor: 'pointer',
                                }}
                              >
                                Rotate Channel Session Key
                              </button>
                            </Box>
                          </div>
                        )}
                      </Box>
                    )}
                  </Box>
                </Scroll>
              </Box>
            </Box>
          </Dialog>
        </OverlayCenter>
      </Overlay>

      {/* 11. Forward Message Modal */}
      <Overlay
        open={Boolean(forwardingEvent)}
        backdrop={<OverlayBackdrop onClick={() => setForwardingEvent(null)} />}
      >
        <OverlayCenter>
          {forwardingEvent && (
            <Dialog
              variant="Surface"
              style={{
                width: '92vw',
                maxWidth: toRem(460),
                padding: '24px',
                borderRadius: '18px',
                backgroundColor: 'var(--tizi-bg-popover)',
                border: '1px solid var(--tizi-border-strong)',
                boxShadow: 'var(--tizi-shadow-float)',
              }}
            >
              <Box direction="Column" gap="300">
                <Box alignItems="Center" justifyContent="SpaceBetween">
                  <Box alignItems="Center" gap="200">
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: '10px',
                        backgroundColor: 'var(--tizi-accent-soft)',
                        border: '1px solid var(--tizi-accent-border)',
                        color: 'var(--tizi-accent)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon size="200" src={Icons.ArrowGoRight} />
                    </div>
                    <Text size="H4" style={{ fontWeight: 700 }}>
                      Forward Message
                    </Text>
                  </Box>
                  <IconButton
                    size="300"
                    variant="Surface"
                    aria-label="Close Forward Modal"
                    onClick={() => setForwardingEvent(null)}
                  >
                    <Icon src={Icons.Cross} />
                  </IconButton>
                </Box>

                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '12px',
                    backgroundColor: 'var(--tizi-bg-elevated)',
                    border: '1px solid var(--tizi-border-subtle)',
                  }}
                >
                  <Text size="T200" truncate style={{ color: 'var(--tizi-text-secondary)' }}>
                    {decryptedMap[forwardingEvent.eventId]?.plaintext ||
                      forwardingEvent.plaintextFallback ||
                      'Attachment'}
                  </Text>
                </div>

                <Input
                  value={forwardFilter}
                  onChange={(e: any) => setForwardFilter(e.target.value)}
                  placeholder="Search destination channel or DM..."
                  variant="SurfaceVariant"
                  size="400"
                  radii="300"
                  before={<Icon size="50" src={Icons.Search} />}
                />

                <Box
                  direction="Column"
                  gap="100"
                  style={{ maxHeight: toRem(280), overflowY: 'auto' }}
                >
                  {rooms
                    .filter(
                      (r) =>
                        !forwardFilter.trim() ||
                        r.name.toLowerCase().includes(forwardFilter.trim().toLowerCase())
                    )
                    .map((r) => (
                      <div
                        key={r.roomId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '12px',
                          padding: '10px 14px',
                          borderRadius: '12px',
                          backgroundColor: 'var(--tizi-bg-elevated)',
                          border: '1px solid var(--tizi-border-subtle)',
                        }}
                      >
                        <Box alignItems="Center" gap="200" style={{ minWidth: 0 }}>
                          <Icon size="100" src={r.isDirect ? Icons.User : Icons.Hash} />
                          <Text size="T300" truncate style={{ fontWeight: 700 }}>
                            {r.isDirect ? r.name : `#${r.name}`}
                          </Text>
                        </Box>
                        <button
                          type="button"
                          onClick={() => forwardMessageToRoom(forwardingEvent, r.roomId)}
                          style={{
                            padding: '6px 14px',
                            borderRadius: '8px',
                            border: 'none',
                            backgroundColor: 'var(--tizi-accent)',
                            color: '#FFFFFF',
                            fontWeight: 700,
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          Send
                        </button>
                      </div>
                    ))}
                </Box>
              </Box>
            </Dialog>
          )}
        </OverlayCenter>
      </Overlay>

      {/* 12. Quick Switcher (Ctrl+K / Cmd+K) Modal */}
      <Overlay
        open={isQuickSwitcherOpen}
        backdrop={<OverlayBackdrop onClick={() => setIsQuickSwitcherOpen(false)} />}
      >
        <OverlayCenter>
          <Dialog
            variant="Surface"
            style={{
              width: '92vw',
              maxWidth: toRem(520),
              padding: '24px',
              borderRadius: '18px',
              backgroundColor: 'var(--tizi-bg-popover)',
              border: '1px solid var(--tizi-border-strong)',
              boxShadow: 'var(--tizi-shadow-float)',
            }}
          >
            <Box direction="Column" gap="300">
              <Box alignItems="Center" justifyContent="SpaceBetween">
                <Box alignItems="Center" gap="200">
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: '10px',
                      backgroundColor: 'var(--tizi-accent-soft)',
                      border: '1px solid var(--tizi-accent-border)',
                      color: 'var(--tizi-accent)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon size="200" src={Icons.Search} />
                  </div>
                  <Text size="H4" style={{ fontWeight: 700 }}>
                    Quick Switcher
                  </Text>
                </Box>
                <IconButton
                  size="300"
                  variant="Surface"
                  aria-label="Close Quick Switcher"
                  onClick={() => setIsQuickSwitcherOpen(false)}
                >
                  <Icon src={Icons.Cross} />
                </IconButton>
              </Box>

              <Input
                autoFocus
                value={quickSwitchQuery}
                onChange={(e: any) => setQuickSwitchQuery(e.target.value)}
                placeholder="Jump to #channel, server, DM, or command..."
                aria-label="Quick Switcher Input"
                variant="SurfaceVariant"
                size="400"
                radii="300"
                before={<Icon size="100" src={Icons.Search} />}
              />

              <Box
                direction="Column"
                gap="100"
                style={{ maxHeight: toRem(320), overflowY: 'auto' }}
              >
                <Text
                  size="L400"
                  style={{
                    color: 'var(--tizi-text-muted)',
                    fontSize: '11px',
                    letterSpacing: '0.06em',
                    fontWeight: 700,
                  }}
                >
                  CHANNELS &amp; DIRECT MESSAGES
                </Text>
                {rooms
                  .filter(
                    (r) =>
                      !quickSwitchQuery.trim() ||
                      r.name.toLowerCase().includes(quickSwitchQuery.trim().toLowerCase()) ||
                      (r.topic || '').toLowerCase().includes(quickSwitchQuery.trim().toLowerCase())
                  )
                  .map((r) => (
                    <div
                      key={r.roomId}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setSelectedRoomId(r.roomId);
                        setActiveTab(r.isDirect ? 'direct' : 'home');
                        setIsQuickSwitcherOpen(false);
                        setQuickSwitchQuery('');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedRoomId(r.roomId);
                          setActiveTab(r.isDirect ? 'direct' : 'home');
                          setIsQuickSwitcherOpen(false);
                          setQuickSwitchQuery('');
                        }
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                        padding: '10px 14px',
                        borderRadius: '12px',
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        border: '1px solid var(--tizi-border-subtle)',
                        cursor: 'pointer',
                      }}
                    >
                      <Box alignItems="Center" gap="200" style={{ minWidth: 0 }}>
                        <Icon size="100" src={r.isDirect ? Icons.User : Icons.Hash} />
                        <Box direction="Column" style={{ minWidth: 0 }}>
                          <Text size="T300" truncate style={{ fontWeight: 700 }}>
                            {r.isDirect ? r.name : `#${r.name}`}
                          </Text>
                          {r.topic && (
                            <Text size="T200" truncate style={{ color: 'var(--tizi-text-muted)' }}>
                              {r.topic}
                            </Text>
                          )}
                        </Box>
                      </Box>
                      <span
                        style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          backgroundColor: 'var(--tizi-bg-sidebar)',
                          border: '1px solid var(--tizi-border-subtle)',
                          color: 'var(--tizi-text-muted)',
                          fontSize: '11px',
                          fontWeight: 700,
                        }}
                      >
                        {r.isDirect ? 'DM' : 'Channel'}
                      </span>
                    </div>
                  ))}

                <Text
                  size="L400"
                  style={{
                    color: 'var(--tizi-text-muted)',
                    fontSize: '11px',
                    letterSpacing: '0.06em',
                    fontWeight: 700,
                    marginTop: '8px',
                  }}
                >
                  SERVERS
                </Text>
                {spaces
                  .filter(
                    (s) =>
                      !quickSwitchQuery.trim() ||
                      s.name.toLowerCase().includes(quickSwitchQuery.trim().toLowerCase())
                  )
                  .map((s) => (
                    <div
                      key={s.spaceId}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setSelectedSpaceId(s.spaceId);
                        const firstRoom = rooms.find((r) => r.spaceId === s.spaceId);
                        if (firstRoom) setSelectedRoomId(firstRoom.roomId);
                        setActiveTab('space');
                        setIsQuickSwitcherOpen(false);
                        setQuickSwitchQuery('');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedSpaceId(s.spaceId);
                          const firstRoom = rooms.find((r) => r.spaceId === s.spaceId);
                          if (firstRoom) setSelectedRoomId(firstRoom.roomId);
                          setActiveTab('space');
                          setIsQuickSwitcherOpen(false);
                          setQuickSwitchQuery('');
                        }
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                        padding: '10px 14px',
                        borderRadius: '12px',
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        border: '1px solid var(--tizi-border-subtle)',
                        cursor: 'pointer',
                      }}
                    >
                      <Box alignItems="Center" gap="200">
                        <Icon size="100" src={Icons.Space} />
                        <Text size="T300" style={{ fontWeight: 700 }}>
                          {s.name}
                        </Text>
                      </Box>
                      <span
                        style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          backgroundColor: 'var(--tizi-accent-soft)',
                          border: '1px solid var(--tizi-accent-border)',
                          color: 'var(--tizi-accent)',
                          fontSize: '11px',
                          fontWeight: 700,
                        }}
                      >
                        Server
                      </span>
                    </div>
                  ))}
              </Box>
            </Box>
          </Dialog>
        </OverlayCenter>
      </Overlay>
    </>
  );
}
