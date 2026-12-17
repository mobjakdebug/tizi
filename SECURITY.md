# Security model and reporting

## Status: experimental, not audited E2EE

Do not use tizi for sensitive conversations. This hardening pass closes several
API and realtime access-control gaps; it does not establish cryptographic
security against the server operator, a compromised server, or a compromised
browser.

### What the server can see

- Message text uses AES-GCM in the client, but `deriveMegolmRoomKey` derives its
  key from room IDs, session IDs, and a generation number known to the server.
  The server can therefore derive that key too. This is **not** secure E2EE,
  despite the legacy `m.megolm.v1.aes-sha2` wire label.
- New message/edit endpoints discard `plaintextFallback`. New clients also omit
  it and replace reply-preview text with a generic label. Older stored plaintext
  is not automatically erased.
- Attachments and voice-note bytes, file names, poll questions/options/votes,
  membership, reactions, timestamps, and other metadata are server-visible.
- ECDH key registration and wrapped-key helpers exist, but do not replace the
  active text-encryption key derivation. Verification badges and emoji comparison
  are not a substitute for an audited device-verification protocol.

Random per-session secrets, authenticated membership/key distribution, encrypted
media, revocation, forward secrecy, and an independently reviewed protocol remain
prerequisites for an E2EE claim. Do not build a new cryptographic protocol merely
to preserve the old marketing language.

## Protections in this revision

- API requests require a bearer session unless explicitly public (health,
  public auth policy/bootstrap, login, registration, and token resume).
- Room membership and author/management permissions are checked on the server,
  for both REST routes and their flat POST aliases. User identity cannot be
  supplied by a request body to impersonate another member.
- Realtime clients authenticate in their first frame, not in a logged URL.
  Each broadcast is scoped to its recipient’s accessible rooms. Direct messages
  are not delivered to nonparticipants, including instance administrators.
  Revoked sessions are rechecked on incoming frames and outgoing delivery.
- History, call signaling, and wrapped room keys are access-controlled. Wrapped
  keys are only retrievable for the authenticated recipient.
- Changing your password requires the current password. Administrator recovery
  does not hand the member’s session token to the administrator. Prior sessions
  are revoked.
- New passwords use salted scrypt. Legacy PBKDF2 passwords remain readable and
  upgrade after successful sign-in. New passwords require 10–256 characters;
  no universal default account password is supplied.
- Auth requests are rate-limited within the process. API replies are marked
  `no-store`; framing is blocked, media permissions are same-origin, and explicit
  cross-origin mutation requests are rejected.
- Remote PostgreSQL connections verify TLS certificates.

These are application-level boundaries, not protection against an operator with
database, source, backup, or SQL-console access. Owners can alter the application
or stored data and can reset member passwords. Administrative privileges must be
assigned only to trusted people.

## Deployment responsibilities and known limits

1. Use HTTPS, a clean persistent data directory, a private backend port, and a
   firewall. Claim the first owner account before making registration public.
2. Set `PUBLIC_ORIGIN` to the real external origin and trust only the exact number
   of reverse proxies you operate. Never trust arbitrary forwarded IP headers.
   Vercel uses external HTTPS; previews also accept their own exact request host
   when inheriting a production `PUBLIC_ORIGIN`. No wildcard origin is allowed.
3. Add upstream rate limits. In-memory limits reset on restart and are not shared
   between serverless instances. Large JSON attachments are buffered in memory.
4. The current browser stores bearer tokens and device private-key material in
   local storage. XSS, a hostile extension, or an unlocked browser profile can
   steal them. This revision does not migrate authentication to HttpOnly cookies.
5. The CSP currently restricts framing, objects, and base URLs; it is not a strict
   script policy. Rich media and external links need continued security review.
6. Shared catalogs and ordinary member profiles are visible to signed-in users.
   Bookmarks, favorites, and several metadata fields retain legacy shared storage
   semantics; do not treat them as a private vault.
7. SQL snapshots are not a transactional multi-instance database model. Use one
   long-running Node process for now; test backups and recovery.
8. Legacy runtime databases are still present in repository history. Ignoring
   `data/` does not remove already-tracked files or invalidate exposed secrets.
   Rotate exposed credentials and handle history cleanup separately after backup.

## Reporting a vulnerability

Use the repository’s **Security → Report a vulnerability** feature if available.
Do not open a public issue containing passwords, tokens, database snapshots, or
steps that compromise a live third-party instance. If private reporting is not
enabled, contact the repository owner to arrange a private channel before sending
details. No dedicated security email or response-time guarantee is currently
published.

Include the affected commit, deployment type, a minimal reproduction using test
accounts, expected/actual behavior, and suggested mitigation. Never include live
credentials. This document is not a security certification.
