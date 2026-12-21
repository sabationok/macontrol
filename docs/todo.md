# Todo: conditions, manifests, one discovery

Owner, 2026-12-21: no code until the usage limits refresh (2026-12-22 11:00 CET) or a direct command. Then start from
the top. Code is written by Sonnet / Haiku agents, one piece at a time; the main session briefs and reviews.

Sources: `docs/sdui-conditions-spec.md`, `docs/shell-layout-spec.md` (NavTabs), `docs/state-shape-spec.md`,
audit `docs/audits/server-does-ui-2026-12-20.html` (F-items, code samples and file lines are there),
presentation `docs/audits/module-manifests-2026-12-21.html` (D-items).

## A. Conditions on the UI, not on the server

`UiCondition { op, value, path, scope }`, `disableIf: UiCondition[]` (any holds), `visibleIf: UiCondition[]` (all hold).
A node keeps one `bind` for its value.

- [ ] 1. Rules first: the `sdui` skill (through its owner), `state-shape-spec.md`, `docs/sdui.md` still hold the old rules (F25, F26)
- [ ] 2. Contract type plus one evaluator, web and Mac, with the same test cases; ops include `null` (F20, F21, F28, F29)
- [ ] 3. First nodes: F11 display-off pair, F19 two-node pairs, F7 media mute, F6 bot remote switches, F5 proximity
      `locked` / `hint`, F2 + F1 session «Старт» and card, F23 `view.plan`; «Погасити екран» disabled while
      «Заблокувати» is on; the hint under «Заблокувати» goes away
- [ ] 4. Server: F24 lock / display-off after a refused start (check first, not proven), F3 `_settingsHints` and the
      draft, F4 `withSettingState`, F8 permissions menu, F9 groups menu
- [ ] 5. Lists and texts out of state: F14 item and menu arrays, F15 proximity banner, F16 server-chosen tab
      (not proven), F17 `mac.view` strings, F18 `phase` / `memory.view.cpu`
- [ ] 6. Pure layouts, no data baked in: F10 Web UI networks, F12 traffic networks and limits, F13 addresses (not
      proven), F27 `pages()` without data
- [ ] 7. NavTabs: tabs that fit stay, the rest go into a custom «Ще» dropdown, web and Mac (`macontrol-navigation`)
- [ ] Owner decides F22: two things are called «draft». (a) rename the server one to `next.*`, or (b) move it into the
      client draft that is sent with «Старт»

## B. One pass over modules and providers, indexed by key

- [ ] D1. Discovery service: one pass at boot, `Map<capability, Map<owner, value>>`, built on first read and at
      bootstrap at the latest; a duplicate owner or key fails the start; logs what it found. Local shim of the kit,
      proposed to `my-nestjs-kit-maintainer` once proven
- [ ] D2. A decorator on the manifest class replaces the hand-written `inject` of 18 modules
      (`modules/modules.module.ts`); menu order stays with `ModuleOrderService`
- [ ] D3. `validateModuleManifest` also covers messaging, settings, data, proxies
- [ ] D4. Consumers read the index: settings, guardChanges, permissions, proxies, notification sources, bot commands,
      data, dock menu. Live values (`status()`, `confirmation()`) are still called when needed
- [ ] D5. `ConnectionsRegistry` and `PairingService` stop scanning providers on every call
- [ ] D6. The hard-coded `mac` pairing confirmation becomes an adapter like Telegram
- [ ] D7. Web hosts (vercel, runner, render) declare themselves, no `register()` call into the core
- [ ] D8. 8 modules move from `notifications` to `messaging` (memory, webui, groups, sleep, keepers, system, bot,
      tailscale), Awake drops its second declaration; then `notifications` is deleted. Stored keys
      `events.<source>.<type>` keep working
- [ ] D9. Bot commands of web, groups, relay, sleep, status, media move from `@Bot` to manifests with an explicit order
- [ ] D10. `GroupsMacModule` stops injecting `TelegramNotificationsService`
- [ ] D11. 13 modules move from `pages` to `layout`; then `pages` is deleted (with A6)
- [ ] D12. `DataRegistryService`: a duplicate key fails instead of overwriting
- [ ] D13. `state-shape-spec.md` still says `notifications.register` exists; it is gone
- [ ] D14. Settings that are live getters stop being live before D4: «Поруч» builds the device options into the
      definition (options become a data source), Groups builds definitions from its table (rows are data, one
      definition per kind), Telegram builds its list once from the index

Order: A1, A2, D1–D3, A3, D14, D4–D7, D12, A4, A5, D8–D10, A6 + D11, A7, D13 with the first docs commit.
