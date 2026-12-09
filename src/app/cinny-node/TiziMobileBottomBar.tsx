import React from 'react';
import { Box, Icon, Icons, Text } from 'folds';
import { nameInitials } from '../utils/common';
import { useCinnyNode } from './CinnyNodeContext';

export function TiziMobileBottomBar({
  mobileInChat,
  onSelectChats,
}: {
  mobileInChat?: boolean;
  onSelectChats?: () => void;
}) {
  const {
    activeTab,
    setActiveTab,
    currentUser,
    effectivePermissions,
    joinRequests,
    setIsSettingsOpen,
  } = useCinnyNode();

  const canAccessAdmin = Boolean(
    currentUser && (currentUser.powerLevel >= 100 || effectivePermissions.adminPanel)
  );
  const pendingCount = joinRequests.filter((jr) => jr.status === 'pending').length;

  // Hide the bottom tab bar while inside an open chat room (Telegram & Signal mobile UX)
  if (mobileInChat) return null;

  const isChatsActive = activeTab === 'space' || activeTab === 'direct';

  const navBtnStyle = (active: boolean): React.CSSProperties => ({
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    flex: 1,
    minHeight: 50,
    padding: '6px 4px',
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    color: active ? '#8BA0FF' : '#8B92A5',
    transition: 'color 140ms ease',
  });

  const activePillStyle: React.CSSProperties = {
    position: 'absolute',
    top: 4,
    width: 34,
    height: 26,
    borderRadius: 999,
    backgroundColor: 'rgba(114, 137, 218, 0.16)',
    pointerEvents: 'none',
  };

  return (
    <>
      <style>{`
        @media (min-width: 769px) {
          .tizi-mobile-bottom-bar {
            display: none !important;
          }
        }
        @media (max-width: 768px) {
          .tizi-mobile-bottom-bar {
            display: flex !important;
          }
        }
      `}</style>
      <nav
        className="tizi-mobile-bottom-bar"
        aria-label="Mobile Navigation"
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          height: 60,
          zIndex: 80,
          backgroundColor: 'rgba(20, 22, 29, 0.94)',
          borderTop: '1px solid rgba(255, 255, 255, 0.08)',
          alignItems: 'center',
          justifyContent: 'space-around',
          padding: '0 8px env(safe-area-inset-bottom, 0px)',
        }}
      >
        {/* 1. Chats (DMs & Servers) */}
        <button
          type="button"
          aria-label="Chats"
          aria-current={isChatsActive ? 'page' : undefined}
          onClick={() => {
            if (onSelectChats) {
              onSelectChats();
            } else {
              setActiveTab('space');
            }
          }}
          style={navBtnStyle(isChatsActive)}
        >
          {isChatsActive && <span aria-hidden="true" style={activePillStyle} />}
          <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex' }}>
            <Icon size="200" src={Icons.Message} filled={isChatsActive} />
          </span>
          <Text
            size="T200"
            style={{
              position: 'relative',
              zIndex: 1,
              fontWeight: isChatsActive ? 700 : 500,
              fontSize: '11px',
              letterSpacing: '0.01em',
            }}
          >
            Chats
          </Text>
        </button>

        {/* 2. People (Friends & Contacts) */}
        <button
          type="button"
          aria-label="People"
          aria-current={activeTab === 'home' ? 'page' : undefined}
          onClick={() => setActiveTab('home')}
          style={navBtnStyle(activeTab === 'home')}
        >
          {activeTab === 'home' && <span aria-hidden="true" style={activePillStyle} />}
          <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex' }}>
            <Icon size="200" src={Icons.User} filled={activeTab === 'home'} />
          </span>
          <Text
            size="T200"
            style={{
              position: 'relative',
              zIndex: 1,
              fontWeight: activeTab === 'home' ? 700 : 500,
              fontSize: '11px',
              letterSpacing: '0.01em',
            }}
          >
            People
          </Text>
        </button>

        {/* 3. Admin (for admins) or Search (for regular members) */}
        {canAccessAdmin ? (
          <button
            type="button"
            aria-label="Admin"
            aria-current={activeTab === 'admin' ? 'page' : undefined}
            onClick={() => setActiveTab('admin')}
            style={navBtnStyle(activeTab === 'admin')}
          >
            {activeTab === 'admin' && <span aria-hidden="true" style={activePillStyle} />}
            <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex' }}>
              <Icon size="200" src={Icons.ShieldLock} filled={activeTab === 'admin'} />
              {pendingCount > 0 && (
                <span
                  className="tizi-tabular"
                  style={{
                    position: 'absolute',
                    top: -4,
                    right: -8,
                    minWidth: 15,
                    height: 15,
                    padding: '0 4px',
                    borderRadius: 999,
                    backgroundColor: '#EF4444',
                    color: '#FFFFFF',
                    fontSize: '9.5px',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {pendingCount}
                </span>
              )}
            </span>
            <Text
              size="T200"
              style={{
                position: 'relative',
                zIndex: 1,
                fontWeight: activeTab === 'admin' ? 700 : 500,
                fontSize: '11px',
                letterSpacing: '0.01em',
              }}
            >
              Admin
            </Text>
          </button>
        ) : (
          <button
            type="button"
            aria-label="Search"
            aria-current={activeTab === 'search' ? 'page' : undefined}
            onClick={() => setActiveTab('search')}
            style={navBtnStyle(activeTab === 'search')}
          >
            {activeTab === 'search' && <span aria-hidden="true" style={activePillStyle} />}
            <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex' }}>
              <Icon size="200" src={Icons.Search} filled={activeTab === 'search'} />
            </span>
            <Text
              size="T200"
              style={{
                position: 'relative',
                zIndex: 1,
                fontWeight: activeTab === 'search' ? 700 : 500,
                fontSize: '11px',
                letterSpacing: '0.01em',
              }}
            >
              Search
            </Text>
          </button>
        )}

        {/* 4. Settings / You */}
        <button
          type="button"
          aria-label="Settings"
          onClick={() => setIsSettingsOpen(true)}
          style={navBtnStyle(false)}
        >
          {currentUser?.avatarUrl ? (
            <img
              src={currentUser.avatarUrl}
              alt="Settings"
              style={{
                width: 22,
                height: 22,
                borderRadius: '50%',
                objectFit: 'cover',
                border: '1.5px solid rgba(255,255,255,0.22)',
              }}
            />
          ) : (
            <Box
              alignItems="Center"
              justifyContent="Center"
              style={{
                width: 22,
                height: 22,
                borderRadius: '50%',
                backgroundColor: currentUser?.avatarColor || 'var(--tizi-accent)',
                color: '#FFFFFF',
                fontSize: 10,
                fontWeight: 700,
              }}
            >
              {nameInitials(currentUser?.displayName || 'U')}
            </Box>
          )}
          <Text
            size="T200"
            style={{
              fontWeight: 500,
              fontSize: '11px',
              letterSpacing: '0.01em',
            }}
          >
            Settings
          </Text>
        </button>
      </nav>
    </>
  );
}
