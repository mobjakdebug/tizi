import React, { useRef, useState } from 'react';
import {
  Icon,
  Icons,
  Scroll,
  Text,
  Tooltip,
  TooltipProvider,
} from 'folds';
import { Sidebar, SidebarContent } from '../components/sidebar';
import { nameInitials } from '../utils/common';
import { useCinnyNode } from './CinnyNodeContext';

interface TiziRailButtonProps {
  label: string;
  ariaLabel: string;
  active?: boolean;
  accentBg?: boolean;
  badgeCount?: number;
  hasVoice?: boolean;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onContextMenu?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  children: React.ReactNode;
}

function TiziRailButton({
  label,
  ariaLabel,
  active = false,
  accentBg = false,
  badgeCount = 0,
  hasVoice = false,
  onClick,
  onContextMenu,
  children,
}: TiziRailButtonProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: 48,
      }}
    >
      {/* Left Edge Active / Hover Indicator */}
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: 0,
          width: 4,
          height: active ? 36 : hovered ? 20 : 0,
          borderRadius: '0 4px 4px 0',
          backgroundColor: active ? 'var(--tizi-accent)' : 'var(--tizi-text-primary)',
          opacity: active || hovered ? 1 : 0,
          transition: 'height 160ms cubic-bezier(0.16, 1, 0.3, 1), opacity 140ms ease',
        }}
      />

      <TooltipProvider
        position="Right"
        offset={10}
        tooltip={
          <Tooltip>
            <Text size="T200" style={{ fontWeight: 600 }}>
              {label}
            </Text>
          </Tooltip>
        }
      >
        {(triggerRef) => (
          <button
            ref={triggerRef}
            type="button"
            aria-label={ariaLabel}
            aria-pressed={active}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onClick={onClick}
            onContextMenu={onContextMenu}
            style={{
              position: 'relative',
              width: 44,
              height: 44,
              borderRadius: active || hovered ? '14px' : '22px',
              border: active
                ? '1px solid rgba(255, 255, 255, 0.14)'
                : '1px solid var(--tizi-border-subtle)',
              backgroundColor: active
                ? accentBg
                  ? 'var(--tizi-accent)'
                  : 'var(--tizi-accent)'
                : hovered
                ? 'var(--tizi-bg-elevated)'
                : 'var(--tizi-bg-sidebar)',
              color: active
                ? '#FFFFFF'
                : hovered
                ? 'var(--tizi-text-primary)'
                : 'var(--tizi-text-secondary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              padding: 0,
              overflow: 'hidden',
              boxShadow: active ? '0 6px 18px rgba(0, 0, 0, 0.28)' : 'none',
              transition:
                'border-radius 180ms cubic-bezier(0.16, 1, 0.3, 1), background-color 140ms ease, color 140ms ease, transform 120ms ease',
            }}
          >
            {children}
          </button>
        )}
      </TooltipProvider>

      {/* Active Voice or Notification Badge */}
      {hasVoice && (
        <span
          title="Voice active in server"
          style={{
            position: 'absolute',
            right: 10,
            top: 4,
            width: 11,
            height: 11,
            borderRadius: '50%',
            backgroundColor: '#10B981',
            border: '2px solid var(--tizi-bg-rail)',
            pointerEvents: 'none',
          }}
        />
      )}

      {badgeCount > 0 && (
        <span
          className="tizi-tabular"
          style={{
            position: 'absolute',
            right: 8,
            bottom: 2,
            minWidth: 16,
            height: 16,
            padding: '0 4px',
            borderRadius: 999,
            backgroundColor: '#EF4444',
            color: '#FFFFFF',
            fontSize: '10px',
            fontWeight: 800,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '2px solid var(--tizi-bg-rail)',
            pointerEvents: 'none',
          }}
        />
      )}
    </div>
  );
}

export function CinnySidebarRail() {
  const {
    currentUser,
    effectivePermissions,
    spaces,
    selectedSpaceId,
    setSelectedSpaceId,
    activeTab,
    setActiveTab,
    rooms,
    setSelectedRoomId,
    callsByRoom,
    joinRequests,
    setIsCreateSpaceOpen,
    openContextMenu,
  } = useCinnyNode();

  const scrollRef = useRef<HTMLDivElement>(null);

  const directRooms = rooms.filter((r) => r.isDirect);
  const pendingCount = joinRequests.filter((jr) => jr.status === 'pending').length;
  const canAccessAdmin = Boolean(
    currentUser && (currentUser.powerLevel >= 100 || effectivePermissions.adminPanel)
  );

  const handleSelectHome = () => {
    setSelectedSpaceId(null);
    setActiveTab('home');
  };

  const handleSelectDirect = () => {
    setSelectedSpaceId(null);
    setActiveTab('direct');
    if (directRooms.length > 0) {
      setSelectedRoomId(directRooms[0].roomId);
    }
  };

  const handleSelectSpace = (spaceId: string) => {
    setSelectedSpaceId(spaceId);
    setActiveTab('space');
    const sp = spaces.find((s) => s.spaceId === spaceId);
    const spaceRooms = rooms.filter(
      (r) => !r.isDirect && (r.spaceId === spaceId || sp?.roomIds.includes(r.roomId))
    );
    if (spaceRooms.length > 0) {
      setSelectedRoomId(spaceRooms[0].roomId);
    }
  };

  return (
    <Sidebar
      style={{
        width: 68,
        minWidth: 68,
        maxWidth: 68,
        backgroundColor: 'var(--tizi-bg-rail)',
        borderRight: '1px solid var(--tizi-border-subtle)',
        transition: 'background-color 160ms ease, border-color 160ms ease',
      }}
    >
      <SidebarContent
        scrollable={
          <Scroll ref={scrollRef} variant="Background" size="0" hideTrack visibility="Hover">
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '4px',
                paddingTop: '10px',
                paddingBottom: '8px',
              }}
            >
              {/* tizi Home & Friends Hub */}
              <TiziRailButton
                label="tizi Home & Friends"
                ariaLabel="Home"
                active={activeTab === 'home' && selectedSpaceId === null}
                onClick={handleSelectHome}
              >
                <img
                  src="/assets/aistudio/Gemini_Generated_Image_e4ldkpe4ldkpe4ld_4cc7d410.jpg"
                  alt="tizi Home & Friends"
                  draggable={false}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    display: 'block',
                  }}
                />
              </TiziRailButton>

              <TiziRailButton
                label="Direct Messages"
                ariaLabel="Direct Messages"
                active={activeTab === 'direct'}
                onClick={handleSelectDirect}
              >
                <Icon size="200" src={Icons.User} filled={activeTab === 'direct'} />
              </TiziRailButton>

              {/* Horizontal Divider */}
              <div
                style={{
                  width: 30,
                  height: 2,
                  borderRadius: 999,
                  backgroundColor: 'var(--tizi-border-subtle)',
                  margin: '4px 0',
                }}
              />

              {/* Server Squircle List */}
              {spaces.map((space) => {
                const activeSpaceId =
                  selectedSpaceId && spaces.some((s) => s.spaceId === selectedSpaceId)
                    ? selectedSpaceId
                    : spaces[0]?.spaceId;
                const isSelected =
                  activeTab === 'space' && activeSpaceId === space.spaceId;
                const spaceHasVoice = rooms.some(
                  (r) =>
                    (r.spaceId === space.spaceId || space.roomIds.includes(r.roomId)) &&
                    (callsByRoom[r.roomId]?.length || 0) > 0
                );

                return (
                  <TiziRailButton
                    key={space.spaceId}
                    label={space.name}
                    ariaLabel={space.name}
                    active={isSelected}
                    hasVoice={spaceHasVoice}
                    onClick={() => handleSelectSpace(space.spaceId)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      openContextMenu({
                        x: e.clientX,
                        y: e.clientY,
                        kind: 'space',
                        space,
                      });
                    }}
                  >
                    {space.avatarUrl ? (
                      <img
                        src={space.avatarUrl}
                        alt={space.name}
                        draggable={false}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <span
                        style={{
                          fontWeight: 800,
                          fontSize: '13.5px',
                          letterSpacing: '-0.02em',
                        }}
                      >
                        {nameInitials(space.avatarText || space.name, 2)}
                      </span>
                    )}
                  </TiziRailButton>
                );
              })}

              {/* Create New Server */}
              <TiziRailButton
                label="Create Server"
                ariaLabel="Create New Space"
                onClick={() => setIsCreateSpaceOpen(true)}
              >
                <Icon size="200" src={Icons.Plus} style={{ color: '#10B981' }} />
              </TiziRailButton>

              {/* Discover Public Servers & Channels */}
              <TiziRailButton
                label="Discover Servers & Channels"
                ariaLabel="Explore Public Rooms"
                active={activeTab === 'explore'}
                onClick={() => setActiveTab('explore')}
              >
                <Icon size="200" src={Icons.Explore} filled={activeTab === 'explore'} />
              </TiziRailButton>
            </div>
          </Scroll>
        }
        sticky={
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '4px',
              paddingTop: '6px',
              paddingBottom: '10px',
              borderTop: '1px solid var(--tizi-border-subtle)',
            }}
          >
            <TiziRailButton
              label="Search Messages"
              ariaLabel="Search Messages"
              active={activeTab === 'search'}
              onClick={() => setActiveTab('search')}
            >
              <Icon size="200" src={Icons.Search} filled={activeTab === 'search'} />
            </TiziRailButton>

            <TiziRailButton
              label="Saved & Inbox"
              ariaLabel="Inbox"
              active={activeTab === 'inbox'}
              onClick={() => setActiveTab('inbox')}
            >
              <Icon size="200" src={Icons.Bell} filled={activeTab === 'inbox'} />
            </TiziRailButton>

            {canAccessAdmin && (
              <TiziRailButton
                label="Server Administration & Databases"
                ariaLabel="Admin & Database Panel"
                active={activeTab === 'admin'}
                badgeCount={pendingCount}
                onClick={() => setActiveTab('admin')}
              >
                <Icon size="200" src={Icons.ShieldLock} filled={activeTab === 'admin'} />
              </TiziRailButton>
            )}
          </div>
        }
      />
    </Sidebar>
  );
}
