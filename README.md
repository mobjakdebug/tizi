<div align="center">
  <h1>tizi</h1>
  <p>Your server. Your conversations.</p>
  <p>Self-hosted messaging with a Telegram A-inspired workspace.</p>
</div>

<p align="center">
  <a href="#run-it-locally">Run locally</a> ·
  <a href="#deploy">Deploy</a> ·
  <a href="SECURITY.md">Security model</a> ·
  <a href="docs/wiki/Home.md">Documentation</a>
</p>

> **Security status:** tizi is experimental. Its current client-side encryption is
> **not a secure end-to-end encryption protocol**: room keys are derived from
> metadata known to the server. Attachments, polls, and message metadata are also
> visible to the server. Do not use it for sensitive conversations. See
> [the threat model and remaining work](SECURITY.md).

## A chat app, not another dashboard

- **Conversations first.** A searchable chat list, personal chats, server folders,
  grouped message bubbles, replies, reactions, pins, and saved messages.
- **An uncluttered workspace.** Night, Day, Tinted, and OLED themes, adjustable
  text size, and a collapsible chat-info panel. On phones, the list and conversation
  get their own screens.
- **Less lost work.** Per-chat drafts stay in memory while you switch conversations.
  Failed text sends keep the draft and show an error with a retry action. Pending
  messages are distinguished from confirmed sends.
- **Media and voice.** File sharing, voice notes, polls, custom stickers/GIFs,
  and peer-to-peer WebRTC voice rooms.
- **Server controls.** Registration keys, approval requests, roles, scoped
  moderation, and database administration.

The interface adapts a small, attributed set of primitives from
[Telegram Web A](https://github.com/Ajaxy/telegram-tt), not Telegram’s network or
authentication stack. See [source provenance and licenses](THIRD_PARTY_NOTICES.md).

## Run it locally

Use **Node.js 24 LTS** and npm. No Docker, Matrix homeserver, database download,
or browser-testing installation is needed for local development.

```sh
git clone --depth 1 https://github.com/mobjakdebug/tizi.git
cd tizi
npm ci --ignore-scripts --no-audit --no-fund
```

Copy [`.env.example`](.env.example) to `.env` (`cp .env.example .env` on Unix,
`Copy-Item .env.example .env` in PowerShell), then run:

```sh
npm run dev
```

Open **http://localhost:3000**. The first registered account owns the instance.
Create that account before exposing the server to the internet. New passwords
must contain 10–256 characters; existing accounts can still sign in with their
old passwords.

**Use a clean data directory.** The repository has legacy database files in
`data/`. The example configuration uses `var/tizi/` to avoid booting an instance
with those old accounts or sessions. Changing the data path does not migrate an
existing installation: back it up and point to its existing files deliberately.

## Deploy

### One Node.js server (recommended)

The same process serves the UI, `/api`, and authenticated `/ws` connections.
Use a persistent disk and an HTTPS reverse proxy.

1. Install dependencies as above, then run `npm run build`.
2. Set these values in `.env`:

   ```dotenv
   NODE_ENV=production
   PORT=3000
   TIZI_DATA_DIR=./var/tizi
   PUBLIC_ORIGIN=https://chat.example.com
   # Only if exactly one trusted reverse proxy is in front of Node:
   TRUST_PROXY_HOPS=1
   ```

3. Run `npm start` under your process supervisor.
4. Proxy both HTTP and WebSocket upgrade traffic to port 3000. Keep that port
   private when using a reverse proxy.
5. Create the owner account, review **Menu → Server Admin**, and configure
   registration restrictions before inviting people.

`PUBLIC_ORIGIN` must be the exact external origin.
Only configure proxy trust for infrastructure you control. HTTPS is required
outside localhost for WebCrypto and microphone access.

`npm run preview` previews the frontend build only; it is **not** the application
server. The existing Nginx-only Dockerfile is also frontend-only and does not run
the messaging API.

### Vercel / serverless

[`api/index.ts`](api/index.ts) and [`vercel.json`](vercel.json) provide the API
entry point and SPA routing. Configure a persistent PostgreSQL database through
`DATABASE_URL`. Vercel HTTPS origins are detected automatically. `PUBLIC_ORIGIN`
can pin the production origin; preview deployments also accept their own exact
request host, not arbitrary `*.vercel.app` sites.

Keep Vercel Deployment Protection enabled if needed. The manifest includes preview
access cookies, so it does not redirect an authenticated browser to Vercel SSO.

- WebSocket hosting is not provided by Vercel Functions; the client uses HTTP
  polling instead.
- Function filesystems are temporary. Do not rely on local SQLite/JSON there.
- The current external-SQL implementation uses snapshots and local state. It is
  not a transactional, multi-writer architecture; concurrent function instances
  can still conflict. Prefer the long-running Node deployment for dependable chat.

## Configuration

Node loads `.env` automatically for `npm run dev` and `npm start`. Never commit
credentials, real database exports, or session tokens.

| Variable           | Default / example          | Purpose                                                        |
| ------------------ | -------------------------- | -------------------------------------------------------------- |
| `PORT`             | `3000`                     | HTTP and WebSocket port                                        |
| `NODE_ENV`         | `development`              | `production` serves the built frontend                         |
| `TIZI_DATA_DIR`    | example: `./var/tizi`      | Directory for local database files; code fallback is `./data`  |
| `DB_DRIVER`        | `sqlite`                   | `sqlite`, `json`, `postgres`, or `mysql`                       |
| `SQLITE_PATH`      | optional                   | Explicit SQLite path; overrides the data-directory default     |
| `JSON_DB_PATH`     | optional                   | Explicit JSON path; overrides the data-directory default       |
| `DATABASE_URL`     | optional                   | PostgreSQL connection string                                   |
| `MYSQL_URL`        | optional                   | MySQL/MariaDB connection string                                |
| `PUBLIC_ORIGIN`    | `https://chat.example.com` | Expected browser origin for API and WebSocket requests         |
| `TRUST_PROXY_HOPS` | unset                      | Exact trusted proxy count; leave unset for a direct connection |

Remote PostgreSQL TLS certificate verification is enabled. Configure a trusted
CA rather than turning verification off for a self-signed database.

## Daily use

| Action                              | How                                                     |
| ----------------------------------- | ------------------------------------------------------- |
| Send / insert a line break          | `Enter` / `Shift+Enter` (IME composition does not send) |
| Search chats and messages           | Search field or `Ctrl/Cmd+F`                            |
| Jump to a conversation              | `Ctrl/Cmd+K`                                            |
| Resize the desktop chat list        | Drag its divider, or focus it and use arrow keys        |
| Close a menu, dialog, or info panel | `Escape`                                                |
| Change appearance                   | Menu → Settings & Themes                                |

Drafts survive chat switches in the current session, not page reloads. They are
not written to browser storage. Saved sign-in tokens and device keys **are**
stored in the browser; treat a shared browser profile as a signed-in device.

## Checks without filling your disk

[GitHub Actions](../../actions/workflows/build-pull-request.yml) runs type checks,
unit/security regression tests, the production build, and Chromium UX checks.
When artifact uploads are enabled, **browser-evidence** contains desktop/mobile
screenshots, traces on failure, and an HTML report. Small test screenshots also
appear in the runner logs when artifact quota is unavailable. Browsers are
installed only on the disposable runner.

For local checks after installing dependencies:

```sh
npm run typecheck
npm test
npm run build
```

Browser tests live separately in [`tests/browser/`](tests/browser/); their
dependencies are not part of the main app install. Keep CI artifacts short-lived
and never test with production accounts or databases.

## Backups and upgrades

- Back up the full data directory and any external database before upgrades or
  switching storage engines. For a simple SQLite file copy, stop the process first
  so its WAL cannot be missed.
- Database exports contain password hashes, live bearer tokens, keys, and chat
  content/metadata. Restrict and encrypt backups.
- Password changes revoke the user’s prior sessions. Anonymous password reset and
  shared-registration-key password recovery are not supported. Contact an owner
  for account recovery.
- Updating this code does not erase plaintext from older events, backups, or Git
  history. Rotate credentials that have appeared in tracked files.

## Project map

```text
src/app/telegram/       Active chat UI, themes, dialogs, and media views
src/app/cinny-node/     Client state and API integration
src/server/            Express API, authorization, realtime transport, persistence
src/crypto/            Experimental client-side cryptography
src/shared/            Shared API types and permissions
tests/browser/         CI-only Playwright UX tests
docs/wiki/             Architecture, access control, and storage notes
```

## Contributing and license

Keep changes focused, add a regression test for security fixes, and describe how
you checked desktop, mobile, and error states. See [CONTRIBUTING.md](CONTRIBUTING.md)
and [SECURITY.md](SECURITY.md) before opening an issue about a vulnerability.

tizi retains [Cinny](https://github.com/cinnyapp/cinny) code under
[AGPL-3.0-only](LICENSE). Adapted Telegram Web A source remains GPL-3.0; see
[third-party notices](THIRD_PARTY_NOTICES.md). There is no affiliation with Telegram.
