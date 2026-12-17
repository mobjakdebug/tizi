import React, { useEffect, useMemo, useState } from 'react';
import { Clock, LogOut, RefreshCw } from 'lucide-react';
import { CinnyNodeProvider, useCinnyNode } from './CinnyNodeContext';
import { TelegramModals } from '../telegram/TelegramModals';
import { TelegramContextMenu } from '../telegram/TelegramContextMenu';
import { TelegramWorkspace } from '../telegram/TelegramWorkspace';
import { TelegramAuthScreen } from '../telegram/TelegramAuthScreen';
import { resolveTelegramTheme } from '../telegram/telegramTheme';
import '../telegram/telegram.css';

class WorkspaceErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error('Workspace error:', error);
  }
  render() {
    return this.state.failed ? (
      <main className="tg-startup-screen" role="alert">
        <h1>Something went wrong</h1>
        <p>Your saved account is still on this device. Reload to reconnect.</p>
        <button className="tg-btn tg-btn-primary" onClick={() => window.location.reload()}>
          Reload tizi
        </button>
      </main>
    ) : (
      this.props.children
    );
  }
}

function PendingApproval() {
  const { currentUser, joinRequests, logoutAccount, updateCurrentUserProfile } = useCinnyNode();
  const [displayName, setDisplayName] = useState(currentUser?.displayName || '');
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  if (!currentUser) return null;
  const rejected = currentUser.approvalStatus === 'rejected';
  const request = joinRequests.find((item) => item.userId === currentUser.userId);
  return (
    <main className="tg-startup-screen" data-testid="tg-pending-approval">
      <section className="tg-waiting-card">
        <Clock size={32} aria-hidden="true" style={{ color: 'var(--tg-accent)' }} />
        <h1>{rejected ? 'Your request was declined' : 'Waiting for approval'}</h1>
        <p>
          {rejected
            ? 'Contact the server owner if you think this was a mistake.'
            : 'Your account is ready. The chat will open automatically when an administrator approves your request.'}
        </p>
        {request?.message && <blockquote>{request.message}</blockquote>}
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            setSaving(true);
            setNotice('');
            try {
              await updateCurrentUserProfile({
                displayName: displayName.trim() || currentUser.username,
                bio: bio.trim(),
              });
              setNotice('Profile saved.');
            } catch {
              setNotice('Could not save your profile. Please try again.');
            } finally {
              setSaving(false);
            }
          }}
        >
          <label className="tg-field-label" htmlFor="waiting-name">
            Display name
          </label>
          <input
            id="waiting-name"
            className="tg-input"
            value={displayName}
            maxLength={80}
            onChange={(event) => setDisplayName(event.target.value)}
          />
          <label className="tg-field-label" htmlFor="waiting-bio">
            Bio
          </label>
          <input
            id="waiting-bio"
            className="tg-input"
            value={bio}
            maxLength={300}
            onChange={(event) => setBio(event.target.value)}
          />
          <button type="submit" className="tg-btn tg-btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save profile'}
          </button>
          {notice && <p role="status">{notice}</p>}
        </form>
        <div className="tg-waiting-actions">
          <button className="tg-btn" onClick={() => window.location.reload()}>
            <RefreshCw size={16} /> Check status
          </button>
          <button className="tg-btn tg-btn-ghost" onClick={() => logoutAccount()}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </section>
    </main>
  );
}

function CinnyNodeWorkspace() {
  const {
    loading,
    authenticated,
    currentUser,
    closeContextMenu,
    themeId,
    accentColor,
    highContrast,
  } = useCinnyNode();
  const theme = useMemo(() => resolveTelegramTheme(themeId, accentColor), [themeId, accentColor]);
  useEffect(() => {
    const root = document.documentElement;
    const tokens = {
      'bg-primary': theme.bgPrimary,
      'bg-secondary': theme.bgSecondary,
      'bg-chat': theme.bgChat,
      'bg-hover': theme.bgHover,
      'bg-input': theme.bgInput,
      'bubble-in': theme.bgBubbleIn,
      'bubble-out': theme.bgBubbleOut,
      'text-primary': theme.textPrimary,
      'text-secondary': theme.textSecondary,
      'text-muted': theme.textMuted,
      'text-on-out': theme.textOnOut,
      'text-meta-out': theme.textMetaOut,
      border: theme.border,
      'border-strong': theme.borderStrong,
      accent: theme.accent,
      'action-bg': theme.accentAction,
      'accent-soft': `${theme.accent}24`,
      'date-pill-bg': theme.datePillBg,
      'date-pill-text': theme.datePillText,
      'shadow-float': theme.shadowFloat,
      'shadow-bubble': theme.shadowBubble,
    };
    Object.entries(tokens).forEach(([key, value]) => root.style.setProperty(`--tg-${key}`, value));
    root.style.colorScheme = theme.isDark ? 'dark' : 'light';
  }, [theme]);
  if (loading)
    return (
      <main className="tg-startup-screen" aria-busy="true" role="status">
        <span className="tg-wordmark">tizi</span>
        <p>Connecting to your server…</p>
      </main>
    );
  if (!authenticated || !currentUser) return <TelegramAuthScreen />;
  if (currentUser.approvalStatus === 'pending' || currentUser.approvalStatus === 'rejected')
    return <PendingApproval />;
  return (
    <div
      style={{ width: '100%', height: '100%', filter: highContrast ? 'contrast(1.12)' : undefined }}
      onClick={closeContextMenu}
    >
      <TelegramWorkspace key={currentUser.userId} />
      <TelegramModals />
      <TelegramContextMenu />
    </div>
  );
}

export function CinnyNodeApp() {
  return (
    <WorkspaceErrorBoundary>
      <CinnyNodeProvider>
        <CinnyNodeWorkspace />
      </CinnyNodeProvider>
    </WorkspaceErrorBoundary>
  );
}
