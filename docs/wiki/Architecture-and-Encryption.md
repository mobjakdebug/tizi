# Architecture and encryption

## Request flow

`server.ts` runs Express and an authenticated WebSocket endpoint on one HTTP
server. Development uses Vite middleware; production serves `dist/`.

- `src/server/createApp.ts`: API endpoints, auth flows, and persistence integration.
- `src/server/security.ts`: shared API authorization and per-recipient broadcast
  filtering, including flat POST aliases used by serverless deployments.
- `src/server/realtime.ts`: bounded WebSocket frames, authentication timeout,
  session revalidation, and membership-scoped typing/call updates.
- `src/app/cinny-node/CinnyNodeContext.tsx`: browser state, HTTP fallback sync,
  optimistic sends, and key-helper integration.
- `src/app/telegram/`: the active React interface, with attributed Telegram A
  composer primitives and tizi-specific components.

The WebSocket connection sends `{ type: 'authenticate', token }` as its first
frame. HTTP requests use `Authorization: Bearer …`. Query-string bearer tokens
are not supported. Serverless deployments poll HTTP instead of opening sockets.

## Encryption limitations

Read [SECURITY.md](../../SECURITY.md) before relying on any encryption feature.
The current AES-GCM text key is derived from public room/session metadata.
Consequently, the server can decrypt it. The wire label resembles Matrix Megolm,
but this is not the Matrix Megolm protocol and is not secure E2EE.

ECDH P-256 device/key-envelope helpers are present, but are not the active text
key-distribution protocol. Attachments, voice-note bytes, polls, and metadata
remain readable by the server. New sends and edits no longer persist a separate
plaintext message fallback; historical plaintext is unchanged.

## Voice and media

Voice rooms use WebRTC peer connections, coordinated by authenticated room-scoped
signaling. Connectivity across restrictive networks is not guaranteed; production
NAT traversal requires further deployment work. Files and voice notes currently
travel as JSON data URLs within timeline events, not through a separate upload
service. The client limits file selection to 12 MB; the API caps JSON requests at
25 MB including encoding overhead.
