import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Trash2 } from 'lucide-react';
import { useCinnyNode } from '../cinny-node/CinnyNodeContext';
import { TelegramAvatar } from './TelegramAvatar';

export function TelegramAuthScreen() {
  const { savedAccounts, registerAccount, loginAccount, switchAccount, removeSavedAccount } =
    useCinnyNode();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState(() => savedAccounts[0]?.username || '');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [registrationKey, setRegistrationKey] = useState('');
  const [joinReason, setJoinReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [policy, setPolicy] = useState<{
    isFirstUser: boolean;
    requireRegistrationKey: boolean;
    requireJoinApproval: boolean;
  } | null>(null);
  const [policyError, setPolicyError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setPolicyError(false);
    fetch('/api/auth/policy', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Server unavailable');
        return response.json();
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setPolicy(data);
        if (data.isFirstUser) setMode('register');
      })
      .catch(() => {
        if (!controller.signal.aborted) setPolicyError(true);
      });
    return () => controller.abort();
  }, [retry]);

  const registering = mode === 'register';
  const needsKey = registering && !policy?.isFirstUser && policy?.requireRegistrationKey;
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !policy) return;
    setError('');
    if (registering && (password.length < 10 || password.length > 256)) {
      setError('Use 10 to 256 characters. A unique passphrase works well.');
      return;
    }
    setBusy(true);
    try {
      if (registering)
        await registerAccount({
          username: username.trim(),
          displayName: displayName.trim() || username.trim(),
          password,
          registrationKey: registrationKey.trim() || undefined,
          joinReason: joinReason.trim() || undefined,
        });
      else await loginAccount({ username: username.trim(), password });
      setPassword('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign in. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="tg-auth-screen">
      <div className="tg-auth-content">
        <header className="tg-auth-header">
          <span className="tg-wordmark">tizi</span>
          <h1>
            {registering
              ? policy?.isFirstUser
                ? 'Make yourself at home'
                : 'Create your account'
              : 'Welcome back'}
          </h1>
          <p>
            {registering
              ? policy?.isFirstUser
                ? 'You’re setting up this server. Your first account will be its owner.'
                : 'Choose how people on this server see you.'
              : 'Sign in to your own corner of the conversation.'}
          </p>
        </header>
        {policyError ? (
          <div className="tg-auth-error" role="alert">
            <p>Can’t reach your server. Check your connection, then try again.</p>
            <button className="tg-btn" onClick={() => setRetry((value) => value + 1)}>
              Reconnect
            </button>
          </div>
        ) : !policy ? (
          <p role="status" className="tg-auth-help">
            Checking your server…
          </p>
        ) : (
          <form className="tg-auth-form" onSubmit={handleSubmit} aria-busy={busy}>
            <div className="tg-auth-field">
              <label htmlFor="auth-username">Username</label>
              <input
                id="auth-username"
                name="username"
                required
                maxLength={64}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </div>
            {registering && (
              <div className="tg-auth-field">
                <label htmlFor="auth-name">Display name (optional)</label>
                <input
                  id="auth-name"
                  name="displayName"
                  autoComplete="nickname"
                  maxLength={80}
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                />
              </div>
            )}
            <div className="tg-auth-field">
              <label htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                name="password"
                required
                type={showPassword ? 'text' : 'password'}
                autoComplete={registering ? 'new-password' : 'current-password'}
                maxLength={256}
                minLength={registering ? 10 : undefined}
                aria-describedby={registering ? 'password-hint' : undefined}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                style={{ paddingRight: 56 }}
              />
              <button
                type="button"
                className="tg-icon-btn"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((value) => !value)}
                style={{ position: 'absolute', right: 6, top: 6 }}
              >
                {showPassword ? (
                  <EyeOff size={20} aria-hidden="true" />
                ) : (
                  <Eye size={20} aria-hidden="true" />
                )}
              </button>
            </div>
            {registering && (
              <p className="tg-auth-help" id="password-hint">
                At least 10 characters. Use a unique password or passphrase.
              </p>
            )}
            {needsKey && (
              <div className="tg-auth-field">
                <label htmlFor="auth-key">Registration key</label>
                <input
                  id="auth-key"
                  required
                  type="password"
                  autoComplete="off"
                  maxLength={256}
                  value={registrationKey}
                  onChange={(event) => setRegistrationKey(event.target.value)}
                />
              </div>
            )}
            {registering && policy.requireJoinApproval && !policy.isFirstUser && (
              <>
                <div className="tg-auth-field">
                  <label htmlFor="auth-note">Note for the owner (optional)</label>
                  <input
                    id="auth-note"
                    maxLength={280}
                    value={joinReason}
                    onChange={(event) => setJoinReason(event.target.value)}
                  />
                </div>
                <p className="tg-auth-policy-note">
                  The owner reviews new accounts before they can join chats.
                </p>
              </>
            )}
            {error && (
              <div className="tg-auth-error" role="alert">
                {error}
              </div>
            )}
            <button type="submit" className="tg-btn tg-btn-primary tg-auth-submit" disabled={busy}>
              {busy
                ? 'Connecting…'
                : registering
                ? policy.isFirstUser
                  ? 'Create owner account'
                  : 'Create account'
                : 'Sign in'}
            </button>
            <button
              type="button"
              className="tg-btn tg-btn-ghost"
              disabled={busy}
              onClick={() => {
                setMode(registering ? 'login' : 'register');
                setPassword('');
                setError('');
              }}
            >
              {registering ? 'Already have an account? Sign in' : 'New here? Create an account'}
            </button>
          </form>
        )}
        {savedAccounts.length > 0 && (
          <section aria-label="Saved accounts" style={{ marginTop: 28 }}>
            <p className="tg-auth-help" style={{ margin: '0 0 8px' }}>
              Or continue with a saved account
            </p>
            {savedAccounts.map((account) => (
              <div key={account.userId} className="tg-auth-saved">
                <button
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError('');
                    try {
                      await switchAccount(account.token);
                    } catch (cause) {
                      setUsername(account.username);
                      setMode('login');
                      setError(
                        cause instanceof Error
                          ? `${cause.message} Enter your password to sign in.`
                          : 'Enter your password to sign in.'
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <TelegramAvatar
                    name={account.displayName}
                    seed={account.userId}
                    avatarColor={account.avatarColor}
                    size={44}
                  />
                  <div>
                    <div>{account.displayName}</div>
                    <div className="tg-auth-help" style={{ margin: 0 }}>
                      @{account.username}
                    </div>
                  </div>
                </button>
                <button
                  className="tg-icon-btn"
                  disabled={busy}
                  aria-label={`Remove saved account ${account.username}`}
                  onClick={() => removeSavedAccount(account.userId)}
                >
                  <Trash2 size={18} aria-hidden="true" />
                </button>
              </div>
            ))}
          </section>
        )}
        <footer className="tg-auth-footer">
          Self-hosted. Your server, your conversations.
          <br />
          Forgot your password? Contact your server owner.
        </footer>
      </div>
    </main>
  );
}
