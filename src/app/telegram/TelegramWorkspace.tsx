import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, Shield } from 'lucide-react';
import { useCinnyNode } from '../cinny-node/CinnyNodeContext';
import { UserProfile } from '../../shared/types';
import { TelegramAdminView } from './TelegramAdminView';
import { LeftScreen, TelegramLeftColumn } from './TelegramLeftColumn';
import { TelegramChatColumn } from './TelegramChatColumn';
import { TelegramRightColumn } from './TelegramRightColumn';
import { formatStorageSize } from './telegramAdminHelpers';
import {
  TelegramCustomPrefs,
  loadTelegramPrefs,
  resolveTelegramTheme,
  saveTelegramPrefs,
} from './telegramTheme';
import './telegram.css';

export function TelegramWorkspace() {
  const reducedMotion = useReducedMotion();
  const {
    currentUser,
    effectivePermissions,
    dbStatus,
    themeId,
    accentColor,
    leftPanelWidth,
    setLeftPanelWidth,
    selectedRoomId,
    setSelectedRoomId,
    selectedSpaceId,
    setSelectedSpaceId,
    activeTab,
    setActiveTab,
    viewingProfileUser,
    setViewingProfileUser,
    startDirectMessage,
    isSettingsOpen,
    setIsSettingsOpen,
    setIsChatPaneActive,
  } = useCinnyNode();

  const [tgPrefs, setTgPrefs] = useState<TelegramCustomPrefs>(() => loadTelegramPrefs());
  const [leftScreen, setLeftScreen] = useState<LeftScreen>('chats');
  const [activeFolderId, setActiveFolderId] = useState<string>('all');
  const [showRightColumn, setShowRightColumn] = useState<boolean>(false);
  const [rightMode, setRightMode] = useState<'room' | 'profile'>('room');
  const [inspectedUser, setInspectedUser] = useState<UserProfile | null>(null);
  const [isAdminOpen, setIsAdminOpen] = useState<boolean>(false);
  const [mobileView, setMobileView] = useState<'list' | 'chat'>('list');
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 900 : false
  );
  const [isResizingLeft, setIsResizingLeft] = useState(false);

  useEffect(() => {
    const closeDrawer = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowRightColumn(false);
    };
    window.addEventListener('keydown', closeDrawer);
    return () => window.removeEventListener('keydown', closeDrawer);
  }, []);

  const canAccessAdmin = Boolean(
    currentUser && (currentUser.powerLevel >= 100 || effectivePermissions.adminPanel)
  );

  // Sync window resize for mobile vs desktop 3-column
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 900);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Prevent premature auto-read receipts on mobile while still viewing chat list
  useEffect(() => {
    setIsChatPaneActive((!isMobile || mobileView === 'chat') && !isAdminOpen);
  }, [isMobile, mobileView, isAdminOpen, setIsChatPaneActive]);

  // Bridge context's isSettingsOpen -> Telegram Left Column settings screen
  useEffect(() => {
    if (isSettingsOpen) {
      setLeftScreen('settings');
      setMobileView('list');
      setIsSettingsOpen(false);
    }
  }, [isSettingsOpen, setIsSettingsOpen]);

  // Bridge context's viewingProfileUser -> Telegram Right Column profile screen
  useEffect(() => {
    if (viewingProfileUser) {
      setInspectedUser(viewingProfileUser);
      setRightMode('profile');
      setShowRightColumn(true);
      setViewingProfileUser(null);
    }
  }, [viewingProfileUser, setViewingProfileUser]);

  const lastRoomClickSpaceRef = useRef<string | null>(null);
  const prevRoomIdRef = useRef<string>(selectedRoomId);

  // Sync context-menu "Admin & Database" (activeTab === 'admin') -> TelegramAdminView
  useEffect(() => {
    if (activeTab === 'admin' && canAccessAdmin) {
      setIsAdminOpen(true);
      setMobileView('chat');
    }
  }, [activeTab, canAccessAdmin]);

  // Sync external folder jumps (Quick Switcher or Context Menu) to folder tab strip
  useEffect(() => {
    if (activeTab === 'space' && selectedSpaceId) {
      if (lastRoomClickSpaceRef.current === selectedSpaceId) {
        lastRoomClickSpaceRef.current = null;
        return;
      }
      setActiveFolderId(selectedSpaceId);
      setLeftScreen('chats');
      setIsAdminOpen(false);
    }
  }, [activeTab, selectedSpaceId]);

  // Sync external room changes (Quick Switcher / Context Menu) to close Admin & switch mobile pane
  useEffect(() => {
    if (prevRoomIdRef.current !== selectedRoomId) {
      prevRoomIdRef.current = selectedRoomId;
      setIsAdminOpen(false);
      if (isMobile) setMobileView('chat');
    }
  }, [selectedRoomId, isMobile]);

  // Resolve and inject unified definable Telegram CSS tokens globally
  const resolvedTheme = useMemo(
    () => resolveTelegramTheme(themeId, accentColor),
    [themeId, accentColor]
  );

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--tg-bg-primary', resolvedTheme.bgPrimary);
    root.style.setProperty('--tg-bg-secondary', resolvedTheme.bgSecondary);
    root.style.setProperty('--tg-bg-chat', resolvedTheme.bgChat);
    root.style.setProperty('--tg-bg-hover', resolvedTheme.bgHover);
    root.style.setProperty('--tg-bg-input', resolvedTheme.bgInput);
    root.style.setProperty('--tg-bubble-in', resolvedTheme.bgBubbleIn);
    root.style.setProperty('--tg-bubble-out', resolvedTheme.bgBubbleOut);
    root.style.setProperty('--tg-text-primary', resolvedTheme.textPrimary);
    root.style.setProperty('--tg-text-secondary', resolvedTheme.textSecondary);
    root.style.setProperty('--tg-text-muted', resolvedTheme.textMuted);
    root.style.setProperty('--tg-text-on-out', resolvedTheme.textOnOut);
    root.style.setProperty('--tg-text-meta-out', resolvedTheme.textMetaOut);
    root.style.setProperty('--tg-border', resolvedTheme.border);
    root.style.setProperty('--tg-border-strong', resolvedTheme.borderStrong);
    root.style.setProperty('--tg-accent', resolvedTheme.accent);
    root.style.setProperty('--tg-action-bg', resolvedTheme.accentAction);
    root.style.setProperty('--tg-accent-soft', `${resolvedTheme.accent}24`);
    root.style.setProperty('--tg-date-pill-bg', resolvedTheme.datePillBg);
    root.style.setProperty('--tg-date-pill-text', resolvedTheme.datePillText);
    root.style.setProperty('--tg-pattern-opacity', String(resolvedTheme.patternOpacity));
    root.style.setProperty('--tg-shadow-float', resolvedTheme.shadowFloat);
    root.style.setProperty('--tg-shadow-bubble', resolvedTheme.shadowBubble);
    root.style.setProperty(
      '--tg-menu-bg',
      resolvedTheme.isDark ? 'rgba(33, 33, 33, 0.88)' : 'rgba(255, 255, 255, 0.92)'
    );
    root.style.setProperty(
      '--tg-menu-hover',
      resolvedTheme.isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)'
    );
    root.style.setProperty(
      '--tg-menu-sep',
      resolvedTheme.isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(0, 0, 0, 0.08)'
    );
    root.style.setProperty(
      '--tg-menu-border',
      resolvedTheme.isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.09)'
    );
    root.style.setProperty('--tg-bubble-radius', `${tgPrefs.bubbleRadius}px`);
    root.style.setProperty(
      '--tg-chat-bg-layer',
      tgPrefs.wallpaperStyle === 'gradient'
        ? resolvedTheme.chatGradient
        : resolvedTheme.bgChat
    );
    root.style.setProperty(
      '--tg-left-width',
      `${Math.max(290, Math.min(440, leftPanelWidth || 380))}px`
    );

    // Keep legacy --tizi-* vars synchronized so modals match 100%
    root.style.setProperty('--tizi-bg-app', resolvedTheme.bgChat);
    root.style.setProperty('--tizi-bg-rail', resolvedTheme.bgSecondary);
    root.style.setProperty('--tizi-bg-sidebar', resolvedTheme.bgPrimary);
    root.style.setProperty('--tizi-bg-canvas', resolvedTheme.bgPrimary);
    root.style.setProperty('--tizi-bg-elevated', resolvedTheme.bgHover);
    root.style.setProperty('--tizi-bg-composer', resolvedTheme.bgInput);
    root.style.setProperty('--tizi-bg-popover', resolvedTheme.bgPrimary);
    root.style.setProperty('--tizi-text-primary', resolvedTheme.textPrimary);
    root.style.setProperty('--tizi-text-secondary', resolvedTheme.textSecondary);
    root.style.setProperty('--tizi-text-muted', resolvedTheme.textMuted);
    root.style.setProperty('--tizi-border-subtle', resolvedTheme.border);
    root.style.setProperty('--tizi-border-strong', resolvedTheme.borderStrong);
    root.style.setProperty('--tizi-accent', resolvedTheme.accent);
    root.style.setProperty('--tizi-accent-soft', `${resolvedTheme.accent}24`);
    root.style.setProperty('--tizi-accent-border', `${resolvedTheme.accent}55`);
  }, [resolvedTheme, tgPrefs, leftPanelWidth]);

  // Smooth drag-resize for Left Column on Desktop
  const dragStartRef = useRef<{ x: number; w: number } | null>(null);
  useEffect(() => {
    if (!isResizingLeft) return;
    const onMove = (e: MouseEvent) => {
      if (!dragStartRef.current) return;
      const delta = e.clientX - dragStartRef.current.x;
      const next = Math.max(290, Math.min(440, dragStartRef.current.w + delta));
      setLeftPanelWidth(next);
    };
    const onUp = () => {
      setIsResizingLeft(false);
      dragStartRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isResizingLeft, setLeftPanelWidth]);

  const handleUpdateTgPrefs = (next: TelegramCustomPrefs) => {
    setTgPrefs(next);
    saveTelegramPrefs(next);
  };

  const handleSelectRoom = (roomId: string, spaceId?: string, isDirect?: boolean) => {
    if (spaceId) {
      lastRoomClickSpaceRef.current = spaceId;
      setSelectedSpaceId(spaceId);
    }
    prevRoomIdRef.current = roomId;
    setSelectedRoomId(roomId);
    setActiveTab(activeFolderId === 'all' ? 'home' : isDirect ? 'direct' : 'space');
    setIsAdminOpen(false);
    setMobileView('chat');
    if (rightMode === 'profile') {
      setRightMode('room');
    }
  };

  const handleOpenUserProfile = (user: UserProfile) => {
    setInspectedUser(user);
    setRightMode('profile');
    setShowRightColumn(true);
  };

  const handleStartDirectFromProfile = (user: UserProfile) => {
    startDirectMessage(user);
    setIsAdminOpen(false);
    setMobileView('chat');
    if (isMobile) {
      setShowRightColumn(false);
    }
  };

  return (
    <div
      className="tg-app-shell"
      data-testid="tg-app-shell"
      data-mobile-view={mobileView}
    >
      {/* 1. LEFT COLUMN: Chats, Folders, Search, Contacts, Settings, Saved */}
      <TelegramLeftColumn
        leftScreen={leftScreen}
        setLeftScreen={setLeftScreen}
        activeFolderId={activeFolderId}
        setActiveFolderId={setActiveFolderId}
        tgPrefs={tgPrefs}
        onUpdateTgPrefs={handleUpdateTgPrefs}
        onSelectRoom={handleSelectRoom}
        onOpenUserProfile={handleOpenUserProfile}
        onOpenAdmin={() => {
          if (canAccessAdmin) {
            setIsAdminOpen(true);
            setMobileView('chat');
          }
        }}
        isAdminOpen={isAdminOpen}
      />

      {/* Desktop Column Resizer */}
      {!isMobile && (
        <div
          role="separator"
          tabIndex={0}
          aria-label="Resize chat list"
          aria-orientation="vertical"
          aria-valuemin={290}
          aria-valuemax={440}
          aria-valuenow={leftPanelWidth || 380}
          className="tizi-resizer-handle"
          data-dragging={isResizingLeft}
          style={{ width: 4, marginLeft: -2, marginRight: -2 }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
              event.preventDefault();
              setLeftPanelWidth(Math.max(290, Math.min(440, (leftPanelWidth || 380) + (event.key === 'ArrowRight' ? 10 : -10))));
            }
          }}
          onMouseDown={(e) => {
            dragStartRef.current = { x: e.clientX, w: leftPanelWidth || 380 };
            setIsResizingLeft(true);
          }}
        />
      )}

      {/* 2. MIDDLE COLUMN: Chat Canvas OR Admin Governance Panel */}
      {isAdminOpen && canAccessAdmin ? (
        <main className="tg-middle-column" style={{ backgroundColor: 'var(--tg-bg-secondary)' }}>
          <header
            style={{
              height: 56,
              padding: '0 14px',
              borderBottom: '1px solid var(--tg-border)',
              backgroundColor: 'var(--tg-bg-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              <button
                type="button"
                className="tg-icon-btn"
                aria-label="Back to chats"
                onClick={() => {
                  setIsAdminOpen(false);
                  if (activeTab === 'admin') setActiveTab('home');
                  if (isMobile) setMobileView('list');
                }}
              >
                <ArrowLeft size={20} />
              </button>
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  backgroundColor: 'var(--tg-accent-soft)',
                  color: 'var(--tg-accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Shield size={17} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '15.5px', fontWeight: 700, lineHeight: 1.2 }}>
                  Server Administration
                </div>
                <div
                  style={{
                    fontSize: '12px',
                    color: 'var(--tg-text-muted)',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {(dbStatus?.activeDriver || 'sqlite').toUpperCase()} ·{' '}
                  {formatStorageSize(dbStatus?.storageBytes || 0)}
                </div>
              </div>
            </div>
          </header>
          <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
            <TelegramAdminView
              onCloseAdmin={() => {
                setIsAdminOpen(false);
                if (activeTab === 'admin') setActiveTab('home');
                if (isMobile) setMobileView('list');
              }}
            />
          </div>
        </main>
      ) : (
        <TelegramChatColumn
          tgPrefs={tgPrefs}
          isDarkTheme={resolvedTheme.isDark}
          showRightColumn={showRightColumn}
          onToggleRightColumn={() => {
            if (showRightColumn) {
              setShowRightColumn(false);
            } else {
              setRightMode('room');
              setShowRightColumn(true);
            }
          }}
          onOpenChatInfo={() => {
            setRightMode('room');
            setShowRightColumn(true);
          }}
          onOpenUserProfile={handleOpenUserProfile}
          onMobileBack={() => setMobileView('list')}
          isMobile={isMobile}
        />
      )}

      {/* 3. RIGHT COLUMN: Group Info / User Profile (Animated tweb Drawer) */}
      <AnimatePresence>
        {showRightColumn && !isAdminOpen && (
          <motion.div
            key="tg-right-drawer"
            className="tg-right-drawer-wrap"
            initial={reducedMotion ? false : isMobile ? { x: '100%', opacity: 0.9 } : { width: 0, opacity: 0, x: 24 }}
            animate={isMobile ? { x: 0, opacity: 1 } : { width: 'auto', opacity: 1, x: 0 }}
            exit={isMobile ? { x: '100%', opacity: 0.9 } : { width: 0, opacity: 0, x: 24 }}
            transition={{ duration: reducedMotion ? 0 : 0.24, ease: [0.32, 0.72, 0, 1] }}
            style={{ overflow: 'hidden' }}
          >
            <TelegramRightColumn
              mode={rightMode}
              profileUser={inspectedUser}
              onBackToRoom={() => setRightMode('room')}
              onInspectUser={(u) => {
                setInspectedUser(u);
                setRightMode('profile');
              }}
              onStartDirectChat={handleStartDirectFromProfile}
              onSelectRoom={(roomId, spaceId, isDirect) => {
                handleSelectRoom(roomId, spaceId, isDirect);
                if (isMobile) setShowRightColumn(false);
              }}
              onClose={() => setShowRightColumn(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
