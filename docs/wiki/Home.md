# tizi Wiki

Detailed technical documentation for running, configuring, and extending tizi.

## Pages

- [Architecture & Encryption](Architecture-and-Encryption.md): File layout, client-side WebCrypto flow, per-device keys, 7-emoji verification, and WebRTC voice signaling.
- [Databases & Migrations](Databases-and-Migrations.md): Multi-driver storage (`sqlite`, `postgres`, `mysql`, `json`), 10-table schema, live migrations, SQL console, and snapshot export/import.
- [Access Control, Moderation & RBAC](Access-Moderation-and-RBAC.md): Server roles, power levels, registration keys, join approval workflow, and channel/server/global kick & ban rules.

## Project Structure

```text
├── public/screenshots/               # UI preview screenshots
├── server.ts                         # Express HTTP server, REST API, WebSocket sync & WebRTC signaling
├── src/
│   ├── app/
│   │   ├── telegram/                 # Primary 3-column Telegram-style UI
│   │   │   ├── TelegramWorkspace.tsx
│   │   │   ├── TelegramLeftColumn.tsx
│   │   │   ├── TelegramChatColumn.tsx
│   │   │   ├── TelegramRightColumn.tsx
│   │   │   ├── TelegramAdminView.tsx
│   │   │   ├── TelegramAuthScreen.tsx
│   │   │   ├── TelegramAvatar.tsx
│   │   │   ├── telegramTheme.ts
│   │   │   ├── telegramAdminHelpers.ts
│   │   │   ├── telegramModerationHelpers.ts
│   │   │   └── telegram.css
│   │   └── cinny-node/               # Shared workspace context, WebSocket & E2EE state
│   ├── crypto/                       # WebCrypto AES-256-GCM, ECDH P-256 & 7-emoji SAS
│   ├── server/db.ts                  # Multi-engine storage & moderation persistence
│   └── shared/                       # Shared types, permissions & slash commands
└── docs/wiki/                        # Detailed technical documentation
```

## UI Gallery

| View | Preview |
| :--- | :--- |
| Desktop Workspace | ![Desktop Workspace](../../public/screenshots/tizi-chat.png) |
| Themes & Personalization | ![Themes](../../public/screenshots/tizi-themes.png) |
| Server Administration | ![Server Admin](../../public/screenshots/tizi-admin.png) |
| Login & Mobile | ![Login](../../public/screenshots/tizi-login.png) |
