# Вхід у Web UI через Telegram (`/pair`) і сторінка профілів у боті

Owner, 2026-12-11. Status: plan, questions below.

## Why

The local Web UI on another device (LAN, e.g. a phone opening `http://10.x:port` from the bot's pinned message in
Telegram's own browser) asks for approval on the Mac. The owner is usually not at the Mac. The code on that screen is
small and grey («код для сліпих»).

Telegram's own login (Login Widget / OAuth) needs a domain set in BotFather and https, so it cannot serve a LAN IP. A
Mini App (`initData`) needs https too. So the Telegram path is the bot itself: the owner proves who they are by
writing to the bot from their account.

## Flow

1. Unpaired device → «Новий код» (as today). The server makes a request with a **6-digit** code (was 6 letters).
2. The page shows the code big and readable, and two ways:
   - «Напиши боту `/pair 123456`» with a button «Відкрити бота» = deep link `https://t.me/<bot>?start=pair-123456`
     (the bot username comes from `getMe`, cached by the Telegram module and exposed through state);
   - «або підтверди на Mac» (as today).
3. Bot `/pair <code>` (or `/start pair-<code>` from the link):
   - no code → bot answers «Надішли код із екрана» and takes the next text message in that private chat as the code
     (wait 2 min, one pending wait per chat);
   - code must be 6 digits and match a pending request (constant-time compare, one generic «Код не знайдено або
     застарів»);
   - **owner's account** (`TelegramClientService.ownerId`) → the request is approved at once, no Touch ID (owner's
     decision: his Telegram profile is the proof). Bot replies «Пристрій <userAgent short> увійшов».
   - **any other account** → the request is marked «claimed by @name (id)» and the Mac question «Це ви?» shows that
     profile; approval stays on the Mac with Touch ID as today. Bot replies «Чекає підтвердження на Mac» and edits it
     when answered.
   - rate limit: 5 `/pair` per Telegram account per 10 min; failures are not logged with the code.
4. The page keeps polling as today and opens itself after approval.

Who serves what: `devices` (PairingService) owns requests and codes; the Telegram module only reads the command and
calls `PairingService.approveByTelegram({ requestId|code, profile, isOwner })`. The bot access rule
(`decideUpdateAccess`) lets non-owners reach exactly `/pair`, `/start pair-…` and the awaited code message; everything
else from them stays silent.

## Profiles

New table `telegram_profiles` (Telegram module owns it): `telegramId` (unique), `username`, `name`, `firstSeenAt`,
`lastSeenAt`, `blockedAt` (nullable timestamp). A row is written when a private chat uses `/pair` (and for the owner
on any update). `devices` gets `pairedBy` (`mac` | `telegram`) and `telegramProfileId` (nullable).

Bot screen `/profiles` (owner only), title «Профілі»:

```
Профілі
👤 Віталій (@vitalii) · власник · був 2 хв тому · пристроїв 2
👤 @friend · був вчора · пристроїв 1           [Заблокувати]
```

A blocked profile's `/pair` is refused; its devices stay until revoked from the devices list.

One profile → many devices (owner, 2026-12-11): the same Telegram account is open on a phone, a laptop, a tablet, and
each `/pair` makes its own device row with that `telegramId`. Control («Керування») and revoke are per device, never
per profile. The profile screen opens a sub-screen per profile listing its devices (name from User-Agent, path, last
seen, «керування» / «перегляд») with «Відкликати» each; the devices list shows the profile («через @username») under
each device paired by Telegram.

## Control vs view (owner, 2026-12-11)

A device paired through another profile's `/pair` is **view only** by default. Its row in the devices list gets a
switch «Керування» (Mac only, Touch ID), which turns control on for that device. Devices paired by the owner (his
`/pair`, the Mac «Дозволити» without a claiming profile, local login) have control as today.

- `devices.controlAllowedAt` (nullable timestamp): set on pairing for owner devices, null for others; the switch
  sets / clears it. Migration: existing rows get `createdAt`.
- Server enforces it: a guard refuses every non-read request (actions, settings, POST/PUT/DELETE except auth and
  pairing routes) from a device without control, `403 DEVICE_VIEW_ONLY`, like `PreviewGuard`.
- The client is told through its session state (`session.control: false`) and draws pages with the existing
  `toReadOnlyLayout`; it decides nothing, the server still refuses.

## Decided

- The deep link button «Відкрити бота» next to the code: yes (owner did not object; recommended).

## Pieces for Codex (in order)

1. Server: 6-digit codes; `approveByTelegram`; claimed-by on the request and in the Mac snapshot; `pairedBy` columns
   + migration; bot username cache. Checks: tsc, check-pages-pure, the no-raw-SQL check.
2. Bot: `/pair` with the awaited code, `/start pair-…`, access rule, rate limit, `telegram_profiles` + migration,
   screen `/profiles`.
3. Web: the code screen — code big (lib component), the two ways, the button. Mac app: show the claiming profile in
   «Це ви?».

## Decided (owner, 2026-12-11, mockup `docs/mockups/device-page.png` approved)

- No Telegram Login Widget / OAuth and no Mini App `initData` for this: login goes only through the bot (`/pair`).
- Each device has its own page (Web UI · Пристрої → device): «Пристрій» (name, path, Telegram profile, paired,
  last seen), «Доступ» (switch «Керування», Mac only with Touch ID, greyed elsewhere), «Сесія» (idle exit and
  remember-login overriding the entry defaults for this device, default shown under the value), «Відкликати».
  The devices list rows open it and carry a «Керування» / «Перегляд» badge.
- Name is editable from any client with control; session overrides too; «Керування» only on the Mac.

## Round 2 (owner, 2026-12-11)

- «Керування» / «Перегляд» are status badges in the name line (`UiStatusBadge`, tone green / gray), never
  button-looking chips.
- A device takes a custom name (the existing `devices.label`); the row then shows the name and, under it, device ·
  browser · path · profile · last seen.
- The «Керування» switch is declared once in the layout with `scope: 'mac'` and the hint «Змінити можна лише в аппці
  на Mac» (like `onlyMac` in mac-permissions/pages/permissions-page.ts): each client disables it by its own kind; the
  server builds no per-client variant and still refuses the action from any source but the Mac.
- TODO (later, own spec): group logins from one physical device (browser, the Telegram web app, the Mac/iOS app) into
  one device group.

## Round 3 (owner, 2026-12-11): bot login is its own section

- The code screen keeps only the code, «Звір код на Mac…» and «Скасувати». Login through a bot is a separate section
  «Через бота» below it: one row per bot (title, instruction text, «Відкрити» button with the deep link).
- The server sends the rows as a list `bots: { kind: 'telegram' | …, title, hint, link }[]` in `GET api/devices/path`
  (or the pairing request reply); the web renders the list and knows no bot by name. Discord later = one more entry
  and its own `/pair` handler; the PairingService API (`approveByTelegram`) gets a bot-neutral name then.

## Round 4 (owner, 2026-12-11): confirm adapters

- The code is one thing; the ways to confirm it are **adapters** in one list: `mac` (compare and «Дозволити»),
  `telegram` (`/pair`), later `discord`. The screen section «Як підтвердити» renders the server's list
  `confirm: { adapter, title, hint, link? }[]`; replaces the `bots` list of round 3.
- Server: PairingService knows no messenger. `approveByTelegram` → `claim(dto: ClaimPairingDto { code, claimant:
  { adapter, externalId, username, name }, isOwner })`. Devices: `pairedBy` holds the adapter (`mac` | `local` |
  `telegram` | …), `telegramId` → `externalId`. Each messenger adapter lives in its own module and calls `claim`.
  Profiles table becomes adapter-neutral: `linked_profiles` (adapter, externalId, …), unique (adapter, externalId).

## Round 5 (owner, 2026-12-11): messenger adapters are plain buttons

- In «Як підтвердити» the Mac row keeps its one line; every messenger adapter is just a button with its name, no
  description. The explanation shows as an alert before leaving the page («Вхід через Telegram», text, «Відкрити» /
  «Скасувати») with «Більше не показувати».
- Pattern (SDUI): the node's action carries `notice: { id, title, text }`; the client shows the alert first unless the
  server says it is dismissed; «Більше не показувати» sends `dismiss` for that notice id; the server keeps it per device
  (the existing notices module, `once`), not the client.
- Correction (owner, same day): the section is a plain list of provider buttons, like a Next Auth or Mia ID sign-in
  page: title only, no descriptions, no Mac row (the Mac asks on its own). Section label «Увійти через».
- Correction 2 (owner): no alert before leaving, no notice, no «Більше не показувати». The button opens the bot at once.
- Correction 3 (owner): the explanation stays, as the app's own overlay dialog (web `dialogs.confirm` /
  `<DialogHost />` in `apps/web/src/sdui/dialogs.tsx`, same as «Завершити сесію?»), never an inline card. Adds a
  «Більше не показувати» checkbox; dismissed state kept by the server per device.
- The checkbox is optional: shown only when the server marks the notice `dismissible` (it stores the dismissal); otherwise no checkbox and nothing is sent.

## Round 6 (owner, 2026-12-11): client instance state

- «Більше не показувати» is not stored by the server. Each client keeps its own instance state (web: localStorage
  `macontrol:client:<key>`; Mac: UserDefaults suite of the app, key `client.<key>`) and the layout refers to it.
- Wire: the provider entry's `notice` becomes `{ title, text, dontAskAgain?: { key: 'notice.pair.telegram', label } }`
  (drop `id` / `dismissible`). The client: if `client.<key>` is true → open the link at once; else show
  `dialogs.confirm({ …, dontAskAgain: { label } })` and on a tick write `client.<key> = true`.
- General mechanism (sdui skill): `bind` / `show` may read `client.*` paths, resolved from the client store; the
  server only names the path. One small client store per client (get / set / subscribe), keys declared in one list
  (the start of the UI storage manifest), unknown keys ignored.
- Web first; the Mac app next (Swift, needs a rebuild, asked separately).

## Round 6b (owner, 2026-12-11): shared vs instance state

- Two states: **shared** (the server's, the client only mirrors it) and **instance** (this browser / this Mac app:
  theme, «don't show again», view choices). Instance state lives in the instance's own store, never in shared state.
- One declared key map per client: path → `instance` | `shared`. `bind` / `show` name only the path (no `client.`
  prefix); the resolver reads the side the map gives. Sync for a key (e.g. theme across devices, not built) moves
  it to `shared` in the map; the layout does not change.
- Later: an instance may mirror its state to the server per device, apart from the session. Not now.

## Account, profiles, devices (owner, 2026-12-11; global rule `state-design` §9)

Found: `linked_profiles` already has `adapter` + `externalId`, but `devices` copies `pairedBy` + `externalId` of the
provider instead of pointing at the profile, `externalId` is an integer (a Discord id does not fit), and there is
no account above the profiles.

Target:
- `accounts` (the person; today one, the owner) → many `profiles` (`kind` × `provider`: telegram, discord, email,
  password), `UNIQUE(provider, externalId)`, `externalId` text. One email may have several Telegram profiles.
- `devices.profileId` → the profile that paired it (null for the Mac and local pairings); `devices.externalId` and
  the provider part of `pairedBy` go away by a migration that fills `profileId` from them.
- Scoped state (`state-design` §7): `user` scope = the account, `device` scope = the device row.
Decided (owner, 2026-12-11), pattern «profiles table, list» (`state-design` §9):
- One account may have several profiles of the same kind (two Telegrams, two Discords). Email login comes later.
- A profile linked to the account signs the person in on any new device: the device is paired straight to that
  account, no extra confirm.
- A profile not linked yet (another Telegram with the same pairing code): the server checks it is not linked to
  another account, then asks «Це твій профіль? Прив'язати?»; the link is confirmed on the Mac (or by an already
  linked device with control), as a pairing is now. A profile linked to another account is refused.
- Today stays as is: the owner is the one Telegram chat id from the server's env, and that is what marks him admin.
  The move: the env chat id becomes the first profile of the owner account by a migration; admin is a role of the
  account, not «matches the env id».

Roadmap, not built; a Codex piece when the owner calls it.
