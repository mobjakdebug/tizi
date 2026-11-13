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

function TiziPendingApprovalView() {
  const {
    currentUser,
    joinRequests,
    logoutAccount,
    savedAccounts,
    switchAccount,
    updateCurrentUserProfile,
  } = useCinnyNode();
  const [checking, setChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [editDisplayName, setEditDisplayName] = useState(currentUser?.displayName || '');
  const [editBio, setEditBio] = useState(currentUser?.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);

  if (!currentUser) return null;

  const isRejected = currentUser.approvalStatus === 'rejected';
  const myRequest = joinRequests.find((r) => r.userId === currentUser.userId);

  const handleCheckStatus = async () => {
    setChecking(true);
    setStatusMessage('');
    try {
      const tok = localStorage.getItem('tizi_auth_token');
      const res = await fetch('/api/bootstrap', {
        headers: tok ? { Authorization: `Bearer ${tok}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.currentUser?.approvalStatus === 'approved') {
          window.location.reload();
          return;
        }
        setStatusMessage(
          data?.currentUser?.approvalStatus === 'rejected'
            ? 'Your join request was declined by an administrator.'
            : 'Still awaiting administrator review. This page will unlock automatically once approved.'
        );
      }
    } catch {
      setStatusMessage('Unable to reach server right now.');
    } finally {
      setChecking(false);
    }
  };

  const handleSaveWaitingProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateCurrentUserProfile({
        displayName: editDisplayName.trim() || currentUser.username,
        bio: editBio.trim(),
      });
      setStatusMessage('Profile updated while waiting for approval.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateCurrentUserProfile({ avatarUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        minHeight: '100vh',
        backgroundColor: '#191B22',
        color: '#F3F4F6',
        fontFamily: config.font.Inter,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '520px',
          backgroundColor: '#21242D',
          borderRadius: '16px',
          border: '1px solid rgba(255,255,255,0.08)',
          boxShadow: '0 24px 64px rgba(0,0,0,0.55)',
          overflow: 'hidden',
        }}
      >
        {/* Top Banner */}
        <div
          style={{
            padding: '24px 28px',
            background: isRejected
              ? 'linear-gradient(135deg, #4C1D24 0%, #2A151B 100%)'
              : 'linear-gradient(135deg, #3B4268 0%, #252940 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <img
              src="/assets/aistudio/Gemini_Generated_Image_e4ldkpe4ldkpe4ld_4cc7d410.jpg"
              alt="tizi"
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '12px',
                objectFit: 'cover',
                border: '1px solid rgba(255,255,255,0.18)',
              }}
            />
            <div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '3px 10px',
                  borderRadius: '999px',
                  backgroundColor: isRejected
                    ? 'rgba(248, 113, 113, 0.2)'
                    : 'rgba(129, 140, 248, 0.22)',
                  color: isRejected ? '#FCA5A5' : '#C7D2FE',
                  fontSize: '11px',
                  fontWeight: 700,
                  letterSpacing: '0.03em',
                  textTransform: 'uppercase',
                  marginBottom: '4px',
                }}
              >
                <span
                  style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    backgroundColor: isRejected ? '#F87171' : '#818CF8',
                  }}
                />
                {isRejected ? 'Access Declined' : 'Awaiting Admin Approval'}
              </div>
              <div style={{ fontSize: '18px', fontWeight: 800, color: '#FFFFFF' }}>
                {isRejected ? 'Membership Request Declined' : 'Welcome to tizi'}
              </div>
            </div>
          </div>
        </div>

        {/* Body */}
        <div style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div
            style={{
              fontSize: '14px',
              lineHeight: 1.55,
              color: '#D1D5DB',
              backgroundColor: '#191B22',
              padding: '14px 16px',
              borderRadius: '10px',
              border: '1px solid rgba(255,255,255,0.06)',
            }}
          >
            {isRejected ? (
              <>
                An administrator reviewed your registration request for{' '}
                <strong style={{ color: '#FFFFFF' }}>@{currentUser.username}</strong> and declined
                access to this server.
              </>
            ) : (
              <>
                Your account <strong style={{ color: '#FFFFFF' }}>@{currentUser.username}</strong>{' '}
                is registered and encrypted. An administrator has been notified — this screen will
                automatically open the workspace the moment your request is approved.
              </>
            )}
            {myRequest?.message && (
              <div
                style={{
                  marginTop: '10px',
                  paddingTop: '10px',
                  borderTop: '1px solid rgba(255,255,255,0.06)',
                  fontSize: '12px',
                  color: '#9CA3AF',
                }}
              >
                Request note: <span style={{ color: '#E5E7EB' }}>"{myRequest.message}"</span>
              </div>
            )}
          </div>

          {/* Profile customization card while waiting */}
          <form
            onSubmit={handleSaveWaitingProfile}
            style={{
              backgroundColor: '#2B2E3B',
              borderRadius: '12px',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: '#9CA3AF',
              }}
            >
              Customize Your Profile While Waiting
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <label
                style={{
                  position: 'relative',
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  backgroundColor: currentUser.avatarColor || '#5865F2',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '20px',
                  fontWeight: 800,
                  color: '#FFFFFF',
                  cursor: 'pointer',
                  overflow: 'hidden',
                  flexShrink: 0,
                  border: '2px solid rgba(255,255,255,0.16)',
                }}
                title="Click to upload avatar"
              >
                {currentUser.avatarUrl ? (
                  <img
                    src={currentUser.avatarUrl}
                    alt={currentUser.displayName}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  (currentUser.displayName || currentUser.username).slice(0, 2).toUpperCase()
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  style={{ display: 'none' }}
                />
              </label>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <input
                  type="text"
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  placeholder="Display Name"
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    border: '1px solid rgba(255,255,255,0.1)',
                    backgroundColor: '#191B22',
                    color: '#FFFFFF',
                    fontSize: '13px',
                    outline: 'none',
                  }}
                />
                <input
                  type="text"
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder="Status / Bio"
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    border: '1px solid rgba(255,255,255,0.1)',
                    backgroundColor: '#191B22',
                    color: '#D1D5DB',
                    fontSize: '12px',
                    outline: 'none',
                  }}
                />
              </div>
              <button
                type="submit"
                disabled={savingProfile}
                style={{
                  padding: '9px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#5865F2',
                  color: '#FFFFFF',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {savingProfile ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>

          {statusMessage && (
            <div
              style={{
                fontSize: '12px',
                color: '#A5B4FC',
                backgroundColor: 'rgba(99, 102, 241, 0.12)',
                padding: '10px 12px',
                borderRadius: '8px',
              }}
            >
              {statusMessage}
            </div>
          )}

          {/* Actions */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <button
              type="button"
              onClick={handleCheckStatus}
              disabled={checking}
              style={{
                flex: 1,
                padding: '11px 16px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#3B4268',
                color: '#FFFFFF',
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {checking ? 'Checking Status...' : 'Check Approval Status'}
            </button>
            <button
              type="button"
              onClick={() => logoutAccount()}
              style={{
                padding: '11px 16px',
                borderRadius: '10px',
                border: '1px solid rgba(255,255,255,0.12)',
                backgroundColor: 'transparent',
                color: '#E5E7EB',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Sign Out
            </button>
          </div>

          {savedAccounts.filter((a) => a.userId !== currentUser.userId).length > 0 && (
            <div
              style={{
                paddingTop: '12px',
                borderTop: '1px solid rgba(255,255,255,0.08)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#9CA3AF', textTransform: 'uppercase' }}>
                Switch to Saved Account
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {savedAccounts
                  .filter((a) => a.userId !== currentUser.userId)
                  .map((acc) => (
                    <button
                      key={acc.userId}
                      type="button"
                      onClick={() => switchAccount(acc.token)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: '1px solid rgba(255,255,255,0.1)',
                        backgroundColor: '#191B22',
                        color: '#E5E7EB',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      @{acc.username}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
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
  const isAwaitingApproval = Boolean(
    currentUser &&
      currentUser.powerLevel < 100 &&
      (currentUser.approvalStatus === 'pending' || currentUser.approvalStatus === 'rejected')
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
      ) : !loading && authenticated && currentUser && isAwaitingApproval ? (
        <TiziPendingApprovalView />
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
