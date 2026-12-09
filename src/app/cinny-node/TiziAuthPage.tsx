import React, { useEffect, useState } from 'react';
import {
  Avatar,
  Box,
  Button,
  Icon,
  IconButton,
  Icons,
  Input,
  Scroll,
  Text,
  config,
} from 'folds';
import { ContainerColor } from '../styles/ContainerColor.css';
import { nameInitials } from '../utils/common';
import { useCinnyNode } from './CinnyNodeContext';

const AVATAR_SWATCHES = ['#5865F2', '#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EC4899'];

export function TiziAuthPage() {
  const {
    users,
    savedAccounts,
    securityPolicy,
    registerAccount,
    loginAccount,
    resetPasswordAccount,
    switchAccount,
    removeSavedAccount,
  } = useCinnyNode();

  const isFreshInstance = users.length === 0 && savedAccounts.length === 0;
  const [mode, setMode] = useState<'login' | 'register'>(isFreshInstance ? 'register' : 'login');

  const [username, setUsername] = useState(() => savedAccounts[0]?.username || '');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [registrationKey, setRegistrationKey] = useState('');
  const [showOptionalRegKey, setShowOptionalRegKey] = useState(false);
  const [joinReason, setJoinReason] = useState('');
  const [avatarColor, setAvatarColor] = useState(AVATAR_SWATCHES[0]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resumingUserId, setResumingUserId] = useState<string | null>(null);
  const [publicPolicy, setPublicPolicy] = useState<{
    requireRegistrationKey: boolean;
    requireJoinApproval: boolean;
    isFirstUser: boolean;
  }>({
    requireRegistrationKey: Boolean(securityPolicy?.requireRegistrationKey),
    requireJoinApproval: Boolean(securityPolicy?.requireJoinApproval),
    isFirstUser: isFreshInstance,
  });

  useEffect(() => {
    let active = true;
    fetch('/api/auth/policy')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setPublicPolicy({
          requireRegistrationKey: Boolean(data.requireRegistrationKey),
          requireJoinApproval: Boolean(data.requireJoinApproval),
          isFirstUser: Boolean(data.isFirstUser),
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [securityPolicy]);

  const needsRegKey =
    mode === 'register' &&
    !publicPolicy.isFirstUser &&
    (publicPolicy.requireRegistrationKey || Boolean(securityPolicy?.requireRegistrationKey));

  const needsApproval =
    mode === 'register' &&
    !publicPolicy.isFirstUser &&
    (publicPolicy.requireJoinApproval || Boolean(securityPolicy?.requireJoinApproval));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username.trim()) {
      setError('Please enter a username.');
      return;
    }
    if (!password || password.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }

    if (mode === 'register' && confirmPassword && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (needsRegKey && !registrationKey.trim()) {
      setError('A valid Registration Key from the server administrator is required.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        await registerAccount({
          username: username.trim(),
          displayName: displayName.trim() || username.trim(),
          password,
          avatarColor,
          bio: '',
          registrationKey: registrationKey.trim() || undefined,
          joinReason: joinReason.trim() || undefined,
        });
      } else {
        await loginAccount({
          username: username.trim(),
          password,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box
      grow="Yes"
      className={ContainerColor({ variant: 'Background' })}
      style={{
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        backgroundColor: 'var(--tizi-bg-app)',
        color: 'var(--tizi-text-primary)',
        fontFamily: config.font.Inter,
      }}
    >
      <style>{`
        .tizi-auth-grid {
          display: grid;
          grid-template-columns: minmax(420px, 1.08fr) minmax(420px, 0.92fr);
          width: 100%;
          height: 100vh;
        }
        .tizi-auth-mobile-brand {
          display: none;
        }
        @media (max-width: 920px) {
          .tizi-auth-grid {
            grid-template-columns: 1fr;
          }
          .tizi-auth-brand-pane {
            display: none !important;
          }
          .tizi-auth-mobile-brand {
            display: flex;
            align-items: center;
            gap: 12px;
            margin-bottom: 4px;
          }
        }
      `}</style>

      <div className="tizi-auth-grid">
        {/* Left Architectural Showcase Pane */}
        <div
          className="tizi-auth-brand-pane"
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: '48px 56px',
            backgroundColor: 'var(--tizi-bg-rail)',
            borderRight: '1px solid var(--tizi-border-subtle)',
          }}
        >
          {/* Brand Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <img
                src="/assets/aistudio/Gemini_Generated_Image_e4ldkpe4ldkpe4ld_4cc7d410.jpg"
                alt="tizi logo"
                draggable={false}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: '10px',
                  objectFit: 'cover',
                  border: '1px solid rgba(255, 255, 255, 0.14)',
                  boxShadow: '0 6px 18px rgba(0, 0, 0, 0.35)',
                }}
              />
              <span
                style={{
                  fontSize: '24px',
                  fontWeight: 800,
                  letterSpacing: '-0.045em',
                  color: 'var(--tizi-text-primary)',
                }}
              >
                tizi
              </span>
            </div>

            <div
              className="tizi-tabular"
              style={{
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--tizi-text-muted)',
              }}
            >
              Self-Hosted Server
            </div>
          </div>

          {/* Telegram / Signal Inspired First-Watch Preview & Headline */}
          <div style={{ maxWidth: 520, display: 'flex', flexDirection: 'column', gap: '28px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <h1
                style={{
                  margin: 0,
                  fontSize: 'clamp(1.95rem, 2.9vw, 2.55rem)',
                  fontWeight: 800,
                  lineHeight: 1.08,
                  letterSpacing: '-0.035em',
                  color: 'var(--tizi-text-primary)',
                }}
              >
                Fast, private messaging for your own server.
              </h1>
              <p
                style={{
                  margin: 0,
                  fontSize: '14.5px',
                  lineHeight: 1.55,
                  color: 'var(--tizi-text-secondary)',
                  maxWidth: '48ch',
                }}
              >
                End-to-end encrypted channels, direct chats, voice notes, polls, and WebRTC calls
                hosted entirely on your infrastructure.
              </p>
            </div>

            {/* Clean Telegram / Signal Encrypted Conversation Preview */}
            <div
              aria-hidden="true"
              style={{
                borderRadius: '16px',
                backgroundColor: 'var(--tizi-bg-canvas)',
                border: '1px solid var(--tizi-border-subtle)',
                overflow: 'hidden',
                boxShadow: '0 18px 40px rgba(0, 0, 0, 0.32)',
              }}
            >
              {/* Preview Channel Bar */}
              <div
                style={{
                  padding: '11px 16px',
                  borderBottom: '1px solid var(--tizi-border-subtle)',
                  backgroundColor: 'var(--tizi-bg-sidebar)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '9px',
                      backgroundColor: '#3B4268',
                      color: '#A5B4FC',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      fontSize: '13px',
                    }}
                  >
                    #
                  </div>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--tizi-text-primary)' }}>
                      general
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--tizi-text-muted)' }}>
                      AES-256-GCM encrypted
                    </div>
                  </div>
                </div>
                <span
                  className="tizi-tabular"
                  style={{ fontSize: '11px', color: '#10B981', fontWeight: 600 }}
                >
                  Verified
                </span>
              </div>

              {/* Preview Bubbles */}
              <div
                style={{
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                {/* Incoming Bubble */}
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px', maxWidth: '84%' }}>
                  <div
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: '50%',
                      backgroundColor: '#3B82F6',
                      color: '#FFFFFF',
                      fontSize: '10.5px',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    ML
                  </div>
                  <div
                    style={{
                      padding: '9px 13px',
                      borderRadius: '16px 16px 16px 4px',
                      backgroundColor: '#222634',
                      border: '1px solid rgba(255,255,255,0.05)',
                      fontSize: '13px',
                      lineHeight: 1.45,
                      color: 'var(--tizi-text-primary)',
                    }}
                  >
                    <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#93C5FD', marginBottom: '2px' }}>
                      Maya
                    </div>
                    Keys synced across desktop and phone. Ready to switch over to PostgreSQL?
                  </div>
                </div>

                {/* Incoming Voice Note Bubble */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingLeft: '34px', maxWidth: '78%' }}>
                  <div
                    style={{
                      padding: '8px 12px',
                      borderRadius: '16px 16px 16px 4px',
                      backgroundColor: '#222634',
                      border: '1px solid rgba(255,255,255,0.05)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      width: '220px',
                    }}
                  >
                    <div
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: '50%',
                        backgroundColor: 'var(--tizi-accent)',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '10px',
                        flexShrink: 0,
                      }}
                    >
                      ▶
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flex: 1, height: '18px' }}>
                      {[35, 68, 45, 90, 62, 82, 40, 74, 55, 88, 48, 32].map((h, i) => (
                        <span
                          key={i}
                          style={{
                            flex: 1,
                            height: `${h}%`,
                            borderRadius: '2px',
                            backgroundColor: i < 5 ? 'var(--tizi-accent)' : 'rgba(255,255,255,0.22)',
                          }}
                        />
                      ))}
                    </div>
                    <span className="tizi-tabular" style={{ fontSize: '10.5px', color: 'var(--tizi-text-muted)' }}>
                      0:14
                    </span>
                  </div>
                </div>

                {/* Outgoing Bubble */}
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <div
                    style={{
                      padding: '9px 13px',
                      borderRadius: '16px 16px 4px 16px',
                      backgroundColor: '#3E4C8A',
                      color: '#FFFFFF',
                      fontSize: '13px',
                      lineHeight: 1.45,
                      maxWidth: '80%',
                    }}
                  >
                    <div>Migrated cleanly in 6ms. Jumping into the voice lounge now.</div>
                    <div
                      className="tizi-tabular"
                      style={{
                        fontSize: '10.5px',
                        color: 'rgba(255,255,255,0.72)',
                        textAlign: 'right',
                        marginTop: '3px',
                      }}
                    >
                      11:04 ✓✓
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Node Telemetry Footer */}
          <div
            className="tizi-tabular"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
              fontSize: '12px',
              color: 'var(--tizi-text-muted)',
              paddingTop: '16px',
              borderTop: '1px solid var(--tizi-border-subtle)',
            }}
          >
            <span>
              {users.length === 0
                ? 'First account registered becomes Server Owner (PL 100)'
                : `${users.length} registered ${users.length === 1 ? 'member' : 'members'} on this server`}
            </span>
            <span>
              {needsRegKey
                ? 'Invite Key Required'
                : needsApproval
                ? 'Admin Approval Enabled'
                : 'Open Registration'}
            </span>
          </div>
        </div>

        {/* Right Authentication Form Pane */}
        <Scroll variant="Background" size="300" visibility="Hover" hideTrack>
          <main
            style={{
              minHeight: '100vh',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              padding: '32px 24px',
              backgroundColor: 'var(--tizi-bg-canvas)',
            }}
          >
            <div
              style={{
                width: '100%',
                maxWidth: 420,
                display: 'flex',
                flexDirection: 'column',
                gap: '22px',
              }}
            >
              {/* Mobile Brand Header (visible on phones <= 920px) */}
              <div className="tizi-auth-mobile-brand">
                <img
                  src="/assets/aistudio/Gemini_Generated_Image_e4ldkpe4ldkpe4ld_4cc7d410.jpg"
                  alt="tizi logo"
                  draggable={false}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: '12px',
                    objectFit: 'cover',
                    border: '1px solid rgba(255, 255, 255, 0.14)',
                  }}
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <span
                    style={{
                      fontSize: '22px',
                      fontWeight: 800,
                      letterSpacing: '-0.04em',
                      color: 'var(--tizi-text-primary)',
                      lineHeight: 1.1,
                    }}
                  >
                    tizi
                  </span>
                  <span style={{ fontSize: '12px', color: 'var(--tizi-text-muted)' }}>
                    Encrypted messaging &amp; voice
                  </span>
                </div>
              </div>

              {/* Heading */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <h2
                  style={{
                    margin: 0,
                    fontSize: '26px',
                    fontWeight: 800,
                    letterSpacing: '-0.03em',
                    color: 'var(--tizi-text-primary)',
                  }}
                >
                  {publicPolicy.isFirstUser
                    ? 'Set up your tizi server'
                    : mode === 'register'
                    ? 'Create your tizi account'
                    : 'Sign in to tizi'}
                </h2>
                <p
                  style={{
                    margin: 0,
                    fontSize: '13.5px',
                    lineHeight: 1.5,
                    color: 'var(--tizi-text-muted)',
                  }}
                >
                  {publicPolicy.isFirstUser
                    ? 'Create the initial account to claim Server Owner privileges.'
                    : mode === 'register'
                    ? 'Generate your device keypair and join this tizi server.'
                    : 'Enter your username and password to unlock your session.'}
                </p>
              </div>

              {/* Saved Accounts Quick Resume */}
              {savedAccounts.length > 0 && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    padding: '12px',
                    borderRadius: '12px',
                    backgroundColor: 'var(--tizi-bg-sidebar)',
                    border: '1px solid var(--tizi-border-subtle)',
                  }}
                >
                  <div
                    style={{
                      fontSize: '12px',
                      fontWeight: 700,
                      color: 'var(--tizi-text-secondary)',
                    }}
                  >
                    Saved sessions on this device
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {savedAccounts.map((acc) => (
                      <div
                        key={acc.userId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          padding: '8px 10px',
                          borderRadius: '9px',
                          backgroundColor: 'var(--tizi-bg-elevated)',
                          border: '1px solid var(--tizi-border-subtle)',
                        }}
                      >
                        <Box alignItems="Center" gap="200" style={{ minWidth: 0 }}>
                          <Avatar size="300" radii="Pill">
                            <Box
                              alignItems="Center"
                              justifyContent="Center"
                              style={{
                                width: '100%',
                                height: '100%',
                                backgroundColor: acc.avatarColor,
                                color: '#FFFFFF',
                                fontWeight: 700,
                              }}
                            >
                              <Text as="span" size="L400">
                                {nameInitials(acc.displayName)}
                              </Text>
                            </Box>
                          </Avatar>
                          <Box direction="Column" style={{ minWidth: 0 }}>
                            <Text size="T300" truncate style={{ fontWeight: 600 }}>
                              {acc.displayName}
                            </Text>
                            <Text size="T200" truncate style={{ color: 'var(--tizi-text-muted)' }}>
                              @{acc.username}
                            </Text>
                          </Box>
                        </Box>

                        <Box alignItems="Center" gap="100" shrink="No">
                          <button
                            type="button"
                            disabled={resumingUserId === acc.userId || submitting}
                            onClick={async () => {
                              setError('');
                              setResumingUserId(acc.userId);
                              try {
                                await switchAccount(acc.token || acc.userId);
                              } catch (resumeErr) {
                                setError(
                                  resumeErr instanceof Error
                                    ? resumeErr.message
                                    : 'Could not resume session'
                                );
                              } finally {
                                setResumingUserId(null);
                              }
                            }}
                            style={{
                              padding: '6px 12px',
                              borderRadius: '7px',
                              border: 'none',
                              backgroundColor: 'var(--tizi-accent)',
                              color: '#FFFFFF',
                              fontWeight: 600,
                              fontSize: '12px',
                              cursor: 'pointer',
                            }}
                          >
                            {resumingUserId === acc.userId ? 'Opening...' : 'Continue'}
                          </button>
                          <IconButton
                            type="button"
                            size="300"
                            variant="Surface"
                            radii="300"
                            aria-label="Remove Saved Session"
                            onClick={() => removeSavedAccount(acc.userId)}
                          >
                            <Icon size="50" src={Icons.Cross} />
                          </IconButton>
                        </Box>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Segmented Mode Switcher */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '4px',
                  padding: '4px',
                  borderRadius: '10px',
                  backgroundColor: 'var(--tizi-bg-sidebar)',
                  border: '1px solid var(--tizi-border-subtle)',
                }}
              >
                <button
                  type="button"
                  aria-label="Switch to Sign In"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  style={{
                    padding: '9px 14px',
                    borderRadius: '7px',
                    border: 'none',
                    backgroundColor: mode === 'login' ? 'var(--tizi-bg-elevated)' : 'transparent',
                    color: mode === 'login' ? 'var(--tizi-text-primary)' : 'var(--tizi-text-muted)',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: 'pointer',
                    boxShadow: mode === 'login' ? '0 1px 3px rgba(0,0,0,0.2)' : 'none',
                  }}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  aria-label="Switch to Register"
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  style={{
                    padding: '9px 14px',
                    borderRadius: '7px',
                    border: 'none',
                    backgroundColor: mode === 'register' ? 'var(--tizi-bg-elevated)' : 'transparent',
                    color:
                      mode === 'register' ? 'var(--tizi-text-primary)' : 'var(--tizi-text-muted)',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: 'pointer',
                    boxShadow: mode === 'register' ? '0 1px 3px rgba(0,0,0,0.2)' : 'none',
                  }}
                >
                  Create Account
                </button>
              </div>

              {/* Main Auth Form */}
              <form onSubmit={handleSubmit}>
                <Box direction="Column" gap="300">
                  <Box direction="Column" gap="100">
                    <label
                      htmlFor="tizi-auth-username"
                      style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--tizi-text-secondary)' }}
                    >
                      Username
                    </label>
                    <Input
                      id="tizi-auth-username"
                      value={username}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                        setUsername(e.target.value)
                      }
                      placeholder="e.g. alex"
                      aria-label="Auth Username"
                      variant="SurfaceVariant"
                      size="400"
                      radii="300"
                      before={<Icon size="50" src={Icons.User} />}
                    />
                  </Box>

                  {mode === 'register' && (
                    <Box direction="Column" gap="100">
                      <label
                        htmlFor="tizi-auth-displayname"
                        style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--tizi-text-secondary)' }}
                      >
                        Display Name
                      </label>
                      <Input
                        id="tizi-auth-displayname"
                        value={displayName}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setDisplayName(e.target.value)
                        }
                        placeholder="How your name appears in channels"
                        aria-label="Auth Display Name"
                        variant="SurfaceVariant"
                        size="400"
                        radii="300"
                      />
                    </Box>
                  )}

                  <Box direction="Column" gap="100">
                    <Box alignItems="Center" justifyContent="SpaceBetween">
                      <label
                        htmlFor="tizi-auth-password"
                        style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--tizi-text-secondary)' }}
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          fontSize: '11.5px',
                          fontWeight: 600,
                          color: 'var(--tizi-text-muted)',
                          cursor: 'pointer',
                        }}
                      >
                        {showPassword ? 'Hide' : 'Show'}
                      </button>
                    </Box>
                    <Input
                      id="tizi-auth-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                        setPassword(e.target.value)
                      }
                      placeholder="Minimum 4 characters"
                      aria-label="Auth Password"
                      variant="SurfaceVariant"
                      size="400"
                      radii="300"
                      before={<Icon size="50" src={Icons.Lock} />}
                    />
                  </Box>

                  {mode === 'register' && (
                    <>
                      <Box direction="Column" gap="100">
                        <label
                          htmlFor="tizi-auth-confirm"
                          style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--tizi-text-secondary)' }}
                        >
                          Confirm Password (Optional)
                        </label>
                        <Input
                          id="tizi-auth-confirm"
                          type={showPassword ? 'text' : 'password'}
                          value={confirmPassword}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                            setConfirmPassword(e.target.value)
                          }
                          placeholder="Repeat password"
                          aria-label="Auth Confirm Password"
                          variant="SurfaceVariant"
                          size="400"
                          radii="300"
                          before={<Icon size="50" src={Icons.Lock} />}
                        />
                      </Box>

                      {(needsRegKey || showOptionalRegKey) ? (
                        <Box
                          direction="Column"
                          gap="100"
                          style={{
                            padding: needsRegKey ? '10px 12px' : '0',
                            borderRadius: '10px',
                            backgroundColor: needsRegKey ? 'var(--tizi-accent-soft)' : 'transparent',
                            border: needsRegKey ? '1px solid var(--tizi-accent-border)' : 'none',
                          }}
                        >
                          <Box alignItems="Center" justifyContent="SpaceBetween">
                            <label
                              htmlFor="tizi-auth-regkey"
                              style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--tizi-text-secondary)' }}
                            >
                              {needsRegKey
                                ? 'Registration Key (Required by Admin)'
                                : 'Registration Key'}
                            </label>
                            {needsRegKey && (
                              <span
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  color: 'var(--tizi-accent)',
                                }}
                              >
                                Required
                              </span>
                            )}
                          </Box>
                          <Input
                            id="tizi-auth-regkey"
                            value={registrationKey}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                              setRegistrationKey(e.target.value)
                            }
                            placeholder="Enter server invite key"
                            aria-label="Registration Key"
                            variant="SurfaceVariant"
                            size="400"
                            radii="300"
                            before={<Icon size="50" src={Icons.ShieldLock} />}
                            style={{ fontFamily: 'monospace' }}
                          />
                        </Box>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowOptionalRegKey(true)}
                          style={{
                            alignSelf: 'flex-start',
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            fontSize: '12px',
                            fontWeight: 600,
                            color: 'var(--tizi-text-muted)',
                            cursor: 'pointer',
                          }}
                        >
                          Have a server registration key?
                        </button>
                      )}

                      {needsApproval && (
                        <Box direction="Column" gap="100">
                          <label
                            htmlFor="tizi-auth-reason"
                            style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--tizi-text-secondary)' }}
                          >
                            Note for Administrator Approval
                          </label>
                          <Input
                            id="tizi-auth-reason"
                            value={joinReason}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                              setJoinReason(e.target.value)
                            }
                            placeholder="Short note for the server administrator"
                            aria-label="Join Request Reason"
                            variant="SurfaceVariant"
                            size="400"
                            radii="300"
                          />
                        </Box>
                      )}

                      <Box direction="Column" gap="100">
                        <Text size="L400">Profile Accent Color</Text>
                        <Box gap="100" wrap="Wrap">
                          {AVATAR_SWATCHES.map((swatch) => (
                            <button
                              key={swatch}
                              type="button"
                              onClick={() => setAvatarColor(swatch)}
                              style={{
                                width: 26,
                                height: 26,
                                borderRadius: '8px',
                                backgroundColor: swatch,
                                border:
                                  avatarColor === swatch
                                    ? '2px solid #FFFFFF'
                                    : '2px solid transparent',
                                boxShadow:
                                  avatarColor === swatch ? `0 0 0 2px ${swatch}` : 'none',
                                cursor: 'pointer',
                              }}
                            />
                          ))}
                        </Box>
                      </Box>
                    </>
                  )}

                  {error && (
                    <div
                      style={{
                        padding: '10px 12px',
                        borderRadius: '10px',
                        backgroundColor: 'rgba(239, 68, 68, 0.12)',
                        border: '1px solid rgba(239, 68, 68, 0.4)',
                      }}
                    >
                      <Box direction="Column" gap="200">
                        <Text size="T200" style={{ color: '#EF4444', fontWeight: 600 }}>
                          {error}
                        </Text>
                        {mode === 'login' && username.trim() && password.length >= 4 && (
                          <Button
                            type="button"
                            size="300"
                            variant="Secondary"
                            fill="Soft"
                            radii="300"
                            disabled={submitting}
                            onClick={async () => {
                              setError('');
                              setSubmitting(true);
                              try {
                                await resetPasswordAccount({
                                  username: username.trim(),
                                  newPassword: password,
                                });
                              } catch (resetErr) {
                                setError(
                                  resetErr instanceof Error
                                    ? resetErr.message
                                    : 'Password reset failed'
                                );
                              } finally {
                                setSubmitting(false);
                              }
                            }}
                          >
                            <Text size="B300">Update Password &amp; Sign In</Text>
                          </Button>
                        )}
                      </Box>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    aria-label={mode === 'register' ? 'Submit Register' : 'Submit Login'}
                    style={{
                      width: '100%',
                      height: '42px',
                      padding: '0 16px',
                      borderRadius: '10px',
                      border: 'none',
                      backgroundColor: 'var(--tizi-accent)',
                      color: '#FFFFFF',
                      fontWeight: 700,
                      fontSize: '14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: submitting ? 'wait' : 'pointer',
                      marginTop: '4px',
                    }}
                  >
                    {submitting
                      ? 'Authenticating...'
                      : mode === 'register'
                      ? 'Create Account'
                      : 'Sign In'}
                  </button>
                </Box>
              </form>
            </div>
          </main>
        </Scroll>
      </div>
    </Box>
  );
}
