import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  AtSign,
  BarChart2,
  FileText,
  Folder,
  Info,
  KeyRound,
  Lock,
  MessageCircle,
  Pencil,
  Pin,
  ShieldCheck,
  Star,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { useCinnyNode } from '../cinny-node/CinnyNodeContext';
import { timeHourMinute } from '../utils/time';
import { UserProfile } from '../../shared/types';
import { TelegramAvatar } from './TelegramAvatar';

interface TelegramRightColumnProps {
  mode: 'room' | 'profile';
  profileUser: UserProfile | null;
  onBackToRoom: () => void;
  onInspectUser: (user: UserProfile) => void;
  onStartDirectChat: (user: UserProfile) => void;
  onSelectRoom: (roomId: string, spaceId?: string, isDirect?: boolean) => void;
  onClose: () => void;
}

type MediaTab = 'members' | 'media' | 'files' | 'pinned' | 'polls';

export function TelegramRightColumn({
  mode,
  profileUser,
  onBackToRoom,
  onInspectUser,
  onStartDirectChat,
  onSelectRoom,
  onClose,
}: TelegramRightColumnProps) {
  const {
    rooms,
    spaces,
    selectedRoomId,
    users,
    currentUser,
    eventsByRoom,
    decryptedMap,
    setIsRoomSettingsOpen,
    setVerifyingUser,
    toggleFavoriteRoom,
    togglePinEvent,
    verifyUserDevice,
  } = useCinnyNode();

  const [mediaTab, setMediaTab] = useState<MediaTab>('members');
  const [personalNote, setPersonalNote] = useState('');

  const currentRoom = useMemo(
    () => rooms.find((r) => r.roomId === selectedRoomId) || rooms[0] || null,
    [rooms, selectedRoomId]
  );

  const dmPartner = useMemo(() => {
    if (!currentRoom?.isDirect) return null;
    if (currentRoom.directUserId) {
      return users.find((u) => u.userId === currentRoom.directUserId) || null;
    }
    return (
      users.find(
        (u) =>
          u.userId !== currentUser?.userId &&
          (u.displayName === currentRoom.name || u.username === currentRoom.name)
      ) || null
    );
  }, [currentRoom, users, currentUser]);

  const effectiveProfileUser = useMemo(() => {
    if (profileUser) {
      return users.find((u) => u.userId === profileUser.userId) || profileUser;
    }
    return dmPartner;
  }, [profileUser, users, dmPartner]);

  useEffect(() => {
    if (!effectiveProfileUser) return;
    try {
      setPersonalNote(localStorage.getItem(`tizi_user_note_${effectiveProfileUser.userId}`) || '');
    } catch {
      setPersonalNote('');
    }
  }, [effectiveProfileUser?.userId]);

  const handleSaveNote = (value: string) => {
    setPersonalNote(value);
    if (!effectiveProfileUser) return;
    try {
      localStorage.setItem(`tizi_user_note_${effectiveProfileUser.userId}`, value);
    } catch {
      // ignore storage errors
    }
  };

  const roomEvents = useMemo(
    () => (currentRoom ? eventsByRoom[currentRoom.roomId] || [] : []),
    [eventsByRoom, currentRoom]
  );

  const roomMembers = useMemo(() => {
    if (!currentRoom) return [];
    const set = new Set(currentRoom.memberIds || []);
    const matched = users.filter((u) => set.has(u.userId));
    return matched.length > 0 ? matched : users;
  }, [currentRoom, users]);

  const mediaEvents = useMemo(
    () =>
      roomEvents.filter(
        (ev) => !ev.redacted && ev.attachment && ev.attachment.mimeType.startsWith('image/')
      ),
    [roomEvents]
  );

  const fileEvents = useMemo(
    () =>
      roomEvents.filter(
        (ev) => !ev.redacted && ev.attachment && !ev.attachment.mimeType.startsWith('image/')
      ),
    [roomEvents]
  );

  const pinnedEvents = useMemo(() => {
    if (!currentRoom) return [];
    const pinSet = new Set(currentRoom.pinnedEventIds || []);
    return roomEvents.filter((ev) => !ev.redacted && pinSet.has(ev.eventId));
  }, [currentRoom, roomEvents]);

  const pollEvents = useMemo(
    () => roomEvents.filter((ev) => !ev.redacted && Boolean(ev.pollData)),
    [roomEvents]
  );

  const parentSpace = useMemo(() => {
    if (!currentRoom || currentRoom.isDirect) return null;
    return (
      spaces.find(
        (s) => s.spaceId === currentRoom.spaceId || s.roomIds.includes(currentRoom.roomId)
      ) || null
    );
  }, [currentRoom, spaces]);

  // =========================================================================
  // MODE B: TELEGRAM USER INFO / PROFILE
  // =========================================================================
  if (mode === 'profile' && effectiveProfileUser) {
    const isSelf = effectiveProfileUser.userId === currentUser?.userId;
    const isOnline = effectiveProfileUser.presence !== 'offline';
    const roleLabel =
      effectiveProfileUser.powerLevel >= 100
        ? 'Server Owner'
        : effectiveProfileUser.powerLevel >= 50
        ? 'Administrator'
        : 'Member';
    const sharedRooms = rooms.filter(
      (r) => !r.isDirect && r.memberIds.includes(effectiveProfileUser.userId)
    );

    return (
      <aside className="tg-right-column" data-testid="tg-right-profile">
        {/* Top Bar */}
        <div
          style={{
            height: 56,
            padding: '0 10px',
            borderBottom: '1px solid var(--tg-border)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            className="tg-icon-btn"
            aria-label={currentRoom && !currentRoom.isDirect ? 'Back to group info' : 'Close user info'}
            onClick={currentRoom && !currentRoom.isDirect ? onBackToRoom : onClose}
          >
            {currentRoom && !currentRoom.isDirect ? <ArrowLeft size={20} /> : <X size={20} />}
          </button>
          <span style={{ fontSize: '16px', fontWeight: 700, flex: 1 }}>User Info</span>
          <button
            type="button"
            className="tg-icon-btn"
            aria-label="Close panel"
            onClick={onClose}
          >
            <X size={19} />
          </button>
        </div>

        <div className="tg-scroll" style={{ flex: 1, paddingBottom: 24 }}>
          {/* Hero */}
          <div
            style={{
              padding: '24px 20px 18px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: '10px',
              borderBottom: '1px solid var(--tg-border)',
            }}
          >
            <TelegramAvatar
              name={effectiveProfileUser.displayName}
              seed={effectiveProfileUser.userId}
              avatarUrl={effectiveProfileUser.avatarUrl}
              avatarColor={effectiveProfileUser.avatarColor}
              size={92}
              online={isOnline}
            />
            <div>
              <div style={{ fontSize: '19px', fontWeight: 700, color: 'var(--tg-text-primary)' }}>
                {effectiveProfileUser.displayName}
              </div>
              <div
                style={{
                  fontSize: '13.5px',
                  color: isOnline ? 'var(--tg-accent)' : 'var(--tg-text-muted)',
                  marginTop: '2px',
                }}
              >
                {effectiveProfileUser.statusText || (isOnline ? 'online' : 'last seen recently')}
              </div>
            </div>

            {/* Action Buttons Row */}
            {!isSelf && (
              <div style={{ display: 'flex', gap: '8px', width: '100%', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => onStartDirectChat(effectiveProfileUser)}
                  style={{
                    flex: 1,
                    height: 38,
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: 'var(--tg-accent)',
                    color: '#FFFFFF',
                    fontSize: '13.5px',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px',
                    cursor: 'pointer',
                  }}
                >
                  <MessageCircle size={16} />
                  <span>Message</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!effectiveProfileUser.verified) {
                      verifyUserDevice(effectiveProfileUser.userId);
                    }
                    setVerifyingUser(effectiveProfileUser);
                  }}
                  style={{
                    flex: 1,
                    height: 38,
                    borderRadius: '10px',
                    border: '1px solid var(--tg-border-strong)',
                    backgroundColor: 'var(--tg-bg-hover)',
                    color: 'var(--tg-text-primary)',
                    fontSize: '13.5px',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px',
                    cursor: 'pointer',
                  }}
                >
                  <ShieldCheck
                    size={16}
                    style={{
                      color: effectiveProfileUser.verified ? '#31B545' : 'var(--tg-text-muted)',
                    }}
                  />
                  <span>{effectiveProfileUser.verified ? 'Verified' : 'Verify E2EE'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Info Rows */}
          <div style={{ padding: '10px 8px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <div className="tg-info-row">
              <AtSign size={19} style={{ color: 'var(--tg-text-muted)', flexShrink: 0 }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: '14.5px', fontWeight: 500 }}>
                  @{effectiveProfileUser.username}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>Username</div>
              </div>
            </div>

            {effectiveProfileUser.bio && (
              <div className="tg-info-row">
                <Info size={19} style={{ color: 'var(--tg-text-muted)', flexShrink: 0 }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '14.5px', lineHeight: 1.4 }}>
                    {effectiveProfileUser.bio}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>Bio</div>
                </div>
              </div>
            )}

            <div className="tg-info-row">
              <UserIcon size={19} style={{ color: 'var(--tg-text-muted)', flexShrink: 0 }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: '14.5px', fontWeight: 500 }}>{roleLabel}</div>
                <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>Server Role</div>
              </div>
            </div>

            <div className="tg-info-row">
              <KeyRound size={19} style={{ color: '#31B545', flexShrink: 0 }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: '12.5px',
                    fontFamily: 'var(--tizi-font-mono)',
                    color: 'var(--tg-text-secondary)',
                    wordBreak: 'break-all',
                  }}
                >
                  {effectiveProfileUser.deviceId} ·{' '}
                  {(effectiveProfileUser.fingerprint || '').slice(0, 19)}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                  ECDH P-256 Identity {effectiveProfileUser.verified ? '· Verified' : ''}
                </div>
              </div>
            </div>
          </div>

          <div style={{ height: 1, backgroundColor: 'var(--tg-border)', margin: '4px 16px' }} />

          {/* Personal Note */}
          <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--tg-accent)' }}>
              Personal Note
            </div>
            <textarea
              rows={2}
              value={personalNote}
              onChange={(e) => handleSaveNote(e.target.value)}
              placeholder="Add a private note about this contact..."
              style={{
                width: '100%',
                resize: 'none',
                borderRadius: '10px',
                border: '1px solid var(--tg-border)',
                backgroundColor: 'var(--tg-bg-input)',
                color: 'var(--tg-text-primary)',
                padding: '9px 11px',
                fontSize: '13.5px',
                outline: 'none',
                fontFamily: 'inherit',
              }}
            />
          </div>

          {/* Shared Groups */}
          {sharedRooms.length > 0 && (
            <div style={{ padding: '6px 8px 16px' }}>
              <div
                style={{
                  fontSize: '12.5px',
                  fontWeight: 600,
                  color: 'var(--tg-accent)',
                  padding: '6px 12px',
                }}
              >
                Groups in Common ({sharedRooms.length})
              </div>
              {sharedRooms.map((r) => (
                <button
                  key={r.roomId}
                  type="button"
                  className="tg-info-row"
                  onClick={() => onSelectRoom(r.roomId, r.spaceId, false)}
                >
                  <TelegramAvatar name={r.name} seed={r.roomId} size={36} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      #{r.name}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                      {r.memberIds.length} members
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>
    );
  }

  // =========================================================================
  // MODE A: TELEGRAM GROUP / CHAT INFO
  // =========================================================================
  if (!currentRoom) return null;

  const onlineCount = roomMembers.filter((m) => m.presence !== 'offline').length;

  return (
    <aside className="tg-right-column" data-testid="tg-right-room">
      {/* Top Bar */}
      <div
        style={{
          height: 56,
          padding: '0 10px',
          borderBottom: '1px solid var(--tg-border)',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          flexShrink: 0,
        }}
      >
        <button
          type="button"
          className="tg-icon-btn"
          aria-label="Close group info"
          onClick={onClose}
        >
          <X size={20} />
        </button>
        <span style={{ fontSize: '16px', fontWeight: 700, flex: 1 }}>
          {currentRoom.isDirect ? 'Chat Info' : 'Group Info'}
        </span>
        <button
          type="button"
          className="tg-icon-btn"
          title="Edit chat settings"
          aria-label="Edit chat settings"
          onClick={() => setIsRoomSettingsOpen(true)}
        >
          <Pencil size={18} />
        </button>
      </div>

      <div className="tg-scroll" style={{ flex: 1 }}>
        {/* Group Hero */}
        <div
          style={{
            padding: '22px 20px 18px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: '10px',
            borderBottom: '1px solid var(--tg-border)',
          }}
        >
          <TelegramAvatar
            name={dmPartner?.displayName || currentRoom.name}
            seed={dmPartner?.userId || currentRoom.roomId}
            avatarUrl={dmPartner?.avatarUrl || currentRoom.avatarUrl}
            avatarColor={dmPartner?.avatarColor}
            size={84}
            online={Boolean(dmPartner && dmPartner.presence !== 'offline')}
          />
          <div>
            <div style={{ fontSize: '18px', fontWeight: 700 }}>
              {currentRoom.isDirect ? currentRoom.name : `#${currentRoom.name}`}
            </div>
            <div
              style={{
                fontSize: '13px',
                color: 'var(--tg-text-muted)',
                marginTop: '2px',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {currentRoom.isDirect
                ? dmPartner?.presence !== 'offline'
                  ? 'online'
                  : 'Encrypted direct chat'
                : `${roomMembers.length} members, ${onlineCount} online`}
            </div>
          </div>
        </div>

        {/* Info Rows */}
        <div style={{ padding: '8px 8px', borderBottom: '1px solid var(--tg-border)' }}>
          {currentRoom.topic && (
            <div className="tg-info-row">
              <Info size={19} style={{ color: 'var(--tg-text-muted)', flexShrink: 0 }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: '14px', lineHeight: 1.4 }}>{currentRoom.topic}</div>
                <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>Description</div>
              </div>
            </div>
          )}

          {parentSpace && (
            <div className="tg-info-row">
              <Folder size={19} style={{ color: 'var(--tg-text-muted)', flexShrink: 0 }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: '14px', fontWeight: 500 }}>{parentSpace.name}</div>
                <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>Server Folder</div>
              </div>
            </div>
          )}

          <div className="tg-info-row">
            <Lock size={19} style={{ color: '#31B545', flexShrink: 0 }} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: '14px', fontWeight: 500 }}>
                AES-256-GCM · Ratchet Gen #{currentRoom.ratchetGeneration}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                End-to-End Encryption Active
              </div>
            </div>
          </div>

          <button
            type="button"
            className="tg-info-row"
            onClick={() => toggleFavoriteRoom(currentRoom.roomId)}
          >
            <Star
              size={19}
              style={{
                color: currentRoom.isFavorite ? '#F59E0B' : 'var(--tg-text-muted)',
                flexShrink: 0,
              }}
            />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: '14px', fontWeight: 500 }}>
                {currentRoom.isFavorite ? 'Pinned to Top of Chat List' : 'Pin Chat to Top'}
              </div>
            </div>
          </button>
        </div>

        {/* Telegram Shared Content Tabs */}
        <div
          className="tg-folder-tabs"
          role="tablist"
          aria-label="Chat info sections"
          style={{ padding: '0 8px' }}
        >
          {(
            [
              { id: 'members', label: 'Members' },
              { id: 'media', label: 'Media' },
              { id: 'files', label: 'Files' },
              { id: 'pinned', label: 'Pinned' },
              { id: 'polls', label: 'Polls' },
            ] as Array<{ id: MediaTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={mediaTab === t.id}
              data-active={mediaTab === t.id}
              className="tg-folder-tab"
              style={{ fontSize: '13.5px', padding: '0 10px' }}
              onClick={() => setMediaTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div style={{ padding: '10px 8px 24px' }}>
          {mediaTab === 'members' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              {roomMembers.map((member) => {
                const isOnline = member.presence !== 'offline';
                const badge =
                  member.powerLevel >= 100
                    ? 'owner'
                    : member.powerLevel >= 50
                    ? 'admin'
                    : null;
                return (
                  <button
                    key={member.userId}
                    type="button"
                    className="tg-info-row"
                    onClick={() => onInspectUser(member)}
                  >
                    <TelegramAvatar
                      name={member.displayName}
                      seed={member.userId}
                      avatarUrl={member.avatarUrl}
                      avatarColor={member.avatarColor}
                      size={42}
                      online={isOnline}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <span
                          style={{
                            fontSize: '14.5px',
                            fontWeight: 600,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {member.displayName}
                        </span>
                        {badge && (
                          <span style={{ fontSize: '12px', color: 'var(--tg-accent)', flexShrink: 0 }}>
                            {badge}
                          </span>
                        )}
                      </div>
                      <div
                        style={{
                          fontSize: '12.5px',
                          color: isOnline ? 'var(--tg-accent)' : 'var(--tg-text-muted)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        @{member.username} · {member.statusText || (isOnline ? 'online' : 'offline')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {mediaTab === 'media' &&
            (mediaEvents.length === 0 ? (
              <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--tg-text-muted)', fontSize: '13.5px' }}>
                No photos shared in this chat yet.
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px', padding: '0 6px' }}>
                {mediaEvents.map((ev) => (
                  <a
                    key={ev.eventId}
                    href={ev.attachment!.dataUrl}
                    download={ev.attachment!.name}
                    style={{
                      display: 'block',
                      aspectRatio: '1',
                      borderRadius: '6px',
                      overflow: 'hidden',
                      backgroundColor: 'var(--tg-bg-hover)',
                    }}
                  >
                    <img
                      src={ev.attachment!.dataUrl}
                      alt={ev.attachment!.name}
                      referrerPolicy="no-referrer"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  </a>
                ))}
              </div>
            ))}

          {mediaTab === 'files' &&
            (fileEvents.length === 0 ? (
              <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--tg-text-muted)', fontSize: '13.5px' }}>
                No documents shared yet.
              </div>
            ) : (
              fileEvents.map((ev) => (
                <a
                  key={ev.eventId}
                  href={ev.attachment!.dataUrl}
                  download={ev.attachment!.name}
                  className="tg-info-row"
                  style={{ textDecoration: 'none', cursor: 'pointer' }}
                >
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: '10px',
                      backgroundColor: 'var(--tg-accent)',
                      color: '#FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <FileText size={18} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {ev.attachment!.name}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                      {(ev.attachment!.size / 1024).toFixed(1)} KB · {timeHourMinute(ev.timestamp)}
                    </div>
                  </div>
                </a>
              ))
            ))}

          {mediaTab === 'pinned' &&
            (pinnedEvents.length === 0 ? (
              <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--tg-text-muted)', fontSize: '13.5px' }}>
                No pinned messages yet.
              </div>
            ) : (
              pinnedEvents.map((ev) => {
                const sender = users.find((u) => u.userId === ev.senderId);
                const text =
                  decryptedMap[ev.eventId]?.plaintext ||
                  ev.plaintextFallback ||
                  ev.pollData?.question ||
                  'Pinned item';
                return (
                  <div key={ev.eventId} className="tg-info-row" style={{ alignItems: 'flex-start' }}>
                    <Pin size={16} style={{ color: 'var(--tg-accent)', marginTop: 3, flexShrink: 0 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '13.5px', fontWeight: 600 }}>
                        {sender?.displayName || 'Member'}
                      </div>
                      <div style={{ fontSize: '13px', color: 'var(--tg-text-secondary)', marginTop: '2px' }}>
                        {text}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="tg-icon-btn"
                      style={{ width: 28, height: 28 }}
                      title="Unpin"
                      aria-label="Unpin message"
                      onClick={() => togglePinEvent(ev.eventId)}
                    >
                      <X size={15} />
                    </button>
                  </div>
                );
              })
            ))}

          {mediaTab === 'polls' &&
            (pollEvents.length === 0 ? (
              <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--tg-text-muted)', fontSize: '13.5px' }}>
                No polls in this chat yet.
              </div>
            ) : (
              pollEvents.map((ev) => (
                <div key={ev.eventId} className="tg-info-row" style={{ alignItems: 'flex-start' }}>
                  <BarChart2 size={18} style={{ color: 'var(--tg-accent)', marginTop: 2, flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: 600 }}>{ev.pollData!.question}</div>
                    <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)', marginTop: '2px' }}>
                      {ev.pollData!.options.length} options ·{' '}
                      {ev.pollData!.closed ? 'Closed' : 'Active'}
                    </div>
                  </div>
                </div>
              ))
            ))}
        </div>
      </div>
    </aside>
  );
}
