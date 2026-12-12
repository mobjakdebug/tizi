import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { parseJsonResponse, shouldDisableRealtimeWebSocket } from '../app/cinny-node/apiClientHelpers';
import { createTiziApp } from './createApp';
import {
  isNeonConnectionString,
  isServerlessEnvironment,
  normalizePostgresConnectionString,
  resolveEnvPostgresUrl,
  TiziDatabase,
} from './db';

test('shouldDisableRealtimeWebSocket disables WebSockets on *.vercel.app or after 3 failed attempts', () => {
  assert.equal(shouldDisableRealtimeWebSocket('tizi-phi.vercel.app', 0), true);
  assert.equal(shouldDisableRealtimeWebSocket('preview-123.vercel.app', 0), true);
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
