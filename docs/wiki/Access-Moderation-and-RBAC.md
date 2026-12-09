# Access Control, Moderation & RBAC

## Roles & Power Levels

- **Server Owner (`PL 100`)**: The first registered account. Cannot be deleted, demoted below admin, or moderated by other users. Has full access to Server Administration, databases, security policies, roles, and moderation.
- **Moderators (`PL 50`)**: By default can pin messages, redact messages, manage channels, and kick/ban lower-ranked users (`PL < 50`), without access to database settings or owner-level controls unless explicitly granted.
- **Members (`PL 0`)**: Restricted to channels they belong to and their DMs. Administrative endpoints return `HTTP 403 Forbidden` for unauthorized actors.

Custom roles can be created and tuned in **Server Admin -> Roles** with 10 individual permissions (`sendMessages`, `sendStickersGifs`, `attachFiles`, `pinMessages`, `deleteOthersMessages`, `manageRooms`, `manageRoles`, `kickBanMembers`, `changeBanners`, `adminPanel`).

## Onboarding & Security Gates

Configured in **Server Admin -> Security & Access**:

- **Registration Key Gate**: Requires a shared key (`registrationKeyValue`) during account creation after the initial Owner exists.
- **Join Approval Queue**: Holds new registrations in a pending state until an admin approves or rejects them.
- **Strict New-User Isolation**: Prevents newly admitted users from automatically joining existing channels/servers unless explicitly added or granted access.

## Kick, Ban & Unban Moderation

Moderation (`POST /api/moderation`, `POST /api/rooms/:roomId/moderate`, `POST /api/spaces/:spaceId/moderate`) operates across three scopes:

1. **Channel (`scope: 'room'`)**:
   - `kick`: Removes user from `room.memberIds` (can rejoin unless prevented by isolation/private rules).
   - `ban`: Removes user from `room.memberIds` and adds them to `room.bannedUserIds`. Blocks timeline reads (`GET /events`), sending (`POST /events`), and rejoining (`403 Forbidden`) until unbanned.
   - `unban` / `add`: Clears channel ban or explicitly adds an eligible member to the channel.
2. **Server (`scope: 'space'`)**:
   - `kick`: Removes user from `space.memberIds` and channels inside that server.
   - `ban`: Adds user to `space.bannedUserIds` and removes/blocks access across all channels belonging to that server.
   - `unban` / `add`: Clears server ban or restores server membership.
3. **Global Account (`scope: 'global'`)**:
   - `ban`: Marks `user.banned = true`, immediately revokes all active bearer sessions, blocks login, and notifies connected WebSocket sessions to sign out.
   - `unban`: Restores global account login eligibility.

### Where Moderation Controls Live in the UI

- **Group Info -> Members**: Click the three-dot menu on any eligible member to kick/ban from the channel, kick/ban from the parent server, or ban globally, and unban listed banned users.
- **User Info**: Dedicated **Moderation & Kick / Ban** section with 1-click actions for the current channel, server, and account.
- **Server Admin -> Members**: Global **Ban Account** / **Unban Account** button plus an expandable **Channels & Servers** drawer per member.
- **Server Admin -> Channels**: Expandable **Members & Bans** panel on every channel and every Server Folder.
