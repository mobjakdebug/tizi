import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  AtSign,
  Ban,
  BarChart2,
  Download,
  FileText,
  Folder,
  Info,
  KeyRound,
  Lock,
  MessageCircle,
  MoreVertical,
  Pencil,
  Pin,
  ShieldAlert,
  ShieldCheck,
  Star,
  User as UserIcon,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCinnyNode } from '../cinny-node/CinnyNodeContext';
import { formatUserPresenceSubtitle, timeHourMinute } from '../utils/time';
import { UserProfile } from '../../shared/types';
import { TelegramAvatar } from './TelegramAvatar';
import {
  canModerateTarget,
  getModerationStatusForMember,
} from './telegramModerationHelpers';
import { triggerMediaDownload } from './telegramMessageHelpers';
import { resolveDmPartner } from './telegramTheme';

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
    effectivePermissions,
    eventsByRoom,
    decryptedMap,
    setIsRoomSettingsOpen,
    setVerifyingUser,
    toggleFavoriteRoom,
    togglePinEvent,
    verifyUserDevice,
    moderateMember,
  } = useCinnyNode();

  const [mediaTab, setMediaTab] = useState<MediaTab>('members');
  const [personalNote, setPersonalNote] = useState('');
  const [modMenuUserId, setModMenuUserId] = useState<string | null>(null);
  const [modBusy, setModBusy] = useState(false);
  const [modFeedback, setModFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const activeModRowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!modMenuUserId) return undefined;
    const onDown = (e: MouseEvent) => {
      if (activeModRowRef.current && !activeModRowRef.current.contains(e.target as Node)) {
        setModMenuUserId(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModMenuUserId(null);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onEsc);
    };
  }, [modMenuUserId]);

  const currentRoom = useMemo(
    () => rooms.find((r) => r.roomId === selectedRoomId) || rooms[0] || null,
    [rooms, selectedRoomId]
  );

  const dmPartner = useMemo(
    () => resolveDmPartner(currentRoom, currentUser, users),
    [currentRoom, currentUser, users]
  );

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
    return users.filter((u) => set.has(u.userId));
  }, [currentRoom, users]);

  const roomBannedUsers = useMemo(() => {
    if (!currentRoom || currentRoom.isDirect) return [];
    const banSet = new Set(currentRoom.bannedUserIds || []);
    return users.filter((u) => banSet.has(u.userId));
  }, [currentRoom, users]);

  const runModeration = async (params: {
    targetUserId: string;
    targetName: string;
    scope: 'room' | 'space' | 'global';
    targetId?: string;
    action: 'kick' | 'ban' | 'unban' | 'add';
    scopeLabel: string;
  }) => {
    setModBusy(true);
    setModMenuUserId(null);
    const res = await moderateMember({
      targetUserId: params.targetUserId,
      scope: params.scope,
      targetId: params.targetId,
      action: params.action,
    });
    setModBusy(false);
    if (res.ok) {
      const verb =
        params.action === 'kick'
          ? 'Kicked'
          : params.action === 'ban'
          ? 'Banned'
          : params.action === 'unban'
          ? 'Unbanned'
          : 'Added';
      setModFeedback({
        ok: true,
        text: `${verb} ${params.targetName} (${params.scopeLabel})`,
      });
    } else {
      setModFeedback({
        ok: false,
        text: res.error || 'Moderation action failed',
      });
    }
    setTimeout(() => setModFeedback(null), 3200);
  };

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
                {effectiveProfileUser.statusText || formatUserPresenceSubtitle(effectiveProfileUser)}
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
                  PQ Hybrid Identity (ML-KEM-1024 · ML-DSA-87){effectiveProfileUser.verified ? ' · Verified' : ''}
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

          {/* Moderation & Access (Owner / Moderator only) */}
          {canModerateTarget(currentUser, effectiveProfileUser, effectivePermissions) && (
            <>
              <div style={{ height: 1, backgroundColor: 'var(--tg-border)', margin: '4px 16px' }} />
              <div
                data-testid="tg-user-moderation-panel"
                style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#EF5350' }}>
                    Moderation &amp; Kick / Ban
                  </span>
                  {effectiveProfileUser.banned && (
                    <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#EF5350' }}>
                      GLOBALLY BANNED
                    </span>
                  )}
                </div>

                {modFeedback && (
                  <div
                    role="status"
                    style={{
                      padding: '8px 10px',
                      borderRadius: '8px',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      backgroundColor: modFeedback.ok
                        ? 'rgba(49, 181, 69, 0.14)'
                        : 'rgba(239, 83, 80, 0.14)',
                      color: modFeedback.ok ? '#31B545' : '#EF5350',
                    }}
                  >
                    {modFeedback.text}
                  </div>
                )}

                {(() => {
                  const status = getModerationStatusForMember({
                    user: effectiveProfileUser,
                    room: currentRoom && !currentRoom.isDirect ? currentRoom : null,
                    space: parentSpace,
                  });
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {currentRoom && !currentRoom.isDirect && (
                        <>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            {status.isRoomMember ? (
                              <button
                                type="button"
                                disabled={modBusy}
                                className="tg-admin-btn tg-admin-btn-warning"
                                style={{ flex: 1, height: 34, fontSize: '12.5px' }}
                                data-testid="mod-kick-room-btn"
                                onClick={() =>
                                  runModeration({
                                    targetUserId: effectiveProfileUser.userId,
                                    targetName: effectiveProfileUser.displayName,
                                    scope: 'room',
                                    targetId: currentRoom.roomId,
                                    action: 'kick',
                                    scopeLabel: `#${currentRoom.name}`,
                                  })
                                }
                              >
                                <UserMinus size={14} />
                                <span>Kick from #{currentRoom.name}</span>
                              </button>
                            ) : !status.isRoomBanned ? (
                              <button
                                type="button"
                                disabled={modBusy}
                                className="tg-admin-btn"
                                style={{ flex: 1, height: 34, fontSize: '12.5px' }}
                                onClick={() =>
                                  runModeration({
                                    targetUserId: effectiveProfileUser.userId,
                                    targetName: effectiveProfileUser.displayName,
                                    scope: 'room',
                                    targetId: currentRoom.roomId,
                                    action: 'add',
                                    scopeLabel: `#${currentRoom.name}`,
                                  })
                                }
                              >
                                <UserPlus size={14} />
                                <span>Add to #{currentRoom.name}</span>
                              </button>
                            ) : null}

                            <button
                              type="button"
                              disabled={modBusy}
                              className={`tg-admin-btn ${
                                status.isRoomBanned ? 'tg-admin-btn-success' : 'tg-admin-btn-danger'
                              }`}
                              style={{ flex: 1, height: 34, fontSize: '12.5px' }}
                              data-testid="mod-ban-room-btn"
                              onClick={() =>
                                runModeration({
                                  targetUserId: effectiveProfileUser.userId,
                                  targetName: effectiveProfileUser.displayName,
                                  scope: 'room',
                                  targetId: currentRoom.roomId,
                                  action: status.isRoomBanned ? 'unban' : 'ban',
                                  scopeLabel: `#${currentRoom.name}`,
                                })
                              }
                            >
                              {status.isRoomBanned ? <UserCheck size={14} /> : <Ban size={14} />}
                              <span>
                                {status.isRoomBanned
                                  ? `Unban from #${currentRoom.name}`
                                  : `Ban from #${currentRoom.name}`}
                              </span>
                            </button>
                          </div>
                        </>
                      )}

                      {parentSpace && (
                        <div style={{ display: 'flex', gap: '6px' }}>
                          {status.isSpaceMember && (
                            <button
                              type="button"
                              disabled={modBusy}
                              className="tg-admin-btn tg-admin-btn-warning"
                              style={{ flex: 1, height: 34, fontSize: '12.5px' }}
                              data-testid="mod-kick-space-btn"
                              onClick={() =>
                                runModeration({
                                  targetUserId: effectiveProfileUser.userId,
                                  targetName: effectiveProfileUser.displayName,
                                  scope: 'space',
                                  targetId: parentSpace.spaceId,
                                  action: 'kick',
                                  scopeLabel: parentSpace.name,
                                })
                              }
                            >
                              <UserMinus size={14} />
                              <span>Kick from {parentSpace.name}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={modBusy}
                            className={`tg-admin-btn ${
                              status.isSpaceBanned ? 'tg-admin-btn-success' : 'tg-admin-btn-danger'
                            }`}
                            style={{ flex: 1, height: 34, fontSize: '12.5px' }}
                            data-testid="mod-ban-space-btn"
                            onClick={() =>
                              runModeration({
                                targetUserId: effectiveProfileUser.userId,
                                targetName: effectiveProfileUser.displayName,
                                scope: 'space',
                                targetId: parentSpace.spaceId,
                                action: status.isSpaceBanned ? 'unban' : 'ban',
                                scopeLabel: parentSpace.name,
                              })
                            }
                          >
                            {status.isSpaceBanned ? <UserCheck size={14} /> : <Ban size={14} />}
                            <span>
                              {status.isSpaceBanned
                                ? `Unban from ${parentSpace.name}`
                                : `Ban from ${parentSpace.name}`}
                            </span>
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={modBusy}
                        className={`tg-admin-btn ${
                          status.isGlobalBanned ? 'tg-admin-btn-success' : 'tg-admin-btn-danger'
                        }`}
                        style={{ width: '100%', height: 34, fontSize: '12.5px' }}
                        data-testid="mod-ban-global-btn"
                        onClick={() =>
                          runModeration({
                            targetUserId: effectiveProfileUser.userId,
                            targetName: effectiveProfileUser.displayName,
                            scope: 'global',
                            action: status.isGlobalBanned ? 'unban' : 'ban',
                            scopeLabel: 'Global Server',
                          })
                        }
                      >
                        {status.isGlobalBanned ? <UserCheck size={14} /> : <ShieldAlert size={14} />}
                        <span>
                          {status.isGlobalBanned
                            ? 'Unban Account (Global)'
                            : 'Ban Account Globally'}
                        </span>
                      </button>
                    </div>
                  );
                })()}
              </div>
            </>
          )}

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
              {currentRoom.isDirect ? dmPartner?.displayName || currentRoom.name : `#${currentRoom.name}`}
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
                ML-KEM-1024 + AES-256-GCM · Ratchet Gen #{currentRoom.ratchetGeneration}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                Post-Quantum End-to-End Encryption Active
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {modFeedback && (
                <div
                  role="status"
                  style={{
                    margin: '2px 8px 6px',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    backgroundColor: modFeedback.ok
                      ? 'rgba(49, 181, 69, 0.14)'
                      : 'rgba(239, 83, 80, 0.14)',
                    color: modFeedback.ok ? '#31B545' : '#EF5350',
                  }}
                >
                  {modFeedback.text}
                </div>
              )}

              {roomMembers.map((member) => {
                const isOnline = member.presence !== 'offline';
                const badge =
                  member.powerLevel >= 100
                    ? 'owner'
                    : member.powerLevel >= 50
                    ? 'admin'
                    : null;
                const canMod =
                  !currentRoom.isDirect &&
                  canModerateTarget(currentUser, member, effectivePermissions);
                const menuOpen = modMenuUserId === member.userId;

                return (
                  <div
                    key={member.userId}
                    ref={(el) => {
                      if (menuOpen) activeModRowRef.current = el;
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '2px',
                      position: 'relative',
                      zIndex: menuOpen ? 45 : undefined,
                    }}
                  >
                    <button
                      type="button"
                      className="tg-info-row"
                      style={{ flex: 1, minWidth: 0 }}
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

                    {canMod && (
                      <button
                        type="button"
                        className="tg-icon-btn"
                        aria-label={`Moderate ${member.displayName}`}
                        aria-expanded={menuOpen}
                        title={`Kick or ban ${member.displayName}`}
                        data-testid={`mod-menu-btn-${member.username}`}
                        onClick={() =>
                          setModMenuUserId((prev) => (prev === member.userId ? null : member.userId))
                        }
                        style={{ width: 34, height: 34, marginRight: 4 }}
                      >
                        <MoreVertical size={17} />
                      </button>
                    )}

                    <AnimatePresence>
                      {canMod && menuOpen && (
                        <motion.div
                          className="tweb-btn-menu tweb-popover-menu"
                          role="menu"
                          data-testid={`mod-menu-popover-${member.username}`}
                          initial={{ opacity: 0, scale: 0.88, y: -4 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.9, y: -4 }}
                          transition={{ duration: 0.14, ease: [0.32, 0.72, 0, 1] }}
                          style={{
                            position: 'absolute',
                            right: 6,
                            top: 48,
                            minWidth: 230,
                            transformOrigin: 'top right',
                          }}
                        >
                          <button
                            type="button"
                            role="menuitem"
                            className="tweb-btn-menu-item"
                            onClick={() =>
                              runModeration({
                                targetUserId: member.userId,
                                targetName: member.displayName,
                                scope: 'room',
                                targetId: currentRoom.roomId,
                                action: 'kick',
                                scopeLabel: `#${currentRoom.name}`,
                              })
                            }
                          >
                            <span
                              className="tweb-btn-menu-item-icon"
                              style={{ color: '#F59E0B', opacity: 1 }}
                            >
                              <UserMinus size={16} />
                            </span>
                            <span>Kick from #{currentRoom.name}</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className="tweb-btn-menu-item danger"
                            onClick={() =>
                              runModeration({
                                targetUserId: member.userId,
                                targetName: member.displayName,
                                scope: 'room',
                                targetId: currentRoom.roomId,
                                action: 'ban',
                                scopeLabel: `#${currentRoom.name}`,
                              })
                            }
                          >
                            <span className="tweb-btn-menu-item-icon">
                              <Ban size={16} />
                            </span>
                            <span>Ban from #{currentRoom.name}</span>
                          </button>

                          {parentSpace && (
                            <>
                              <hr className="tweb-btn-menu-hr" />
                              <button
                                type="button"
                                role="menuitem"
                                className="tweb-btn-menu-item"
                                onClick={() =>
                                  runModeration({
                                    targetUserId: member.userId,
                                    targetName: member.displayName,
                                    scope: 'space',
                                    targetId: parentSpace.spaceId,
                                    action: 'kick',
                                    scopeLabel: parentSpace.name,
                                  })
                                }
                              >
                                <span
                                  className="tweb-btn-menu-item-icon"
                                  style={{ color: '#F59E0B', opacity: 1 }}
                                >
                                  <UserMinus size={16} />
                                </span>
                                <span>Kick from {parentSpace.name}</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                className="tweb-btn-menu-item danger"
                                onClick={() =>
                                  runModeration({
                                    targetUserId: member.userId,
                                    targetName: member.displayName,
                                    scope: 'space',
                                    targetId: parentSpace.spaceId,
                                    action: 'ban',
                                    scopeLabel: parentSpace.name,
                                  })
                                }
                              >
                                <span className="tweb-btn-menu-item-icon">
                                  <Ban size={16} />
                                </span>
                                <span>Ban from {parentSpace.name}</span>
                              </button>
                            </>
                          )}

                          <hr className="tweb-btn-menu-hr" />
                          <button
                            type="button"
                            role="menuitem"
                            className="tweb-btn-menu-item danger"
                            onClick={() =>
                              runModeration({
                                targetUserId: member.userId,
                                targetName: member.displayName,
                                scope: 'global',
                                action: member.banned ? 'unban' : 'ban',
                                scopeLabel: 'Global Server',
                              })
                            }
                          >
                            <span className="tweb-btn-menu-item-icon">
                              <ShieldAlert size={16} />
                            </span>
                            <span>{member.banned ? 'Unban Globally' : 'Ban Account Globally'}</span>
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}

              {!currentRoom.isDirect &&
                roomBannedUsers.length > 0 &&
                ((currentUser?.powerLevel ?? 0) >= 50 || effectivePermissions.kickBanMembers) && (
                  <div
                    style={{
                      marginTop: '12px',
                      paddingTop: '10px',
                      borderTop: '1px solid var(--tg-border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    <div
                      style={{
                        padding: '0 10px',
                        fontSize: '12px',
                        fontWeight: 700,
                        color: '#EF5350',
                      }}
                    >
                      Banned from #{currentRoom.name} ({roomBannedUsers.length})
                    </div>
                    {roomBannedUsers.map((bu) => (
                      <div
                        key={bu.userId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          padding: '6px 10px',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '13.5px', fontWeight: 600 }}>{bu.displayName}</div>
                          <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                            @{bu.username}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="tg-admin-btn tg-admin-btn-success"
                          style={{ height: 28, padding: '0 10px', fontSize: '12px' }}
                          onClick={() =>
                            runModeration({
                              targetUserId: bu.userId,
                              targetName: bu.displayName,
                              scope: 'room',
                              targetId: currentRoom.roomId,
                              action: 'unban',
                              scopeLabel: `#${currentRoom.name}`,
                            })
                          }
                        >
                          Unban
                        </button>
                      </div>
                    ))}
                  </div>
                )}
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
                    onClick={(e) => {
                      e.preventDefault();
                      triggerMediaDownload(ev.attachment!.dataUrl, ev.attachment!.name);
                    }}
                    title={`Download ${ev.attachment!.name}`}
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
                  onClick={(e) => {
                    e.preventDefault();
                    triggerMediaDownload(ev.attachment!.dataUrl, ev.attachment!.name);
                  }}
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
                  <Download size={17} style={{ color: 'var(--tg-accent)', flexShrink: 0 }} />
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
