import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Bookmark,
  Camera,
  Check,
  CheckCheck,
  FolderPlus,
  Hash,
  KeyRound,
  Lock,
  LogOut,
  Menu,
  MessageSquarePlus,
  Moon,
  Palette,
  Pencil,
  Pin,
  Search,
  Settings,
  Shield,
  Sliders,
  Sun,
  User as UserIcon,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { useCinnyNode } from '../cinny-node/CinnyNodeContext';
import { formatUserPresenceSubtitle, timeHourMinute } from '../utils/time';
import { UserProfile } from '../../shared/types';
import { TelegramAvatar } from './TelegramAvatar';
import {
  TELEGRAM_ACCENT_PRESETS,
  TELEGRAM_THEMES,
  TelegramCustomPrefs,
  TelegramThemeKey,
  TelegramWallpaperStyle,
  filterChatsByFolder,
  resolveDmPartner,
} from './telegramTheme';

export type LeftScreen = 'chats' | 'contacts' | 'settings' | 'saved';

interface TelegramLeftColumnProps {
  leftScreen: LeftScreen;
  setLeftScreen: (screen: LeftScreen) => void;
  activeFolderId: string;
  setActiveFolderId: (id: string) => void;
  tgPrefs: TelegramCustomPrefs;
  onUpdateTgPrefs: (next: TelegramCustomPrefs) => void;
  onSelectRoom: (roomId: string, spaceId?: string, isDirect?: boolean) => void;
  onOpenUserProfile: (user: UserProfile) => void;
  onOpenAdmin: () => void;
  isAdminOpen: boolean;
}

export function TelegramLeftColumn({
  leftScreen,
  setLeftScreen,
  activeFolderId,
  setActiveFolderId,
  tgPrefs,
  onUpdateTgPrefs,
  onSelectRoom,
  onOpenUserProfile,
  onOpenAdmin,
  isAdminOpen,
}: TelegramLeftColumnProps) {
  const {
    currentUser,
    effectivePermissions,
    users,
    spaces,
    rooms,
    eventsByRoom,
    decryptedMap,
    readWatermarks,
    callsByRoom,
    selectedRoomId,
    isChatPaneActive,
    themeId,
    setThemeId,
    accentColor,
    setAccentColor,
    chatFontScale,
    setChatFontScale,
    savedAccounts,
    joinRequests,
    startDirectMessage,
    updateCurrentUserProfile,
    setIsCreateRoomOpen,
    setIsCreateSpaceOpen,
    setIsSessionSecurityOpen,
    setIsAccountSwitcherOpen,
    switchAccount,
    logoutAccount,
    openContextMenu,
  } = useCinnyNode();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchTab, setSearchTab] = useState<'chats' | 'people' | 'messages'>('chats');
  const [menuOpen, setMenuOpen] = useState(false);
  const [fabMenuOpen, setFabMenuOpen] = useState(false);
  const [contactSearch, setContactSearch] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f' && !event.shiftKey) {
        event.preventDefault(); setLeftScreen('chats'); requestAnimationFrame(() => searchInputRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [setLeftScreen]);

  // Settings local editable profile state
  const [editName, setEditName] = useState(currentUser?.displayName || '');
  const [editBio, setEditBio] = useState(currentUser?.bio || '');
  const [editStatus, setEditStatus] = useState(currentUser?.statusText || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  const menuRef = useRef<HTMLDivElement | null>(null);
  const fabRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (currentUser) {
      setEditName(currentUser.displayName || '');
      setEditBio(currentUser.bio || '');
      setEditStatus(currentUser.statusText || '');
    }
  }, [currentUser?.userId, currentUser?.displayName, currentUser?.bio, currentUser?.statusText]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (fabRef.current && !fabRef.current.contains(e.target as Node)) {
        setFabMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setFabMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const canAccessAdmin = Boolean(
    currentUser && (currentUser.powerLevel >= 100 || effectivePermissions.adminPanel)
  );
  const pendingJoinCount = joinRequests.filter((r) => r.status === 'pending').length;

  const isLightMode = themeId === 'light' || themeId === 'butter';

  // Folder list: All, DMs, plus each Server
  const folderTabs = useMemo(() => {
    const base: Array<{ id: string; label: string; count: number }> = [
      { id: 'all', label: 'All chats', count: rooms.filter((room) => room.unreadCount > 0).length },
      { id: 'dms', label: 'Personal', count: rooms.filter((room) => room.isDirect && room.unreadCount > 0).length },
    ];
    for (const sp of spaces) {
      const count = rooms.filter(
        (r) => !r.isDirect && r.unreadCount > 0 && (r.spaceId === sp.spaceId || sp.roomIds.includes(r.roomId))
      ).length;
      base.push({ id: sp.spaceId, label: sp.name, count });
    }
    return base;
  }, [rooms, spaces]);

  useEffect(() => {
    if (
      activeFolderId !== 'all' &&
      activeFolderId !== 'dms' &&
      !spaces.some((sp) => sp.spaceId === activeFolderId)
    ) {
      setActiveFolderId('all');
    }
  }, [activeFolderId, spaces, setActiveFolderId]);

  // Sorted chats for current folder
  const visibleChats = useMemo(() => {
    const filtered = filterChatsByFolder(rooms, spaces, activeFolderId, searchQuery);
    return [...filtered].sort((a, b) => {
      if (Boolean(a.isFavorite) !== Boolean(b.isFavorite)) {
        return a.isFavorite ? -1 : 1;
      }
      const evsA = eventsByRoom[a.roomId] || [];
      const evsB = eventsByRoom[b.roomId] || [];
      const tsA = evsA.length > 0 ? evsA[evsA.length - 1].timestamp : 0;
      const tsB = evsB.length > 0 ? evsB[evsB.length - 1].timestamp : 0;
      if (tsA !== tsB) return tsB - tsA;
      return a.name.localeCompare(b.name);
    });
  }, [rooms, spaces, activeFolderId, searchQuery, eventsByRoom]);

  // Global message search results when user types in search bar
  const searchedMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{
      roomId: string;
      roomName: string;
      isDirect: boolean;
      spaceId?: string;
      eventId: string;
      senderName: string;
      text: string;
      timestamp: number;
    }> = [];
    for (const r of rooms) {
      const evs = eventsByRoom[r.roomId] || [];
      for (let i = evs.length - 1; i >= 0; i -= 1) {
        const ev = evs[i];
        if (ev.redacted) continue;
        const text =
          decryptedMap[ev.eventId]?.plaintext || ev.plaintextFallback || ev.pollData?.question || '';
        if (text.toLowerCase().includes(q)) {
          const sender = users.find((u) => u.userId === ev.senderId);
          results.push({
            roomId: r.roomId,
            roomName: r.name,
            isDirect: Boolean(r.isDirect),
            spaceId: r.spaceId,
            eventId: ev.eventId,
            senderName: sender?.displayName || 'Member',
            text,
            timestamp: ev.timestamp,
          });
          if (results.length >= 30) return results;
        }
      }
    }
    return results;
  }, [searchQuery, rooms, eventsByRoom, decryptedMap, users]);

  const searchedUsers = useMemo(() => {
    const q = (leftScreen === 'contacts' ? contactSearch : searchQuery).trim().toLowerCase();
    const list = users;
    if (!q) return list;
    return list.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.statusText || '').toLowerCase().includes(q)
    );
  }, [users, searchQuery, contactSearch, leftScreen]);

  // Saved Messages (bookmarked & mentioned events)
  const savedItems = useMemo(() => {
    const list: Array<{
      roomId: string;
      roomName: string;
      isDirect: boolean;
      spaceId?: string;
      eventId: string;
      senderName: string;
      text: string;
      timestamp: number;
      kind: 'bookmark' | 'mention';
    }> = [];
    const myUsername = currentUser?.username?.toLowerCase();
    for (const r of rooms) {
      const evs = eventsByRoom[r.roomId] || [];
      for (const ev of evs) {
        if (ev.redacted) continue;
        const text =
          decryptedMap[ev.eventId]?.plaintext || ev.plaintextFallback || ev.pollData?.question || '';
        const isBookmarked = Boolean(
          currentUser && (ev.bookmarkedBy || []).includes(currentUser.userId)
        );
        const isMention = Boolean(
          myUsername && text.toLowerCase().includes(`@${myUsername}`)
        );
        if (isBookmarked || isMention) {
          const sender = users.find((u) => u.userId === ev.senderId);
          list.push({
            roomId: r.roomId,
            roomName: r.name,
            isDirect: Boolean(r.isDirect),
            spaceId: r.spaceId,
            eventId: ev.eventId,
            senderName: sender?.displayName || 'Member',
            text,
            timestamp: ev.timestamp,
            kind: isBookmarked ? 'bookmark' : 'mention',
          });
        }
      }
    }
    return list.sort((a, b) => b.timestamp - a.timestamp);
  }, [rooms, eventsByRoom, decryptedMap, currentUser, users]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setSavingProfile(true);
    setSavedNotice('');
    try {
      await updateCurrentUserProfile({
        displayName: editName.trim() || currentUser.username,
        bio: editBio.trim(),
        statusText: editStatus.trim(),
      });
      setSavedNotice('Profile saved');
      setTimeout(() => setSavedNotice(''), 2200);
    } catch {
      setSavedNotice('Could not save. Please try again.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type) || file.size > 2 * 1024 * 1024) {
      setSavedNotice('Choose a JPG, PNG, WebP, or GIF smaller than 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateCurrentUserProfile({ avatarUrl: reader.result }).catch(() => setSavedNotice('Could not upload your photo. Please try again.'));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleStartDmWithMember = async (member: UserProfile) => {
    const created = await startDirectMessage(member);
    setLeftScreen('chats');
    if (created?.roomId) {
      onSelectRoom(created.roomId, undefined, true);
    }
  };

  // =========================================================================
  // SUB-SCREEN 1: TELEGRAM CONTACTS
  // =========================================================================
  if (leftScreen === 'contacts') {
    return (
      <aside className="tg-left-column" data-testid="tg-left-contacts">
        <div
          style={{
            height: 56,
            padding: '0 10px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            borderBottom: '1px solid var(--tg-border)',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            className="tg-icon-btn"
            aria-label="Back to chats"
            onClick={() => setLeftScreen('chats')}
          >
            <ArrowLeft size={20} />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: '16px',
                fontWeight: 700,
                color: 'var(--tg-text-primary)',
                lineHeight: 1.2,
              }}
            >
              Contacts
            </div>
            <div
              style={{
                fontSize: '12px',
                color: 'var(--tg-text-muted)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {users.length} {users.length === 1 ? 'person' : 'people'}
            </div>
          </div>
        </div>

        <div style={{ padding: '10px 12px 8px', flexShrink: 0 }}>
          <div
            style={{
              height: 40,
              borderRadius: '20px',
              backgroundColor: 'var(--tg-bg-input)',
              border: '1px solid var(--tg-border)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '0 14px',
            }}
          >
            <Search size={17} style={{ color: 'var(--tg-text-muted)', flexShrink: 0 }} />
            <input
              type="text"
              value={contactSearch}
              onChange={(e) => setContactSearch(e.target.value)}
              placeholder="Search contacts..."
              aria-label="Search contacts"
              style={{
                flex: 1,
                minWidth: 0,
                border: 'none',
                outline: 'none',
                background: 'transparent',
                color: 'var(--tg-text-primary)',
                fontSize: '14px',
              }}
            />
            {contactSearch && (
              <button
                type="button"
                aria-label="Clear contact search"
                onClick={() => setContactSearch('')}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--tg-text-muted)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  padding: 2,
                }}
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        <div className="tg-scroll" style={{ flex: 1, paddingBottom: 16 }}>
          {searchedUsers.length === 0 ? (
            <div
              style={{
                padding: '32px 20px',
                textAlign: 'center',
                color: 'var(--tg-text-muted)',
                fontSize: '14px',
              }}
            >
              No contacts matched your search.
            </div>
          ) : (
            searchedUsers.map((member) => {
              const isSelf = member.userId === currentUser?.userId;
              const isOnline = member.presence !== 'offline';
              const roleLabel =
                member.powerLevel >= 100
                  ? 'Owner'
                  : member.powerLevel >= 50
                  ? 'Admin'
                  : null;
              return (
                <div
                  key={member.userId}
                  data-testid={`tg-contact-row-${member.username}`}
                  style={{
                    width: 'calc(100% - 16px)',
                    margin: '2px 8px',
                    padding: '8px 10px',
                    borderRadius: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    minWidth: 0,
                    transition: 'background-color 120ms ease',
                  }}
                >
                  <button
                    type="button"
                    data-testid={`tg-contact-dm-btn-${member.username}`}
                    onClick={() => {
                      if (isSelf) {
                        onOpenUserProfile(member);
                      } else {
                        handleStartDmWithMember(member);
                      }
                    }}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      overflow: 'hidden',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      textAlign: 'left',
                      color: 'inherit',
                      cursor: 'pointer',
                    }}
                  >
                    <TelegramAvatar
                      name={member.displayName}
                      seed={member.userId}
                      avatarUrl={member.avatarUrl}
                      avatarColor={member.avatarColor}
                      size={46}
                      online={isOnline}
                    />
                    <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          minWidth: 0,
                        }}
                      >
                        <span
                          style={{
                            fontSize: '15px',
                            fontWeight: 600,
                            color: 'var(--tg-text-primary)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {member.displayName}
                        </span>
                        {isSelf && (
                          <span
                            style={{
                              fontSize: '12px',
                              color: 'var(--tg-text-muted)',
                              flexShrink: 0,
                            }}
                          >
                            (You)
                          </span>
                        )}
                        {roleLabel && (
                          <span
                            style={{
                              fontSize: '11.5px',
                              fontWeight: 600,
                              color: 'var(--tg-accent)',
                              flexShrink: 0,
                            }}
                          >
                            · {roleLabel}
                          </span>
                        )}
                      </div>
                      <div
                        style={{
                          fontSize: '13px',
                          color: isOnline ? 'var(--tg-accent)' : 'var(--tg-text-muted)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        @{member.username} · {member.statusText || formatUserPresenceSubtitle(member)}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    className="tg-icon-btn"
                    title="View profile"
                    aria-label={`View profile for ${member.displayName}`}
                    onClick={() => onOpenUserProfile(member)}
                  >
                    <UserIcon size={18} />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>
    );
  }

  // =========================================================================
  // SUB-SCREEN 2: TELEGRAM SAVED MESSAGES (BOOKMARKS & MENTIONS)
  // =========================================================================
  if (leftScreen === 'saved') {
    return (
      <aside className="tg-left-column" data-testid="tg-left-saved">
        <div
          style={{
            height: 56,
            padding: '0 10px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            borderBottom: '1px solid var(--tg-border)',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            className="tg-icon-btn"
            aria-label="Back to chats"
            onClick={() => setLeftScreen('chats')}
          >
            <ArrowLeft size={20} />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--tg-text-primary)' }}>
              Saved Messages
            </div>
            <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
              Bookmarks &amp; @mentions
            </div>
          </div>
        </div>

        <div className="tg-scroll" style={{ flex: 1, padding: '8px 0 16px' }}>
          {savedItems.length === 0 ? (
            <div
              style={{
                padding: '36px 24px',
                textAlign: 'center',
                color: 'var(--tg-text-muted)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <Bookmark size={28} style={{ opacity: 0.6 }} />
              <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--tg-text-primary)' }}>
                No saved messages yet
              </div>
            </div>
          ) : (
            savedItems.map((item) => (
              <button
                key={`${item.roomId}_${item.eventId}`}
                type="button"
                className="tg-chat-row"
                onClick={() => {
                  onSelectRoom(item.roomId, item.spaceId, item.isDirect);
                  setLeftScreen('chats');
                }}
              >
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: '50%',
                    backgroundColor: 'var(--tg-accent)',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Bookmark size={20} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '14.5px',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {item.isDirect ? item.roomName : `#${item.roomName}`}
                    </span>
                    <span
                      style={{
                        fontSize: '12px',
                        color: 'var(--tg-text-muted)',
                        fontVariantNumeric: 'tabular-nums',
                        flexShrink: 0,
                      }}
                    >
                      {timeHourMinute(item.timestamp)}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: '13px',
                      color: 'var(--tg-text-muted)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      marginTop: '2px',
                    }}
                  >
                    {item.senderName}:{' '}
                    <span dir="auto" style={{ unicodeBidi: 'plaintext' }}>
                      {item.text}
                    </span>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </aside>
    );
  }

  // =========================================================================
  // SUB-SCREEN 3: TELEGRAM DEFINABLE SETTINGS
  // =========================================================================
  if (leftScreen === 'settings') {
    const themeList: TelegramThemeKey[] = ['dark', 'silver', 'light', 'oled'];
    return (
      <aside className="tg-left-column" data-testid="tg-left-settings">
        <div
          style={{
            height: 56,
            padding: '0 10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid var(--tg-border)',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="tg-icon-btn"
              aria-label="Back to chats"
              onClick={() => setLeftScreen('chats')}
            >
              <ArrowLeft size={20} />
            </button>
            <span style={{ fontSize: '16px', fontWeight: 700 }}>Settings</span>
          </div>
          <button
            type="button"
            className="tg-icon-btn"
            title="Log out"
            aria-label="Log out"
            onClick={() => logoutAccount()}
          >
            <LogOut size={19} />
          </button>
        </div>

        <div className="tg-scroll" style={{ flex: 1, padding: '16px 14px 28px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Profile Hero & Quick Edit */}
          {currentUser && (
            <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <label
                  title="Change profile photo"
                  style={{ position: 'relative', cursor: 'pointer', flexShrink: 0 }}
                >
                  <TelegramAvatar
                    name={currentUser.displayName}
                    seed={currentUser.userId}
                    avatarUrl={currentUser.avatarUrl}
                    avatarColor={currentUser.avatarColor}
                    size={64}
                    online
                  />
                  <span
                    style={{
                      position: 'absolute',
                      right: -2,
                      bottom: -2,
                      width: 24,
                      height: 24,
                      borderRadius: '50%',
                      backgroundColor: 'var(--tg-accent)',
                      color: '#FFFFFF',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      border: '2px solid var(--tg-bg-primary)',
                    }}
                  >
                    <Camera size={12} />
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarFile}
                    style={{ display: 'none' }}
                  />
                </label>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: '17px',
                      fontWeight: 700,
                      color: 'var(--tg-text-primary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {currentUser.displayName}
                  </div>
                  <div style={{ fontSize: '13px', color: 'var(--tg-text-muted)' }}>
                    @{currentUser.username} · {currentUser.powerLevel >= 100 ? 'Owner' : 'Member'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Display name"
                  aria-label="Display name"
                  style={{
                    width: '100%',
                    height: 40,
                    padding: '0 12px',
                    borderRadius: '10px',
                    border: '1px solid var(--tg-border-strong)',
                    backgroundColor: 'var(--tg-bg-input)',
                    color: 'var(--tg-text-primary)',
                    fontSize: '14px',
                    outline: 'none',
                  }}
                />
                <input
                  type="text"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  placeholder="Status text (e.g. Working on release)"
                  aria-label="Status text"
                  style={{
                    width: '100%',
                    height: 40,
                    padding: '0 12px',
                    borderRadius: '10px',
                    border: '1px solid var(--tg-border-strong)',
                    backgroundColor: 'var(--tg-bg-input)',
                    color: 'var(--tg-text-primary)',
                    fontSize: '13.5px',
                    outline: 'none',
                  }}
                />
                <input
                  type="text"
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder="Bio"
                  aria-label="Bio"
                  style={{
                    width: '100%',
                    height: 40,
                    padding: '0 12px',
                    borderRadius: '10px',
                    border: '1px solid var(--tg-border-strong)',
                    backgroundColor: 'var(--tg-bg-input)',
                    color: 'var(--tg-text-primary)',
                    fontSize: '13.5px',
                    outline: 'none',
                  }}
                />
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    style={{
                      height: 36,
                      padding: '0 16px',
                      borderRadius: '10px',
                      border: 'none',
                      backgroundColor: 'var(--tg-accent)',
                      color: '#FFFFFF',
                      fontSize: '13.5px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {savingProfile ? 'Saving...' : 'Save Profile'}
                  </button>
                  {savedNotice && (
                    <span style={{ fontSize: '12.5px', color: '#31B545', fontWeight: 600 }}>
                      {savedNotice}
                    </span>
                  )}
                </div>
              </div>
            </form>
          )}

          <div style={{ height: 1, backgroundColor: 'var(--tg-border)' }} />

          {/* Definable Appearance: Theme Presets */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: 700, color: 'var(--tg-accent)' }}>
              <Palette size={16} />
              <span>Chat Settings &amp; Theme</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              {themeList.map((tKey) => {
                const t = TELEGRAM_THEMES[tKey];
                const active =
                  (tKey === 'light' && isLightMode) ||
                  (tKey !== 'light' && themeId === tKey);
                return (
                  <button
                    key={tKey}
                    type="button"
                    data-testid={`tg-theme-${tKey}`}
                    onClick={() => {
                      setThemeId(tKey);
                      setAccentColor(t.accentDefault);
                    }}
                    style={{
                      padding: '10px',
                      borderRadius: '12px',
                      border: active
                        ? '2px solid var(--tg-accent)'
                        : '1px solid var(--tg-border)',
                      backgroundColor: t.bgChat,
                      color: t.textPrimary,
                      textAlign: 'left',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <div
                        style={{
                          width: '62%',
                          height: 10,
                          borderRadius: '6px',
                          backgroundColor: t.bgBubbleIn,
                        }}
                      />
                      <div
                        style={{
                          width: '68%',
                          height: 10,
                          borderRadius: '6px',
                          backgroundColor: t.bgBubbleOut,
                          alignSelf: 'flex-end',
                        }}
                      />
                    </div>
                    <div
                      style={{
                        fontSize: '12.5px',
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span>{t.label.replace('Telegram ', '')}</span>
                      {active && <Check size={14} style={{ color: 'var(--tg-accent)' }} />}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Accent Color Swatches */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--tg-text-muted)' }}>
                Accent Color
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {TELEGRAM_ACCENT_PRESETS.map((preset) => {
                  const selected = accentColor.toLowerCase() === preset.color.toLowerCase();
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      title={preset.name}
                      aria-label={`Accent ${preset.name}`}
                      onClick={() => setAccentColor(preset.color)}
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: '50%',
                        border: selected ? '2px solid var(--tg-text-primary)' : '2px solid transparent',
                        backgroundColor: preset.color,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#FFFFFF',
                        cursor: 'pointer',
                      }}
                    >
                      {selected && <Check size={14} />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Wallpaper Style */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--tg-text-muted)' }}>
                Chat Background
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                {(
                  [
                    { id: 'pattern', label: 'Pattern' },
                    { id: 'gradient', label: 'Gradient' },
                    { id: 'solid', label: 'Solid' },
                  ] as Array<{ id: TelegramWallpaperStyle; label: string }>
                ).map((wp) => {
                  const active = tgPrefs.wallpaperStyle === wp.id;
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() => onUpdateTgPrefs({ ...tgPrefs, wallpaperStyle: wp.id })}
                      style={{
                        height: 34,
                        borderRadius: '9px',
                        border: active
                          ? '1.5px solid var(--tg-accent)'
                          : '1px solid var(--tg-border)',
                        backgroundColor: active ? 'var(--tg-accent-soft)' : 'var(--tg-bg-input)',
                        color: active ? 'var(--tg-accent)' : 'var(--tg-text-primary)',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {wp.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sliders: Font Size & Bubble Corners */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '2px' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px' }}>
                  <span style={{ color: 'var(--tg-text-muted)' }}>Message Text Size</span>
                  <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                    {chatFontScale}px
                  </span>
                </div>
                <input
                  type="range"
                  className="tg-range"
                  min={13}
                  max={18}
                  step={1}
                  value={chatFontScale}
                  onChange={(e) => setChatFontScale(Number(e.target.value))}
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px' }}>
                  <span style={{ color: 'var(--tg-text-muted)' }}>Message Corners</span>
                  <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                    {tgPrefs.bubbleRadius}px
                  </span>
                </div>
                <input
                  type="range"
                  className="tg-range"
                  min={6}
                  max={20}
                  step={1}
                  value={tgPrefs.bubbleRadius}
                  onChange={(e) =>
                    onUpdateTgPrefs({ ...tgPrefs, bubbleRadius: Number(e.target.value) })
                  }
                />
              </label>
            </div>
          </div>

          <div style={{ height: 1, backgroundColor: 'var(--tg-border)' }} />

          {/* Privacy, E2EE & Accounts */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '14px',
                fontWeight: 700,
                color: 'var(--tg-accent)',
                marginBottom: '4px',
              }}
            >
              <Sliders size={16} />
              <span>Privacy &amp; Devices</span>
            </div>

            <button
              type="button"
              className="tg-info-row"
              onClick={() => setIsSessionSecurityOpen(true)}
            >
              <KeyRound size={19} style={{ color: 'var(--tg-text-muted)', flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '14px', fontWeight: 500 }}>E2EE Keys &amp; Active Sessions</div>
                <div
                  style={{
                    fontSize: '12px',
                    color: 'var(--tg-text-muted)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {currentUser?.deviceId} · ML-KEM-1024 + P-384
                </div>
              </div>
            </button>

            <button
              type="button"
              className="tg-info-row"
              onClick={() => setIsAccountSwitcherOpen(true)}
            >
              <Users size={19} style={{ color: 'var(--tg-text-muted)', flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '14px', fontWeight: 500 }}>Switch Account</div>
                <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                  {savedAccounts.length} saved {savedAccounts.length === 1 ? 'session' : 'sessions'}
                </div>
              </div>
            </button>

            {savedAccounts.filter((a) => a.userId !== currentUser?.userId).length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', padding: '4px 14px' }}>
                {savedAccounts
                  .filter((a) => a.userId !== currentUser?.userId)
                  .map((acc) => (
                    <button
                      key={acc.userId}
                      type="button"
                      onClick={() => switchAccount(acc.token)}
                      style={{
                        height: 30,
                        padding: '0 10px',
                        borderRadius: '8px',
                        border: '1px solid var(--tg-border)',
                        backgroundColor: 'var(--tg-bg-input)',
                        color: 'var(--tg-text-primary)',
                        fontSize: '12.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      @{acc.username}
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>
      </aside>
    );
  }

  // =========================================================================
  // MAIN SCREEN: TELEGRAM CHATS LIST + FOLDERS + SEARCH + HAMBURGER MENU + FAB
  // =========================================================================
  const isSearching = searchQuery.trim().length > 0;

  return (
    <aside className="tg-left-column" data-testid="tg-left-column">
      {/* Top Bar: Hamburger Menu + Rounded Search Pill */}
      <div
        style={{
          height: 56,
          padding: '0 10px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          flexShrink: 0,
          position: 'relative',
        }}
      >
        <div ref={menuRef} style={{ position: 'relative' }}>
          <button
            type="button"
            className="tg-icon-btn"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            onClick={() => {
              if (isSearching) {
                setSearchQuery('');
              } else {
                setMenuOpen((v) => !v);
              }
            }}
          >
            {isSearching ? <ArrowLeft size={20} /> : <Menu size={21} />}
          </button>

          <AnimatePresence>
            {menuOpen && (
              <motion.div
                className="tweb-btn-menu tweb-popover-menu"
                role="menu"
                data-testid="tg-hamburger-menu"
                initial={{ opacity: 0, scale: 0.88, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: -4 }}
                transition={{ duration: 0.14, ease: [0.32, 0.72, 0, 1] }}
                style={{
                  position: 'absolute',
                  top: 46,
                  left: 0,
                  minWidth: 248,
                  transformOrigin: 'top left',
                }}
              >
                {/* Current Account Summary */}
                {currentUser && (
                  <button
                    type="button"
                    role="menuitem"
                    className="tweb-btn-menu-item"
                    style={{ height: 52, gap: '12px' }}
                    onClick={() => {
                      setMenuOpen(false);
                      setLeftScreen('settings');
                    }}
                  >
                    <TelegramAvatar
                      name={currentUser.displayName}
                      seed={currentUser.userId}
                      avatarUrl={currentUser.avatarUrl}
                      avatarColor={currentUser.avatarColor}
                      size={34}
                      online
                    />
                    <div style={{ flex: 1, minWidth: 0, lineHeight: 1.25 }}>
                      <div
                        style={{
                          fontSize: '14px',
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {currentUser.displayName}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                        @{currentUser.username}
                      </div>
                    </div>
                  </button>
                )}

                <hr className="tweb-btn-menu-hr" />

                <button
                  type="button"
                  role="menuitem"
                  className="tweb-btn-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    setLeftScreen('saved');
                  }}
                >
                  <span className="tweb-btn-menu-item-icon">
                    <Bookmark size={17} />
                  </span>
                  <span>Saved Messages</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  className="tweb-btn-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    setLeftScreen('contacts');
                  }}
                >
                  <span className="tweb-btn-menu-item-icon">
                    <Users size={17} />
                  </span>
                  <span>Contacts</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  className="tweb-btn-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    setLeftScreen('settings');
                  }}
                >
                  <span className="tweb-btn-menu-item-icon">
                    <Settings size={17} />
                  </span>
                  <span>Settings &amp; Themes</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  className="tweb-btn-menu-item"
                  onClick={() => {
                    setThemeId(isLightMode ? 'dark' : 'light');
                    setAccentColor(isLightMode ? '#8774E1' : '#3390EC');
                    setMenuOpen(false);
                  }}
                >
                  <span className="tweb-btn-menu-item-icon">
                    {isLightMode ? <Moon size={17} /> : <Sun size={17} />}
                  </span>
                  <span>{isLightMode ? 'Night Mode' : 'Day Mode'}</span>
                </button>

                {canAccessAdmin && (
                  <>
                    <hr className="tweb-btn-menu-hr" />
                    <button
                      type="button"
                      role="menuitem"
                      className="tweb-btn-menu-item"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenAdmin();
                      }}
                    >
                      <span
                        className="tweb-btn-menu-item-icon"
                        style={{ color: 'var(--tg-accent)', opacity: 1 }}
                      >
                        <Shield size={17} />
                      </span>
                      <span style={{ flex: 1 }}>Server Admin</span>
                      {pendingJoinCount > 0 && (
                        <span
                          style={{
                            minWidth: 20,
                            height: 20,
                            padding: '0 6px',
                            borderRadius: '999px',
                            backgroundColor: '#EF5350',
                            color: '#FFFFFF',
                            fontSize: '11px',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {pendingJoinCount}
                        </span>
                      )}
                    </button>
                  </>
                )}

                <hr className="tweb-btn-menu-hr" />

                <button
                  type="button"
                  role="menuitem"
                  className="tweb-btn-menu-item danger"
                  onClick={() => {
                    setMenuOpen(false);
                    logoutAccount();
                  }}
                >
                  <span className="tweb-btn-menu-item-icon">
                    <LogOut size={17} />
                  </span>
                  <span>Log Out</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Telegram Rounded Search Pill */}
        <div
          className="tg-search-field"
          style={{
            flex: 1,
            minWidth: 0,
            height: 42,
            borderRadius: '22px',
            backgroundColor: 'var(--tg-bg-input)',
            border: '1px solid var(--tg-border)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '0 14px',
          }}
        >
          <Search size={18} style={{ color: 'var(--tg-text-muted)', flexShrink: 0 }} />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search"
            aria-label="Search chats and messages"
            style={{
              flex: 1,
              minWidth: 0,
              border: 'none',
              outline: 'none',
              background: 'transparent',
              color: 'var(--tg-text-primary)',
              fontSize: '14.5px',
            }}
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearchQuery('')}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--tg-text-muted)',
                cursor: 'pointer',
                display: 'inline-flex',
                padding: 2,
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Horizontal Telegram Folder Tabs (or Search Result Tabs when searching) */}
      {isSearching ? (
        <div className="tg-folder-tabs" role="tablist" aria-label="Search category tabs">
          {(
            [
              { id: 'chats', label: 'Chats' },
              { id: 'people', label: 'People' },
              { id: 'messages', label: 'Messages' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={searchTab === tab.id}
              data-active={searchTab === tab.id}
              className="tg-folder-tab"
              onClick={() => setSearchTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      ) : (
        <div className="tg-folder-tabs" role="tablist" aria-label="Chat folders">
          {folderTabs.map((folder) => {
            const active = activeFolderId === folder.id;
            const matchedSpace =
              folder.id !== 'all' && folder.id !== 'dms'
                ? spaces.find((s) => s.spaceId === folder.id)
                : undefined;
            return (
              <button
                key={folder.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-active={active}
                className="tg-folder-tab"
                onClick={() => setActiveFolderId(folder.id)}
                onContextMenu={(e) => {
                  if (!matchedSpace) return;
                  e.preventDefault();
                  openContextMenu({
                    x: e.clientX,
                    y: e.clientY,
                    kind: 'space',
                    space: matchedSpace,
                  });
                }}
              >
                <span>{folder.label}</span>
                {folder.count > 0 && (
                  <span
                    className="tg-folder-count"
                    style={{
                      fontSize: '11.5px',
                      fontWeight: 700,
                      color: active ? 'var(--tg-accent)' : 'var(--tg-text-muted)',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {folder.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Scrollable Chat List / Search Results */}
      <div className="tg-scroll" style={{ flex: 1, padding: '6px 0 84px' }}>
        {isSearching && searchTab === 'people' ? (
          searchedUsers.length === 0 ? (
            <div style={{ padding: '28px 18px', textAlign: 'center', color: 'var(--tg-text-muted)', fontSize: '14px' }}>
              No people found for "{searchQuery}".
            </div>
          ) : (
            searchedUsers.map((member) => (
              <button
                key={member.userId}
                type="button"
                className="tg-chat-row"
                onClick={() => {
                  if (member.userId === currentUser?.userId) {
                    onOpenUserProfile(member);
                  } else {
                    handleStartDmWithMember(member);
                  }
                  setSearchQuery('');
                }}
              >
                <TelegramAvatar
                  name={member.displayName}
                  seed={member.userId}
                  avatarUrl={member.avatarUrl}
                  avatarColor={member.avatarColor}
                  size={48}
                  online={member.presence !== 'offline'}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '15px', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {member.displayName}
                  </div>
                  <div style={{ fontSize: '13px', color: 'var(--tg-text-muted)' }}>
                    @{member.username}
                  </div>
                </div>
              </button>
            ))
          )
        ) : isSearching && searchTab === 'messages' ? (
          searchedMessages.length === 0 ? (
            <div style={{ padding: '28px 18px', textAlign: 'center', color: 'var(--tg-text-muted)', fontSize: '14px' }}>
              No messages found for "{searchQuery}".
            </div>
          ) : (
            searchedMessages.map((hit) => (
              <button
                key={`${hit.roomId}_${hit.eventId}`}
                type="button"
                className="tg-chat-row"
                onClick={() => {
                  onSelectRoom(hit.roomId, hit.spaceId, hit.isDirect);
                }}
              >
                <TelegramAvatar
                  name={hit.roomName}
                  seed={hit.roomId}
                  size={46}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <span style={{ fontSize: '14.5px', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {hit.isDirect ? hit.roomName : `#${hit.roomName}`}
                    </span>
                    <span style={{ fontSize: '12px', color: 'var(--tg-text-muted)', flexShrink: 0 }}>
                      {timeHourMinute(hit.timestamp)}
                    </span>
                  </div>
                  <div style={{ fontSize: '13px', color: 'var(--tg-text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {hit.senderName}:{' '}
                    <span dir="auto" style={{ unicodeBidi: 'plaintext' }}>
                      {hit.text}
                    </span>
                  </div>
                </div>
              </button>
            ))
          )
        ) : visibleChats.length === 0 ? (
          <div
            style={{
              padding: '36px 22px',
              textAlign: 'center',
              color: 'var(--tg-text-muted)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--tg-text-primary)' }}>
              {isSearching ? 'No chats found' : 'No chats in this folder'}
            </div>
          </div>
        ) : (
          visibleChats.map((room) => {
            const isSelected = !isAdminOpen && room.roomId === selectedRoomId;
            const evs = eventsByRoom[room.roomId] || [];
            const lastEv = evs[evs.length - 1];
            const dmPartner = resolveDmPartner(room, currentUser, users);
            const parentSpace =
              !room.isDirect && activeFolderId === 'all'
                ? spaces.find(
                    (s) => s.spaceId === room.spaceId || s.roomIds.includes(room.roomId)
                  )
                : null;

            const isVoiceRoom =
              !room.isDirect &&
              ((room.category || '').toLowerCase().includes('voice') ||
                room.name.toLowerCase().includes('lounge') ||
                room.name.toLowerCase().includes('voice'));
            const activeCallCount = (callsByRoom[room.roomId] || []).length;

            let previewSender = '';
            let previewBody = room.topic || (room.isDirect ? 'Encrypted chat' : 'Group chat');
            if (lastEv) {
              if (lastEv.redacted) {
                previewBody = 'Message deleted';
              } else {
                const sender = users.find((u) => u.userId === lastEv.senderId);
                previewSender =
                  lastEv.senderId === currentUser?.userId
                    ? 'You'
                    : sender?.displayName?.split(' ')[0] || '';
                previewBody =
                  decryptedMap[lastEv.eventId]?.plaintext ||
                  lastEv.plaintextFallback ||
                  (lastEv.pollData
                    ? `Poll: ${lastEv.pollData.question}`
                    : lastEv.msgtype === 'm.audio'
                    ? 'Voice message'
                    : lastEv.stickerData
                    ? 'Sticker'
                    : lastEv.gifData
                    ? 'GIF'
                    : lastEv.attachment
                    ? lastEv.attachment.name
                    : 'Encrypted message');
              }
            }

            return (
              <button
                key={room.roomId}
                type="button"
                data-active={isSelected}
                aria-current={isSelected ? 'page' : undefined}
                data-is-direct={room.isDirect ? 'true' : 'false'}
                data-testid={`tg-chat-row-${room.roomId}`}
                className="tg-chat-row"
                onClick={() => onSelectRoom(room.roomId, room.spaceId, room.isDirect)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  openContextMenu({
                    x: e.clientX,
                    y: e.clientY,
                    kind: 'room',
                    room,
                  });
                }}
              >
                <TelegramAvatar
                  name={dmPartner?.displayName || room.name}
                  seed={dmPartner?.userId || room.roomId}
                  avatarUrl={dmPartner?.avatarUrl || room.avatarUrl}
                  avatarColor={dmPartner?.avatarColor}
                  size={52}
                  online={Boolean(dmPartner && dmPartner.presence !== 'offline')}
                  ringColor={isSelected ? 'var(--tg-accent)' : 'var(--tg-bg-primary)'}
                />

                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  {/* Row 1: Title + Time */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', minWidth: 0, flex: 1 }}>
                      {!room.isDirect &&
                        (isVoiceRoom ? (
                          <Volume2
                            size={15}
                            style={{
                              color: isSelected ? '#FFFFFF' : activeCallCount > 0 ? '#31B545' : 'var(--tg-text-muted)',
                              flexShrink: 0,
                            }}
                          />
                        ) : (
                          <Hash
                            size={14}
                            style={{
                              color: isSelected ? 'rgba(255,255,255,0.85)' : 'var(--tg-text-muted)',
                              flexShrink: 0,
                            }}
                          />
                        ))}
                      <span
                        style={{
                          fontSize: '16px',
                          fontWeight: 600,
                          color: isSelected ? '#FFFFFF' : 'var(--tg-text-primary)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {dmPartner?.displayName || room.name}
                      </span>
                      {room.isEncrypted && (
                        <Lock
                          size={11}
                          style={{
                            color: isSelected ? 'rgba(255,255,255,0.75)' : 'var(--tg-text-muted)',
                            flexShrink: 0,
                            opacity: 0.75,
                          }}
                        />
                      )}
                    </div>

                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                      {lastEv && !lastEv.redacted && lastEv.senderId === currentUser?.userId && (() => {
                        const isSeenLast =
                          (lastEv.readBy || []).some((uid) => uid !== lastEv.senderId) ||
                          Object.entries(readWatermarks[room.roomId] || {}).some(
                            ([uid, ts]) => uid !== lastEv.senderId && ts >= lastEv.timestamp
                          );
                        return isSeenLast ? (
                          <CheckCheck
                            size={14}
                            aria-label="Seen"
                            style={{
                              color: isSelected ? 'rgba(255,255,255,0.9)' : 'var(--tg-accent)',
                              flexShrink: 0,
                            }}
                          />
                        ) : (
                          <Check
                            size={14}
                            aria-label="Sent"
                            style={{
                              color: isSelected ? 'rgba(255,255,255,0.75)' : 'var(--tg-text-muted)',
                              flexShrink: 0,
                            }}
                          />
                        );
                      })()}
                      <span
                        style={{
                          fontSize: '12px',
                          color: isSelected ? 'rgba(255,255,255,0.86)' : 'var(--tg-text-muted)',
                          fontVariantNumeric: 'tabular-nums',
                          flexShrink: 0,
                        }}
                      >
                        {lastEv ? timeHourMinute(lastEv.timestamp) : ''}
                      </span>
                    </div>
                  </div>

                  {/* Row 2: Last message preview + Pin/Voice indicator */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '15px',
                        color: isSelected ? 'rgba(255,255,255,0.88)' : 'var(--tg-text-muted)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        flex: 1,
                        minWidth: 0,
                      }}
                    >
                      {previewSender && (
                        <span
                          style={{
                            color: isSelected ? '#FFFFFF' : 'var(--tg-text-secondary)',
                            fontWeight: 500,
                          }}
                        >
                          {previewSender}:{' '}
                        </span>
                      )}
                      <span dir="auto" style={{ unicodeBidi: 'plaintext' }}>
                        {previewBody}
                      </span>
                    </div>

                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                      {parentSpace && (
                        <span
                          style={{
                            fontSize: '11px',
                            color: isSelected ? 'rgba(255,255,255,0.8)' : 'var(--tg-text-muted)',
                            maxWidth: 84,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {parentSpace.name}
                        </span>
                      )}
                      {room.isFavorite && (
                        <Pin
                          size={13}
                          style={{
                            color: isSelected ? '#FFFFFF' : 'var(--tg-text-muted)',
                            transform: 'rotate(35deg)',
                          }}
                        />
                      )}
                      {room.unreadCount > 0 && (!isSelected || !isChatPaneActive) && (
                        <span
                          data-testid={`tg-unread-badge-${room.roomId}`}
                          style={{
                            minWidth: 20,
                            height: 20,
                            padding: '0 6px',
                            borderRadius: '999px',
                            backgroundColor: 'var(--tg-accent)',
                            color: '#FFFFFF',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            lineHeight: '20px',
                            textAlign: 'center',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {room.unreadCount > 99 ? '99+' : room.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Floating Telegram Pencil FAB */}
      <div
        ref={fabRef}
        style={{
          position: 'absolute',
          right: 18,
          bottom: 'max(18px, env(safe-area-inset-bottom))',
          zIndex: 25,
        }}
      >
        <AnimatePresence>
          {fabMenuOpen && (
            <motion.div
              className="tweb-btn-menu tweb-popover-menu"
              role="menu"
              data-testid="tg-fab-menu"
              initial={{ opacity: 0, scale: 0.88, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 6 }}
              transition={{ duration: 0.14, ease: [0.32, 0.72, 0, 1] }}
              style={{
                position: 'absolute',
                right: 0,
                bottom: 64,
                minWidth: 224,
                transformOrigin: 'bottom right',
              }}
            >
              <button
                type="button"
                role="menuitem"
                className="tweb-btn-menu-item"
                onClick={() => {
                  setFabMenuOpen(false);
                  setIsCreateRoomOpen(true);
                }}
              >
                <span className="tweb-btn-menu-item-icon">
                  <MessageSquarePlus size={17} />
                </span>
                <span>New Group / Channel</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="tweb-btn-menu-item"
                onClick={() => {
                  setFabMenuOpen(false);
                  setIsCreateSpaceOpen(true);
                }}
              >
                <span className="tweb-btn-menu-item-icon">
                  <FolderPlus size={17} />
                </span>
                <span>New Server Folder</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="tweb-btn-menu-item"
                onClick={() => {
                  setFabMenuOpen(false);
                  setLeftScreen('contacts');
                }}
              >
                <span className="tweb-btn-menu-item-icon">
                  <Users size={17} />
                </span>
                <span>New Direct Message</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          className="tg-fab"
          aria-label="New message or group"
          aria-expanded={fabMenuOpen}
          onClick={() => setFabMenuOpen((v) => !v)}
        >
          {fabMenuOpen ? <X size={22} /> : <Pencil size={21} />}
        </button>
      </div>
    </aside>
  );
}
