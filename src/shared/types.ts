export interface EncryptedWirePayload {
  algorithm: 'tizi.pq.hybrid.v2' | 'm.megolm.v1.aes-sha2';
  sessionId: string;
  ratchetIndex: number;
  senderDeviceId: string;
  senderKeyFingerprint: string;
  iv: string;
  ciphertext: string;
  aad: string;
  mac: string;
  msgSalt?: string;
  pqSignatureB64?: string;
  senderDsaPublicKeyB64?: string;
  keyExchangeSuite?: string;
}

export interface SasEmojiItem {
  emoji: string;
  name: string;
  code: number;
}

export interface RolePermissions {
  sendMessages: boolean;
  sendStickersGifs: boolean;
  attachFiles: boolean;
  pinMessages: boolean;
  deleteOthersMessages: boolean;
  manageRooms: boolean;
  manageRoles: boolean;
  kickBanMembers: boolean;
  changeBanners: boolean;
  adminPanel: boolean;
}

export interface ServerRole {
  roleId: string;
  name: string;
  color: string;
  powerLevel: number;
  isDefault?: boolean;
  permissions: RolePermissions;
}

export type PresenceState = 'online' | 'idle' | 'away' | 'dnd' | 'offline';

export interface UserProfile {
  userId: string;
  username: string;
  displayName: string;
  pronouns?: string;
  avatarColor: string;
  avatarUrl?: string;
  bannerUrl?: string;
  bannerGradient?: string;
  bio?: string;
  statusEmoji?: string;
  statusText: string;
  statusMessage?: string;
  presence: PresenceState;
  deviceId: string;
  fingerprint: string;
  ecdhPublicKeyJwk?: JsonWebKey;
  pqKemPublicKeyB64?: string;
  pqDsaPublicKeyB64?: string;
  pqAlgorithm?: string;
  verified: boolean;
  powerLevel: number;
  roleIds: string[];
  customAccentColor?: string;
  banned?: boolean;
  approvalStatus?: 'approved' | 'pending' | 'rejected';
  lastSeenAt?: number;
  createdAt: number;
}

export interface DeviceEcdhKeyBundle {
  deviceId: string;
  publicKeyJwk: JsonWebKey;
  privateKeyJwk: JsonWebKey;
  pqKemPublicKeyB64?: string;
  pqKemSecretKeyB64?: string;
  pqDsaPublicKeyB64?: string;
  pqDsaSecretKeyB64?: string;
  pqAlgorithm?: string;
  fingerprint: string;
  createdAt: number;
}

export interface WrappedRoomKeyEnvelope {
  roomId: string;
  sessionId: string;
  ratchetIndex: number;
  senderUserId: string;
  senderDeviceId: string;
  senderPublicKeyJwk: JsonWebKey;
  senderDsaPublicKeyB64?: string;
  recipientUserId: string;
  recipientDeviceId: string;
  iv: string;
  wrappedKeyCiphertext: string;
  pqCiphertextB64?: string;
  pqSignatureB64?: string;
  keyExchangeSuite?: string;
  mac: string;
  timestamp: number;
}

export interface WebRtcSignalPacket {
  signalId: string;
  roomId: string;
  fromUserId: string;
  fromDeviceId: string;
  toUserId: string;
  signalType: 'offer' | 'answer' | 'ice-candidate' | 'peer-ready' | 'peer-leave';
  sdp?: string;
  candidate?: {
    candidate: string;
    sdpMid?: string | null;
    sdpMLineIndex?: number | null;
  };
  timestamp: number;
}

export interface PaginatedEventsResponse {
  roomId: string;
  events: TimelineEvent[];
  totalCount: number;
  hasMore: boolean;
  nextCursor: number | null;
}

export interface SpaceItem {
  spaceId: string;
  name: string;
  alias: string;
  topic: string;
  avatarText: string;
  avatarUrl?: string;
  bannerUrl?: string;
  bannerGradient?: string;
  ownerId: string;
  joinRule?: 'public' | 'invite' | 'restricted';
  customCategories?: string[];
  categoryLevels?: Record<string, number>;
  roomIds: string[];
  memberIds: string[];
  bannedUserIds?: string[];
  createdAt: number;
}

export interface RoomItem {
  roomId: string;
  spaceId?: string;
  name: string;
  alias: string;
  topic: string;
  category: string;
  sortOrder?: number;
  categoryOrder?: number;
  isDirect: boolean;
  directUserId?: string;
  isEncrypted: boolean;
  isFavorite?: boolean;
  joinRule: 'public' | 'invite' | 'restricted';
  avatarUrl?: string;
  bannerUrl?: string;
  bannerGradient?: string;
  slowmodeSeconds?: number;
  minSendPowerLevel?: number;
  sessionId: string;
  ratchetGeneration: number;
  memberIds: string[];
  bannedUserIds?: string[];
  pinnedEventIds: string[];
  unreadCount: number;
  highlightCount: number;
  lastReadTimestamp?: number;
  createdAt: number;
}

export interface AttachmentMetadata {
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  encryptedSha256: string;
  durationSeconds?: number;
  waveform?: number[];
}

export interface PollOptionItem {
  id: string;
  text: string;
  voterIds: string[];
}

export interface PollData {
  question: string;
  options: PollOptionItem[];
  allowMultiple?: boolean;
  closed?: boolean;
}

export interface CallParticipantState {
  userId: string;
  muted: boolean;
  deafened: boolean;
  cameraOn: boolean;
  screenSharing: boolean;
  speaking?: boolean;
  joinedAt: number;
}

export interface StickerItem {
  stickerId: string;
  packName: string;
  name: string;
  shortcode: string;
  svgOrUrl: string;
  url?: string;
  isCustom?: boolean;
  createdBy?: string;
  createdAt: number;
}

export interface GifItem {
  gifId: string;
  title: string;
  category: string;
  tags?: string[];
  url: string;
  previewUrl?: string;
  width?: number;
  height?: number;
  isCustom?: boolean;
  createdBy?: string;
  createdAt?: number;
}

export interface TimelineEvent {
  eventId: string;
  clientId?: string;
  sendStatus?: 'sending' | 'sent' | 'failed';
  sendError?: string;
  roomId: string;
  senderId: string;
  timestamp: number;
  type?: 'm.room.encrypted' | 'm.room.member' | 'm.room.encryption';
  msgtype:
    | 'm.text'
    | 'm.emote'
    | 'm.notice'
    | 'm.image'
    | 'm.file'
    | 'm.audio'
    | 'm.video'
    | 'm.poll'
    | 'm.sticker'
    | 'm.gif';
  encryptedPayload: EncryptedWirePayload;
  plaintextFallback?: string;
  replyTo?: {
    eventId: string;
    senderId: string;
    previewText: string;
  };
  forwardedFrom?: {
    senderName: string;
    roomName?: string;
    timestamp?: number;
    originalTimestamp?: number;
  };
  pollData?: PollData;
  bookmarkedBy?: string[];
  readBy?: string[];
  reactions: Record<string, string[]>;
  editedAt?: number;
  redacted?: boolean;
  attachment?: AttachmentMetadata;
  stickerData?: StickerItem;
  gifData?: GifItem;
}

export interface VerificationLog {
  id: string;
  timestamp: number;
  actorUserId: string;
  peerUserId: string;
  peerDeviceId: string;
  method: 'sas-7-emoji' | 'fingerprint-qr' | 'megolm-ratchet' | 'admin-action' | 'db-engine' | 'security-gate' | 'moderation';
  status: 'verified' | 'rotated' | 'warning';
  details: string;
}

export type DatabaseDriverType = 'sqlite' | 'postgres' | 'mysql' | 'json';

export interface DatabaseMigrationReceipt {
  migrationId: string;
  sourceDriver: DatabaseDriverType;
  targetDriver: DatabaseDriverType;
  startedAt: number;
  completedAt: number;
  durationMs: number;
  rowsMigrated: Record<string, number>;
  checksumSha256: string;
  status: 'success' | 'failed';
  details: string;
}

export interface ServerSecurityPolicy {
  requireRegistrationKey: boolean;
  registrationKeyHint?: string;
  registrationKeyConfigured: boolean;
  registrationKeyValue?: string;
  requireJoinApproval: boolean;
  autoJoinDefaultRooms: boolean;
  strictRoomIsolation: boolean;
  rateLimitPerMinute: number;
  sessionTtlHours: number;
  updatedAt: number;
}

export interface JoinRequestItem {
  requestId: string;
  userId: string;
  username: string;
  displayName: string;
  avatarColor: string;
  targetType: 'server' | 'space' | 'room';
  targetId: string;
  targetName: string;
  message?: string;
  reason?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
  resolvedAt?: number;
  resolvedBy?: string;
}

export interface DatabaseStatusInfo {
  activeDriver: DatabaseDriverType;
  sqlitePath: string;
  jsonPath: string;
  postgresUrlMasked?: string;
  mysqlUrlMasked?: string;
  postgresTarget?: string;
  postgresMode?: 'remote-pool' | 'embedded-local' | 'disconnected';
  mysqlTarget?: string;
  mysqlMode?: 'remote-pool' | 'embedded-local' | 'disconnected';
  isNeon?: boolean;
  isServerless?: boolean;
  postgresEnvConfigured?: boolean;
  ephemeralWarning?: boolean;
  postgresLatencyMs?: number;
  postgresVersion?: string;
  sqliteSizeBytes?: number;
  jsonSizeBytes?: number;
  postgresConnected: boolean;
  mysqlConnected: boolean;
  sqliteConnected: boolean;
  jsonConnected: boolean;
  lastSyncAt: number;
  engineVersion: string;
  storageBytes: number;
  lastMigration?: DatabaseMigrationReceipt;
  tableCounts: {
    users: number;
    sessions: number;
    spaces: number;
    rooms: number;
    events: number;
    roles: number;
    stickers: number;
    audit_logs: number;
    join_requests?: number;
  };
}

export interface DiscoverableSpaceSummary {
  spaceId: string;
  name: string;
  alias: string;
  topic: string;
  avatarText: string;
  avatarUrl?: string;
  joinRule?: 'public' | 'invite' | 'restricted';
  memberCount: number;
  isMember?: boolean;
  hasPendingRequest?: boolean;
}

export interface DiscoverableRoomSummary {
  roomId: string;
  spaceId?: string;
  name: string;
  alias: string;
  topic: string;
  category: string;
  joinRule: 'public' | 'invite' | 'restricted';
  isEncrypted: boolean;
  memberCount: number;
  isMember?: boolean;
  hasPendingRequest?: boolean;
  avatarUrl?: string;
}

export interface BootstrapResponse {
  authenticated: boolean;
  currentUser: UserProfile | null;
  users: UserProfile[];
  spaces: SpaceItem[];
  rooms: RoomItem[];
  roles: ServerRole[];
  stickers: StickerItem[];
  gifs: GifItem[];
  eventsByRoom: Record<string, TimelineEvent[]>;
  readWatermarks?: Record<string, Record<string, number>>;
  typingByRoom?: Record<string, string[]>;
  callsByRoom?: Record<string, CallParticipantState[]>;
  verificationLogs: VerificationLog[];
  dbStatus: DatabaseStatusInfo;
  securityPolicy?: ServerSecurityPolicy;
  joinRequests?: JoinRequestItem[];
  discoverableSpaces?: DiscoverableSpaceSummary[];
  discoverableRooms?: DiscoverableRoomSummary[];
  revision?: number;
}

export interface CustomContextMenuTarget {
  x: number;
  y: number;
  kind: 'message' | 'room' | 'space' | 'member' | 'global';
  event?: TimelineEvent;
  room?: RoomItem;
  space?: SpaceItem;
  member?: UserProfile;
}

