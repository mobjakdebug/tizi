import express from 'express';
import http from 'http';
import path from 'path';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import type { CallParticipantState } from './src/shared/types.js';
import { createTiziApp } from './src/server/createApp.js';
import { TiziDatabase } from './src/server/db.js';

export { sanitizeTextInput } from './src/server/createApp.js';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  process.on('uncaughtException', (err) => {
    console.error('[tizi-server] Caught exception:', err?.message || err);
  });
  process.on('unhandledRejection', (reason) => {
    console.error('[tizi-server] Caught unhandled rejection:', reason);
  });

  const db = new TiziDatabase();
  await db.ready();

  let wssRef: WebSocketServer | null = null;
  const socketAuth = new WeakMap<WebSocket, string | null>();

  function broadcast(payload: Record<string, unknown>) {
    if (!wssRef) return;
    const targetUserIds = Array.isArray(payload.targetUserIds)
      ? (payload.targetUserIds as string[])
      : null;
    const roomId = typeof payload.roomId === 'string' && payload.roomId ? payload.roomId : null;
    const cleanPayload: Record<string, unknown> = { ...payload };
    delete cleanPayload.targetUserIds;
    const raw = JSON.stringify(cleanPayload);

    const publicUsers = db.getPublicUsers();
    const userById = new Map(publicUsers.map((u) => [u.userId, u]));
    const roomAccessCache = new Map<string, boolean>();

    wssRef.clients.forEach((client) => {
      if (client.readyState !== WebSocket.OPEN) return;
      const clientUserId = socketAuth.get(client);
      if (!clientUserId) return;
      if (targetUserIds && !targetUserIds.includes(clientUserId)) return;

      const user = userById.get(clientUserId);
      if (!user || user.banned) return;

      if (roomId) {
        let allowed = roomAccessCache.get(clientUserId);
        if (allowed === undefined) {
          allowed = db.getRoomsForUser(user).some((r) => r.roomId === roomId);
          roomAccessCache.set(clientUserId, allowed);
        }
        if (!allowed) return;
      }

      client.send(raw);
    });
  }

  const { app, callsByRoom } = createTiziApp({ db, broadcast });
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  wssRef = wss;

  wss.on('connection', (ws, req) => {
    let initialUserId: string | null = null;
    try {
      const parsed = new URL(req.url || '/ws', 'http://localhost');
      const token = parsed.searchParams.get('token');
      if (token) {
        const actor = db.getUserByToken(token);
        if (actor && !actor.banned) {
          initialUserId = actor.userId;
        }
      }
    } catch {}
    socketAuth.set(ws, initialUserId);

    const pingTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.ping();
        } catch {}
      }
    }, 15000);

    ws.on('close', () => {
      clearInterval(pingTimer);
    });

    ws.send(
      JSON.stringify({
        type: 'hello',
        serverVersion: 'tizi-node-pq/3.0.0',
        cipherSuite: 'ML-KEM-1024 + ECDH P-384 · ML-DSA-87 · AES-256-GCM',
        dbDriver: db.getStatus().activeDriver,
        ...(initialUserId ? { callsByRoom } : {}),
        timestamp: Date.now(),
      })
    );

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'ping') {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
          }
          return;
        }

        if (msg.type === 'auth') {
          const token = typeof msg.token === 'string' ? msg.token : '';
          const actor = token ? db.getUserByToken(token) : null;
          if (actor && !actor.banned) {
            socketAuth.set(ws, actor.userId);
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: 'auth_ok',
                  userId: actor.userId,
                  callsByRoom,
                })
              );
            }
          } else {
            socketAuth.set(ws, null);
          }
          return;
        }

        const authedUserId = socketAuth.get(ws);
        if (!authedUserId) return;
        const actor = db.getPublicUsers().find((u) => u.userId === authedUserId);
        if (!actor || actor.banned) return;

        const targetRoomId = typeof msg.roomId === 'string' ? msg.roomId : '';
        if (!targetRoomId || !db.getRoomsForUser(actor).some((r) => r.roomId === targetRoomId)) {
          return;
        }

        if (msg.type === 'typing') {
          broadcast({
            type: 'typing',
            roomId: targetRoomId,
            userId: authedUserId,
            isTyping: Boolean(msg.isTyping),
          });
        } else if (msg.type === 'call_update') {
          const list = callsByRoom[targetRoomId] || [];
          const existing = list.find((p) => p.userId === authedUserId);
          const nextParticipant: CallParticipantState = {
            userId: authedUserId,
            muted: Boolean(msg.muted),
            deafened: Boolean(msg.deafened),
            cameraOn: Boolean(msg.cameraOn),
            screenSharing: Boolean(msg.screenSharing),
            speaking: Boolean(msg.speaking),
            joinedAt: existing?.joinedAt || Date.now(),
          };
          callsByRoom[targetRoomId] = existing
            ? list.map((p) => (p.userId === authedUserId ? nextParticipant : p))
            : [...list, nextParticipant];
          broadcast({
            type: 'call_updated',
            roomId: targetRoomId,
            participants: callsByRoom[targetRoomId],
          });
        } else if (msg.type === 'call_leave') {
          const list = callsByRoom[targetRoomId] || [];
          callsByRoom[targetRoomId] = list.filter((p) => p.userId !== authedUserId);
          broadcast({
            type: 'call_updated',
            roomId: targetRoomId,
            participants: callsByRoom[targetRoomId],
          });
        }
      } catch {
        // Ignore malformed WS frame
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    // eslint-disable-next-line no-console
    console.log(`tizi All-in-One E2EE Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start tizi server:', err);
  process.exit(1);
});
