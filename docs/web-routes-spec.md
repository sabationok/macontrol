# Web UI: path routes instead of the hash (owner, 2026-12-11 19:19)

Owner: «нормальні роути пліз а не хеш!» (`127.0.0.1:47801/app/#proximity` → `/app/proximity`).

## Root cause

`useHash()` in `apps/web/src/shell/app-shell.tsx` keeps the page id in `location.hash`, because the local Web UI is a
static export (`output: 'export'`, `trailingSlash`) served by `useStaticAssets` and nothing answers a deep path with
the app's `index.html`. So a reload of `/app/proximity` would 404, and the hash was the way around it.

## Decided

- **Page ids are dot paths by context** (owner, 19:20: `#webui-devices` — «отак НЕ робити»). Today ids are glued
  with the module as a hyphen prefix (`webui-devices`, `webui-login`, `telegram-commands`, `debug-events`). They
  become `<module>.<page>[.<sub>]` (`web-ui.devices`, `web-ui.login`, `debug.events`); a page that is the module's
  only / main page is just `<module>`. One server helper `pageId(module, ...segments)` builds them; nobody writes a
  page id as a literal string. A startup check fails the build on a duplicate id or an id outside the pattern.
- **URL** = `/app/` + the page id with `.` → `/` (`/app/web-ui/devices`, template `/app/memory/app/<key>` with each
  parameter encoded on its own). No trailing slash in links. The client maps path ↔ id in one place.
- **Stored ids move**: anything that keeps a page id (sidebar order, open sections in localStorage, Upstash
  `ui:page:<id>` keys, the Mac app's last page) gets the new id; old keys are dropped, not migrated, except the
  module order table (it keys by module id, unchanged).
- **Client**: `useHash` becomes `useRoute` on the History API: read `location.pathname` minus the `/app/` base,
  `navigate(id)` = `history.pushState` + state update (still before the view transition frame), back / forward by
  `popstate`. One helper `routeHref(id)` builds links; every place that writes `#<id>` (links, `location.hash = …`,
  sidebar, crumbs, toasts) goes through it.
- **Old links** keep working: on load, `#<id>` (when it is not a Telegram `tgWebAppData` or a pairing `p=` hash) and
  the older `?page=<id>` are moved into the path with `replaceState`.
- **Local server** (`apps/agent/src/main.ts`): after both `useStaticAssets`, a GET fallback for `/app/*` paths that
  are not files (no extension) answers the `app/index.html` of the published web dir, or of the bundled one. Not for
  `/api/*`, `/app/login` keeps its own page.
- **Vercel** (dev / preview): a rewrite of `/app/:path*` to the app page, so a deep link and a reload work there too.
- **Mac app**: not affected (it does not use web URLs). The Telegram mini app keeps its hash for `tgWebAppData`.

## Checks

Web typecheck and build, agent typecheck, then on the local server after `pnpm agent:dev:web`: open
`/app/proximity`, reload, back / forward, an old `#proximity` link, a template route with a `/` in its key.
No watch mode anywhere: build once.

## Hash = in-page tabs (owner, 19:24)

The path names the page; the hash may name a tab inside it when the tab is not worth its own page: an SDUI `tabs`
node (segmented in-page switch) writes its current tab id into `location.hash` with `replaceState` and reads it on
load (`/app/debug/pages#tree`). So a link or a reload opens the same tab. Only one such switch per page owns the
hash (the first `tabs` node, or the one marked `hash: true` by the server). Tabs that are real pages (NavTabs) stay
paths. Debug «Сторінки» → «Дерево / Індекс / Завантажені» uses this: one page, three hash tabs.

## Bugs seen on the phone (owner screenshot, 20:04, LAN address)

- **Wrong active item in the drawer**: on the Telegram page the drawer marks «Агент» active (background + accent
  icon = `data-active`, not hover). Locally `/app/telegram` and `/app/#/telegram` mark Telegram correctly, so the
  phone's address differs (an old bookmark or QR link with an old page id). Next: get the phone's address; the
  migration of old links must map old ids (`#bot…`, glued ids) to the new routes, and the active item must come from
  the same resolved route as the content, never fall back to the first module.
- **Old `#/<id>` link → `/app//<id>`**: `migrateLegacy` (`apps/web/src/shell/route.ts`) keeps the leading `/` of the
  hash. Strip it. Small, do now.

## Phone drawer look (owner, 20:08) — mockup `docs/mockups/phone-drawer.png`

Roots, not places:
- **Too small**: `apps/web/src/shell/shell.css` is hand-made with fixed px sizes and no phone step; the ui-density
  rule says the phone gets its own step table (comfortable). Fix: the sidebar comes from the lib (`Sidebar` in
  umbra-ui, density tokens), the phone block grows it (row 44, text 16, icon 18).
- **Drawer glass**: optional (owner, 20:13). A solid graphite drawer is fine; glass only if cheap.
- **No server banner on web**: the web sidebar has no source banner; it reads the client link state from the
  watchdog spec (`docs/server-watchdog-spec.md`), same three states as the Mac.
- **Contrast**: the dark theme is pure black with white; a graphite dark (palette in the mockup) in umbra-ui web
  tokens and Swift `Palette`, both clients at once.
Status: waits for the owner's look on the mockup; lib work goes through umbra-ui (shim first).

## Phone: settings row squeezes its text (owner screenshot 20:06, Налаштування › Вигляд › Таймер)

- Seen: the hint under «Анімація» / «Звук» breaks one word per line; the segmented control takes the whole width.
- Root: umbra-ui `.u-row` is one flex line with no wrap, and the lib `Row` has no control slot. Pages build their
  own `u-row-control` div (no styles in the lib), so the control never shrinks or moves and the text column gets
  what is left. Same on every page with a wide control in a row, not only this one.
- Fix (lib, umbra-ui, shim first): `Row` gets a `control` slot; the row is a container
  (`container-type: inline-size`); below a width where text min (~160 px) + control do not fit, the control goes
  under the text, full width. Then the local `Row` in `apps/web/src/shell/timer-section.tsx` / `preview-section.tsx`
  and the SDUI row renderer use the lib `Row` and their hand-built markup goes.

Dev indicator: not a bug (owner, 20:10): the owner moves it himself. No work on it.

## Responsive structure by JS, not CSS (owner, 20:10)

The owner's rule: a component may change its **markup**, not only its styles, by the screen the web runs on. As in
mia-erp-old (`apps/erp/src/components/atoms/DeviceTypeInformer/DeviceTypeController.tsx`: `Mobile`, `Tablet`,
`TabletXL`, `MinDesktop`, `NotMobile`… over `useMediaQuery`), but done once in the lib.

Design (umbra-ui, shim first in `apps/web/src/ui-shim`):
- One breakpoint list in the lib: `phone` < 640, `tablet` 640–1023, `desktop` 1024–1599, `wide` ≥ 1600 (one
  place, like the density steps). One store with one `matchMedia` listener per breakpoint, read through
  `useViewport()` (`useSyncExternalStore`), never a listener per component.
- No flash: the head boot script (the same one that sets the theme) writes `data-viewport` on `<html>` before paint;
  the store's server and first snapshot read it.
- Two tools: `<Viewport only="phone">` / `<Viewport from="tablet">` for whole blocks (ERP style), and components
  that own their variants: `Row` takes a `control` slot and renders inline on tablet+ and stacked on phone (text,
  then the control full width); tabs on phone become a scrollable strip that never squeezes the page.
  Phone row (owner, 20:13): the label stays on top, the control goes under it full width, and the hint moves into
  a tooltip behind an ⓘ next to the label (tap opens it). Desktop keeps the hint under the label.
- The SDUI renderer passes nothing about screens: the server never knows the viewport; layout per screen is the
  client lib's job.
- Pages stop building rows by hand (`timer-section.tsx`, `preview-section.tsx`, the SDUI row renderer use lib `Row`).
- Checked by the `responsive-reviewer` agent at phone / tablet / desktop widths before a web build is shown.

## Server status banner on the web (owner, again 20:10)

The web has no server status anywhere; the Mac app has it in the sidebar. The web shell gets the same banner at the
bottom of the sidebar (and in the drawer on the phone): «Сервер активний» / «Сервер не відповідає» / «Сервер
недоступний», from the client link state (`docs/server-watchdog-spec.md`). Until the link state lands, it reads the
live stream (open / reconnecting / closed). Lib component, shared shape with the Mac.

## Default wallpaper

Owner (20:13): on a first visit the wallpaper does not show until one is tapped. Not reproduced on the Mac: a clean
browser (storage cleared) gets «Море» from the head boot script. The default is applied only there, once, from
storage (`umbra-ui appearance/apply.ts`, `|| 'sea'`); nothing applies it again after hydration, and a stored
`none` from an older build wins over the default. Fix: «Без фону» is stored only when the user picks it (a stored
value from before this rule is dropped once), the appearance provider re-applies after mount, and the default wallpaper ships with the web
build (served by the server itself), so it never depends on an outside site; picked photos stay as they are.

## Appearance with a sync scope (owner, 20:20; global rule `state-design` §7–8)

- The section «Вигляд» (theme, dark tone, wallpaper, accent, glass blur, timer) gets one scope picker: «Лише тут» ·
  «Цей пристрій» · «Усі мої пристрої» (default «Лише тут», as today). «Для всіх» is the app default, admin only.
- Today these live only in the browser's localStorage and the Mac's UserDefaults. With a scope other than «Лише
  тут» the value moves to the server: per device (device id from the server's device registry; the Mac app and a
  browser on the same Mac are one device) or per user; other clients of that scope get it as a state patch.
- An own photo goes to the server as a file with an id; the setting keeps the id, not the data URL.
- The dark tone is a setting, not a question: «Чорна» · «Графіт» (default «Графіт»), the same in the web and the
  Mac app. The earlier question about graphite for the whole theme is closed by this.
- This changes the agreed exception «the theme belongs to each client» in CLAUDE.md: the client still owns it while
  the scope is «Лише тут»; with a wider scope the server stores it. CLAUDE.md is updated when this is built.

### Wallpaper on a first visit (owner, 20:23)

Seen: a new device (Telegram's in-app browser, nothing stored, first pairing) shows no wallpaper. Two parts:
- Before sign-in the page has no state of its own, so it shows the app default (scope `app`, set by the admin),
  served with the web build from our own server; today the default is a link to an outside photo site, which an
  in-app browser may block or load late. Not reproduced on the Mac; the device check goes through the Debug journal.
- After pairing, the device gets the user's scoped appearance from the server state (scope «Усі мої пристрої» or
  «Цей пристрій»), so a known account brings its wallpaper to every new device without picking it again.
