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

const AVATAR_SWATCHES = ['#0DBD8B', '#3B82F6', '#8B5CF6', '#F59E0B', '#EC4899', '#10B981'];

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
        @media (max-width: 920px) {
          .tizi-auth-grid {
            grid-template-columns: 1fr;
          }
          .tizi-auth-brand-pane {
            display: none !important;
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
            backgroundImage:
              'radial-gradient(circle at 14% 18%, color-mix(in srgb, var(--tizi-accent) 12%, transparent) 0%, transparent 52%)',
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
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: '10px',
                  backgroundColor: 'var(--tizi-accent)',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '18px',
                  letterSpacing: '-0.04em',
                }}
              >
                t
              </div>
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
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--tizi-text-secondary)',
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  backgroundColor: '#10B981',
                }}
              />
              <span>Self-Hosted Node Online</span>
            </div>
          </div>

          {/* Editorial Value Proposition & Specification Ledger */}
          <div style={{ maxWidth: 520, display: 'flex', flexDirection: 'column', gap: '32px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <h1
                style={{
                  margin: 0,
                  fontSize: 'clamp(2rem, 3vw, 2.65rem)',
                  fontWeight: 800,
                  lineHeight: 1.08,
                  letterSpacing: '-0.035em',
                  color: 'var(--tizi-text-primary)',
                }}
              >
                Private, self-hosted communication built for real-time teams.
              </h1>
              <p
                style={{
                  margin: 0,
                  fontSize: '15px',
                  lineHeight: 1.6,
                  color: 'var(--tizi-text-secondary)',
                  maxWidth: '50ch',
                }}
              >
                Every channel, voice lounge, and direct conversation is protected with client-side
                WebCrypto keys and backed by hot-swappable relational storage.
              </p>
            </div>

            {/* Clean Hairline Specification Ledger */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                borderTop: '1px solid var(--tizi-border-subtle)',
              }}
            >
              {[
                {
                  title: 'End-to-End Encrypted Channels & DMs',
                  detail:
                    'AES-256-GCM message payloads with per-device ECDH P-256 key wrapping and 7-emoji SAS verification.',
                },
                {
                  title: 'Low-Latency WebRTC Voice & Screen Share',
                  detail:
                    'Instant voice lounges, live speaking indicators, and waveform audio messages inside any room.',
                },
                {
                  title: 'Multi-Engine Database Governance',
                  detail:
                    'Live switching and zero-downtime migration across SQLite WAL, PostgreSQL, MySQL, and JSON snapshots.',
                },
              ].map((spec) => (
                <div
                  key={spec.title}
                  style={{
                    padding: '16px 0',
                    borderBottom: '1px solid var(--tizi-border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  <div
                    style={{
                      fontSize: '13.5px',
                      fontWeight: 700,
                      color: 'var(--tizi-text-primary)',
                    }}
                  >
                    {spec.title}
                  </div>
                  <div
                    style={{
                      fontSize: '12.5px',
                      lineHeight: 1.5,
                      color: 'var(--tizi-text-muted)',
                    }}
                  >
                    {spec.detail}
                  </div>
                </div>
              ))}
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
          <div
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
                gap: '24px',
              }}
            >
              {/* Heading */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div
                  style={{
                    fontSize: '12px',
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    color: 'var(--tizi-accent)',
                  }}
                >
                  {publicPolicy.isFirstUser ? 'Server Bootstrap' : 'tizi Authentication'}
                </div>
                <h2
                  style={{
                    margin: 0,
                    fontSize: '26px',
                    fontWeight: 800,
                    letterSpacing: '-0.03em',
                    color: 'var(--tizi-text-primary)',
                  }}
                >
                  {mode === 'register' ? 'Create your tizi account' : 'Sign in to tizi'}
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
                      fontSize: '11px',
                      fontWeight: 700,
                      letterSpacing: '0.05em',
                      textTransform: 'uppercase',
                      color: 'var(--tizi-text-muted)',
                    }}
                  >
                    Saved Sessions on This Device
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
                    <Text size="L400">Username</Text>
                    <Input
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
                      <Text size="L400">Display Name</Text>
                      <Input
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
                      <Text size="L400">Password</Text>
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
                        <Text size="L400">Confirm Password (Optional)</Text>
                        <Input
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
                            <Text size="L400">
                              {needsRegKey
                                ? 'Registration Key (Required by Admin)'
                                : 'Registration Key'}
                            </Text>
                            {needsRegKey && (
                              <span
                                style={{
                                  fontSize: '10.5px',
                                                                  fontWeight: 700,
                                  color: 'var(--tizi-accent)',
                                }}
                              >
                                REQUIRED
                              </span>
                            )}
                          </Box>
                          <Input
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
                          <Text size="L400">Note for Administrator Approval</Text>
                          <Input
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
          </div>
        </Scroll>
      </div>
    </Box>
  );
}
