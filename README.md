<div align="center">
  <img src="public/assets/aistudio/Gemini_Generated_Image_e4ldkpe4ldkpe4ld_4cc7d410.jpg" alt="tizi" width="76" style="border-radius: 50%;" />
  <h1>tizi</h1>
  <p>Self-hosted chat, channels, direct messages, and voice rooms.</p>
</div>

<p align="center">
  <img src="public/screenshots/tizi-for-our-heroes.png" alt="For our heroes, for our people" width="100%" />
</p>

<div align="center">
  <h3><em>For our heroes. For our people.</em></h3>
  <p>
    For the women who walked uncovered into the wind.<br />
    For the fathers, mothers, daughters, and sons who stood empty-handed against guns.<br />
    For every voice they tried to bury in the dark—we will not forget your names, your courage, or the freedom you stood for.
  </p>
  <p>
    When the lights are cut and silence is forced on a nation, people still deserve a way to find each other and speak freely.<br />
    This project is built with that memory in its heart.
  </p>
</div>

---

<p align="center">
  <img src="public/screenshots/tizi-chat.png" alt="tizi chat workspace" width="100%" />
</p>

## Quick Start

Requires **Node.js >= 22.0.0** (for native `node:sqlite`).

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The first account registered becomes the Server Owner.

For **Vercel**, deploy directly (`vercel.json` + `api/index.ts` are preconfigured) and set `DATABASE_URL` to a PostgreSQL database (such as Neon or Supabase) for permanent persistence across serverless cold starts. Realtime sync falls back automatically from WebSockets to polling on serverless hosts.

## What's Included

- **Messaging & Media**: DMs, server channels, replies, polls, bookmarks, voice notes, stickers/GIFs, and WebRTC voice rooms.
- **Themes & Mobile**: Night, Tinted, Day, and OLED presets with accent/wallpaper customization and a responsive mobile layout.
- **Moderation & Access**: Invite registration keys, join approval queue, role power levels, and channel/server/global kick and ban controls.
- **Storage**: Built-in SQLite (WAL) and JSON stores, plus optional PostgreSQL and MySQL/MariaDB support with live data migration.

## Environment Variables

Defined in [`.env.example`](.env.example):

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `PORT` | `3000` | Server HTTP & WebSocket port |
| `DB_DRIVER` | `sqlite` | `sqlite`, `postgres`, `mysql`, or `json` |
| `SQLITE_PATH` | `./data/tizi.sqlite` | SQLite database path |
| `JSON_DB_PATH` | `./data/tizi-db.json` | JSON snapshot path |
| `DATABASE_URL` | `""` | External PostgreSQL URI (optional) |
| `MYSQL_URL` | `""` | External MySQL / MariaDB URI (optional) |

## Scripts

```bash
npm run lint     # TypeScript check
npm run build    # Production build
npx tsx --test \
  src/crypto/e2ee.test.ts \
  src/app/telegram/telegramTheme.test.ts \
  src/app/telegram/telegramAdminHelpers.test.ts \
  src/app/telegram/telegramModerationHelpers.test.ts
```

## Wiki

Detailed technical docs live in [`docs/wiki/`](docs/wiki/Home.md):

- [Home & Project Structure](docs/wiki/Home.md)
- [Architecture & Encryption](docs/wiki/Architecture-and-Encryption.md)
- [Databases & Migrations](docs/wiki/Databases-and-Migrations.md)
- [Access Control, Moderation & RBAC](docs/wiki/Access-Moderation-and-RBAC.md)
