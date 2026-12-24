# Shell layout: server sends content, client places it

Owner, 2026-12-11: the shell (sidebar, header, crumbs, tabs) is the app's fixed layout. The server decides the page
hierarchy and sections and sends the navigation, but never says where to put it: «як у row він не каже куди класти
заголовок візуально, а лише визначає його вміст». Header slots: `top` the app's banner, `middle` navigation,
`footer` the server's banner. Crumbs are built by the app from the hierarchy the server sent (owner, 2026-12-11:
«лишаємо ієрархію»); the server never sends crumbs.

## Rule

- Server, content: pages, `parent`, sections (`group`), `title`, `tab` label, `icon`, state-bound status, and the
  page's banners (scope note, one-time notices). No placement, no open / selected state.
- Client, layout (web `apps/web/src/shell`, Mac `apps/mac/Sources/Shell`): sidebar, header slots, crumbs, tab rows,
  which item is open.
- Crumbs: the app builds them from `parent` (as it does now). No navigation-history crumbs.
- Banners, top and bottom alike (owner, 2026-12-11): the server never knows where a banner goes. It only patches
  state with its facts; the shell picks the slot and draws. A banner is a mix of server state and what the client
  sees itself:
  - server state (its own branch, e.g. `server`): its stage (dev | preview), whether a preview server runs on mock
    data, its page notices (scope note, one-time notices) as data with the page they belong to and a `dismiss`
    action when they can be closed;
  - client facts: ping / live stream up or not, its own stage and, on preview, whether requests reach a server or
    stay in the browser;
  - the shell combines them: connection and stage → `header.top`, the open page's notices → `header.footer`. No ping
    → «немає зв'язку» with the last known state; the server cannot say that, it is gone.
  One component in the shell owns the banners; the app variants (local, hosted dev, preview) only pass their
  connection facts, they do not draw their own banners.

## Owner, 2026-12-12: page notices at the bottom, only where they inform

- The open page's notices (scope note «Не видно у вебі через інтернет» / «Лише в аппці MaControl», page-level notes on
  what the web can or cannot do there, one-time notices) go to the **bottom of the page**, after its nodes: slot
  `page.footer`, drawn by the shell. Not `header.footer`, not the first node. Connection and stage stay in `header.top`.
- A notice reaches only the audience it tells something: the Mac app never gets notes about what the web sees or can
  do (it sees and does everything). The server filters banners by audience the same way it filters pages and state;
  the client draws what it got and decides nothing.
- Row hints on disabled controls («Змінити можна лише в аппці на Mac») stay on their rows.

## What breaks it today

1. Connection banners are drawn ad hoc per app variant (web `live/local-app.tsx` «Сервер недоступний»,
   `demo/demo-app.tsx` `SourceBanner`; Mac `AppShell.swift` `SourceBanner`), and preview does not say whether data
   reach a server. Fix: one shell banner fed by a connection state `{ stage, reachable, preview?: { server: bool } }`.
2. Page banners are injected as the first node of the page body (`modules.service.ts` `_layout` puts
   `scopeNotice(page.scope)` into `children`; one-time notices the same way). So the server picks the place. Fix: the
   server patches them into its state branch (`banners: [{ id, page, tone, text, dismiss? }]`, plus `server.stage`);
   nothing is injected into `children`; the shell draws them.

## Pieces (Codex, one at a time)

1. Contract + server + web page footer: state branch `server.banners` filtered by audience, `_layout` stops injecting,
   the web shell draws the open page's banners at the bottom of the page.
2. Mac: draws `server.banners` of the open page at the bottom (the app build needs the owner's yes).
3. Connection banner: header slots `top` / `middle` / `footer`, one connection banner on web and Mac.

## Navigation: one fixed model for every page (owner, 2026-12-15)

Seen: crumbs in the header are as big as a page title and run out of the header on a narrow window; several tab rows
show the same label «Огляд»; a module's own page sits in the tab row next to its children, so a click jumps to the
wrong level; every change of a page's structure led to edits in the navigation. Owner: navigation is a hard-coded
shell component, the server does not drive it, it only follows where the user went, by the hierarchy (not history).

Root cause: `levelOf` (web `src/lib/sidebar-sections.ts`, Mac `Lib/SidebarSections.swift`) makes the level page itself
the first tab, under the server's `tab: 'Огляд'` label; the header then switches between three shapes (plain title,
crumbs from the third level, detail crumbs) depending on depth, and the sidebar draws the whole tree recursively. So
the navigation depends on the shape of each module's tree.

Model (one pure function, `navOf(path)`, the same on web and Mac; covered by unit tests):
- `path` = the pages from the top menu item to the open page, from `parent` only.
- Tab owner `T` = the open page if it has children, else its parent.
- Crumbs = `path` from the top item to `T`. The last crumb is `T`'s name and opens `T`'s own page. Same shape on every
  page and every depth, including a top item (one crumb) and detail pages (crumbs to the detail page, no tabs).
- Tabs = the children of `T` only. The selected tab is the child on `path`; on `T`'s own page none is selected. A
  page is never a tab next to its own children, so the server's `tab` label goes away (contract field and every
  `tab: 'Огляд'` removed).
- Labels: a module's first page is named by `shell.modules[].title` (as now); other pages by `title`.
- Sidebar: top items and one level of their children, no deeper and no chevrons below that (Telegram → Бот,
  Менеджер; Bot's and Manager's own children only as tabs on their pages, `docs/telegram-sections-spec.md`).
- Sidebar folding (owner, 2026-12-16 17:13): only the top item that holds the open page shows its children; every
  other top item is folded to one line. Opening another item unfolds it and folds the previous one. Same on the
  desktop sidebar, the phone drawer and the Mac.
- Sidebar glass everywhere (lib tint); graphite only as the drawer, on web also glass (owner 2026-12-16 17:53).
- Mac drawer (owner 2026-12-16 17:57): graphite by default; glass is to be tried there too. A client setting in «Вигляд» on
  the Mac (client-owned, like the theme, UserDefaults) picks «Графіт» | «Скло» for the drawer, so the owner can test
  glass in SwiftUI. Needs the drawer background as a parameter of Umbra `Shell` (shim in the app first). Not built yet.
- Drawer on a phone is glass (owner 2026-12-16 17:27): the same glass recipe as the modals, graphite at their alpha, the
  page shows through blurred. The desktop sidebar keeps the lib tint. Web only for now.
- Tab targets ≥ 44 px on a phone (owner 2026-12-16 17:15): a navigation tab stays as it looks, its tap area reaches
  the whole label plus about 12 px each side and 8 px up and down (40 px on desktop). The sidebar column keeps the server
  status note and the build label pinned at the bottom; only the menu between the host card and them scrolls.

Look (web lib + Umbra, one `NavHeader` component, no per-page variant):
- Crumbs in the header use the row title size, not a page heading; the current one bold.
- When they do not fit: middle crumbs fold into «…» (a menu with them), the last one ends with an ellipsis; on a
  phone width only «‹» back to the parent and the current name.
- The tab row is one line, never scrolled, wrapped, squeezed or clipped (owner, 2026-12-16). When it does not fit, the
  tabs that fit stay as tabs and the rest go into a custom (not native) «Ще» dropdown at the end of the row; the current
  tab, if it is among the hidden ones, takes the last visible place (owner, 2026-12-20, replaces «the whole row becomes
  a select»: NavTabs are not a segmented control). Not built yet: both web `NavHeader` and Mac `ChoiceNavTabs` still
  turn the row into a select (also at more than five tabs); owner of the fix `macontrol-navigation`. Segmented controls keep their own rule (a select
  when they do not fit). Crumbs use the secondary text size (`--fs-sm`).
- The tab row starts at the left edge, in line with the crumbs (owner, 2026-12-16 17:10, corrects the 13:40 reading):
  navigation tabs are not centred. Centring was said about segmented button groups (a page-wide or section switch),
  not about the navigation tab row.
- Tabs inside a section (a `tabs` node, `ViewSwitch` layout `panel`; owner, 2026-12-19): the section stays one card. The
  tabs are rows of that card: first a row with the segmented (row padding, its own track with the thumb, a hairline under
  it like any row), then the active tab's children as ordinary rows, then the section's other children in the same card.
  No card or background of its own and no split of the section around the node. The same holds when the node is alone in
  the section. A section's modal child (`modal`, «Більше») is likewise one plain row of the card. Page tabs (layout `page`)
  are unchanged.
- Tab look (owner, 2026-12-16 18:02): all labels in the main foreground colour (`--fg` / `palette.fg`, white in dark), not
  grey; the active one semibold with a 2 px underline in `--fg` under the label's full width. No background on the row or
  the tabs. The hit area stays vertical only. On Mac the tab row starts at the header content's leading edge (the header's
  inset after the traffic lights in the compact chrome), as on web.
- The owner's own page is not repeated as a tab (owner, 2026-12-16 18:07): the tab row holds only the subpages, on the
  owner's own page too. The way back to it is its name in the header: on a subpage the last crumb (the tab owner `T`) is
  a link to `T`'s page (web `lastOpens`, Mac `onCurrent`); on `T`'s own page it is the plain current title.

Owner and limits: one project agent, `macontrol-navigation`, owns this model and `NavHeader` / the sidebar on web and
Mac; other work never edits them. A page structure change needs no navigation change; if it seems to, that is a
question to the owner.

Pieces: (1) web: `navOf` with tests, `NavHeader`, sidebar one level, drop `tab` from contract and server; (2) Mac port
(build only with the owner's yes). Mockup: `docs/mockups/navigation.png`.

### Phone drawer: what is built, decided, missing (inventory 2026-12-24)

The owner reviews on a phone through the static web, so the drawer gets its own round; a new reference is coming and
the next step is a before / after mockup (`docs/mockups/phone-drawer-2.html`), then the build.

Built (web, `apps/web/src/shell/app-shell.tsx` + `shell.css`, checked on preview at 375 px):
- Below 820 px the desktop sidebar becomes an overlay drawer, the same markup (`.s-side` fixed, `translateX`, 0.2 s
  ease), width `min(300px, 86vw)`, a scrim that closes it, a «×» in the host card, the burger in `NavHeader`'s leading
  slot. Choosing an item (or the current one) closes it.
- Glass: surface-2 at 62 % with blur 28 / saturate 1.6, the page shows through (decided 2026-12-16 17:27).
- Host card pinned at the top, the menu the only part that scrolls, side note (server status, when a page passes one)
  and the build label pinned at the bottom; safe-area insets top and bottom; the page under it does not scroll.
- Folding (only the top item holding the open page shows its children) and the sliding highlight, as on desktop.

Decided, not built:
- Phone rows 44 px and text 16 px through a phone density step, the whole menu grows together, no per-row sizes
  (`phone-drawer.png`, 2026-12-15 proposal). Now: rows 30 px, children 27 px, text 13.5 / 13 px.
- The build label leaves the menu for a «Версія» row in «Налаштування» (web and Mac) (same proposal).
- A server banner in the footer reading the client's link state (`platform-sync` row 22.12 built it on the Mac only).
- Secondary text lighter (`#8f8f97`), graphite instead of near-black for the dark theme (same proposal; open there
  whether for the whole theme).
- The drawer as an overlay shell from the lib (`ui-architecture` § shell): closes on Esc, on the backdrop, on a route
  change and on the menu button; focus trapped inside, the rest of the screen inert. Now: no Esc, no focus trap, the
  page is not inert, no `aria-modal`.
- Mac: drawer background «Графіт» | «Скло» as a client setting (above, 2026-12-16 17:57).

Missing (no decision yet; the reference decides, then settings with defaults):
- Which of the eight ways on a phone (`layouts` § Side navigation): today a plain overlay; reveal and floating are the
  other phone candidates.
- Gestures: swipe from the left edge to open, drag the panel to close, following the finger.
- Head of the drawer: identity of the place (status dot + address) is there; no search, no switcher.
- Children of a top item on a phone: today indented rows; the `layouts` rule says a flyout becomes an accordion there.
- Counts / badges on rows, a footer with the theme switch or user row (the reference pack has them; MaControl has no
  user row).
- The drawer is not a lib component yet: it lives in the app shell's CSS, not in `apps/web/src/ui` / ui-shim.

Trial variant b (owner, 2026-12-24, mockup `docs/mockups/phone-drawer-2.png`), built behind `?ui_test=b`:
- Folded, the phone menu is a 52 px icon strip that is always visible; the page moves right by it and the burger hides.
  Styles stay the app's own; only the concept and the motion change. The finger highlight and the flyout from the
  reference pack are dropped.
- A tap on the host icon expands the strip into the full drawer: the same accordion, highlight and foot as today,
  with labels fading in. «×», the scrim or picking an item folds it back.
- In the strip, an icon with children opens a dropdown beside it with the module's item and its children
  (labels from `labelOf`); an icon without children navigates at once. Esc, a tap outside or a resize closes it.
- Code: `apps/web/src/shell/sidebar/` (`Sidebar` is the default; `RailSidebar` is variant b and reuses its parts),
  `ui-test.ts` keeps the variant in sessionStorage (`?ui_test=a` returns to the default). Both are
  `TODO(cleanup)`: once the owner picks one, the other and the switch go, and the choice becomes the setting
  «Згорнуте меню на телефоні: Смужка іконок / Сховане» if both stay wanted.

### Sidebar highlight (owner, 2026-12-19)

The active item's highlight is one sliding indicator per sidebar list (`ui-shim/SlidingIndicator`), lying under the
labels and moving by `transform` + `height`; never a view-transition layer. Why: an element with
`view-transition-name` (the old `.u-pill`) is lifted into a layer above the page snapshot during the transition, so its
background covered the labels for the whole animation and the clicked item blinked; DOM stacking cannot fix that.
Page content keeps `u-vt-page` / `withViewTransition`. The tab row's `.u-tab-bar` is a 2px line under the label, so it
covers nothing and stays.

### Title on the tab owner, crumbs below it (owner, 2026-12-16 15:55)

Seen on Mac: the module's own page («Awake») is drawn as the first tab next to its children, and the header keeps a
big title on every level. Rule (web and Mac, `NavHeader`):
- On the tab owner's own page (`T` open, no tab selected) the header shows `T`'s name as the **page title** (title
  size), and the tab row holds only `T`'s children. `T` itself is never a tab.
- One level deeper (a tab or a detail page open) the title turns into **crumbs** (`--fs-sm`, current bold) and the
  header gets lower: less top padding, the tab row stays. Going back to `T` brings the title back.
- Only a **top** item's own page (a sidebar root, one crumb) gets the big title. A nested tab owner (Telegram → Бот)
  is already one level down: crumbs «Telegram › Бот» (current bold) plus its own tab row, so the way back is there.
- The switch animates (title shrinks into the first crumb), reduced motion: no animation.

## Expanded view (full screen) look (owner, 2026-12-16 18:11)

«немає бути чорного фону, або графіт, або скло. чому фулскрін менший того, що є? шапка непропорційна, завеликі відступи.»
Overrides the global rule «panel solid, size by content capped at 90 %» for this app (and goes to the global
`ui-architecture` skill through its maintainer):
- Background: glass like the modals (surface-1 at ~62 % with blur 28 / saturate 1.6), never `--bg-solid` black.
  Graphite stays the fallback where glass is off.
- Size: over the whole app like the modals (owner, 2026-12-16 19:50: it must not cover only the page column; in drawer
  mode that left a gap and the page seemed to run away), with a small inset; a phone keeps the whole screen in the
  safe area. Never smaller than the block it came from.
- Window head: compact. With no title it is one small row (Collapse only, control size sm, padding no more than the
  body's), never a tall empty band above the component's own head.
- Web first as an app shim over umbra-ui's ExpandedView, then the lib; Mac after.
Status: web built 2026-12-16 as the app shim `apps/web/src/ui-shim/expanded-view.css` (seen on preview, desktop and phone); umbra-ui lib and Mac wait.
