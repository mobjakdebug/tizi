import type { IncomingMessage, ServerResponse } from 'http';
import { createTiziApp } from '../src/server/createApp.js';
import { TiziDatabase } from '../src/server/db.js';

const db = new TiziDatabase();
const { app } = createTiziApp({
  db,
  flushBeforeResponse: true,
});

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await db.ready();

  // Preserve or restore /api prefix if a Vercel rewrite strips it
  if (req.url && !req.url.startsWith('/api')) {
    req.url = `/api${req.url.startsWith('/') ? req.url : `/${req.url}`}`;
  }

  await new Promise<void>((resolve) => {
    res.once('finish', resolve);
    res.once('close', resolve);
    app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
  });
}
