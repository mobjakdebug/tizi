import React, { useEffect, useMemo, useState } from 'react';
import { Camera, Clock, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { CinnyNodeProvider, useCinnyNode } from './CinnyNodeContext';
import { TelegramModals } from '../telegram/TelegramModals';
import { TelegramContextMenu } from '../telegram/TelegramContextMenu';
import { TelegramWorkspace } from '../telegram/TelegramWorkspace';
import { TelegramAuthScreen } from '../telegram/TelegramAuthScreen';
import { TelegramAvatar } from '../telegram/TelegramAvatar';
import { resolveTelegramTheme } from '../telegram/telegramTheme';
import '../telegram/telegram.css';
import { parseJsonResponse } from './apiClientHelpers';
import { TiziDeyIntro2D } from '../intro/TiziDeyIntro2D';
import {
  INTRO_EXIT_MS,
  INTRO_HOLD_MS,
  shouldSkipIntro,
} from '../intro/tiziIntroMath';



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
    authToken,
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
      const res = await fetch('/api/bootstrap', {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      if (res.ok) {
        const data = await parseJsonResponse<{ currentUser?: { approvalStatus?: string } }>(res);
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
      data-testid="tg-pending-approval"
      style={{
        width: '100%',
        height: '100%',
        minHeight: '100vh',
        backgroundColor: 'var(--tg-bg-secondary, #181818)',
        color: 'var(--tg-text-primary, #FFFFFF)',
        fontFamily: "var(--tizi-font-body, 'DM Sans', sans-serif)",
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        overflowY: 'auto',
      }}
    >
      <div
        className="tg-modal-card"
        style={{
          maxWidth: '480px',
          maxHeight: 'none',
        }}
      >
        {/* Telegram Header */}
        <div
          style={{
            padding: '24px 24px 18px',
            borderBottom: '1px solid var(--tg-border)',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: '50%',
              backgroundColor: isRejected
                ? 'rgba(239, 83, 80, 0.14)'
                : 'var(--tg-accent-soft)',
              color: isRejected ? '#EF5350' : 'var(--tg-accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {isRejected ? <ShieldAlert size={26} /> : <Clock size={26} />}
          </div>
          <div style={{ minWidth: 0 }}>
            <h1
              style={{
                margin: 0,
                fontSize: '20px',
                fontWeight: 700,
                color: 'var(--tg-text-primary)',
                lineHeight: 1.25,
              }}
            >
              {isRejected ? 'Membership Request Declined' : 'Awaiting Server Approval'}
            </h1>
            <div style={{ fontSize: '13px', color: 'var(--tg-text-muted)', marginTop: 3 }}>
              @{currentUser.username}
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="tg-modal-body" style={{ padding: '20px 24px 24px' }}>
          <div className="tg-surface-card" style={{ fontSize: '13.5px', lineHeight: 1.55, color: 'var(--tg-text-secondary)' }}>
            {isRejected ? (
              <span>
                An administrator reviewed your registration request for{' '}
                <strong style={{ color: 'var(--tg-text-primary)' }}>@{currentUser.username}</strong>{' '}
                and declined access to this server.
              </span>
            ) : (
              <span>
                Your account{' '}
                <strong style={{ color: 'var(--tg-text-primary)' }}>@{currentUser.username}</strong>{' '}
                is registered. An administrator has been notified and this page will unlock automatically once approved.
              </span>
            )}
            {myRequest?.message && (
              <div
                style={{
                  marginTop: '6px',
                  paddingTop: '8px',
                  borderTop: '1px solid var(--tg-border)',
                  fontSize: '12.5px',
                  color: 'var(--tg-text-muted)',
                }}
              >
                Note: <span style={{ color: 'var(--tg-text-primary)' }}>"{myRequest.message}"</span>
              </div>
            )}
          </div>

          {/* Profile customization card while waiting */}
          <form onSubmit={handleSaveWaitingProfile} className="tg-surface-card" style={{ gap: '12px' }}>
            <div className="tg-field-label" style={{ marginBottom: 0 }}>
              Customize Profile While Waiting
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <label
                style={{
                  position: 'relative',
                  cursor: 'pointer',
                  flexShrink: 0,
                  borderRadius: '50%',
                  display: 'inline-block',
                }}
                title="Upload profile photo"
              >
                <TelegramAvatar
                  name={editDisplayName || currentUser.displayName || currentUser.username}
                  seed={currentUser.userId}
                  avatarUrl={currentUser.avatarUrl}
                  avatarColor={currentUser.avatarColor}
                  size={56}
                />
                <span
                  style={{
                    position: 'absolute',
                    right: -2,
                    bottom: -2,
                    width: 22,
                    height: 22,
                    borderRadius: '50%',
                    backgroundColor: 'var(--tg-accent)',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '2px solid var(--tg-bg-secondary)',
                  }}
                >
                  <Camera size={11} />
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  style={{ display: 'none' }}
                />
              </label>

              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <input
                  type="text"
                  className="tg-input"
                  style={{ height: 38 }}
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  placeholder="Display Name"
                />
                <input
                  type="text"
                  className="tg-input"
                  style={{ height: 38, fontSize: '13px' }}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder="Bio or status note"
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="submit"
                className="tg-btn tg-btn-primary"
                style={{ height: 34, fontSize: '13px' }}
                disabled={savingProfile}
              >
                {savingProfile ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>

          {statusMessage && (
            <div
              style={{
                fontSize: '13px',
                color: 'var(--tg-accent)',
                backgroundColor: 'var(--tg-accent-soft)',
                padding: '10px 12px',
                borderRadius: '10px',
              }}
            >
              {statusMessage}
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              className="tg-btn tg-btn-primary"
              style={{ flex: 1, height: 42 }}
              onClick={handleCheckStatus}
              disabled={checking}
            >
              <RefreshCw size={15} />
              <span>{checking ? 'Checking Status...' : 'Check Approval Status'}</span>
            </button>
            <button
              type="button"
              className="tg-btn"
              style={{ height: 42 }}
              onClick={() => logoutAccount()}
            >
              <LogOut size={15} />
              <span>Sign Out</span>
            </button>
          </div>

          {savedAccounts.filter((a) => a.userId !== currentUser.userId).length > 0 && (
            <div
              style={{
                paddingTop: '12px',
                borderTop: '1px solid var(--tg-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div className="tg-field-label" style={{ marginBottom: 0 }}>
                Switch Account
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {savedAccounts
                  .filter((a) => a.userId !== currentUser.userId)
                  .map((acc) => (
                    <button
                      key={acc.userId}
                      type="button"
                      className="tg-btn"
                      style={{ height: 34, padding: '0 12px', fontSize: '12.5px' }}
                      onClick={() => switchAccount(acc.token)}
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
    openContextMenu,
    closeContextMenu,
    highContrast,
    reducedMotion,
    themeId,
    accentColor,
  } = useCinnyNode();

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
    root.style.setProperty('--tg-accent-soft', `${resolvedTheme.accent}24`);
    root.style.setProperty('--tg-date-pill-bg', resolvedTheme.datePillBg);
    root.style.setProperty('--tg-date-pill-text', resolvedTheme.datePillText);
    root.style.setProperty('--tg-shadow-float', resolvedTheme.shadowFloat);
    root.style.setProperty('--tg-shadow-bubble', resolvedTheme.shadowBubble);
  }, [resolvedTheme]);

  const isAwaitingApproval = Boolean(
    currentUser &&
      currentUser.powerLevel < 100 &&
      (currentUser.approvalStatus === 'pending' || currentUser.approvalStatus === 'rejected')
  );

  const skipIntroInitially = useMemo(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const search = typeof window !== 'undefined' ? window.location.search : '';
    return shouldSkipIntro({
      reducedMotionPref: reducedMotion,
      prefersReducedMotion: prefersReduced,
      search,
    });
  }, [reducedMotion]);

  const [introVisualReady, setIntroVisualReady] = useState(skipIntroInitially);
  const [minIntroElapsed, setMinIntroElapsed] = useState(skipIntroInitially);
  const [hideIntroOverlay, setHideIntroOverlay] = useState(skipIntroInitially);

  useEffect(() => {
    if (skipIntroInitially) {
      setIntroVisualReady(true);
      setMinIntroElapsed(true);
      setHideIntroOverlay(true);
      return;
    }
    // Safety fallback in case WebGL takes unexpectedly long or fails silently
    const fallback = setTimeout(() => {
      setIntroVisualReady(true);
    }, 1500);
    return () => clearTimeout(fallback);
  }, [skipIntroInitially]);

  useEffect(() => {
    if (skipIntroInitially || !introVisualReady) return;
    const t = setTimeout(() => {
      setMinIntroElapsed(true);
    }, INTRO_HOLD_MS);
    return () => clearTimeout(t);
  }, [skipIntroInitially, introVisualReady]);

  const introFinished = !loading && minIntroElapsed;

  useEffect(() => {
    if (!introFinished || hideIntroOverlay) return;
    const t = setTimeout(() => {
      setHideIntroOverlay(true);
    }, INTRO_EXIT_MS);
    return () => clearTimeout(t);
  }, [introFinished, hideIntroOverlay]);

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

  return (
    <div
      data-state={hideIntroOverlay ? 'ready' : 'intro'}
      style={{
        width: '100%',
        height: '100%',
        filter: highContrast ? 'contrast(1.12)' : undefined,
      }}
    >
      {!hideIntroOverlay && (
        <TiziDeyIntro2D
          exiting={introFinished}
          onReady={() => setIntroVisualReady(true)}
          onSkip={() => {
            setIntroVisualReady(true);
            setMinIntroElapsed(true);
            setHideIntroOverlay(true);
          }}
        />
      )}
      {!loading && (!authenticated || !currentUser) ? (
        <div
          style={{ width: '100%', height: '100%' }}
          onContextMenu={(e) => {
            e.preventDefault();
          }}
        >
          <TelegramAuthScreen />
        </div>
      ) : !loading && authenticated && currentUser && isAwaitingApproval ? (
        <TiziPendingApprovalView />
      ) : !loading && authenticated && currentUser ? (
        <div
          onClick={() => closeContextMenu()}
          onContextMenu={(e) => {
            if (e.defaultPrevented) return;
            e.preventDefault();
            openContextMenu({
              x: e.clientX,
              y: e.clientY,
              kind: 'global',
            });
          }}
          style={{
            flex: 1,
            width: '100%',
            height: '100%',
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          <TelegramWorkspace />
          <ModalErrorBoundary>
            <TelegramModals />
          </ModalErrorBoundary>
          <TelegramContextMenu />
        </div>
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
