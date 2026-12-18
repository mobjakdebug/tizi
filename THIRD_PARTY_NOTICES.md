# Third-party notices

## Telegram Web A (telegram-tt)

`src/app/telegram/telegram-a-primitives.css` adapts composer tokens from
[Telegram Web A](https://github.com/Ajaxy/telegram-tt), commit
`37a8b9bbb9e62ca712076eb5a40799ebfd5405e9`:

- `src/styles/_composer-primitives.scss`
- `src/styles/_variables.scss`

`src/app/telegram/telegram-emoji.css` adapts the emoji picker layout from the
same commit:

- `src/components/middle/composer/EmojiPicker.scss`
- `src/components/middle/composer/EmojiButton.scss`
- `src/components/middle/composer/EmojiSearch.module.scss`

`src/app/telegram/TelegramEmojiPicker.tsx` follows the category, search, and
section structure of `src/components/middle/composer/EmojiPicker.tsx`. Emoji
metadata comes from `emojibase-data` (MIT), already used elsewhere in this
repository; no Telegram emoji images or fonts are bundled.

Copyright belongs to the Telegram Web A contributors. Those adapted declarations
remain under GPL-3.0; see [the complete license](licenses/telegram-tt-GPL-3.0.txt).
The CSS file is marked with its modification date and tizi-specific changes.
GPLv3 section 13 permits combination with this project's AGPLv3 code.

The chat-row hierarchy, selection states, and spacing were reviewed against
`src/components/left/main/Chat.scss` and `src/components/ui/ListItem.scss`.
Telegram branding, services, authentication, MTProto implementation, images,
and fonts are not bundled by this work. tizi is not an official Telegram client.

## Cinny

tizi retains code from [Cinny](https://github.com/cinnyapp/cinny), licensed under
AGPL-3.0-only. Preserve the existing license and upstream copyright notices.
