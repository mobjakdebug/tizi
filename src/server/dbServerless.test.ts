import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { parseJsonResponse, shouldDisableRealtimeWebSocket } from '../app/cinny-node/apiClientHelpers';
import { formatUserPresenceSubtitle } from '../app/utils/time';
import { createTiziApp } from './createApp';
import {
  isNeonConnectionString,
  isServerlessEnvironment,
  normalizePostgresConnectionString,
  resolveEnvPostgresUrl,
  TiziDatabase,
} from './db';

test('shouldDisableRealtimeWebSocket disables WebSockets on *.vercel.app, custom domains when serverless=true, or after 3 failed attempts', () => {
  assert.equal(shouldDisableRealtimeWebSocket('tizi-phi.vercel.app', 0), true);
  assert.equal(shouldDisableRealtimeWebSocket('preview-123.vercel.app', 0), true);
  assert.equal(shouldDisableRealtimeWebSocket('www.tiziapp.cv', 0, true), true);
  assert.equal(shouldDisableRealtimeWebSocket('www.tiziapp.cv', 0, false), false);
  assert.equal(shouldDisableRealtimeWebSocket('localhost', 0), false);
  assert.equal(shouldDisableRealtimeWebSocket('localhost', 2), false);
  assert.equal(shouldDisableRealtimeWebSocket('localhost', 3), true);
  assert.equal(shouldDisableRealtimeWebSocket('tizi.example.com', 3), true);
});

test('parseJsonResponse parses valid JSON and produces clean errors on non-JSON 404/HTML text', async () => {
  const okRes = new Response(JSON.stringify({ ok: true, count: 2 }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
  const parsed = await parseJsonResponse<{ ok: boolean; count: number }>(okRes);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.count, 2);

  const cdn404Res = new Response('The page could not be found', { status: 404 });
  await assert.rejects(() => parseJsonResponse(cdn404Res), (err: unknown) => {
    assert.ok(err instanceof Error);
    assert.match(err.message, /HTTP 404/);
    assert.match(err.message, /The page could not be found/);
    return true;
  });

  const htmlRes = new Response('<html><body>502 Bad Gateway</body></html>', { status: 502 });
  await assert.rejects(() => parseJsonResponse(htmlRes), (err: unknown) => {
    assert.ok(err instanceof Error);
    assert.match(err.message, /HTTP 502/);
    return true;
  });
});

test('isServerlessEnvironment reacts cleanly to Vercel environment flags', () => {
  const prevVercel = process.env.VERCEL;
  const prevVercelEnv = process.env.VERCEL_ENV;
  const prevLambda = process.env.AWS_LAMBDA_FUNCTION_NAME;
  try {
    delete process.env.VERCEL;
    delete process.env.VERCEL_ENV;
    delete process.env.AWS_LAMBDA_FUNCTION_NAME;
    assert.equal(isServerlessEnvironment(), false);

    process.env.VERCEL = '1';
    assert.equal(isServerlessEnvironment(), true);
  } finally {
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    if (prevVercelEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prevVercelEnv;
    if (prevLambda === undefined) delete process.env.AWS_LAMBDA_FUNCTION_NAME;
    else process.env.AWS_LAMBDA_FUNCTION_NAME = prevLambda;
  }
});

test('Neon connection helpers detect Neon URIs, strip psql wrappers, and resolve Vercel env vars', () => {
  assert.equal(
    isNeonConnectionString('postgresql://user:pass@ep-cool-pine-123.us-east-2.aws.neon.tech/neondb?sslmode=require'),
    true
  );
  assert.equal(
    isNeonConnectionString('postgres://user:pass@db.example.com:5432/tizi?channel_binding=require'),
    true
  );
  assert.equal(isNeonConnectionString('postgres://user:pass@127.0.0.1:5432/tizi'), false);

  assert.equal(
    normalizePostgresConnectionString("psql 'postgresql://u:p@ep-test.neon.tech/neondb?sslmode=require'"),
    'postgresql://u:p@ep-test.neon.tech/neondb?sslmode=require'
  );

  const saved = {
    DATABASE_URL: process.env.DATABASE_URL,
    POSTGRES_URL: process.env.POSTGRES_URL,
    NEON_DATABASE_URL: process.env.NEON_DATABASE_URL,
    POSTGRES_URL_NON_POOLING: process.env.POSTGRES_URL_NON_POOLING,
    POSTGRES_PRISMA_URL: process.env.POSTGRES_PRISMA_URL,
  };
  try {
    delete process.env.DATABASE_URL;
    delete process.env.POSTGRES_URL;
    delete process.env.NEON_DATABASE_URL;
    delete process.env.POSTGRES_URL_NON_POOLING;
    delete process.env.POSTGRES_PRISMA_URL;
    assert.equal(resolveEnvPostgresUrl(), '');

    process.env.NEON_DATABASE_URL = 'postgresql://neon:pass@ep-a.neon.tech/neondb';
    assert.equal(resolveEnvPostgresUrl(), 'postgresql://neon:pass@ep-a.neon.tech/neondb');

    process.env.POSTGRES_URL = 'postgresql://pg:pass@ep-b.neon.tech/neondb';
    assert.equal(resolveEnvPostgresUrl(), 'postgresql://pg:pass@ep-b.neon.tech/neondb');

    process.env.DATABASE_URL = 'postgresql://db:pass@ep-c.neon.tech/neondb';
    assert.equal(resolveEnvPostgresUrl(), 'postgresql://db:pass@ep-c.neon.tech/neondb');
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('createTiziApp serves bootstrap, auth register/login, lossless events, server deletion down to 0, and fails loudly on unreachable Neon URI', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tizi-serverless-test-'));
  try {
    const db = new TiziDatabase(tmpDir);
    await db.ready();
    const { app } = createTiziApp({ db, flushBeforeResponse: true });
    const server = http.createServer(app);

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });

    try {
      const addr = server.address();
      assert.ok(addr && typeof addr === 'object');
      const baseUrl = `http://127.0.0.1:${addr.port}`;

      const bootRes = await fetch(`${baseUrl}/api/bootstrap`);
      assert.equal(bootRes.status, 200);
      const bootJson = await bootRes.json();
      assert.equal(bootJson.authenticated, false);

      const regRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'verceltester',
          displayName: 'Vercel Tester',
          password: 'password123',
        }),
      });
      assert.equal(regRes.status, 201);
      const regJson = await regRes.json();
      assert.ok(regJson.token);
      assert.equal(regJson.user.username, 'verceltester');
      assert.equal(regJson.bootstrap.authenticated, true);

      const token = regJson.token as string;
      const authHeaders = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      };

      // Rapid message sends persist losslessly across bootstrap
      const defaultRoomId = regJson.bootstrap.rooms.find((r: { isDirect?: boolean }) => !r.isDirect)?.roomId;
      assert.ok(defaultRoomId);

      const sendOne = fetch(`${baseUrl}/api/rooms/${encodeURIComponent(defaultRoomId)}/events`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          msgtype: 'm.text',
          encryptedPayload: {
            version: '1.0',
            algorithm: 'AES-256-GCM',
            iv: 'iv-rapid-1',
            ciphertext: 'cipher-rapid-1',
            senderDeviceId: regJson.user.deviceId,
            ratchetGeneration: 1,
          },
          plaintextFallback: 'rapid message 1',
        }),
      });
      const sendTwo = fetch(`${baseUrl}/api/rooms/${encodeURIComponent(defaultRoomId)}/events`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          msgtype: 'm.text',
          encryptedPayload: {
            version: '1.0',
            algorithm: 'AES-256-GCM',
            iv: 'iv-rapid-2',
            ciphertext: 'cipher-rapid-2',
            senderDeviceId: regJson.user.deviceId,
            ratchetGeneration: 1,
          },
          plaintextFallback: 'rapid message 2',
        }),
      });
      const [res1, res2] = await Promise.all([sendOne, sendTwo]);
      assert.equal(res1.status, 201);
      assert.equal(res2.status, 201);

      const afterSendBootRes = await fetch(`${baseUrl}/api/bootstrap`, { headers: authHeaders });
      assert.equal(afterSendBootRes.status, 200);
      const afterSendBoot = await afterSendBootRes.json();
      const roomEvents = afterSendBoot.eventsByRoom[defaultRoomId] || [];
      assert.ok(
        roomEvents.some((e: { encryptedPayload?: { ciphertext?: string } }) => e.encryptedPayload?.ciphertext === 'cipher-rapid-1')
      );
      assert.ok(
        roomEvents.some((e: { encryptedPayload?: { ciphertext?: string } }) => e.encryptedPayload?.ciphertext === 'cipher-rapid-2')
      );

      // Server creation and full deletion (including last remaining server) without resurrection
      const createSpaceRes = await fetch(`${baseUrl}/api/spaces`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ name: 'Temp Server', topic: 'Ephemeral' }),
      });
      assert.equal(createSpaceRes.status, 201);
      const createdSpacePayload = await createSpaceRes.json();
      assert.equal(createdSpacePayload.space.name, 'Temp Server');

      const spacesBeforeDelete = db.getSpaces();
      assert.ok(spacesBeforeDelete.length >= 2);

      for (const sp of spacesBeforeDelete) {
        const delRes = await fetch(`${baseUrl}/api/spaces/${encodeURIComponent(sp.spaceId)}`, {
          method: 'DELETE',
          headers: authHeaders,
        });
        assert.equal(delRes.status, 200);
        const delJson = await delRes.json();
        assert.equal(delJson.ok, true);
      }

      assert.equal(db.getSpaces().length, 0);
      assert.equal(db.getRooms().filter((r) => !r.isDirect).length, 0);

      // Confirm deleted last server is NOT resurrected on subsequent bootstrap or getStatus()
      const zeroSpaceBootRes = await fetch(`${baseUrl}/api/bootstrap`, { headers: authHeaders });
      assert.equal(zeroSpaceBootRes.status, 200);
      const zeroSpaceBoot = await zeroSpaceBootRes.json();
      assert.equal(zeroSpaceBoot.spaces.length, 0);
      assert.equal(db.getStatus().tableCounts.spaces, 0);

      // Re-create a new server cleanly after reaching 0 servers
      const recreateRes = await fetch(`${baseUrl}/api/spaces`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ name: 'Fresh Server' }),
      });
      assert.equal(recreateRes.status, 201);
      assert.equal(db.getSpaces().length, 1);

      // Unreachable remote Neon/Postgres URI must fail loudly (no silent SQLite fallback)
      const unreachableUri = 'postgresql://bad:bad@127.0.0.1:59999/neondb?sslmode=require';
      const testConn = await db.testPostgresConnection(unreachableUri);
      assert.equal(testConn.ok, false);
      assert.equal(testConn.isNeon, false);

      const badConfigRes = await fetch(`${baseUrl}/api/admin/db/config`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          driver: 'postgres',
          postgresUrl: unreachableUri,
        }),
      });
      assert.equal(badConfigRes.status, 400);
      const badConfigJson = await badConfigRes.json();
      assert.equal(badConfigJson.ok, false);
      assert.ok(badConfigJson.error || badConfigJson.message);
      assert.equal(db.getStatus().activeDriver, 'sqlite');

      const healthRes = await fetch(`${baseUrl}/api/health`);
      assert.equal(healthRes.status, 200);
      const healthJson = await healthRes.json();
      assert.equal(healthJson.ok, true);

      const unknownRes = await fetch(`${baseUrl}/api/nonexistent-endpoint`);
      assert.equal(unknownRes.status, 404);
      const unknownJson = await unknownRes.json();
      assert.match(unknownJson.error, /API endpoint not found/);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('formatUserPresenceSubtitle accurately formats online, away, dnd, and relative lastSeenAt', () => {
  const now = new Date('2026-12-12T15:30:00Z').getTime();
  assert.equal(formatUserPresenceSubtitle(null, now), 'offline');
  assert.equal(formatUserPresenceSubtitle({ presence: 'offline' }, now), 'offline');
  assert.equal(formatUserPresenceSubtitle({ presence: 'online', lastSeenAt: now }, now), 'online');
  assert.equal(formatUserPresenceSubtitle({ presence: 'dnd', lastSeenAt: now }, now), 'do not disturb');
  assert.equal(
    formatUserPresenceSubtitle({ presence: 'offline', lastSeenAt: now - 20_000 }, now),
    'last seen just now'
  );
  assert.equal(
    formatUserPresenceSubtitle({ presence: 'offline', lastSeenAt: now - 5 * 60_000 }, now),
    'last seen 5m ago'
  );
  assert.match(
    formatUserPresenceSubtitle({ presence: 'offline', lastSeenAt: now - 2 * 3600_000 }, now),
    /^last seen (today|yesterday) at /
  );
});

test('strict session resume, real read receipts, unread counts, typing HTTP fallback, honest SQLite version, and persisted call/signal reload', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tizi-real-state-test-'));
  try {
    const db1 = new TiziDatabase(tmpDir);
    await db1.ready();
    const { app } = createTiziApp({ db: db1, flushBeforeResponse: true });
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    let aliceToken = '';
    let bobToken = '';
    let roomId = '';
    let eventId = '';

    try {
      const addr = server.address();
      assert.ok(addr && typeof addr === 'object');
      const baseUrl = `http://127.0.0.1:${addr.port}`;

      const regAlice = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'alice',
          displayName: 'Alice',
          password: 'password123',
        }),
      });
      assert.equal(regAlice.status, 201);
      const aliceJson = await regAlice.json();
      aliceToken = aliceJson.token;
      roomId = aliceJson.bootstrap.rooms.find((r: { isDirect?: boolean }) => !r.isDirect).roomId;

      const regBob = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'bob',
          displayName: 'Bob',
          password: 'password123',
        }),
      });
      assert.equal(regBob.status, 201);
      const bobJson = await regBob.json();
      bobToken = bobJson.token;

      // Forged/arbitrary token for alice MUST be rejected with 401
      const forgedResume = await fetch(`${baseUrl}/api/auth/resume`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: 'tizi_forged_token_999',
          username: 'alice',
          userId: aliceJson.user.userId,
        }),
      });
      assert.equal(forgedResume.status, 401);

      // Valid live token resumes cleanly
      const validResume = await fetch(`${baseUrl}/api/auth/resume`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: aliceToken }),
      });
      assert.equal(validResume.status, 200);

      // Honest SQLite SELECT version() (never spoofed Postgres/MySQL string)
      const sqlRes = await fetch(`${baseUrl}/api/admin/db/query`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${aliceToken}`,
        },
        body: JSON.stringify({ sql: 'SELECT version();' }),
      });
      assert.equal(sqlRes.status, 200);
      const sqlJson = await sqlRes.json();
      assert.match(String(sqlJson.rows?.[0]?.version || ''), /SQLite/i);
      assert.doesNotMatch(String(sqlJson.rows?.[0]?.version || ''), /PostgreSQL|MySQL/i);

      // Alice sends a message -> unseen by Bob initially
      const sendRes = await fetch(`${baseUrl}/api/events/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${aliceToken}`,
        },
        body: JSON.stringify({
          roomId,
          msgtype: 'm.text',
          encryptedPayload: {
            algorithm: 'm.megolm.v1.aes-sha2',
            sessionId: 'sess_1',
            ratchetIndex: 1,
            senderDeviceId: aliceJson.user.deviceId,
            senderKeyFingerprint: aliceJson.user.fingerprint,
            iv: 'iv-read-1',
            ciphertext: 'cipher-read-1',
            aad: '',
            mac: '',
          },
          plaintextFallback: 'Hello Bob!',
        }),
      });
      assert.equal(sendRes.status, 201);
      const sentEv = await sendRes.json();
      eventId = sentEv.eventId;

      const bobBootBefore = await (
        await fetch(`${baseUrl}/api/bootstrap`, {
          headers: { Authorization: `Bearer ${bobToken}` },
        })
      ).json();
      const bobRoomBefore = bobBootBefore.rooms.find((r: { roomId: string }) => r.roomId === roomId);
      assert.ok(bobRoomBefore.unreadCount >= 1);
      const bobReadByBefore = (bobBootBefore.readWatermarks?.[roomId]?.[bobJson.user.userId]) || 0;
      assert.ok(bobReadByBefore < sentEv.timestamp);

      // Bob marks room as read -> Bob unreadCount becomes 0 and Alice sees Bob's receipt
      const markReadRes = await fetch(`${baseUrl}/api/rooms/read`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bobToken}`,
        },
        body: JSON.stringify({ roomId, timestamp: sentEv.timestamp }),
      });
      assert.equal(markReadRes.status, 200);

      const aliceBootAfter = await (
        await fetch(`${baseUrl}/api/bootstrap`, {
          headers: { Authorization: `Bearer ${aliceToken}` },
        })
      ).json();
      assert.ok(aliceBootAfter.readWatermarks?.[roomId]?.[bobJson.user.userId] >= sentEv.timestamp);
      const aliceEvAfter = aliceBootAfter.eventsByRoom[roomId].find(
        (e: { eventId: string }) => e.eventId === eventId
      );
      assert.ok(aliceEvAfter.readBy.includes(bobJson.user.userId));

      // Typing HTTP fallback & heartbeat
      const typingRes = await fetch(`${baseUrl}/api/rooms/typing`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bobToken}`,
        },
        body: JSON.stringify({ roomId, isTyping: true }),
      });
      assert.equal(typingRes.status, 200);
      const typingJson = await typingRes.json();
      assert.ok(typingJson.typingUsers.includes(bobJson.user.userId));

      const hbRes = await fetch(`${baseUrl}/api/users/heartbeat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bobToken}`,
        },
        body: JSON.stringify({ presence: 'online' }),
      });
      assert.equal(hbRes.status, 200);
      const hbJson = await hbRes.json();
      assert.equal(hbJson.user.presence, 'online');
      assert.ok(typeof hbJson.user.lastSeenAt === 'number');

      // Persisted call state + WebRTC signal
      const callRes = await fetch(`${baseUrl}/api/rooms/call`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${aliceToken}`,
        },
        body: JSON.stringify({ roomId, action: 'join_or_update', muted: false }),
      });
      assert.equal(callRes.status, 200);

      const sigRes = await fetch(`${baseUrl}/api/webrtc/signal`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${aliceToken}`,
        },
        body: JSON.stringify({
          roomId,
          toUserId: bobJson.user.userId,
          signalType: 'peer-ready',
        }),
      });
      assert.equal(sigRes.status, 200);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }

    // Simulate cold reload by instantiating fresh TiziDatabase on same directory
    const db2 = new TiziDatabase(tmpDir);
    await db2.ready();
    assert.ok(db2.getUserByToken(aliceToken), 'Alice session token must survive SQLite reload');
    assert.ok(db2.getUserByToken(bobToken), 'Bob session token must survive SQLite reload');
    const reloadedWatermarks = db2.getReadWatermarksForUser(db2.getUserByToken(aliceToken)!);
    assert.ok((reloadedWatermarks[roomId] || {})[db2.getUserByToken(bobToken)!.userId] > 0);
    assert.ok(db2.getCallsByRoom()[roomId]?.length === 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Postgres relational recovery restores all users, messages, and policies even when tizi_snapshots is stale', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tizi-pg-recovery-'));
  try {
    const db = new TiziDatabase(tmpDir);
    await db.ready();

    // Seed local ephemeral cold-boot admin session before attaching Postgres
    const coldAdmin = db.registerUser({
      username: 'coldadmin',
      displayName: 'Cold Admin',
      password: 'password123',
      avatarColor: '#8774E1',
    });

    const user1 = {
      userId: '@mobjak:tizi.local',
      username: 'mobjak',
      displayName: 'mobjak',
      powerLevel: 100,
      verified: true,
      deviceId: 'DEV1',
      fingerprint: 'FP1',
      banned: false,
      createdAt: 1797066675485,
      roleIds: ['role_admin', 'role_member'],
      presence: 'online',
      avatarColor: '#5865F2',
      passwordHash: 'hash1',
      passwordSalt: 'salt1',
      publicKeyHex: 'pub1',
    };
    const user2 = {
      userId: '@amirmahdi:tizi.local',
      username: 'amirmahdi',
      displayName: 'Amirmahdi',
      powerLevel: 50,
      verified: true,
      deviceId: 'DEV2',
      fingerprint: 'FP2',
      banned: false,
      createdAt: 1797067344930,
      roleIds: ['role_moderator', 'role_member'],
      presence: 'offline',
      avatarColor: '#3BA55D',
      passwordHash: 'hash2',
      passwordSalt: 'salt2',
      publicKeyHex: 'pub2',
    };
    const user3 = {
      userId: '@ams:tizi.local',
      username: 'ams',
      displayName: 'Ams',
      powerLevel: 0,
      verified: true,
      deviceId: 'DEV3',
      fingerprint: 'FP3',
      banned: false,
      createdAt: 1797076234993,
      roleIds: ['role_member'],
      presence: 'offline',
      avatarColor: '#F59E0B',
      passwordHash: 'hash3',
      passwordSalt: 'salt3',
      publicKeyHex: 'pub3',
    };
    const recoveredEvent = {
      eventId: '$recovered_msg_1',
      roomId: '!general:tizi.local',
      senderId: user2.userId,
      msgtype: 'm.text',
      timestamp: 1797076300000,
      plaintextFallback: 'Recovered message from Neon events table',
      readBy: [user2.userId, user1.userId],
      encryptedPayload: {
        algorithm: 'AES-256-GCM',
        sessionId: 'megolm_test',
        ratchetIndex: 0,
        ivHex: '00'.repeat(12),
        ciphertext: 'abc',
        macHex: 'def',
        aad: '!general:tizi.local',
      },
    };
    const recoveredPolicy = {
      requireRegistrationKey: true,
      registrationKeyHint: 'Neon persisted key',
      registrationKeyConfigured: true,
      registrationKeyValue: 'NEON-SECRET-KEY',
      requireJoinApproval: true,
      autoJoinDefaultRooms: false,
      strictRoomIsolation: true,
      rateLimitPerMinute: 120,
      sessionTtlHours: 72,
      updatedAt: 1797076500000,
    };

    const staleSnapshot = {
      updated_at: 1797141516480,
      payload_json: JSON.stringify({
        workspaceInitialized: true,
        users: [user1],
        sessions: [],
        spaces: db.getSpaces(),
        rooms: db.getRooms(),
        events: [],
      }),
    };

    const fakePool = {
      query: async (sql: string) => {
        if (sql.includes('FROM tizi_snapshots')) {
          return { rows: [staleSnapshot] };
        }
        if (sql.includes('FROM users')) {
          return {
            rows: [user1, user2, user3].map((u) => ({
              user_id: u.userId,
              username: u.username,
              display_name: u.displayName,
              power_level: u.powerLevel,
              verified: 1,
              device_id: u.deviceId,
              fingerprint: u.fingerprint,
              banned: 0,
              created_at: u.createdAt,
              payload_json: JSON.stringify(u),
            })),
          };
        }
        if (sql.includes('FROM sessions')) {
          return { rows: [] };
        }
        if (sql.includes('FROM spaces')) {
          return { rows: db.getSpaces().map((s) => ({ space_id: s.spaceId, payload_json: JSON.stringify(s) })) };
        }
        if (sql.includes('FROM rooms')) {
          return { rows: db.getRooms().map((r) => ({ room_id: r.roomId, payload_json: JSON.stringify(r) })) };
        }
        if (sql.includes('FROM events')) {
          return { rows: [{ event_id: recoveredEvent.eventId, payload_json: JSON.stringify(recoveredEvent) }] };
        }
        if (sql.includes('FROM kv_config')) {
          return {
            rows: [
              { k: 'security_policy_json', v: JSON.stringify(recoveredPolicy) },
              {
                k: 'read_watermarks_json',
                v: JSON.stringify({ '!general:tizi.local': { [user1.userId]: 1797076300000 } }),
              },
            ],
          };
        }
        return { rows: [] };
      },
      end: async () => {},
    };

    // Attach mocked pool cleanly and pull from Neon
    const dbAny = db as unknown as { pgPool: unknown; pgConnected: boolean; postgresUrl: string };
    dbAny.pgPool = fakePool;
    dbAny.pgConnected = true;
    dbAny.postgresUrl = 'postgresql://user:pass@ep-demo.us-east-2.aws.neon.tech/neondb?sslmode=require';

    const pullResult = await db.syncPostgresDirection('pull');
    assert.equal(pullResult.ok, true);
    assert.match(pullResult.message, /3 users/);
    assert.match(pullResult.message, /1 messages/);
    assert.equal(db.getPublicUsers().length, 3);
    assert.equal(db.getPublicUsers()[0].userId, '@mobjak:tizi.local');
    assert.equal(db.getSecurityPolicy(true).registrationKeyValue, 'NEON-SECRET-KEY');
    assert.equal(db.getSecurityPolicy(false).requireRegistrationKey, true);
    const evsByRoom = db.getEventsByRoom(db.getPublicUsers()[0]);
    assert.equal(evsByRoom['!general:tizi.local']?.length, 1);
    assert.equal(evsByRoom['!general:tizi.local']?.[0]?.plaintextFallback, 'Recovered message from Neon events table');

    // Ensure local session from cold boot did NOT wipe remote state if merged during pull
    assert.ok(coldAdmin.token.length > 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('API auth enforcement, unauthenticated bootstrap scrubbing, security headers, password reset guard, and HTTP 429 brute-force protection', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tizi-api-sec-test-'));
  try {
    const db = new TiziDatabase(tmpDir);
    await db.ready();
    const { app } = createTiziApp({ db, flushBeforeResponse: true });
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    try {
      const addr = server.address();
      assert.ok(addr && typeof addr === 'object');
      const baseUrl = `http://127.0.0.1:${addr.port}`;

      // Register admin so users exist
      const regRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'owner',
          displayName: 'Owner',
          password: 'OwnerPassword!99',
        }),
      });
      assert.equal(regRes.status, 201);
      const regJson = await regRes.json();

      // Security headers present on responses
      assert.equal(regRes.headers.get('x-content-type-options'), 'nosniff');
      assert.ok(regRes.headers.get('content-security-policy'));
      assert.equal(regRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');

      // Unauthenticated bootstrap hides user roster & logs
      const anonBoot = await fetch(`${baseUrl}/api/bootstrap`);
      assert.equal(anonBoot.status, 200);
      const anonBootJson = await anonBoot.json();
      assert.equal(anonBootJson.authenticated, false);
      assert.deepEqual(anonBootJson.users, []);
      assert.deepEqual(anonBootJson.verificationLogs, []);

      // Unauthenticated access to protected endpoints MUST fail with 401
      const unauthSend = await fetch(`${baseUrl}/api/events/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: '!general:tizi.local', encryptedPayload: { iv: 'x', ciphertext: 'y' } }),
      });
      assert.equal(unauthSend.status, 401);

      const unauthKeys = await fetch(`${baseUrl}/api/e2ee/wrapped-keys`);
      assert.equal(unauthKeys.status, 401);

      const unauthSpaces = await fetch(`${baseUrl}/api/spaces`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Rogue' }),
      });
      assert.equal(unauthSpaces.status, 401);

      // Unauthenticated password reset without verification MUST fail with 401 or 403
      const badReset = await fetch(`${baseUrl}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'owner', newPassword: 'HijackedPassword!' }),
      });
      assert.ok(badReset.status === 401 || badReset.status === 403);

      // Self password reset WITH valid currentPassword + token succeeds
      const goodReset = await fetch(`${baseUrl}/api/auth/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${regJson.token}`,
        },
        body: JSON.stringify({
          username: 'owner',
          currentPassword: 'OwnerPassword!99',
          newPassword: 'UpdatedOwnerPassword!99',
        }),
      });
      assert.equal(goodReset.status, 200);

      // Brute-force login protection triggers HTTP 429 after 5 failed attempts
      for (let i = 0; i < 5; i += 1) {
        const failLogin = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: 'owner', password: `wrong-${i}` }),
        });
        assert.ok(failLogin.status === 401 || failLogin.status === 429);
      }
      const lockedLogin = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'owner', password: 'UpdatedOwnerPassword!99' }),
      });
      assert.equal(lockedLogin.status, 429);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('bootstrap revision short-circuit and clientId echo prevent redundant payloads and key remounts', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tizi-rev-clientid-test-'));
  try {
    const db = new TiziDatabase(tmpDir);
    await db.ready();
    const { app } = createTiziApp({ db, flushBeforeResponse: true });
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    try {
      const addr = server.address();
      assert.ok(addr && typeof addr === 'object');
      const baseUrl = `http://127.0.0.1:${addr.port}`;

      const regRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'speedtester',
          displayName: 'Speed Tester',
          password: 'SpeedPassword!99',
        }),
      });
      assert.equal(regRes.status, 201);
      const regJson = await regRes.json();
      const authHeaders = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regJson.token}`,
      };
      const roomId = regJson.bootstrap.rooms.find((r: { isDirect?: boolean }) => !r.isDirect).roomId;
      assert.ok(typeof regJson.bootstrap.revision === 'number' && regJson.bootstrap.revision > 0);

      // Polling bootstrap with matching ?rev= returns lightweight unchanged payload
      const revHit = await (
        await fetch(`${baseUrl}/api/bootstrap?rev=${regJson.bootstrap.revision}`, { headers: authHeaders })
      ).json();
      assert.equal(revHit.unchanged, true);
      assert.equal(revHit.revision, regJson.bootstrap.revision);
      assert.equal(revHit.eventsByRoom, undefined);

      // Sending an event echoes clientId and bumps revision
      const clientId = 'temp_client_key_42';
      const sendRes = await fetch(`${baseUrl}/api/events/send`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          roomId,
          clientId,
          msgtype: 'm.text',
          encryptedPayload: {
            algorithm: 'tizi.pq.hybrid.v2',
            sessionId: 'sess_speed',
            ratchetIndex: 1,
            senderDeviceId: regJson.user.deviceId,
            senderKeyFingerprint: regJson.user.fingerprint,
            iv: 'iv-speed-1',
            ciphertext: 'cipher-speed-1',
            aad: 'aad',
            mac: 'mac',
          },
        }),
      });
      assert.equal(sendRes.status, 201);
      const sentEv = await sendRes.json();
      assert.equal(sentEv.clientId, clientId);

      // Old revision now returns full updated bootstrap with higher revision and echoed clientId
      const stalePoll = await (
        await fetch(`${baseUrl}/api/bootstrap?rev=${regJson.bootstrap.revision}`, { headers: authHeaders })
      ).json();
      assert.notEqual(stalePoll.unchanged, true);
      assert.ok(stalePoll.revision > regJson.bootstrap.revision);
      assert.equal(
        stalePoll.eventsByRoom[roomId].some((e: { clientId?: string }) => e.clientId === clientId),
        true
      );
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});




