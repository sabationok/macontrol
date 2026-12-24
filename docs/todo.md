# Todo: conditions, manifests, one discovery

Owner, 2026-12-21: no code until the usage limits refresh (2026-12-22 11:00 CET) or a direct command. Then start from
the top. Code is written by Sonnet / Haiku agents, one piece at a time; the main session briefs and reviews.

Sources: `docs/sdui-conditions-spec.md`, `docs/shell-layout-spec.md` (NavTabs), `docs/state-shape-spec.md`,
audit `docs/audits/server-does-ui-2026-12-20.html` (F-items, code samples and file lines are there),
presentation `docs/audits/module-manifests-2026-12-21.html` (D-items).

## A. Conditions on the UI, not on the server

`UiCondition { op, value, path, scope }`, `disableIf: UiCondition[]` (any holds), `visibleIf: UiCondition[]` (all hold).
A node keeps one `bind` for its value.

- [x] 1. Rules first: the `sdui` skill (through its owner), `state-shape-spec.md`, `docs/sdui.md` still hold the old rules (F25, F26)
- [x] 2. Contract type plus one evaluator, web and Mac, with the same test cases; ops include `null` (F20, F21, F28, F29)
- [ ] 3. First nodes: F11 display-off pair, F19 two-node pairs, F7 media mute, F6 bot remote switches, F5 proximity
      `locked` / `hint`, F2 + F1 session «Старт» and card, F23 `view.plan`; «Погасити екран» disabled while
      «Заблокувати» is on
- [ ] 4. Server: F24 lock / display-off after a refused start (check first, not proven), F3 `_settingsHints` and the
      draft, F4 `withSettingState`, F8 permissions menu, F9 groups menu
- [ ] 5. Lists and texts out of state: F14 item and menu arrays, F15 proximity banner, F16 server-chosen tab
      (not proven), F17 `mac.view` strings, F18 `phase` / `memory.view.cpu`
- [ ] 6. Pure layouts, no data baked in: F10 Web UI networks, F12 traffic networks and limits, F13 addresses (not
      proven), F27 `pages()` without data
- [ ] 7. NavTabs: tabs that fit stay, the rest go into a custom «Ще» dropdown, web and Mac (`macontrol-navigation`)
- [ ] 8. F22, decided (owner, 2026-12-21): **the session draft lives on the client**. The server keeps no draft: the
      `draft.*` settings of Awake and Sleeper, `<m>.draft` in the state and the stored drafts go away (with a migration
      that drops the old keys). «Старт» sends the whole draft; the server validates it, fills what is missing from the
      module's defaults and stores it only as the running session. The bot starts with its own choices or the
      defaults. Conditions between draft rows use `scope: 'draft'`. Do it before step 3's «Погасити екран»

## B. One pass over modules and providers, indexed by key

- [x] D1. Discovery service: one pass at boot, `Map<capability, Map<owner, value>>`, built on first read and at
      bootstrap at the latest; a duplicate owner or key fails the start; logs what it found. Local shim of the kit,
      proposed to `my-nestjs-kit-maintainer` once proven
- [ ] D2. Declarations by role, no manifest classes (owner, 2026-12-21, refined 2026-12-22). «Manifest» is a concept,
      not a class: each part of a module declares its own role with its own decorator, and the discovery index
      gathers them by module id. A module's manifest is a view of the index, never an object anyone writes.
      - UI: `abstract class UiModuleView`, one provider per module (`AwakeView extends UiModuleView`) with
        `@UiModule({ id, title, icon, parent })` for the menu entry; its methods build the module's pages, once at
        start. The page builders and what `*MacModule` does today for pages move here.
      - Services declare what they serve: settings, permissions, notifications, guard changes, proxies, each by its
        own decorator on the service that owns it; live functions are decorated methods (`@Health('cloudflare.health')`),
        a key with no method or with two fails the start. Connection providers: `@ConnectionProvider({ id, label,
        types })` on the provider class.
      - Controllers and action handlers declare which buttons (actions) they listen to; a service declares which
        state branch it gives to read or to write.
      - Button without a handler (owner, 2026-12-22): a click answers 404, and the start only warns in the log; it
        never fails the server. The check runs once after the pages are built: every action a node or bot screen names
        is looked up in the index of handlers. A handler with no button is fine (bot-only or terminal actions).
      - Bot markup stays its own class (owner, 2026-12-22): `@BotScreen` per module, apart from `UiModuleView`. A
        catch-up agent keeps it level with the module's pages: every page action has a bot button or is marked
        app-only, and every module with pages has a bot screen. The start check above reports gaps as warnings.
      - One list of bot commands (owner, 2026-12-22: Telegram navigation is broken, commands differ from the settings
        list). Today three lists disagree: the menu and handlers read `messaging.commands` over the `@Bot` namespaces
        (`manifest-bot-commands.ts`), the «Команди» settings page and its switches read the raw `@Bot` namespaces
        (`telegram-command-settings.ts`, `telegram-commands-page.ts`), and `/start` reads a third filter. Fix: one
        reader of the index gives the command list (name, label, places, module), and the menu, handlers, `/start`
        and the settings page all render it.
      - The global `UiModule` is the one reader: it takes every declaration from the index, turns it into UI JSON
        (route index, pages, state scopes) and serves the pages. No module builds or serves UI JSON itself.
      - The 18 `*MacModule` classes, `MAC_MODULES` and the hand-written inject (`modules/modules.module.ts`) are removed;
        lifecycle code moves into the services that own it. Menu order stays with `ModuleOrderService`.
      - Module-scoped decorators (owner, 2026-12-22): a module never spells its own prefix at each use. It declares
        local wrappers once, in its own file (`awake/awake.decorators.ts`), for every kind it uses:
        `AwakeUiAction = (name) => UiAction(\`awake.${name}\`)`, the same for data sources, status, settings,
        notifications. The general decorator stays the one the index reads; the wrapper only fixes the prefix.
- [x] D3. `validateModuleManifest` also covers messaging, proxies, cross-module ids; settings and data checks are written and tested but not wired (live `settings` getter; `debug` data name `records.local` has a dot)
- [ ] D4. Consumers read the index: settings, guardChanges, permissions, proxies, notification sources, bot commands,
      data, dock menu. Live values are read through the decorated method
      the manifest names (D2), when needed
- [ ] D5. `ConnectionsRegistry` and `PairingService` stop scanning providers on every call
- [ ] D6. The hard-coded `mac` pairing confirmation becomes an adapter like Telegram
- [ ] D7. Web hosts (vercel, runner, render) declare themselves, no `register()` call into the core
- [ ] D8. 8 modules move from `notifications` to `messaging` (memory, webui, groups, sleep, keepers, system, bot,
      tailscale), Awake drops its second declaration; then `notifications` is deleted. Stored keys
      `events.<source>.<type>` keep working
- [ ] D9. Bot commands of web, groups, relay, sleep, status, media move from `@Bot` to manifests with an explicit order
- [ ] D10. `GroupsView` stops injecting `TelegramNotificationsService`
- [ ] D11. 13 modules move from `pages` to `layout`; then `pages` is deleted (with A6)
- [ ] D12. `DataRegistryService`: a duplicate key fails instead of overwriting
- [ ] D13. `state-shape-spec.md` still says `notifications.register` exists; it is gone
- [x] D14. «Поруч» declares static settings and its device options come from the dict (a dict select is validated
      against the dict on write); Groups and Telegram derive from declarations, evaluated once on first read;
      `validateModuleSettings` stays in `onApplicationBootstrap` because derived settings read other providers, which
      exist only then
- [ ] D15. `providers?: ProviderId[]` on a messaging event (owner, 2026-12-21): the channels it may go to; omitted =
      every registered one. A channel makes switches and sends only for events that allow it; an unknown provider id
      fails the start. With D8
- [ ] D16. Default values live only in the manifest or config of the module, service or adapter (owner, 2026-12-21);
      sweep pages, services and clients for literals that repeat one
      Telegram's notification switches still take `default` from a legacy stored key (`TelegramNotificationsService._legacy`); it goes with a data migration here

## C. The server is not about the Mac

Owner, 2026-12-21: «Що таке MacModule? Яке відношення сервер має до мака?» None: only the worker touches macOS, the
server owns logic and data. The name comes from the first version (2026-11-20). «Mac» stays only where the thing is the
Mac app as a client (page scope `mac`, `MacAppChannelService`) or the OS itself (macOS grants in the worker).

- [x] C1. `MacModule` → `ModuleManifest`, `MAC_MODULES` → `MODULE_MANIFESTS`, `mac-module.ts` → `module-manifest.ts`,
      the 18 `*MacModule` classes are not renamed but removed (D2); `MacModule` → `UiModuleView` for the UI part. Together with D1–D3, which touch the
      same lines
- [ ] C2. The rest of the server's `Mac*` names, by what the thing does: `mac-worker` → `worker`, `mac-sessions` →
      `sessions`, `mac-permissions` → `permissions`, `mac-bridge` split by meaning (worker state apart from the app's
      channel), `sendToMac` → a worker command
- [ ] C3. State branch `mac` → `system` (the module's own id), so `stateKey` is no longer needed; contract, web and Mac
      app together

Order: A1, A2, D1–D3 + C1, A8, A3, D14, D4–D7, D12, A4, A5, D8 + D15, D9, D10, D16, A6 + D11, A7, C2, C3, D13 with the first docs commit.
