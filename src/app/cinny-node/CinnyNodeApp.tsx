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

const HERO_WIREFRAMES = [150, 184, 218, 252, 286];

interface GlassShardSpec {
  id: string;
  width: number;
  height: number;
  left: string;
  top: string;
  rotate: number;
  skewX: number;
  fromX: number;
  fromY: number;
  delay: number;
  variant: 'obsidian' | 'lavender' | 'frost';
  zIndex: number;
}

const HERO_SHARDS: GlassShardSpec[] = [
  {
    id: 'back-wing-left',
    width: 112,
    height: 158,
    left: '14%',
    top: '20%',
    rotate: -38,
    skewX: -18,
    fromX: -54,
    fromY: 26,
    delay: 0.02,
    variant: 'obsidian',
    zIndex: 1,
  },
  {
    id: 'core-frost-deep',
    width: 156,
    height: 116,
    left: '26%',
    top: '30%',
    rotate: -34,
    skewX: -22,
    fromX: -36,
    fromY: 32,
    delay: 0.08,
    variant: 'frost',
    zIndex: 2,
  },
  {
    id: 'core-lavender-glow',
    width: 162,
    height: 122,
    left: '31%',
    top: '26%',
    rotate: -35,
    skewX: -20,
    fromX: 0,
    fromY: 40,
    delay: 0.14,
    variant: 'lavender',
    zIndex: 3,
  },
  {
    id: 'front-blade-top',
    width: 78,
    height: 164,
    left: '40%',
    top: '8%',
    rotate: 34,
    skewX: -14,
    fromX: 38,
    fromY: -44,
    delay: 0.18,
    variant: 'obsidian',
    zIndex: 5,
  },
  {
    id: 'right-frost-sheet',
    width: 132,
    height: 108,
    left: '50%',
    top: '34%',
    rotate: -34,
    skewX: -18,
    fromX: 50,
    fromY: -18,
    delay: 0.22,
    variant: 'frost',
    zIndex: 4,
  },
  {
    id: 'front-shard-bottom',
    width: 74,
    height: 154,
    left: '47%',
    top: '44%',
    rotate: 33,
    skewX: -16,
    fromX: 46,
    fromY: 42,
    delay: 0.26,
    variant: 'obsidian',
    zIndex: 6,
  },
  {
    id: 'top-obsidian-strip',
    width: 106,
    height: 76,
    left: '58%',
    top: '18%',
    rotate: 36,
    skewX: -18,
    fromX: 56,
    fromY: -36,
    delay: 0.2,
    variant: 'obsidian',
    zIndex: 5,
  },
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
        background:
          'radial-gradient(circle at 50% 44%, #181A24 0%, #0E1016 52%, #08090C 100%)',
        fontFamily: "var(--tizi-font-display, 'Plus Jakarta Sans', 'DM Sans', sans-serif)",
        overflow: 'hidden',
        userSelect: 'none',
        cursor: 'pointer',
        pointerEvents: exiting ? 'none' : 'auto',
        opacity: exiting ? 0 : 1,
        transform: exiting ? 'scale(1.02)' : 'scale(1)',
        transition:
          'opacity 420ms cubic-bezier(0.16, 1, 0.3, 1), transform 420ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      <style>{`
        @keyframes tiziWireframeExpand {
          0% {
            opacity: 0;
            transform: rotate(45deg) scale(0.72);
          }
          100% {
            opacity: 1;
            transform: rotate(45deg) scale(1);
          }
        }
        @keyframes tiziAmbientFade {
          0% {
            opacity: 0;
            transform: scale(0.7);
          }
          100% {
            opacity: 0.85;
            transform: scale(1);
          }
        }
        @keyframes tiziShardArrive {
          0% {
            opacity: 0;
            transform: translate3d(var(--sx), var(--sy), 0) rotate(var(--srot)) skewX(var(--sskew)) scale(0.86);
          }
          100% {
            opacity: 1;
            transform: translate3d(0, 0, 0) rotate(var(--srot)) skewX(var(--sskew)) scale(1);
          }
        }
        @keyframes tiziShardFloat {
          0% {
            transform: translate3d(0, 0, 0) rotate(var(--srot)) skewX(var(--sskew)) scale(1);
          }
          100% {
            transform: translate3d(0, -5px, 0) rotate(var(--srot)) skewX(var(--sskew)) scale(1);
          }
        }
        @keyframes tiziFloorShadow {
          0% {
            opacity: 0;
            transform: scaleX(0.65);
          }
          100% {
            opacity: 0.95;
            transform: scaleX(1);
          }
        }
        @keyframes tiziGlassGlint {
          0% {
            transform: translateX(-140%) skewX(-24deg);
            opacity: 0;
          }
          35% {
            opacity: 0.72;
          }
          100% {
            transform: translateX(220%) skewX(-24deg);
            opacity: 0;
          }
        }
        @keyframes tiziWordmarkReveal {
          0% {
            opacity: 0;
            transform: translateY(12px);
            letter-spacing: 0.26em;
          }
          100% {
            opacity: 1;
            transform: translateY(0);
            letter-spacing: -0.03em;
          }
        }
        @keyframes tiziWordmarkSweep {
          0% {
            background-position: 200% 50%;
          }
          100% {
            background-position: -100% 50%;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .tizi-intro-anim {
            animation: none !important;
            opacity: 1 !important;
          }
        }
      `}</style>

      {/* Studio Horizon Sheen & Violet Contact Glow */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: '26%',
          background:
            'linear-gradient(180deg, rgba(14,16,22,0) 0%, rgba(28,31,44,0.5) 38%, rgba(9,10,14,0.96) 100%)',
          borderTop: '1px solid rgba(255, 255, 255, 0.04)',
          pointerEvents: 'none',
        }}
      />

      {/* Layered 3D Glass Monolith Sculpture (inspired by tizi-hero-banner) */}
      <div
        style={{
          position: 'relative',
          width: 'min(420px, 86vw)',
          height: 'min(290px, 56vw)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          perspective: '1100px',
          marginBottom: '18px',
        }}
      >
        {/* Concentric Geometric Wireframe Diamonds */}
        {HERO_WIREFRAMES.map((size, idx) => (
          <div
            key={size}
            aria-hidden="true"
            className="tizi-intro-anim"
            style={{
              position: 'absolute',
              width: `calc(${size}px * 0.82)`,
              height: `calc(${size}px * 0.82)`,
              border: '1px solid rgba(255, 255, 255, 0.065)',
              borderRadius: '4px',
              transform: 'rotate(45deg)',
              animation: `tiziWireframeExpand 850ms cubic-bezier(0.16, 1, 0.3, 1) ${idx * 40}ms both`,
              pointerEvents: 'none',
            }}
          />
        ))}

        {/* Ambient Violet Core Diffusion */}
        <div
          aria-hidden="true"
          className="tizi-intro-anim"
          style={{
            position: 'absolute',
            width: '56%',
            height: '52%',
            borderRadius: '50%',
            background:
              'radial-gradient(circle, rgba(135,116,225,0.42) 0%, rgba(96,82,190,0.14) 55%, rgba(0,0,0,0) 78%)',
            filter: 'blur(26px)',
            animation: 'tiziAmbientFade 900ms cubic-bezier(0.16, 1, 0.3, 1) both',
            pointerEvents: 'none',
          }}
        />

        {/* Intersecting Frosted & Obsidian Glass Shards */}
        {HERO_SHARDS.map((shard) => {
          const isLavender = shard.variant === 'lavender';
          const isFrost = shard.variant === 'frost';
          const background = isLavender
            ? 'linear-gradient(135deg, rgba(226, 224, 255, 0.42) 0%, rgba(135, 116, 225, 0.56) 52%, rgba(28, 30, 48, 0.78) 100%)'
            : isFrost
            ? 'linear-gradient(135deg, rgba(215, 222, 240, 0.28) 0%, rgba(120, 128, 158, 0.16) 58%, rgba(22, 24, 34, 0.68) 100%)'
            : 'linear-gradient(145deg, rgba(36, 40, 52, 0.82) 0%, rgba(12, 13, 18, 0.92) 60%, rgba(24, 27, 38, 0.88) 100%)';

          const border = isLavender
            ? '1px solid rgba(224, 220, 255, 0.52)'
            : isFrost
            ? '1px solid rgba(255, 255, 255, 0.34)'
            : '1px solid rgba(255, 255, 255, 0.22)';

          return (
            <div
              key={shard.id}
              aria-hidden="true"
              className="tizi-intro-anim"
              style={
                {
                  position: 'absolute',
                  left: shard.left,
                  top: shard.top,
                  width: `calc(${shard.width}px * 0.78)`,
                  height: `calc(${shard.height}px * 0.78)`,
                  zIndex: shard.zIndex,
                  '--sx': `${shard.fromX}px`,
                  '--sy': `${shard.fromY}px`,
                  '--srot': `${shard.rotate}deg`,
                  '--sskew': `${shard.skewX}deg`,
                  transform: `rotate(${shard.rotate}deg) skewX(${shard.skewX}deg)`,
                  background,
                  border,
                  borderRadius: '4px',
                  backdropFilter: isLavender || isFrost ? 'blur(14px)' : 'blur(6px)',
                  boxShadow: isLavender
                    ? '0 22px 46px rgba(105, 86, 210, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.48)'
                    : '0 24px 44px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(255, 255, 255, 0.24)',
                  animation: `tiziShardArrive 900ms cubic-bezier(0.16, 1, 0.3, 1) ${shard.delay}s both, tiziShardFloat 3200ms ease-in-out ${shard.delay + 0.85}s infinite alternate`,
                  overflow: 'hidden',
                  pointerEvents: 'none',
                } as React.CSSProperties
              }
            >
              <div
                className="tizi-intro-anim"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '48%',
                  background:
                    'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.22) 50%, rgba(255,255,255,0) 100%)',
                  animation: `tiziGlassGlint 1.35s cubic-bezier(0.22, 1, 0.36, 1) ${shard.delay + 0.32}s forwards`,
                  opacity: 0,
                }}
              />
            </div>
          );
        })}

        {/* Floor Contact Shadow Bounce under Sculpture */}
        <div
          aria-hidden="true"
          className="tizi-intro-anim"
          style={{
            position: 'absolute',
            bottom: '-10px',
            width: '68%',
            height: '22px',
            borderRadius: '50%',
            background:
              'radial-gradient(ellipse at center, rgba(118, 98, 218, 0.42) 0%, rgba(10, 12, 18, 0.85) 55%, rgba(0, 0, 0, 0) 78%)',
            filter: 'blur(8px)',
            animation: 'tiziFloorShadow 900ms cubic-bezier(0.16, 1, 0.3, 1) 150ms both',
            pointerEvents: 'none',
          }}
        />
      </div>

      {/* Crisp tizi Wordmark Reveal */}
      <div
        className="tizi-intro-anim"
        style={{
          fontFamily: "var(--tizi-font-display, 'Plus Jakarta Sans', 'DM Sans', sans-serif)",
          fontSize: 'clamp(2.5rem, 5.5vw, 3.6rem)',
          fontWeight: 800,
          lineHeight: 1,
          backgroundImage:
            'linear-gradient(110deg, #E5E9F4 32%, #FFFFFF 48%, #B6ACF4 56%, #E5E9F4 68%)',
          backgroundSize: '240% 100%',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          color: '#F4F6FA',
          animation:
            'tiziWordmarkReveal 850ms cubic-bezier(0.16, 1, 0.3, 1) 240ms both, tiziWordmarkSweep 1400ms cubic-bezier(0.22, 1, 0.36, 1) 320ms forwards',
          position: 'relative',
          zIndex: 2,
        }}
      >
        tizi
      </div>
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

  const [minIntroElapsed, setMinIntroElapsed] = useState(false);
  const [hideIntroOverlay, setHideIntroOverlay] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setMinIntroElapsed(true);
    }, 1650);
    return () => clearTimeout(t);
  }, []);

  const introFinished = !loading && minIntroElapsed;

  useEffect(() => {
    if (!introFinished) return;
    const t = setTimeout(() => {
      setHideIntroOverlay(true);
    }, 420);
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
