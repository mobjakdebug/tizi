<p align="center">
  <img src="public/assets/aistudio/Gemini_Generated_Image_e4ldkpe4ldkpe4ld_4cc7d410.jpg" alt="tizi logo" width="84" style="border-radius: 18px;" />
</p>

# tizi — Self-Hosted End-to-End Encrypted Communication Platform

**tizi** is a self-hosted, end-to-end encrypted real-time communication platform built with TypeScript, React, Express, WebSockets, WebRTC, and a hot-swappable multi-engine persistence layer (**SQLite WAL**, **PostgreSQL**, **MySQL / MariaDB**, and **Atomic JSON Snapshots**).

---

## Interface Overview

### 1. Split-Screen Workstation Authentication
![tizi Authentication Screen](public/screenshots/tizi-login.png)

### 2. Home & Member Directory Hub
![tizi Home & Member Directory](public/screenshots/tizi-home.png)

### 3. End-to-End Encrypted Server Channels & Voice
![tizi Encrypted Channel Workspace](public/screenshots/tizi-chat.png)

### 4. Server Administration & Multi-Engine Database Governance
![tizi Server Administration & Database Console](public/screenshots/tizi-admin.png)

---

## Core Capabilities

### End-to-End Encryption & Device Identity
- **AES-256-GCM Room Payloads**: Every channel message, attachment, poll, and voice note is encrypted client-side via the WebCrypto API (`AES-256-GCM`) with authenticated additional data (`AAD`) bound to the room ID, sender ID, and session ratchet generation.
- **Per-Device ECDH P-256 Key Wrapping**: Each browser session generates and persists a local `ECDH P-256` keypair and publishes its public JWK and SHA-256 fingerprint for peer verification and room key wrapping.
- **7-Emoji Short Authentication Strings (SAS)**: Deterministic 7-emoji safety codes allow members to verify peer device keys out-of-band and record cryptographic audit entries.

### Strict Role-Based Access Control (RBAC)
- **Server Owner (`PL 100`) & Administrators**: Full access to the **Server Administration & Database Governance Console**, security policy controls, registration key management, join request approvals, role permission matrices, and channel level ordering.
- **Moderators (`PL 50`)**: Authorized to pin messages, redact messages from other members, and manage channel topics without exposing database or server-owner administration controls.
- **Members (`PL 0`)**: Scoped exclusively to authorized servers, public channels, and encrypted direct conversations. Non-admin users do not see the Admin Panel in the UI and receive `HTTP 403 Forbidden` on all `/api/admin/*`, `/api/roles*`, and privilege-escalation endpoints.

### Real-Time Channels, Voice Lounges & Rich Media
- **WebRTC Audio & Screen Sharing**: Instant voice lounges with live WebAudio speaking detection, mute/deafen controls, and peer-to-peer WebRTC signaling over `/ws`.
- **Voice Notes & Waveform Synthesis**: Record microphone voice notes with live waveform visualization or synthesize test audio notes when running in headless environments.
- **Interactive Polls, Threads, Replies & Reactions**: Real-time encrypted polls, message replies, forwarding, pinning, bookmarks, and custom sticker/GIF packs.

### Multi-Engine Database Governance & Live Migration
- **4 Supported Storage Drivers**:
  1. **SQLite (`node:sqlite` WAL Mode)**: Default high-performance embedded relational store (`data/tizi.sqlite`).
  2. **PostgreSQL (`pg.Pool` + Local SQL Mirror)**: Connects to remote `DATABASE_URL` instances or maintains an embedded relational mirror.
  3. **MySQL / MariaDB (`mysql2` + Local SQL Mirror)**: Connects to remote `MYSQL_URL` instances or maintains an embedded relational mirror.
  4. **JSON Atomic Store**: Human-inspectable atomic document store (`data/tizi-db.json`).
- **Zero-Downtime Engine Migration & Snapshots**: Administrators can migrate all 10 tables (`users`, `sessions`, `spaces`, `rooms`, `events`, `roles`, `stickers`, `gifs`, `audit_logs`, `join_requests`) between engines with SHA-256 checksum receipts, or export/import full JSON snapshots.

---

## Quick Start

### Prerequisites
- **Node.js** `>= 22.0.0` (includes built-in `node:sqlite` support)

### Installation & Development
```bash
# Install dependencies
npm install

# Start the full-stack tizi server (Express + WebSocket + Vite on port 3000)
npm run dev
```

Open `http://localhost:3000` in your browser. The first account registered on a fresh instance automatically receives **Server Owner (`PL 100`)** privileges.

### Running Tests & Typecheck
```bash
# Run the cryptographic, database, and RBAC unit test suite
npx tsx --test src/crypto/e2ee.test.ts

# Run TypeScript type verification
npm run lint

# Build production bundle
npm run build
```

---

## Project Structure

```text
├── public/
│   └── screenshots/          # High-resolution application screenshots
├── server.ts                 # Express + WebSocket + WebRTC signaling + RBAC API server
├── src/
│   ├── app/
│   │   └── cinny-node/
│   │       ├── CinnyNodeApp.tsx          # Root workspace layout & route guard
│   │       ├── CinnyNodeContext.tsx      # State, WebSocket sync, E2EE & API client
│   │       ├── TiziAuthPage.tsx          # Split-screen authentication workstation
│   │       ├── TiziHomeView.tsx          # Home, member directory, DMs & active voice hub
│   │       ├── CinnySidebarRail.tsx      # Left server & navigation rail
│   │       ├── CinnyRoomNavPanel.tsx     # Channel categories, DMs & user control pod
│   │       ├── CinnyRoomView.tsx         # Encrypted timeline, composer & voice bar
│   │       ├── CinnyMembersDrawer.tsx    # Role-grouped member sidebar & E2EE key footer
│   │       ├── CinnyViewsAndModals.tsx   # Explore, Inbox, Search & Settings modals
│   │       └── TiziAdminView.tsx         # Admin-only DB migration, security & RBAC console
│   ├── crypto/
│   │   ├── e2ee.ts                       # WebCrypto AES-256-GCM, ECDH P-256 & SAS verification
│   │   └── e2ee.test.ts                  # Automated unit & RBAC test suite
│   ├── server/
│   │   └── db.ts                         # Multi-engine persistence & live migration driver
│   └── shared/
│       ├── types.ts                      # Shared TypeScript interfaces
│       └── mediaCatalog.ts               # Permission calculator & command parser
└── package.json
```