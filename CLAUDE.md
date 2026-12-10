# MaControl (awake)

## Changelog and versions

MaControl is versioned as one unit, the package `macontrol` in `app/` (Mac app, agent and Web UI ship together).
Changesets keeps its version and `app/CHANGELOG.md`; the workspace packages `@macontrol/*` are not versioned on their own.

- Every change that the owner can notice (new behaviour, changed behaviour, a fix) ships with a changeset file in
  the same commit: `.changeset/<short-kebab-name>.md` with `"macontrol": patch | minor | major` and one or two
  sentences in Ukrainian written for the owner (what appeared or changed), not for a developer. Pure refactors,
  docs and tests need none.
- Dev builds do not close the entries: `scripts/build-info.mjs` puts the pending ones into
  `Resources/agent/build-info.json`, and the agent announces a newly installed build in Telegram with the entries
  the owner has not seen yet (`apps/agent/src/app-update`).
- A release closes them: `pnpm release:version`, commit, then the release script. The old one (`scripts/release.sh`,
  Sparkle + appcast) is on the branch `archive/mac-old`; the Mac app on `apps/mac/` has no release script yet.
- `changeset init` and `changeset add` without flags are interactive and hang without a TTY: write the file by hand.

## Mockup before UI code

A new page, a new module with pages, or a rearrangement of existing pages (rows moving between pages, a page
split or merged) starts with a mockup shown to the owner in the chat, before any code:

- Draw the layout as it will look: the sidebar entry and every page with its sections and rows. Values may be
  placeholders; say so.
- Mark on it what moves from where, what is new, and what is visible but changeable only on the Mac.
- Next to it list what stays outside and the points you are not sure about.
- Code starts only after the owner approves the mockup. A change to one row or one label on an existing page
  needs none.
- How it looks: the global rule «Mockups and presentations» in `~/.claude/CLAUDE.md`; this project's reference is
  `docs/mockups/module-defaults.png` (dark style).

## Screens only from the lib

- The web lib (`apps/web/src/ui`) and swift-umbra-lib (module `Umbra`, the Mac app's components) are the component catalogs. A screen
  or a client shell is composed only from their components; no ad hoc markup, styles or one-off views in a page.
- A missing component goes into the lib first (web: `src/ui`; Mac: the swift-umbra-lib session), then the screen
  uses it. Components carry no lib prefix (`Segmented`, not `UmbraSegmented`).
- A label never repeats its context (owner, 2026-12-09): row «Запис» → buttons «Почати» / «Зупинити», row «Довіра» →
  «Скасувати», a page in module Traffic → «Мережа». Read what is above the label first; usually one verb is left.
- Labels come from the server route index, never from the client: a module's entry in the menu, crumbs and title is
  `shell.modules[].title`; other pages use `page.title`. A client never renames or hard-codes a label.

## Who owns what

One direction: clients → server → helper → macOS. Answers and events come back.

- **Server** (NestJS, `apps/agent/`): the main process. Owns logic, sessions (Awake, Sleeper), data (SQLite), the
  Telegram bot, notifications, settings. Works alone; keeps running when the app is closed.
- **Helper** (pure Swift, `apps/helper/`, background bundle `MaControlHelper.app` «MaControl Helper», LSUIElement,
  binary `Contents/MacOS/mc-helper`): the server's subprocess and the only thing that calls macOS. Runs primitives
  (sleep on / off, sleep now, lock, display off, volume, mute, brightness), reports the system state with the Wi-Fi
  name, and scans Bluetooth for «Поруч» while the server orders `bluetoothScan`. Decides nothing. Protocol:
  `packages/contracts/src/helper.ts`. It re-spawns itself as its own TCC "responsible process" (`apps/helper/System/
  Responsibility.swift`), so the Location and Bluetooth grants belong to MaControl Helper, not to the app or Terminal.
- **Emergency stop from the terminal** (owner, 2026-12-07): `macontrol stop` (link in `~/.local/bin` from
  `scripts/install-cli.sh`; the same as `…/MaControlWorker.app/Contents/MacOS/mc-worker stop`), also `status`, `help`.
  It is a second run of the worker binary (`apps/worker/Cli`): it finds the running worker by `worker.pid` and sends
  SIGUSR1 (never SIGTERM, which is the hand-over). The worker ends Awake / Sleeper (sleep back on, no sleep for
  Sleeper, focus off, stop shortcut), clears the cached snapshot and exits; the server gets a `guardEvent` with the
  reason `emergencyStop` and records it like any session end (history, journal, Telegram), then restarts a clean
  worker. Server dead: the event waits in the worker's cache for the next `hello`. No worker: the command does the
  same from the cache itself. Who called and when goes to the worker's own log `~/Library/Logs/MaControl/worker.log`.
- **Worker is its own package** (owner, 2026-12-07): `apps/worker` is the workspace package `@macontrol/worker`
  (`pnpm --filter @macontrol/worker build`, `README.md` there). Its version lives in its `package.json`; `workerVersion`
  in `main.swift` must equal it (`scripts/build-worker.sh` checks). It still ships inside the server bundle: the server
  starts it, watches it and restarts it; nothing installs or runs it apart from the server, except the CLI above.
- **Dropped grants are fine on dev** (owner, 2026-12-07): while we are on dev builds, signed ad-hoc, a reinstall may
  drop the macOS grants (Bluetooth, Location, Accessibility) and they are given again by hand. That is accepted; no
  stable certificate and no workaround until the owner asks.
- **Clients**: the SwiftUI app (`apps/mac/`, built by `scripts/build-mac.sh`), the Web UI (`apps/web/`), the Telegram bot. They render what the server
  gives and send clicks; no session logic, no system calls. The app is also the double-click entry point: it starts
  the server when none is running, or when a different build is running, and then connects to it over the local
  socket `~/Library/Application Support/MaControl/server.sock` (same JSON lines as the old stdin / stdout link).
- Permissions belong to the server: the helper checks and installs the sudoers rules (it shows the macOS password
  window), the server stores the per-module switches and checks them before acting. Clients get them as the
  server page «Дозволи» (`apps/agent/src/mac-permissions`, scope local): the web shows the system grants and toggles the
  per-module switches; grant / revoke buttons exist only in the Mac app (scope mac) and the server refuses those
  actions from any other source. The helper's macOS grants (Wi-Fi / геолокація, Bluetooth) are the section
  «Приватність macOS» right after «Система», same rule: the status shows everywhere, «Надати…» / «Відкрити
  налаштування…» only in the Mac app, the server passes it to the helper (`requestAccess`). Nothing asks on its own:
  not at launch, build or install, and Bluetooth scanning never creates the prompt as a side effect.
- Agreed exception (owner, 2026-11-27): the theme (Системна | Світла | Темна) belongs to each client, not the server.
  Each client stores it itself (web: localStorage `macontrol:theme`; Mac: UserDefaults `theme`) and draws the
  section «Вигляд» first on the server page «Налаштування»; the server knows nothing about it.
- Decided (owner, 2026-12-03), merged into `dev` (2026-12-07): the helper becomes the session guard. The server keeps owning the
  data (sessions, settings, history) and sends the helper a snapshot on every change: session end, battery and
  thermal thresholds, the rest of the session settings. The helper itself watches the timer, battery and heat,
  switches sleep (and the other session toggles) on its own, and reports each result to the server as an event; the
  server only records it and notifies. The helper caches the last snapshot and keeps guarding when the server is
  gone, so a dead server never leaves the Mac without sleep; a restart of the server must not drop the session. With this change the helper is renamed the
  **worker** (as in mia): a full task executor, not a helper. The rename covers code, folders, protocol, the bundle
  and process names, and docs. The bundle id stays `dev.vitalii.macontrol(.dev)`, so the Bluetooth and Location grants
  carry over.
- The Wi-Fi name and Bluetooth «Поруч» come from the helper and work without the app. TODO(cutover): the server
  still accepts the old app's (`archive/mac-old`) `wifi` / `proximity` lines as a fallback; remove them once the old
  app is gone. The server reads `pmset -g assertions` itself for Keepers.
- Bundle ids (owner, 2026-11-27): the server side owns `dev.vitalii.macontrol.dev` (dev) / `dev.vitalii.macontrol` —
  that is the helper bundle MaControl Helper.app, which holds the Bluetooth and Location grants. Anything that is
  specifically the app's says "app": the Mac app is `dev.vitalii.macontrol.app.dev` / `dev.vitalii.macontrol.app`,
  and so are its UserDefaults suites and log subsystems. Both are signed ad-hoc for now (no stable certificate).
- The app bundles its own server: `Contents/Library/Helpers/MaControlHelper.app` and `Contents/Resources/agent/{agent.cjs,web,
  build-info.json}`. While the old MaControl app (branch `archive/mac-old`) still runs, the new one only connects
  and never restarts a server of another build.

## Web stages: dev and preview

The Vercel Web UI is deployed per stage by `scripts/deploy-web.sh <stage>` (`pnpm deploy:web`, `pnpm deploy:web:preview`),
from the branch `dev` only. Decided by the owner, 2026-12-05:

- **dev** (`macontrol-dev.vercel.app`): login, then a read-only view of what the dev server published to the store. No
  preview mode, no mocks, no «Прев'ю» button. The Mac's local Web UI has no preview either.
- **preview** (`macontrol-preview.vercel.app`): a stage with no login. It may have a server of its own (below), but it must
  always work without one. The Web UI always runs through the preview interceptor
  (`apps/web/src/mocks/preview-interceptor.ts`), today over a frozen snapshot of dev (owner, 2026-12-06): the Vercel
  server copies dev's `ui:shell` / `ui:page:*` / `ui:state` from the store into `macontrol:mock:preview:snapshot:*`
  with a TTL (`src/server/mock/dev-snapshot.vercel.ts`) and serves it on `/api/ui/*`; no snapshot means an empty
  index. The mock modules sit on top and give their pages and state; simple settings become a local state patch; actions with a mock route get its reply; any other
  action gets `INTERCEPTOR_UNSUPPORTED` and a toast.
- Mock statistics belong to the Vercel server, not the browser: `/api/mock/stats/<name>` (only on stage preview) reads
  `macontrol:mock:preview:stats:<name>` from Upstash, or generates it (`src/server/mock/mock-stats.vercel.ts`) and
  stores it with a TTL. A mock module declares `stats: [{ name, path }]`; the interceptor only fetches and puts the
  value into the state at `path`; the node reads it through `bind: { props: … }`.
- Only the mock modules exist on preview. A real server module shows up there only once it has a mock.
- **Preview server** (owner, 2026-12-09): `pnpm server:preview` runs the same server with `MACONTROL_STAGE=preview`
  and a mock worker (`apps/agent/preview/mock-worker.mjs`: invented Mac state, memory / traffic / CPU reports, requests
  change only that state, the guard ends sessions on time). Fully apart from dev: ports 47810–47812, its own folder
  `~/Library/Application Support/MaControl/preview` (DB, token, socket, empty secret files), no Telegram bot, store,
  webhooxy, Envify or Tailscale; channel policy allows everything there. `pnpm dev:web:preview` runs the preview Web UI
  locally against it: the Next route `/api/server/*` proxies `/api/ui/{shell,pages,events,live}` and adds the server's
  token (`PREVIEW_SERVER_URL`, `PREVIEW_SERVER_TOKEN`), so the browser never sees it. With the server there, real modules
  run on it (derived values, sessions, toasts come back as live patches) and the mocks keep their own routes and
  settings; without it, the snapshot path above. The hosted preview has no server yet.

### Where each stage is published now (2026-12-09)

- **dev Web UI**: `macontrol-dev.vercel.app` (`pnpm deploy:web`); the dev server is the one the app runs (or
  `pnpm agent:dev` / `pnpm server:dev`).
- **preview, hosted**: `macontrol-preview.vercel.app` (`pnpm deploy:web:preview`), no server, the snapshot path.
- **preview, local**: the preview server and the preview Web UI run on the Deploy Hub runner, Web UI at
  `http://macontrol-web-preview.localhost:3173`. The runner gives `PORT` and `PREVIEW_SERVER_URL`. Before starting
  `pnpm server:preview` / `pnpm dev:web:preview` by hand, check whether the runner already runs them: the same data
  folder and agent port, so a second copy fails, or a session kills the runner's server while freeing the port.
  Without the runner the scripts fall back to ports 47810–47812 and 3219.

## Server separately from the app in dev

The app looks for the server in `~/Library/Application Support/MaControl/agent-dev/` first (dev / preview builds
only) and restarts the server when `agent.cjs` there changes; it compares the file with `server.json`, which the
running server writes.

- `pnpm agent:dev` builds the server and puts it there (Web UI only the first time); `pnpm agent:dev:web` also
  rebuilds the Web UI; `pnpm agent:dev:off` removes the folder, the app goes back to the bundled server.
- Server-only changes need no reinstall of the app. A reinstall is needed only for Swift changes (app or helper).
- A production build ignores the folder: `scripts/build-mac.sh` bundles the server into the app.

## Server alone, without the app (dev)

- `pnpm server:dev` builds the helper (`build/MaControlHelper.app`) and the server and runs the server with `MACONTROL_STANDALONE=1`: it starts
  the helper itself and takes the state and system actions (lock, display off, volume, mute, brightness) from it.
  Keys come from `~/.config/awake/agent.env`. The app must be closed: same port, same bot.
- The helper protocol is `packages/contracts/src/helper.ts` (JSON lines over the helper's stdin / stdout). The helper's
  system services live in `apps/helper/System`; the file list is in `scripts/build-helper.sh`.
- In standalone mode the server owns the Awake and Sleeper sessions (`apps/agent/src/mac-sessions`): timers, the
  one-session rule, battery / thermal / lid reactions, history and Telegram. The helper only runs primitives
  (`sleepDisabled`, `sleepNow`, lock, display off). The bash script `Resources/awake` belonged to the old app.
- Wi-Fi name and «Поруч» work without the app once the grants are given: the dialogs show «MaControl Helper» and
  appear only after «Надати…» on the page «Дозволи» in the Mac app.

## Context notes

Decisions and background recorded in earlier sessions. Read the note before working on its area.

- [Awake app](docs/context/awake-app.md) — keep-awake SwiftUI app + NestJS agent of modules (awake/system/telegram), ~/projects/awake; wheel pickers deferred
