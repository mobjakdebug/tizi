import express from 'express';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createTiziApp } from './src/server/createApp.js';
import { TiziDatabase } from './src/server/db.js';
import { createRealtimeServer } from './src/server/realtime.js';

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
  let realtime: ReturnType<typeof createRealtimeServer> | undefined;
  const { app } = createTiziApp({ db, broadcast: (payload) => realtime?.broadcast(payload) });
  const server = http.createServer(app);
  realtime = createRealtimeServer(server, db);
  server.requestTimeout = 30000;
  server.headersTimeout = 15000;

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath, { dotfiles: 'deny' }));
    app.use((_req, res) => res.sendFile(path.join(distPath, 'index.html')));
  }
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`tizi listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start tizi server:', err);
  process.exit(1);
});
