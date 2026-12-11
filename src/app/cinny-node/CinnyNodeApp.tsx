import React, { useEffect, useState } from 'react';
import { Box, config } from 'folds';
import { CinnyNodeProvider, useCinnyNode } from './CinnyNodeContext';
import { CinnyGlobalModals } from './CinnyViewsAndModals';
import { TiziCustomContextMenu } from './TiziCustomContextMenu';
import { TelegramWorkspace } from '../telegram/TelegramWorkspace';
import { TelegramAuthScreen } from '../telegram/TelegramAuthScreen';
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
        fontFamily: config.font.Inter,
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
          fontFamily: config.font.Inter,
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
                is registered and encrypted. An administrator has been notified. This screen will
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
    openContextMenu,
    closeContextMenu,
    highContrast,
  } = useCinnyNode();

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
          onContextMenu={(e: any) => {
            e.preventDefault();
          }}
        >
          <TelegramAuthScreen />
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
            height: '100%',
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          <TelegramWorkspace />
          <ModalErrorBoundary>
            <CinnyGlobalModals />
          </ModalErrorBoundary>
          <TiziCustomContextMenu />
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
