import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AttachmentMetadata,
  BootstrapResponse,
  CallParticipantState,
  CustomContextMenuTarget,
  DatabaseDriverType,
  DatabaseMigrationReceipt,
  DatabaseStatusInfo,
  DeviceEcdhKeyBundle,
  DiscoverableRoomSummary,
  DiscoverableSpaceSummary,
  GifItem,
  JoinRequestItem,
  PaginatedEventsResponse,
  PollData,
  RolePermissions,
  RoomItem,
  ServerRole,
  ServerSecurityPolicy,
  SpaceItem,
  StickerItem,
  TimelineEvent,
  UserProfile,
  VerificationLog,
  WebRtcSignalPacket,
  WrappedRoomKeyEnvelope,
} from '../../shared/types';
import { computeEffectivePermissions, DEFAULT_SERVER_ROLES } from '../../shared/mediaCatalog';
import {
  DecryptedEventResult,
  PQ_SUITE_LABEL,
  encryptRoomEvent,
  generateDeviceEcdhKeyBundle,
  generateRandomRoomSecret,
  parseSlashCommand,
  unwrapRoomKeyFromSender,
  wrapRoomKeyForRecipient,
} from '../../crypto/e2ee';
import {
  decryptRoomEventWithCandidates,
  getCandidateRoomSecrets,
  makeRoomKeyPrimary,
  makeWrappedEnvelopeDedupTag,
  recordRoomSecretInMap,
} from '../../crypto/roomKeyring';
import {
  clearActiveSessionTokenVault,
  loadDevicePqVaultBundle,
  loadRoomSecretsVault,
  loadSessionVault,
  saveDevicePqVaultBundle,
  saveRoomSecretsVault,
  saveSessionVault,
} from '../../crypto/pqVault';
import { configClass, varsClass } from 'folds';
import { ButterTheme, DarkTheme, LightTheme, SilverTheme, Theme } from '../hooks/useTheme';
import { parseJsonResponse, shouldDisableRealtimeWebSocket } from './apiClientHelpers';
import {
  coalesceServerEventIntoRoom,
  markOptimisticEventFailed,
  mergeBootstrapEventsByRoom,
} from './timelineMergeHelpers';

export type MessageLayoutMode = 'modern' | 'compact' | 'bubble';
export type NavTab = 'home' | 'direct' | 'space' | 'inbox' | 'search' | 'admin';

export interface SavedAccountSession {
  token: string;
  userId: string;
  username: string;
  displayName: string;
  avatarColor: string;
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

async function sha256File(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await globalThis.crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sha256DataUrl(dataUrl: string): Promise<string> {
  const commaIdx = dataUrl.indexOf(',');
  let bytes: Uint8Array;
  if (commaIdx !== -1 && dataUrl.slice(0, commaIdx).includes(';base64')) {
    const bin = atob(dataUrl.slice(commaIdx + 1));
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
  } else {
    bytes = new TextEncoder().encode(dataUrl);
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

interface CinnyNodeContextValue {
  loading: boolean;
  authenticated: boolean;
  authToken: string | null;
  savedAccounts: SavedAccountSession[];
  wsConnected: boolean;
  currentUser: UserProfile | null;
  users: UserProfile[];
  spaces: SpaceItem[];
  rooms: RoomItem[];
  roles: ServerRole[];
  stickers: StickerItem[];
  gifs: GifItem[];
  dbStatus: DatabaseStatusInfo | null;
  securityPolicy: ServerSecurityPolicy | null;
  joinRequests: JoinRequestItem[];
  discoverableSpaces: DiscoverableSpaceSummary[];
  discoverableRooms: DiscoverableRoomSummary[];
  effectivePermissions: RolePermissions;
  eventsByRoom: Record<string, TimelineEvent[]>;
  decryptedMap: Record<string, DecryptedEventResult>;
  verificationLogs: VerificationLog[];
  selectedSpaceId: string | null;
  selectedRoomId: string;
  activeTab: NavTab;
  showMembersDrawer: boolean;
  messageLayout: MessageLayoutMode;
  activeTheme: Theme;
  themeId: string;
  replyingToEvent: TimelineEvent | null;
  editingEvent: { eventId: string; text: string } | null;
  forwardingEvent: TimelineEvent | null;
  inspectedEvent: TimelineEvent | null;
  verifyingUser: UserProfile | null;
  viewingProfileUser: UserProfile | null;
  isSettingsOpen: boolean;
  isCreateRoomOpen: boolean;
  isCreateSpaceOpen: boolean;
  isRoomSettingsOpen: boolean;
  isSpaceSettingsOpen: boolean;
  isAccountSwitcherOpen: boolean;
  isSessionSecurityOpen: boolean;
  isQuickSwitcherOpen: boolean;
  typingByRoom: Record<string, string[]>;
  readWatermarks: Record<string, Record<string, number>>;
  callsByRoom: Record<string, CallParticipantState[]>;
  contextMenu: CustomContextMenuTarget | null;

  // Auth Actions
  registerAccount: (params: {
    username: string;
    displayName?: string;
    password: string;
    avatarColor?: string;
    bio?: string;
    registrationKey?: string;
    joinReason?: string;
  }) => Promise<void>;
  loginAccount: (params: { username: string; password: string }) => Promise<void>;
  resetPasswordAccount: (params: {
    username: string;
    newPassword: string;
    currentPassword?: string;
    registrationKey?: string;
  }) => Promise<void>;
  switchAccount: (token: string) => Promise<void>;
  removeSavedAccount: (userId: string) => void;
  logoutAccount: () => Promise<void>;
  revokeSessions: (keepCurrent?: boolean) => Promise<number>;

  // Navigation & UI Setters
  setSelectedSpaceId: (spaceId: string | null) => void;
  setSelectedRoomId: (roomId: string) => void;
  setActiveTab: (tab: NavTab) => void;
  setShowMembersDrawer: React.Dispatch<React.SetStateAction<boolean>>;
  setMessageLayout: (mode: MessageLayoutMode) => void;
  setThemeId: (id: string) => void;
  setReplyingToEvent: (ev: TimelineEvent | null) => void;
  setEditingEvent: (val: { eventId: string; text: string } | null) => void;
  setForwardingEvent: (ev: TimelineEvent | null) => void;
  setInspectedEvent: (ev: TimelineEvent | null) => void;
  setVerifyingUser: (user: UserProfile | null) => void;
  setViewingProfileUser: (user: UserProfile | null) => void;
  setIsSettingsOpen: (open: boolean) => void;
  setIsCreateRoomOpen: (open: boolean) => void;
  setIsCreateSpaceOpen: (open: boolean) => void;
  setIsRoomSettingsOpen: (open: boolean) => void;
  setIsSpaceSettingsOpen: (open: boolean) => void;
  setIsAccountSwitcherOpen: (open: boolean) => void;
  setIsSessionSecurityOpen: (open: boolean) => void;
  setIsQuickSwitcherOpen: (open: boolean) => void;
  openContextMenu: (target: CustomContextMenuTarget) => void;
  closeContextMenu: () => void;

  // Messaging, Media, Rooms, Spaces, Roles, Admin
  sendMessage: (
    rawText: string,
    attachmentFile?: File,
    stickerData?: StickerItem,
    gifData?: GifItem
  ) => Promise<void>;
  retrySendMessage: (clientId: string) => Promise<void>;
  sendVoiceMessage: (
    dataUrl: string,
    durationSeconds: number,
    waveform: number[],
    mimeType?: string
  ) => Promise<void>;
  createPoll: (question: string, options: string[], allowMultiple?: boolean) => Promise<void>;
  votePoll: (roomId: string, eventId: string, optionId: string) => Promise<void>;
  closePoll: (roomId: string, eventId: string) => Promise<void>;
  toggleBookmarkEvent: (roomIdOrEventId: string, maybeEventId?: string) => Promise<void>;
  forwardMessageToRoom: (event: TimelineEvent, targetRoomId: string) => Promise<void>;
  joinOrUpdateRoomCall: (
    roomId: string,
    state: {
      muted?: boolean;
      deafened?: boolean;
      cameraOn?: boolean;
      screenSharing?: boolean;
      speaking?: boolean;
    }
  ) => void;
  leaveRoomCall: (roomId: string) => void;
  chatFontScale: number;
  setChatFontScale: (scale: number) => void;
  messageSpacing: number;
  setMessageSpacing: (spacing: number) => void;
  reducedMotion: boolean;
  setReducedMotion: (val: boolean) => void;
  highContrast: boolean;
  setHighContrast: (val: boolean) => void;
  noiseSuppression: boolean;
  setNoiseSuppression: (val: boolean) => void;
  echoCancellation: boolean;
  setEchoCancellation: (val: boolean) => void;
  inputVolume: number;
  setInputVolume: (val: number) => void;
  outputVolume: number;
  setOutputVolume: (val: number) => void;
  accentColor: string;
  setAccentColor: (val: string) => void;
  leftPanelWidth: number;
  setLeftPanelWidth: (val: number) => void;
  rightDrawerWidth: number;
  setRightDrawerWidth: (val: number) => void;
  toggleFavoriteRoom: (roomId: string) => Promise<void>;
  editMessage: (eventId: string, newPlaintext: string) => Promise<void>;
  deleteMessage: (eventId: string) => Promise<void>;
  toggleReaction: (eventId: string, reactionKey: string) => Promise<void>;
  togglePinEvent: (eventId: string) => Promise<void>;
  rotateRoomRatchet: (roomId?: string) => Promise<void>;
  updateRoomTopic: (roomId: string, topic: string, name?: string) => Promise<void>;
  updateRoomSettings: (roomId: string, patch: Partial<RoomItem>) => Promise<void>;
  deleteRoomById: (roomId: string) => Promise<void>;
  createRoom: (params: {
    name: string;
    topic: string;
    category: string;
    spaceId?: string;
    isDirect?: boolean;
    directUserId?: string;
    joinRule?: 'public' | 'invite' | 'restricted';
    avatarUrl?: string;
    bannerGradient?: string;
    bannerUrl?: string;
    sortOrder?: number;
    categoryOrder?: number;
  }) => Promise<RoomItem | null>;
  startDirectMessage: (targetUser: UserProfile) => Promise<RoomItem | null>;
  joinRoom: (roomId: string) => Promise<void>;
  createSpace: (params: {
    name: string;
    topic?: string;
    avatarText?: string;
    avatarUrl?: string;
    bannerGradient?: string;
    bannerUrl?: string;
    joinRule?: 'public' | 'invite' | 'restricted';
  }) => Promise<void>;
  updateSpaceSettings: (spaceId: string, patch: Partial<SpaceItem>) => Promise<void>;
  deleteSpaceById: (spaceId: string) => Promise<{ ok: boolean; error?: string }>;
  reorderRoomsAndCategories: (params: {
    spaceId?: string;
    roomOrders?: Array<{
      roomId: string;
      sortOrder: number;
      category?: string;
      categoryOrder?: number;
    }>;
    categoryLevels?: Record<string, number>;
    customCategories?: string[];
  }) => Promise<void>;
  updateSecurityPolicy: (
    patch: Partial<ServerSecurityPolicy>
  ) => Promise<ServerSecurityPolicy | null>;
  submitJoinRequest: (params: {
    targetType: 'server' | 'space' | 'room';
    targetId: string;
    targetName?: string;
    reason?: string;
  }) => Promise<JoinRequestItem | null>;
  resolveJoinRequest: (requestId: string, decision: 'approved' | 'rejected') => Promise<boolean>;
  migrateDatabaseEngine: (params: {
    sourceDriver: DatabaseDriverType;
    targetDriver: DatabaseDriverType;
    postgresUrl?: string;
    mysqlUrl?: string;
    switchActiveToTarget?: boolean;
  }) => Promise<{ ok: boolean; message: string; receipt?: DatabaseMigrationReceipt }>;
  importDatabaseSnapshot: (params: {
    snapshot: Record<string, unknown>;
    targetDriver?: DatabaseDriverType;
  }) => Promise<{ ok: boolean; message: string; receipt?: DatabaseMigrationReceipt }>;
  verifyUserDevice: (userId: string) => Promise<void>;
  sendTypingIndicator: (isTyping: boolean) => void;
  markRoomAsRead: (roomId: string, upToTimestamp?: number) => Promise<void>;
  isChatPaneActive: boolean;
  setIsChatPaneActive: (active: boolean) => void;
  updateCurrentUserProfile: (patch: Partial<UserProfile> & { userId?: string }) => Promise<void>;
  updateProfile: (patch: Partial<UserProfile> & { userId?: string }) => Promise<void>;
  adminCreateUser: (params: {
    username: string;
    displayName?: string;
    password?: string;
    powerLevel?: number;
    roleIds?: string[];
  }) => Promise<UserProfile>;
  logout: () => Promise<void>;
  deleteUserById: (userId: string) => Promise<void>;
  moderateMember: (params: {
    targetUserId: string;
    scope: 'room' | 'space' | 'global';
    targetId?: string;
    action: 'kick' | 'ban' | 'unban' | 'add';
    reason?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  upsertRole: (role: ServerRole) => Promise<void>;
  deleteRoleById: (roleId: string) => Promise<void>;
  createCustomSticker: (params: {
    packName: string;
    name: string;
    shortcode?: string;
    svgOrUrl: string;
  }) => Promise<void>;
  deleteCustomSticker: (stickerId: string) => Promise<void>;
  createCustomGif: (params: { title: string; category: string; url: string }) => Promise<void>;
  deleteCustomGif: (gifId: string) => Promise<void>;
  configureDatabase: (params: {
    driver: DatabaseDriverType;
    postgresUrl?: string;
    mysqlUrl?: string;
  }) => Promise<{ ok: boolean; message: string }>;
  testPostgresConnection: (postgresUrl?: string) => Promise<{
    ok: boolean;
    latencyMs?: number;
    version?: string;
    isNeon?: boolean;
    maskedUrl?: string;
    message: string;
  }>;
  syncRemoteDatabase: (direction: 'push' | 'pull') => Promise<{
    ok: boolean;
    message: string;
  }>;
  runAdminSqlQuery: (
    sql: string
  ) => Promise<{ columns: string[]; rows: Record<string, unknown>[]; error?: string }>;
  deviceKeyBundle: DeviceEcdhKeyBundle | null;
  rotateDeviceEcdhKeys: () => Promise<void>;
  sendWebRtcSignal: (packet: Omit<WebRtcSignalPacket, 'signalId' | 'timestamp'>) => Promise<void>;
  subscribeWebRtcSignals: (listener: (packet: WebRtcSignalPacket) => void) => () => void;
  roomHasMoreHistory: Record<string, boolean>;
  loadOlderRoomMessages: (
    roomId: string,
    limit?: number
  ) => Promise<{ loadedCount: number; hasMore: boolean }>;
}

const CinnyNodeContext = createContext<CinnyNodeContextValue | null>(null);

export interface TiziThemeOption {
  id: string;
  label: string;
  subtitle: string;
  badge: string;
  swatch: string;
  swatchBg: string;
  swatchSurface: string;
  swatchText: string;
  foldsTheme: Theme;
}

export const TIZI_THEMES: TiziThemeOption[] = [
  {
    id: DarkTheme.id,
    label: 'tizi Obsidian',
    subtitle: 'Deep slate & obsidian',
    badge: 'Deep slate & obsidian',
    swatch: '#181920',
    swatchBg: '#181920',
    swatchSurface: '#1E2028',
    swatchText: '#F3F4F6',
    foldsTheme: DarkTheme,
  },
  {
    id: 'oled',
    label: 'OLED Pitch Black',
    subtitle: 'True zero-luminance black',
    badge: 'True zero-luminance black',
    swatch: '#000000',
    swatchBg: '#000000',
    swatchSurface: '#07080C',
    swatchText: '#FAFAFA',
    foldsTheme: DarkTheme,
  },
  {
    id: SilverTheme.id,
    label: 'Nordic Slate',
    subtitle: 'Cool mineral slate',
    badge: 'Cool mineral slate',
    swatch: '#191D26',
    swatchBg: '#191D26',
    swatchSurface: '#1F2430',
    swatchText: '#F8FAFC',
    foldsTheme: SilverTheme,
  },
  {
    id: LightTheme.id,
    label: 'Daylight Paper',
    subtitle: 'Crisp high-contrast light',
    badge: 'Crisp high-contrast light',
    swatch: '#F8FAFC',
    swatchBg: '#F8FAFC',
    swatchSurface: '#FFFFFF',
    swatchText: '#0F172A',
    foldsTheme: LightTheme,
  },
  {
    id: ButterTheme.id,
    label: 'Warm Espresso',
    subtitle: 'Warm cream & sepia ink',
    badge: 'Warm cream & sepia ink',
    swatch: '#F5F1E6',
    swatchBg: '#F5F1E6',
    swatchSurface: '#FCFBF7',
    swatchText: '#1E1A15',
    foldsTheme: ButterTheme,
  },
];

const THEMES_MAP: Record<string, Theme> = {
  [DarkTheme.id]: DarkTheme,
  oled: DarkTheme,
  [ButterTheme.id]: ButterTheme,
  [SilverTheme.id]: SilverTheme,
  [LightTheme.id]: LightTheme,
};

export function CinnyNodeProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [vaultHydrated, setVaultHydrated] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccountSession[]>([]);

  const [wsConnected, setWsConnected] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [spaces, setSpaces] = useState<SpaceItem[]>([]);
  const [rooms, setRooms] = useState<RoomItem[]>([]);
  const [roles, setRoles] = useState<ServerRole[]>(DEFAULT_SERVER_ROLES);
  const [stickers, setStickers] = useState<StickerItem[]>([]);
  const [gifs, setGifs] = useState<GifItem[]>([]);
  const [dbStatus, setDbStatus] = useState<DatabaseStatusInfo | null>(null);
  const [securityPolicy, setSecurityPolicy] = useState<ServerSecurityPolicy | null>(null);
  const [joinRequests, setJoinRequests] = useState<JoinRequestItem[]>([]);
  const [discoverableSpaces, setDiscoverableSpaces] = useState<DiscoverableSpaceSummary[]>([]);
  const [discoverableRooms, setDiscoverableRooms] = useState<DiscoverableRoomSummary[]>([]);
  const [eventsByRoom, setEventsByRoom] = useState<Record<string, TimelineEvent[]>>({});
  const [decryptedMap, setDecryptedMap] = useState<Record<string, DecryptedEventResult>>({});
  const [verificationLogs, setVerificationLogs] = useState<VerificationLog[]>([]);

  const [selectedSpaceId, setSelectedSpaceId] = useState<string | null>('space_general');
  const [selectedRoomId, setSelectedRoomId] = useState<string>('!general:tizi.local');
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [showMembersDrawer, setShowMembersDrawer] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth > 960 : true
  );

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth <= 960) {
        setShowMembersDrawer(false);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [messageLayout, setMessageLayout] = useState<MessageLayoutMode>(() => {
    try {
      const saved = localStorage.getItem('tizi_message_layout');
      if (saved === 'compact' || saved === 'bubble' || saved === 'modern') return saved;
      return 'bubble';
    } catch {
      return 'bubble';
    }
  });
  const [themeId, setThemeId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('tizi_theme_id');
      if (saved && THEMES_MAP[saved]) return saved;
      return DarkTheme.id;
    } catch {
      return DarkTheme.id;
    }
  });
  const [accentColor, setAccentColor] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('tizi_accent_color');
      if (
        !saved ||
        saved.toUpperCase() === '#E11D48' ||
        saved.toUpperCase() === '#FB7185' ||
        saved.toUpperCase() === '#0DBD8B' ||
        saved.toUpperCase() === '#5865F2'
      ) {
        return '#8774E1';
      }
      return saved;
    } catch {
      return '#8774E1';
    }
  });
  const [leftPanelWidth, setLeftPanelWidthState] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem('tizi_left_panel_width'));
      return v >= 290 && v <= 440 ? v : 380;
    } catch {
      return 380;
    }
  });
  const [rightDrawerWidth, setRightDrawerWidthState] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem('tizi_right_drawer_width'));
      return v >= 220 && v <= 460 ? v : 288;
    } catch {
      return 288;
    }
  });

  const setLeftPanelWidth = useCallback((val: number) => {
    const clamped = Math.min(420, Math.max(200, Math.round(val)));
    setLeftPanelWidthState(clamped);
    try {
      localStorage.setItem('tizi_left_panel_width', String(clamped));
    } catch {}
  }, []);

  const setRightDrawerWidth = useCallback((val: number) => {
    const clamped = Math.min(460, Math.max(220, Math.round(val)));
    setRightDrawerWidthState(clamped);
    try {
      localStorage.setItem('tizi_right_drawer_width', String(clamped));
    } catch {}
  }, []);

  const [replyingToEvent, setReplyingToEvent] = useState<TimelineEvent | null>(null);
  const [editingEvent, setEditingEvent] = useState<{ eventId: string; text: string } | null>(null);
  const [forwardingEvent, setForwardingEvent] = useState<TimelineEvent | null>(null);
  const [inspectedEvent, setInspectedEvent] = useState<TimelineEvent | null>(null);
  const [verifyingUser, setVerifyingUser] = useState<UserProfile | null>(null);
  const [viewingProfileUser, setViewingProfileUser] = useState<UserProfile | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isCreateRoomOpen, setIsCreateRoomOpen] = useState(false);
  const [isCreateSpaceOpen, setIsCreateSpaceOpen] = useState(false);
  const [isRoomSettingsOpen, setIsRoomSettingsOpen] = useState(false);
  const [isSpaceSettingsOpen, setIsSpaceSettingsOpen] = useState(false);
  const [isAccountSwitcherOpen, setIsAccountSwitcherOpen] = useState(false);
  const [isSessionSecurityOpen, setIsSessionSecurityOpen] = useState(false);
  const [isQuickSwitcherOpen, setIsQuickSwitcherOpen] = useState(false);
  const [typingByRoom, setTypingByRoom] = useState<Record<string, string[]>>({});
  const [readWatermarks, setReadWatermarks] = useState<Record<string, Record<string, number>>>({});
  const [callsByRoom, setCallsByRoom] = useState<Record<string, CallParticipantState[]>>({});
  const [contextMenu, setContextMenu] = useState<CustomContextMenuTarget | null>(null);
  const [isChatPaneActive, setIsChatPaneActive] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth > 900 : true
  );

  // Persisted Appearance, Accessibility & Voice Preferences
  const [chatFontScale, setChatFontScale] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem('tizi_font_scale'));
      return v >= 12 && v <= 20 ? v : 15;
    } catch {
      return 15;
    }
  });
  const [messageSpacing, setMessageSpacing] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('tizi_msg_spacing');
      if (raw === null) return 4;
      const v = Number(raw);
      return !Number.isNaN(v) && v >= 0 && v <= 16 ? v : 4;
    } catch {
      return 4;
    }
  });
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tizi_reduced_motion') === '1';
    } catch {
      return false;
    }
  });
  const [highContrast, setHighContrast] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tizi_high_contrast') === '1';
    } catch {
      return false;
    }
  });
  const [noiseSuppression, setNoiseSuppression] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem('tizi_noise_suppression');
      return v !== null ? v === '1' : true;
    } catch {
      return true;
    }
  });
  const [echoCancellation, setEchoCancellation] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem('tizi_echo_cancellation');
      return v !== null ? v === '1' : true;
    } catch {
      return true;
    }
  });
  const [inputVolume, setInputVolume] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('tizi_input_vol');
      if (raw === null) return 100;
      const v = Number(raw);
      return !Number.isNaN(v) && v >= 0 && v <= 200 ? v : 100;
    } catch {
      return 100;
    }
  });
  const [outputVolume, setOutputVolume] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('tizi_output_vol');
      if (raw === null) return 100;
      const v = Number(raw);
      return !Number.isNaN(v) && v >= 0 && v <= 200 ? v : 100;
    } catch {
      return 100;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('tizi_theme_id', themeId);
      localStorage.setItem('tizi_accent_color', accentColor);
      localStorage.setItem('tizi_message_layout', messageLayout);
      localStorage.setItem('tizi_font_scale', String(chatFontScale));
      localStorage.setItem('tizi_msg_spacing', String(messageSpacing));
      localStorage.setItem('tizi_reduced_motion', reducedMotion ? '1' : '0');
      localStorage.setItem('tizi_high_contrast', highContrast ? '1' : '0');
      localStorage.setItem('tizi_noise_suppression', noiseSuppression ? '1' : '0');
      localStorage.setItem('tizi_echo_cancellation', echoCancellation ? '1' : '0');
      localStorage.setItem('tizi_input_vol', String(inputVolume));
      localStorage.setItem('tizi_output_vol', String(outputVolume));
    } catch {}
    document.documentElement.style.setProperty('--tizi-chat-font-size', `${chatFontScale}px`);
    document.documentElement.style.setProperty('--tizi-msg-spacing', `${messageSpacing}px`);
  }, [
    themeId,
    accentColor,
    messageLayout,
    chatFontScale,
    messageSpacing,
    reducedMotion,
    highContrast,
    noiseSuppression,
    echoCancellation,
    inputVolume,
    outputVolume,
  ]);

  const wsRef = useRef<WebSocket | null>(null);
  const webrtcListenersRef = useRef<Set<(packet: WebRtcSignalPacket) => void>>(new Set());
  const skipNextTokenFetchRef = useRef<string | null>(null);
  const authenticatedRef = useRef<boolean>(false);
  const authTransitionInFlightRef = useRef<boolean>(false);
  const bootstrapGenerationRef = useRef<number>(0);
  const wsConnectedRef = useRef<boolean>(false);
  const isServerlessRuntimeRef = useRef<boolean>(false);
  const selectedRoomIdRef = useRef<string>(selectedRoomId);
  const currentUserRef = useRef<UserProfile | null>(currentUser);
  const authTokenRef = useRef<string | null>(null);
  const savedAccountsRef = useRef<SavedAccountSession[]>([]);
  const deviceKeyBundleRef = useRef<DeviceEcdhKeyBundle | null>(null);
  const usersRef = useRef<UserProfile[]>([]);
  const roomsRef = useRef<RoomItem[]>([]);
  const replyingToEventRef = useRef<TimelineEvent | null>(null);
  const eventsByRoomRef = useRef<Record<string, TimelineEvent[]>>({});
  const roomSecretsRef = useRef<Record<string, string>>({});
  const wrappedPeersRef = useRef<Set<string>>(new Set());
  const unwrappedEnvelopeTagsRef = useRef<Set<string>>(new Set());
  const wrappedKeysSyncInFlightRef = useRef<Map<string, Promise<void>>>(new Map());
  const serverRevisionRef = useRef<number>(0);
  const lastSentReadRef = useRef<Record<string, number>>({});
  const lastTypingSentRef = useRef<{ roomId: string; isTyping: boolean; ts: number }>({
    roomId: '',
    isTyping: false,
    ts: 0,
  });
  const seenSignalIdsRef = useRef<Set<string>>(new Set());
  const lastSignalTsRef = useRef<number>(0);
  const bootstrapInFlightRef = useRef<Promise<void> | null>(null);
  const decryptedCacheRef = useRef<Record<string, DecryptedEventResult>>({});
  const decryptedSigRef = useRef<Record<string, string>>({});
  const recentConfirmedEventsRef = useRef<
    Map<string, { event: TimelineEvent; confirmedAt: number }>
  >(new Map());
  const failedSendPayloadsRef = useRef<
    Map<
      string,
      {
        roomId: string;
        textToSend: string;
        msgtype: TimelineEvent['msgtype'];
        replyTo?: TimelineEvent['replyTo'];
        attachment?: AttachmentMetadata;
        stickerData?: StickerItem;
        gifData?: GifItem;
      }
    >
  >(new Map());
  const [deviceKeyBundle, setDeviceKeyBundle] = useState<DeviceEcdhKeyBundle | null>(null);
  const [roomHasMoreHistory, setRoomHasMoreHistory] = useState<Record<string, boolean>>({});

  const activeTheme = THEMES_MAP[themeId] || DarkTheme;

  const effectivePermissions = useMemo<RolePermissions>(() => {
    if (!currentUser) {
      return computeEffectivePermissions(0, [], roles);
    }
    return computeEffectivePermissions(currentUser.powerLevel, currentUser.roleIds || [], roles);
  }, [currentUser, roles]);

  useEffect(() => {
    document.body.className = [configClass, varsClass, ...activeTheme.classNames].join(' ');
    const root = document.documentElement;
    root.setAttribute('data-tizi-theme', themeId);

    const isLight = themeId === LightTheme.id;
    const isButter = themeId === ButterTheme.id;
    const isSilver = themeId === SilverTheme.id;
    const isOled = themeId === 'oled';

    const palette = isLight
      ? {
          bgApp: '#EEF2F6',
          bgRail: '#E2E8F0',
          bgSidebar: '#F8FAFC',
          bgCanvas: '#FFFFFF',
          bgElevated: '#F1F5F9',
          bgComposer: '#F1F5F9',
          bgPopover: '#FFFFFF',
          bgHover: 'rgba(15, 23, 42, 0.05)',
          bgSelected: 'rgba(15, 23, 42, 0.09)',
          bgChip: 'rgba(15, 23, 42, 0.06)',
          textPrimary: '#0F172A',
          textSecondary: '#334155',
          textMuted: '#64748B',
          borderSubtle: 'rgba(15, 23, 42, 0.08)',
          borderStrong: 'rgba(15, 23, 42, 0.16)',
          shadowFloat: '0 16px 40px rgba(15, 23, 42, 0.12)',
          stageBg: '#F1F5F9',
          heroOverlay:
            'linear-gradient(180deg, rgba(255, 255, 255, 0.35) 0%, rgba(248, 250, 252, 0.95) 100%)',
        }
      : isButter
      ? {
          bgApp: '#EAE5D9',
          bgRail: '#DFD9C9',
          bgSidebar: '#F5F1E6',
          bgCanvas: '#FCFBF7',
          bgElevated: '#EDE8DC',
          bgComposer: '#EFEAE0',
          bgPopover: '#FCFBF7',
          bgHover: 'rgba(41, 34, 24, 0.06)',
          bgSelected: 'rgba(41, 34, 24, 0.10)',
          bgChip: 'rgba(41, 34, 24, 0.07)',
          textPrimary: '#1E1A15',
          textSecondary: '#4A4238',
          textMuted: '#786E60',
          borderSubtle: 'rgba(41, 34, 24, 0.09)',
          borderStrong: 'rgba(41, 34, 24, 0.17)',
          shadowFloat: '0 16px 40px rgba(41, 34, 24, 0.12)',
          stageBg: '#EDE8DC',
          heroOverlay:
            'linear-gradient(180deg, rgba(252, 251, 247, 0.35) 0%, rgba(245, 241, 230, 0.95) 100%)',
        }
      : isSilver
      ? {
          bgApp: '#111319',
          bgRail: '#14171F',
          bgSidebar: '#191D26',
          bgCanvas: '#1F2430',
          bgElevated: '#262C3A',
          bgComposer: '#272D3C',
          bgPopover: '#1C202B',
          bgHover: 'rgba(255, 255, 255, 0.06)',
          bgSelected: 'rgba(255, 255, 255, 0.11)',
          bgChip: 'rgba(255, 255, 255, 0.08)',
          textPrimary: '#F8FAFC',
          textSecondary: '#CBD5E1',
          textMuted: '#94A3B8',
          borderSubtle: 'rgba(255, 255, 255, 0.08)',
          borderStrong: 'rgba(255, 255, 255, 0.15)',
          shadowFloat: '0 20px 44px rgba(0, 0, 0, 0.45)',
          stageBg: '#14171F',
          heroOverlay:
            'linear-gradient(180deg, rgba(20, 23, 31, 0.45) 0%, rgba(25, 29, 38, 0.95) 100%)',
        }
      : isOled
      ? {
          bgApp: '#000000',
          bgRail: '#000000',
          bgSidebar: '#050609',
          bgCanvas: '#08090D',
          bgElevated: '#101218',
          bgComposer: '#11131A',
          bgPopover: '#0C0E14',
          bgHover: 'rgba(255, 255, 255, 0.06)',
          bgSelected: 'rgba(255, 255, 255, 0.12)',
          bgChip: 'rgba(255, 255, 255, 0.08)',
          textPrimary: '#FAFAFA',
          textSecondary: '#D4D4D8',
          textMuted: '#71717A',
          borderSubtle: 'rgba(255, 255, 255, 0.09)',
          borderStrong: 'rgba(255, 255, 255, 0.18)',
          shadowFloat: '0 20px 44px rgba(0, 0, 0, 0.85)',
          stageBg: '#030406',
          heroOverlay: 'linear-gradient(180deg, rgba(0, 0, 0, 0.55) 0%, rgba(5, 6, 9, 0.98) 100%)',
        }
      : {
          bgApp: '#0E0F14',
          bgRail: '#111217',
          bgSidebar: '#181920',
          bgCanvas: '#1E2028',
          bgElevated: '#252731',
          bgComposer: '#272934',
          bgPopover: '#1B1C24',
          bgHover: 'rgba(255, 255, 255, 0.055)',
          bgSelected: 'rgba(255, 255, 255, 0.11)',
          bgChip: 'rgba(255, 255, 255, 0.075)',
          textPrimary: '#F3F4F6',
          textSecondary: '#D1D5DB',
          textMuted: '#8E95A5',
          borderSubtle: 'rgba(255, 255, 255, 0.065)',
          borderStrong: 'rgba(255, 255, 255, 0.14)',
          shadowFloat: '0 20px 44px rgba(0, 0, 0, 0.55)',
          stageBg: '#111217',
          heroOverlay:
            'linear-gradient(180deg, rgba(17, 18, 23, 0.45) 0%, rgba(24, 25, 32, 0.96) 100%)',
        };

    root.style.setProperty('--tizi-bg-app', palette.bgApp);
    root.style.setProperty('--tizi-bg-rail', palette.bgRail);
    root.style.setProperty('--tizi-bg-sidebar', palette.bgSidebar);
    root.style.setProperty('--tizi-bg-canvas', palette.bgCanvas);
    root.style.setProperty('--tizi-bg-elevated', palette.bgElevated);
    root.style.setProperty('--tizi-bg-composer', palette.bgComposer);
    root.style.setProperty('--tizi-bg-popover', palette.bgPopover);
    root.style.setProperty('--tizi-bg-hover', palette.bgHover);
    root.style.setProperty('--tizi-bg-selected', palette.bgSelected);
    root.style.setProperty('--tizi-bg-chip', palette.bgChip);
    root.style.setProperty('--tizi-text-primary', palette.textPrimary);
    root.style.setProperty('--tizi-text-secondary', palette.textSecondary);
    root.style.setProperty('--tizi-text-muted', palette.textMuted);
    root.style.setProperty('--tizi-border-subtle', palette.borderSubtle);
    root.style.setProperty('--tizi-border-strong', palette.borderStrong);
    root.style.setProperty('--tizi-shadow-float', palette.shadowFloat);
    root.style.setProperty('--tizi-stage-bg', palette.stageBg);
    root.style.setProperty('--tizi-hero-overlay', palette.heroOverlay);
    root.style.setProperty('--tizi-accent', accentColor);
    root.style.setProperty('--tizi-accent-soft', `${accentColor}22`);
    root.style.setProperty('--tizi-accent-border', `${accentColor}55`);
  }, [activeTheme, themeId, accentColor]);

  const recordConfirmedEvent = useCallback((ev: TimelineEvent) => {
    const now = Date.now();
    recentConfirmedEventsRef.current.set(ev.eventId, { event: ev, confirmedAt: now });
    for (const [id, entry] of recentConfirmedEventsRef.current.entries()) {
      if (now - entry.confirmedAt > 60000) {
        recentConfirmedEventsRef.current.delete(id);
      }
    }
  }, []);

  const persistSavedAccount = useCallback(
    (token: string, user: UserProfile, opts?: { skipTokenFetch?: boolean }) => {
      try {
        if (opts?.skipTokenFetch) {
          skipNextTokenFetchRef.current = token;
        }
        authTokenRef.current = token;
        setAuthToken(token);
        const filtered = savedAccountsRef.current.filter((a) => a.userId !== user.userId);
        const next: SavedAccountSession[] = [
          {
            token,
            userId: user.userId,
            username: user.username,
            displayName: user.displayName,
            avatarColor: user.avatarColor,
          },
          ...filtered,
        ];
        savedAccountsRef.current = next;
        setSavedAccounts(next);
        saveSessionVault({ activeToken: token, savedAccounts: next }).catch(() => {});
      } catch {}
    },
    []
  );

  const decryptAndCacheEvents = useCallback(async (events: TimelineEvent[]) => {
    if (events.length === 0) return;
    const pending: Array<{
      ev: TimelineEvent;
      sig: string;
      candidateSecrets: string[];
      dsaPub?: string;
    }> = [];
    for (const ev of events) {
      const sessionId = ev.encryptedPayload?.sessionId || '';
      const ratchetIndex = ev.encryptedPayload?.ratchetIndex ?? 1;
      const candidateSecrets = getCandidateRoomSecrets(
        roomSecretsRef.current,
        ev.roomId,
        sessionId,
        ratchetIndex,
        ev.senderId
      );
      const senderUser = usersRef.current.find((u) => u.userId === ev.senderId);
      const sig = `${ev.editedAt || 0}:${ev.redacted ? 1 : 0}:${
        ev.encryptedPayload?.ciphertext?.slice(0, 16) || ''
      }:${candidateSecrets.length}:${candidateSecrets[0]?.slice(0, 6) || 'locked'}`;
      if (decryptedSigRef.current[ev.eventId] === sig && decryptedCacheRef.current[ev.eventId]) {
        continue;
      }
      pending.push({
        ev,
        sig,
        candidateSecrets,
        dsaPub: senderUser?.pqDsaPublicKeyB64,
      });
    }
    if (pending.length === 0) return;

    const entries = await Promise.all(
      pending.map(async ({ ev, sig, candidateSecrets, dsaPub }) => {
        if (ev.redacted) {
          return {
            eventId: ev.eventId,
            sig,
            val: {
              plaintext: '[Message deleted]',
              verified: true,
              sessionId: ev.encryptedPayload.sessionId,
              ratchetIndex: ev.encryptedPayload.ratchetIndex,
            } as DecryptedEventResult,
          };
        }
        const dec = await decryptRoomEventWithCandidates({
          payload: ev.encryptedPayload,
          roomId: ev.roomId,
          senderId: ev.senderId,
          candidateSecrets,
          expectedSenderDsaPublicKeyB64: dsaPub,
        });
        return {
          eventId: ev.eventId,
          sig,
          val: {
            ...dec,
            plaintext: dec.verified ? dec.plaintext : ev.plaintextFallback || dec.plaintext,
          } as DecryptedEventResult,
        };
      })
    );

    for (const item of entries) {
      decryptedSigRef.current[item.eventId] = item.sig;
      decryptedCacheRef.current[item.eventId] = item.val;
    }

    setDecryptedMap((prev) => {
      const next = { ...prev };
      for (const item of entries) {
        next[item.eventId] = item.val;
      }
      return next;
    });
  }, []);

  const unwrapAndStoreEnvelopes = useCallback(
    async (envelopes: WrappedRoomKeyEnvelope[], bundle: DeviceEcdhKeyBundle, userId: string) => {
      if (!envelopes || envelopes.length === 0) return;
      let changed = false;
      const unlockedRooms = new Set<string>();

      for (const env of envelopes) {
        const dedupTag = makeWrappedEnvelopeDedupTag(env);
        if (unwrappedEnvelopeTagsRef.current.has(dedupTag)) continue;

        const senderUser = usersRef.current.find((u) => u.userId === env.senderUserId);
        const res = await unwrapRoomKeyFromSender({
          envelope: env,
          recipientPrivateKeyJwk: bundle.privateKeyJwk,
          recipientPqKemSecretKeyB64: bundle.pqKemSecretKeyB64,
          expectedSenderDsaPublicKeyB64: senderUser?.pqDsaPublicKeyB64 || env.senderDsaPublicKeyB64,
        });
        if (res.ok && res.roomKeySecret) {
          unwrappedEnvelopeTagsRef.current.add(dedupTag);
          const stored = recordRoomSecretInMap(roomSecretsRef.current, {
            roomId: env.roomId,
            sessionId: env.sessionId,
            ratchetIndex: env.ratchetIndex,
            senderUserId: env.senderUserId,
            secret: res.roomKeySecret,
          });
          if (stored) {
            unlockedRooms.add(env.roomId);
            changed = true;
          }
        }
      }

      if (changed) {
        await saveRoomSecretsVault(userId, roomSecretsRef.current).catch(() => {});
        const toRedecrypt: TimelineEvent[] = [];
        for (const rId of unlockedRooms) {
          for (const ev of eventsByRoomRef.current[rId] || []) {
            if (!decryptedCacheRef.current[ev.eventId]?.verified) {
              delete decryptedSigRef.current[ev.eventId];
            }
            toRedecrypt.push(ev);
          }
        }
        if (toRedecrypt.length > 0) {
          await decryptAndCacheEvents(toRedecrypt);
        }
      }
    },
    [decryptAndCacheEvents]
  );

  const syncWrappedRoomKeys = useCallback(
    async (roomId?: string, overrideBundle?: DeviceEcdhKeyBundle, overrideUserId?: string) => {
      const userId = overrideUserId || currentUserRef.current?.userId;
      const bundle = overrideBundle || deviceKeyBundleRef.current;
      const tok = authTokenRef.current;
      if (!userId || !bundle || !tok) return;

      const inflightKey = `${userId}:${roomId || '__all__'}`;
      const existingPromise = wrappedKeysSyncInFlightRef.current.get(inflightKey);
      if (existingPromise) {
        return existingPromise;
      }

      const task = (async () => {
        try {
          const url = roomId
            ? `/api/e2ee/wrapped-keys?roomId=${encodeURIComponent(roomId)}`
            : '/api/e2ee/wrapped-keys';
          const res = await fetch(url, {
            headers: { Authorization: `Bearer ${tok}` },
          });
          if (!res.ok) return;
          const data = (await res.json()) as { envelopes?: WrappedRoomKeyEnvelope[] };
          if (Array.isArray(data.envelopes) && data.envelopes.length > 0) {
            await unwrapAndStoreEnvelopes(data.envelopes, bundle, userId);
          }
        } catch {
        } finally {
          wrappedKeysSyncInFlightRef.current.delete(inflightKey);
        }
      })();
      wrappedKeysSyncInFlightRef.current.set(inflightKey, task);
      return task;
    },
    [unwrapAndStoreEnvelopes]
  );

  const wrapAndPublishRoomSecret = useCallback(async (room: RoomItem, roomKeySecret: string) => {
    const user = currentUserRef.current;
    const bundle = deviceKeyBundleRef.current;
    const tok = authTokenRef.current;
    if (!user || !bundle || !tok) return;

    const candidateIds = new Set<string>([user.userId, ...(room.memberIds || [])]);
    const targets: Array<{
      userId: string;
      deviceId: string;
      publicKeyJwk?: JsonWebKey;
      pqKemPublicKeyB64?: string;
    }> = [];

    for (const uid of candidateIds) {
      if (uid === user.userId) {
        targets.push({
          userId: user.userId,
          deviceId: bundle.deviceId,
          publicKeyJwk: bundle.publicKeyJwk,
          pqKemPublicKeyB64: bundle.pqKemPublicKeyB64,
        });
        continue;
      }
      const peer = usersRef.current.find((u) => u.userId === uid);
      if (peer && (peer.pqKemPublicKeyB64 || peer.ecdhPublicKeyJwk)) {
        targets.push({
          userId: peer.userId,
          deviceId: peer.deviceId || 'WEB_DEVICE',
          publicKeyJwk: peer.ecdhPublicKeyJwk,
          pqKemPublicKeyB64: peer.pqKemPublicKeyB64,
        });
      }
    }

    await Promise.all(
      targets.map(async (target) => {
        const cacheTag = `${room.roomId}:${room.sessionId}:${room.ratchetGeneration}:${target.userId}:${target.deviceId}`;
        if (wrappedPeersRef.current.has(cacheTag)) return;
        try {
          const envelope = await wrapRoomKeyForRecipient({
            roomId: room.roomId,
            sessionId: room.sessionId,
            ratchetIndex: room.ratchetGeneration,
            roomKeySecret,
            senderUserId: user.userId,
            senderDeviceId: bundle.deviceId,
            senderPrivateKeyJwk: bundle.privateKeyJwk,
            senderPublicKeyJwk: bundle.publicKeyJwk,
            senderDsaSecretKeyB64: bundle.pqDsaSecretKeyB64,
            senderDsaPublicKeyB64: bundle.pqDsaPublicKeyB64,
            recipientUserId: target.userId,
            recipientDeviceId: target.deviceId,
            recipientPublicKeyJwk: target.publicKeyJwk,
            recipientPqKemPublicKeyB64: target.pqKemPublicKeyB64,
          });
          const res = await fetch('/api/e2ee/wrap-key', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${tok}`,
            },
            body: JSON.stringify(envelope),
          });
          if (res.ok) {
            wrappedPeersRef.current.add(cacheTag);
          }
        } catch {}
      })
    );
  }, []);

  const ensureRoomSecretForRoom = useCallback(
    async (room: RoomItem): Promise<string | undefined> => {
      const user = currentUserRef.current;
      if (!user) return undefined;
      const primaryKey = makeRoomKeyPrimary(room.roomId, room.sessionId, room.ratchetGeneration);

      const existing = roomSecretsRef.current[primaryKey];
      if (existing) {
        recordRoomSecretInMap(roomSecretsRef.current, {
          roomId: room.roomId,
          sessionId: room.sessionId,
          ratchetIndex: room.ratchetGeneration,
          senderUserId: user.userId,
          secret: existing,
        });
        wrapAndPublishRoomSecret(room, existing).catch(() => {});
        return existing;
      }

      await syncWrappedRoomKeys(room.roomId);
      const synced = roomSecretsRef.current[primaryKey];
      if (synced) {
        wrapAndPublishRoomSecret(room, synced).catch(() => {});
        return synced;
      }

      const freshSecret = generateRandomRoomSecret();
      recordRoomSecretInMap(roomSecretsRef.current, {
        roomId: room.roomId,
        sessionId: room.sessionId,
        ratchetIndex: room.ratchetGeneration,
        senderUserId: user.userId,
        secret: freshSecret,
        setAsPrimary: true,
      });
      saveRoomSecretsVault(user.userId, roomSecretsRef.current).catch(() => {});
      // Publish wrapped keys in parallel with outgoing message send so sending isn't delayed by N member wraps
      wrapAndPublishRoomSecret(room, freshSecret).catch(() => {});
      return freshSecret;
    },
    [syncWrappedRoomKeys, wrapAndPublishRoomSecret]
  );

  const applyBootstrap = useCallback(
    async (data: BootstrapResponse) => {
      if (typeof data.revision === 'number') {
        serverRevisionRef.current = data.revision;
      }
      authenticatedRef.current = Boolean(data.authenticated);
      if (data.currentUser) {
        currentUserRef.current = data.currentUser;
        if (Object.keys(roomSecretsRef.current).length === 0) {
          roomSecretsRef.current = await loadRoomSecretsVault(data.currentUser.userId);
        }
      }
      usersRef.current = data.users;
      roomsRef.current = data.rooms;

      // Decrypt incoming events BEFORE updating eventsByRoom so messages never render a blank frame
      const allEvents = Object.values(data.eventsByRoom).flat();
      await decryptAndCacheEvents(allEvents);

      setAuthenticated(data.authenticated);
      setCurrentUser(data.currentUser);
      setUsers(data.users);
      setViewingProfileUser((prev) =>
        prev ? data.users.find((u) => u.userId === prev.userId) || prev : null
      );
      setSpaces(data.spaces);
      setRooms(data.rooms);
      setRoles(data.roles || DEFAULT_SERVER_ROLES);
      setStickers(data.stickers || []);
      setGifs(data.gifs || []);
      setDbStatus(data.dbStatus);
      if (data.securityPolicy) setSecurityPolicy(data.securityPolicy);
      setJoinRequests(data.joinRequests || []);
      setDiscoverableSpaces(data.discoverableSpaces || []);
      setDiscoverableRooms(data.discoverableRooms || []);

      const now = Date.now();
      const validRoomIds = new Set(data.rooms.map((r) => r.roomId));
      let mergedEventsByRoom: Record<string, TimelineEvent[]> = {};
      setEventsByRoom((prev) => {
        const merged = mergeBootstrapEventsByRoom({
          prevByRoom: prev,
          serverByRoom: data.eventsByRoom,
          validRoomIds,
          recentConfirmed: recentConfirmedEventsRef.current.values(),
          now,
        });
        mergedEventsByRoom = merged;
        eventsByRoomRef.current = merged;
        return merged;
      });
      // React may defer the state updater above. Keep the ref ready before key
      // sync so newly unwrapped room keys can immediately re-decrypt bootstrap
      // events instead of leaving them stuck at "Waiting for room key".
      if (Object.keys(mergedEventsByRoom).length === 0) {
        mergedEventsByRoom = mergeBootstrapEventsByRoom({
          prevByRoom: eventsByRoomRef.current,
          serverByRoom: data.eventsByRoom,
          validRoomIds,
          recentConfirmed: recentConfirmedEventsRef.current.values(),
          now,
        });
        eventsByRoomRef.current = mergedEventsByRoom;
      }

      if (data.dbStatus?.isServerless) {
        isServerlessRuntimeRef.current = true;
      }
      if (data.readWatermarks) {
        setReadWatermarks(data.readWatermarks);
      }
      if (data.typingByRoom) {
        setTypingByRoom(data.typingByRoom);
      }
      if (data.callsByRoom) {
        setCallsByRoom(data.callsByRoom);
      }
      setVerificationLogs(data.verificationLogs);

      if (data.spaces.length > 0) {
        setSelectedSpaceId((prev) =>
          prev && data.spaces.some((s) => s.spaceId === prev) ? prev : data.spaces[0].spaceId
        );
      } else {
        setSelectedSpaceId(null);
      }

      if (data.rooms.length > 0) {
        setSelectedRoomId((prev) => {
          const activeSp = data.spaces[0];
          if (prev && data.rooms.some((r) => r.roomId === prev)) {
            return prev;
          }
          if (activeSp && activeSp.roomIds.length > 0) {
            const generalInSpace = data.rooms.find(
              (r) => !r.isDirect && activeSp.roomIds.includes(r.roomId) && r.name === 'general'
            );
            if (generalInSpace) return generalInSpace.roomId;
            const firstSpaceRoom = data.rooms.find(
              (r) => !r.isDirect && activeSp.roomIds.includes(r.roomId)
            );
            if (firstSpaceRoom) return firstSpaceRoom.roomId;
          }
          const firstChannel = data.rooms.find((r) => !r.isDirect);
          return (firstChannel || data.rooms[0]).roomId;
        });
      } else {
        setSelectedRoomId('');
      }

      if (data.authenticated && data.currentUser && deviceKeyBundleRef.current) {
        await syncWrappedRoomKeys(undefined, deviceKeyBundleRef.current, data.currentUser.userId);
        // Key sync happens after the first decrypt pass. Retry now that the
        // room-key unwrap has populated roomSecretsRef and eventsByRoomRef.
        await decryptAndCacheEvents(Object.values(mergedEventsByRoom).flat());
      }
    },
    [decryptAndCacheEvents, syncWrappedRoomKeys]
  );

  const refreshScopedBootstrap = useCallback(async () => {
    if (authTransitionInFlightRef.current) {
      return;
    }
    if (bootstrapInFlightRef.current) {
      return bootstrapInFlightRef.current;
    }
    const reqGen = bootstrapGenerationRef.current;
    const task = (async () => {
      try {
        const headers: Record<string, string> = {};
        const activeTok = authTokenRef.current || authToken;
        if (activeTok) headers.Authorization = `Bearer ${activeTok}`;
        const url =
          activeTok && serverRevisionRef.current > 0
            ? `/api/bootstrap?rev=${serverRevisionRef.current}`
            : '/api/bootstrap';
        const res = await fetch(url, { headers });
        if (res.ok) {
          const data = await parseJsonResponse<BootstrapResponse & { unchanged?: boolean }>(res);
          if (reqGen !== bootstrapGenerationRef.current || authTransitionInFlightRef.current) {
            return;
          }
          if (data.unchanged) {
            if (typeof data.revision === 'number') {
              serverRevisionRef.current = data.revision;
            }
            if (data.typingByRoom) {
              setTypingByRoom((prev) =>
                JSON.stringify(prev) === JSON.stringify(data.typingByRoom)
                  ? prev
                  : data.typingByRoom!
              );
            }
            if (data.callsByRoom) {
              setCallsByRoom((prev) =>
                JSON.stringify(prev) === JSON.stringify(data.callsByRoom) ? prev : data.callsByRoom!
              );
            }
            return;
          }
          await applyBootstrap(data);
        }
      } catch {
      } finally {
        bootstrapInFlightRef.current = null;
      }
    })();
    bootstrapInFlightRef.current = task;
    return task;
  }, [authToken, applyBootstrap]);

  const refreshScopedBootstrapRef = useRef(refreshScopedBootstrap);
  const decryptAndCacheEventsRef = useRef(decryptAndCacheEvents);
  const syncWrappedRoomKeysRef = useRef(syncWrappedRoomKeys);
  const unwrapAndStoreEnvelopesRef = useRef(unwrapAndStoreEnvelopes);

  useEffect(() => {
    refreshScopedBootstrapRef.current = refreshScopedBootstrap;
  }, [refreshScopedBootstrap]);

  useEffect(() => {
    decryptAndCacheEventsRef.current = decryptAndCacheEvents;
  }, [decryptAndCacheEvents]);

  useEffect(() => {
    syncWrappedRoomKeysRef.current = syncWrappedRoomKeys;
  }, [syncWrappedRoomKeys]);

  useEffect(() => {
    unwrapAndStoreEnvelopesRef.current = unwrapAndStoreEnvelopes;
  }, [unwrapAndStoreEnvelopes]);

  useEffect(() => {
    authenticatedRef.current = authenticated;
  }, [authenticated]);

  useEffect(() => {
    wsConnectedRef.current = wsConnected;
  }, [wsConnected]);

  useEffect(() => {
    selectedRoomIdRef.current = selectedRoomId;
  }, [selectedRoomId]);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  useEffect(() => {
    authTokenRef.current = authToken;
  }, [authToken]);

  useEffect(() => {
    savedAccountsRef.current = savedAccounts;
  }, [savedAccounts]);

  useEffect(() => {
    usersRef.current = users;
  }, [users]);

  useEffect(() => {
    roomsRef.current = rooms;
  }, [rooms]);

  useEffect(() => {
    replyingToEventRef.current = replyingToEvent;
  }, [replyingToEvent]);

  useEffect(() => {
    eventsByRoomRef.current = eventsByRoom;
  }, [eventsByRoom]);

  useEffect(() => {
    let active = true;
    loadSessionVault()
      .then((session) => {
        if (!active) return;
        authTokenRef.current = session.activeToken;
        savedAccountsRef.current = session.savedAccounts;
        setAuthToken(session.activeToken);
        setSavedAccounts(session.savedAccounts);
        setVaultHydrated(true);
      })
      .catch(() => {
        if (active) setVaultHydrated(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!vaultHydrated) return;
    if (authToken && skipNextTokenFetchRef.current === authToken) {
      setLoading(false);
      return;
    }
    let mounted = true;
    const reqGen = bootstrapGenerationRef.current;
    async function loadBootstrap() {
      try {
        const headers: Record<string, string> = {};
        if (authToken) headers.Authorization = `Bearer ${authToken}`;
        const res = await fetch('/api/bootstrap', { headers });
        const data = await parseJsonResponse<BootstrapResponse>(res);
        if (
          !mounted ||
          reqGen !== bootstrapGenerationRef.current ||
          authTransitionInFlightRef.current
        ) {
          return;
        }

        if (!data.authenticated && authToken) {
          const storedSaved = savedAccountsRef.current;
          const matchedAcc = storedSaved.find((a) => a.token === authToken) || storedSaved[0];
          if (matchedAcc) {
            const resumeRes = await fetch('/api/auth/resume', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                token: matchedAcc.token || authToken,
                username: matchedAcc.username,
                userId: matchedAcc.userId,
                displayName: matchedAcc.displayName,
                avatarColor: matchedAcc.avatarColor,
              }),
            });
            if (resumeRes.ok) {
              const resumeData = await parseJsonResponse<{
                token: string;
                user: UserProfile;
                bootstrap: BootstrapResponse;
              }>(resumeRes);
              if (!mounted) return;
              bootstrapGenerationRef.current += 1;
              persistSavedAccount(resumeData.token, resumeData.user, { skipTokenFetch: true });
              await applyBootstrap(resumeData.bootstrap);
              return;
            }
            if (resumeRes.status === 401) {
              clearActiveSessionTokenVault().catch(() => {});
              authTokenRef.current = null;
              setAuthToken(null);
            }
          }
        }

        if (reqGen !== bootstrapGenerationRef.current || authTransitionInFlightRef.current) {
          return;
        }
        await applyBootstrap(data);
      } catch (err) {
        console.error('Bootstrap error:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadBootstrap();
    return () => {
      mounted = false;
    };
  }, [vaultHydrated, authToken, applyBootstrap, persistSavedAccount]);

  useEffect(() => {
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingInterval: ReturnType<typeof setInterval> | null = null;
    let active = true;
    let openedOnce = false;
    let failedWithoutOpenCount = 0;
    let pollTick = 0;

    function connectWs() {
      if (!active) return;
      if (
        shouldDisableRealtimeWebSocket(
          window.location.hostname,
          failedWithoutOpenCount,
          isServerlessRuntimeRef.current
        )
      ) {
        wsConnectedRef.current = false;
        setWsConnected(false);
        return;
      }
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const tokParam = authTokenRef.current
        ? `?token=${encodeURIComponent(authTokenRef.current)}`
        : '';
      const wsUrl = `${protocol}//${window.location.host}/ws${tokParam}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!active) return;
        openedOnce = true;
        failedWithoutOpenCount = 0;
        wsConnectedRef.current = true;
        setWsConnected(true);
        if (authTokenRef.current) {
          try {
            ws.send(JSON.stringify({ type: 'auth', token: authTokenRef.current }));
          } catch {}
        }
        if (pingInterval) clearInterval(pingInterval);
        pingInterval = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ type: 'ping', timestamp: Date.now() }));
            } catch {}
          }
        }, 12000);
      };
      ws.onclose = () => {
        if (!active) return;
        wsConnectedRef.current = false;
        setWsConnected(false);
        if (pingInterval) clearInterval(pingInterval);
        if (!openedOnce) {
          failedWithoutOpenCount += 1;
        }
        if (
          shouldDisableRealtimeWebSocket(
            window.location.hostname,
            failedWithoutOpenCount,
            isServerlessRuntimeRef.current
          )
        ) {
          return;
        }
        reconnectTimer = setTimeout(connectWs, openedOnce ? 900 : 1800);
      };
      ws.onerror = () => {
        if (active) {
          wsConnectedRef.current = false;
          setWsConnected(false);
        }
      };

      ws.onmessage = async (msgEvent) => {
        try {
          const data = JSON.parse(msgEvent.data);
          if (data.type === 'pong') return;
          if (data.type === 'auth_ok') {
            if (data.callsByRoom) setCallsByRoom(data.callsByRoom);
            return;
          }
          if (data.type === 'room_key_wrapped' && data.envelope) {
            const usr = currentUserRef.current;
            const bundle = deviceKeyBundleRef.current;
            if (usr && bundle) {
              await unwrapAndStoreEnvelopesRef.current([data.envelope], bundle, usr.userId);
            }
            return;
          }
          if (data.type === 'event_created' && data.event) {
            const ev: TimelineEvent = data.event;
            const sessionId = ev.encryptedPayload?.sessionId || '';
            const ratchetIndex = ev.encryptedPayload?.ratchetIndex ?? 1;
            const hasSenderKey =
              getCandidateRoomSecrets(
                roomSecretsRef.current,
                ev.roomId,
                sessionId,
                ratchetIndex,
                ev.senderId
              ).length > 0;
            if (ev.encryptedPayload?.algorithm === 'tizi.pq.hybrid.v2' && !hasSenderKey) {
              await syncWrappedRoomKeysRef.current(ev.roomId);
            }
            if (ev.clientId && decryptedCacheRef.current[ev.clientId]) {
              const cachedOwn = decryptedCacheRef.current[ev.clientId];
              decryptedCacheRef.current[ev.eventId] = cachedOwn;
              setDecryptedMap((prev) => ({
                ...prev,
                [ev.eventId]: cachedOwn,
              }));
            } else {
              await decryptAndCacheEventsRef.current([ev]);
              if (
                ev.encryptedPayload?.algorithm === 'tizi.pq.hybrid.v2' &&
                !ev.redacted &&
                !decryptedCacheRef.current[ev.eventId]?.verified
              ) {
                await syncWrappedRoomKeysRef.current(ev.roomId);
                delete decryptedSigRef.current[ev.eventId];
                await decryptAndCacheEventsRef.current([ev]);
              }
            }
            recordConfirmedEvent(ev);
            setEventsByRoom((prev) => {
              const nextRoomEvents = coalesceServerEventIntoRoom(prev[ev.roomId] || [], ev);
              const next = { ...prev, [ev.roomId]: nextRoomEvents };
              eventsByRoomRef.current = next;
              return next;
            });
            if (data.dbStatus) setDbStatus(data.dbStatus);
          } else if (data.type === 'event_updated' && data.event) {
            const ev: TimelineEvent = data.event;
            await decryptAndCacheEventsRef.current([ev]);
            if (
              ev.encryptedPayload?.algorithm === 'tizi.pq.hybrid.v2' &&
              !ev.redacted &&
              !decryptedCacheRef.current[ev.eventId]?.verified
            ) {
              await syncWrappedRoomKeysRef.current(ev.roomId);
              delete decryptedSigRef.current[ev.eventId];
              await decryptAndCacheEventsRef.current([ev]);
            }
            recordConfirmedEvent(ev);
            setEventsByRoom((prev) => {
              const nextRoomEvents = coalesceServerEventIntoRoom(prev[ev.roomId] || [], ev);
              const next = { ...prev, [ev.roomId]: nextRoomEvents };
              eventsByRoomRef.current = next;
              return next;
            });
          } else if (data.type === 'room_created' && data.room) {
            if (authenticatedRef.current && !authTransitionInFlightRef.current) {
              await refreshScopedBootstrapRef.current();
            }
            if (data.dbStatus) setDbStatus(data.dbStatus);
          } else if (data.type === 'room_updated' && data.room) {
            if (authenticatedRef.current && !authTransitionInFlightRef.current) {
              await refreshScopedBootstrapRef.current();
            }
            if (data.verificationLog) {
              setVerificationLogs((prev) => [data.verificationLog, ...prev]);
            }
          } else if (data.type === 'rooms_updated' && data.rooms) {
            if (authenticatedRef.current && !authTransitionInFlightRef.current) {
              await refreshScopedBootstrapRef.current();
            }
            if (data.dbStatus) setDbStatus(data.dbStatus);
          } else if (data.type === 'space_created' && data.space) {
            if (authenticatedRef.current && !authTransitionInFlightRef.current) {
              await refreshScopedBootstrapRef.current();
            }
            if (data.dbStatus) setDbStatus(data.dbStatus);
          } else if (data.type === 'space_updated' && data.space) {
            if (authenticatedRef.current && !authTransitionInFlightRef.current) {
              await refreshScopedBootstrapRef.current();
            }
          } else if (data.type === 'spaces_updated' && data.spaces) {
            if (authenticatedRef.current && !authTransitionInFlightRef.current) {
              await refreshScopedBootstrapRef.current();
            }
            if (data.dbStatus) setDbStatus(data.dbStatus);
          } else if (data.type === 'user_updated' && data.user) {
            const usr: UserProfile = data.user;
            setUsers((prev) => {
              const exists = prev.some((u) => u.userId === usr.userId);
              return exists ? prev.map((u) => (u.userId === usr.userId ? usr : u)) : [...prev, usr];
            });
            setViewingProfileUser((prev) => (prev && prev.userId === usr.userId ? usr : prev));
            setCurrentUser((prev) => {
              if (prev && prev.userId === usr.userId) {
                if (usr.banned) {
                  clearActiveSessionTokenVault().catch(() => {});
                  authTokenRef.current = null;
                  setAuthToken(null);
                  authenticatedRef.current = false;
                  setAuthenticated(false);
                  return null;
                }
                if (
                  prev.approvalStatus !== usr.approvalStatus &&
                  !authTransitionInFlightRef.current
                ) {
                  setTimeout(() => {
                    refreshScopedBootstrapRef.current();
                  }, 10);
                }
                return usr;
              }
              return prev;
            });
            if (data.verificationLog) {
              setVerificationLogs((prev) => [data.verificationLog, ...prev]);
            }
          } else if (data.type === 'users_updated' && data.users) {
            setUsers(data.users);
            if (authenticatedRef.current && !authTransitionInFlightRef.current) {
              await refreshScopedBootstrapRef.current();
            }
            if (data.verificationLogs) setVerificationLogs(data.verificationLogs);
            if (data.dbStatus) setDbStatus(data.dbStatus);
          } else if (data.type === 'roles_updated' && data.roles) {
            setRoles(data.roles);
            if (data.users) setUsers(data.users);
          } else if (data.type === 'stickers_updated' && data.stickers) {
            setStickers(data.stickers);
            if (data.dbStatus) setDbStatus(data.dbStatus);
          } else if (data.type === 'gifs_updated' && data.gifs) {
            setGifs(data.gifs);
          } else if (data.type === 'db_status_updated' && data.dbStatus) {
            setDbStatus(data.dbStatus);
            if (data.securityPolicy) setSecurityPolicy(data.securityPolicy);
          } else if (data.type === 'join_requests_updated' && data.joinRequests) {
            setJoinRequests(data.joinRequests);
            if (authenticatedRef.current && !authTransitionInFlightRef.current) {
              await refreshScopedBootstrapRef.current();
            }
          } else if (data.type === 'security_policy_updated' && data.securityPolicy) {
            setSecurityPolicy(data.securityPolicy);
            if (data.dbStatus) setDbStatus(data.dbStatus);
            if (authenticatedRef.current && !authTransitionInFlightRef.current) {
              await refreshScopedBootstrapRef.current();
            }
          } else if (data.type === 'hello' && data.callsByRoom) {
            setCallsByRoom(data.callsByRoom);
          } else if (data.type === 'call_updated' && data.roomId) {
            setCallsByRoom((prev) => ({
              ...prev,
              [data.roomId]: data.participants || [],
            }));
          } else if (data.type === 'webrtc_signal' && data.signal) {
            const sig = data.signal as WebRtcSignalPacket;
            seenSignalIdsRef.current.add(sig.signalId);
            if (sig.timestamp > lastSignalTsRef.current) {
              lastSignalTsRef.current = sig.timestamp;
            }
            webrtcListenersRef.current.forEach((fn) => {
              try {
                fn(sig);
              } catch {}
            });
          } else if (data.type === 'room_read' && data.roomId && data.userId) {
            const rId = String(data.roomId);
            const readerId = String(data.userId);
            const lastReadAt = Number(data.lastReadAt || Date.now());
            const updatedIds = new Set<string>(
              Array.isArray(data.updatedEventIds) ? data.updatedEventIds : []
            );
            setReadWatermarks((prev) => ({
              ...prev,
              [rId]: {
                ...(prev[rId] || {}),
                [readerId]: Math.max(prev[rId]?.[readerId] || 0, lastReadAt),
              },
            }));
            setEventsByRoom((prev) => {
              const list = prev[rId];
              if (!list || list.length === 0) return prev;
              return {
                ...prev,
                [rId]: list.map((ev) => {
                  if (ev.timestamp <= lastReadAt || updatedIds.has(ev.eventId)) {
                    const existing = ev.readBy || [];
                    if (!existing.includes(readerId)) {
                      return { ...ev, readBy: [...existing, readerId] };
                    }
                  }
                  return ev;
                }),
              };
            });
            if (readerId === currentUserRef.current?.userId) {
              setRooms((prev) =>
                prev.map((r) =>
                  r.roomId === rId ? { ...r, unreadCount: 0, lastReadTimestamp: lastReadAt } : r
                )
              );
            }
          } else if (data.type === 'typing') {
            const { roomId, userId, isTyping } = data;
            setTypingByRoom((prev) => {
              const current = prev[roomId] || [];
              const next = isTyping
                ? Array.from(new Set([...current, userId]))
                : current.filter((u) => u !== userId);
              return { ...prev, [roomId]: next };
            });
          }
        } catch {
          // Ignore parse error
        }
      };
    }

    (async () => {
      try {
        const res = await fetch('/api/health');
        if (res.ok) {
          const health = (await res.json()) as { serverless?: boolean };
          if (typeof health.serverless === 'boolean') {
            isServerlessRuntimeRef.current = health.serverless;
          }
        }
      } catch {}
      if (active) {
        connectWs();
      }
    })();

    // Adaptive background sync: skip while logged out, every 12s when WS active, every 4s on serverless/no-WS
    const syncTimer = setInterval(() => {
      if (!authenticatedRef.current || document.visibilityState !== 'visible') return;
      pollTick += 1;
      if (wsConnectedRef.current && pollTick % 3 !== 0) return;
      refreshScopedBootstrapRef.current();
    }, 4000);

    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingInterval) clearInterval(pingInterval);
      clearInterval(syncTimer);
      wsRef.current?.close();
    };
  }, []);

  useEffect(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      try {
        wsRef.current.send(JSON.stringify({ type: 'auth', token: authToken || '' }));
      } catch {}
    }
  }, [authToken]);

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    const tok = authToken || authTokenRef.current;
    if (tok) h.Authorization = `Bearer ${tok}`;
    return h;
  }, [authToken]);

  const safeApiCall = useCallback(
    async <T = Record<string, unknown>,>(
      url: string,
      options?: RequestInit
    ): Promise<{ ok: boolean; status: number; data: T }> => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch(url, options);
          const text = await res.text();
          if (text.trim().startsWith('<')) {
            if (attempt === 0) {
              await new Promise((r) => setTimeout(r, 650));
              continue;
            }
            return {
              ok: false,
              status: res.status || 502,
              data: { error: 'Server is restarting, please try again.' } as unknown as T,
            };
          }
          const parsed = text ? (JSON.parse(text) as T) : ({} as T);
          return { ok: res.ok, status: res.status, data: parsed };
        } catch (err) {
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 650));
            continue;
          }
          return {
            ok: false,
            status: 0,
            data: {
              error: err instanceof Error ? err.message : 'Network request failed',
            } as unknown as T,
          };
        }
      }
      return { ok: false, status: 0, data: {} as T };
    },
    []
  );

  const registerAccount = useCallback(
    async (params: {
      username: string;
      displayName?: string;
      password: string;
      avatarColor?: string;
      bio?: string;
      registrationKey?: string;
      joinReason?: string;
    }) => {
      authTransitionInFlightRef.current = true;
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        const data = await parseJsonResponse<{
          error?: string;
          token: string;
          user: UserProfile;
          bootstrap: BootstrapResponse;
        }>(res);
        if (!res.ok) {
          throw new Error(data.error || 'Registration failed');
        }
        bootstrapGenerationRef.current += 1;
        persistSavedAccount(data.token, data.user, { skipTokenFetch: true });
        await applyBootstrap(data.bootstrap);
      } finally {
        authTransitionInFlightRef.current = false;
      }
    },
    [persistSavedAccount, applyBootstrap]
  );

  const loginAccount = useCallback(
    async (params: { username: string; password: string }) => {
      authTransitionInFlightRef.current = true;
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        const data = await parseJsonResponse<{
          error?: string;
          token: string;
          user: UserProfile;
          bootstrap: BootstrapResponse;
        }>(res);
        if (!res.ok) {
          throw new Error(data.error || 'Login failed');
        }
        bootstrapGenerationRef.current += 1;
        persistSavedAccount(data.token, data.user, { skipTokenFetch: true });
        await applyBootstrap(data.bootstrap);
      } finally {
        authTransitionInFlightRef.current = false;
      }
    },
    [persistSavedAccount, applyBootstrap]
  );

  const resetPasswordAccount = useCallback(
    async (params: {
      username: string;
      newPassword: string;
      currentPassword?: string;
      registrationKey?: string;
    }) => {
      authTransitionInFlightRef.current = true;
      try {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify(params),
        });
        const data = await parseJsonResponse<{
          error?: string;
          token: string;
          user: UserProfile;
          bootstrap: BootstrapResponse;
        }>(res);
        if (!res.ok) {
          throw new Error(data.error || 'Password reset failed');
        }
        bootstrapGenerationRef.current += 1;
        persistSavedAccount(data.token, data.user, { skipTokenFetch: true });
        await applyBootstrap(data.bootstrap);
      } finally {
        authTransitionInFlightRef.current = false;
      }
    },
    [authHeaders, persistSavedAccount, applyBootstrap]
  );

  const switchAccount = useCallback(
    async (token: string) => {
      let storedSaved: SavedAccountSession[] = savedAccountsRef.current;
      if (storedSaved.length === 0) {
        try {
          const loaded = await loadSessionVault();
          if (loaded.savedAccounts.length > 0) {
            storedSaved = loaded.savedAccounts;
          }
        } catch {}
      }

      const matched = storedSaved.find(
        (a) => a.token === token || a.userId === token || a.username === token
      );

      authTransitionInFlightRef.current = true;
      try {
        const resumeRes = await fetch('/api/auth/resume', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            token: matched?.token || token,
            username: matched?.username,
            userId: matched?.userId,
            displayName: matched?.displayName,
            avatarColor: matched?.avatarColor,
          }),
        });

        if (resumeRes.ok) {
          const resumeData = await parseJsonResponse<{
            token: string;
            user: UserProfile;
            bootstrap: BootstrapResponse;
          }>(resumeRes);
          bootstrapGenerationRef.current += 1;
          persistSavedAccount(resumeData.token, resumeData.user, { skipTokenFetch: true });
          await applyBootstrap(resumeData.bootstrap);
          return;
        }

        const errData = await parseJsonResponse<{ error?: string }>(resumeRes).catch(
          () => ({} as { error?: string })
        );
        throw new Error(errData.error || 'Could not resume saved session');
      } finally {
        authTransitionInFlightRef.current = false;
      }
    },
    [persistSavedAccount, applyBootstrap]
  );

  const removeSavedAccount = useCallback((userId: string) => {
    const next = savedAccountsRef.current.filter((a) => a.userId !== userId);
    savedAccountsRef.current = next;
    setSavedAccounts(next);
    saveSessionVault({ activeToken: authTokenRef.current, savedAccounts: next }).catch(() => {});
  }, []);

  const logoutAccount = useCallback(async () => {
    bootstrapGenerationRef.current += 1;
    serverRevisionRef.current = 0;
    skipNextTokenFetchRef.current = null;
    authenticatedRef.current = false;
    if (authToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: authHeaders(),
      }).catch(() => {});
    }
    clearActiveSessionTokenVault().catch(() => {});
    authTokenRef.current = null;
    roomSecretsRef.current = {};
    wrappedPeersRef.current.clear();
    unwrappedEnvelopeTagsRef.current.clear();
    deviceKeyBundleRef.current = null;
    setDeviceKeyBundle(null);
    setAuthToken(null);
    setAuthenticated(false);
    setCurrentUser(null);
  }, [authToken, authHeaders]);

  const revokeSessions = useCallback(
    async (keepCurrent = true): Promise<number> => {
      const res = await fetch('/api/auth/revoke-sessions', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ keepCurrent }),
      });
      if (!res.ok) return 0;
      const data = await parseJsonResponse<{ revokedCount?: number }>(res);
      return Number(data.revokedCount || 0);
    },
    [authHeaders]
  );

  const rotateRoomRatchet = useCallback(
    async (targetRoomId?: string) => {
      const rId = targetRoomId || selectedRoomId;
      const { ok, data } = await safeApiCall<{
        room?: RoomItem;
        verificationLog?: VerificationLog;
      }>('/api/rooms/ratchet', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ roomId: rId }),
      });
      if (ok && data) {
        if (data.room) {
          setRooms((prev) => prev.map((r) => (r.roomId === data.room!.roomId ? data.room! : r)));
          if (currentUserRef.current) {
            const newSecret = generateRandomRoomSecret();
            recordRoomSecretInMap(roomSecretsRef.current, {
              roomId: data.room.roomId,
              sessionId: data.room.sessionId,
              ratchetIndex: data.room.ratchetGeneration,
              senderUserId: currentUserRef.current.userId,
              secret: newSecret,
              setAsPrimary: true,
            });
            await saveRoomSecretsVault(currentUserRef.current.userId, roomSecretsRef.current).catch(
              () => {}
            );
            wrapAndPublishRoomSecret(data.room, newSecret).catch(() => {});
          }
        }
        if (data.verificationLog) {
          setVerificationLogs((prev) => [data.verificationLog!, ...prev]);
        }
      }
    },
    [selectedRoomId, authHeaders, safeApiCall, wrapAndPublishRoomSecret]
  );

  const updateRoomTopic = useCallback(
    async (roomId: string, topic: string, name?: string) => {
      const { ok, data } = await safeApiCall<RoomItem>('/api/rooms/topic', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ roomId, topic, name }),
      });
      if (ok && data && data.roomId) {
        setRooms((prev) => prev.map((r) => (r.roomId === data.roomId ? data : r)));
      }
    },
    [authHeaders, safeApiCall]
  );

  const updateRoomSettings = useCallback(
    async (roomId: string, patch: Partial<RoomItem>) => {
      setRooms((prev) => prev.map((r) => (r.roomId === roomId ? { ...r, ...patch } : r)));
      const { ok, data } = await safeApiCall<RoomItem>('/api/rooms/update', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ roomId, ...patch }),
      });
      if (ok && data && data.roomId) {
        setRooms((prev) => prev.map((r) => (r.roomId === data.roomId ? data : r)));
      }
    },
    [authHeaders, safeApiCall]
  );

  const toggleFavoriteRoom = useCallback(
    async (roomId: string) => {
      const target = rooms.find((r) => r.roomId === roomId);
      if (!target) return;
      const nextFav = !target.isFavorite;
      setRooms((prev) =>
        prev.map((r) => (r.roomId === roomId ? { ...r, isFavorite: nextFav } : r))
      );
      await updateRoomSettings(roomId, { isFavorite: nextFav });
    },
    [rooms, updateRoomSettings]
  );

  const deleteRoomById = useCallback(
    async (roomId: string) => {
      const { ok } = await safeApiCall('/api/rooms/delete', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ roomId }),
      });
      if (ok) {
        setRooms((prev) => {
          const remaining = prev.filter((r) => r.roomId !== roomId);
          if (selectedRoomId === roomId && remaining.length > 0) {
            setSelectedRoomId(remaining[0].roomId);
          }
          return remaining;
        });
      }
    },
    [authHeaders, selectedRoomId, safeApiCall]
  );

  const verifyUserDevice = useCallback(
    async (userId: string) => {
      const { ok, data } = await safeApiCall<{
        user?: UserProfile;
        verificationLog?: VerificationLog;
      }>('/api/users/verify', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ userId, method: 'sas-7-emoji' }),
      });
      if (ok && data) {
        if (data.user) {
          setUsers((prev) => prev.map((u) => (u.userId === data.user!.userId ? data.user! : u)));
        }
        if (data.verificationLog) {
          setVerificationLogs((prev) => [data.verificationLog!, ...prev]);
        }
      }
    },
    [authHeaders, safeApiCall]
  );

  const dispatchEncryptedSend = useCallback(
    async (params: {
      tempEventId: string;
      room: RoomItem;
      user: UserProfile;
      textToSend: string;
      msgtype: TimelineEvent['msgtype'];
      replyTo?: TimelineEvent['replyTo'];
      attachment?: AttachmentMetadata;
      stickerData?: StickerItem;
      gifData?: GifItem;
    }) => {
      const {
        tempEventId,
        room,
        user,
        textToSend,
        msgtype,
        replyTo,
        attachment,
        stickerData,
        gifData,
      } = params;
      const activeBundle = deviceKeyBundleRef.current;

      try {
        const roomSecret = await ensureRoomSecretForRoom(room);
        const encryptedPayload = await encryptRoomEvent({
          plaintext: textToSend,
          roomId: room.roomId,
          senderId: user.userId,
          sessionId: room.sessionId,
          ratchetIndex: room.ratchetGeneration,
          senderDeviceId: activeBundle?.deviceId || user.deviceId,
          senderKeyFingerprint: activeBundle?.fingerprint || user.fingerprint,
          roomSecret,
          senderDsaSecretKeyB64: activeBundle?.pqDsaSecretKeyB64,
          senderDsaPublicKeyB64: activeBundle?.pqDsaPublicKeyB64,
        });

        const isPqEncrypted = encryptedPayload.algorithm === 'tizi.pq.hybrid.v2';
        const { ok, data } = await safeApiCall<TimelineEvent & { error?: string }>(
          '/api/events/send',
          {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({
              roomId: room.roomId,
              clientId: tempEventId,
              senderId: user.userId,
              msgtype,
              encryptedPayload,
              plaintextFallback: isPqEncrypted ? undefined : textToSend,
              replyTo,
              attachment,
              stickerData,
              gifData,
            }),
          }
        );

        if (ok && data && data.eventId) {
          failedSendPayloadsRef.current.delete(tempEventId);
          const confirmedEvent: TimelineEvent = {
            ...data,
            clientId: data.clientId || tempEventId,
            sendStatus: 'sent',
            sendError: undefined,
          };
          recordConfirmedEvent(confirmedEvent);
          lastSentReadRef.current[room.roomId] = Math.max(
            lastSentReadRef.current[room.roomId] || 0,
            confirmedEvent.timestamp
          );
          const createdSig = `${confirmedEvent.editedAt || 0}:${confirmedEvent.redacted ? 1 : 0}:${
            confirmedEvent.encryptedPayload?.ciphertext?.slice(0, 16) || ''
          }:${roomSecret ? 'pq' : 'locked'}`;
          const createdDecVal: DecryptedEventResult = {
            plaintext: textToSend,
            verified: true,
            pqVerified: Boolean(encryptedPayload.pqSignatureB64),
            sessionId: confirmedEvent.encryptedPayload.sessionId,
            ratchetIndex: confirmedEvent.encryptedPayload.ratchetIndex,
          };
          decryptedSigRef.current[confirmedEvent.eventId] = createdSig;
          decryptedCacheRef.current[confirmedEvent.eventId] = createdDecVal;

          setDecryptedMap((prev) => ({
            ...prev,
            [confirmedEvent.eventId]: createdDecVal,
          }));
          setEventsByRoom((prev) => {
            const nextRoomEvents = coalesceServerEventIntoRoom(
              prev[room.roomId] || [],
              confirmedEvent,
              tempEventId
            );
            const next = { ...prev, [room.roomId]: nextRoomEvents };
            eventsByRoomRef.current = next;
            return next;
          });
          return;
        }

        const errMsg = data?.error || 'Failed to send message';
        setEventsByRoom((prev) => {
          const next = {
            ...prev,
            [room.roomId]: markOptimisticEventFailed(prev[room.roomId] || [], tempEventId, errMsg),
          };
          eventsByRoomRef.current = next;
          return next;
        });
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Failed to send message';
        console.error('Failed to send message:', err);
        setEventsByRoom((prev) => {
          const next = {
            ...prev,
            [room.roomId]: markOptimisticEventFailed(prev[room.roomId] || [], tempEventId, errMsg),
          };
          eventsByRoomRef.current = next;
          return next;
        });
      }
    },
    [ensureRoomSecretForRoom, authHeaders, safeApiCall, recordConfirmedEvent]
  );

  const retrySendMessage = useCallback(
    async (clientId: string) => {
      const payload = failedSendPayloadsRef.current.get(clientId);
      const user = currentUserRef.current;
      const room = payload && roomsRef.current.find((r) => r.roomId === payload.roomId);
      if (!payload || !user || !room) return;

      setEventsByRoom((prev) => ({
        ...prev,
        [room.roomId]: (prev[room.roomId] || []).map((ev) =>
          ev.eventId === clientId || ev.clientId === clientId
            ? { ...ev, sendStatus: 'sending', sendError: undefined }
            : ev
        ),
      }));

      await dispatchEncryptedSend({
        tempEventId: clientId,
        room,
        user,
        textToSend: payload.textToSend,
        msgtype: payload.msgtype,
        replyTo: payload.replyTo,
        attachment: payload.attachment,
        stickerData: payload.stickerData,
        gifData: payload.gifData,
      });
    },
    [dispatchEncryptedSend]
  );

  const sendMessage = useCallback(
    async (
      rawText: string,
      attachmentFile?: File,
      stickerData?: StickerItem,
      gifData?: GifItem
    ) => {
      const activeRooms = roomsRef.current;
      const activeRoomId = selectedRoomIdRef.current;
      const user = currentUserRef.current;
      const room =
        activeRooms.find((r) => r.roomId === activeRoomId) ||
        activeRooms.find((r) => !r.isDirect) ||
        activeRooms[0];
      if (!room || !user) return;
      if (room.roomId !== activeRoomId) {
        setSelectedRoomId(room.roomId);
      }

      let textToSend = rawText.trim();
      let msgtype: TimelineEvent['msgtype'] = 'm.text';

      if (stickerData) {
        msgtype = 'm.sticker';
        textToSend = stickerData.name;
      } else if (gifData) {
        msgtype = 'm.gif';
        textToSend = gifData.title;
      } else {
        const slash = parseSlashCommand(textToSend);
        if (slash) {
          if (slash.command === 'ratchet') {
            await rotateRoomRatchet(room.roomId);
            return;
          }
          if (slash.command === 'verify') {
            const target =
              usersRef.current.find(
                (u) =>
                  slash.arg &&
                  (u.userId.toLowerCase().includes(slash.arg.toLowerCase()) ||
                    u.displayName.toLowerCase().includes(slash.arg.toLowerCase()))
              ) ||
              usersRef.current.find((u) => !u.verified) ||
              usersRef.current[0];
            if (target) setVerifyingUser(target);
            return;
          }
          if (slash.command === 'topic' && slash.arg) {
            await updateRoomTopic(room.roomId, slash.arg);
            return;
          }
          if (
            slash.command === 'shrug' ||
            slash.command === 'tableflip' ||
            slash.command === 'unflip'
          ) {
            textToSend = slash.arg;
          } else if (slash.command === 'me') {
            textToSend = slash.arg;
            msgtype = 'm.emote';
          } else if (slash.command === 'notice') {
            textToSend = slash.arg;
            msgtype = 'm.notice';
          }
        }
      }

      let attachment: AttachmentMetadata | undefined;
      if (attachmentFile) {
        const dataUrl = await fileToDataUrl(attachmentFile);
        const encryptedSha256 = await sha256File(attachmentFile);
        attachment = {
          name: attachmentFile.name,
          mimeType: attachmentFile.type || 'application/octet-stream',
          size: attachmentFile.size,
          dataUrl,
          encryptedSha256,
        };
        if (attachmentFile.type.startsWith('image/')) {
          msgtype = 'm.image';
        } else if (attachmentFile.type.startsWith('audio/')) {
          msgtype = 'm.audio';
        } else if (attachmentFile.type.startsWith('video/')) {
          msgtype = 'm.video';
        } else {
          msgtype = 'm.file';
        }
        if (!textToSend) {
          textToSend = attachmentFile.name;
        }
      }

      if (!textToSend && !attachment && !stickerData && !gifData) return;

      const curReply = replyingToEventRef.current;
      const replyTo = curReply
        ? {
            eventId: curReply.eventId,
            senderId: curReply.senderId,
            previewText:
              decryptedCacheRef.current[curReply.eventId]?.plaintext ||
              curReply.plaintextFallback ||
              'Message',
          }
        : undefined;

      setReplyingToEvent(null);

      // 1. Instant 0ms Optimistic UI Insertion with stable clientId key
      const activeBundle = deviceKeyBundleRef.current;
      const tempEventId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const optimisticDecVal: DecryptedEventResult = {
        plaintext: textToSend,
        verified: true,
        pqVerified: Boolean(activeBundle?.pqDsaSecretKeyB64),
        sessionId: room.sessionId,
        ratchetIndex: room.ratchetGeneration,
      };
      const optimisticEvent: TimelineEvent = {
        eventId: tempEventId,
        clientId: tempEventId,
        sendStatus: 'sending',
        roomId: room.roomId,
        senderId: user.userId,
        timestamp: Date.now(),
        type: 'm.room.encrypted',
        msgtype,
        encryptedPayload: {
          algorithm: 'tizi.pq.hybrid.v2',
          sessionId: room.sessionId,
          ratchetIndex: room.ratchetGeneration,
          senderDeviceId: activeBundle?.deviceId || user.deviceId,
          senderKeyFingerprint: activeBundle?.fingerprint || user.fingerprint,
          iv: '',
          ciphertext: '',
          aad: '',
          mac: '',
          keyExchangeSuite: PQ_SUITE_LABEL,
        },
        replyTo,
        reactions: {},
        attachment,
        stickerData,
        gifData,
      };

      failedSendPayloadsRef.current.set(tempEventId, {
        roomId: room.roomId,
        textToSend,
        msgtype,
        replyTo,
        attachment,
        stickerData,
        gifData,
      });

      decryptedCacheRef.current[tempEventId] = optimisticDecVal;
      setDecryptedMap((prev) => ({
        ...prev,
        [tempEventId]: optimisticDecVal,
      }));

      setEventsByRoom((prev) => {
        const next = {
          ...prev,
          [room.roomId]: [...(prev[room.roomId] || []), optimisticEvent],
        };
        eventsByRoomRef.current = next;
        return next;
      });

      // 2. Encrypt with Post-Quantum Hybrid + ML-DSA-87 and persist ciphertext
      await dispatchEncryptedSend({
        tempEventId,
        room,
        user,
        textToSend,
        msgtype,
        replyTo,
        attachment,
        stickerData,
        gifData,
      });
    },
    [rotateRoomRatchet, updateRoomTopic, dispatchEncryptedSend]
  );

  const editMessage = useCallback(
    async (eventId: string, newPlaintext: string) => {
      const room =
        rooms.find((r) => r.roomId === selectedRoomId) ||
        rooms.find((r) => !r.isDirect) ||
        rooms[0];
      if (!room || !currentUser || !newPlaintext.trim()) return;
      const cleanText = newPlaintext.trim();
      const activeBundle = deviceKeyBundleRef.current;

      setEditingEvent(null);
      setDecryptedMap((prev) => ({
        ...prev,
        [eventId]: {
          plaintext: cleanText,
          verified: true,
          pqVerified: Boolean(activeBundle?.pqDsaSecretKeyB64),
          sessionId: room.sessionId,
          ratchetIndex: room.ratchetGeneration,
        },
      }));

      const roomSecret = await ensureRoomSecretForRoom(room);
      const encryptedPayload = await encryptRoomEvent({
        plaintext: cleanText,
        roomId: room.roomId,
        senderId: currentUser.userId,
        sessionId: room.sessionId,
        ratchetIndex: room.ratchetGeneration,
        senderDeviceId: activeBundle?.deviceId || currentUser.deviceId,
        senderKeyFingerprint: activeBundle?.fingerprint || currentUser.fingerprint,
        roomSecret,
        senderDsaSecretKeyB64: activeBundle?.pqDsaSecretKeyB64,
        senderDsaPublicKeyB64: activeBundle?.pqDsaPublicKeyB64,
      });

      const isPqEncrypted = encryptedPayload.algorithm === 'tizi.pq.hybrid.v2';
      const { ok, data: updated } = await safeApiCall<TimelineEvent>('/api/events/update', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          roomId: room.roomId,
          eventId,
          encryptedPayload,
          plaintextFallback: isPqEncrypted ? undefined : cleanText,
        }),
      });
      if (ok && updated && updated.eventId) {
        recordConfirmedEvent(updated);
        setEventsByRoom((prev) => {
          const list = prev[room.roomId] || [];
          return {
            ...prev,
            [room.roomId]: list.map((item) => (item.eventId === updated.eventId ? updated : item)),
          };
        });
      }
    },
    [
      rooms,
      selectedRoomId,
      currentUser,
      ensureRoomSecretForRoom,
      authHeaders,
      safeApiCall,
      recordConfirmedEvent,
    ]
  );

  const deleteMessage = useCallback(
    async (eventId: string) => {
      setDecryptedMap((prev) => ({
        ...prev,
        [eventId]: {
          plaintext: '[Message deleted]',
          verified: true,
          sessionId: '',
          ratchetIndex: 1,
        },
      }));
      setEventsByRoom((prev) => {
        const list = prev[selectedRoomId] || [];
        return {
          ...prev,
          [selectedRoomId]: list.map((item) =>
            item.eventId === eventId ? { ...item, redacted: true } : item
          ),
        };
      });

      const { ok, data: updated } = await safeApiCall<TimelineEvent>('/api/events/delete', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          roomId: selectedRoomId,
          eventId,
        }),
      });
      if (ok && updated && updated.eventId) {
        recordConfirmedEvent(updated);
        setEventsByRoom((prev) => {
          const list = prev[selectedRoomId] || [];
          return {
            ...prev,
            [selectedRoomId]: list.map((item) =>
              item.eventId === updated.eventId ? updated : item
            ),
          };
        });
      }
    },
    [selectedRoomId, authHeaders, safeApiCall, recordConfirmedEvent]
  );

  const toggleReaction = useCallback(
    async (eventId: string, reactionKey: string) => {
      if (!currentUser) return;
      // Optimistic reaction update
      setEventsByRoom((prev) => {
        const list = prev[selectedRoomId] || [];
        return {
          ...prev,
          [selectedRoomId]: list.map((ev) => {
            if (ev.eventId !== eventId) return ev;
            const currentUsers = ev.reactions[reactionKey] || [];
            const exists = currentUsers.includes(currentUser.userId);
            const nextUsers = exists
              ? currentUsers.filter((id) => id !== currentUser.userId)
              : [...currentUsers, currentUser.userId];
            const nextReactions = { ...ev.reactions };
            if (nextUsers.length === 0) {
              delete nextReactions[reactionKey];
            } else {
              nextReactions[reactionKey] = nextUsers;
            }
            return { ...ev, reactions: nextReactions };
          }),
        };
      });

      const { ok, data: updated } = await safeApiCall<TimelineEvent>('/api/events/update', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          roomId: selectedRoomId,
          eventId,
          reactionKey,
          reactionUserId: currentUser.userId,
        }),
      });
      if (ok && updated && updated.eventId) {
        recordConfirmedEvent(updated);
        setEventsByRoom((prev) => {
          const list = prev[selectedRoomId] || [];
          return {
            ...prev,
            [selectedRoomId]: list.map((item) =>
              item.eventId === updated.eventId ? updated : item
            ),
          };
        });
      }
    },
    [selectedRoomId, currentUser, authHeaders, safeApiCall, recordConfirmedEvent]
  );

  const togglePinEvent = useCallback(
    async (eventId: string) => {
      const { ok, data: updatedRoom } = await safeApiCall<RoomItem>('/api/rooms/pin', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ roomId: selectedRoomId, eventId }),
      });
      if (ok && updatedRoom && updatedRoom.roomId) {
        setRooms((prev) => prev.map((r) => (r.roomId === updatedRoom.roomId ? updatedRoom : r)));
      }
    },
    [selectedRoomId, authHeaders, safeApiCall]
  );

  const sendVoiceMessage = useCallback(
    async (
      dataUrl: string,
      durationSeconds: number,
      waveform: number[],
      mimeType = 'audio/webm'
    ) => {
      const room =
        rooms.find((r) => r.roomId === selectedRoomId) ||
        rooms.find((r) => !r.isDirect) ||
        rooms[0];
      if (!room || !currentUser || !dataUrl) return;

      const label = `Voice Message (${Math.max(1, Math.round(durationSeconds))}s)`;
      const encryptedSha256 = await sha256DataUrl(dataUrl);
      const attachment: AttachmentMetadata = {
        name: `voice-note-${Date.now()}.webm`,
        mimeType,
        size: Math.round(dataUrl.length * 0.75),
        dataUrl,
        encryptedSha256,
        durationSeconds: Math.max(1, Math.round(durationSeconds)),
        waveform,
      };

      const activeBundle = deviceKeyBundleRef.current;
      const roomSecret = await ensureRoomSecretForRoom(room);
      const encryptedPayload = await encryptRoomEvent({
        plaintext: label,
        roomId: room.roomId,
        senderId: currentUser.userId,
        sessionId: room.sessionId,
        ratchetIndex: room.ratchetGeneration,
        senderDeviceId: activeBundle?.deviceId || currentUser.deviceId,
        senderKeyFingerprint: activeBundle?.fingerprint || currentUser.fingerprint,
        roomSecret,
        senderDsaSecretKeyB64: activeBundle?.pqDsaSecretKeyB64,
        senderDsaPublicKeyB64: activeBundle?.pqDsaPublicKeyB64,
      });

      const isPqEncrypted = encryptedPayload.algorithm === 'tizi.pq.hybrid.v2';
      const { ok, data: created } = await safeApiCall<TimelineEvent>('/api/events/send', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          roomId: room.roomId,
          senderId: currentUser.userId,
          msgtype: 'm.audio',
          encryptedPayload,
          plaintextFallback: isPqEncrypted ? undefined : label,
          attachment,
        }),
      });

      if (ok && created && created.eventId) {
        recordConfirmedEvent(created);
        const createdDecVal: DecryptedEventResult = {
          plaintext: label,
          verified: true,
          pqVerified: Boolean(encryptedPayload.pqSignatureB64),
          sessionId: created.encryptedPayload.sessionId,
          ratchetIndex: created.encryptedPayload.ratchetIndex,
        };
        decryptedCacheRef.current[created.eventId] = createdDecVal;
        setDecryptedMap((prev) => ({
          ...prev,
          [created.eventId]: createdDecVal,
        }));
        setEventsByRoom((prev) => {
          const list = prev[room.roomId] || [];
          if (list.some((item) => item.eventId === created.eventId)) return prev;
          return { ...prev, [room.roomId]: [...list, created] };
        });
      }
    },
    [
      rooms,
      selectedRoomId,
      currentUser,
      ensureRoomSecretForRoom,
      authHeaders,
      safeApiCall,
      recordConfirmedEvent,
    ]
  );

  const createPoll = useCallback(
    async (question: string, options: string[], allowMultiple = false) => {
      const room =
        rooms.find((r) => r.roomId === selectedRoomId) ||
        rooms.find((r) => !r.isDirect) ||
        rooms[0];
      if (!room || !currentUser) return;
      const cleanQuestion = question.trim();
      const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
      if (!cleanQuestion || cleanOptions.length < 2) return;

      const pollData: PollData = {
        question: cleanQuestion,
        allowMultiple,
        closed: false,
        options: cleanOptions.map((text, idx) => ({
          id: `opt_${idx + 1}_${Date.now()}`,
          text,
          voterIds: [],
        })),
      };

      const activeBundle = deviceKeyBundleRef.current;
      const roomSecret = await ensureRoomSecretForRoom(room);
      const encryptedPayload = await encryptRoomEvent({
        plaintext: cleanQuestion,
        roomId: room.roomId,
        senderId: currentUser.userId,
        sessionId: room.sessionId,
        ratchetIndex: room.ratchetGeneration,
        senderDeviceId: activeBundle?.deviceId || currentUser.deviceId,
        senderKeyFingerprint: activeBundle?.fingerprint || currentUser.fingerprint,
        roomSecret,
        senderDsaSecretKeyB64: activeBundle?.pqDsaSecretKeyB64,
        senderDsaPublicKeyB64: activeBundle?.pqDsaPublicKeyB64,
      });

      const isPqEncrypted = encryptedPayload.algorithm === 'tizi.pq.hybrid.v2';
      const { ok, data: created } = await safeApiCall<TimelineEvent>('/api/events/send', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          roomId: room.roomId,
          senderId: currentUser.userId,
          msgtype: 'm.poll',
          encryptedPayload,
          plaintextFallback: isPqEncrypted ? undefined : cleanQuestion,
          pollData,
        }),
      });

      if (ok && created && created.eventId) {
        recordConfirmedEvent(created);
        const createdDecVal: DecryptedEventResult = {
          plaintext: cleanQuestion,
          verified: true,
          pqVerified: Boolean(encryptedPayload.pqSignatureB64),
          sessionId: created.encryptedPayload.sessionId,
          ratchetIndex: created.encryptedPayload.ratchetIndex,
        };
        decryptedCacheRef.current[created.eventId] = createdDecVal;
        setDecryptedMap((prev) => ({
          ...prev,
          [created.eventId]: createdDecVal,
        }));
        setEventsByRoom((prev) => {
          const list = prev[room.roomId] || [];
          if (list.some((item) => item.eventId === created.eventId)) return prev;
          return { ...prev, [room.roomId]: [...list, created] };
        });
      }
    },
    [
      rooms,
      selectedRoomId,
      currentUser,
      ensureRoomSecretForRoom,
      authHeaders,
      safeApiCall,
      recordConfirmedEvent,
    ]
  );

  const votePoll = useCallback(
    async (roomId: string, eventId: string, optionId: string) => {
      if (!currentUser) return;
      const { ok, data: updated } = await safeApiCall<TimelineEvent>('/api/events/update', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          roomId,
          eventId,
          pollOptionId: optionId,
          pollVoterId: currentUser.userId,
        }),
      });
      if (ok && updated && updated.eventId) {
        setEventsByRoom((prev) => {
          const list = prev[roomId] || [];
          return {
            ...prev,
            [roomId]: list.map((item) => (item.eventId === updated.eventId ? updated : item)),
          };
        });
      }
    },
    [currentUser, authHeaders, safeApiCall]
  );

  const closePoll = useCallback(
    async (roomId: string, eventId: string) => {
      const { ok, data: updated } = await safeApiCall<TimelineEvent>('/api/events/update', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          roomId,
          eventId,
          closePoll: true,
        }),
      });
      if (ok && updated && updated.eventId) {
        setEventsByRoom((prev) => {
          const list = prev[roomId] || [];
          return {
            ...prev,
            [roomId]: list.map((item) => (item.eventId === updated.eventId ? updated : item)),
          };
        });
      }
    },
    [authHeaders, safeApiCall]
  );

  const toggleBookmarkEvent = useCallback(
    async (roomIdOrEventId: string, maybeEventId?: string) => {
      if (!currentUser) return;
      const roomId = maybeEventId ? roomIdOrEventId : selectedRoomId;
      const eventId = maybeEventId || roomIdOrEventId;
      const { ok, data: updated } = await safeApiCall<TimelineEvent>('/api/events/update', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          roomId,
          eventId,
          bookmarkUserId: currentUser.userId,
        }),
      });
      if (ok && updated && updated.eventId) {
        setEventsByRoom((prev) => {
          const list = prev[roomId] || [];
          return {
            ...prev,
            [roomId]: list.map((item) => (item.eventId === updated.eventId ? updated : item)),
          };
        });
      }
    },
    [currentUser, selectedRoomId, authHeaders, safeApiCall]
  );

  const forwardMessageToRoom = useCallback(
    async (event: TimelineEvent, targetRoomId: string) => {
      const targetRoom = rooms.find((r) => r.roomId === targetRoomId);
      const sourceRoom = rooms.find((r) => r.roomId === event.roomId);
      const originalSender = users.find((u) => u.userId === event.senderId);
      if (!targetRoom || !currentUser) return;

      const textToSend =
        decryptedMap[event.eventId]?.plaintext || event.plaintextFallback || 'Forwarded message';

      const activeBundle = deviceKeyBundleRef.current;
      const roomSecret = await ensureRoomSecretForRoom(targetRoom);
      const encryptedPayload = await encryptRoomEvent({
        plaintext: textToSend,
        roomId: targetRoom.roomId,
        senderId: currentUser.userId,
        sessionId: targetRoom.sessionId,
        ratchetIndex: targetRoom.ratchetGeneration,
        senderDeviceId: activeBundle?.deviceId || currentUser.deviceId,
        senderKeyFingerprint: activeBundle?.fingerprint || currentUser.fingerprint,
        roomSecret,
        senderDsaSecretKeyB64: activeBundle?.pqDsaSecretKeyB64,
        senderDsaPublicKeyB64: activeBundle?.pqDsaPublicKeyB64,
      });

      const isPqEncrypted = encryptedPayload.algorithm === 'tizi.pq.hybrid.v2';
      const { ok, data: created } = await safeApiCall<TimelineEvent>('/api/events/send', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          roomId: targetRoom.roomId,
          senderId: currentUser.userId,
          msgtype: event.msgtype,
          encryptedPayload,
          plaintextFallback: isPqEncrypted ? undefined : textToSend,
          forwardedFrom: {
            senderName: originalSender?.displayName || event.senderId,
            roomName: sourceRoom?.name,
          },
          pollData: event.pollData,
          attachment: event.attachment,
          stickerData: event.stickerData,
          gifData: event.gifData,
        }),
      });

      if (ok && created && created.eventId) {
        recordConfirmedEvent(created);
        setDecryptedMap((prev) => ({
          ...prev,
          [created.eventId]: {
            plaintext: textToSend,
            verified: true,
            pqVerified: Boolean(encryptedPayload.pqSignatureB64),
            sessionId: created.encryptedPayload.sessionId,
            ratchetIndex: created.encryptedPayload.ratchetIndex,
          },
        }));
        setEventsByRoom((prev) => {
          const list = prev[targetRoom.roomId] || [];
          if (list.some((item) => item.eventId === created.eventId)) return prev;
          return { ...prev, [targetRoom.roomId]: [...list, created] };
        });
        setSelectedRoomId(targetRoom.roomId);
        setForwardingEvent(null);
      }
    },
    [
      rooms,
      users,
      currentUser,
      decryptedMap,
      ensureRoomSecretForRoom,
      authHeaders,
      safeApiCall,
      recordConfirmedEvent,
    ]
  );

  const playCallChime = useCallback((kind: 'join' | 'leave' | 'toggle') => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      if (kind === 'join') {
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.09);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.19);
      } else if (kind === 'leave') {
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.exponentialRampToValueAtTime(392.0, now + 0.12);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.21);
      } else {
        osc.frequency.setValueAtTime(480, now);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.09);
      }
    } catch {}
  }, []);

  const joinOrUpdateRoomCall = useCallback(
    (
      roomId: string,
      state: {
        muted?: boolean;
        deafened?: boolean;
        cameraOn?: boolean;
        screenSharing?: boolean;
        speaking?: boolean;
      }
    ) => {
      if (!currentUser) return;
      let computedNext: CallParticipantState | null = null;
      let isInitialJoin = false;

      setCallsByRoom((prev) => {
        const list = prev[roomId] || [];
        const existing = list.find((p) => p.userId === currentUser.userId);
        isInitialJoin = !existing;
        const next: CallParticipantState = {
          userId: currentUser.userId,
          muted: state.muted ?? existing?.muted ?? false,
          deafened: state.deafened ?? existing?.deafened ?? false,
          cameraOn: state.cameraOn ?? existing?.cameraOn ?? false,
          screenSharing: state.screenSharing ?? existing?.screenSharing ?? false,
          speaking: state.speaking ?? existing?.speaking ?? false,
          joinedAt: existing?.joinedAt || Date.now(),
        };
        computedNext = next;
        return {
          ...prev,
          [roomId]: existing
            ? list.map((p) => (p.userId === currentUser.userId ? next : p))
            : [...list, next],
        };
      });

      if (isInitialJoin) {
        playCallChime('join');
      } else if (state.speaking === undefined) {
        playCallChime('toggle');
      }

      const payloadToSend = computedNext || {
        userId: currentUser.userId,
        muted: state.muted ?? false,
        deafened: state.deafened ?? false,
        cameraOn: state.cameraOn ?? false,
        screenSharing: state.screenSharing ?? false,
        speaking: state.speaking ?? false,
        joinedAt: Date.now(),
      };

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'call_update',
            roomId,
            ...payloadToSend,
          })
        );
      }

      safeApiCall<{ participants?: CallParticipantState[] }>('/api/rooms/call', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          roomId,
          action: 'join_or_update',
          ...payloadToSend,
        }),
      }).then(({ ok, data }) => {
        if (ok && data && Array.isArray(data.participants)) {
          setCallsByRoom((prev) => ({ ...prev, [roomId]: data.participants! }));
        }
      });
    },
    [currentUser, authHeaders, playCallChime, safeApiCall]
  );

  const leaveRoomCall = useCallback(
    (roomId: string) => {
      if (!currentUser) return;
      playCallChime('leave');
      setCallsByRoom((prev) => ({
        ...prev,
        [roomId]: (prev[roomId] || []).filter((p) => p.userId !== currentUser.userId),
      }));
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'call_leave',
            roomId,
            userId: currentUser.userId,
          })
        );
      }
      safeApiCall<{ participants?: CallParticipantState[] }>('/api/rooms/call', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          roomId,
          action: 'leave',
          userId: currentUser.userId,
        }),
      }).then(({ ok, data }) => {
        if (ok && data && Array.isArray(data.participants)) {
          setCallsByRoom((prev) => ({ ...prev, [roomId]: data.participants! }));
        }
      });
    },
    [currentUser, authHeaders, playCallChime, safeApiCall]
  );

  const createRoom = useCallback(
    async (params: {
      name: string;
      topic: string;
      category: string;
      spaceId?: string;
      isDirect?: boolean;
      directUserId?: string;
      joinRule?: 'public' | 'invite' | 'restricted';
      avatarUrl?: string;
      bannerGradient?: string;
      bannerUrl?: string;
    }): Promise<RoomItem | null> => {
      const { ok, data: created } = await safeApiCall<RoomItem>('/api/rooms', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(params),
      });
      if (!ok || !created || !created.roomId) return null;
      setRooms((prev) =>
        prev.some((r) => r.roomId === created.roomId) ? prev : [...prev, created]
      );
      if (created.spaceId && !created.isDirect) {
        setSpaces((prev) =>
          prev.map((sp) =>
            sp.spaceId === created.spaceId && !sp.roomIds.includes(created.roomId)
              ? { ...sp, roomIds: [...sp.roomIds, created.roomId] }
              : sp
          )
        );
      }
      setEventsByRoom((prev) => ({ ...prev, [created.roomId]: prev[created.roomId] || [] }));
      setSelectedRoomId(created.roomId);
      if (created.isDirect) {
        setActiveTab('direct');
      } else if (selectedSpaceId && created.spaceId === selectedSpaceId) {
        setActiveTab('space');
      } else {
        setActiveTab('home');
      }
      return created;
    },
    [authHeaders, selectedSpaceId, safeApiCall]
  );

  const startDirectMessage = useCallback(
    async (targetUser: UserProfile): Promise<RoomItem | null> => {
      const existing = rooms.find(
        (r) =>
          r.isDirect &&
          currentUser &&
          r.memberIds.includes(currentUser.userId) &&
          r.memberIds.includes(targetUser.userId)
      );
      if (existing) {
        setSelectedRoomId(existing.roomId);
        setActiveTab('direct');
        return existing;
      }
      return createRoom({
        name: targetUser.displayName,
        topic: `Direct message with ${targetUser.displayName}`,
        category: 'Direct Messages',
        isDirect: true,
        directUserId: targetUser.userId,
      });
    },
    [createRoom, currentUser, rooms]
  );

  const joinRoom = useCallback(
    async (roomId: string) => {
      const { ok, data: updated } = await safeApiCall<RoomItem>('/api/rooms/join', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ roomId, userId: currentUser?.userId }),
      });
      if (ok && updated && updated.roomId) {
        setRooms((prev) => prev.map((r) => (r.roomId === updated.roomId ? updated : r)));
      }
      setSelectedRoomId(roomId);
      setActiveTab('home');
    },
    [currentUser, authHeaders, safeApiCall]
  );

  const createSpace = useCallback(
    async (params: {
      name: string;
      topic?: string;
      avatarText?: string;
      avatarUrl?: string;
      bannerGradient?: string;
      bannerUrl?: string;
    }) => {
      const { ok, data } = await safeApiCall<{ space?: SpaceItem; defaultRoom?: RoomItem }>(
        '/api/spaces',
        {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify(params),
        }
      );
      if (ok && data?.space && data?.defaultRoom) {
        setSpaces((prev) =>
          prev.some((s) => s.spaceId === data.space!.spaceId) ? prev : [...prev, data.space!]
        );
        setRooms((prev) =>
          prev.some((r) => r.roomId === data.defaultRoom!.roomId)
            ? prev
            : [...prev, data.defaultRoom!]
        );
        setSelectedSpaceId(data.space.spaceId);
        setSelectedRoomId(data.defaultRoom.roomId);
        setActiveTab('space');
      }
    },
    [authHeaders, safeApiCall]
  );

  const updateSpaceSettings = useCallback(
    async (spaceId: string, patch: Partial<SpaceItem>) => {
      setSpaces((prev) => prev.map((s) => (s.spaceId === spaceId ? { ...s, ...patch } : s)));
      const { ok, data: updated } = await safeApiCall<SpaceItem>('/api/spaces/update', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ spaceId, ...patch }),
      });
      if (ok && updated && updated.spaceId) {
        setSpaces((prev) => prev.map((s) => (s.spaceId === updated.spaceId ? updated : s)));
      }
    },
    [authHeaders, safeApiCall]
  );

  const deleteSpaceById = useCallback(
    async (spaceId: string): Promise<{ ok: boolean; error?: string }> => {
      const removedRoomIds = new Set(
        rooms.filter((r) => !r.isDirect && r.spaceId === spaceId).map((r) => r.roomId)
      );
      const { ok, data } = await safeApiCall<{
        ok?: boolean;
        error?: string;
        spaces?: SpaceItem[];
        rooms?: RoomItem[];
        dbStatus?: DatabaseStatusInfo;
      }>('/api/spaces/delete', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ spaceId }),
      });
      if (!ok || !data?.ok) {
        return { ok: false, error: data?.error || 'Failed to delete server' };
      }

      const nextSpaces = Array.isArray(data.spaces)
        ? data.spaces
        : spaces.filter((s) => s.spaceId !== spaceId);
      const nextRooms = Array.isArray(data.rooms)
        ? data.rooms
        : rooms.filter((r) => !removedRoomIds.has(r.roomId));

      setSpaces(nextSpaces);
      setRooms(nextRooms);
      if (data.dbStatus) setDbStatus(data.dbStatus);

      setEventsByRoom((prev) => {
        const next = { ...prev };
        for (const rId of removedRoomIds) {
          delete next[rId];
        }
        return next;
      });

      setSelectedSpaceId((prev) => (prev === spaceId ? nextSpaces[0]?.spaceId ?? null : prev));
      if (removedRoomIds.has(selectedRoomId)) {
        setSelectedRoomId(nextRooms[0]?.roomId || '');
      }
      if (nextSpaces.length === 0) {
        setActiveTab('home');
      }
      return { ok: true };
    },
    [authHeaders, rooms, safeApiCall, selectedRoomId, spaces]
  );

  const markRoomAsRead = useCallback(
    async (roomId: string, upToTimestamp?: number) => {
      if (!authenticatedRef.current || !currentUserRef.current || !roomId) return;
      const roomEvents = (eventsByRoomRef.current[roomId] || []).filter(
        (e) => !e.eventId.startsWith('temp_')
      );
      const latestEventTs =
        roomEvents.length > 0 ? Math.max(...roomEvents.map((e) => e.timestamp)) : 0;
      const targetTs = Math.max(upToTimestamp || 0, latestEventTs);
      if (targetTs <= 0) return;

      const prevSent = lastSentReadRef.current[roomId] || 0;
      const currentWatermark = readWatermarks[roomId]?.[currentUserRef.current.userId] || 0;
      const targetRoomObj = roomsRef.current.find((r) => r.roomId === roomId);
      if (
        targetTs <= prevSent &&
        targetTs <= currentWatermark &&
        (!targetRoomObj || targetRoomObj.unreadCount === 0)
      ) {
        return;
      }

      lastSentReadRef.current[roomId] = targetTs;
      const uid = currentUserRef.current.userId;

      setReadWatermarks((prev) => ({
        ...prev,
        [roomId]: {
          ...(prev[roomId] || {}),
          [uid]: Math.max(prev[roomId]?.[uid] || 0, targetTs),
        },
      }));
      setRooms((prev) =>
        prev.map((r) =>
          r.roomId === roomId ? { ...r, unreadCount: 0, lastReadTimestamp: targetTs } : r
        )
      );
      setEventsByRoom((prev) => {
        const list = prev[roomId];
        if (!list || list.length === 0) return prev;
        let touched = false;
        const nextList = list.map((ev) => {
          if (ev.timestamp <= targetTs) {
            const existing = ev.readBy || [];
            if (!existing.includes(uid)) {
              touched = true;
              return { ...ev, readBy: [...existing, uid] };
            }
          }
          return ev;
        });
        return touched ? { ...prev, [roomId]: nextList } : prev;
      });

      await safeApiCall<{ ok?: boolean; lastReadAt?: number }>('/api/rooms/read', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ roomId, timestamp: targetTs }),
      });
    },
    [authHeaders, readWatermarks, safeApiCall]
  );

  // Auto-mark active visible room as read whenever confirmed events arrive while visible (ignore temp_ optimistic items)
  const activeRoomEvents = selectedRoomId ? eventsByRoom[selectedRoomId] || [] : [];
  let activeRoomLatestTs = 0;
  for (let i = activeRoomEvents.length - 1; i >= 0; i -= 1) {
    const ev = activeRoomEvents[i];
    if (!ev.eventId.startsWith('temp_') && ev.senderId !== currentUser?.userId) {
      activeRoomLatestTs = ev.timestamp;
      break;
    }
  }
  const activeRoomObj = rooms.find((r) => r.roomId === selectedRoomId);
  const activeRoomMyWatermark =
    selectedRoomId && currentUser ? readWatermarks[selectedRoomId]?.[currentUser.userId] || 0 : 0;

  useEffect(() => {
    if (!authenticated || !currentUser || !selectedRoomId || !isChatPaneActive) return;
    const syncRead = () => {
      if (document.visibilityState !== 'visible') return;
      if (
        (activeRoomObj && activeRoomObj.unreadCount > 0) ||
        activeRoomLatestTs > activeRoomMyWatermark
      ) {
        markRoomAsRead(selectedRoomId, activeRoomLatestTs).catch(() => {});
      }
    };
    syncRead();
    document.addEventListener('visibilitychange', syncRead);
    return () => document.removeEventListener('visibilitychange', syncRead);
  }, [
    authenticated,
    currentUser?.userId,
    selectedRoomId,
    isChatPaneActive,
    activeRoomLatestTs,
    activeRoomMyWatermark,
    activeRoomObj?.unreadCount,
    markRoomAsRead,
  ]);

  // Real visibility-aware presence heartbeat every 45 seconds
  useEffect(() => {
    if (!authenticated || !currentUser) return;
    let cancelled = false;
    const sendHeartbeat = async (presence: UserProfile['presence']) => {
      if (cancelled) return;
      const { ok, data } = await safeApiCall<{ users?: UserProfile[]; user?: UserProfile }>(
        '/api/users/heartbeat',
        {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ presence }),
        }
      );
      if (!cancelled && ok && data) {
        if (Array.isArray(data.users)) {
          setUsers(data.users);
        }
        if (data.user) {
          setCurrentUser((prev) => (prev && prev.userId === data.user!.userId ? data.user! : prev));
        }
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat('online').catch(() => {});
      }
    };

    if (document.visibilityState === 'visible') {
      sendHeartbeat('online').catch(() => {});
    }

    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat('online').catch(() => {});
      }
    }, 45000);

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [authenticated, currentUser?.userId, authHeaders, safeApiCall]);

  // Poll WebRTC signals over HTTP when WebSockets are unavailable (Vercel serverless)
  const joinedCallRoomIdsKey = useMemo(() => {
    if (!currentUser) return '';
    return Object.entries(callsByRoom)
      .filter(([, list]) => list.some((p) => p.userId === currentUser.userId))
      .map(([rId]) => rId)
      .sort()
      .join(',');
  }, [callsByRoom, currentUser]);

  useEffect(() => {
    if (!authenticated || !currentUser || wsConnected || !joinedCallRoomIdsKey) {
      return;
    }
    const activeCallRooms = joinedCallRoomIdsKey.split(',').filter(Boolean);
    if (activeCallRooms.length === 0) return;

    let stopped = false;
    const pollSignals = async () => {
      if (stopped || document.visibilityState !== 'visible') return;
      for (const rId of activeCallRooms) {
        try {
          const since = lastSignalTsRef.current;
          const res = await fetch(
            `/api/webrtc/signals?roomId=${encodeURIComponent(rId)}&since=${since}`,
            { headers: authHeaders() }
          );
          if (!res.ok) continue;
          const data = (await res.json()) as { signals?: WebRtcSignalPacket[] };
          const list = Array.isArray(data.signals) ? data.signals : [];
          for (const sig of list) {
            if (seenSignalIdsRef.current.has(sig.signalId)) continue;
            seenSignalIdsRef.current.add(sig.signalId);
            if (sig.timestamp > lastSignalTsRef.current) {
              lastSignalTsRef.current = sig.timestamp;
            }
            webrtcListenersRef.current.forEach((fn) => {
              try {
                fn(sig);
              } catch {}
            });
          }
        } catch {}
      }
    };

    pollSignals();
    const id = setInterval(pollSignals, 1200);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [authenticated, currentUser, wsConnected, joinedCallRoomIdsKey, authHeaders]);

  const sendTypingIndicator = useCallback(
    (isTyping: boolean) => {
      const user = currentUserRef.current;
      const roomId = selectedRoomIdRef.current;
      if (!user || !roomId) return;
      const now = Date.now();
      const prev = lastTypingSentRef.current;
      if (
        prev.roomId === roomId &&
        prev.isTyping === isTyping &&
        (!isTyping || now - prev.ts < 1800)
      ) {
        return;
      }
      lastTypingSentRef.current = { roomId, isTyping, ts: now };

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        try {
          wsRef.current.send(
            JSON.stringify({
              type: 'typing',
              roomId,
              userId: user.userId,
              isTyping,
            })
          );
          return;
        } catch {}
      }
      fetch('/api/rooms/typing', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ roomId, isTyping }),
      }).catch(() => {});
    },
    [authHeaders]
  );

  const updateCurrentUserProfile = useCallback(
    async (patch: Partial<UserProfile> & { userId?: string }) => {
      const targetId = patch.userId || currentUser?.userId;
      if (targetId) {
        setUsers((prev) => prev.map((u) => (u.userId === targetId ? { ...u, ...patch } : u)));
        setViewingProfileUser((prev) =>
          prev && prev.userId === targetId ? { ...prev, ...patch } : prev
        );
        if (currentUser && currentUser.userId === targetId) {
          setCurrentUser((prev) => (prev ? { ...prev, ...patch } : prev));
        }
      }
      const { ok, data: updated } = await safeApiCall<UserProfile>('/api/users/profile', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(patch),
      });
      if (ok && updated && updated.userId) {
        setUsers((prev) => {
          const exists = prev.some((u) => u.userId === updated.userId);
          return exists
            ? prev.map((u) => (u.userId === updated.userId ? updated : u))
            : [...prev, updated];
        });
        setViewingProfileUser((prev) => (prev && prev.userId === updated.userId ? updated : prev));
        setCurrentUser((prev) => (prev && prev.userId === updated.userId ? updated : prev));
        const nextSaved = savedAccountsRef.current.map((acc) =>
          acc.userId === updated.userId
            ? {
                ...acc,
                displayName: updated.displayName,
                avatarColor: updated.avatarColor,
              }
            : acc
        );
        savedAccountsRef.current = nextSaved;
        setSavedAccounts(nextSaved);
        saveSessionVault({ activeToken: authTokenRef.current, savedAccounts: nextSaved }).catch(
          () => {}
        );
      }
    },
    [authHeaders, currentUser, safeApiCall]
  );

  const adminCreateUser = useCallback(
    async (params: {
      username: string;
      displayName?: string;
      password?: string;
      powerLevel?: number;
      roleIds?: string[];
    }): Promise<UserProfile> => {
      const { ok, data } = await safeApiCall<{
        ok?: boolean;
        error?: string;
        user?: UserProfile;
        users?: UserProfile[];
        spaces?: SpaceItem[];
        rooms?: RoomItem[];
        verificationLogs?: VerificationLog[];
        dbStatus?: DatabaseStatusInfo;
      }>('/api/admin/users/create', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(params),
      });
      if (!ok || !data?.user) {
        throw new Error(data?.error || 'Failed to create user account');
      }
      if (data.users) setUsers(data.users);
      if (data.spaces) setSpaces(data.spaces);
      if (data.rooms) setRooms(data.rooms);
      if (data.verificationLogs) setVerificationLogs(data.verificationLogs);
      if (data.dbStatus) setDbStatus(data.dbStatus);
      return data.user;
    },
    [authHeaders, safeApiCall]
  );

  const deleteUserById = useCallback(
    async (userId: string) => {
      setUsers((prev) => prev.filter((u) => u.userId !== userId));
      const { ok, data } = await safeApiCall<{
        users?: UserProfile[];
        spaces?: SpaceItem[];
        rooms?: RoomItem[];
        dbStatus?: DatabaseStatusInfo;
      }>('/api/users/delete', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ userId }),
      });
      if (ok && data) {
        if (data.users) setUsers(data.users);
        if (data.spaces) setSpaces(data.spaces);
        if (data.rooms) setRooms(data.rooms);
        if (data.dbStatus) setDbStatus(data.dbStatus);
      }
    },
    [authHeaders, safeApiCall]
  );

  const moderateMember = useCallback(
    async (params: {
      targetUserId: string;
      scope: 'room' | 'space' | 'global';
      targetId?: string;
      action: 'kick' | 'ban' | 'unban' | 'add';
      reason?: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      const { ok, data } = await safeApiCall<{
        ok?: boolean;
        error?: string;
        users?: UserProfile[];
        spaces?: SpaceItem[];
        rooms?: RoomItem[];
        verificationLogs?: VerificationLog[];
        dbStatus?: DatabaseStatusInfo;
      }>('/api/moderation', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(params),
      });
      if (!ok || !data?.ok) {
        return { ok: false, error: data?.error || 'Moderation action failed' };
      }
      if (data.users) setUsers(data.users);
      if (data.spaces) setSpaces(data.spaces);
      if (data.rooms) setRooms(data.rooms);
      if (data.verificationLogs) setVerificationLogs(data.verificationLogs);
      if (data.dbStatus) setDbStatus(data.dbStatus);
      return { ok: true };
    },
    [authHeaders, safeApiCall]
  );

  const upsertRole = useCallback(
    async (role: ServerRole) => {
      setRoles((prev) => {
        const exists = prev.some((r) => r.roleId === role.roleId);
        return exists ? prev.map((r) => (r.roleId === role.roleId ? role : r)) : [...prev, role];
      });
      const { ok, data } = await safeApiCall<{ roles?: ServerRole[] }>('/api/roles', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(role),
      });
      if (ok && data?.roles) {
        setRoles(data.roles);
      }
    },
    [authHeaders, safeApiCall]
  );

  const deleteRoleById = useCallback(
    async (roleId: string) => {
      const { ok, data } = await safeApiCall<{
        roles?: ServerRole[];
        users?: UserProfile[];
      }>('/api/roles/delete', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ roleId }),
      });
      if (ok && data) {
        if (data.roles) setRoles(data.roles);
        if (data.users) setUsers(data.users);
      }
    },
    [authHeaders, safeApiCall]
  );

  const createCustomSticker = useCallback(
    async (params: { packName: string; name: string; shortcode?: string; svgOrUrl: string }) => {
      const { ok, data } = await safeApiCall<{
        stickers?: StickerItem[];
        dbStatus?: DatabaseStatusInfo;
      }>('/api/stickers', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(params),
      });
      if (ok && data) {
        if (data.stickers) setStickers(data.stickers);
        if (data.dbStatus) setDbStatus(data.dbStatus);
      }
    },
    [authHeaders, safeApiCall]
  );

  const deleteCustomSticker = useCallback(
    async (stickerId: string) => {
      const { ok, data } = await safeApiCall<{
        stickers?: StickerItem[];
        dbStatus?: DatabaseStatusInfo;
      }>('/api/stickers/delete', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ stickerId }),
      });
      if (ok && data) {
        if (data.stickers) setStickers(data.stickers);
        if (data.dbStatus) setDbStatus(data.dbStatus);
      }
    },
    [authHeaders, safeApiCall]
  );

  const createCustomGif = useCallback(
    async (params: { title: string; category: string; url: string }) => {
      const { ok, data } = await safeApiCall<{ gifs?: GifItem[] }>('/api/gifs', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(params),
      });
      if (ok && data?.gifs) {
        setGifs(data.gifs);
      }
    },
    [authHeaders, safeApiCall]
  );

  const deleteCustomGif = useCallback(
    async (gifId: string) => {
      const { ok, data } = await safeApiCall<{ gifs?: GifItem[] }>('/api/gifs/delete', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ gifId }),
      });
      if (ok && data?.gifs) {
        setGifs(data.gifs);
      }
    },
    [authHeaders, safeApiCall]
  );

  const configureDatabase = useCallback(
    async (params: {
      driver: DatabaseDriverType;
      postgresUrl?: string;
      mysqlUrl?: string;
    }): Promise<{ ok: boolean; message: string }> => {
      const { ok, data } = await safeApiCall<{
        ok?: boolean;
        message?: string;
        error?: string;
        dbStatus?: DatabaseStatusInfo;
      }>('/api/admin/db/config', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(params),
      });
      if (data?.dbStatus) setDbStatus(data.dbStatus);
      await refreshScopedBootstrap();
      return {
        ok: Boolean(ok && data?.ok),
        message: data?.message || data?.error || 'Database updated',
      };
    },
    [authHeaders, refreshScopedBootstrap, safeApiCall]
  );

  const testPostgresConnection = useCallback(
    async (
      postgresUrl?: string
    ): Promise<{
      ok: boolean;
      latencyMs?: number;
      version?: string;
      isNeon?: boolean;
      maskedUrl?: string;
      message: string;
    }> => {
      const { ok, data } = await safeApiCall<{
        ok?: boolean;
        latencyMs?: number;
        version?: string;
        isNeon?: boolean;
        maskedUrl?: string;
        message?: string;
        error?: string;
        dbStatus?: DatabaseStatusInfo;
      }>('/api/admin/db/test', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ postgresUrl }),
      });
      if (data?.dbStatus) setDbStatus(data.dbStatus);
      return {
        ok: Boolean(ok && data?.ok),
        latencyMs: data?.latencyMs,
        version: data?.version,
        isNeon: data?.isNeon,
        maskedUrl: data?.maskedUrl,
        message: data?.message || data?.error || 'Connection test finished',
      };
    },
    [authHeaders, safeApiCall]
  );

  const syncRemoteDatabase = useCallback(
    async (direction: 'push' | 'pull'): Promise<{ ok: boolean; message: string }> => {
      const { ok, data } = await safeApiCall<{
        ok?: boolean;
        message?: string;
        error?: string;
        dbStatus?: DatabaseStatusInfo;
      }>('/api/admin/db/sync', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ direction }),
      });
      if (data?.dbStatus) setDbStatus(data.dbStatus);
      if (ok && direction === 'pull') {
        await refreshScopedBootstrap();
      }
      return {
        ok: Boolean(ok && data?.ok),
        message: data?.message || data?.error || 'Sync failed',
      };
    },
    [authHeaders, refreshScopedBootstrap, safeApiCall]
  );

  const migrateDatabaseEngine = useCallback(
    async (params: {
      sourceDriver: DatabaseDriverType;
      targetDriver: DatabaseDriverType;
      postgresUrl?: string;
      mysqlUrl?: string;
      switchActiveToTarget?: boolean;
    }): Promise<{ ok: boolean; message: string; receipt?: DatabaseMigrationReceipt }> => {
      const { ok, data } = await safeApiCall<{
        ok?: boolean;
        message?: string;
        error?: string;
        receipt?: DatabaseMigrationReceipt;
        status?: DatabaseStatusInfo;
        dbStatus?: DatabaseStatusInfo;
      }>('/api/admin/db/migrate', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(params),
      });
      if (data?.status) setDbStatus(data.status);
      if (data?.dbStatus) setDbStatus(data.dbStatus);
      await refreshScopedBootstrap();
      return {
        ok: Boolean(ok && data?.ok),
        message: data?.message || data?.error || 'Database migration complete',
        receipt: data?.receipt,
      };
    },
    [authHeaders, refreshScopedBootstrap, safeApiCall]
  );

  const importDatabaseSnapshot = useCallback(
    async (params: {
      snapshot: Record<string, unknown>;
      targetDriver?: DatabaseDriverType;
    }): Promise<{ ok: boolean; message: string; receipt?: DatabaseMigrationReceipt }> => {
      const { ok, data } = await safeApiCall<{
        ok?: boolean;
        message?: string;
        error?: string;
        receipt?: DatabaseMigrationReceipt;
        status?: DatabaseStatusInfo;
        dbStatus?: DatabaseStatusInfo;
      }>('/api/admin/db/import', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(params),
      });
      if (data?.status) setDbStatus(data.status);
      if (data?.dbStatus) setDbStatus(data.dbStatus);
      await refreshScopedBootstrap();
      return {
        ok: Boolean(ok && data?.ok),
        message: data?.message || data?.error || 'Snapshot imported',
        receipt: data?.receipt,
      };
    },
    [authHeaders, refreshScopedBootstrap, safeApiCall]
  );

  const reorderRoomsAndCategories = useCallback(
    async (params: {
      spaceId?: string;
      roomOrders?: Array<{
        roomId: string;
        sortOrder: number;
        category?: string;
        categoryOrder?: number;
      }>;
      categoryLevels?: Record<string, number>;
      customCategories?: string[];
    }) => {
      const { ok, data } = await safeApiCall<{
        rooms?: RoomItem[];
        spaces?: SpaceItem[];
      }>('/api/rooms/reorder', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(params),
      });
      if (ok && data) {
        if (data.rooms) setRooms(data.rooms);
        if (data.spaces) setSpaces(data.spaces);
      }
    },
    [authHeaders, safeApiCall]
  );

  const updateSecurityPolicy = useCallback(
    async (patch: Partial<ServerSecurityPolicy>): Promise<ServerSecurityPolicy | null> => {
      setSecurityPolicy((prev) => (prev ? { ...prev, ...patch } : prev));
      const { ok, data } = await safeApiCall<{
        securityPolicy?: ServerSecurityPolicy;
        dbStatus?: DatabaseStatusInfo;
      }>('/api/admin/security-policy', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(patch),
      });
      if (!ok || !data) return null;
      if (data.securityPolicy) setSecurityPolicy(data.securityPolicy);
      if (data.dbStatus) setDbStatus(data.dbStatus);
      return data.securityPolicy || null;
    },
    [authHeaders, safeApiCall]
  );

  const submitJoinRequest = useCallback(
    async (params: {
      targetType: 'server' | 'space' | 'room';
      targetId: string;
      targetName?: string;
      reason?: string;
    }): Promise<JoinRequestItem | null> => {
      const { ok, data } = await safeApiCall<{
        joinRequest?: JoinRequestItem;
        request?: JoinRequestItem;
        joinRequests?: JoinRequestItem[];
      }>('/api/join-requests', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          targetType: params.targetType,
          targetId: params.targetId,
          message: params.reason,
        }),
      });
      if (!ok || !data) return null;
      if (data.joinRequests) setJoinRequests(data.joinRequests);
      await refreshScopedBootstrap();
      return data.joinRequest || data.request || null;
    },
    [authHeaders, refreshScopedBootstrap, safeApiCall]
  );

  const resolveJoinRequest = useCallback(
    async (requestId: string, decision: 'approved' | 'rejected'): Promise<boolean> => {
      const { ok, data } = await safeApiCall<{
        ok?: boolean;
        joinRequests?: JoinRequestItem[];
        users?: UserProfile[];
        spaces?: SpaceItem[];
        rooms?: RoomItem[];
      }>('/api/admin/join-requests/resolve', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ requestId, decision }),
      });
      if (!ok || !data) return false;
      if (data.joinRequests) setJoinRequests(data.joinRequests);
      if (data.users) setUsers(data.users);
      if (data.spaces) setSpaces(data.spaces);
      if (data.rooms) setRooms(data.rooms);
      await refreshScopedBootstrap();
      return Boolean(data.ok);
    },
    [authHeaders, refreshScopedBootstrap, safeApiCall]
  );

  const runAdminSqlQuery = useCallback(
    async (
      sql: string
    ): Promise<{ columns: string[]; rows: Record<string, unknown>[]; error?: string }> => {
      const { data } = await safeApiCall<{
        columns?: string[];
        rows?: Record<string, unknown>[];
        error?: string;
        dbStatus?: DatabaseStatusInfo;
      }>('/api/admin/db/query', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ sql }),
      });
      if (data?.dbStatus) setDbStatus(data.dbStatus);
      return {
        columns: data?.columns || [],
        rows: data?.rows || [],
        error: data?.error,
      };
    },
    [authHeaders, safeApiCall]
  );

  const openContextMenu = useCallback((target: CustomContextMenuTarget) => {
    setContextMenu(target);
  }, []);

  const closeContextMenu = useCallback(() => {
    setContextMenu(null);
  }, []);

  // Initialize or load per-device Post-Quantum Hybrid (ML-KEM-1024 + P-384 + ML-DSA-87 + ECDH P-256) bundle in non-extractable WebCrypto vault
  useEffect(() => {
    let active = true;
    async function ensureDeviceEcdhKeys() {
      if (!currentUser) {
        deviceKeyBundleRef.current = null;
        setDeviceKeyBundle(null);
        return;
      }
      roomSecretsRef.current = await loadRoomSecretsVault(currentUser.userId);
      let bundle = await loadDevicePqVaultBundle(currentUser.userId);

      if (
        !bundle ||
        !bundle.publicKeyJwk?.x ||
        !bundle.privateKeyJwk?.d ||
        !bundle.pqKemPublicKeyB64 ||
        !bundle.pqKemSecretKeyB64 ||
        !bundle.pqDsaPublicKeyB64 ||
        !bundle.pqDsaSecretKeyB64
      ) {
        bundle = await generateDeviceEcdhKeyBundle(currentUser.deviceId || 'TIZI_WEB');
        await saveDevicePqVaultBundle(currentUser.userId, bundle).catch(() => {});
      }

      if (!active) return;
      deviceKeyBundleRef.current = bundle;
      setDeviceKeyBundle(bundle);

      if (
        !currentUser.ecdhPublicKeyJwk ||
        !currentUser.pqKemPublicKeyB64 ||
        !currentUser.pqDsaPublicKeyB64 ||
        currentUser.fingerprint !== bundle.fingerprint
      ) {
        await safeApiCall('/api/users/device-key', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({
            userId: currentUser.userId,
            deviceId: bundle.deviceId,
            publicKeyJwk: bundle.publicKeyJwk,
            pqKemPublicKeyB64: bundle.pqKemPublicKeyB64,
            pqDsaPublicKeyB64: bundle.pqDsaPublicKeyB64,
            pqAlgorithm: bundle.pqAlgorithm || PQ_SUITE_LABEL,
            fingerprint: bundle.fingerprint,
          }),
        });
      }

      await syncWrappedRoomKeys(undefined, bundle, currentUser.userId);
    }
    ensureDeviceEcdhKeys().catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUser, authHeaders, safeApiCall, syncWrappedRoomKeys]);

  const rotateDeviceEcdhKeys = useCallback(async () => {
    if (!currentUser) return;
    const nextDeviceId = `TIZI_${currentUser.username.toUpperCase().slice(0, 6)}_${Math.random()
      .toString(16)
      .slice(2, 6)
      .toUpperCase()}`;
    const bundle = await generateDeviceEcdhKeyBundle(nextDeviceId);
    await saveDevicePqVaultBundle(currentUser.userId, bundle).catch(() => {});
    deviceKeyBundleRef.current = bundle;
    wrappedPeersRef.current.clear();
    unwrappedEnvelopeTagsRef.current.clear();
    setDeviceKeyBundle(bundle);
    const { ok, data } = await safeApiCall<{ user?: UserProfile; users?: UserProfile[] }>(
      '/api/users/device-key',
      {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          userId: currentUser.userId,
          deviceId: bundle.deviceId,
          publicKeyJwk: bundle.publicKeyJwk,
          pqKemPublicKeyB64: bundle.pqKemPublicKeyB64,
          pqDsaPublicKeyB64: bundle.pqDsaPublicKeyB64,
          pqAlgorithm: bundle.pqAlgorithm || PQ_SUITE_LABEL,
          fingerprint: bundle.fingerprint,
        }),
      }
    );
    if (ok && data?.user) {
      setCurrentUser(data.user);
      if (Array.isArray(data.users)) {
        setUsers(data.users);
      }
    }
  }, [currentUser, authHeaders, safeApiCall]);

  const sendWebRtcSignal = useCallback(
    async (packet: Omit<WebRtcSignalPacket, 'signalId' | 'timestamp'>) => {
      await safeApiCall('/api/webrtc/signal', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(packet),
      });
    },
    [authHeaders, safeApiCall]
  );

  const subscribeWebRtcSignals = useCallback((listener: (packet: WebRtcSignalPacket) => void) => {
    webrtcListenersRef.current.add(listener);
    return () => {
      webrtcListenersRef.current.delete(listener);
    };
  }, []);

  const loadOlderRoomMessages = useCallback(
    async (roomId: string, limit = 25): Promise<{ loadedCount: number; hasMore: boolean }> => {
      const existing = eventsByRoom[roomId] || [];
      const oldestTs =
        existing.length > 0 ? Math.min(...existing.map((e) => e.timestamp)) : undefined;
      const { ok, data } = await safeApiCall<PaginatedEventsResponse>('/api/rooms/events/page', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          roomId,
          beforeTimestamp: oldestTs,
          limit,
        }),
      });
      if (!ok || !data || !Array.isArray(data.events)) {
        return { loadedCount: 0, hasMore: false };
      }
      await decryptAndCacheEvents(data.events);
      setRoomHasMoreHistory((prev) => ({ ...prev, [roomId]: Boolean(data.hasMore) }));
      let addedCount = 0;
      setEventsByRoom((prev) => {
        const currentList = prev[roomId] || [];
        const existingIds = new Set(currentList.map((e) => e.eventId));
        const freshOlder = data.events.filter((e) => !existingIds.has(e.eventId));
        addedCount = freshOlder.length;
        const merged = [...freshOlder, ...currentList].sort((a, b) => a.timestamp - b.timestamp);
        return { ...prev, [roomId]: merged };
      });
      return { loadedCount: addedCount, hasMore: Boolean(data.hasMore) };
    },
    [eventsByRoom, authHeaders, safeApiCall, decryptAndCacheEvents]
  );

  const value = useMemo<CinnyNodeContextValue>(
    () => ({
      loading,
      authenticated,
      authToken,
      savedAccounts,
      wsConnected,
      currentUser,
      users,
      spaces,
      rooms,
      roles,
      stickers,
      gifs,
      dbStatus,
      securityPolicy,
      joinRequests,
      discoverableSpaces,
      discoverableRooms,
      effectivePermissions,
      eventsByRoom,
      decryptedMap,
      verificationLogs,
      selectedSpaceId,
      selectedRoomId,
      activeTab,
      showMembersDrawer,
      messageLayout,
      activeTheme,
      themeId,
      replyingToEvent,
      editingEvent,
      forwardingEvent,
      inspectedEvent,
      verifyingUser,
      viewingProfileUser,
      isSettingsOpen,
      isCreateRoomOpen,
      isCreateSpaceOpen,
      isRoomSettingsOpen,
      isSpaceSettingsOpen,
      isAccountSwitcherOpen,
      isSessionSecurityOpen,
      isQuickSwitcherOpen,
      typingByRoom,
      readWatermarks,
      callsByRoom,
      contextMenu,
      registerAccount,
      loginAccount,
      resetPasswordAccount,
      switchAccount,
      removeSavedAccount,
      logoutAccount,
      revokeSessions,
      setSelectedSpaceId,
      setSelectedRoomId,
      setActiveTab,
      setShowMembersDrawer,
      setMessageLayout,
      setThemeId,
      setReplyingToEvent,
      setEditingEvent,
      setForwardingEvent,
      setInspectedEvent,
      setVerifyingUser,
      setViewingProfileUser,
      setIsSettingsOpen,
      setIsCreateRoomOpen,
      setIsCreateSpaceOpen,
      setIsRoomSettingsOpen,
      setIsSpaceSettingsOpen,
      setIsAccountSwitcherOpen,
      setIsSessionSecurityOpen,
      setIsQuickSwitcherOpen,
      openContextMenu,
      closeContextMenu,
      sendMessage,
      retrySendMessage,
      sendVoiceMessage,
      createPoll,
      votePoll,
      closePoll,
      toggleBookmarkEvent,
      forwardMessageToRoom,
      joinOrUpdateRoomCall,
      leaveRoomCall,
      chatFontScale,
      setChatFontScale,
      messageSpacing,
      setMessageSpacing,
      reducedMotion,
      setReducedMotion,
      highContrast,
      setHighContrast,
      noiseSuppression,
      setNoiseSuppression,
      echoCancellation,
      setEchoCancellation,
      inputVolume,
      setInputVolume,
      outputVolume,
      setOutputVolume,
      accentColor,
      setAccentColor,
      leftPanelWidth,
      setLeftPanelWidth,
      rightDrawerWidth,
      setRightDrawerWidth,
      toggleFavoriteRoom,
      editMessage,
      deleteMessage,
      toggleReaction,
      togglePinEvent,
      rotateRoomRatchet,
      updateRoomTopic,
      updateRoomSettings,
      deleteRoomById,
      createRoom,
      startDirectMessage,
      joinRoom,
      createSpace,
      updateSpaceSettings,
      deleteSpaceById,
      reorderRoomsAndCategories,
      updateSecurityPolicy,
      submitJoinRequest,
      resolveJoinRequest,
      migrateDatabaseEngine,
      importDatabaseSnapshot,
      verifyUserDevice,
      sendTypingIndicator,
      markRoomAsRead,
      isChatPaneActive,
      setIsChatPaneActive,
      updateCurrentUserProfile,
      updateProfile: updateCurrentUserProfile,
      adminCreateUser,
      logout: logoutAccount,
      deleteUserById,
      moderateMember,
      upsertRole,
      deleteRoleById,
      createCustomSticker,
      deleteCustomSticker,
      createCustomGif,
      deleteCustomGif,
      configureDatabase,
      testPostgresConnection,
      syncRemoteDatabase,
      runAdminSqlQuery,
      deviceKeyBundle,
      rotateDeviceEcdhKeys,
      sendWebRtcSignal,
      subscribeWebRtcSignals,
      roomHasMoreHistory,
      loadOlderRoomMessages,
    }),
    [
      loading,
      authenticated,
      authToken,
      savedAccounts,
      wsConnected,
      currentUser,
      users,
      spaces,
      rooms,
      roles,
      stickers,
      gifs,
      dbStatus,
      securityPolicy,
      joinRequests,
      discoverableSpaces,
      discoverableRooms,
      effectivePermissions,
      eventsByRoom,
      decryptedMap,
      verificationLogs,
      selectedSpaceId,
      selectedRoomId,
      activeTab,
      showMembersDrawer,
      messageLayout,
      activeTheme,
      themeId,
      replyingToEvent,
      editingEvent,
      forwardingEvent,
      inspectedEvent,
      verifyingUser,
      viewingProfileUser,
      isSettingsOpen,
      isCreateRoomOpen,
      isCreateSpaceOpen,
      isRoomSettingsOpen,
      isSpaceSettingsOpen,
      isAccountSwitcherOpen,
      isSessionSecurityOpen,
      isQuickSwitcherOpen,
      typingByRoom,
      readWatermarks,
      callsByRoom,
      contextMenu,
      chatFontScale,
      messageSpacing,
      reducedMotion,
      highContrast,
      noiseSuppression,
      echoCancellation,
      inputVolume,
      outputVolume,
      accentColor,
      leftPanelWidth,
      setLeftPanelWidth,
      rightDrawerWidth,
      setRightDrawerWidth,
      toggleFavoriteRoom,
      registerAccount,
      loginAccount,
      resetPasswordAccount,
      switchAccount,
      removeSavedAccount,
      logoutAccount,
      revokeSessions,
      openContextMenu,
      closeContextMenu,
      sendMessage,
      retrySendMessage,
      sendVoiceMessage,
      createPoll,
      votePoll,
      closePoll,
      toggleBookmarkEvent,
      forwardMessageToRoom,
      joinOrUpdateRoomCall,
      leaveRoomCall,
      editMessage,
      deleteMessage,
      toggleReaction,
      togglePinEvent,
      rotateRoomRatchet,
      updateRoomTopic,
      updateRoomSettings,
      deleteRoomById,
      createRoom,
      startDirectMessage,
      joinRoom,
      createSpace,
      updateSpaceSettings,
      deleteSpaceById,
      reorderRoomsAndCategories,
      updateSecurityPolicy,
      submitJoinRequest,
      resolveJoinRequest,
      migrateDatabaseEngine,
      importDatabaseSnapshot,
      verifyUserDevice,
      sendTypingIndicator,
      markRoomAsRead,
      isChatPaneActive,
      updateCurrentUserProfile,
      adminCreateUser,
      deleteUserById,
      moderateMember,
      upsertRole,
      deleteRoleById,
      createCustomSticker,
      deleteCustomSticker,
      createCustomGif,
      deleteCustomGif,
      configureDatabase,
      testPostgresConnection,
      syncRemoteDatabase,
      runAdminSqlQuery,
      deviceKeyBundle,
      rotateDeviceEcdhKeys,
      sendWebRtcSignal,
      subscribeWebRtcSignals,
      roomHasMoreHistory,
      loadOlderRoomMessages,
    ]
  );

  return <CinnyNodeContext.Provider value={value}>{children}</CinnyNodeContext.Provider>;
}

export function useCinnyNode() {
  const ctx = useContext(CinnyNodeContext);
  if (!ctx) {
    throw new Error('useCinnyNode must be used within a CinnyNodeProvider');
  }
  return ctx;
}
