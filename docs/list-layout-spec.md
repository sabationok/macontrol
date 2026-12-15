# List controls in one head block (owner, 2026-12-11)

Owner: everything that controls a list goes into one top block, and that block is a layout. The list is the block
under it. "Everything" means search, filters, sort, view and the rest. Mockup: `docs/mockups/list-layout.png`.
Lib side: umbra-ui `ListLayout`, spec `~/projects/umbra-ui/docs/header-search-expanded-spec.md` §8.

## Decided (planner, 2026-12-11)

- **View** stays the existing switch, «Вкладки» / «Список». It goes into the head's gear menu, not onto the row, because
  it is not switched often (owner, 19:06).
- **Sort** is a dropdown of the fields the list can be sorted by. Each chosen field carries a direction. It holds one
  field, or several for a multi-level sort (owner, 19:06). **Filters** go on the line under the search row.
- **The count** stays in the section head, as the server sends it now.
- **A list's order is view state**, kept by the client (sdui skill: a list's sort belongs to the UI storage, like the view). So the
  server setting `sessions.sort` goes away. The «Вхід» sessions get `sorts` on the `items` node like every other list.
  The client remembers the chosen sort per node, as it already does for the view.
- **A section stacks blocks.** A list node (`items`, `list`, `masterDetail`) is a block of its own and is never wrapped in
  the section's panel. Runs of other children (rows, items, settings) still share one panel.

## Contract (`packages/contracts/src/ui.ts`)

`sorts?: UiItemsSortOption[]` (presets with id) on `UiItems` and `UiList` is replaced by:

```ts
export interface UiSortField { by: string; label: string; order?: 'asc' | 'desc' }   // order = first direction
export interface UiSorting { fields: UiSortField[]; initial?: UiItemsSort[]; multi?: boolean }
// UiItems.sorting?: UiSorting; UiList.sorting?: UiSorting   (UiItems.sort stays: a fixed order, no control)
```

`initial` is missing → the first field with its `order`. `UiItemsSortOption` is deleted. The client keeps the chosen
`UiItemsSort[]` per node in localStorage (`macontrol:items-sort:<id>`) and sorts by the levels in order. The Swift mirror
moves later, through client catch-up. Until then the Mac shows these lists in the server's order.

## Pieces (one brief each, in this order)

1. **Lib** (umbra-ui): `ListLayout` per §8. Release it as a dev prerelease, then bump `apps/web`.
2. **Web renderer** (`apps/web/src/sdui/node-view.tsx`):
   - `SectionBody` / `SectionChildren`: the node types `items`, `list` and `masterDetail` render bare. Consecutive other
     children are grouped into one `.u-panel`.
   - `ItemsNode`:
     - Becomes `<ListLayout search sort view filters>`.
     - `filters` = the group picker and the subgroup picker (labels `groupBy.all ?? 'Група'` and
       `groupBy.then.all ?? 'Підгрупа'`).
     - `menu` = one segmented entry, label «Вигляд», options `groupBy.views.tabs` / `.list`.
     - `sort` = `node.sorting` mapped to `SortMenu` fields, with multi from the node. The sort is remembered in localStorage `macontrol:items-sort:<id>`, the same way as `useItemsView`.
   - `ListNode`: `<ListLayout sort>` from `node.sorting`.
   - One helper, `sortItems(list, levels: UiItemsSort[])`, compares level by level. It replaces the one-level version.
   - `MasterDetailNode`:
     - `<ListLayout filters actions>`, where `filters` = `node.filters` and `actions` = the pause and clear buttons.
     - The body is the master-detail split. `MasterDetail` loses its `toolbar` prop.
   - Delete: `SortSelect`, the `groupPicker` helper, the `Toolbar` usage, `ui-shim/Toolbar.tsx` and `toolbar.css` if
     nothing else uses them, `.u-items-tabs` in `ui-shim/sdui-blocks.css`, and `.u-md-toolbar`.
3. **Server** (`apps/agent/src/web-ui`):
   - Remove the setting `WEB_UI_SESSIONS_SORT_KEY` and its def, the `SORTS` map, the `sortNode` parameter of
     `buildLoginPage`, and the `sort` argument of `sessionsView`.
   - `sessionsView` puts `lastActiveAt` and `expiresAt` into `data` and sends the rows in the "active" order.
   - The items node gets `sorting.fields`:
     - «Останній запит», by `data.lastActiveAt`, desc;
     - «Пристрій», by `title`, asc;
     - «Скоро згасне», by `data.expiresAt`, asc.
   - Memory `TOP_SORTS` and the Traffic `apps.list` presets become `sorting.fields` (drop the ids). Memory gets
     `multi: true`.
   - Changeset: «Пошук, сортування, вигляд і фільтри списків тепер в одному блоці над списком».
4. **Mac app**: comes later through `macontrol-client-catchup`, web first. Swift `ItemsNode` already reads `sorts`.

## Checks

- `pnpm --filter @macontrol/web typecheck` and `pnpm --filter @macontrol/agent typecheck`, plus the agent tests.
- On preview, check these pages:
  - «Web UI · Вхід» (sessions);
  - Memory and Traffic (processes: search and sort);
  - Debug · Події (filters, pause, clear).
- What to see: one head block, the list in its own block, no nested panels.
