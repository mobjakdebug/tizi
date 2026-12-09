# Architecture & Encryption

## Client-Server Flow

tizi runs a single Node.js process (`server.ts`) combining Express REST endpoints, WebSocket real-time sync (`/ws`), and Vite/static frontend delivery on port `3000`.

- REST handles authentication, database governance, moderation actions, uploads, and message history pagination.
- WebSockets broadcast new encrypted events, reactions, edits, presence updates, user/role updates, moderation changes, and WebRTC signaling.

## Client-Side Encryption (`src/crypto/e2ee.ts`)

Messages, attachments, polls, and voice notes are encrypted in the browser before upload:

1. **Symmetric Payloads (`AES-256-GCM`)**: Encrypted using WebCrypto with authenticated additional data (`AAD`) binding each ciphertext to its `roomId`, `senderId`, and ratchet generation.
2. **Per-Device Keypairs (`ECDH P-256`)**: Each browser session creates and stores a local `ECDH P-256` keypair and publishes its public JWK + SHA-256 fingerprint to `/api/users/me/keys` for peer device verification and key rotation.
3. **Out-of-Band Verification (7-Emoji SAS)**: Computes a deterministic 7-emoji short authentication string from paired device public keys so users can verify peers in **Group Info** or **User Info**.

## Voice Rooms & Media

- **Voice Channels**: Audio and screen-sharing rooms use peer-to-peer WebRTC connections coordinated through WebSocket offer/answer/ICE relay messages, with active speaker and mute/deafen state broadcast across participants.
- **Voice Notes & Uploads**: Voice messages record audio blobs (with Web Audio synthesis fallback when no hardware mic is available in tests), upload to `/api/uploads`, and attach encrypted metadata to timeline events.
