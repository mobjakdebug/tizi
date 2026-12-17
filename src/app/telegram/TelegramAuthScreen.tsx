import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Trash2 } from 'lucide-react';
import { useCinnyNode } from '../cinny-node/CinnyNodeContext';
import { TelegramAvatar } from './TelegramAvatar';
import { TELEGRAM_ACCENT_PRESETS } from './telegramTheme';

export function TelegramAuthScreen() {
  const {
    users,
    savedAccounts,
    securityPolicy,
    registerAccount,
    loginAccount,
    switchAccount,
    removeSavedAccount,
  } = useCinnyNode();

  const isFreshInstance = users.length === 0 && savedAccounts.length === 0;
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [modeTouched, setModeTouched] = useState(false);
  const [username, setUsername] = useState(() => savedAccounts[0]?.username || '');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [registrationKey, setRegistrationKey] = useState('');
  const [joinReason, setJoinReason] = useState('');
  const [avatarColor, setAvatarColor] = useState(TELEGRAM_ACCENT_PRESETS[0].color);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resumingId, setResumingId] = useState<string | null>(null);
  const [publicPolicy, setPublicPolicy] = useState({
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
        const firstUser = Boolean(data.isFirstUser);
        setPublicPolicy({
          requireRegistrationKey: Boolean(data.requireRegistrationKey),
          requireJoinApproval: Boolean(data.requireJoinApproval),
          isFirstUser: firstUser,
        });
        if (!modeTouched) {
          setMode(firstUser && savedAccounts.length === 0 ? 'register' : 'login');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [securityPolicy, modeTouched, savedAccounts.length]);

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
      setError('Please enter your username.');
      return;
    }
    if (!password || password.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }
    if (needsRegKey && !registrationKey.trim()) {
      setError('A registration key from the server owner is required.');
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
    } catch (err: any) {
      setError(err?.message || 'Authentication failed. Check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    height: 50,
    padding: '0 16px',
    borderRadius: '12px',
    border: '1px solid var(--tg-border-strong, rgba(255,255,255,0.14))',
    backgroundColor: 'var(--tg-bg-input, #181818)',
    color: 'var(--tg-text-primary, #FFFFFF)',
    fontSize: '15px',
    outline: 'none',
    fontFamily: 'inherit',
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        minHeight: '100vh',
        backgroundColor: 'var(--tg-bg-primary, #212121)',
        color: 'var(--tg-text-primary, #FFFFFF)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px',
        overflowY: 'auto',
        fontFamily: 'var(--tizi-font-body)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '380px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '20px',
        }}
      >
        {/* Telegram-style Centered Emblem & Heading */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: '12px',
          }}
        >
          <img
            src="/assets/aistudio/Gemini_Generated_Image_e4ldkpe4ldkpe4ld_4cc7d410.jpg"
            alt="tizi"
            referrerPolicy="no-referrer"
            style={{
              width: 96,
              height: 96,
              borderRadius: '50%',
              objectFit: 'cover',
              boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)',
              border: '2px solid var(--tg-border-strong, rgba(255,255,255,0.12))',
            }}
          />
          <div>
            <h1
              style={{
                margin: 0,
                fontSize: '28px',
                fontWeight: 700,
                letterSpacing: '-0.02em',
              }}
            >
              {mode === 'login' ? 'Sign in to tizi' : 'Create Account'}
            </h1>
            <p
              style={{
                margin: '6px 0 0',
                fontSize: '14.5px',
                color: 'var(--tg-text-muted, #AAAAAA)',
                lineHeight: 1.45,
              }}
            >
              {mode === 'login'
                ? 'Enter your username and password to continue.'
                : 'Set up your account to join the server.'}
            </p>
          </div>
        </div>

        {/* Clean Form */}
        <form
          onSubmit={handleSubmit}
          style={{
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <input
            type="text"
            name="username"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Username"
            aria-label="Username"
            style={inputStyle}
          />

          {mode === 'register' && (
            <input
              type="text"
              name="displayName"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Display Name (optional)"
              aria-label="Display Name"
              style={inputStyle}
            />
          )}

          <div style={{ position: 'relative' }}>
            <input
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              aria-label="Password"
              style={{ ...inputStyle, paddingRight: '46px' }}
            />
            <button
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((v) => !v)}
              style={{
                position: 'absolute',
                right: 6,
                top: 5,
                width: 40,
                height: 40,
                borderRadius: '50%',
                border: 'none',
                background: 'transparent',
                color: 'var(--tg-text-muted, #AAAAAA)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {needsRegKey && (
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                value={registrationKey}
                onChange={(e) => setRegistrationKey(e.target.value)}
                placeholder="Server Registration Key"
                aria-label="Registration Key"
                style={{ ...inputStyle, paddingLeft: '42px' }}
              />
              <KeyRound
                size={17}
                style={{
                  position: 'absolute',
                  left: 14,
                  top: 16,
                  color: 'var(--tg-text-muted)',
                }}
              />
            </div>
          )}

          {needsApproval && (
            <input
              type="text"
              value={joinReason}
              onChange={(e) => setJoinReason(e.target.value)}
              placeholder="Note for administrator (optional)"
              aria-label="Join request note"
              style={inputStyle}
            />
          )}

          {mode === 'register' && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '4px 2px',
              }}
            >
              <span style={{ fontSize: '13px', color: 'var(--tg-text-muted)' }}>Avatar color</span>
              <div style={{ display: 'flex', gap: '7px' }}>
                {TELEGRAM_ACCENT_PRESETS.map((p) => (
                  <button
                    key={p.color}
                    type="button"
                    aria-label={`Pick ${p.name}`}
                    onClick={() => setAvatarColor(p.color)}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: '50%',
                      border:
                        avatarColor === p.color
                          ? '2px solid var(--tg-text-primary)'
                          : '2px solid transparent',
                      backgroundColor: p.color,
                      cursor: 'pointer',
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              style={{
                padding: '10px 14px',
                borderRadius: '10px',
                backgroundColor: 'rgba(239, 83, 80, 0.14)',
                color: '#FF8A80',
                fontSize: '13.5px',
                fontWeight: 500,
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            style={{
              width: '100%',
              height: 50,
              borderRadius: '12px',
              border: 'none',
              backgroundColor: 'var(--tg-accent, #8774E1)',
              color: '#FFFFFF',
              fontSize: '15px',
              fontWeight: 700,
              letterSpacing: '0.01em',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              cursor: 'pointer',
              marginTop: '4px',
            }}
          >
            {submitting
              ? 'Please wait...'
              : mode === 'login'
              ? 'Next'
              : 'Create Account'}
          </button>

          <button
            type="button"
            onClick={() => {
              setModeTouched(true);
              setMode(mode === 'login' ? 'register' : 'login');
              setError('');
            }}
            style={{
              width: '100%',
              height: 42,
              borderRadius: '10px',
              border: 'none',
              background: 'transparent',
              color: 'var(--tg-accent, #8774E1)',
              fontSize: '14px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              cursor: 'pointer',
            }}
          >
            {mode === 'login'
              ? 'Create a new account'
              : 'Already have an account? Sign in'}
          </button>
        </form>

        {/* Saved Sessions Quick Switch */}
        {savedAccounts.length > 0 && (
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }}>
            <div
              style={{
                fontSize: '12.5px',
                fontWeight: 600,
                color: 'var(--tg-text-muted)',
                textAlign: 'center',
              }}
            >
              Continue as saved account
            </div>
            {savedAccounts.map((acc) => (
              <div
                key={acc.userId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '8px 10px',
                  borderRadius: '12px',
                  backgroundColor: 'var(--tg-bg-input, #181818)',
                  border: '1px solid var(--tg-border, rgba(255,255,255,0.08))',
                }}
              >
                <button
                  type="button"
                  disabled={resumingId === acc.userId}
                  onClick={async () => {
                    setResumingId(acc.userId);
                    setError('');
                    try {
                      await switchAccount(acc.token);
                    } catch (err: unknown) {
                      removeSavedAccount(acc.userId);
                      setMode(publicPolicy.isFirstUser ? 'register' : 'login');
                      setUsername(acc.username);
                      const msg =
                        err instanceof Error
                          ? err.message
                          : 'Session expired or invalid token.';
                      setError(
                        publicPolicy.isFirstUser
                          ? `${msg} No accounts exist on this database yet — create a new account or connect Neon Postgres in Vercel.`
                          : `${msg} Enter your password to sign in.`
                      );
                    } finally {
                      setResumingId(null);
                    }
                  }}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    textAlign: 'left',
                    color: 'inherit',
                    cursor: 'pointer',
                  }}
                >
                  <TelegramAvatar
                    name={acc.displayName}
                    seed={acc.userId}
                    avatarColor={acc.avatarColor}
                    size={38}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: 600 }}>{acc.displayName}</div>
                    <div style={{ fontSize: '12.5px', color: 'var(--tg-text-muted)' }}>
                      @{acc.username}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${acc.username}`}
                  onClick={() => removeSavedAccount(acc.userId)}
                  className="tg-icon-btn"
                  style={{ width: 34, height: 34 }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '12px',
            color: 'var(--tg-text-muted)',
            marginTop: '6px',
          }}
        >
          <Lock size={12} />
          <span>Private, self-hosted messaging</span>
        </div>
      </div>
    </div>
  );
}
