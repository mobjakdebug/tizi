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
        if (msg.type === 'authenticate' && !tokens.has(ws)) {
          const user = typeof msg.token === 'string' ? db.getUserByToken(msg.token) : null;
          if (!user) {
            ws.close(1008, 'Invalid session');
            return;
          }
          tokens.set(ws, msg.token);
          clearTimeout(authTimeout);
          ws.send(
            JSON.stringify(
              scopeWorkspacePayload(db, user, { type: 'hello', callsByRoom: db.getCallsByRoom() })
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
