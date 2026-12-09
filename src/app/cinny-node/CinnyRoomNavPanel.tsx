import React, { useEffect, useMemo, useState } from 'react';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Box,
  Icon,
  IconButton,
  Icons,
  Input,
  Line,
  Menu,
  PopOut,
  RectCords,
  Text,
  Tooltip,
  TooltipProvider,
  config,
  toRem,
} from 'folds';
import { PageNav, PageNavContent } from '../components/page';
import { TypingIndicator } from '../components/typing-indicator';
import { nameInitials } from '../utils/common';
import { timeHourMinute } from '../utils/time';
import { useCinnyNode } from './CinnyNodeContext';
import { PresenceState, UserProfile } from '../../shared/types';

const PRESENCE_META: Record<UserProfile['presence'], { label: string; color: string }> = {
  online: { label: 'Online', color: '#10B981' },
  idle: { label: 'Idle', color: '#F59E0B' },
  away: { label: 'Away', color: '#F59E0B' },
  dnd: { label: 'Do Not Disturb', color: '#EF4444' },
  offline: { label: 'Invisible', color: '#64748B' },
};

type PrimaryFilterId = 'favourites' | 'people' | 'rooms' | 'voice';
type SortOption = 'level' | 'recent' | 'alphabetical';

export function CinnyRoomNavPanel({ onRoomSelected }: { onRoomSelected?: () => void } = {}) {
  const {
    spaces,
    selectedSpaceId,
    rooms,
    selectedRoomId,
    setSelectedRoomId,
    activeTab,
    setActiveTab,
    currentUser,
    users,
    eventsByRoom,
    decryptedMap,
    typingByRoom,
    callsByRoom,
    joinOrUpdateRoomCall,
    leaveRoomCall,
    openContextMenu,
    setIsCreateRoomOpen,
    setIsSpaceSettingsOpen,
    setIsSettingsOpen,
    setIsAccountSwitcherOpen,
    setIsSessionSecurityOpen,
    setIsQuickSwitcherOpen,
    startDirectMessage,
    updateCurrentUserProfile,
    leftPanelWidth,
    setLeftPanelWidth,
    toggleFavoriteRoom,
    reorderRoomsAndCategories,
  } = useCinnyNode();

  const [closedCategories, setClosedCategories] = useState<Set<string>>(new Set());
  const [activeFilterId, setActiveFilterId] = useState<PrimaryFilterId | undefined>(undefined);
  const [roomSearchQuery, setRoomSearchQuery] = useState('');
  const [sortOption, setSortOption] = useState<SortOption>('level');
  const [draggedRoomId, setDraggedRoomId] = useState<string | null>(null);
  const [draggedCategory, setDraggedCategory] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  const [isMessagePreviewEnabled, setIsMessagePreviewEnabled] = useState<boolean>(false);
  const [headerOptionsAnchor, setHeaderOptionsAnchor] = useState<RectCords>();
  const [hoveredRoomId, setHoveredRoomId] = useState<string | null>(null);
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null);
  const [isResizingLeft, setIsResizingLeft] = useState(false);

  const [presenceAnchor, setPresenceAnchor] = useState<RectCords>();
  const [showStatusSubmenu, setShowStatusSubmenu] = useState(false);
  const [editingCustomStatus, setEditingCustomStatus] = useState(false);
  const [customStatusDraft, setCustomStatusDraft] = useState('');
  const [copiedUsername, setCopiedUsername] = useState(false);
  const [localMuted, setLocalMuted] = useState(false);
  const [localDeafened, setLocalDeafened] = useState(false);

  useEffect(() => {
    if (activeTab === 'direct') {
      setActiveFilterId('people');
    } else if (activeTab === 'home' || activeTab === 'space') {
      setActiveFilterId((prev) => (prev === 'people' ? undefined : prev));
    }
  }, [activeTab]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPresenceAnchor(undefined);
        setHeaderOptionsAnchor(undefined);
        setShowStatusSubmenu(false);
        setEditingCustomStatus(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const currentSpace = useMemo(
    () => spaces.find((s) => s.spaceId === selectedSpaceId) || spaces[0],
    [spaces, selectedSpaceId]
  );

  const activeVoiceConnection = useMemo(() => {
    if (!currentUser) return null;
    for (const [rId, list] of Object.entries(callsByRoom)) {
      const found = (list || []).find((p) => p.userId === currentUser.userId);
      if (found) {
        const rm = rooms.find((r) => r.roomId === rId);
        return {
          roomId: rId,
          roomName: rm?.name || rId,
          selfState: found,
          participantCount: list.length,
        };
      }
    }
    return null;
  }, [callsByRoom, currentUser, rooms]);

  const isDirectMode = activeTab === 'direct' || activeFilterId === 'people';

  const spaceRooms = useMemo(() => {
    if (isDirectMode) {
      return rooms.filter((r) => Boolean(r.isDirect));
    }
    if (activeFilterId === 'favourites') {
      return rooms.filter((r) => Boolean(r.isFavorite));
    }
    const nonDirect = rooms.filter((r) => !r.isDirect);
    if (!currentSpace) return nonDirect;
    const filtered = nonDirect.filter(
      (r) => r.spaceId === currentSpace.spaceId || currentSpace.roomIds.includes(r.roomId) || !r.spaceId
    );
    return filtered.length > 0 ? filtered : nonDirect;
  }, [rooms, currentSpace, isDirectMode, activeFilterId]);

  // Compute last message preview and timestamp per room (Element X RoomListItemViewModel pattern)
  const roomPreviews = useMemo(() => {
    const map: Record<string, { text: string; senderName: string; ts: number }> = {};
    for (const rm of rooms) {
      const evs = eventsByRoom[rm.roomId] || [];
      if (evs.length > 0) {
        const lastEv = evs[evs.length - 1];
        const sender = users.find((u) => u.userId === lastEv.senderId);
        const senderName =
          lastEv.senderId === currentUser?.userId
            ? 'You'
            : sender?.displayName || lastEv.senderId;
        const plain =
          decryptedMap[lastEv.eventId]?.plaintext ||
          lastEv.plaintextFallback ||
          (lastEv.attachment ? `Shared ${lastEv.attachment.name}` : 'Encrypted message');
        map[rm.roomId] = {
          text: plain.replace(/\s+/g, ' ').trim(),
          senderName,
          ts: lastEv.timestamp,
        };
      }
    }
    return map;
  }, [rooms, eventsByRoom, decryptedMap, users, currentUser]);

  const groupedRooms = useMemo(() => {
    const q = roomSearchQuery.trim().toLowerCase();
    const filtered = spaceRooms.filter((room) => {
      if (q) {
        const matchName = room.name.toLowerCase().includes(q);
        const matchTopic = (room.topic || '').toLowerCase().includes(q);
        if (!matchName && !matchTopic) return false;
      }
      if (activeFilterId === 'favourites') return Boolean(room.isFavorite);
      if (isDirectMode) return Boolean(room.isDirect);
      if (activeFilterId === 'rooms') return !room.isDirect;
      if (activeFilterId === 'voice') return !room.isDirect && (callsByRoom[room.roomId] || []).length > 0;
      return !room.isDirect;
    });

    const sorted = [...filtered].sort((a, b) => {
      if (sortOption === 'alphabetical') {
        return a.name.localeCompare(b.name);
      }
      if (sortOption === 'recent') {
        const tsA = roomPreviews[a.roomId]?.ts || a.createdAt || 0;
        const tsB = roomPreviews[b.roomId]?.ts || b.createdAt || 0;
        return tsB - tsA;
      }
      const orderA = typeof a.sortOrder === 'number' ? a.sortOrder : 999;
      const orderB = typeof b.sortOrder === 'number' ? b.sortOrder : 999;
      if (orderA !== orderB) return orderA - orderB;
      return a.name.localeCompare(b.name);
    });

    const map = new Map<string, typeof spaceRooms>();
    const favoriteRooms = sorted.filter((r) => r.isFavorite);
    if (favoriteRooms.length > 0 && activeFilterId !== 'favourites') {
      map.set('Favourites', favoriteRooms);
    }

    for (const room of sorted) {
      if (room.isFavorite && activeFilterId !== 'favourites') continue;
      const cat = room.isDirect ? 'Direct Messages' : room.category || 'Channels';
      const list = map.get(cat) || [];
      list.push(room);
      map.set(cat, list);
    }

    const entries = Array.from(map.entries());
    const catLevels = currentSpace?.categoryLevels || {};
    entries.sort(([catA, roomsA], [catB, roomsB]) => {
      if (catA === 'Favourites') return -1;
      if (catB === 'Favourites') return 1;
      const lvlA =
        typeof catLevels[catA] === 'number'
          ? catLevels[catA]
          : typeof roomsA[0]?.categoryOrder === 'number'
          ? roomsA[0].categoryOrder
          : 50;
      const lvlB =
        typeof catLevels[catB] === 'number'
          ? catLevels[catB]
          : typeof roomsB[0]?.categoryOrder === 'number'
          ? roomsB[0].categoryOrder
          : 50;
      if (lvlA !== lvlB) return lvlA - lvlB;
      return catA.localeCompare(catB);
    });

    return entries;
  }, [spaceRooms, roomSearchQuery, activeFilterId, isDirectMode, sortOption, callsByRoom, roomPreviews, currentSpace]);

  const handleMoveRoomInCategory = async (
    category: string,
    categoryRooms: typeof spaceRooms,
    roomId: string,
    direction: -1 | 1
  ) => {
    const idx = categoryRooms.findIndex((r) => r.roomId === roomId);
    if (idx < 0) return;
    const swapIdx = idx + direction;
    if (swapIdx < 0 || swapIdx >= categoryRooms.length) return;
    const nextList = [...categoryRooms];
    const [moved] = nextList.splice(idx, 1);
    nextList.splice(swapIdx, 0, moved);
    const roomOrders = nextList.map((r, i) => ({
      roomId: r.roomId,
      sortOrder: i + 1,
      category: category === 'Favourites' ? r.category : category,
    }));
    await reorderRoomsAndCategories({
      spaceId: currentSpace?.spaceId,
      roomOrders,
    });
  };

  const handleDropRoomOnTarget = async (
    sourceRoomId: string,
    targetRoomId: string,
    targetCategory: string,
    targetCategoryRooms: typeof spaceRooms
  ) => {
    if (!sourceRoomId || sourceRoomId === targetRoomId) return;
    const sourceRoom = rooms.find((r) => r.roomId === sourceRoomId);
    if (!sourceRoom) return;
    const filteredList = targetCategoryRooms.filter((r) => r.roomId !== sourceRoomId);
    const targetIdx = filteredList.findIndex((r) => r.roomId === targetRoomId);
    const insertIdx = targetIdx >= 0 ? targetIdx : filteredList.length;
    filteredList.splice(insertIdx, 0, sourceRoom);

    const resolvedCategory = targetCategory === 'Favourites' ? sourceRoom.category : targetCategory;
    const roomOrders = filteredList.map((r, i) => ({
      roomId: r.roomId,
      sortOrder: i + 1,
      category: resolvedCategory,
    }));
    await reorderRoomsAndCategories({
      spaceId: currentSpace?.spaceId,
      roomOrders,
    });
  };

  const handleMoveCategory = async (category: string, direction: -1 | 1) => {
    const nonFavCategories = groupedRooms
      .map(([cat]) => cat)
      .filter((c) => c !== 'Favourites');
    const idx = nonFavCategories.indexOf(category);
    if (idx < 0) return;
    const swapIdx = idx + direction;
    if (swapIdx < 0 || swapIdx >= nonFavCategories.length) return;
    const nextCats = [...nonFavCategories];
    const [moved] = nextCats.splice(idx, 1);
    nextCats.splice(swapIdx, 0, moved);
    const categoryLevels: Record<string, number> = {
      ...(currentSpace?.categoryLevels || {}),
    };
    const roomOrders: Array<{
      roomId: string;
      sortOrder: number;
      category?: string;
      categoryOrder?: number;
    }> = [];
    nextCats.forEach((cat, cIdx) => {
      categoryLevels[cat] = cIdx + 1;
      const roomsInCat = groupedRooms.find(([c]) => c === cat)?.[1] || [];
      roomsInCat.forEach((rm, rIdx) => {
        roomOrders.push({
          roomId: rm.roomId,
          sortOrder: typeof rm.sortOrder === 'number' ? rm.sortOrder : rIdx + 1,
          category: cat,
          categoryOrder: cIdx + 1,
        });
      });
    });
    await reorderRoomsAndCategories({
      spaceId: currentSpace?.spaceId,
      categoryLevels,
      roomOrders,
    });
  };

  const handleDropCategoryOnCategory = async (sourceCat: string, targetCat: string) => {
    if (!sourceCat || !targetCat || sourceCat === targetCat || targetCat === 'Favourites') return;
    const nonFavCategories = groupedRooms
      .map(([cat]) => cat)
      .filter((c) => c !== 'Favourites' && c !== sourceCat);
    const targetIdx = nonFavCategories.indexOf(targetCat);
    const insertIdx = targetIdx >= 0 ? targetIdx : nonFavCategories.length;
    nonFavCategories.splice(insertIdx, 0, sourceCat);

    const categoryLevels: Record<string, number> = {
      ...(currentSpace?.categoryLevels || {}),
    };
    const roomOrders: Array<{
      roomId: string;
      sortOrder: number;
      category?: string;
      categoryOrder?: number;
    }> = [];
    nonFavCategories.forEach((cat, cIdx) => {
      categoryLevels[cat] = cIdx + 1;
      const roomsInCat = groupedRooms.find(([c]) => c === cat)?.[1] || [];
      roomsInCat.forEach((rm, rIdx) => {
        roomOrders.push({
          roomId: rm.roomId,
          sortOrder: typeof rm.sortOrder === 'number' ? rm.sortOrder : rIdx + 1,
          category: cat,
          categoryOrder: cIdx + 1,
        });
      });
    });
    await reorderRoomsAndCategories({
      spaceId: currentSpace?.spaceId,
      categoryLevels,
      roomOrders,
    });
  };

  const otherUsers = useMemo(
    () => users.filter((u) => u.userId !== currentUser?.userId),
    [users, currentUser]
  );

  const allCategoryNames = useMemo(
    () => groupedRooms.map(([category]) => category),
    [groupedRooms]
  );
  const areAllCollapsed =
    allCategoryNames.length > 0 && allCategoryNames.every((c) => closedCategories.has(c));

  const toggleAllSections = () => {
    if (areAllCollapsed) {
      setClosedCategories(new Set());
    } else {
      setClosedCategories(new Set(allCategoryNames));
    }
  };

  const toggleCategory = (cat: string) => {
    setClosedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  const handleToggleFilter = (filterId: PrimaryFilterId) => {
    if (filterId === 'people') {
      setActiveFilterId('people');
      setActiveTab('direct');
      return;
    }
    if (activeTab === 'direct') {
      setActiveTab(selectedSpaceId ? 'space' : 'home');
    }
    setActiveFilterId((prev) => (prev === filterId ? undefined : filterId));
  };

  const handleSelectRoom = (roomId: string) => {
    const targetRoom = rooms.find((r) => r.roomId === roomId);
    setSelectedRoomId(roomId);
    if (targetRoom?.isDirect) {
      setActiveTab('direct');
    } else {
      setActiveTab('space');
    }
    onRoomSelected?.();
  };

  const isMicMuted = activeVoiceConnection ? activeVoiceConnection.selfState.muted : localMuted;
  const isDeafened = activeVoiceConnection
    ? Boolean(activeVoiceConnection.selfState.deafened)
    : localDeafened;

  const handleToggleDockMute = () => {
    if (activeVoiceConnection) {
      joinOrUpdateRoomCall(activeVoiceConnection.roomId, {
        muted: !activeVoiceConnection.selfState.muted,
      });
    } else {
      setLocalMuted((v) => !v);
    }
  };

  const handleToggleDockDeafen = () => {
    if (activeVoiceConnection) {
      const nextDeaf = !activeVoiceConnection.selfState.deafened;
      joinOrUpdateRoomCall(activeVoiceConnection.roomId, {
        deafened: nextDeaf,
        muted: nextDeaf ? true : activeVoiceConnection.selfState.muted,
      });
    } else {
      setLocalDeafened((v) => {
        const next = !v;
        if (next) setLocalMuted(true);
        return next;
      });
    }
  };

  const startLeftPanelResize = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsResizingLeft(true);
    const startX = e.clientX;
    const startWidth = leftPanelWidth;
    const onMove = (moveEvent: MouseEvent) => {
      setLeftPanelWidth(startWidth + (moveEvent.clientX - startX));
    };
    const onUp = () => {
      setIsResizingLeft(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <PageNav
      size="300"
      style={{
        width: toRem(leftPanelWidth),
        minWidth: toRem(leftPanelWidth),
        maxWidth: toRem(leftPanelWidth),
        position: 'relative',
      }}
    >
      <Box
        grow="Yes"
        direction="Column"
        style={{
          minHeight: 0,
          height: '100%',
          backgroundColor: 'var(--tizi-bg-sidebar)',
          color: 'var(--tizi-text-primary)',
          borderRight: '1px solid var(--tizi-border-subtle)',
          transition: 'background-color 160ms ease, color 160ms ease',
        }}
      >
        {/* Clean Architectural Server / DM Header Card */}
        <Box
          as="header"
          shrink="No"
          alignItems={isDirectMode || !currentSpace?.bannerUrl ? 'Center' : 'End'}
          justifyContent="SpaceBetween"
          data-testid="room-list-header"
          style={{
            position: 'relative',
            minHeight: isDirectMode ? toRem(56) : currentSpace?.bannerUrl ? toRem(112) : toRem(66),
            height: isDirectMode ? toRem(56) : currentSpace?.bannerUrl ? toRem(112) : toRem(66),
            margin: isDirectMode ? '0' : '10px 10px 6px 10px',
            padding: isDirectMode ? '0 12px 0 14px' : '10px 12px',
            borderRadius: isDirectMode ? '0' : '14px',
            overflow: 'hidden',
            borderBottom: isDirectMode ? '1px solid var(--tizi-border-subtle)' : 'none',
            border: isDirectMode ? 'none' : '1px solid rgba(255,255,255,0.08)',
            background:
              !isDirectMode && currentSpace?.bannerUrl
                ? `linear-gradient(180deg, rgba(12,14,20,0.22) 0%, rgba(12,14,20,0.88) 100%), url(${currentSpace.bannerUrl}) center/cover no-repeat`
                : isDirectMode
                ? 'var(--tizi-bg-sidebar)'
                : '#1D202B',
          }}
        >
          <div
            role="button"
            tabIndex={0}
            aria-label={isDirectMode ? 'Direct Messages' : 'Space Settings'}
            onClick={() => {
              if (!isDirectMode) setIsSpaceSettingsOpen(true);
            }}
            onKeyDown={(e: any) => {
              if ((e.key === 'Enter' || e.key === ' ') && !isDirectMode) {
                e.preventDefault();
                setIsSpaceSettingsOpen(true);
              }
            }}
            style={{
              position: 'relative',
              zIndex: 2,
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              minWidth: 0,
              flex: 1,
              cursor: isDirectMode ? 'default' : 'pointer',
              padding: '2px 2px',
              borderRadius: '8px',
            }}
          >
            {!isDirectMode && currentSpace && (
              currentSpace.avatarUrl ? (
                <img
                  src={currentSpace.avatarUrl}
                  alt={currentSpace.name}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '11px',
                    objectFit: 'cover',
                    flexShrink: 0,
                    border: '1px solid rgba(255,255,255,0.12)',
                  }}
                />
              ) : (
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '11px',
                    backgroundColor: 'var(--tizi-accent)',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                    fontSize: '13px',
                    letterSpacing: '-0.02em',
                    flexShrink: 0,
                  }}
                >
                  {nameInitials(currentSpace.avatarText || currentSpace.name, 2)}
                </div>
              )
            )}
            <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '1px' }}>
              <Text
                size="H4"
                truncate
                style={{
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '15px',
                  letterSpacing: '-0.02em',
                  textShadow: currentSpace?.bannerUrl ? '0 2px 8px rgba(0,0,0,0.85)' : 'none',
                }}
              >
                {isDirectMode
                  ? 'Direct Messages'
                  : currentSpace
                  ? currentSpace.name
                  : 'tizi Server'}
              </Text>
              {!isDirectMode && (
                <span
                  style={{
                    fontSize: '11.5px',
                    color: currentSpace?.bannerUrl ? 'rgba(255,255,255,0.78)' : '#8E96A8',
                    fontWeight: 500,
                    fontVariantNumeric: 'tabular-nums',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {spaceRooms.length} {spaceRooms.length === 1 ? 'group' : 'groups'}
                </span>
              )}
            </div>
          </div>

          <Box
            shrink="No"
            alignItems="Center"
            gap="100"
            style={{ position: 'relative', zIndex: 2 }}
          >
            {/* Element X OptionMenuView (Sort & Message Previews) */}
            <PopOut
              anchor={headerOptionsAnchor}
              position="Bottom"
              align="End"
              onClick={() => setHeaderOptionsAnchor(undefined)}
              content={
                <Menu
                  onClick={(e: any) => e.stopPropagation()}
                  style={{
                    width: toRem(220),
                    padding: '6px',
                    borderRadius: '12px',
                    backgroundColor: 'var(--tizi-bg-popover)',
                    border: '1px solid var(--tizi-border-strong)',
                    boxShadow: 'var(--tizi-shadow-float)',
                  }}
                >
                  <Box direction="Column" gap="100">
                    <Box style={{ padding: '4px 8px' }}>
                      <Text
                        size="L400"
                        style={{ color: 'var(--tizi-text-muted)', fontSize: '11px' }}
                      >
                        SORT ROOMS BY
                      </Text>
                    </Box>
                    {(
                      [
                        { id: 'level', label: 'Channel & category level' },
                        { id: 'recent', label: 'Recent activity' },
                        { id: 'alphabetical', label: 'Alphabetical' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSortOption(opt.id);
                          setHeaderOptionsAnchor(undefined);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '7px 10px',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor:
                            sortOption === opt.id ? 'var(--tizi-bg-selected)' : 'transparent',
                          color: 'var(--tizi-text-primary)',
                          cursor: 'pointer',
                          fontSize: '13px',
                          fontWeight: sortOption === opt.id ? 600 : 400,
                        }}
                      >
                        <span>{opt.label}</span>
                        {sortOption === opt.id && <Icon size="50" src={Icons.Check} />}
                      </button>
                    ))}

                    <Line variant="Surface" size="300" />

                    <button
                      type="button"
                      onClick={() => {
                        setIsMessagePreviewEnabled((v) => !v);
                        setHeaderOptionsAnchor(undefined);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '7px 10px',
                        borderRadius: '8px',
                        border: 'none',
                        backgroundColor: 'transparent',
                        color: 'var(--tizi-text-primary)',
                        cursor: 'pointer',
                        fontSize: '13px',
                      }}
                    >
                      <span>Show message previews</span>
                      {isMessagePreviewEnabled && <Icon size="50" src={Icons.Check} />}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        toggleAllSections();
                        setHeaderOptionsAnchor(undefined);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '7px 10px',
                        borderRadius: '8px',
                        border: 'none',
                        backgroundColor: 'transparent',
                        color: 'var(--tizi-text-primary)',
                        cursor: 'pointer',
                        fontSize: '13px',
                      }}
                    >
                      <span>{areAllCollapsed ? 'Expand all sections' : 'Collapse all sections'}</span>
                    </button>
                  </Box>
                </Menu>
              }
            >
              <TooltipProvider
                position="Bottom"
                tooltip={
                  <Tooltip>
                    <Text>List options</Text>
                  </Tooltip>
                }
              >
                {(triggerRef) => (
                  <button
                    type="button"
                    ref={triggerRef}
                    aria-label="Room list options"
                    onClick={(e: any) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      setHeaderOptionsAnchor((cur) => (cur ? undefined : rect));
                    }}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: 'transparent',
                      color: 'var(--tizi-text-secondary)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: 0,
                    }}
                  >
                    <Icon size="100" src={Icons.VerticalDots} />
                  </button>
                )}
              </TooltipProvider>
            </PopOut>

            {/* Element X Compose / New Room Button */}
            <TooltipProvider
              position="Bottom"
              tooltip={
                <Tooltip>
                  <Text>New room</Text>
                </Tooltip>
              }
            >
              {(triggerRef) => (
                <button
                  type="button"
                  ref={triggerRef}
                  aria-label="Create Room"
                  onClick={() => setIsCreateRoomOpen(true)}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: 'var(--tizi-bg-elevated)',
                    color: 'var(--tizi-text-primary)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 0,
                  }}
                >
                  <Icon size="100" src={Icons.Plus} />
                </button>
              )}
            </TooltipProvider>
          </Box>
        </Box>

        {/* Clean DMs / Server Groups Quick Switcher + Filter */}
        <div
          style={{
            padding: '6px 10px 8px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            flexShrink: 0,
          }}
        >
          <div
            role="tablist"
            aria-label="Sidebar mode"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: '3px',
              padding: '3px',
              borderRadius: '10px',
              backgroundColor: '#12141B',
              border: '1px solid rgba(255,255,255,0.06)',
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isDirectMode}
              onClick={() => {
                setActiveFilterId(undefined);
                setActiveTab('space');
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                height: 28,
                borderRadius: '7px',
                border: 'none',
                backgroundColor: !isDirectMode ? '#262B3B' : 'transparent',
                color: !isDirectMode ? '#FFFFFF' : '#949BA8',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'background-color 140ms ease, color 140ms ease',
                whiteSpace: 'nowrap',
              }}
            >
              Groups
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isDirectMode}
              onClick={() => handleToggleFilter('people')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                height: 28,
                borderRadius: '7px',
                border: 'none',
                backgroundColor: isDirectMode ? '#262B3B' : 'transparent',
                color: isDirectMode ? '#FFFFFF' : '#949BA8',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'background-color 140ms ease, color 140ms ease',
                whiteSpace: 'nowrap',
              }}
            >
              DMs
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              height: 32,
              padding: '0 10px',
              borderRadius: '9px',
              backgroundColor: '#12141B',
              border: '1px solid rgba(255,255,255,0.06)',
            }}
          >
            <Icon size="50" src={Icons.Search} style={{ color: '#788094', flexShrink: 0 }} />
            <input
              type="text"
              value={roomSearchQuery}
              onChange={(e) => setRoomSearchQuery(e.target.value)}
              placeholder={isDirectMode ? 'Filter DMs...' : 'Filter groups...'}
              aria-label={isDirectMode ? 'Filter direct messages' : 'Filter server groups'}
              style={{
                flex: 1,
                minWidth: 0,
                border: 'none',
                outline: 'none',
                background: 'transparent',
                color: '#F3F4F6',
                fontSize: '12.5px',
              }}
            />
          </div>
        </div>

        {/* Sectioned Room / Group List */}
        <PageNavContent>
          <Box
            direction="Column"
            gap="200"
            role="listbox"
            aria-label="Room list"
            style={{ padding: '2px 0 12px 0' }}
          >
            {groupedRooms.length === 0 ? (
              <Box
                direction="Column"
                alignItems="Center"
                justifyContent="Center"
                gap="200"
                data-testid="empty-room-list"
                style={{ padding: '24px 16px', textAlign: 'center' }}
              >
                <Text size="T300" style={{ color: 'var(--tizi-text-primary)', fontWeight: 600 }}>
                  {activeFilterId === 'favourites'
                    ? 'No favourite rooms pinned yet'
                    : isDirectMode
                    ? 'No direct messages yet'
                    : activeFilterId === 'voice'
                    ? 'No active voice rooms'
                    : roomSearchQuery
                    ? `No rooms matching "${roomSearchQuery}"`
                    : 'No rooms in this space'}
                </Text>
                <Text size="T200" style={{ color: 'var(--tizi-text-muted)', maxWidth: 224 }}>
                  {activeFilterId === 'favourites'
                    ? 'Favourites pins your most-used channels and DMs to the top of your sidebar. Click the star icon on any room or pick one below:'
                    : isDirectMode
                    ? 'Select a member under Direct Contacts below or start a new direct conversation.'
                    : activeFilterId === 'voice'
                    ? 'Join a voice call inside any room to see live voice sessions here.'
                    : 'Clear the active filter or create a new room to start talking.'}
                </Text>
                {activeFilterId === 'favourites' && rooms.length > 0 && (
                  <Box direction="Column" gap="100" style={{ width: '100%', marginTop: '4px' }}>
                    {rooms.slice(0, 3).map((r) => (
                      <button
                        key={r.roomId}
                        type="button"
                        onClick={() => toggleFavoriteRoom(r.roomId)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '7px 10px',
                          borderRadius: '8px',
                          border: '1px solid var(--tizi-border-subtle)',
                          backgroundColor: 'var(--tizi-bg-elevated)',
                          color: 'var(--tizi-text-primary)',
                          fontSize: '12px',
                          fontWeight: 600,
                        }}
                      >
                        <span>{r.isDirect ? r.name : `#${r.name}`}</span>
                        <span style={{ color: 'var(--tizi-accent)', fontSize: '11px' }}>+ Star</span>
                      </button>
                    ))}
                  </Box>
                )}
                <Box alignItems="Center" gap="100" wrap="Wrap" justifyContent="Center">
                  {(activeFilterId || roomSearchQuery) && !isDirectMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveFilterId(undefined);
                        setRoomSearchQuery('');
                      }}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: '1px solid var(--tizi-border-subtle)',
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        color: 'var(--tizi-text-primary)',
                        fontSize: '12px',
                        fontWeight: 600,
                      }}
                    >
                      Show all chats
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsCreateRoomOpen(true)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: 'var(--tizi-accent)',
                      color: '#FFFFFF',
                      fontSize: '12px',
                      fontWeight: 600,
                    }}
                  >
                    {isDirectMode ? 'New message' : 'New room'}
                  </button>
                </Box>
              </Box>
            ) : (
              groupedRooms.map(([category, categoryRooms], catIdx) => {
                const isClosed = closedCategories.has(category);
                const isCatDragOver = dragOverTarget === `cat:${category}`;
                const catLevel =
                  currentSpace?.categoryLevels?.[category] ??
                  categoryRooms[0]?.categoryOrder ??
                  catIdx + 1;

                return (
                  <Box
                    key={category}
                    direction="Column"
                    gap="100"
                    draggable={category !== 'Favourites' && !isDirectMode}
                    onDragStart={(e: any) => {
                      if (category === 'Favourites') return;
                      e.stopPropagation();
                      setDraggedCategory(category);
                      setDraggedRoomId(null);
                    }}
                    onDragOver={(e: any) => {
                      e.preventDefault();
                      if (draggedCategory && draggedCategory !== category) {
                        setDragOverTarget(`cat:${category}`);
                      } else if (draggedRoomId && categoryRooms.length === 0) {
                        setDragOverTarget(`cat:${category}`);
                      }
                    }}
                    onDragLeave={() => {
                      setDragOverTarget((cur) => (cur === `cat:${category}` ? null : cur));
                    }}
                    onDrop={async (e: any) => {
                      e.preventDefault();
                      setDragOverTarget(null);
                      if (draggedCategory && draggedCategory !== category) {
                        await handleDropCategoryOnCategory(draggedCategory, category);
                        setDraggedCategory(null);
                      } else if (draggedRoomId && category !== 'Favourites') {
                        await reorderRoomsAndCategories({
                          spaceId: currentSpace?.spaceId,
                          roomOrders: [
                            {
                              roomId: draggedRoomId,
                              sortOrder: categoryRooms.length + 1,
                              category,
                            },
                          ],
                        });
                        setDraggedRoomId(null);
                      }
                    }}
                    onDragEnd={() => {
                      setDraggedCategory(null);
                      setDragOverTarget(null);
                    }}
                    style={{
                      borderRadius: '8px',
                      outline: isCatDragOver ? '1px dashed var(--tizi-accent)' : 'none',
                      backgroundColor: isCatDragOver ? 'var(--tizi-accent-soft)' : 'transparent',
                    }}
                  >
                    {/* Stoat Chat Category Section Header (lowercase + right chevron) */}
                    <Box
                      alignItems="Center"
                      justifyContent="SpaceBetween"
                      onMouseEnter={() => setHoveredCategory(category)}
                      onMouseLeave={() =>
                        setHoveredCategory((cur) => (cur === category ? null : cur))
                      }
                      style={{
                        padding: '10px 10px 3px 12px',
                      }}
                    >
                      <button
                        type="button"
                        aria-expanded={!isClosed}
                        onClick={() => toggleCategory(category)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          background: 'transparent',
                          border: 'none',
                          padding: '2px 0',
                          color: '#D1D5DB',
                          cursor: 'pointer',
                        }}
                      >
                        <Text
                          size="L400"
                          style={{
                            fontSize: '11.5px',
                            fontWeight: 700,
                            letterSpacing: '0.02em',
                            color: '#9BA3B4',
                          }}
                        >
                          {category}
                        </Text>
                        <Icon
                          size="50"
                          src={isClosed ? Icons.ChevronRight : Icons.ChevronBottom}
                          style={{ color: '#9CA3AF' }}
                        />
                        {hoveredCategory === category && (
                          <Text
                            size="T200"
                            className="tizi-tabular"
                            style={{
                              fontSize: '10px',
                              color: 'var(--tizi-text-muted)',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            L{catLevel}
                          </Text>
                        )}
                      </button>

                      <Box alignItems="Center" gap="100">
                        {hoveredCategory === category &&
                          category !== 'Favourites' &&
                          !isDirectMode &&
                          groupedRooms.length > 1 && (
                            <>
                              <button
                                type="button"
                                title={`Move ${category} category up`}
                                aria-label={`Move category ${category} up`}
                                onClick={(e: any) => {
                                  e.stopPropagation();
                                  handleMoveCategory(category, -1);
                                }}
                                style={{
                                  width: 18,
                                  height: 18,
                                  borderRadius: '4px',
                                  border: 'none',
                                  background: 'transparent',
                                  color: 'var(--tizi-text-muted)',
                                  cursor: 'pointer',
                                  fontSize: '10px',
                                  lineHeight: 1,
                                  padding: 0,
                                }}
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                title={`Move ${category} category down`}
                                aria-label={`Move category ${category} down`}
                                onClick={(e: any) => {
                                  e.stopPropagation();
                                  handleMoveCategory(category, 1);
                                }}
                                style={{
                                  width: 18,
                                  height: 18,
                                  borderRadius: '4px',
                                  border: 'none',
                                  background: 'transparent',
                                  color: 'var(--tizi-text-muted)',
                                  cursor: 'pointer',
                                  fontSize: '10px',
                                  lineHeight: 1,
                                  padding: 0,
                                }}
                              >
                                ↓
                              </button>
                            </>
                          )}
                        <IconButton
                          size="300"
                          radii="300"
                          variant="Background"
                          aria-label={`Add channel to ${category}`}
                          onClick={(e: any) => {
                            e.stopPropagation();
                            setIsCreateRoomOpen(true);
                          }}
                          style={{ width: 20, height: 20, opacity: 0.75 }}
                        >
                          <Icon size="50" src={Icons.Plus} />
                        </IconButton>
                      </Box>
                    </Box>

                    {!isClosed && (
                      <Box direction="Column" style={{ gap: '1px' }}>
                        {categoryRooms.map((room, roomIdx) => {
                          const effectiveSelectedRoomId = spaceRooms.some(
                            (r) => r.roomId === selectedRoomId
                          )
                            ? selectedRoomId
                            : spaceRooms[0]?.roomId || selectedRoomId;
                          const isSelected =
                            (activeTab === 'home' || activeTab === 'space' || activeTab === 'direct') &&
                            effectiveSelectedRoomId === room.roomId;
                          const isHovered = hoveredRoomId === room.roomId;
                          const isRoomDragOver = dragOverTarget === `room:${room.roomId}`;
                          const typingList = typingByRoom[room.roomId] || [];
                          const roomCallList = callsByRoom[room.roomId] || [];
                          const preview = roomPreviews[room.roomId];
                          const peerUser = room.isDirect
                            ? users.find(
                                (u) =>
                                  u.userId !== currentUser?.userId &&
                                  room.memberIds.includes(u.userId)
                              )
                            : undefined;

                          return (
                            <Box
                              key={room.roomId}
                              direction="Column"
                              gap="100"
                              draggable={!room.isDirect}
                              onDragStart={(e: any) => {
                                e.stopPropagation();
                                setDraggedRoomId(room.roomId);
                                setDraggedCategory(null);
                              }}
                              onDragOver={(e: any) => {
                                e.preventDefault();
                                e.stopPropagation();
                                if (draggedRoomId && draggedRoomId !== room.roomId) {
                                  setDragOverTarget(`room:${room.roomId}`);
                                }
                              }}
                              onDragLeave={() => {
                                setDragOverTarget((cur) =>
                                  cur === `room:${room.roomId}` ? null : cur
                                );
                              }}
                              onDrop={async (e: any) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setDragOverTarget(null);
                                if (draggedRoomId && draggedRoomId !== room.roomId) {
                                  await handleDropRoomOnTarget(
                                    draggedRoomId,
                                    room.roomId,
                                    category,
                                    categoryRooms
                                  );
                                  setDraggedRoomId(null);
                                }
                              }}
                              onDragEnd={() => {
                                setDraggedRoomId(null);
                                setDragOverTarget(null);
                              }}
                            >
                              {/* Stoat Chat Clean Channel Row */}
                              <div
                                role="option"
                                tabIndex={0}
                                aria-selected={isSelected}
                                aria-label={room.name}
                                onMouseEnter={() => setHoveredRoomId(room.roomId)}
                                onMouseLeave={() =>
                                  setHoveredRoomId((cur) => (cur === room.roomId ? null : cur))
                                }
                                onClick={() => handleSelectRoom(room.roomId)}
                                onKeyDown={(e: any) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleSelectRoom(room.roomId);
                                  }
                                }}
                                onContextMenu={(e: any) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  openContextMenu({
                                    x: e.clientX,
                                    y: e.clientY,
                                    kind: 'room',
                                    room,
                                  });
                                }}
                                style={{
                                  position: 'relative',
                                  padding: '1px 0',
                                  cursor: 'pointer',
                                  width: '100%',
                                  outline: isRoomDragOver ? '1px dashed var(--tizi-accent)' : 'none',
                                  borderRadius: '8px',
                                }}
                              >
                                <div
                                  style={{
                                    position: 'relative',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: room.isDirect || room.avatarUrl ? '10px' : '9px',
                                    margin: '0 8px',
                                    padding:
                                      isMessagePreviewEnabled || room.isDirect
                                        ? '6px 10px'
                                        : '6px 10px',
                                    minHeight:
                                      isMessagePreviewEnabled || room.isDirect ? 44 : 36,
                                    borderRadius: '10px',
                                    border: isSelected
                                      ? '1px solid rgba(114, 137, 218, 0.28)'
                                      : '1px solid transparent',
                                    backgroundColor: isSelected
                                      ? 'rgba(114, 137, 218, 0.16)'
                                      : isHovered
                                      ? 'rgba(255, 255, 255, 0.05)'
                                      : 'transparent',
                                    transition: 'background-color 120ms cubic-bezier(0.16, 1, 0.3, 1), border-color 120ms ease',
                                  }}
                                >
                                  {/* Stoat Chat Channel Icon (#) or Direct Message Avatar */}
                                  {room.isDirect || room.avatarUrl ? (
                                    <div
                                      style={{
                                        position: 'relative',
                                        width: 28,
                                        height: 28,
                                        flexShrink: 0,
                                      }}
                                    >
                                      {room.avatarUrl ? (
                                        <img
                                          src={room.avatarUrl}
                                          alt={room.name}
                                          style={{
                                            width: 28,
                                            height: 28,
                                            borderRadius: '50%',
                                            objectFit: 'cover',
                                          }}
                                        />
                                      ) : (
                                        <div
                                          style={{
                                            width: 28,
                                            height: 28,
                                            borderRadius: '50%',
                                            backgroundColor:
                                              peerUser?.avatarColor || 'var(--tizi-accent)',
                                            color: '#FFFFFF',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            fontWeight: 700,
                                            fontSize: '11px',
                                          }}
                                        >
                                          {nameInitials(room.name, 2)}
                                        </div>
                                      )}
                                      {room.isDirect && peerUser && (
                                        <span
                                          style={{
                                            position: 'absolute',
                                            right: -1,
                                            bottom: -1,
                                            width: 9,
                                            height: 9,
                                            borderRadius: '50%',
                                            backgroundColor:
                                              PRESENCE_META[peerUser.presence || 'online'].color,
                                            border: '2px solid var(--tizi-bg-sidebar)',
                                          }}
                                        />
                                      )}
                                    </div>
                                  ) : (
                                    <span
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        width: 18,
                                        flexShrink: 0,
                                        color:
                                          roomCallList.length > 0
                                            ? '#10B981'
                                            : isSelected
                                            ? '#FFFFFF'
                                            : '#D1D5DB',
                                      }}
                                    >
                                      <Icon
                                        size="100"
                                        src={
                                          roomCallList.length > 0
                                            ? Icons.VolumeHigh
                                            : room.joinRule === 'invite'
                                            ? Icons.Lock
                                            : Icons.Hash
                                        }
                                      />
                                    </span>
                                  )}

                                  {/* Channel Name + Hover Controls */}
                                  <Box
                                    grow="Yes"
                                    direction="Column"
                                    style={{ minWidth: 0, gap: '1px' }}
                                  >
                                    <Box
                                      alignItems="Center"
                                      justifyContent="SpaceBetween"
                                      gap="100"
                                      style={{ minWidth: 0 }}
                                    >
                                      <Text
                                        as="span"
                                        size="T300"
                                        truncate
                                        data-testid="room-name"
                                        style={{
                                          color: isSelected
                                            ? '#FFFFFF'
                                            : isHovered
                                            ? '#FFFFFF'
                                            : '#D5DAE5',
                                          fontWeight: isSelected ? 700 : 600,
                                          fontSize: '14px',
                                        }}
                                      >
                                        {room.isDirect
                                          ? room.name
                                          : room.name.replace(/^\//, '')}
                                      </Text>

                                      <Box shrink="No" alignItems="Center" gap="100">
                                        {isHovered && !room.isDirect && categoryRooms.length > 1 && (
                                          <>
                                            <button
                                              type="button"
                                              title={`Move ${room.name} up`}
                                              aria-label={`Move ${room.name} up`}
                                              onClick={(e: any) => {
                                                e.stopPropagation();
                                                handleMoveRoomInCategory(
                                                  category,
                                                  categoryRooms,
                                                  room.roomId,
                                                  -1
                                                );
                                              }}
                                              style={{
                                                width: 18,
                                                height: 18,
                                                borderRadius: '4px',
                                                border: 'none',
                                                backgroundColor: 'var(--tizi-bg-elevated)',
                                                color: 'var(--tizi-text-secondary)',
                                                cursor: 'pointer',
                                                fontSize: '10px',
                                                lineHeight: 1,
                                                padding: 0,
                                              }}
                                            >
                                              ↑
                                            </button>
                                            <button
                                              type="button"
                                              title={`Move ${room.name} down`}
                                              aria-label={`Move ${room.name} down`}
                                              onClick={(e: any) => {
                                                e.stopPropagation();
                                                handleMoveRoomInCategory(
                                                  category,
                                                  categoryRooms,
                                                  room.roomId,
                                                  1
                                                );
                                              }}
                                              style={{
                                                width: 18,
                                                height: 18,
                                                borderRadius: '4px',
                                                border: 'none',
                                                backgroundColor: 'var(--tizi-bg-elevated)',
                                                color: 'var(--tizi-text-secondary)',
                                                cursor: 'pointer',
                                                fontSize: '10px',
                                                lineHeight: 1,
                                                padding: 0,
                                              }}
                                            >
                                              ↓
                                            </button>
                                          </>
                                        )}

                                        {(isHovered || room.isFavorite) && (
                                          <button
                                            type="button"
                                            aria-label={
                                              room.isFavorite
                                                ? `Remove ${room.name} from Favourites`
                                                : `Add ${room.name} to Favourites`
                                            }
                                            onClick={(e: any) => {
                                              e.stopPropagation();
                                              toggleFavoriteRoom(room.roomId);
                                            }}
                                            style={{
                                              width: 20,
                                              height: 20,
                                              borderRadius: '5px',
                                              border: 'none',
                                              backgroundColor: room.isFavorite
                                                ? 'rgba(245, 158, 11, 0.14)'
                                                : 'var(--tizi-bg-elevated)',
                                              color: room.isFavorite
                                                ? '#F59E0B'
                                                : 'var(--tizi-text-secondary)',
                                              cursor: 'pointer',
                                              display: 'flex',
                                              alignItems: 'center',
                                              justifyContent: 'center',
                                              padding: 0,
                                              flexShrink: 0,
                                            }}
                                          >
                                            <Icon
                                              size="50"
                                              src={Icons.Star}
                                              filled={Boolean(room.isFavorite)}
                                            />
                                          </button>
                                        )}

                                        {isHovered ? (
                                          <button
                                            type="button"
                                            aria-label={`More options for ${room.name}`}
                                            onClick={(e: any) => {
                                              e.stopPropagation();
                                              openContextMenu({
                                                x: e.clientX,
                                                y: e.clientY,
                                                kind: 'room',
                                                room,
                                              });
                                            }}
                                            style={{
                                              width: 20,
                                              height: 20,
                                              borderRadius: '5px',
                                              border: 'none',
                                              backgroundColor: 'var(--tizi-bg-elevated)',
                                              color: 'var(--tizi-text-secondary)',
                                              cursor: 'pointer',
                                              display: 'flex',
                                              alignItems: 'center',
                                              justifyContent: 'center',
                                              padding: 0,
                                              flexShrink: 0,
                                            }}
                                          >
                                            <Icon size="50" src={Icons.HorizontalDots} />
                                          </button>
                                        ) : roomCallList.length > 0 ? (
                                          <span
                                            style={{
                                              fontSize: '11px',
                                              fontWeight: 700,
                                              color: '#10B981',
                                              fontVariantNumeric: 'tabular-nums',
                                              flexShrink: 0,
                                            }}
                                          >
                                            {roomCallList.length}
                                          </span>
                                        ) : !isSelected && !room.isDirect && Boolean(preview) ? (
                                          <span
                                            aria-hidden="true"
                                            style={{
                                              width: 6,
                                              height: 6,
                                              borderRadius: '50%',
                                              backgroundColor: '#FFFFFF',
                                              flexShrink: 0,
                                              opacity: 0.85,
                                            }}
                                          />
                                        ) : null}
                                      </Box>
                                    </Box>

                                    {typingList.length > 0 ? (
                                      <Box alignItems="Center" gap="100">
                                        <TypingIndicator size="300" />
                                        <Text
                                          size="T200"
                                          truncate
                                          style={{
                                            color: 'var(--tizi-accent)',
                                            fontSize: '11.5px',
                                          }}
                                        >
                                          typing...
                                        </Text>
                                      </Box>
                                    ) : (
                                      (isMessagePreviewEnabled || room.isDirect) &&
                                      preview && (
                                        <Text
                                          as="div"
                                          size="T200"
                                          truncate
                                          style={{
                                            color: 'var(--tizi-text-muted)',
                                            fontSize: '11.5px',
                                            lineHeight: 1.3,
                                          }}
                                        >
                                          {`${preview.senderName}: ${preview.text}`}
                                        </Text>
                                      )
                                    )}
                                  </Box>
                                </div>
                              </div>

                              {/* Connected Voice Participants nested under the channel */}
                              {roomCallList.length > 0 && (
                                <Box
                                  direction="Column"
                                  gap="100"
                                  style={{ paddingLeft: toRem(44), paddingBottom: '4px' }}
                                >
                                  {roomCallList.map((participant) => {
                                    const pUser = users.find(
                                      (u) => u.userId === participant.userId
                                    );
                                    const pName = pUser?.displayName || participant.userId;
                                    return (
                                      <Box
                                        key={participant.userId}
                                        alignItems="Center"
                                        justifyContent="SpaceBetween"
                                        style={{
                                          padding: '3px 10px 3px 4px',
                                          borderRadius: '6px',
                                          color: 'var(--tizi-text-secondary)',
                                        }}
                                      >
                                        <Box alignItems="Center" gap="100" style={{ minWidth: 0 }}>
                                          <Avatar
                                            size="200"
                                            radii="Pill"
                                            style={{ width: 18, height: 18 }}
                                          >
                                            {pUser?.avatarUrl ? (
                                              <AvatarImage
                                                src={pUser.avatarUrl}
                                                alt={pName}
                                              />
                                            ) : (
                                              <AvatarFallback
                                                style={{
                                                  backgroundColor:
                                                    pUser?.avatarColor || 'var(--tizi-accent)',
                                                  color: '#FFFFFF',
                                                  fontSize: '9px',
                                                  fontWeight: 700,
                                                }}
                                              >
                                                {nameInitials(pName, 2)}
                                              </AvatarFallback>
                                            )}
                                          </Avatar>
                                          <Text
                                            size="T200"
                                            truncate
                                            style={{
                                              color: 'var(--tizi-text-secondary)',
                                              fontSize: '12px',
                                            }}
                                          >
                                            {pName}
                                          </Text>
                                        </Box>
                                        {participant.muted && (
                                          <Icon
                                            size="50"
                                            src={Icons.MicMute}
                                            style={{ color: '#EF4444' }}
                                          />
                                        )}
                                      </Box>
                                    );
                                  })}
                                </Box>
                              )}
                            </Box>
                          );
                        })}
                      </Box>
                    )}
                  </Box>
                );
              })
            )}

            {/* Direct Message Contacts (Shown ONLY in Direct Messages / People view) */}
            {otherUsers.length > 0 && isDirectMode && (
              <Box direction="Column" gap="100">
                <Box style={{ padding: '4px 12px' }}>
                  <Text
                    size="L400"
                    style={{
                      fontSize: '12px',
                      fontWeight: 600,
                      color: 'var(--tizi-text-secondary)',
                    }}
                  >
                    Direct Contacts
                  </Text>
                </Box>
                  <Box direction="Column" gap="100" style={{ padding: '0 8px' }}>
                    {otherUsers.map((peer) => (
                      <div
                        key={peer.userId}
                        role="button"
                        tabIndex={0}
                        onClick={() => startDirectMessage(peer)}
                        onKeyDown={(e: any) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            startDirectMessage(peer);
                          }
                        }}
                        aria-label={`Message ${peer.displayName}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '6px 8px',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          color: 'var(--tizi-text-secondary)',
                        }}
                      >
                        <Avatar size="200" radii="Pill" style={{ width: 28, height: 28 }}>
                          {peer.avatarUrl ? (
                            <AvatarImage
                              src={peer.avatarUrl}
                              alt={peer.displayName}
                              draggable={false}
                            />
                          ) : (
                            <AvatarFallback
                              style={{
                                backgroundColor: peer.avatarColor,
                                color: '#FFFFFF',
                                fontWeight: 600,
                              }}
                            >
                              <Text as="span" size="L400">
                                {nameInitials(peer.displayName, 2)}
                              </Text>
                            </AvatarFallback>
                          )}
                        </Avatar>
                        <Text
                          as="span"
                          size="T300"
                          truncate
                          style={{ color: 'var(--tizi-text-primary)' }}
                        >
                          {peer.displayName}
                        </Text>
                      </div>
                    ))}
                  </Box>
                </Box>
              )}
          </Box>
        </PageNavContent>

        {/* Persistent Voice Connected Module Above User Dock */}
        {activeVoiceConnection && (
          <Box
            shrink="No"
            direction="Column"
            gap="100"
            style={{
              margin: '0 8px 6px 8px',
              padding: '10px 12px',
              borderRadius: '10px',
              backgroundColor: 'var(--tizi-bg-elevated)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
            }}
          >
            <Box alignItems="Center" justifyContent="SpaceBetween" gap="100">
              <Box
                direction="Column"
                style={{ minWidth: 0, cursor: 'pointer' }}
                onClick={() => handleSelectRoom(activeVoiceConnection.roomId)}
              >
                <Box alignItems="Center" gap="100">
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      backgroundColor: '#10B981',
                      display: 'inline-block',
                    }}
                  />
                  <Text
                    size="L400"
                    style={{ color: '#10B981', fontWeight: 700 }}
                    truncate
                  >
                    Voice Connected
                  </Text>
                </Box>
                <Text
                  size="T200"
                  style={{ color: 'var(--tizi-text-muted)', fontSize: '12px' }}
                  truncate
                >
                  {activeVoiceConnection.roomName} / {currentSpace?.name || 'Workspace'}
                </Text>
              </Box>

              <Box shrink="No" alignItems="Center" gap="100">
                <IconButton
                  type="button"
                  size="300"
                  radii="300"
                  variant="Surface"
                  aria-label="Disconnect from Voice Dock"
                  onClick={() => leaveRoomCall(activeVoiceConnection.roomId)}
                  style={{ color: '#EF4444' }}
                >
                  <Icon size="100" src={Icons.PhoneDown} />
                </IconButton>
              </Box>
            </Box>

            <Box alignItems="Center" gap="100" style={{ marginTop: '4px' }}>
              <button
                type="button"
                aria-label="Toggle Camera in Dock"
                onClick={() =>
                  joinOrUpdateRoomCall(activeVoiceConnection.roomId, {
                    cameraOn: !activeVoiceConnection.selfState.cameraOn,
                    screenSharing: false,
                  })
                }
                style={{
                  flex: 1,
                  height: 30,
                  borderRadius: '7px',
                  border: '1px solid var(--tizi-border-subtle)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: activeVoiceConnection.selfState.cameraOn
                    ? '#10B981'
                    : 'var(--tizi-bg-canvas)',
                  color: activeVoiceConnection.selfState.cameraOn
                    ? '#FFFFFF'
                    : 'var(--tizi-text-primary)',
                }}
              >
                <Icon
                  size="100"
                  src={
                    activeVoiceConnection.selfState.cameraOn
                      ? Icons.VideoCamera
                      : Icons.VideoCameraMute
                  }
                />
              </button>
              <button
                type="button"
                aria-label="Toggle Screen Share in Dock"
                onClick={() =>
                  joinOrUpdateRoomCall(activeVoiceConnection.roomId, {
                    screenSharing: !activeVoiceConnection.selfState.screenSharing,
                    cameraOn: false,
                  })
                }
                style={{
                  flex: 1,
                  height: 30,
                  borderRadius: '7px',
                  border: '1px solid var(--tizi-border-subtle)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: activeVoiceConnection.selfState.screenSharing
                    ? '#10B981'
                    : 'var(--tizi-bg-canvas)',
                  color: activeVoiceConnection.selfState.screenSharing
                    ? '#FFFFFF'
                    : 'var(--tizi-text-primary)',
                }}
              >
                <Icon size="100" src={Icons.ScreenShare} />
              </button>
              <button
                type="button"
                aria-label="Open Voice Stage"
                onClick={() => handleSelectRoom(activeVoiceConnection.roomId)}
                style={{
                  flex: 1,
                  height: 30,
                  borderRadius: '7px',
                  border: '1px solid var(--tizi-border-subtle)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: 'var(--tizi-bg-canvas)',
                  color: 'var(--tizi-text-primary)',
                }}
              >
                <Icon size="100" src={Icons.Headphone} />
              </button>
            </Box>
          </Box>
        )}

        {/* Stoat Chat Floating User Control Pod */}
        {currentUser && (
          <div
            style={{
              margin: '4px 8px 8px 8px',
              padding: '6px 8px',
              borderRadius: '12px',
              border: '1px solid var(--tizi-border-subtle)',
              backgroundColor: 'var(--tizi-bg-rail)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '6px',
              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.2)',
            }}
          >
            <PopOut
              anchor={presenceAnchor}
              position="Top"
              align="Start"
              onClick={() => {
                setPresenceAnchor(undefined);
                setShowStatusSubmenu(false);
                setEditingCustomStatus(false);
              }}
              content={
                <Menu
                  onClick={(e: any) => e.stopPropagation()}
                  style={{
                    width: toRem(296),
                    padding: 0,
                    borderRadius: '14px',
                    overflow: 'hidden',
                    backgroundColor: 'var(--tizi-bg-popover)',
                    border: '1px solid var(--tizi-border-strong)',
                    boxShadow: 'var(--tizi-shadow-float)',
                  }}
                >
                  <div
                    style={{
                      height: toRem(80),
                      background: currentUser.bannerUrl
                        ? `url(${currentUser.bannerUrl}) center/cover no-repeat`
                        : currentUser.bannerGradient ||
                          'linear-gradient(135deg, var(--tizi-accent) 0%, #4F46E5 100%)',
                      position: 'relative',
                    }}
                  />

                  <Box
                    direction="Column"
                    gap="200"
                    style={{
                      padding: `0 ${config.space.S300} ${config.space.S300}`,
                      marginTop: toRem(-32),
                    }}
                  >
                    <Box alignItems="End" justifyContent="SpaceBetween" gap="200">
                      <div style={{ position: 'relative', flexShrink: 0 }}>
                        <Avatar
                          size="400"
                          radii="Pill"
                          style={{
                            width: toRem(64),
                            height: toRem(64),
                            border: '4px solid var(--tizi-bg-popover)',
                            overflow: 'hidden',
                          }}
                        >
                          {currentUser.avatarUrl ? (
                            <AvatarImage
                              src={currentUser.avatarUrl}
                              alt={currentUser.displayName}
                              draggable={false}
                            />
                          ) : (
                            <AvatarFallback
                              style={{
                                backgroundColor:
                                  currentUser.avatarColor || 'var(--tizi-accent)',
                                color: '#FFFFFF',
                                fontWeight: 700,
                                fontSize: '18px',
                              }}
                            >
                              {nameInitials(currentUser.displayName, 2)}
                            </AvatarFallback>
                          )}
                        </Avatar>
                        <span
                          style={{
                            position: 'absolute',
                            right: 2,
                            bottom: 2,
                            width: 14,
                            height: 14,
                            borderRadius: '50%',
                            backgroundColor:
                              PRESENCE_META[currentUser.presence || 'online']?.color ||
                              '#10B981',
                            border: '2px solid var(--tizi-bg-popover)',
                          }}
                        />
                      </div>

                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          setCustomStatusDraft(currentUser.statusText || '');
                          setEditingCustomStatus((v) => !v);
                        }}
                        onKeyDown={(e: any) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setCustomStatusDraft(currentUser.statusText || '');
                            setEditingCustomStatus((v) => !v);
                          }
                        }}
                        style={{
                          flex: 1,
                          padding: '7px 10px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--tizi-bg-elevated)',
                          border: '1px solid var(--tizi-border-subtle)',
                          cursor: 'pointer',
                          fontSize: '12px',
                          color: currentUser.statusText
                            ? 'var(--tizi-text-primary)'
                            : 'var(--tizi-text-muted)',
                        }}
                      >
                        {currentUser.statusText
                          ? `${currentUser.statusEmoji ? `${currentUser.statusEmoji} ` : ''}${currentUser.statusText}`
                          : '+ Set status'}
                      </div>
                    </Box>

                    {editingCustomStatus && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          await updateCurrentUserProfile({
                            statusText: customStatusDraft.trim(),
                            statusEmoji: customStatusDraft.trim() ? '💭' : '',
                          });
                          setEditingCustomStatus(false);
                        }}
                      >
                        <Box gap="100" alignItems="Center">
                          <Box grow="Yes" direction="Column">
                            <Input
                              value={customStatusDraft}
                              onChange={(e: any) => setCustomStatusDraft(e.target.value)}
                              placeholder="Set a status message..."
                              variant="SurfaceVariant"
                              size="300"
                              radii="300"
                            />
                          </Box>
                          <IconButton
                            type="submit"
                            size="300"
                            radii="300"
                            variant="Primary"
                            aria-label="Save Custom Status"
                          >
                            <Icon size="50" src={Icons.Check} />
                          </IconButton>
                        </Box>
                      </form>
                    )}

                    <Box direction="Column" gap="100">
                      <Box alignItems="Center" gap="100">
                        <Text
                          size="H5"
                          style={{ color: 'var(--tizi-text-primary)', fontWeight: 700 }}
                        >
                          {currentUser.displayName}
                        </Text>
                        <IconButton
                          size="300"
                          radii="300"
                          variant="Background"
                          aria-label="Copy Username"
                          onClick={() => {
                            navigator.clipboard?.writeText(currentUser.username).catch(() => {});
                            setCopiedUsername(true);
                            setTimeout(() => setCopiedUsername(false), 1500);
                          }}
                          style={{ width: 22, height: 22 }}
                        >
                          <Icon size="50" src={copiedUsername ? Icons.Check : Icons.File} />
                        </IconButton>
                      </Box>
                      <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                        @{currentUser.username}
                      </Text>
                    </Box>

                    <Box
                      direction="Column"
                      gap="100"
                      style={{
                        padding: '6px',
                        borderRadius: '10px',
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        border: '1px solid var(--tizi-border-subtle)',
                      }}
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          setPresenceAnchor(undefined);
                          setIsSettingsOpen(true);
                        }}
                        onKeyDown={(e: any) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setPresenceAnchor(undefined);
                            setIsSettingsOpen(true);
                          }
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          color: 'var(--tizi-text-primary)',
                        }}
                      >
                        <Box alignItems="Center" gap="200">
                          <Icon size="100" src={Icons.Setting} />
                          <Text size="T300">All Settings</Text>
                        </Box>
                      </div>

                      <Line variant="Surface" size="300" />

                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => setShowStatusSubmenu((v) => !v)}
                        onKeyDown={(e: any) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setShowStatusSubmenu((v) => !v);
                          }
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          color: 'var(--tizi-text-primary)',
                        }}
                      >
                        <Box alignItems="Center" gap="200">
                          <span
                            style={{
                              width: 10,
                              height: 10,
                              borderRadius: '50%',
                              backgroundColor:
                                PRESENCE_META[currentUser.presence || 'online']?.color ||
                                '#10B981',
                              display: 'inline-block',
                            }}
                          />
                          <Text size="T300">
                            {PRESENCE_META[currentUser.presence || 'online']?.label || 'Online'}
                          </Text>
                        </Box>
                        <Icon
                          size="50"
                          src={showStatusSubmenu ? Icons.ChevronBottom : Icons.ChevronRight}
                        />
                      </div>

                      {showStatusSubmenu && (
                        <Box
                          direction="Column"
                          gap="100"
                          style={{
                            padding: '4px 6px',
                            borderRadius: '6px',
                            backgroundColor: 'var(--tizi-bg-canvas)',
                          }}
                        >
                          {(Object.keys(PRESENCE_META) as PresenceState[]).map((stateKey) => {
                            const meta = PRESENCE_META[stateKey];
                            const active = currentUser.presence === stateKey;
                            return (
                              <div
                                key={stateKey}
                                role="button"
                                tabIndex={0}
                                onClick={async () => {
                                  await updateCurrentUserProfile({ presence: stateKey });
                                  setShowStatusSubmenu(false);
                                }}
                                onKeyDown={async (e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    await updateCurrentUserProfile({ presence: stateKey });
                                    setShowStatusSubmenu(false);
                                  }
                                }}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  padding: '6px 8px',
                                  borderRadius: '5px',
                                  cursor: 'pointer',
                                  backgroundColor: active
                                    ? 'var(--tizi-bg-selected)'
                                    : 'transparent',
                                  color: 'var(--tizi-text-primary)',
                                }}
                              >
                                <Box alignItems="Center" gap="100">
                                  <span
                                    style={{
                                      width: 9,
                                      height: 9,
                                      borderRadius: '50%',
                                      backgroundColor: meta.color,
                                      display: 'inline-block',
                                    }}
                                  />
                                  <Text size="T200">{meta.label}</Text>
                                </Box>
                                {active && <Icon size="50" src={Icons.Check} />}
                              </div>
                            );
                          })}
                        </Box>
                      )}

                      <Line variant="Surface" size="300" />

                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          setPresenceAnchor(undefined);
                          setIsSessionSecurityOpen(true);
                        }}
                        onKeyDown={(e: any) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setPresenceAnchor(undefined);
                            setIsSessionSecurityOpen(true);
                          }
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          color: 'var(--tizi-text-primary)',
                        }}
                      >
                        <Box alignItems="Center" gap="200">
                          <Icon size="100" src={Icons.ShieldUser} />
                          <Text size="T300">Encryption &amp; Keys</Text>
                        </Box>
                      </div>
                    </Box>

                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setPresenceAnchor(undefined);
                        setIsAccountSwitcherOpen(true);
                      }}
                      onKeyDown={(e: any) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setPresenceAnchor(undefined);
                          setIsAccountSwitcherOpen(true);
                        }
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '9px 12px',
                        borderRadius: '10px',
                        backgroundColor: 'var(--tizi-bg-elevated)',
                        border: '1px solid var(--tizi-border-subtle)',
                        cursor: 'pointer',
                        color: 'var(--tizi-text-primary)',
                      }}
                    >
                      <Box alignItems="Center" gap="200">
                        <Icon size="100" src={Icons.UserPlus} />
                        <Text size="T300">Switch Accounts</Text>
                      </Box>
                      <Icon size="50" src={Icons.ChevronRight} />
                    </div>
                  </Box>
                </Menu>
              }
            >
              <div
                role="button"
                tabIndex={0}
                aria-label="Open User Profile Menu"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  minWidth: 0,
                  cursor: 'pointer',
                  flex: 1,
                  padding: '2px 4px',
                  borderRadius: '8px',
                }}
                onClick={(e: any) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setPresenceAnchor((cur) => (cur ? undefined : rect));
                }}
                onKeyDown={(e: any) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    const rect = e.currentTarget.getBoundingClientRect();
                    setPresenceAnchor((cur) => (cur ? undefined : rect));
                  }
                }}
              >
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  <Avatar size="200" radii="Pill" style={{ width: 30, height: 30, overflow: 'hidden' }}>
                    {currentUser.avatarUrl ? (
                      <AvatarImage
                        src={currentUser.avatarUrl}
                        alt={currentUser.displayName}
                        draggable={false}
                      />
                    ) : (
                      <AvatarFallback
                        style={{
                          backgroundColor: currentUser.avatarColor || 'var(--tizi-accent)',
                          color: '#FFFFFF',
                          fontWeight: 700,
                        }}
                      >
                        <Text as="span" size="L400">
                          {nameInitials(currentUser.displayName, 2)}
                        </Text>
                      </AvatarFallback>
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
                      backgroundColor:
                        PRESENCE_META[currentUser.presence || 'online']?.color || '#10B981',
                      border: '2px solid var(--tizi-bg-sidebar)',
                    }}
                  />
                </div>
                <Box direction="Column" style={{ minWidth: 0 }}>
                  <Text
                    size="T200"
                    truncate
                    style={{
                      color: 'var(--tizi-text-primary)',
                      fontWeight: 600,
                      fontSize: '13px',
                      lineHeight: 1.2,
                    }}
                  >
                    {currentUser.displayName}
                  </Text>
                  <Text
                    size="T200"
                    truncate
                    style={{
                      color: activeVoiceConnection ? '#10B981' : 'var(--tizi-text-muted)',
                      fontSize: '11px',
                      lineHeight: 1.2,
                    }}
                  >
                    {activeVoiceConnection
                      ? 'In voice'
                      : currentUser.statusText
                      ? `${currentUser.statusEmoji ? `${currentUser.statusEmoji} ` : ''}${currentUser.statusText}`
                      : PRESENCE_META[currentUser.presence || 'online']?.label || 'Online'}
                  </Text>
                </Box>
              </div>
            </PopOut>

            <Box shrink="No" alignItems="Center" style={{ gap: '2px' }}>
              <TooltipProvider
                position="Top"
                tooltip={
                  <Tooltip>
                    <Text>{isMicMuted ? 'Unmute' : 'Mute'}</Text>
                  </Tooltip>
                }
              >
                {(triggerRef) => (
                  <button
                    type="button"
                    ref={triggerRef}
                    aria-label={isMicMuted ? 'Unmute Microphone' : 'Mute Microphone'}
                    aria-pressed={isMicMuted}
                    onClick={handleToggleDockMute}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '6px',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isMicMuted
                        ? 'rgba(239, 68, 68, 0.16)'
                        : 'transparent',
                      color: isMicMuted ? '#EF4444' : 'var(--tizi-text-secondary)',
                      padding: 0,
                    }}
                  >
                    <Icon size="100" src={isMicMuted ? Icons.MicMute : Icons.Mic} />
                  </button>
                )}
              </TooltipProvider>

              <TooltipProvider
                position="Top"
                tooltip={
                  <Tooltip>
                    <Text>{isDeafened ? 'Undeafen' : 'Deafen'}</Text>
                  </Tooltip>
                }
              >
                {(triggerRef) => (
                  <button
                    type="button"
                    ref={triggerRef}
                    aria-label={isDeafened ? 'Undeafen Audio' : 'Deafen Audio'}
                    aria-pressed={isDeafened}
                    onClick={handleToggleDockDeafen}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '6px',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isDeafened
                        ? 'rgba(239, 68, 68, 0.16)'
                        : 'transparent',
                      color: isDeafened ? '#EF4444' : 'var(--tizi-text-secondary)',
                      padding: 0,
                    }}
                  >
                    <Icon
                      size="100"
                      src={isDeafened ? Icons.HeadphoneMute : Icons.Headphone}
                    />
                  </button>
                )}
              </TooltipProvider>

              <TooltipProvider
                position="Top"
                tooltip={
                  <Tooltip>
                    <Text>User Settings</Text>
                  </Tooltip>
                }
              >
                {(triggerRef) => (
                  <button
                    type="button"
                    ref={triggerRef}
                    aria-label="Open User Settings"
                    onClick={() => setIsSettingsOpen(true)}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '6px',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: 'transparent',
                      color: 'var(--tizi-text-secondary)',
                      padding: 0,
                    }}
                  >
                    <Icon size="100" src={Icons.Setting} />
                  </button>
                )}
              </TooltipProvider>
            </Box>
          </div>
        )}
      </Box>

      {/* Interactive Right-Edge Resizer Handle for Left Menu */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize left navigation menu"
        data-testid="left-panel-resizer"
        data-dragging={isResizingLeft ? 'true' : 'false'}
        className="tizi-resizer-handle"
        onMouseDown={startLeftPanelResize}
        onDoubleClick={() => setLeftPanelWidth(268)}
        title="Drag to resize left menu (double-click to reset)"
        style={{
          position: 'absolute',
          top: 0,
          right: -2,
          bottom: 0,
          width: 6,
        }}
      />
    </PageNav>
  );
}
