# Sidebar order, Media, Debug icon, drawer contrast (owner, 2026-12-11 19:13)

## Owner's remarks

- «Агент» moved in the sidebar by itself. Put the main sections in the DB with their order. Later the owner will
  drag them; for now a list with a position number, so the order is right.
- «Екран і звук» becomes «Медіа».
- Debug gets the bug icon.
- The sidebar contrasts too much with the page (the mobile drawer is near-black over a grey page). Never do that again.

## Root cause of the jump

`ModuleOrderService` keeps the order as one comma string in settings (`host.moduleOrder`). A module missing from that
string goes to the end, in the order the code registers modules. When a module is added, or the provider order in
code shifts, the module jumps. So the order lived partly in data and partly in code registration.

## Decided

- **Table `module_order`** (entity `ModuleOrderEntity`): `moduleId` text PK, `position` integer, `createdAt`,
  `updatedAt`. The repository goes through the ORM (`@my-nestjs-kit/sqlite` rules, named DTO / query classes, no raw SQL).
- **Default order** is one constant `DEFAULT_MODULE_ORDER: string[]` in `apps/agent/src/modules/constants/`, written
  from today's registration order. It is the only place in code that knows the order.
- **Migration** `2026-12-11-034-module-order`:
  - creates the table;
  - seeds it from the saved `host.moduleOrder` string when there is one, then every id of `DEFAULT_MODULE_ORDER`
    not yet in it, in that order;
  - positions step by 10, so a later drag can insert between rows;
  - deletes the `host.moduleOrder` setting row.
- **`ModuleOrderService`** reads the table:
  - `sort()` ranks by `position`;
  - a module with no row gets one at boot, at its index in `DEFAULT_MODULE_ORDER` (between its neighbours), never at
    the end by registration;
  - `set(ids)` rewrites the positions. «Упорядкувати» keeps working unchanged; it is the later drag-and-drop.
- **Media**: the module title, the bot command description, the bot message head and the page doc say «Медіа».
  The id stays `media`.
- **Debug icon**: the server already sends `ladybug`. The web icon map (`apps/web/src/lib/icons.ts`) lacks it, so
  add `ladybug` / `ladybug.fill` → lucide `Bug`.
- **Drawer contrast**: on the mobile drawer, `.s-side` uses `var(--bg-solid)` (near-black). It must use the solid
  colour of the page it opens over, so the sidebar reads as the same surface with only the line between them. The rule
  goes into the umbra-ui skill: a sidebar never contrasts strongly with the content area, in any theme or width.

## Checks

- `pnpm --filter @macontrol/agent typecheck`, `check:pages`, `check:sql`, and the migration run on a copy of the DB
  (preview data folder or a temp copy, never the live one).
- Mobile width in the browser: the drawer over the page, dark and light.

## Debug «Сторінки»: the tree is not the index (owner, 19:16)

The index is the raw route list. The tree is the app assembled: modules → pages → each page's nodes, nested. A page's
nodes are loaded only when it is opened. «Сторінки» stays one menu entry under Debug, but it is split into three
tab pages (owner, 19:17: two big blocks on one page is too much — each big viewer gets its own page):
- «Дерево» (first, new): source `tree`;
- «Індекс»: source `index`;
- «Завантажені»: source `pages`.

Layout of each (the rule for any page whose content is one big viewer): the head block on top (search, view,
gear: the lib `ListLayout` head), the viewer in its own block below, filling the page. No section title and no
footer box around it; the hint goes into the page's description.

- **Contract**: `UiJson.source` adds `'tree'`.
- **Server**: `debug-pages.ts` adds the section with footer «Застосунок, зібраний з індексу; сторінка підвантажується,
  коли її відкрити.»
- **Web**: `JsonNode` builds `{ <module title>: { <page title>: jsonLazy(() => fetch page → nested tree) } }` from the
  shell and the page store. A page is fetched through the same page store / ETag path as navigation, and the node table
  is turned into a nested tree by `children`. The lib gives `jsonLazy` (umbra-ui spec §9).
- **Mac**: later, through client catch-up.

Status: чекає Codex, після 20:15 (new mechanism: lazy tree + hash tabs over two clients).

### Superseded 2026-12-16 18:06 (owner): views, not tab pages

«індекс мав іти у вигляд tree|index|text, а не index|loaded. завантажені чи весь — це окремий флоу. не плутай це.»

«Сторінки» is one page with one viewer. Two separate controls in its head block, never merged:
- **What is shown** is always the whole content: the navigation (shell index: modules, menu, titles) and the pages with
  everything in them (every node). Not only module and page titles (owner 18:08: «tree|index всього наповнення і нав і
  пейджі і все що в них, а не просто заголовки»).
- **View** (how to show the same content), the viewer's own switch: «Дерево» | «Індекс» | «Текст». Дерево — nested:
  modules → pages → nodes → children; Індекс — flat: one row per item by its id (route rows and node rows as on the wire:
  id, parent, children, props), searchable by id; Текст — raw JSON. This is the JsonViewer's view switch (today
  «Дерево | Текст») extended with «Індекс» for this node; other json nodes keep two.
- **Level** (owner 18:09: «що завантажене, а що повністю завантажити із сервака — це інше, різні рівні показу»), its
  own control, not a filter of the view and not mixed with it: «Завантажене» — what this client already holds
  (navigation it has + pages it has opened, no request at all); «Усе з сервера» — the server's full content: the
  client fetches every page of the index through the page store / ETag (with a progress line), then shows it. Each
  view (Дерево, Індекс, Текст) works on either level.

No hash tabs on this page any more (`#index` opens the view «Індекс»). Contract: `UiJson` gets `views` (ids
`tree | index | text`, server sends the list and the start view) and `pages` filter labels; the client owns which view
and filter are on (view state). Web and Mac both; Mac after its JsonViewer shim is level with the web.
Status: built 2026-12-16 (server, web, Mac; `source: app`, views and levels owned by the client).
