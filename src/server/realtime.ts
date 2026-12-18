import type http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import type { TiziDatabase } from './db.js';
import { canAccessRoom, scopeWorkspacePayload } from './security.js';
import { isAllowedBrowserOrigin } from './requestOrigin.js';

export function createRealtimeServer(server: http.Server, db: TiziDatabase) {
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 16 * 1024,
    perMessageDeflate: false,
  });
  const tokens = new WeakMap<WebSocket, string>();

  const broadcast = (payload: Record<string, unknown>) => {
    for (const client of wss.clients) {
      const user = db.getUserByToken(tokens.get(client));
      if (!user || client.readyState !== WebSocket.OPEN) continue;
      const scoped = scopeWorkspacePayload(db, user, payload);
      if (scoped) client.send(JSON.stringify(scoped));
    }
  };

  wss.on('connection', (ws, req) => {
    const encrypted = Boolean((req.socket as { encrypted?: boolean }).encrypted);
    if (
      req.headers.origin &&
      !isAllowedBrowserOrigin(req.headers.origin, {
        host: req.headers.host,
        protocol: encrypted ? 'https' : 'http',
      })
    ) {
      ws.close(1008, 'Origin not allowed');
      return;
    }
    const authTimeout = setTimeout(() => ws.close(1008, 'Authentication required'), 5000);
    let windowStart = Date.now();
    let frameCount = 0;
    ws.on('message', (data) => {
      if (Date.now() - windowStart >= 60000) {
        windowStart = Date.now();
        frameCount = 0;
      }
      if (++frameCount > 240) {
        ws.close(1008, 'Too many requests');
        return;
      }
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'authenticate' || msg.type === 'auth') {
          const token = typeof msg.token === 'string' ? msg.token : '';
          const user = token ? db.getUserByToken(token) : null;
          if (!user || user.banned) {
            if (msg.type === 'auth' && tokens.has(ws)) {
              tokens.delete(ws);
              ws.send(JSON.stringify({ type: 'auth_revoked' }));
              return;
            }
            if (msg.type === 'authenticate') {
              ws.close(1008, 'Invalid session');
            }
            return;
          }
          tokens.set(ws, token);
          clearTimeout(authTimeout);
          const hello = scopeWorkspacePayload(db, user, {
            type: 'hello',
            serverVersion: 'tizi-node-pq/3.0.0',
            cipherSuite: 'ML-KEM-1024 + ECDH P-384 · ML-DSA-87 · AES-256-GCM',
            dbDriver: db.getStatus().activeDriver,
            callsByRoom: db.getCallsByRoom(),
            timestamp: Date.now(),
          });
          ws.send(
            JSON.stringify(
              msg.type === 'auth'
                ? { ...hello, type: 'auth_ok', userId: user.userId }
                : hello
            )
          );
          return;
        }
        const user = db.getUserByToken(tokens.get(ws));
        if (!user) {
          ws.close(1008, 'Session expired');
          return;
        }
        if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
          return;
        }
        if (typeof msg.roomId !== 'string' || !canAccessRoom(db, user, msg.roomId)) return;
        if (msg.type === 'typing') {
          db.setTypingState({
            roomId: msg.roomId,
            userId: user.userId,
            displayName: user.displayName,
            isTyping: Boolean(msg.isTyping),
          });
          broadcast({
            type: 'typing',
            roomId: msg.roomId,
            userId: user.userId,
            isTyping: Boolean(msg.isTyping),
          });
        } else if (msg.type === 'call_update' || msg.type === 'call_leave') {
          const participants = db.updateCallParticipant({
            roomId: msg.roomId,
            userId: user.userId,
            action: msg.type === 'call_leave' ? 'leave' : 'join_or_update',
            muted: Boolean(msg.muted),
            deafened: Boolean(msg.deafened),
            cameraOn: Boolean(msg.cameraOn),
            screenSharing: Boolean(msg.screenSharing),
            speaking: Boolean(msg.speaking),
          });
          broadcast({ type: 'call_updated', roomId: msg.roomId, participants });
        }
      } catch {
        ws.close(1007, 'Invalid message');
      }
    });
    ws.on('close', () => clearTimeout(authTimeout));
    ws.on('error', () => ws.terminate());
  });
  return { wss, broadcast };
}
