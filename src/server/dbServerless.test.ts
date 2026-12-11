import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { parseJsonResponse, shouldDisableRealtimeWebSocket } from '../app/cinny-node/apiClientHelpers';
import { createTiziApp } from './createApp';
import { isServerlessEnvironment, TiziDatabase } from './db';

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

test('createTiziApp serves bootstrap, auth register/login, and JSON 404 for unknown API paths', async () => {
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
