# tizi interface direction

## Reference and identity

The requested reference is **Telegram Web A**, not a blend of unrelated chat
clients. Keep tizi's own name, server model, and features; do not imply Telegram
affiliation. Code provenance is recorded in `THIRD_PARTY_NOTICES.md`.

## Decisions

- **Conversation-first layout:** a 380px adjustable chat list, flexible timeline,
  and optional info drawer make messages the focal point rather than administration.
- **Predictable rhythm:** two-line chat rows, circular initials, compact headers,
  grouped bubbles, and one primary composer action keep navigation familiar.
- **Typography:** locally bundled Inter uses one readable family across controls
  and messages without third-party font requests; system monospace is reserved
  for code and fingerprints.
- **Color:** neutral surfaces with violet Night and blue Day accents preserve the
  reference. Foreground and action-fill accents are adjusted independently for
  AA text contrast. Tinted and OLED remain available user choices.
- **Elevation:** shadows distinguish the composer and popovers, not every surface.
- **Motion:** short navigational feedback only; respect reduced motion. Never
  delay opening the app to show a decorative intro.
- **Mobile:** give either the chat list or conversation the full screen. Keep
  compose controls at least 44px and avoid shrinking text to fit navigation.
- **Trust:** show real delivery states, recoverable errors, and honest encryption
  limits. A lock icon is not evidence of a secure end-to-end protocol.
- **Copy:** labels and short, necessary status messages only. No slogans, welcome
  paragraphs, redundant instructions, or contact-the-owner footer.

## Interaction requirements

Preserve in-memory drafts across chat switches, do not submit IME compositions,
do not pull the timeline down while somebody is reading history, and keep the
keyboard focus inside dialogs until they close. Use screenshots from real browser
tests, with clearly test-only accounts, rather than mock product claims.
