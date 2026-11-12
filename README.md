# tizi

An all-in-one end-to-end encrypted (E2EE) real-time chat platform and modern Matrix client powered by a Node.js + WebSocket server and the Cinny Folds UI.

## Features

- **End-to-End Encryption**: WebCrypto AES-256-GCM / Megolm ratchet for private rooms and direct messages.
- **Voice & Video Calling**: Built-in WebRTC mesh calling with screen sharing, participant status, and mute/deafen controls.
- **Multi-Database Support**: Seamless switching and dual-persistence across SQLite, PostgreSQL, MySQL, and JSON storage.
- **Spaces & Rooms**: Full hierarchical spaces, rooms, topic management, discoverability controls, and join requests.
- **Role-Based Access Control**: Granular permissions, custom roles, and moderation tools.
- **Rich Media**: Integrated GIF picker, custom sticker packs, rich text editing, attachments, and reactions.
- **Modern Responsive UI**: Clean, accessible layout built on React and Folds design system.

## Tech Stack

- **Frontend**: React 18, Vite, Folds UI, Vanilla Extract, Jotai, TanStack Query
- **Backend**: Node.js, Express, WebSocket (`ws`), TypeScript (`tsx`)
- **Storage**: SQLite (`sqlite3` / embedded), PostgreSQL (`pg`), MySQL (`mysql2`), JSON snapshot
- **Real-time**: WebSockets for live timeline events, typing indicators, and call signaling

## Getting Started

### Prerequisites

- Node.js >= 18
- npm or bun

### Installation

```bash
# Clone the repository
git clone https://github.com/mobjakdebug/tizi.git
cd tizi

# Install dependencies
npm install
```

### Configuration

Copy the example environment file:

```bash
cp .env.example .env
```

Configuration options in `.env`:

```env
PORT=3000
NODE_ENV=development
DB_DRIVER=sqlite          # Driver: sqlite | postgres | mysql | json
SQLITE_PATH=./data/tizi.sqlite
JSON_DB_PATH=./data/tizi-db.json

# Optional external databases:
# DATABASE_URL=postgres://user:password@localhost:5432/tizi
# MYSQL_URL=mysql://user:password@localhost:3306/tizi
```

### Running the App

```bash
# Start development server (serves API, WebSocket, and client)
npm run dev

# Or build for production
npm run build
npm start
```

Once running, navigate to `http://localhost:3000`.

## License

This project is licensed under the [AGPL-3.0 License](LICENSE).
