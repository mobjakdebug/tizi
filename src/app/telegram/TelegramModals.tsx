import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Folder,
  FolderPlus,
  Forward,
  Hash,
  Image as ImageIcon,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { computeSasEmojis } from '../../crypto/e2ee';
import { BANNER_PRESETS } from '../../shared/mediaCatalog';
import { SasEmojiItem } from '../../shared/types';
import { nameInitials } from '../utils/common';
import { fileToDataUrl, useCinnyNode } from '../cinny-node/CinnyNodeContext';
import { TelegramAvatar } from './TelegramAvatar';
import { useDialogFocus } from './useDialogFocus';
import {
  filterQuickSwitcherTargets,
  getAvailableRoomCategories,
} from './telegramModalHelpers';

export function TelegramModals() {
  const {
    rooms,
    spaces,
    selectedRoomId,
    selectedSpaceId,
    currentUser,
    savedAccounts,
    decryptedMap,
    inspectedEvent,
    setInspectedEvent,
    forwardingEvent,
    setForwardingEvent,
    forwardMessageToRoom,
    verifyingUser,
    setVerifyingUser,
    verifyUserDevice,
    isCreateRoomOpen,
    setIsCreateRoomOpen,
    isCreateSpaceOpen,
    setIsCreateSpaceOpen,
    isRoomSettingsOpen,
    setIsRoomSettingsOpen,
    isSpaceSettingsOpen,
    setIsSpaceSettingsOpen,
    isAccountSwitcherOpen,
    setIsAccountSwitcherOpen,
    isSessionSecurityOpen,
    setIsSessionSecurityOpen,
    isQuickSwitcherOpen,
    setIsQuickSwitcherOpen,
    setSelectedRoomId,
    setSelectedSpaceId,
    setActiveTab,
    rotateRoomRatchet,
    createRoom,
    updateRoomSettings,
    deleteRoomById,
    createSpace,
    updateSpaceSettings,
    deleteSpaceById,
    reorderRoomsAndCategories,
    registerAccount,
    loginAccount,
    switchAccount,
    removeSavedAccount,
    logoutAccount,
    securityPolicy,
    deviceKeyBundle,
    rotateDeviceEcdhKeys,
  } = useCinnyNode();

  useDialogFocus(Boolean(inspectedEvent || forwardingEvent || verifyingUser || isCreateRoomOpen || isCreateSpaceOpen || isRoomSettingsOpen || isSpaceSettingsOpen || isAccountSwitcherOpen || isSessionSecurityOpen || isQuickSwitcherOpen));

  const [sasEmojis, setSasEmojis] = useState<SasEmojiItem[]>([]);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [forwardFilter, setForwardFilter] = useState('');
  const [quickSwitchQuery, setQuickSwitchQuery] = useState('');

  // Create Channel state
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomTopic, setNewRoomTopic] = useState('');
  const [newRoomCategory, setNewRoomCategory] = useState('Text Channels');
  const [newRoomLevel, setNewRoomLevel] = useState('1');
  const [newRoomJoinRule, setNewRoomJoinRule] = useState<'public' | 'restricted' | 'invite'>('public');
  const [isAddingCustomCategory, setIsAddingCustomCategory] = useState(false);
  const [customCategoryDraft, setCustomCategoryDraft] = useState('');
  const [customCategoryList, setCustomCategoryList] = useState<string[]>([]);
  const [newRoomAvatarUrl, setNewRoomAvatarUrl] = useState('');
  const [newRoomBannerUrl, setNewRoomBannerUrl] = useState('');
  const [newRoomError, setNewRoomError] = useState('');

  // Create Server Folder state
  const [newSpaceName, setNewSpaceName] = useState('');
  const [newSpaceTopic, setNewSpaceTopic] = useState('');
  const [newSpaceAvatarText, setNewSpaceAvatarText] = useState('');
  const [newSpaceAvatarUrl, setNewSpaceAvatarUrl] = useState('');
  const [newSpaceBannerUrl, setNewSpaceBannerUrl] = useState('');
  const [newSpaceError, setNewSpaceError] = useState('');

  // Channel Settings state
  const [editRoomName, setEditRoomName] = useState('');
  const [editRoomTopic, setEditRoomTopic] = useState('');
  const [editRoomCategory, setEditRoomCategory] = useState('');
  const [editRoomMinPl, setEditRoomMinPl] = useState('0');
  const [editRoomAvatarUrl, setEditRoomAvatarUrl] = useState('');
  const [editRoomBannerUrl, setEditRoomBannerUrl] = useState('');
  const [editRoomBannerGradient, setEditRoomBannerGradient] = useState('');
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState(false);

  // Server Folder Settings state
  const [editSpaceName, setEditSpaceName] = useState('');
  const [editSpaceTopic, setEditSpaceTopic] = useState('');
  const [editSpaceAvatarText, setEditSpaceAvatarText] = useState('');
  const [editSpaceAvatarUrl, setEditSpaceAvatarUrl] = useState('');
  const [editSpaceBannerUrl, setEditSpaceBannerUrl] = useState('');
  const [editSpaceBannerGradient, setEditSpaceBannerGradient] = useState('');
  const [confirmDeleteSpace, setConfirmDeleteSpace] = useState(false);

  // Switch Account quick form
  const [accMode, setAccMode] = useState<'register' | 'login'>('register');
  const [accUsername, setAccUsername] = useState('');
  const [accDisplayName, setAccDisplayName] = useState('');
  const [accPassword, setAccPassword] = useState('');
  const [accRegKey, setAccRegKey] = useState('');
  const [accError, setAccError] = useState('');
  const [accBusy, setAccBusy] = useState(false);

  // File refs
  const createRoomIconRef = useRef<HTMLInputElement | null>(null);
  const createRoomBannerRef = useRef<HTMLInputElement | null>(null);
  const createSpaceIconRef = useRef<HTMLInputElement | null>(null);
  const createSpaceBannerRef = useRef<HTMLInputElement | null>(null);
  const editRoomIconRef = useRef<HTMLInputElement | null>(null);
  const editRoomBannerRef = useRef<HTMLInputElement | null>(null);
  const editSpaceIconRef = useRef<HTMLInputElement | null>(null);
  const editSpaceBannerRef = useRef<HTMLInputElement | null>(null);

  const currentRoom = useMemo(
    () => rooms.find((r) => r.roomId === selectedRoomId) || rooms[0] || null,
    [rooms, selectedRoomId]
  );

  const currentSpace = useMemo(
    () => spaces.find((s) => s.spaceId === selectedSpaceId) || spaces[0] || null,
    [spaces, selectedSpaceId]
  );

  useEffect(() => {
    if (currentRoom && isRoomSettingsOpen) {
      setEditRoomName(currentRoom.name);
      setEditRoomTopic(currentRoom.topic || '');
      setEditRoomCategory(currentRoom.category || 'Text Channels');
      setEditRoomMinPl(String(currentRoom.minSendPowerLevel || 0));
      setEditRoomAvatarUrl(currentRoom.avatarUrl || '');
      setEditRoomBannerUrl(currentRoom.bannerUrl || '');
      setEditRoomBannerGradient(currentRoom.bannerGradient || '');
      setConfirmDeleteRoom(false);
    }
  }, [currentRoom, isRoomSettingsOpen]);

  useEffect(() => {
    if (currentSpace && isSpaceSettingsOpen) {
      setEditSpaceName(currentSpace.name);
      setEditSpaceTopic(currentSpace.topic || '');
      setEditSpaceAvatarText(currentSpace.avatarText || '');
      setEditSpaceAvatarUrl(currentSpace.avatarUrl || '');
      setEditSpaceBannerUrl(currentSpace.bannerUrl || '');
      setEditSpaceBannerGradient(currentSpace.bannerGradient || '');
      setConfirmDeleteSpace(false);
    }
  }, [currentSpace, isSpaceSettingsOpen]);

  useEffect(() => {
    if (verifyingUser && currentUser) {
      computeSasEmojis(currentUser.fingerprint, verifyingUser.fingerprint).then(setSasEmojis);
    }
  }, [verifyingUser, currentUser]);

  // Global Cmd/Ctrl+K and Escape shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsQuickSwitcherOpen(true);
        return;
      }
      if (e.key === 'Escape') {
        setInspectedEvent(null);
        setForwardingEvent(null);
        setVerifyingUser(null);
        setIsSessionSecurityOpen(false);
        setIsCreateRoomOpen(false);
        setIsCreateSpaceOpen(false);
        setIsRoomSettingsOpen(false);
        setIsSpaceSettingsOpen(false);
        setIsAccountSwitcherOpen(false);
        setIsQuickSwitcherOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    setInspectedEvent,
    setForwardingEvent,
    setVerifyingUser,
    setIsSessionSecurityOpen,
    setIsCreateRoomOpen,
    setIsCreateSpaceOpen,
    setIsRoomSettingsOpen,
    setIsSpaceSettingsOpen,
    setIsAccountSwitcherOpen,
    setIsQuickSwitcherOpen,
  ]);

  const copyValue = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedField(key);
    setTimeout(() => setCopiedField((cur) => (cur === key ? null : cur)), 1600);
  };

  const availableCategories = useMemo(
    () => getAvailableRoomCategories(rooms, currentSpace, customCategoryList),
    [rooms, currentSpace, customCategoryList]
  );

  const quickSwitcherResults = useMemo(
    () => filterQuickSwitcherTargets(rooms, spaces, quickSwitchQuery),
    [rooms, spaces, quickSwitchQuery]
  );

  const handleAddCustomCategory = async () => {
    const trimmed = customCategoryDraft.trim();
    if (!trimmed) return;
    setCustomCategoryList((prev) => Array.from(new Set([...prev, trimmed])));
    setNewRoomCategory(trimmed);
    setCustomCategoryDraft('');
    setIsAddingCustomCategory(false);
    if (currentSpace) {
      await reorderRoomsAndCategories({
        spaceId: currentSpace.spaceId,
        customCategories: [trimmed],
      });
    }
  };

  const handleCreateRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) {
      setNewRoomError('Please enter a channel or group name.');
      return;
    }
    setNewRoomError('');
    const resolvedCategory = customCategoryDraft.trim() || newRoomCategory;
    await createRoom({
      name: newRoomName.trim(),
      topic: newRoomTopic.trim(),
      category: resolvedCategory,
      spaceId: currentSpace?.spaceId,
      joinRule: newRoomJoinRule,
      sortOrder: Math.max(1, Number(newRoomLevel) || 1),
      avatarUrl: newRoomAvatarUrl || undefined,
      bannerUrl: newRoomBannerUrl || undefined,
    });
    setNewRoomName('');
    setNewRoomTopic('');
    setNewRoomAvatarUrl('');
    setNewRoomBannerUrl('');
    setCustomCategoryDraft('');
    setIsAddingCustomCategory(false);
    setIsCreateRoomOpen(false);
  };

  const handleCreateSpaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSpaceName.trim()) {
      setNewSpaceError('Please enter a server name.');
      return;
    }
    setNewSpaceError('');
    await createSpace({
      name: newSpaceName.trim(),
      topic: newSpaceTopic.trim(),
      avatarText: newSpaceAvatarText.trim() || newSpaceName.trim().slice(0, 2).toUpperCase(),
      avatarUrl: newSpaceAvatarUrl || undefined,
      bannerUrl: newSpaceBannerUrl || undefined,
    });
    setNewSpaceName('');
    setNewSpaceTopic('');
    setNewSpaceAvatarText('');
    setNewSpaceAvatarUrl('');
    setNewSpaceBannerUrl('');
    setIsCreateSpaceOpen(false);
  };

  const handleSaveRoomSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentRoom) return;
    await updateRoomSettings(currentRoom.roomId, {
      name: editRoomName.trim() || currentRoom.name,
      topic: editRoomTopic.trim(),
      category: editRoomCategory.trim() || 'Text Channels',
      minSendPowerLevel: Number(editRoomMinPl) || 0,
      avatarUrl: editRoomAvatarUrl.trim() || '',
      bannerUrl: editRoomBannerUrl.trim() || '',
      bannerGradient: editRoomBannerGradient,
    });
    setIsRoomSettingsOpen(false);
  };

  const handleSaveSpaceSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSpace) return;
    await updateSpaceSettings(currentSpace.spaceId, {
      name: editSpaceName.trim() || currentSpace.name,
      topic: editSpaceTopic.trim(),
      avatarText: editSpaceAvatarText.trim().slice(0, 2).toUpperCase() || currentSpace.avatarText,
      avatarUrl: editSpaceAvatarUrl.trim() || '',
      bannerUrl: editSpaceBannerUrl.trim() || '',
      bannerGradient: editSpaceBannerGradient,
    });
    setIsSpaceSettingsOpen(false);
  };

  const handleQuickAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccError('');
    if (!accUsername.trim()) {
      setAccError('Please enter a username.');
      return;
    }
    if (!accPassword || (accMode === 'register' && accPassword.length < 10)) {
      setAccError(accMode === 'register' ? 'Use at least 10 characters.' : 'Enter your password.');
      return;
    }
    setAccBusy(true);
    try {
      if (accMode === 'register') {
        await registerAccount({
          username: accUsername.trim(),
          displayName: accDisplayName.trim() || accUsername.trim(),
          password: accPassword,
          registrationKey: accRegKey.trim() || undefined,
        });
      } else {
        await loginAccount({
          username: accUsername.trim(),
          password: accPassword,
        });
      }
      setAccUsername('');
      setAccDisplayName('');
      setAccPassword('');
      setAccRegKey('');
      setIsAccountSwitcherOpen(false);
    } catch (err) {
      setAccError(err instanceof Error ? err.message : 'Account action failed.');
    } finally {
      setAccBusy(false);
    }
  };

  return (
    <>
      {/* 1. Message Source / Cryptographic Payload Inspector */}
      {inspectedEvent && (
        <div
          className="tg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Message Source Inspector"
          data-testid="tg-modal-inspector"
          onClick={() => setInspectedEvent(null)}
        >
          <div className="tg-modal-card" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className="tg-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '50%',
                    backgroundColor: 'var(--tg-accent-soft)',
                    color: 'var(--tg-accent)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Lock size={17} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '16px', fontWeight: 700 }}>Message Source</div>
                  <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                    Wire encryption payload and decrypted plaintext
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="tg-icon-btn"
                aria-label="Close Inspector"
                onClick={() => setInspectedEvent(null)}
              >
                <X size={19} />
              </button>
            </div>

            <div className="tg-modal-body">
              <div className="tg-surface-card">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    marginBottom: 4,
                  }}
                >
                  <div className="tg-field-label" style={{ marginBottom: 0 }}>
                    Decrypted Message
                  </div>
                  <span
                    style={{
                      fontSize: '11.5px',
                      fontWeight: 600,
                      color:
                        decryptedMap[inspectedEvent.eventId]?.pqVerified ||
                        inspectedEvent.encryptedPayload.pqSignatureB64
                          ? '#31B545'
                          : 'var(--tg-text-muted)',
                    }}
                  >
                    {inspectedEvent.encryptedPayload.algorithm === 'tizi.pq.hybrid.v2'
                      ? decryptedMap[inspectedEvent.eventId]?.pqVerified ||
                        inspectedEvent.encryptedPayload.pqSignatureB64
                        ? 'ML-KEM-1024 · ML-DSA-87 Verified'
                        : 'ML-KEM-1024 + AES-256-GCM'
                      : 'AES-256-GCM Legacy Envelope'}
                  </span>
                </div>
                <div className="tg-selectable" style={{ fontSize: '14px', lineHeight: 1.45 }}>
                  {decryptedMap[inspectedEvent.eventId]?.plaintext ||
                    inspectedEvent.plaintextFallback ||
                    'Media or system event'}
                </div>
              </div>

              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 6,
                  }}
                >
                  <span className="tg-field-label" style={{ marginBottom: 0 }}>
                    Raw Wire Event
                  </span>
                  <button
                    type="button"
                    className="tg-btn tg-btn-ghost"
                    style={{ height: 28, padding: '0 10px', fontSize: '12px' }}
                    onClick={() =>
                      copyValue(
                        'raw-event',
                        JSON.stringify(
                          {
                            event_id: inspectedEvent.eventId,
                            room_id: inspectedEvent.roomId,
                            sender: inspectedEvent.senderId,
                            type: inspectedEvent.type,
                            content: inspectedEvent.encryptedPayload,
                          },
                          null,
                          2
                        )
                      )
                    }
                  >
                    {copiedField === 'raw-event' ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedField === 'raw-event' ? 'Copied' : 'Copy JSON'}</span>
                  </button>
                </div>
                <pre
                  className="tg-selectable"
                  style={{
                    margin: 0,
                    padding: '12px 14px',
                    borderRadius: '10px',
                    backgroundColor: 'var(--tg-bg-secondary)',
                    border: '1px solid var(--tg-border)',
                    color: 'var(--tg-text-secondary)',
                    fontFamily: 'var(--tizi-font-mono)',
                    fontSize: '12px',
                    lineHeight: 1.5,
                    overflowX: 'auto',
                    maxHeight: 240,
                  }}
                >
                  {JSON.stringify(
                    {
                      event_id: inspectedEvent.eventId,
                      room_id: inspectedEvent.roomId,
                      sender: inspectedEvent.senderId,
                      type: inspectedEvent.type,
                      content: inspectedEvent.encryptedPayload,
                    },
                    null,
                    2
                  )}
                </pre>
              </div>
            </div>

            <div className="tg-modal-footer">
              <button
                type="button"
                className="tg-btn tg-btn-primary"
                onClick={() => setInspectedEvent(null)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Device Verification (7-Emoji SAS) */}
      {verifyingUser && (
        <div
          className="tg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Device Verification"
          data-testid="tg-modal-verify"
          onClick={() => setVerifyingUser(null)}
        >
          <div className="tg-modal-card" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
            <div className="tg-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '50%',
                    backgroundColor: 'rgba(49, 181, 69, 0.14)',
                    color: '#31B545',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <ShieldCheck size={18} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '16px', fontWeight: 700 }}>Device Verification</div>
                  <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                    Short Authentication String (SAS)
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="tg-icon-btn"
                aria-label="Close Verification"
                onClick={() => setVerifyingUser(null)}
              >
                <X size={19} />
              </button>
            </div>

            <div className="tg-modal-body">
              <div
                className="tg-surface-card"
                style={{ flexDirection: 'row', alignItems: 'center', gap: '12px' }}
              >
                <TelegramAvatar
                  name={verifyingUser.displayName}
                  seed={verifyingUser.userId}
                  avatarUrl={verifyingUser.avatarUrl}
                  avatarColor={verifyingUser.avatarColor}
                  size={44}
                  online={verifyingUser.presence !== 'offline'}
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '15px', fontWeight: 700 }}>
                    {verifyingUser.displayName}
                  </div>
                  <div style={{ fontSize: '12.5px', color: 'var(--tg-text-muted)' }}>
                    @{verifyingUser.username} · Device {verifyingUser.deviceId} ·{' '}
                    <span style={{ color: verifyingUser.verified ? '#31B545' : '#F59E0B', fontWeight: 600 }}>
                      {verifyingUser.verified ? 'Verified' : 'Unverified'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="tg-surface-card">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  <span className="tg-field-label" style={{ marginBottom: 0 }}>
                    Key Fingerprint
                  </span>
                  <button
                    type="button"
                    className="tg-btn tg-btn-ghost"
                    style={{ height: 26, padding: '0 8px', fontSize: '12px' }}
                    onClick={() => copyValue('sas-fp', verifyingUser.fingerprint)}
                  >
                    {copiedField === 'sas-fp' ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copiedField === 'sas-fp' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <div
                  className="tg-selectable"
                  style={{
                    fontFamily: 'var(--tizi-font-mono)',
                    fontSize: '12.5px',
                    color: 'var(--tg-text-secondary)',
                    wordBreak: 'break-all',
                  }}
                >
                  {verifyingUser.fingerprint}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '13px', color: 'var(--tg-text-muted)', marginBottom: 8 }}>
                  Compare these 7 emojis on both devices to confirm key ownership:
                </div>
                <div
                  className="tg-surface-card"
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '14px',
                  }}
                >
                  {sasEmojis.map((item, idx) => (
                    <div
                      key={`${item.name}-${idx}`}
                      style={{
                        minWidth: 54,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <span style={{ fontSize: '26px', lineHeight: 1 }}>{item.emoji}</span>
                      <span style={{ fontSize: '11.5px', color: 'var(--tg-text-muted)' }}>
                        {item.name}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="tg-modal-footer">
              <button
                type="button"
                className="tg-btn tg-btn-ghost"
                onClick={() => setVerifyingUser(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="tg-btn tg-btn-success"
                onClick={async () => {
                  await verifyUserDevice(verifyingUser.userId);
                  setVerifyingUser({ ...verifyingUser, verified: true });
                }}
              >
                <ShieldCheck size={16} />
                <span>{verifyingUser.verified ? 'Verified' : 'They Match · Verify'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. E2EE Keys & Active Sessions Modal */}
      {isSessionSecurityOpen && (
        <div
          className="tg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Encryption and Sessions"
          data-testid="tg-modal-security"
          onClick={() => setIsSessionSecurityOpen(false)}
        >
          <div className="tg-modal-card" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
            <div className="tg-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '50%',
                    backgroundColor: 'var(--tg-accent-soft)',
                    color: 'var(--tg-accent)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <KeyRound size={17} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '16px', fontWeight: 700 }}>Device keys &amp; sessions</div>
                  <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                    ML-KEM-1024 + ECDH P-384 · ML-DSA-87 &amp; chat ratchet
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="tg-icon-btn"
                aria-label="Close Security"
                onClick={() => setIsSessionSecurityOpen(false)}
              >
                <X size={19} />
              </button>
            </div>

            <div className="tg-modal-body">
              <div className="tg-surface-card" role="note" style={{ fontSize: 13, lineHeight: 1.6 }}>
                <strong>End-to-end encrypted</strong>
                <span>
                  Message content is encrypted on this device with a post-quantum hybrid scheme. The
                  server stores ciphertext and metadata.
                </span>
              </div>
              {currentRoom && (
                <div className="tg-surface-card">
                  <div style={{ fontSize: '14px', fontWeight: 700 }}>
                    Active Chat ({currentRoom.isDirect ? currentRoom.name : `#${currentRoom.name}`})
                  </div>
                  <div
                    style={{
                      fontSize: '12.5px',
                      color: 'var(--tg-text-secondary)',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    Ratchet Key Index: <strong>#{currentRoom.ratchetGeneration}</strong>
                  </div>
                  <div
                    className="tg-selectable"
                    style={{
                      fontSize: '12px',
                      fontFamily: 'var(--tizi-font-mono)',
                      color: 'var(--tg-text-muted)',
                      wordBreak: 'break-all',
                    }}
                  >
                    Session: {currentRoom.sessionId}
                  </div>
                </div>
              )}

              {currentUser && (
                <div className="tg-surface-card">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}
                  >
                    <span style={{ fontSize: '14px', fontWeight: 700 }}>
                      Device Key ({deviceKeyBundle?.deviceId || currentUser.deviceId})
                    </span>
                    <button
                      type="button"
                      className="tg-btn tg-btn-ghost"
                      style={{ height: 26, padding: '0 8px', fontSize: '12px' }}
                      onClick={() =>
                        copyValue(
                          'device-fp',
                          deviceKeyBundle?.fingerprint || currentUser.fingerprint
                        )
                      }
                    >
                      {copiedField === 'device-fp' ? <Check size={12} /> : <Copy size={12} />}
                      <span>{copiedField === 'device-fp' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                    ML-KEM-1024 + P-384 · ML-DSA-87 · Non-extractable IndexedDB Vault
                  </div>
                  <div
                    className="tg-selectable"
                    style={{
                      fontSize: '12px',
                      fontFamily: 'var(--tizi-font-mono)',
                      color: 'var(--tg-text-secondary)',
                      wordBreak: 'break-all',
                    }}
                  >
                    {deviceKeyBundle?.fingerprint || currentUser.fingerprint}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="tg-btn"
                  style={{ flex: 1 }}
                  onClick={() => rotateRoomRatchet(currentRoom?.roomId)}
                >
                  <RefreshCw size={15} style={{ color: '#F59E0B' }} />
                  <span>Rotate Chat Key</span>
                </button>
                <button
                  type="button"
                  className="tg-btn"
                  style={{ flex: 1 }}
                  onClick={() => rotateDeviceEcdhKeys()}
                >
                  <KeyRound size={15} style={{ color: 'var(--tg-accent)' }} />
                  <span>Rotate Device Keypair</span>
                </button>
              </div>
            </div>

            <div className="tg-modal-footer">
              <button
                type="button"
                className="tg-btn tg-btn-primary"
                onClick={() => setIsSessionSecurityOpen(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. New Group / Channel Modal */}
      {isCreateRoomOpen && (
        <div
          className="tg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="New Group or Channel"
          data-testid="tg-modal-create-room"
          onClick={() => setIsCreateRoomOpen(false)}
        >
          <form
            className="tg-modal-card"
            onSubmit={handleCreateRoomSubmit}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="tg-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: '50%',
                    backgroundColor: 'var(--tg-accent)',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Hash size={18} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '16px', fontWeight: 700 }}>New Group / Channel</div>
                  <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                    in {currentSpace?.name || 'Workspace'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="tg-icon-btn"
                aria-label="Close Create Channel"
                onClick={() => setIsCreateRoomOpen(false)}
              >
                <X size={19} />
              </button>
            </div>

            <div className="tg-modal-body">
              <div>
                <label className="tg-field-label" htmlFor="tg-new-room-name">
                  Channel Name
                </label>
                <input
                  id="tg-new-room-name"
                  type="text"
                  autoFocus
                  className="tg-input"
                  value={newRoomName}
                  onChange={(e) => {
                    setNewRoomName(e.target.value);
                    if (newRoomError) setNewRoomError('');
                  }}
                  placeholder="e.g. announcements"
                />
                {newRoomError && (
                  <div style={{ fontSize: '12.5px', color: '#EF5350', marginTop: 6 }}>
                    {newRoomError}
                  </div>
                )}
              </div>

              <div>
                <label className="tg-field-label" htmlFor="tg-new-room-topic">
                  Description (Optional)
                </label>
                <input
                  id="tg-new-room-topic"
                  type="text"
                  className="tg-input"
                  value={newRoomTopic}
                  onChange={(e) => setNewRoomTopic(e.target.value)}
                  placeholder="What is this group about?"
                />
              </div>

              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 6,
                  }}
                >
                  <span className="tg-field-label" style={{ marginBottom: 0 }}>
                    Category
                  </span>
                  <button
                    type="button"
                    data-testid="add-custom-category-btn"
                    onClick={() => setIsAddingCustomCategory((v) => !v)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--tg-accent)',
                      fontSize: '12px',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      cursor: 'pointer',
                    }}
                  >
                    <Plus size={14} />
                    <span>New Category</span>
                  </button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {availableCategories.map((cat) => {
                    const active = newRoomCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setNewRoomCategory(cat)}
                        style={{
                          height: 32,
                          padding: '0 12px',
                          borderRadius: '8px',
                          border: active
                            ? '1px solid var(--tg-accent)'
                            : '1px solid var(--tg-border)',
                          backgroundColor: active ? 'var(--tg-accent)' : 'var(--tg-bg-input)',
                          color: active ? '#FFFFFF' : 'var(--tg-text-primary)',
                          fontSize: '12.5px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
                {isAddingCustomCategory && (
                  <div style={{ display: 'flex', gap: '6px', marginTop: 8 }}>
                    <input
                      type="text"
                      className="tg-input"
                      style={{ height: 36 }}
                      value={customCategoryDraft}
                      onChange={(e) => setCustomCategoryDraft(e.target.value)}
                      placeholder="Custom category name..."
                      aria-label="Custom Category Name"
                    />
                    <button
                      type="button"
                      className="tg-btn tg-btn-primary"
                      style={{ height: 36 }}
                      onClick={handleAddCustomCategory}
                    >
                      Add
                    </button>
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '105px 1fr', gap: '10px' }}>
                <div>
                  <label className="tg-field-label" htmlFor="tg-new-room-level">
                    Sort Order
                  </label>
                  <input
                    id="tg-new-room-level"
                    type="number"
                    min={1}
                    className="tg-input"
                    value={newRoomLevel}
                    onChange={(e) => setNewRoomLevel(e.target.value)}
                  />
                </div>
                <div>
                  <span className="tg-field-label">Access Rule</span>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                    {(
                      [
                        { id: 'public', label: 'Members' },
                        { id: 'restricted', label: 'Approval' },
                        { id: 'invite', label: 'Private' },
                      ] as const
                    ).map((rule) => {
                      const active = newRoomJoinRule === rule.id;
                      return (
                        <button
                          key={rule.id}
                          type="button"
                          onClick={() => setNewRoomJoinRule(rule.id)}
                          style={{
                            height: 42,
                            borderRadius: '10px',
                            border: active
                              ? '1.5px solid var(--tg-accent)'
                              : '1px solid var(--tg-border)',
                            backgroundColor: active
                              ? 'var(--tg-accent-soft)'
                              : 'var(--tg-bg-input)',
                            color: active ? 'var(--tg-accent)' : 'var(--tg-text-secondary)',
                            fontSize: '12.5px',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          {rule.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div>
                <span className="tg-field-label">Icon &amp; Banner (Optional)</span>
                <input
                  ref={createRoomIconRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setNewRoomAvatarUrl(await fileToDataUrl(f));
                    e.target.value = '';
                  }}
                />
                <input
                  ref={createRoomBannerRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setNewRoomBannerUrl(await fileToDataUrl(f));
                    e.target.value = '';
                  }}
                />
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="tg-btn"
                    onClick={() => createRoomIconRef.current?.click()}
                  >
                    <ImageIcon size={15} />
                    <span>{newRoomAvatarUrl ? 'Change Icon' : 'Upload Icon'}</span>
                  </button>
                  <button
                    type="button"
                    className="tg-btn"
                    onClick={() => createRoomBannerRef.current?.click()}
                  >
                    <ImageIcon size={15} />
                    <span>{newRoomBannerUrl ? 'Change Banner' : 'Upload Banner'}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="tg-modal-footer">
              <button
                type="button"
                className="tg-btn tg-btn-ghost"
                onClick={() => setIsCreateRoomOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="tg-btn tg-btn-primary">
                Create Channel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 5. Create Server Folder Modal */}
      {isCreateSpaceOpen && (
        <div
          className="tg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="New Server Folder"
          data-testid="tg-modal-create-space"
          onClick={() => setIsCreateSpaceOpen(false)}
        >
          <form
            className="tg-modal-card"
            onSubmit={handleCreateSpaceSubmit}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="tg-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: '50%',
                    backgroundColor: 'var(--tg-accent)',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <FolderPlus size={18} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '16px', fontWeight: 700 }}>New Server Folder</div>
                  <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                    Organize channels into a folder tab
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="tg-icon-btn"
                aria-label="Close Create Space"
                onClick={() => setIsCreateSpaceOpen(false)}
              >
                <X size={19} />
              </button>
            </div>

            <div className="tg-modal-body">
              {/* Live Folder Header Preview */}
              <div
                style={{
                  height: 76,
                  borderRadius: '12px',
                  background: newSpaceBannerUrl
                    ? `url(${newSpaceBannerUrl}) center/cover no-repeat`
                    : 'linear-gradient(135deg, var(--tg-accent) 0%, #242F3D 100%)',
                  border: '1px solid var(--tg-border)',
                  display: 'flex',
                  alignItems: 'center',
                  padding: '0 14px',
                  gap: '12px',
                }}
              >
                <TelegramAvatar
                  name={newSpaceName.trim() || 'Server'}
                  seed={newSpaceName.trim() || 'new-server'}
                  avatarUrl={newSpaceAvatarUrl || undefined}
                  size={44}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '15px', fontWeight: 700, color: '#FFFFFF' }}>
                    {newSpaceName.trim() || 'New Server Workspace'}
                  </div>
                  <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.82)' }}>
                    {newSpaceTopic.trim() || 'Encrypted folder workspace'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: '10px' }}>
                <div>
                  <label className="tg-field-label" htmlFor="tg-new-space-name">
                    Server Name
                  </label>
                  <input
                    id="tg-new-space-name"
                    type="text"
                    autoFocus
                    className="tg-input"
                    value={newSpaceName}
                    onChange={(e) => {
                      setNewSpaceName(e.target.value);
                      if (newSpaceError) setNewSpaceError('');
                    }}
                    placeholder="e.g. Design Team"
                  />
                </div>
                <div>
                  <label className="tg-field-label" htmlFor="tg-new-space-initials">
                    Initials
                  </label>
                  <input
                    id="tg-new-space-initials"
                    type="text"
                    maxLength={2}
                    className="tg-input"
                    value={newSpaceAvatarText}
                    onChange={(e) => setNewSpaceAvatarText(e.target.value)}
                    placeholder="DT"
                  />
                </div>
              </div>
              {newSpaceError && (
                <div style={{ fontSize: '12.5px', color: '#EF5350' }}>{newSpaceError}</div>
              )}

              <div>
                <label className="tg-field-label" htmlFor="tg-new-space-topic">
                  Description (Optional)
                </label>
                <input
                  id="tg-new-space-topic"
                  type="text"
                  className="tg-input"
                  value={newSpaceTopic}
                  onChange={(e) => setNewSpaceTopic(e.target.value)}
                  placeholder="Describe this server folder..."
                />
              </div>

              <div>
                <span className="tg-field-label">Server Icon &amp; Banner</span>
                <input
                  ref={createSpaceIconRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setNewSpaceAvatarUrl(await fileToDataUrl(f));
                    e.target.value = '';
                  }}
                />
                <input
                  ref={createSpaceBannerRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setNewSpaceBannerUrl(await fileToDataUrl(f));
                    e.target.value = '';
                  }}
                />
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="tg-btn"
                    onClick={() => createSpaceIconRef.current?.click()}
                  >
                    <ImageIcon size={15} />
                    <span>{newSpaceAvatarUrl ? 'Change Icon' : 'Upload Icon'}</span>
                  </button>
                  <button
                    type="button"
                    className="tg-btn"
                    onClick={() => createSpaceBannerRef.current?.click()}
                  >
                    <ImageIcon size={15} />
                    <span>{newSpaceBannerUrl ? 'Change Banner' : 'Upload Banner'}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="tg-modal-footer">
              <button
                type="button"
                className="tg-btn tg-btn-ghost"
                onClick={() => setIsCreateSpaceOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="tg-btn tg-btn-primary">
                Create Server
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 6. Channel Settings Modal */}
      {isRoomSettingsOpen && currentRoom && (
        <div
          className="tg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Channel Settings"
          data-testid="tg-modal-room-settings"
          onClick={() => setIsRoomSettingsOpen(false)}
        >
          <form
            className="tg-modal-card"
            onSubmit={handleSaveRoomSettings}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="tg-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <TelegramAvatar
                  name={editRoomName || currentRoom.name}
                  seed={currentRoom.roomId}
                  avatarUrl={editRoomAvatarUrl || undefined}
                  size={38}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '16px', fontWeight: 700 }}>Channel Settings</div>
                  <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                    {currentRoom.isDirect ? currentRoom.name : `#${currentRoom.name}`} ·{' '}
                    {currentRoom.category}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="tg-icon-btn"
                aria-label="Close Room Settings"
                onClick={() => setIsRoomSettingsOpen(false)}
              >
                <X size={19} />
              </button>
            </div>

            <div className="tg-modal-body">
              <div>
                <label className="tg-field-label" htmlFor="tg-edit-room-name">
                  Channel Name
                </label>
                <input
                  id="tg-edit-room-name"
                  type="text"
                  className="tg-input"
                  value={editRoomName}
                  onChange={(e) => setEditRoomName(e.target.value)}
                />
              </div>

              <div>
                <label className="tg-field-label" htmlFor="tg-edit-room-topic">
                  Description / Topic
                </label>
                <input
                  id="tg-edit-room-topic"
                  type="text"
                  className="tg-input"
                  value={editRoomTopic}
                  onChange={(e) => setEditRoomTopic(e.target.value)}
                />
              </div>

              <div>
                <span className="tg-field-label">Who Can Send Messages</span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                  {[
                    { pl: '0', label: 'Everyone' },
                    { pl: '50', label: 'Admins' },
                    { pl: '100', label: 'Owner Only' },
                  ].map((opt) => {
                    const active = editRoomMinPl === opt.pl;
                    return (
                      <button
                        key={opt.pl}
                        type="button"
                        onClick={() => setEditRoomMinPl(opt.pl)}
                        style={{
                          height: 36,
                          borderRadius: '9px',
                          border: active
                            ? '1.5px solid var(--tg-accent)'
                            : '1px solid var(--tg-border)',
                          backgroundColor: active ? 'var(--tg-accent)' : 'var(--tg-bg-input)',
                          color: active ? '#FFFFFF' : 'var(--tg-text-primary)',
                          fontSize: '12.5px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="tg-field-label">Icon &amp; Banner</span>
                <input
                  ref={editRoomIconRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setEditRoomAvatarUrl(await fileToDataUrl(f));
                    e.target.value = '';
                  }}
                />
                <input
                  ref={editRoomBannerRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setEditRoomBannerUrl(await fileToDataUrl(f));
                    e.target.value = '';
                  }}
                />
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="tg-btn"
                    onClick={() => editRoomIconRef.current?.click()}
                  >
                    <ImageIcon size={15} />
                    <span>Upload Icon</span>
                  </button>
                  {editRoomAvatarUrl && (
                    <button
                      type="button"
                      className="tg-btn tg-btn-danger"
                      onClick={() => setEditRoomAvatarUrl('')}
                    >
                      Remove Icon
                    </button>
                  )}
                  <button
                    type="button"
                    className="tg-btn"
                    onClick={() => editRoomBannerRef.current?.click()}
                  >
                    <ImageIcon size={15} />
                    <span>Upload Banner</span>
                  </button>
                  {(editRoomBannerUrl || editRoomBannerGradient) && (
                    <button
                      type="button"
                      className="tg-btn tg-btn-danger"
                      onClick={() => {
                        setEditRoomBannerUrl('');
                        setEditRoomBannerGradient('');
                      }}
                    >
                      Clear Banner
                    </button>
                  )}
                </div>
              </div>

              <div>
                <span className="tg-field-label">Banner Gradient</span>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {BANNER_PRESETS.map((preset) => {
                    const active = editRoomBannerGradient === preset.css;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setEditRoomBannerGradient(preset.css)}
                        style={{
                          height: 32,
                          padding: '0 11px',
                          borderRadius: '8px',
                          border: active
                            ? '1.5px solid var(--tg-accent)'
                            : '1px solid var(--tg-border)',
                          backgroundColor: active
                            ? 'var(--tg-accent-soft)'
                            : 'var(--tg-bg-input)',
                          color: active ? 'var(--tg-accent)' : 'var(--tg-text-primary)',
                          fontSize: '12px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="tg-modal-footer" style={{ justifyContent: 'space-between' }}>
              {confirmDeleteRoom ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    type="button"
                    className="tg-btn tg-btn-danger"
                    onClick={() => {
                      deleteRoomById(currentRoom.roomId);
                      setIsRoomSettingsOpen(false);
                    }}
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    className="tg-btn tg-btn-ghost"
                    onClick={() => setConfirmDeleteRoom(false)}
                  >
                    Keep
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="tg-btn tg-btn-danger"
                  onClick={() => setConfirmDeleteRoom(true)}
                >
                  <Trash2 size={15} />
                  <span>Delete Channel</span>
                </button>
              )}
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="tg-btn tg-btn-ghost"
                  onClick={() => setIsRoomSettingsOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="tg-btn tg-btn-primary">
                  Save
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* 7. Server / Folder Settings Modal */}
      {isSpaceSettingsOpen && currentSpace && (
        <div
          className="tg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Server Settings"
          data-testid="tg-modal-space-settings"
          onClick={() => setIsSpaceSettingsOpen(false)}
        >
          <form
            className="tg-modal-card"
            onSubmit={handleSaveSpaceSettings}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="tg-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <TelegramAvatar
                  name={editSpaceName || currentSpace.name}
                  seed={currentSpace.spaceId}
                  avatarUrl={editSpaceAvatarUrl || undefined}
                  size={38}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '16px', fontWeight: 700 }}>Server Settings</div>
                  <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                    {currentSpace.name}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="tg-icon-btn"
                aria-label="Close Space Settings"
                onClick={() => setIsSpaceSettingsOpen(false)}
              >
                <X size={19} />
              </button>
            </div>

            <div className="tg-modal-body">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 100px', gap: '10px' }}>
                <div>
                  <label className="tg-field-label" htmlFor="tg-edit-space-name">
                    Server Name
                  </label>
                  <input
                    id="tg-edit-space-name"
                    type="text"
                    className="tg-input"
                    value={editSpaceName}
                    onChange={(e) => setEditSpaceName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="tg-field-label" htmlFor="tg-edit-space-initials">
                    Initials
                  </label>
                  <input
                    id="tg-edit-space-initials"
                    type="text"
                    maxLength={2}
                    className="tg-input"
                    value={editSpaceAvatarText}
                    onChange={(e) => setEditSpaceAvatarText(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="tg-field-label" htmlFor="tg-edit-space-topic">
                  Server Topic
                </label>
                <input
                  id="tg-edit-space-topic"
                  type="text"
                  className="tg-input"
                  value={editSpaceTopic}
                  onChange={(e) => setEditSpaceTopic(e.target.value)}
                />
              </div>

              <div>
                <span className="tg-field-label">Icon &amp; Banner</span>
                <input
                  ref={editSpaceIconRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setEditSpaceAvatarUrl(await fileToDataUrl(f));
                    e.target.value = '';
                  }}
                />
                <input
                  ref={editSpaceBannerRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setEditSpaceBannerUrl(await fileToDataUrl(f));
                    e.target.value = '';
                  }}
                />
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="tg-btn"
                    onClick={() => editSpaceIconRef.current?.click()}
                  >
                    <ImageIcon size={15} />
                    <span>Upload Icon</span>
                  </button>
                  {editSpaceAvatarUrl && (
                    <button
                      type="button"
                      className="tg-btn tg-btn-danger"
                      onClick={() => setEditSpaceAvatarUrl('')}
                    >
                      Remove Icon
                    </button>
                  )}
                  <button
                    type="button"
                    className="tg-btn"
                    onClick={() => editSpaceBannerRef.current?.click()}
                  >
                    <ImageIcon size={15} />
                    <span>Upload Banner</span>
                  </button>
                  {(editSpaceBannerUrl || editSpaceBannerGradient) && (
                    <button
                      type="button"
                      className="tg-btn tg-btn-danger"
                      onClick={() => {
                        setEditSpaceBannerUrl('');
                        setEditSpaceBannerGradient('');
                      }}
                    >
                      Clear Banner
                    </button>
                  )}
                </div>
              </div>

              <div>
                <span className="tg-field-label">Banner Gradient</span>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {BANNER_PRESETS.map((preset) => {
                    const active = editSpaceBannerGradient === preset.css;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setEditSpaceBannerGradient(preset.css)}
                        style={{
                          height: 32,
                          padding: '0 11px',
                          borderRadius: '8px',
                          border: active
                            ? '1.5px solid var(--tg-accent)'
                            : '1px solid var(--tg-border)',
                          backgroundColor: active
                            ? 'var(--tg-accent-soft)'
                            : 'var(--tg-bg-input)',
                          color: active ? 'var(--tg-accent)' : 'var(--tg-text-primary)',
                          fontSize: '12px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="tg-modal-footer" style={{ justifyContent: 'space-between' }}>
              {confirmDeleteSpace ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    type="button"
                    className="tg-btn tg-btn-danger"
                    onClick={() => {
                      deleteSpaceById(currentSpace.spaceId);
                      setIsSpaceSettingsOpen(false);
                    }}
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    className="tg-btn tg-btn-ghost"
                    onClick={() => setConfirmDeleteSpace(false)}
                  >
                    Keep
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="tg-btn tg-btn-danger"
                  onClick={() => setConfirmDeleteSpace(true)}
                >
                  <Trash2 size={15} />
                  <span>Delete Server</span>
                </button>
              )}
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="tg-btn tg-btn-ghost"
                  onClick={() => setIsSpaceSettingsOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="tg-btn tg-btn-primary">
                  Save
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* 8. Switch / Add Account Modal */}
      {isAccountSwitcherOpen && (
        <div
          className="tg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Switch Account"
          data-testid="tg-modal-account-switcher"
          onClick={() => setIsAccountSwitcherOpen(false)}
        >
          <div className="tg-modal-card" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="tg-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '50%',
                    backgroundColor: 'var(--tg-accent-soft)',
                    color: 'var(--tg-accent)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Users size={17} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '16px', fontWeight: 700 }}>Switch Account</div>
                  <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                    Manage saved sessions on this device
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="tg-icon-btn"
                aria-label="Close Account Switcher"
                onClick={() => setIsAccountSwitcherOpen(false)}
              >
                <X size={19} />
              </button>
            </div>

            <div className="tg-modal-body">
              {savedAccounts.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div
                    className="tg-field-label"
                    style={{ marginBottom: 2, fontVariantNumeric: 'tabular-nums' }}
                  >
                    Saved Accounts ({savedAccounts.length})
                  </div>
                  {savedAccounts.map((acc) => {
                    const isCurrent = currentUser?.userId === acc.userId;
                    return (
                      <div
                        key={acc.userId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          padding: '9px 11px',
                          borderRadius: '12px',
                          backgroundColor: isCurrent
                            ? 'var(--tg-accent-soft)'
                            : 'var(--tg-bg-secondary)',
                          border: isCurrent
                            ? '1px solid var(--tg-accent)'
                            : '1px solid var(--tg-border)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                          <TelegramAvatar
                            name={acc.displayName}
                            seed={acc.userId}
                            avatarColor={acc.avatarColor}
                            size={36}
                            online={isCurrent}
                          />
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: '14px',
                                fontWeight: 600,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {acc.displayName}
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                              @{acc.username}
                            </div>
                          </div>
                        </div>

                        {isCurrent ? (
                          <span style={{ fontSize: '12px', fontWeight: 700, color: '#31B545' }}>
                            Active
                          </span>
                        ) : (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <button
                              type="button"
                              className="tg-btn tg-btn-primary"
                              style={{ height: 30, padding: '0 12px', fontSize: '12.5px' }}
                              onClick={async () => {
                                setAccError('');
                                try {
                                  await switchAccount(acc.token || acc.userId);
                                  setIsAccountSwitcherOpen(false);
                                } catch (err) {
                                  setAccMode('login');
                                  setAccUsername(acc.username);
                                  setAccError(
                                    err instanceof Error
                                      ? err.message
                                      : 'Session expired. Enter password to sign in.'
                                  );
                                }
                              }}
                            >
                              Switch
                            </button>
                            <button
                              type="button"
                              className="tg-icon-btn"
                              style={{ width: 30, height: 30 }}
                              aria-label={`Remove ${acc.displayName}`}
                              onClick={() => removeSavedAccount(acc.userId)}
                            >
                              <X size={15} />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div style={{ height: 1, backgroundColor: 'var(--tg-border)' }} />

              <form
                onSubmit={handleQuickAccountSubmit}
                style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
              >
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '4px',
                    padding: '4px',
                    borderRadius: '10px',
                    backgroundColor: 'var(--tg-bg-secondary)',
                    border: '1px solid var(--tg-border)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAccMode('register');
                      setAccError('');
                    }}
                    style={{
                      height: 32,
                      borderRadius: '7px',
                      border: 'none',
                      backgroundColor: accMode === 'register' ? 'var(--tg-accent)' : 'transparent',
                      color: accMode === 'register' ? '#FFFFFF' : 'var(--tg-text-muted)',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    New Account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccMode('login');
                      setAccError('');
                    }}
                    style={{
                      height: 32,
                      borderRadius: '7px',
                      border: 'none',
                      backgroundColor: accMode === 'login' ? 'var(--tg-accent)' : 'transparent',
                      color: accMode === 'login' ? '#FFFFFF' : 'var(--tg-text-muted)',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Existing Account
                  </button>
                </div>

                <input
                  type="text"
                  className="tg-input"
                  value={accUsername}
                  onChange={(e) => setAccUsername(e.target.value)}
                  placeholder="Username"
                  aria-label="Account username"
                />
                {accMode === 'register' && (
                  <input
                    type="text"
                    className="tg-input"
                    value={accDisplayName}
                    onChange={(e) => setAccDisplayName(e.target.value)}
                    placeholder="Display Name (optional)"
                    aria-label="Account display name"
                  />
                )}
                <input
                  type="password"
                  className="tg-input"
                  value={accPassword}
                  onChange={(e) => setAccPassword(e.target.value)}
                  placeholder={accMode === 'register' ? 'Password (at least 10 characters)' : 'Password'}
                  aria-label="Account password"
                />
                {accMode === 'register' && securityPolicy?.requireRegistrationKey && (
                  <input
                    type="text"
                    className="tg-input"
                    style={{ fontFamily: 'var(--tizi-font-mono)' }}
                    value={accRegKey}
                    onChange={(e) => setAccRegKey(e.target.value)}
                    placeholder="Registration Key"
                    aria-label="Registration key"
                  />
                )}

                {accError && (
                  <div style={{ fontSize: '12.5px', color: '#EF5350' }}>{accError}</div>
                )}

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    marginTop: 4,
                  }}
                >
                  <button
                    type="button"
                    className="tg-btn tg-btn-danger"
                    onClick={async () => {
                      setIsAccountSwitcherOpen(false);
                      await logoutAccount();
                    }}
                  >
                    <LogOut size={15} />
                    <span>Log Out</span>
                  </button>
                  <button type="submit" disabled={accBusy} className="tg-btn tg-btn-primary">
                    <UserPlus size={15} />
                    <span>
                      {accBusy
                        ? 'Connecting...'
                        : accMode === 'register'
                        ? 'Create & Switch'
                        : 'Sign In & Switch'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* 9. Forward Message Modal */}
      {forwardingEvent && (
        <div
          className="tg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Forward Message"
          data-testid="tg-modal-forward"
          onClick={() => setForwardingEvent(null)}
        >
          <div className="tg-modal-card" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className="tg-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '50%',
                    backgroundColor: 'var(--tg-accent-soft)',
                    color: 'var(--tg-accent)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Forward size={17} />
                </div>
                <div style={{ fontSize: '16px', fontWeight: 700 }}>Forward to...</div>
              </div>
              <button
                type="button"
                className="tg-icon-btn"
                aria-label="Close Forward Modal"
                onClick={() => setForwardingEvent(null)}
              >
                <X size={19} />
              </button>
            </div>

            <div className="tg-modal-body">
              <div className="tg-surface-card" style={{ padding: '10px 12px' }}>
                <div
                  style={{
                    fontSize: '13px',
                    color: 'var(--tg-text-secondary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {decryptedMap[forwardingEvent.eventId]?.plaintext ||
                    forwardingEvent.plaintextFallback ||
                    'Attachment'}
                </div>
              </div>

              <div style={{ position: 'relative' }}>
                <Search
                  size={16}
                  style={{
                    position: 'absolute',
                    left: 12,
                    top: 13,
                    color: 'var(--tg-text-muted)',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  type="text"
                  autoFocus
                  className="tg-input"
                  style={{ paddingLeft: 36 }}
                  value={forwardFilter}
                  onChange={(e) => setForwardFilter(e.target.value)}
                  placeholder="Search destination chat..."
                  aria-label="Search forward destination"
                />
              </div>

              <div className="tg-scroll" style={{ maxHeight: 280, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {rooms
                  .filter(
                    (r) =>
                      !forwardFilter.trim() ||
                      r.name.toLowerCase().includes(forwardFilter.trim().toLowerCase())
                  )
                  .map((r) => (
                    <div
                      key={r.roomId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        padding: '8px 10px',
                        borderRadius: '10px',
                        backgroundColor: 'var(--tg-bg-secondary)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                        <TelegramAvatar
                          name={r.name}
                          seed={r.roomId}
                          avatarUrl={r.avatarUrl}
                          size={34}
                        />
                        <span
                          style={{
                            fontSize: '14px',
                            fontWeight: 600,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {r.isDirect ? r.name : `#${r.name}`}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="tg-btn tg-btn-primary"
                        style={{ height: 30, padding: '0 12px', fontSize: '12.5px' }}
                        onClick={() => {
                          forwardMessageToRoom(forwardingEvent, r.roomId);
                          setForwardFilter('');
                        }}
                      >
                        Send
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 10. Quick Switcher (Ctrl+K / Cmd+K) */}
      {isQuickSwitcherOpen && (
        <div
          className="tg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Quick Switcher"
          data-testid="tg-modal-quick-switcher"
          onClick={() => setIsQuickSwitcherOpen(false)}
        >
          <div className="tg-modal-card" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
            <div className="tg-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                <Search size={18} style={{ color: 'var(--tg-accent)', flexShrink: 0 }} />
                <input
                  type="text"
                  autoFocus
                  value={quickSwitchQuery}
                  onChange={(e) => setQuickSwitchQuery(e.target.value)}
                  placeholder="Jump to chat, DM, or server folder..."
                  aria-label="Quick Switcher Input"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    border: 'none',
                    outline: 'none',
                    background: 'transparent',
                    color: 'var(--tg-text-primary)',
                    fontSize: '15px',
                    fontFamily: 'inherit',
                  }}
                />
              </div>
              <button
                type="button"
                className="tg-icon-btn"
                aria-label="Close Quick Switcher"
                onClick={() => setIsQuickSwitcherOpen(false)}
              >
                <X size={19} />
              </button>
            </div>

            <div className="tg-modal-body" style={{ paddingTop: 10, maxHeight: 380 }}>
              {quickSwitcherResults.rooms.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div className="tg-field-label" style={{ marginBottom: 2 }}>
                    Chats &amp; Direct Messages
                  </div>
                  {quickSwitcherResults.rooms.map((r) => (
                    <button
                      key={r.roomId}
                      type="button"
                      className="tg-info-row"
                      style={{ padding: '8px 10px' }}
                      onClick={() => {
                        if (r.spaceId) setSelectedSpaceId(r.spaceId);
                        setSelectedRoomId(r.roomId);
                        setActiveTab(r.isDirect ? 'direct' : 'space');
                        setIsQuickSwitcherOpen(false);
                        setQuickSwitchQuery('');
                      }}
                    >
                      <TelegramAvatar
                        name={r.name}
                        seed={r.roomId}
                        avatarUrl={r.avatarUrl}
                        size={34}
                      />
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
                          {r.isDirect ? r.name : `#${r.name}`}
                        </div>
                        {r.topic && (
                          <div
                            style={{
                              fontSize: '12px',
                              color: 'var(--tg-text-muted)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {r.topic}
                          </div>
                        )}
                      </div>
                      <span style={{ fontSize: '12px', color: 'var(--tg-text-muted)', flexShrink: 0 }}>
                        {r.isDirect ? 'DM' : 'Channel'}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {quickSwitcherResults.spaces.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div className="tg-field-label" style={{ marginBottom: 2 }}>
                    Server Folders
                  </div>
                  {quickSwitcherResults.spaces.map((s) => (
                    <button
                      key={s.spaceId}
                      type="button"
                      className="tg-info-row"
                      style={{ padding: '8px 10px' }}
                      onClick={() => {
                        setSelectedSpaceId(s.spaceId);
                        const firstRoom = rooms.find((r) => r.spaceId === s.spaceId);
                        if (firstRoom) setSelectedRoomId(firstRoom.roomId);
                        setActiveTab('space');
                        setIsQuickSwitcherOpen(false);
                        setQuickSwitchQuery('');
                      }}
                    >
                      <div
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: '10px',
                          backgroundColor: 'var(--tg-accent-soft)',
                          color: 'var(--tg-accent)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: '13px',
                          flexShrink: 0,
                        }}
                      >
                        {s.avatarUrl ? (
                          <img
                            src={s.avatarUrl}
                            alt={s.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '10px' }}
                          />
                        ) : (
                          s.avatarText || nameInitials(s.name, 2)
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '14px', fontWeight: 600 }}>{s.name}</div>
                        {s.topic && (
                          <div style={{ fontSize: '12px', color: 'var(--tg-text-muted)' }}>
                            {s.topic}
                          </div>
                        )}
                      </div>
                      <Folder size={15} style={{ color: 'var(--tg-text-muted)', flexShrink: 0 }} />
                    </button>
                  ))}
                </div>
              )}

              {quickSwitcherResults.rooms.length === 0 && quickSwitcherResults.spaces.length === 0 && (
                <div
                  style={{
                    padding: '28px 16px',
                    textAlign: 'center',
                    color: 'var(--tg-text-muted)',
                    fontSize: '13.5px',
                  }}
                >
                  No chats or server folders match "{quickSwitchQuery}".
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
