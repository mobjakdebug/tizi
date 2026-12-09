# Databases & Migrations

tizi ships with a multi-engine persistence layer (`src/server/db.ts`) supporting four storage drivers managed at runtime from **Server Admin -> Databases** or configured via environment variables.

## Supported Drivers

| Driver | Backend | Notes |
| :--- | :--- | :--- |
| `sqlite` | `node:sqlite` (WAL mode) | Default embedded database (`./data/tizi.sqlite`). |
| `json` | Atomic JSON file | Human-readable snapshot store (`./data/tizi-db.json`). |
| `postgres` | `pg.Pool` + local mirror | Uses `DATABASE_URL` when supplied; mirrors locally if offline. |
| `mysql` | `mysql2/promise` + local mirror | Uses `MYSQL_URL` when supplied; mirrors locally if offline. |

## Synchronized Tables (10)

All engines store and migrate the following 10 tables/collections:

1. `users` (accounts, power levels, role IDs, device keys, global `banned` flag)
2. `sessions` (bearer session tokens and expiry)
3. `spaces` (server folders, `memberIds`, `bannedUserIds`)
4. `rooms` (channels and DMs, `memberIds`, `bannedUserIds`, slowmode, `minSendPowerLevel`)
5. `events` (encrypted timeline messages, polls, bookmarks, reactions)
6. `roles` (permission matrices and power levels)
7. `stickers` (custom sticker packs)
8. `gifs` (custom GIF catalog)
9. `audit_logs` (verification, database, security, and moderation events)
10. `join_requests` (pending/approved/rejected onboarding requests)

## Live Migrations, SQL Console & Snapshots

- **Live Engine Migration**: Copy all 10 tables between any two engines from **Server Admin -> Databases**, returning a migration receipt with row counts and a SHA-256 verification checksum.
- **SQL Query Runner**: Execute read/admin SQL queries directly against the active relational tables from the Databases tab.
- **Export / Import**: Download full JSON database snapshots (`GET /api/admin/db/export`) or restore snapshots (`POST /api/admin/db/import`) into any driver.
