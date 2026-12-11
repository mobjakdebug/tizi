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
  function broadcast(payload: Record<string, unknown>) {
    if (!wssRef) return;
    const raw = JSON.stringify(payload);
    wssRef.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    });
  }

  const { app, callsByRoom } = createTiziApp({ db, broadcast });
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  wssRef = wss;

  wss.on('connection', (ws) => {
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
        serverVersion: 'tizi-node-e2ee/2.0.0',
        cipherSuite: 'm.megolm.v1.aes-sha2 (WebCrypto AES-256-GCM)',
        dbDriver: db.getStatus().activeDriver,
        callsByRoom,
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
        if (msg.type === 'typing') {
          broadcast({
            type: 'typing',
            roomId: msg.roomId,
            userId: msg.userId,
            isTyping: Boolean(msg.isTyping),
          });
        } else if (msg.type === 'call_update' && msg.roomId && msg.userId) {
          const list = callsByRoom[msg.roomId] || [];
          const existing = list.find((p) => p.userId === msg.userId);
          const nextParticipant: CallParticipantState = {
            userId: msg.userId,
            muted: Boolean(msg.muted),
            deafened: Boolean(msg.deafened),
            cameraOn: Boolean(msg.cameraOn),
            screenSharing: Boolean(msg.screenSharing),
            speaking: Boolean(msg.speaking),
            joinedAt: existing?.joinedAt || Date.now(),
          };
          callsByRoom[msg.roomId] = existing
            ? list.map((p) => (p.userId === msg.userId ? nextParticipant : p))
            : [...list, nextParticipant];
          broadcast({
            type: 'call_updated',
            roomId: msg.roomId,
            participants: callsByRoom[msg.roomId],
          });
        } else if (msg.type === 'call_leave' && msg.roomId && msg.userId) {
          const list = callsByRoom[msg.roomId] || [];
          callsByRoom[msg.roomId] = list.filter((p) => p.userId !== msg.userId);
          broadcast({
            type: 'call_updated',
            roomId: msg.roomId,
            participants: callsByRoom[msg.roomId],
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
