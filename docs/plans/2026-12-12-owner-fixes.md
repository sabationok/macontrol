# Owner fixes, 2026-12-12

Codex weekly limit resets 2026-12-12 ~17:00 CET, so the pieces go now, one per brief.

| # | Priority | Piece | Part | Build |
|---|---|---|---|---|
| 1 | now | Bot: «Головна», edit only the last message, menu button setting | server | done, deployed |
| 2 | built and installed | Mac timer: the caption under the clock shows a wrong end time («Не спить до 01:39» while 4:29 are left); the flip digits look struck through (the hinge line is drawn over the glyphs) | Mac app | next app build (with the new icon and worker), owner's yes |
| 3 | done, deployed | Tailscale pair page `/app/pair/` opened without a QR code is a dead end («Потрібне сполучення», nothing to press). It must offer the confirm providers the server has (Telegram first: the bot is a verification channel), request a pairing and wait for the confirmation | web + server | web build |
| 4 | done, deployed | Telegram spec piece 2: DrillList in the web lib shim + SDUI node | web | — |
| 5 | done, deployed | Telegram spec piece 3: manifest `messaging` part, host mapping, Awake migrated | server | — |
| 6 | done, deployed | Telegram spec piece 4: sections Бот / Менеджер with their tabs | server | — |
| 6a | next | DrillList items from state, not from the layout (Чати is built from profiles at index build: breaks «layouts built once»); module root page «Огляд» duplicates Бот · Огляд — module opens on Бот | web + server | — |
| 6b | next | Telegram spec pieces 5–7: chats (three states, per-chat login confirmation), bot settings in the secret store, topic commands | server + web | — |
| 2a | built and installed, not checked by eye | Mac header: back, crumbs and menu in the header row do not take clicks. The drag area fix (11.12) is already in the installed build, so the remaining cause is the empty unified NSToolbar (`WindowChromeApplier`, chrome `.unifiedToolbar`): its titlebar view lies over the 52 pt header band and takes the mouse. Fix in the lib: no NSToolbar; keep the tall band by placing the traffic lights in it, drag only through `WindowDragArea`. Goes into the next app build | Mac app (Umbra) | with item 2 |
| 7 | later | DotMenu: top layer / portal in the lib; only danger actions coloured (server variants) | lib + server | — |
| 8 | later | Traffic piece 3: zone switch UI, mockup first | — | — |

## Added 2026-12-12 morning

| # | Status | Item |
| --- | --- | --- |
| 7 | done, web and server pushed locally; Mac waits for app build | Page notes (where the page is seen) at the page bottom, none in the Mac app (`docs/shell-layout-spec.md` piece 1). Piece 2: Mac draws `server.banners` at the bottom. |
| 8 | done, waits for app build | Mac crumbs in the header line like the web (no title + crumbs + tabs repeat). |
| 9 | done, waits for app build (web pushed) | QR: white square 10% bigger, margin a third smaller. |
| 10 | next | Telegram «MaControl Events» section: row «Загальний» repeats the section name as its subtitle (label repeats context). |
| 11 | done, web and server pushed locally | Pairing page said «Код застарів» for every failure; now it shows the real reason (server code `PAIRING_EXPIRED`, wrong address, too many attempts, Mac offline). |
| 7b | done, waits for app build | Mac draws `server.banners` at the page bottom (piece 2). |
