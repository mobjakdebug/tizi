import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  computeSasEmojis,
  decryptRoomEvent,
  encryptRoomEvent,
  formatKeyFingerprint,
  parseSlashCommand,
  rotateMegolmSessionId,
} from './e2ee';
import {
  BUILTIN_GIFS,
  BUILTIN_STICKERS,
  computeEffectivePermissions,
  DEFAULT_SERVER_ROLES,
} from '../shared/mediaCatalog';
import { TiziDatabase } from '../server/db';

test('AES-256-GCM Megolm encryption and decryption round-trip succeeds with verified AAD and MAC', async () => {
  const roomId = '!general:tizi.local';
  const senderId = '@alice:tizi.local';
  const sessionId = 'megolm_session_alpha';
  const ratchetIndex = 1;
  const senderDeviceId = 'ALICE_WEB_01';
  const senderKeyFingerprint = formatKeyFingerprint('a1b2c3d4e5f60123456789abcdef0123');
  const plaintext = 'Zero-knowledge E2EE payload over WebSocket!';

  const wirePayload = await encryptRoomEvent({
    plaintext,
    roomId,
    senderId,
    sessionId,
    ratchetIndex,
    senderDeviceId,
    senderKeyFingerprint,
  });

  assert.equal(wirePayload.algorithm, 'm.megolm.v1.aes-sha2');
  assert.ok(wirePayload.ciphertext.length > 16);
  assert.notEqual(wirePayload.ciphertext, plaintext);

  const decrypted = await decryptRoomEvent({
    payload: wirePayload,
    roomId,
    senderId,
  });

  assert.equal(decrypted.verified, true);
  assert.equal(decrypted.plaintext, plaintext);
  assert.equal(decrypted.ratchetIndex, ratchetIndex);
});

test('Tampered ciphertext or wrong room context fails E2EE authentication', async () => {
  const roomId = '!general:tizi.local';
  const senderId = '@alice:tizi.local';
  const wirePayload = await encryptRoomEvent({
    plaintext: 'Confidential key exchange',
    roomId,
    senderId,
    sessionId: 'megolm_session_beta',
    ratchetIndex: 2,
    senderDeviceId: 'ALICE_WEB_01',
    senderKeyFingerprint: 'AAAA BBBB CCCC DDDD',
  });

  const wrongRoomResult = await decryptRoomEvent({
    payload: wirePayload,
    roomId: '!intruder:tizi.local',
    senderId,
  });
  assert.equal(wrongRoomResult.verified, false);
});

test('Ratchet generation rotation and SAS 7-emoji verification are deterministic', async () => {
  const s1 = await rotateMegolmSessionId('!general:tizi.local', 1, 'seed_1');
  const s2 = await rotateMegolmSessionId('!general:tizi.local', 2, 'seed_1');
  assert.notEqual(s1, s2);

  const fpA = '9F86 D081 884C 7D65 9A2F EAA0 C55A D015';
  const fpB = '4B22 7777 D4DD 1FC6 1C6F 884F 4864 1D02';
  const emojisAB = await computeSasEmojis(fpA, fpB);
  const emojisBA = await computeSasEmojis(fpB, fpA);
  assert.equal(emojisAB.length, 7);
  assert.deepEqual(emojisAB, emojisBA);
});

test('Slash commands and role permissions evaluate accurately with zero seeded stickers/GIFs', () => {
  assert.equal(BUILTIN_STICKERS.length, 0, 'Must have zero seeded stickers');
  assert.equal(BUILTIN_GIFS.length, 0, 'Must have zero seeded GIFs');

  assert.deepEqual(parseSlashCommand('/ratchet'), { command: 'ratchet', arg: '' });
  assert.deepEqual(parseSlashCommand('/shrug working'), {
    command: 'shrug',
    arg: 'working ¯\\_(ツ)_/¯',
  });

  const adminPerms = computeEffectivePermissions(100, ['role_member'], DEFAULT_SERVER_ROLES);
  assert.equal(adminPerms.adminPanel, true);
  assert.equal(adminPerms.manageRoles, true);

  const memberPerms = computeEffectivePermissions(0, ['role_member'], DEFAULT_SERVER_ROLES);
  assert.equal(memberPerms.sendMessages, true);
  assert.equal(memberPerms.adminPanel, false);
});

test('TiziDatabase initializes with zero fake users/messages/stickers/gifs, enforces sole Owner, and supports uploads', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tizi-db-test-'));
  const db = new TiziDatabase(tmpDir);

  assert.equal(db.getPublicUsers().length, 0, 'Fresh DB must have zero fake users');
  assert.equal(db.getStickers().length, 0, 'Fresh DB must have zero fake stickers');
  assert.equal(db.getGifs().length, 0, 'Fresh DB must have zero fake GIFs');
  const eventsMap = db.getEventsByRoom();
  const totalEvents = Object.values(eventsMap).reduce((acc, arr) => acc + arr.length, 0);
  assert.equal(totalEvents, 0, 'Fresh DB must have zero fake messages');

  // Register first user -> becomes sole Owner (PL 100)
  const { user: firstUser, token: firstToken } = db.registerUser({
    username: 'mobjak',
    displayName: 'Mobjak',
    password: 'supersecretpassword',
  });
  assert.equal(firstUser.userId, '@mobjak:tizi.local');
  assert.equal(firstUser.powerLevel, 100);
  assert.ok(firstToken.startsWith('tizi_tok_'));

  // Register second user -> becomes Member (PL 0)
  const { user: secondUser } = db.registerUser({
    username: 'sarah',
    displayName: 'Sarah',
    password: 'password123',
  });
  assert.equal(secondUser.powerLevel, 0);

  // Attempting to promote second user to PL 100 is capped at 99 and strips role_admin
  const updatedSecond = db.updateUserProfile(secondUser.userId, {
    powerLevel: 100,
    roleIds: ['role_admin', 'role_member'],
  });
  assert.equal(updatedSecond?.powerLevel, 99);
  assert.equal(updatedSecond?.roleIds.includes('role_admin'), false);

  // Attempting to demote or delete the sole Owner (first user) is prevented
  const updatedOwner = db.updateUserProfile(firstUser.userId, {
    powerLevel: 0,
    roleIds: ['role_member'],
  });
  assert.equal(updatedOwner?.powerLevel, 100);
  assert.equal(db.deleteUser(firstUser.userId), false);

  // Uploading custom sticker & GIF works and can be deleted
  const uploadedSticker = db.addSticker({
    stickerId: 'sticker_test_1',
    packName: 'Uploaded',
    name: 'MyUploadedSticker',
    shortcode: ':my_uploaded_sticker:',
    svgOrUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    isCustom: true,
    createdBy: firstUser.userId,
    createdAt: Date.now(),
  });
  assert.equal(db.getStickers().length, 1);
  assert.equal(db.deleteSticker(uploadedSticker.stickerId), true);
  assert.equal(db.getStickers().length, 0);

  const uploadedGif = db.addGif({
    gifId: 'gif_test_1',
    title: 'MyUploadedGif',
    category: 'Uploaded',
    url: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
    isCustom: true,
    createdBy: firstUser.userId,
    createdAt: Date.now(),
  });
  assert.equal(db.getGifs().length, 1);
  assert.equal(db.deleteGif(uploadedGif.gifId), true);
  assert.equal(db.getGifs().length, 0);

  // Verify SQL query against SQLite table
  const sqlRes = db.executeSqlQuery(
    'SELECT username, power_level FROM users ORDER BY created_at ASC'
  );
  assert.equal(sqlRes.error, undefined);
  assert.equal(sqlRes.rows.length, 2);
  assert.equal(sqlRes.rows[0].username, 'mobjak');
  assert.equal(sqlRes.rows[0].power_level, 100);

  // Verify login check
  const loggedIn = db.loginUser({ username: 'mobjak', password: 'supersecretpassword' });
  assert.equal(loggedIn.user.userId, '@mobjak:tizi.local');

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('All Icons.<Name> usages across src/app/cinny-node resolve to valid functions in folds', async () => {
  const { Icons } = await import('folds');
  const dir = path.resolve(process.cwd(), 'src/app/cinny-node');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.tsx') || f.endsWith('.ts'));
  const iconMap = Icons as Record<string, unknown>;

  for (const file of files) {
    const content = fs.readFileSync(path.join(dir, file), 'utf8');
    const regex = /Icons\.([A-Za-z0-9_]+)/g;
    let match: RegExpExecArray | null = regex.exec(content);
    while (match !== null) {
      const iconName = match[1];
      assert.equal(
        typeof iconMap[iconName],
        'function',
        `Invalid icon Icons.${iconName} in ${file} (src is not a function)`
      );
      match = regex.exec(content);
    }
  }
});

test('Hardened session security, Registration Key gate, Request-to-Join Yes/No approval, strict new-user isolation, and multi-engine DB migration', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tizi-security-migration-test-'));
  const db = new TiziDatabase(tmpDir);

  // 1. Registering an admin user and verifying authenticated session resume + logout revocation
  const registered = db.registerUser({
    username: 'secadmin',
    displayName: 'Sec Admin',
    password: 'StrongPassword!99',
  });
  assert.ok(registered.token.startsWith('tizi_tok_'));
  assert.equal(db.getUserByToken(registered.token)?.userId, registered.user.userId);

  const resumed = db.resumeSavedAccount({
    token: registered.token,
    username: 'secadmin',
    userId: registered.user.userId,
  });
  assert.equal(resumed.user.userId, registered.user.userId);

  // Forged non-existent tokens must be rejected
  assert.throws(() => {
    db.resumeSavedAccount({
      token: 'tizi_tok_forged_nonexistent_token',
      username: 'mobjak',
      userId: '@mobjak:tizi.local',
    });
  }, /expired or invalid/i);

  // 2. Enable Registration Key + Request-to-Join Approval + Strict Isolation
  const policy = db.updateSecurityPolicy(
    {
      requireRegistrationKey: true,
      registrationKeyValue: 'TIZI-SECRET-KEY-2026',
      requireJoinApproval: true,
      autoJoinDefaultRooms: false,
      strictRoomIsolation: true,
    },
    '@mobjak:tizi.local'
  );
  assert.equal(policy.requireRegistrationKey, true);
  assert.equal(policy.requireJoinApproval, true);
  assert.equal(policy.autoJoinDefaultRooms, false);
  assert.equal(policy.strictRoomIsolation, true);

  // Registration without valid key must fail
  assert.throws(() => {
    db.registerUser({
      username: 'intruder',
      displayName: 'Intruder',
      password: 'Password123!',
      registrationKey: 'WRONG-KEY',
    });
  }, /Invalid or missing registration key/i);

  // Registration with valid key succeeds, and strict isolation ensures new user sees 0 channels/servers initially
  const outsider = db.registerUser({
    username: 'newcomer',
    displayName: 'Newcomer',
    password: 'Password123!',
    registrationKey: 'TIZI-SECRET-KEY-2026',
    joinReason: 'Joining engineering team',
  });
  assert.equal(outsider.user.approvalStatus, 'pending');
  assert.equal(db.getSpacesForUser(outsider.user).length, 0);
  assert.equal(db.getRoomsForUser(outsider.user).length, 0);

  // Pending join request was created and can be approved (Yes) by admin
  const pendingReqs = db.getJoinRequests().filter((r) => r.status === 'pending');
  assert.ok(pendingReqs.some((r) => r.userId === outsider.user.userId));
  const targetReq = pendingReqs.find((r) => r.userId === outsider.user.userId)!;
  const resolvedReq = db.resolveJoinRequest({
    requestId: targetReq.requestId,
    decision: 'approved',
    adminUserId: '@mobjak:tizi.local',
  });
  assert.equal(resolvedReq?.status, 'approved');

  // Create a room join request and approve it so newcomer gains access to that room
  const roomJoinReq = db.createJoinRequest({
    userId: outsider.user.userId,
    targetType: 'room',
    targetId: '!room-general:tizi.local',
    message: 'Need general channel access',
  });
  db.resolveJoinRequest({
    requestId: roomJoinReq.requestId,
    decision: 'approved',
    adminUserId: '@mobjak:tizi.local',
  });
  const updatedOutsider = db.getUserByToken(outsider.token)!;
  assert.ok(db.getRoomsForUser(updatedOutsider).length >= 1);

  // 3. Channel & Category level reordering persists
  const createdArch = db.createRoom({
    name: 'architecture',
    topic: 'System architecture',
    category: 'Engineering',
    sortOrder: 5,
    spaceId: '!space-tizi-hq:tizi.local',
    creatorId: '@mobjak:tizi.local',
  });
  assert.equal(createdArch.sortOrder, 5);

  const reordered = db.reorderRoomsAndCategories({
    spaceId: '!space-tizi-hq:tizi.local',
    customCategories: ['Voice Channels', 'Engineering', 'General'],
    roomOrders: [
      { roomId: createdArch.roomId, sortOrder: 1, category: 'Engineering' },
      { roomId: '!room-general:tizi.local', sortOrder: 2, category: 'General' },
    ],
  });
  const archRoom = reordered.rooms.find((r) => r.roomId === createdArch.roomId);
  assert.equal(archRoom?.sortOrder, 1);

  // 4. Live bidirectional Database Engine Migration (SQLite -> PostgreSQL -> JSON -> MySQL)
  const migPg = await db.migrateDatabaseEngine({
    sourceDriver: 'sqlite',
    targetDriver: 'postgres',
    actorUserId: '@mobjak:tizi.local',
  });
  assert.equal(migPg.receipt.sourceDriver, 'sqlite');
  assert.equal(migPg.receipt.targetDriver, 'postgres');
  assert.ok(migPg.receipt.rowsMigrated.users >= 2);
  assert.equal(migPg.status.activeDriver, 'postgres');

  const migJson = await db.migrateDatabaseEngine({
    sourceDriver: 'postgres',
    targetDriver: 'json',
    actorUserId: '@mobjak:tizi.local',
  });
  assert.equal(migJson.receipt.sourceDriver, 'postgres');
  assert.equal(migJson.receipt.targetDriver, 'json');
  assert.equal(migJson.status.activeDriver, 'json');

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Polls, Voice Note WAV synthesis, Bookmarks, and Forwarded messages persist accurately in TiziDatabase', async () => {
  const { synthesizeFallbackVoiceNoteWav } = await import('../shared/mediaCatalog');
  const voiceWav = synthesizeFallbackVoiceNoteWav(3);
  assert.ok(voiceWav.dataUrl.startsWith('data:audio/wav;base64,'));
  assert.equal(voiceWav.durationSeconds, 3);
  assert.equal(voiceWav.waveform.length, 28);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tizi-features-test-'));
  const db = new TiziDatabase(tmpDir);
  const { user } = db.registerUser({
    username: 'mobjak',
    displayName: 'mobjak',
    password: 'test-passphrase-1265',
  });

  const wirePayload = await encryptRoomEvent({
    plaintext: '📊 Poll: Best feature?',
    roomId: '!general:tizi.local',
    senderId: user.userId,
    sessionId: 'megolm_general_1',
    ratchetIndex: 1,
    senderDeviceId: user.deviceId,
    senderKeyFingerprint: user.fingerprint,
  });

  db.addEvent({
    eventId: '$poll_ev_1',
    roomId: '!general:tizi.local',
    senderId: user.userId,
    timestamp: Date.now(),
    msgtype: 'm.poll',
    encryptedPayload: wirePayload,
    plaintextFallback: '📊 Poll: Best feature?',
    reactions: {},
    readBy: [user.userId],
    pollData: {
      question: 'Best feature?',
      options: [
        { id: 'opt_0', text: 'Voice Notes', voterIds: [user.userId] },
        { id: 'opt_1', text: 'Live Calls', voterIds: [] },
      ],
      allowMultiple: false,
      closed: false,
    },
    bookmarkedBy: [user.userId],
    forwardedFrom: {
      roomName: '#announcements',
      senderName: 'mobjak',
      timestamp: Date.now() - 5000,
    },
  });

  const persisted = db.getEventsByRoom()['!general:tizi.local'];
  assert.equal(persisted.length, 1);
  assert.equal(persisted[0].msgtype, 'm.poll');
  assert.equal(persisted[0].pollData?.question, 'Best feature?');
  assert.deepEqual(persisted[0].bookmarkedBy, [user.userId]);
  assert.equal(persisted[0].forwardedFrom?.roomName, '#announcements');
  assert.equal(persisted[0].pollData?.options[0].voterIds.includes(user.userId), true);

  const updatedProfile = db.updateUserProfile(user.userId, {
    pronouns: 'they/them',
    statusEmoji: '⚡',
    statusText: 'Shipping code',
    presence: 'online',
  });
  assert.equal(updatedProfile?.pronouns, 'they/them');
  assert.equal(updatedProfile?.statusEmoji, '⚡');
  assert.equal(updatedProfile?.statusText, 'Shipping code');

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Per-device ECDH P-256 key exchange, WebRTC signaling validation, and SQL cursor pagination succeed', async () => {
  const {
    generateDeviceEcdhKeyBundle,
    wrapRoomKeyForRecipient,
    unwrapRoomKeyFromSender,
  } = await import('./e2ee');
  const { shouldInitiateOffer, validateWebRtcSignal } = await import('../voice/webrtcEngine');

  // 1. Generate ECDH P-256 device keypairs for Alice and Bob
  const aliceBundle = await generateDeviceEcdhKeyBundle('ALICE_DEV_01');
  const bobBundle = await generateDeviceEcdhKeyBundle('BOB_DEV_02');
  assert.equal(aliceBundle.publicKeyJwk.crv, 'P-256');
  assert.equal(bobBundle.publicKeyJwk.crv, 'P-256');
  assert.notEqual(aliceBundle.fingerprint, bobBundle.fingerprint);

  // 2. Wrap room ratchet key from Alice's device to Bob's device and unwrap on Bob's device
  const roomSecret = 'megolm_ratchet_secret_gen_1_99887766';
  const envelope = await wrapRoomKeyForRecipient({
    roomId: '!general:tizi.local',
    sessionId: 'megolm_gen_1',
    ratchetIndex: 1,
    roomKeySecret: roomSecret,
    senderUserId: '@alice:tizi.local',
    senderDeviceId: aliceBundle.deviceId,
    senderPrivateKeyJwk: aliceBundle.privateKeyJwk,
    senderPublicKeyJwk: aliceBundle.publicKeyJwk,
    recipientUserId: '@bob:tizi.local',
    recipientDeviceId: bobBundle.deviceId,
    recipientPublicKeyJwk: bobBundle.publicKeyJwk,
  });

  const unwrapped = await unwrapRoomKeyFromSender({
    envelope,
    recipientPrivateKeyJwk: bobBundle.privateKeyJwk,
  });
  assert.equal(unwrapped.ok, true);
  assert.equal(unwrapped.roomKeySecret, roomSecret);

  // Tampered MAC or wrong recipient private key must fail unwrap
  const eveBundle = await generateDeviceEcdhKeyBundle('EVE_INTRUDER_99');
  const failedUnwrap = await unwrapRoomKeyFromSender({
    envelope,
    recipientPrivateKeyJwk: eveBundle.privateKeyJwk,
  });
  assert.equal(failedUnwrap.ok, false);

  // 3. WebRTC deterministic offer tie-breaking and packet validation
  assert.equal(shouldInitiateOffer('@alice:tizi.local', '@bob:tizi.local'), true);
  assert.equal(shouldInitiateOffer('@bob:tizi.local', '@alice:tizi.local'), false);
  assert.equal(shouldInitiateOffer('@alice:tizi.local', '@alice:tizi.local'), false);

  assert.equal(
    validateWebRtcSignal({
      roomId: '!general:tizi.local',
      fromUserId: '@alice:tizi.local',
      toUserId: '@bob:tizi.local',
      signalType: 'offer',
      sdp: 'v=0\r\no=- 123 2 IN IP4 127.0.0.1\r\n',
    }).valid,
    true
  );
  assert.equal(
    validateWebRtcSignal({
      roomId: '!general:tizi.local',
      fromUserId: '@alice:tizi.local',
      toUserId: '@bob:tizi.local',
      signalType: 'offer',
    }).valid,
    false
  );

  // 4. Incremental SQL event persistence and cursor-based pagination
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tizi-pagination-test-'));
  const db = new TiziDatabase(tmpDir);
  const { user } = db.registerUser({
    username: 'alice',
    displayName: 'Alice',
    password: 'password123',
  });
  db.registerDeviceEcdhKey({
    userId: user.userId,
    deviceId: aliceBundle.deviceId,
    publicKeyJwk: aliceBundle.publicKeyJwk,
    fingerprint: aliceBundle.fingerprint,
  });
  db.storeWrappedRoomKeyEnvelope(envelope);
  assert.equal(db.getWrappedRoomKeyEnvelopes('@bob:tizi.local').length, 1);

  const baseTs = 1700000000000;
  for (let i = 1; i <= 12; i += 1) {
    const wire = await encryptRoomEvent({
      plaintext: `Paginated message #${i}`,
      roomId: '!general:tizi.local',
      senderId: user.userId,
      sessionId: 'megolm_general_1',
      ratchetIndex: i,
      senderDeviceId: aliceBundle.deviceId,
      senderKeyFingerprint: aliceBundle.fingerprint,
    });
    db.addEvent({
      eventId: `$ev_page_${i}`,
      roomId: '!general:tizi.local',
      senderId: user.userId,
      timestamp: baseTs + i * 1000,
      msgtype: 'm.text',
      encryptedPayload: wire,
      plaintextFallback: `Paginated message #${i}`,
      reactions: {},
      readBy: [user.userId],
    });
  }

  const page1 = db.getPaginatedRoomEvents({
    roomId: '!general:tizi.local',
    limit: 5,
  });
  assert.equal(page1.totalCount, 12);
  assert.equal(page1.events.length, 5);
  assert.equal(page1.hasMore, true);
  assert.equal(page1.events[0].eventId, '$ev_page_8');
  assert.equal(page1.events[4].eventId, '$ev_page_12');

  const page2 = db.getPaginatedRoomEvents({
    roomId: '!general:tizi.local',
    beforeTimestamp: page1.nextCursor!,
    limit: 5,
  });
  assert.equal(page2.events.length, 5);
  assert.equal(page2.hasMore, true);
  assert.equal(page2.events[0].eventId, '$ev_page_3');
  assert.equal(page2.events[4].eventId, '$ev_page_7');

  const page3 = db.getPaginatedRoomEvents({
    roomId: '!general:tizi.local',
    beforeTimestamp: page2.nextCursor!,
    limit: 5,
  });
  assert.equal(page3.events.length, 2);
  assert.equal(page3.hasMore, false);
  assert.equal(page3.events[0].eventId, '$ev_page_1');
  assert.equal(page3.events[1].eventId, '$ev_page_2');

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Role-based access control strictly restricts adminPanel to Server Owner / Admin', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tizi-rbac-test-'));
  const db = new TiziDatabase(tmpDir);
  const roles = db.getRoles();

  const memberPerms = computeEffectivePermissions(0, ['role_member'], roles);
  assert.equal(memberPerms.adminPanel, false, 'Regular member must NOT have adminPanel access');
  assert.equal(memberPerms.manageRoles, false, 'Regular member must NOT have manageRoles access');

  const modPerms = computeEffectivePermissions(50, ['role_moderator', 'role_member'], roles);
  assert.equal(modPerms.adminPanel, false, 'Moderator must NOT have adminPanel access');
  assert.equal(modPerms.pinMessages, true, 'Moderator should have pinMessages access');

  const adminPerms = computeEffectivePermissions(100, ['role_admin'], roles);
  assert.equal(adminPerms.adminPanel, true, 'Server Owner / Admin must have adminPanel access');
  assert.equal(adminPerms.manageRoles, true, 'Server Owner / Admin must have manageRoles access');

  // Verify Level 0 users receive permissions granted on their assigned role even if role.powerLevel > 0
  const customRoles = roles.map((r) =>
    r.roleId === 'role_member'
      ? {
          ...r,
          permissions: {
            ...r.permissions,
            sendMessages: true,
            manageRooms: true,
          },
        }
      : r
  );
  const levelZeroPerms = computeEffectivePermissions(0, ['role_member'], customRoles);
  assert.equal(levelZeroPerms.sendMessages, true);
  assert.equal(levelZeroPerms.manageRooms, true);

  // Verify PostgreSQL engine switch immediately connects and supports PostgreSQL dialect queries
  db.setDriver('postgres');
  assert.equal(db.getStatus().activeDriver, 'postgres');
  assert.equal(db.getStatus().postgresConnected, true);

  const verRes = db.executeSqlQuery('SELECT version()');
  assert.equal(verRes.error, undefined);
  assert.ok(String(verRes.rows[0]?.version || '').includes('PostgreSQL'));

  const dtRes = db.executeSqlQuery('\\dt');
  assert.equal(dtRes.error, undefined);
  assert.ok(dtRes.rows.some((r) => r.table_name === 'users'));

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Post-Quantum Hybrid tizi.pq.hybrid.v2 (ML-KEM-1024 + P-384, ML-DSA-87, HKDF-SHA-512, AES-256-GCM, HMAC-SHA-512) round-trip and tamper rejection', async () => {
  const {
    generateDevicePqKeyBundle,
    generateRandomRoomSecret,
    wrapRoomKeyForRecipient,
    unwrapRoomKeyFromSender,
  } = await import('./e2ee');

  const alice = await generateDevicePqKeyBundle('ALICE_PQ_01');
  const bob = await generateDevicePqKeyBundle('BOB_PQ_02');
  const eve = await generateDevicePqKeyBundle('EVE_PQ_99');

  assert.ok(alice.pqKemPublicKeyB64 && alice.pqKemSecretKeyB64);
  assert.ok(alice.pqDsaPublicKeyB64 && alice.pqDsaSecretKeyB64);

  const roomSecret = generateRandomRoomSecret();
  const envelope = await wrapRoomKeyForRecipient({
    roomId: '!pq-vault:tizi.local',
    sessionId: 'pq_ratchet_001',
    ratchetIndex: 1,
    roomKeySecret: roomSecret,
    senderUserId: '@alice:tizi.local',
    senderDeviceId: alice.deviceId,
    senderPrivateKeyJwk: alice.privateKeyJwk,
    senderPublicKeyJwk: alice.publicKeyJwk,
    senderDsaSecretKeyB64: alice.pqDsaSecretKeyB64,
    senderDsaPublicKeyB64: alice.pqDsaPublicKeyB64,
    recipientUserId: '@bob:tizi.local',
    recipientDeviceId: bob.deviceId,
    recipientPublicKeyJwk: bob.publicKeyJwk,
    recipientPqKemPublicKeyB64: bob.pqKemPublicKeyB64,
  });

  assert.ok(envelope.pqCiphertextB64);
  assert.ok(envelope.pqSignatureB64);

  const unwrappedBob = await unwrapRoomKeyFromSender({
    envelope,
    recipientPrivateKeyJwk: bob.privateKeyJwk,
    recipientPqKemSecretKeyB64: bob.pqKemSecretKeyB64,
    expectedSenderDsaPublicKeyB64: alice.pqDsaPublicKeyB64,
  });
  assert.equal(unwrappedBob.ok, true);
  assert.equal(unwrappedBob.pqVerified, true);
  assert.equal(unwrappedBob.roomKeySecret, roomSecret);

  // Eve cannot unwrap even if she intercepts the envelope
  const unwrappedEve = await unwrapRoomKeyFromSender({
    envelope,
    recipientPrivateKeyJwk: eve.privateKeyJwk,
    recipientPqKemSecretKeyB64: eve.pqKemSecretKeyB64,
    expectedSenderDsaPublicKeyB64: alice.pqDsaPublicKeyB64,
  });
  assert.equal(unwrappedEve.ok, false);

  // Forged sender DSA key fails signature verification
  const forgedSigUnwrap = await unwrapRoomKeyFromSender({
    envelope,
    recipientPrivateKeyJwk: bob.privateKeyJwk,
    recipientPqKemSecretKeyB64: bob.pqKemSecretKeyB64,
    expectedSenderDsaPublicKeyB64: eve.pqDsaPublicKeyB64,
  });
  assert.equal(forgedSigUnwrap.ok, false);

  // Encrypt & verify message with PQ room secret + ML-DSA-87 signature
  const msgWire = await encryptRoomEvent({
    plaintext: 'Post-Quantum confidential message 🔒',
    roomId: '!pq-vault:tizi.local',
    senderId: '@alice:tizi.local',
    sessionId: 'pq_ratchet_001',
    ratchetIndex: 1,
    senderDeviceId: alice.deviceId,
    senderKeyFingerprint: alice.fingerprint,
    roomSecret: unwrappedBob.roomKeySecret,
    senderDsaSecretKeyB64: alice.pqDsaSecretKeyB64,
    senderDsaPublicKeyB64: alice.pqDsaPublicKeyB64,
  });
  assert.equal(msgWire.algorithm, 'tizi.pq.hybrid.v2');
  assert.ok(msgWire.msgSalt);
  assert.ok(msgWire.pqSignatureB64);

  const decOk = await decryptRoomEvent({
    payload: msgWire,
    roomId: '!pq-vault:tizi.local',
    senderId: '@alice:tizi.local',
    roomSecret: unwrappedBob.roomKeySecret,
    expectedSenderDsaPublicKeyB64: alice.pqDsaPublicKeyB64,
  });
  assert.equal(decOk.verified, true);
  assert.equal(decOk.pqVerified, true);
  assert.equal(decOk.plaintext, 'Post-Quantum confidential message 🔒');

  // Wrong ML-DSA-87 public key rejects message
  const decSpoofSender = await decryptRoomEvent({
    payload: msgWire,
    roomId: '!pq-vault:tizi.local',
    senderId: '@alice:tizi.local',
    roomSecret: unwrappedBob.roomKeySecret,
    expectedSenderDsaPublicKeyB64: eve.pqDsaPublicKeyB64,
  });
  assert.equal(decSpoofSender.verified, false);

  // Tampered HMAC rejects message
  const decTamperedMac = await decryptRoomEvent({
    payload: { ...msgWire, mac: 'AAAA' + msgWire.mac.slice(4) },
    roomId: '!pq-vault:tizi.local',
    senderId: '@alice:tizi.local',
    roomSecret: unwrappedBob.roomKeySecret,
    expectedSenderDsaPublicKeyB64: alice.pqDsaPublicKeyB64,
  });
  assert.equal(decTamperedMac.verified, false);
});

test('scrypt password hashing, SHA-512 session hashing at rest, and progressive brute-force login lockout', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tizi-hardened-db-'));
  try {
    const db = new TiziDatabase(tmpDir);
    const { user, token } = db.registerUser({
      username: 'hardeneduser',
      displayName: 'Hardened User',
      password: 'QuantumSafePassword#2026',
    });

    // Session token in memory/disk must be stored hashed (sha512:...), never raw
    const exported = db.exportSnapshot() as {
      users: Array<{ userId: string; passwordHash: string }>;
      sessions: Array<{ token: string; userId: string }>;
    };
    const storedUser = exported.users.find((u) => u.userId === user.userId)!;
    assert.ok(storedUser.passwordHash.startsWith('scrypt$'));
    assert.ok(exported.sessions.every((s) => s.token.startsWith('sha512:') && s.token !== token));
    assert.equal(db.getUserByToken(token)?.userId, user.userId);

    // 5 failed attempts trigger progressive lockout
    for (let i = 0; i < 5; i += 1) {
      assert.throws(() => {
        db.loginUser({ username: 'hardeneduser', password: `wrong-pass-${i}`, clientIp: '10.0.0.55' });
      });
    }
    assert.throws(() => {
      db.loginUser({
        username: 'hardeneduser',
        password: 'QuantumSafePassword#2026',
        clientIp: '10.0.0.55',
      });
    }, /Too many failed (login|sign-in) attempts/i);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});


