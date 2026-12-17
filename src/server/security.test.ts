import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { createTiziApp } from './createApp';
import { TiziDatabase, hashPassword, verifyPassword } from './db';
import { createRealtimeServer } from './realtime';
import { scopeWorkspacePayload } from './security';
import { DEFAULT_SERVER_ROLES } from '../shared/mediaCatalog';

test('password hashes use salted scrypt and still verify legacy passwords', () => {
  const password = 'a long unique test passphrase';
  const first = hashPassword(password);
  const second = hashPassword(password);
  assert.match(first.hash, /^scrypt\$/);
  assert.notEqual(first.hash, second.hash);
  assert.equal(verifyPassword(password, first.salt, first.hash), true);
  assert.equal(verifyPassword('incorrect', first.salt, first.hash), false);
  const legacyHash = crypto.pbkdf2Sync(password, first.salt, 31000, 32, 'sha256').toString('hex');
  assert.equal(verifyPassword(password, first.salt, legacyHash), true);
});

test('registration accepts HTTPS Vercel preview origins after TLS termination but rejects other sites', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tizi-preview-origin-'));
  const db = new TiziDatabase(dir);
  await db.ready();
  const { app } = createTiziApp({ db });
  let receivedHost: string | undefined;
  const server = http.createServer((req, res) => {
    receivedHost = req.headers.host;
    app(req, res);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address() as { port: number };
  const base = `http://127.0.0.1:${address.port}`;
  const host = 'tizi-git-feat-telegram-a-polish-mob18.vercel.app';
  const saved = {
    VERCEL: process.env.VERCEL,
    VERCEL_ENV: process.env.VERCEL_ENV,
    PUBLIC_ORIGIN: process.env.PUBLIC_ORIGIN,
  };
  try {
    process.env.VERCEL = '1';
    process.env.VERCEL_ENV = 'preview';
    process.env.PUBLIC_ORIGIN = 'https://chat.example.com';
    // Native fetch replaces Host with the URL's localhost authority. A raw
    // request reproduces Vercel's external Host on an internal HTTP socket.
    const register = (origin: string, forwardedHost = host) =>
      new Promise<{ status: number | undefined; body: string }>((resolve, reject) => {
        const body = JSON.stringify({
          username: 'previewowner',
          password: 'preview-owner-passphrase',
        });
        const req = http.request(
          `${base}/api/auth/register`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(body),
              Host: host,
              Origin: origin,
              'X-Forwarded-Proto': 'https',
              'X-Forwarded-Host': forwardedHost,
            },
          },
          (res) => {
            let responseBody = '';
            res.setEncoding('utf8');
            res.on('data', (chunk: string) => {
              responseBody += chunk;
            });
            res.on('error', reject);
            res.on('end', () => resolve({ status: res.statusCode, body: responseBody }));
          }
        );
        req.on('error', reject);
        req.end(body);
      });
    assert.equal((await register('https://other.vercel.app')).status, 403);
    assert.equal((await register('https://attacker.example', 'attacker.example')).status, 403);
    assert.equal((await register(`http://${host}`)).status, 403);
    const response = await register(`https://${host}`);
    assert.equal(receivedHost, host);
    assert.equal(response.status, 201);
    assert.equal(JSON.parse(response.body).bootstrap.authenticated, true);
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {}
  }
});

test('API denies anonymous mutations, cross-chat access, spoofing, and password takeover', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tizi-security-'));
  const db = new TiziDatabase(dir);
  await db.ready();
  let realtime: ReturnType<typeof createRealtimeServer>;
  const { app } = createTiziApp({ db, broadcast: (payload) => realtime?.broadcast(payload) });
  const server = http.createServer(app);
  realtime = createRealtimeServer(server, db);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address() as { port: number };
  const base = `http://127.0.0.1:${address.port}`;
  const request = async (url: string, body?: object, token?: string, method = 'POST') => {
    const res = await fetch(`${base}/api${url}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: res.status, headers: res.headers, data: await res.json() };
  };
  try {
    const owner = (
      await request('/auth/register', { username: 'owner', password: 'owner-passphrase' })
    ).data;
    const alice = (
      await request('/auth/register', { username: 'alice', password: 'alice-passphrase' })
    ).data;
    const bob = (await request('/auth/register', { username: 'bob', password: 'bobby-passphrase' }))
      .data;
    const dm = db.createRoom({
      name: 'Alice and Bob',
      isDirect: true,
      creatorId: alice.user.userId,
      directUserId: bob.user.userId,
    });
    const roomId = owner.bootstrap.rooms[0].roomId;
    const payload = {
      algorithm: 'm.megolm.v1.aes-sha2',
      iv: 'test-iv',
      ciphertext: 'test-ciphertext',
      senderDeviceId: alice.user.deviceId,
    };
    for (const url of [
      '/rooms',
      '/spaces',
      '/events/send',
      '/events/update',
      '/events/delete',
      '/rooms/update',
      '/rooms/delete',
      '/rooms/pin',
      '/rooms/ratchet',
      '/rooms/call',
      '/users/device-key',
      '/e2ee/wrap-key',
      '/webrtc/signal',
      '/stickers',
      '/gifs',
      '/auth/reset-password',
    ]) {
      assert.equal((await request(url, {})).status, 401, url);
    }
    const publicBoot = await request('/bootstrap', undefined, undefined, 'GET');
    assert.deepEqual(publicBoot.data.users, []);
    assert.deepEqual(publicBoot.data.joinRequests, []);
    assert.deepEqual(publicBoot.data.verificationLogs, []);
    assert.equal(publicBoot.headers.get('cache-control'), 'no-store');
    assert.equal(publicBoot.headers.get('x-frame-options'), 'DENY');
    const crossOrigin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://untrusted.example' },
      body: JSON.stringify({ username: 'owner', password: 'owner-passphrase' }),
    });
    assert.equal(crossOrigin.status, 403);
    assert.equal(
      (
        await request(
          `/rooms/events?roomId=${encodeURIComponent(dm.roomId)}`,
          undefined,
          owner.token,
          'GET'
        )
      ).status,
      403
    );
    assert.equal(
      (
        await request(
          '/events/send',
          { roomId, senderId: owner.user.userId, encryptedPayload: payload },
          alice.token
        )
      ).status,
      403
    );
    assert.equal(
      (await request('/rooms/update', { roomId, memberIds: [alice.user.userId] }, alice.token))
        .status,
      403
    );
    assert.equal(
      (await request('/ROOMS/update', { roomId, memberIds: [alice.user.userId] }, alice.token))
        .status,
      404
    );
    assert.equal(
      (
        await request(
          `/rooms/${encodeURIComponent(dm.roomId)}`,
          { name: 'Not my chat' },
          owner.token,
          'PATCH'
        )
      ).status,
      403
    );
    assert.equal(
      (await request('/rooms/update', { roomId, sessionId: 'attacker-controlled' }, owner.token))
        .status,
      400
    );
    const sent = await request(
      '/events/send',
      { roomId, encryptedPayload: payload, plaintextFallback: 'must never be stored' },
      alice.token
    );
    assert.equal(sent.status, 201);
    assert.equal(sent.data.plaintextFallback, undefined);
    assert.equal(db.findEvent(roomId, sent.data.eventId)?.plaintextFallback, undefined);
    assert.equal(
      (
        await request(
          '/events/update',
          { roomId, eventId: sent.data.eventId, encryptedPayload: payload },
          bob.token
        )
      ).status,
      403
    );
    assert.equal(
      (await request('/events/delete', { roomId, eventId: sent.data.eventId }, bob.token)).status,
      403
    );
    assert.equal(
      (
        await request(
          `/rooms/${encodeURIComponent(roomId)}/events/${encodeURIComponent(sent.data.eventId)}`,
          { encryptedPayload: payload },
          bob.token,
          'PATCH'
        )
      ).status,
      403
    );
    assert.equal(
      (
        await request(
          '/events/update',
          {
            roomId,
            eventId: sent.data.eventId,
            reactionKey: '👍',
            reactionUserId: owner.user.userId,
          },
          bob.token
        )
      ).status,
      403
    );
    assert.equal(
      (
        await request(
          '/e2ee/wrapped-keys?userId=' + encodeURIComponent(owner.user.userId),
          undefined,
          bob.token,
          'GET'
        )
      ).status,
      403
    );
    assert.equal(
      (
        await request(
          '/webrtc/signal',
          { roomId: dm.roomId, signalType: 'peer-ready' },
          owner.token
        )
      ).status,
      403
    );
    db.updateRoom(roomId, { minSendPowerLevel: 50 });
    assert.equal(
      (await request('/events/send', { roomId, encryptedPayload: payload }, bob.token)).status,
      403
    );
    assert.equal(
      (
        await request(
          `/rooms/${encodeURIComponent(roomId)}/events`,
          { encryptedPayload: payload },
          bob.token
        )
      ).status,
      403
    );
    db.updateRoom(roomId, { minSendPowerLevel: 0 });
    assert.equal(
      (
        await request(
          '/auth/reset-password',
          { username: 'owner', newPassword: 'taken-over-password' },
          alice.token
        )
      ).status,
      403
    );
    assert.equal(
      (
        await request(
          '/auth/reset-password',
          { username: 'alice', newPassword: 'new-alice-passphrase', currentPassword: 'wrong' },
          alice.token
        )
      ).status,
      403
    );
    const changed = await request(
      '/auth/reset-password',
      {
        username: 'alice',
        newPassword: 'new-alice-passphrase',
        currentPassword: 'alice-passphrase',
      },
      alice.token
    );
    assert.equal(changed.status, 200);
    assert.equal(db.getUserByToken(alice.token), null);
    assert.ok(db.getUserByToken(changed.data.token));
    const recovered = await request(
      '/auth/reset-password',
      { username: 'alice', newPassword: 'owner-recovered-passphrase' },
      owner.token
    );
    assert.equal(recovered.status, 200);
    assert.equal(recovered.data.token, undefined);
    assert.equal(db.getUserByToken(changed.data.token), null);
    assert.equal(
      (await request(`/bootstrap?token=${owner.token}`, undefined, undefined, 'GET')).data
        .authenticated,
      false
    );
    assert.equal(
      scopeWorkspacePayload(db, owner.user, {
        type: 'event_created',
        event: { roomId: dm.roomId },
      }),
      null
    );
    const scoped = scopeWorkspacePayload(db, bob.user, {
      rooms: db.getRooms(),
      verificationLogs: db.getVerificationLogs(),
      dbStatus: db.getStatus(),
    })!;
    assert.deepEqual(scoped.verificationLogs, []);
    assert.equal((scoped.dbStatus as { sqlitePath: string }).sqlitePath, '');
    db.upsertRole({
      ...DEFAULT_SERVER_ROLES[1],
      roleId: 'role_support',
      powerLevel: 25,
      permissions: { ...DEFAULT_SERVER_ROLES[1].permissions, adminPanel: true },
    });
    db.updateUserProfile(bob.user.userId, { powerLevel: 25, roleIds: ['role_support'] });
    assert.equal(
      (
        await request(
          '/auth/reset-password',
          { username: 'owner', newPassword: 'privilege-escalation' },
          bob.token
        )
      ).status,
      403
    );
    db.updateUserProfile(bob.user.userId, { powerLevel: 0, roleIds: ['role_member'] });

    const socket = new WebSocket(`ws://127.0.0.1:${address.port}/ws`);
    await once(socket, 'open');
    const hello = once(socket, 'message');
    socket.send(JSON.stringify({ type: 'authenticate', token: bob.token }));
    assert.equal(JSON.parse(String((await hello)[0])).type, 'hello');
    const typing = once(socket, 'message');
    socket.send(
      JSON.stringify({ type: 'typing', roomId, userId: owner.user.userId, isTyping: true })
    );
    const typingPacket = JSON.parse(String((await typing)[0]));
    assert.equal(typingPacket.userId, bob.user.userId);
    const closed = once(socket, 'close');
    db.logoutToken(bob.token);
    socket.send(JSON.stringify({ type: 'ping' }));
    assert.equal((await closed)[0], 1008);
  } finally {
    for (const socket of realtime.wss.clients) socket.terminate();
    realtime.wss.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    // SQLite holds its handles until process exit on Windows.
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {}
  }
});
