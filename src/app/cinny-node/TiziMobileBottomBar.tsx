import React from 'react';
import { Box, Icon, Icons, Text, color, config, toRem } from 'folds';
import { nameInitials } from '../utils/common';
import { useCinnyNode } from './CinnyNodeContext';

export function TiziMobileBottomBar({
  mobileNavOpen,
  onToggleMobileNav,
}: {
  mobileNavOpen?: boolean;
  onToggleMobileNav?: () => void;
}) {
  const {
    activeTab,
    setActiveTab,
    setSelectedSpaceId,
    currentUser,
    setIsSettingsOpen,
  } = useCinnyNode();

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
          height: 56,
          zIndex: 80,
          backgroundColor: 'var(--tizi-bg-sidebar)',
          borderTop: '1px solid var(--tizi-border-subtle)',
          alignItems: 'center',
          justifyContent: 'space-around',
          padding: '0 6px',
          boxShadow: 'var(--tizi-shadow-float)',
          backdropFilter: 'blur(12px)',
        }}
      >
        {/* 1. Channels Drawer / Home */}
        <button
          type="button"
          onClick={() => {
            if (onToggleMobileNav) {
              onToggleMobileNav();
            } else {
              setSelectedSpaceId(null);
              setActiveTab('home');
            }
          }}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
            minWidth: 56,
            minHeight: 44,
            padding: '4px 10px',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color:
              mobileNavOpen || activeTab === 'home'
                ? 'var(--tizi-accent)'
                : 'var(--tizi-text-muted)',
            transition: 'color 120ms ease',
          }}
        >
          <Icon
            size="200"
            src={Icons.Hash}
            filled={Boolean(mobileNavOpen || activeTab === 'home')}
          />
          <Text
            size="T200"
            style={{ fontWeight: mobileNavOpen || activeTab === 'home' ? 700 : 500 }}
          >
            Channels
          </Text>
        </button>

        {/* 2. Direct Messages */}
        <button
          type="button"
          onClick={() => {
            setSelectedSpaceId(null);
            setActiveTab('direct');
            if (onToggleMobileNav && !mobileNavOpen) {
              onToggleMobileNav();
            }
          }}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
            minWidth: 56,
            minHeight: 44,
            padding: '4px 10px',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color:
              activeTab === 'direct' ? 'var(--tizi-accent)' : 'var(--tizi-text-muted)',
            transition: 'color 120ms ease',
          }}
        >
          <Icon size="200" src={Icons.User} filled={activeTab === 'direct'} />
          <Text size="T200" style={{ fontWeight: activeTab === 'direct' ? 700 : 500 }}>
            DMs
          </Text>
        </button>

        {/* 3. Search */}
        <button
          type="button"
          onClick={() => setActiveTab('search')}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
            minWidth: 56,
            minHeight: 44,
            padding: '4px 10px',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color:
              activeTab === 'search' ? 'var(--tizi-accent)' : 'var(--tizi-text-muted)',
            transition: 'color 120ms ease',
          }}
        >
          <Icon size="200" src={Icons.Search} filled={activeTab === 'search'} />
          <Text size="T200" style={{ fontWeight: activeTab === 'search' ? 700 : 500 }}>
            Search
          </Text>
        </button>

        {/* 4. Explore Servers */}
        <button
          type="button"
          onClick={() => setActiveTab('explore')}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
            minWidth: 56,
            minHeight: 44,
            padding: '4px 10px',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color:
              activeTab === 'explore' ? 'var(--tizi-accent)' : 'var(--tizi-text-muted)',
            transition: 'color 120ms ease',
          }}
        >
          <Icon size="200" src={Icons.Explore} filled={activeTab === 'explore'} />
          <Text size="T200" style={{ fontWeight: activeTab === 'explore' ? 700 : 500 }}>
            Explore
          </Text>
        </button>

        {/* 5. You / Settings */}
        <button
          type="button"
          onClick={() => setIsSettingsOpen(true)}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
            minWidth: 56,
            minHeight: 44,
            padding: '4px 10px',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: 'var(--tizi-text-muted)',
            transition: 'color 120ms ease',
          }}
        >
          {currentUser?.avatarUrl ? (
            <img
              src={currentUser.avatarUrl}
              alt="You"
              style={{
                width: 22,
                height: 22,
                borderRadius: '50%',
                objectFit: 'cover',
                border: '1.5px solid #E11D48',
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
                backgroundColor: currentUser?.avatarColor || '#E11D48',
                color: '#FFFFFF',
                fontSize: 10,
                fontWeight: 700,
              }}
            >
              {nameInitials(currentUser?.displayName || 'U')}
            </Box>
          )}
          <Text size="T200" style={{ fontWeight: 500 }}>
            You
          </Text>
        </button>
      </nav>
    </>
  );
}
