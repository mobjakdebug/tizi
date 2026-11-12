import React, { useEffect, useState } from 'react';
import {
  Avatar,
  Box,
  Button,
  Icon,
  IconButton,
  Icons,
  Input,
  Line,
  Scroll,
  Text,
  color,
  config,
  toRem,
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
  const [confirmPassword, setConfirmPassword] = useState('');
  const [registrationKey, setRegistrationKey] = useState('');
  const [joinReason, setJoinReason] = useState('');
  const [bio, setBio] = useState('');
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
          bio: bio.trim(),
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
      }}
    >
      <Scroll variant="Background" size="300" visibility="Hover" hideTrack>
        <Box
          justifyContent="Center"
          alignItems="Center"
          style={{
            minHeight: '100vh',
            padding: config.space.S500,
          }}
        >
          <Box
            direction="Column"
            gap="400"
            style={{
              width: '100%',
              maxWidth: toRem(450),
              padding: '28px',
              borderRadius: '18px',
              backgroundColor: 'var(--tizi-bg-sidebar)',
              border: '1px solid var(--tizi-border-strong)',
              boxShadow: 'var(--tizi-shadow-float)',
            }}
          >
            {/* Header with Telegram-inspired Identity Avatar Preview */}
            <Box alignItems="Center" justifyContent="SpaceBetween" gap="200">
              <Box direction="Column" gap="100">
                <Text size="H3" style={{ color: 'var(--tizi-text-primary)', fontWeight: 700 }}>
                  {mode === 'register' ? 'Create Account' : 'Welcome Back'}
                </Text>
                <Text size="T200" style={{ color: 'var(--tizi-text-muted)' }}>
                  {publicPolicy.isFirstUser
                    ? 'Create the first account to become the server owner.'
                    : mode === 'register'
                    ? 'Register an encrypted Matrix identity on this node.'
                    : 'Sign in with your username and password.'}
                </Text>
              </Box>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: '50%',
                  backgroundColor: avatarColor,
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: '16px',
                  flexShrink: 0,
                  boxShadow: '0 6px 16px rgba(0, 0, 0, 0.25)',
                }}
              >
                {nameInitials(displayName || username || 'TZ', 2)}
              </div>
            </Box>

            {/* Clean Segmented Mode Switcher */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '4px',
                padding: '4px',
                borderRadius: '12px',
                backgroundColor: 'var(--tizi-bg-elevated)',
                border: '1px solid var(--tizi-border-subtle)',
              }}
            >
              <button
                type="button"
                aria-label="Switch to Register"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                style={{
                  padding: '9px 14px',
                  borderRadius: '9px',
                  border: 'none',
                  backgroundColor: mode === 'register' ? 'var(--tizi-accent)' : 'transparent',
                  color: mode === 'register' ? '#FFFFFF' : 'var(--tizi-text-secondary)',
                  fontWeight: 600,
                  fontSize: '13.5px',
                  cursor: 'pointer',
                }}
              >
                Register
              </button>
              <button
                type="button"
                aria-label="Switch to Sign In"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                style={{
                  padding: '9px 14px',
                  borderRadius: '9px',
                  border: 'none',
                  backgroundColor: mode === 'login' ? 'var(--tizi-accent)' : 'transparent',
                  color: mode === 'login' ? '#FFFFFF' : 'var(--tizi-text-secondary)',
                  fontWeight: 600,
                  fontSize: '13.5px',
                  cursor: 'pointer',
                }}
              >
                Sign In
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <Box direction="Column" gap="300">
                <Box direction="Column" gap="100">
                  <Text size="L400">Username</Text>
                  <Input
                    value={username}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      setUsername(e.target.value)
                    }
                    placeholder="username"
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
                      placeholder="Display Name"
                      aria-label="Auth Display Name"
                      variant="SurfaceVariant"
                      size="400"
                      radii="300"
                    />
                  </Box>
                )}

                <Box direction="Column" gap="100">
                  <Text size="L400">Password</Text>
                  <Input
                    type="password"
                    value={password}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      setPassword(e.target.value)
                    }
                    placeholder="Password (min 4 chars)"
                    aria-label="Auth Password"
                    variant="SurfaceVariant"
                    size="400"
                    radii="300"
                    before={<Icon size="50" src={Icons.Lock} />}
                  />
                </Box>

                {mode === 'register' && (
                  <>
                    {/* Registration Invite Key Field */}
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
                            : 'Registration Key (If Required)'}
                        </Text>
                        {needsRegKey && (
                          <span
                            style={{
                              fontSize: '10.5px',
                              fontWeight: 700,
                              color: 'var(--tizi-accent)',
                            }}
                          >
                            KEY REQUIRED
                          </span>
                        )}
                      </Box>
                      <Input
                        value={registrationKey}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setRegistrationKey(e.target.value)
                        }
                        placeholder="Enter registration invite key..."
                        aria-label="Registration Key"
                        variant="SurfaceVariant"
                        size="400"
                        radii="300"
                        before={<Icon size="50" src={Icons.ShieldLock} />}
                        style={{ fontFamily: 'monospace' }}
                      />
                    </Box>

                    {needsApproval && (
                      <Box direction="Column" gap="100">
                        <Text size="L400">Note for Administrator Approval</Text>
                        <Input
                          value={joinReason}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                            setJoinReason(e.target.value)
                          }
                          placeholder="Why would you like to join this server?"
                          aria-label="Join Request Reason"
                          variant="SurfaceVariant"
                          size="400"
                          radii="300"
                        />
                      </Box>
                    )}

                    <Box direction="Column" gap="100">
                      <Text size="L400">Confirm Password (Optional)</Text>
                      <Input
                        type="password"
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

                    <Box direction="Column" gap="100">
                      <Text size="L400">Avatar Accent</Text>
                      <Box gap="100" wrap="Wrap">
                        {AVATAR_SWATCHES.map((swatch) => (
                          <button
                            key={swatch}
                            type="button"
                            onClick={() => setAvatarColor(swatch)}
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: '50%',
                              backgroundColor: swatch,
                              border:
                                avatarColor === swatch
                                  ? '2px solid #FFFFFF'
                                  : '2px solid transparent',
                              boxShadow:
                                avatarColor === swatch
                                  ? `0 0 0 2px ${swatch}`
                                  : 'none',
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
                    padding: '11px 16px',
                    borderRadius: '11px',
                    border: 'none',
                    backgroundColor: 'var(--tizi-accent)',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    fontSize: '14px',
                    cursor: submitting ? 'wait' : 'pointer',
                  }}
                >
                  {submitting
                    ? 'Please wait...'
                    : mode === 'register'
                    ? 'Create Account'
                    : 'Sign In'}
                </button>
              </Box>
            </form>

            {savedAccounts.length > 0 && (
              <>
                <Line variant="Surface" size="300" />
                <Box direction="Column" gap="200">
                  <Text size="L400" style={{ color: 'var(--tizi-text-muted)' }}>
                    SAVED ACCOUNTS ON THIS DEVICE
                  </Text>
                  <Box direction="Column" gap="100">
                    {savedAccounts.map((acc) => (
                      <div
                        key={acc.userId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '12px',
                          padding: '10px 12px',
                          borderRadius: '12px',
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
                              {acc.userId}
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
                              padding: '6px 14px',
                              borderRadius: '8px',
                              border: 'none',
                              backgroundColor: 'var(--tizi-accent)',
                              color: '#FFFFFF',
                              fontWeight: 600,
                              fontSize: '12.5px',
                              cursor: 'pointer',
                            }}
                          >
                            {resumingUserId === acc.userId ? 'Resuming...' : 'Switch'}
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
                  </Box>
                </Box>
              </>
            )}
          </Box>
        </Box>
      </Scroll>
    </Box>
  );
}

