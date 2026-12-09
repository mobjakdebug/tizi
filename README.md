<div align="center">
  <img src="public/assets/aistudio/Gemini_Generated_Image_e4ldkpe4ldkpe4ld_4cc7d410.jpg" alt="tizi emblem" width="88" style="border-radius: 50%;" />
  <h1>tizi</h1>
  <p><strong>Self-Hosted, End-to-End Encrypted Real-Time Communication Platform</strong></p>
  <p>
    Unified Telegram Web A interface · WebCrypto <code>AES-256-GCM</code> &amp; <code>ECDH P-256</code> · WebRTC Voice &amp; Screen Share · Hot-Swappable 4-Engine SQL Persistence
  </p>
</div>

<p align="center">
  <img src="public/screenshots/tizi-hero-banner.jpg" alt="tizi encrypted communication platform" width="100%" />
</p>

---

## Interface Showcase

### 1. Unified 3-Column Encrypted Workspace
Telegram Web A (`telegram-tt`) 3-column layout with folder tabs (**All**, **DMs**, **Servers**), curved outgoing/incoming message bubbles, chat wallpaper patterns, instant search, replies, polls, voice notes, and a collapsible **Group Info & Member Verification** drawer.

![tizi 3-Column Encrypted Workspace](public/screenshots/tizi-chat.png)

---

### 2. Definable Themes & Live Chat Personalization
Switch instantaneously across **Night**, **Tinted**, **Day**, and **Pure Black (OLED)** presets, pick custom accent colors, toggle wallpapers (**Pattern**, **Gradient**, **Solid**), and tune message typography and bubble corner radii via CSS variables.

![tizi Definable Themes and Settings](public/screenshots/tizi-themes.png)

---

### 3. Server Administration & Multi-Engine Database Governance
Telegram-native Server Administration console featuring live engine telemetry, hot-swappable storage drivers (**SQLite WAL**, **PostgreSQL**, **MySQL / MariaDB**, **JSON Store**), 10-table live migrations with SHA-256 checksum receipts, an interactive SQL runner, security/approval gates, member management, role permission matrices, and channel ordering.

![tizi Server Administration Console](public/screenshots/tizi-admin.png)

---

### 4. Authentication & Mobile-First Experience
Clean Telegram-style sign-in and account switching alongside a dedicated mobile layout (`<= 900px`) with zero-overflow full-screen chat navigation, fixed pill composer, and responsive admin controls.

<table>
  <tr>
    <td width="66%" valign="top">
      <img src="public/screenshots/tizi-login.png" alt="tizi Authentication Screen" width="100%" />
      <p align="center"><sub><strong>Desktop Authentication &amp; Saved Sessions</strong></sub></p>
    </td>
    <td width="34%" valign="top">
      <img src="public/screenshots/tizi-mobile.png" alt="tizi Mobile Encrypted Chat" width="100%" />
      <p align="center"><sub><strong>Mobile Chat &amp; Composer (390×844)</strong></sub></p>
    </td>
  </tr>
</table>

---

## Core Capabilities

### End-to-End Encryption & Device Trust
- **Client-Side `AES-256-GCM` Payloads**: Every channel message, direct message, attachment, poll, and voice note is encrypted client-side via WebCrypto with authenticated additional data (`AAD`) bound to room ID, sender ID, and ratchet generation.
- **Per-Device `ECDH P-256` Key Exchange**: Each session generates and persists a local `ECDH P-256` keypair, publishing its public JWK and SHA-256 fingerprint for peer verification and room key rotation.
- **7-Emoji Short Authentication Strings (SAS)**: Deterministic 7-emoji safety verification codes allow members to audit peer identities out-of-band.

### Strict Role-Based Access Control & Onboarding Gates
- **Server Owner (`PL 100`) & Administrators**: Complete governance over storage engines, SQL queries, registration keys, approval queues, member isolation policies, role creation, and channel rules.
- **Moderators (`PL 50`)**: Authorized to pin messages, redact messages, and moderate channels without exposing server-level database or owner controls.
- **Members (`PL 0`)**: Scoped strictly to permitted channels and encrypted DMs; administrative APIs reject unauthorized requests with `HTTP 403 Forbidden`.
- **Registration Keys & Join Approval Queue**: Enforce server invite keys, require administrator approval before admitting new accounts, or enable strict new-user isolation with a dedicated pending-approval screen.

### Real-Time Collaboration, WebRTC & Rich Media
- **WebRTC Voice Lounges & Screen Sharing**: Instant peer-to-peer audio and screen sharing rooms coordinated via WebSockets (`/ws`) with live speaking indicators and mute/deafen toggles.
- **Voice Notes, Polls & Unified Attach Menu**: Record microphone voice notes with live waveform bars (or test audio synthesis in headless environments), run encrypted polls, share files/images, and insert custom stickers or GIFs from the composer attachment popover.
- **Telegram Folder Strip & Saved Messages**: Filter conversations cleanly across **All**, **DMs**, and individual **Servers**, plus quick access to **Contacts** and **Saved Messages** (bookmarks and `@mentions`).

### Multi-Engine Database Governance & Zero-Downtime Migration
- **4 Synchronized Storage Drivers**:
  1. **SQLite (`node:sqlite` WAL Mode)** — High-performance embedded relational default (`data/tizi.sqlite`).
  2. **PostgreSQL (`pg.Pool` + SQL Mirror)** — Connects to external `DATABASE_URL` clusters or operates with an embedded relational mirror.
  3. **MySQL / MariaDB (`mysql2` + SQL Mirror)** — Connects to external `MYSQL_URL` servers or operates with an embedded relational mirror.
  4. **JSON Atomic Store** — Portable document snapshot store (`data/tizi-db.json`).
- **Live Engine Switching & Checksummed Migrations**: Migrate all 10 relational tables (`users`, `sessions`, `spaces`, `rooms`, `events`, `roles`, `stickers`, `gifs`, `audit_logs`, `join_requests`) across engines at runtime with SHA-256 verification receipts and one-click JSON export/import.

---

## Quick Start

### Prerequisites
- **Node.js `>= 22.0.0`** (provides native `node:sqlite` support)

### Installation & Launch
```bash
# Install dependencies
npm install

# Start the full-stack tizi server (Express + WebSocket + Vite on port 3000)
npm run dev
```

Visit `http://localhost:3000`. The first account registered on a fresh node automatically becomes the **Server Owner (`PL 100`)**.

### Environment Configuration
Optional configuration variables defined in `.env.example`:

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `3000` | HTTP & WebSocket server port |
| `DB_DRIVER` | `sqlite` | Active engine: `sqlite` \| `postgres` \| `mysql` \| `json` |
| `SQLITE_PATH` | `./data/tizi.sqlite` | SQLite WAL database file path |
| `JSON_DB_PATH` | `./data/tizi-db.json` | Atomic JSON snapshot file path |
| `DATABASE_URL` | `""` | Optional external PostgreSQL connection URI |
| `MYSQL_URL` | `""` | Optional external MySQL / MariaDB connection URI |

---

## Verification & Testing

```bash
# Run E2EE, RBAC, multi-engine DB, theme, and admin unit tests
npx tsx --test \
  src/crypto/e2ee.test.ts \
  src/app/telegram/telegramTheme.test.ts \
  src/app/telegram/telegramAdminHelpers.test.ts

# Run TypeScript static typecheck
npm run lint

# Build production bundle
npm run build
```

---

## Project Structure

```text
├── public/
│   └── screenshots/                    # Verified application screenshots & hero banner
├── server.ts                           # Express API, WebSocket sync, WebRTC signaling & RBAC
├── src/
│   ├── app/
│   │   ├── telegram/                   # Unified Telegram Web A client architecture
│   │   │   ├── TelegramWorkspace.tsx   # 3-column shell, theme CSS tokens & mobile coordinator
│   │   │   ├── TelegramLeftColumn.tsx  # Chat list, folders, search, contacts, saved & settings
│   │   │   ├── TelegramChatColumn.tsx  # Encrypted timeline, bubble tails, composer & voice bar
│   │   │   ├── TelegramRightColumn.tsx # Group info drawer, user profile & E2EE device audit
│   │   │   ├── TelegramAdminView.tsx   # Server Administration (DBs, security, members, roles, channels)
│   │   │   ├── TelegramAuthScreen.tsx  # Telegram-style login, signup & saved session switcher
│   │   │   ├── TelegramAvatar.tsx      # Circular avatars, online dots & verified badges
│   │   │   ├── telegramTheme.ts        # Theme presets, accent system, message grouping & folder filters
│   │   │   ├── telegramAdminHelpers.ts # Engine cards, SQL presets, RBAC & formatting helpers
│   │   │   ├── telegramTheme.test.ts   # Theme, grouping & folder filtering tests
│   │   │   ├── telegramAdminHelpers.test.ts # Admin helper & DB matrix tests
│   │   │   └── telegram.css            # Telegram Web A tokens, bubbles, switches & responsive rules
│   │   └── cinny-node/                 # Core workspace context, modals & WebSocket/E2EE provider
│   │       └── CinnyNodeContext.tsx
│   ├── crypto/
│   │   ├── e2ee.ts                     # WebCrypto AES-256-GCM, ECDH P-256 & 7-emoji SAS engine
│   │   └── e2ee.test.ts                # Cryptographic, RBAC & multi-engine migration tests
│   ├── server/
│   │   └── db.ts                       # SQLite WAL, PostgreSQL, MySQL & JSON persistence driver
│   └── shared/
│       ├── types.ts                    # Shared client/server TypeScript interfaces
│       └── mediaCatalog.ts             # Permission evaluation & slash command parser
└── package.json
```