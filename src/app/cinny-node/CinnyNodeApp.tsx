import React, { useEffect, useState } from 'react';
import { Box, config } from 'folds';
import { ClientLayout } from '../pages/client/ClientLayout';
import { PageRoot } from '../components/page';
import { CinnyNodeProvider, useCinnyNode } from './CinnyNodeContext';
import { CinnySidebarRail } from './CinnySidebarRail';
import { CinnyRoomNavPanel } from './CinnyRoomNavPanel';
import { CinnyRoomView } from './CinnyRoomView';
import {
  CinnyExploreView,
  CinnyGlobalModals,
  CinnyInboxView,
  CinnySearchView,
} from './CinnyViewsAndModals';
import { TiziAuthPage } from './TiziAuthPage';
import { TiziAdminView } from './TiziAdminView';
import { TiziHomeView } from './TiziHomeView';
import { TiziCustomContextMenu } from './TiziCustomContextMenu';
import { TiziMobileBottomBar } from './TiziMobileBottomBar';

const TIZI_GLYPHS: Array<{
  char: string;
  startX: string;
  startY: string;
  delay: string;
}> = [
  { char: 't', startX: '-56px', startY: '28px', delay: '0ms' },
  { char: 'i', startX: '-18px', startY: '-24px', delay: '55ms' },
  { char: 'z', startX: '18px', startY: '24px', delay: '110ms' },
  { char: 'i', startX: '56px', startY: '-28px', delay: '165ms' },
];

function TiziStartingAnimation({
  exiting,
  onSkip,
}: {
  exiting: boolean;
  onSkip?: () => void;
}) {
  return (
    <div
      aria-label="Starting Animation"
      onClick={onSkip}
      onContextMenu={(e: any) => e.preventDefault()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#0A0B0E',
        fontFamily: config.font.Inter,
        overflow: 'hidden',
        userSelect: 'none',
        cursor: 'pointer',
        pointerEvents: exiting ? 'none' : 'auto',
        opacity: exiting ? 0 : 1,
        transform: exiting ? 'scale(1.015)' : 'scale(1)',
        transition:
          'opacity 340ms cubic-bezier(0.16, 1, 0.3, 1), transform 340ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      <style>{`
        @keyframes tiziKineticGlyph {
          0% {
            opacity: 0;
            transform: translate3d(var(--gx), var(--gy), 0) scale(0.88);
            filter: blur(8px);
          }
          48% {
            opacity: 1;
            transform: translate3d(0, 0, 0) scale(1.01);
            filter: blur(0px);
          }
          100% {
            opacity: 1;
            transform: translate3d(0, 0, 0) scale(1);
            filter: blur(0px);
          }
        }
        @keyframes tiziTrackingLock {
          0% {
            letter-spacing: 0.42em;
          }
          58% {
            letter-spacing: -0.05em;
          }
          100% {
            letter-spacing: -0.045em;
          }
        }
        @keyframes tiziSpecularSweep {
          0% {
            background-position: 200% 50%;
          }
          100% {
            background-position: -100% 50%;
          }
        }
        @keyframes tiziHorizonLine {
          0% {
            transform: scaleX(0);
            opacity: 0;
          }
          40% {
            transform: scaleX(1);
            opacity: 0.65;
          }
          100% {
            transform: scaleX(0.35);
            opacity: 0;
          }
        }
      `}</style>

      {/* tizi Brand Mark + Kinetic Wordmark */}
      <img
        src="/assets/aistudio/Gemini_Generated_Image_e4ldkpe4ldkpe4ld_4cc7d410.jpg"
        alt="tizi"
        draggable={false}
        style={{
          width: 68,
          height: 68,
          borderRadius: '18px',
          objectFit: 'cover',
          marginBottom: '12px',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          boxShadow: '0 14px 36px rgba(0, 0, 0, 0.55)',
        }}
      />
      <div
        style={{
          position: 'relative',
          display: 'inline-flex',
          alignItems: 'baseline',
          justifyContent: 'center',
          fontFamily: config.font.Inter,
          fontSize: 'clamp(4rem, 8.5vw, 6.25rem)',
          fontWeight: 800,
          lineHeight: 1,
          padding: '0.15em 0.25em',
          animation: 'tiziTrackingLock 1250ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
        }}
      >
        {TIZI_GLYPHS.map((item, idx) => (
          <span
            key={idx}
            style={
              {
                display: 'inline-block',
                fontFamily: config.font.Inter,
                '--gx': item.startX,
                '--gy': item.startY,
                backgroundImage:
                  'linear-gradient(110deg, #ECEFF6 35%, #FFFFFF 48%, #9BA6BD 56%, #ECEFF6 68%)',
                backgroundSize: '240% 100%',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                color: '#F4F6FA',
                animation: `tiziKineticGlyph 1150ms cubic-bezier(0.16, 1, 0.3, 1) ${item.delay} both, tiziSpecularSweep 1450ms cubic-bezier(0.22, 1, 0.36, 1) 180ms forwards`,
              } as React.CSSProperties
            }
          >
            {item.char}
          </span>
        ))}
      </div>

      {/* Subtle 1px optical horizon rule that locks and dissolves */}
      <div
        style={{
          width: '128px',
          height: '1px',
          marginTop: '6px',
          background:
            'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(236,239,246,0.55) 50%, rgba(255,255,255,0) 100%)',
          animation: 'tiziHorizonLine 1350ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
        }}
      />
    </div>
  );
}

class ModalErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Modal error caught by boundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

function CinnyNodeWorkspace() {
  const {
    loading,
    authenticated,
    currentUser,
    effectivePermissions,
    activeTab,
    selectedRoomId,
    openContextMenu,
    closeContextMenu,
    highContrast,
  } = useCinnyNode();
  const canAccessAdmin = Boolean(
    currentUser && (currentUser.powerLevel >= 100 || effectivePermissions.adminPanel)
  );

  const [minIntroElapsed, setMinIntroElapsed] = useState(false);
  const [hideIntroOverlay, setHideIntroOverlay] = useState(false);
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 768 : false
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    const onResize = () => {
      const mobile = window.innerWidth <= 768;
      setIsMobile(mobile);
      if (!mobile) {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [selectedRoomId]);

  useEffect(() => {
    const t = setTimeout(() => {
      setMinIntroElapsed(true);
    }, 1350);
    return () => clearTimeout(t);
  }, []);

  const introFinished = !loading && minIntroElapsed;

  useEffect(() => {
    if (!introFinished) return;
    const t = setTimeout(() => {
      setHideIntroOverlay(true);
    }, 340);
    return () => clearTimeout(t);
  }, [introFinished]);

  useEffect(() => {
    const handleGlobalContextMenu = (e: MouseEvent) => {
      if (e.defaultPrevented) return;
      e.preventDefault();
      if (authenticated && currentUser) {
        openContextMenu({
          x: e.clientX,
          y: e.clientY,
          kind: 'global',
        });
      }
    };
    window.addEventListener('contextmenu', handleGlobalContextMenu);
    return () => window.removeEventListener('contextmenu', handleGlobalContextMenu);
  }, [authenticated, currentUser, openContextMenu]);

  if (!introFinished) {
    return (
      <TiziStartingAnimation
        exiting={false}
        onSkip={() => {
          setMinIntroElapsed(true);
          setHideIntroOverlay(true);
        }}
      />
    );
  }

  const mainViewNode = (
    <>
      {activeTab === 'explore' && <CinnyExploreView />}
      {activeTab === 'inbox' && <CinnyInboxView />}
      {activeTab === 'search' && <CinnySearchView />}
      {activeTab === 'admin' && (canAccessAdmin ? <TiziAdminView /> : <TiziHomeView />)}
      {activeTab === 'home' && <TiziHomeView />}
      {(activeTab === 'direct' || activeTab === 'space') && <CinnyRoomView />}
    </>
  );

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        filter: highContrast ? 'contrast(1.12)' : undefined,
      }}
    >
      {!hideIntroOverlay && (
        <TiziStartingAnimation
          exiting={introFinished}
          onSkip={() => setHideIntroOverlay(true)}
        />
      )}
      {!loading && (!authenticated || !currentUser) ? (
        <div
          onContextMenu={(e: any) => {
            e.preventDefault();
          }}
        >
          <TiziAuthPage />
        </div>
      ) : !loading && authenticated && currentUser ? (
        <Box
          grow="Yes"
          onClick={() => closeContextMenu()}
          onContextMenu={(e: any) => {
            if (e.defaultPrevented) return;
            e.preventDefault();
            openContextMenu({
              x: e.clientX,
              y: e.clientY,
              kind: 'global',
            });
          }}
          style={{
            width: '100%',
            height: isMobile ? 'calc(100% - 56px)' : '100%',
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          {isMobile ? (
            <>
              <Box grow="Yes" style={{ width: '100%', height: '100%', overflow: 'hidden' }}>
                {mainViewNode}
              </Box>
              {mobileNavOpen && (
                <div
                  style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 56,
                    zIndex: 75,
                    display: 'flex',
                    backgroundColor: 'rgba(0, 0, 0, 0.65)',
                    backdropFilter: 'blur(4px)',
                  }}
                  onClick={() => setMobileNavOpen(false)}
                >
                  <div
                    style={{
                      display: 'flex',
                      height: '100%',
                      maxWidth: '88vw',
                      boxShadow: '12px 0 32px rgba(0, 0, 0, 0.6)',
                    }}
                    onClick={(e: any) => e.stopPropagation()}
                  >
                    <CinnySidebarRail />
                    <CinnyRoomNavPanel onRoomSelected={() => setMobileNavOpen(false)} />
                  </div>
                </div>
              )}
            </>
          ) : (
            <ClientLayout nav={<CinnySidebarRail />}>
              <PageRoot nav={<CinnyRoomNavPanel />}>{mainViewNode}</PageRoot>
            </ClientLayout>
          )}
          <ModalErrorBoundary>
            <CinnyGlobalModals />
          </ModalErrorBoundary>
          <TiziCustomContextMenu />
          <TiziMobileBottomBar
            mobileNavOpen={mobileNavOpen}
            onToggleMobileNav={() => setMobileNavOpen((v) => !v)}
          />
        </Box>
      ) : null}
    </div>
  );
}

export function CinnyNodeApp() {
  return (
    <CinnyNodeProvider>
      <CinnyNodeWorkspace />
    </CinnyNodeProvider>
  );
}
