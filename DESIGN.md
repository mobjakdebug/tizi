# tizi Design System & Visual Direction

## Antislop Dials
`ENERGY 2 / RHYTHM 2 / MOTION 1`

## Product Archetype
Dark-first, high-craft encrypted communication workspace ("tizi"), combining Element X / Compound structural clarity (`RoomListHeaderView`, `RoomListPrimaryFilters`, `RoomListItemView`, `EventTileView`, `ActionBarView`, `ReactionsRowView`, `RoomSummaryCardView`, `UserMenu`, `SasEmoji`) with tizi's real-time voice stage, custom stickers/GIFs, and zero-trust AES-GCM-256 Megolm encryption.

## Palette & Atmospheric Polarity (60-30-10 Discipline)
- **60% Dominant Neutral Canvas (`#0D0F14` / `#13161E`)**: Deep cool-tinted obsidian slate (`<5%` saturation) engineered for zero eye strain during long chat and voice sessions.
- **30% Structural Surfaces (`#181C26` / `#1F2431`)**: Layered panels separated by `1px solid rgba(255, 255, 255, 0.07)` hairline borders. Single-elevation depth; zero cards-within-cards and zero decorative left stripes.
- **10% High-Intent Accent (`#5865F2` Stoat Periwinkle-Indigo with `#3B4268` selected surfaces, customizable in Appearance Settings)**: Reserved strictly for primary actions, active channel selection, and keyboard focus rings (`:focus-visible` / `:focus-within`).
- **Semantic Status Tokens (Always paired with text or icon)**:
  - Online / Verified / Connected: `#10B981`
  - Away / Idle: `#F59E0B`
  - Do Not Disturb / Muted / Alert: `#EF4444`

## Typography & Tabular Discipline (2+1 Font Rule)
- **Display & Navigation (`Plus Jakarta Sans`)**: Geometric sans with crisp hierarchy for room headers, space titles, and modal headings (`text-wrap: balance`).
- **Body Prose (`DM Sans`)**: High x-height, open counters for effortless reading at `14px-15px` in dense message streams (`+0.005em` dark-mode optical tracking).
- **Data, Timestamps & Cryptography (`JetBrains Mono`, `font-variant-numeric: tabular-nums`)**: Used for message timestamps, unread counts, reaction counters, voice call timers, and SHA-256 / Megolm session fingerprints.

## Component & Anti-Slop Architecture
1. **Element X Space Rail & `UserMenu` (`CinnySidebarRail`)**: Top `UserMenu` avatar trigger with live presence popover, meta-space navigation (`Home`, `Favourites`, `People`, `Rooms`), server spaces, and bottom utilities (`Search`, `Encryption`, `Notifications`, `Settings`).
2. **Element X Room List (`CinnyRoomNavPanel`)**: `RoomListHeaderView` with Space dropdown + sort/preview options + `+` compose menu, `RoomListSearchView`, segmented `8px` `RoomListPrimaryFilters` (`All`, `Favs`, `People`, `Rooms`, `Voice`), two-line `RoomListItemView` rows (`48px` height, `8px` radius, zero left stripe, 32px circular avatar, tabular timestamp, 1-line decrypted preview), and `RoomListEmptyStateView`.
3. **Element X Timeline, `ActionBarView` & `ReactionsRowView` (`CinnyRoomView`)**: Unboxed header metadata (`#alias:local · Encrypted · N members`), cycling `PinnedMessageBanner`, `NewRoomIntro`, floating hover/focus `ActionBarView` (quick reactions + Reply, Edit, Pin, Bookmark, Forward, View Source, Delete), and `ReactionsRowView` with inline `+` reaction button.
4. **Element X Right Panel (`CinnyMembersDrawer`)**: Segmented `Room Info` | `People` panel with unboxed inline metadata (`#alias:local · Public room · Encrypted`), topic editor, and drill-down views for `People`, `Pinned messages`, `Files & media`, `Polls`, `Export chat`, and `Encryption info`.
