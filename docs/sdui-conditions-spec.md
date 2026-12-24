# SDUI: conditions over several state values

Owner, 2026-12-15: bindings are often missing and the UI does not react to state changes. A node tracks, shows and
changes only one value, its own. But `disabled` (and whether the node is shown) may depend on other values, above
all on what it stands behind: agent off → the Telegram bot switch is disabled, because the bot runs only with the
agent.

## Today

- `bind` is one of three exclusive kinds (`UiBind` map, `UiValueBind`, `UiPropsBind`): a node cannot have a value
  and a disabled state from state at the same time.
- `show` and `locked.when` read one path (`when` / `unless`).
- A condition over several values needs a derived server field per case, so it is often skipped and the node stays
  static.

## Decision (2026-12-15; superseded by «Refinement» below)

One data-only condition type, used everywhere a node asks "is it so?":

```ts
type UiCond =
  | { path: string; when: string[] }          // value is one of
  | { path: string; unless: string[] }        // value is none of
  | { all: UiCond[] }                         // and
  | { any: UiCond[] }                         // or
  | { not: UiCond };
```

- Keys as in `bind` today (`'true'`, `'false'`, `'null'`, string values). No expressions, no arithmetic, no
  comparisons beyond membership. A threshold (battery < stop level) stays a derived server field
  (`awake.start.blocked`), then a condition reads it.
- Typed helpers on the server: `cond.when(path, …keys)`, `cond.unless`, `cond.all`, `cond.any`, `cond.not`, paths
  and keys checked against `AppState` like `defineBind`.
- Depth limit 4, at most 8 leaves; the server validates every page at build.

Node fields:

```ts
show?: UiCond;                                 // hidden when false (only for "makes no sense in this mode")
disabled?: { when: UiCond; hint?: string };    // visible, greyed, sends nothing; hint under it
locked?: { when: UiCond; hint: string };       // section level, as today
bind?: UiNodeBind;                             // unchanged: the node's own one value
```

- Old `UiShow` is a `UiCond` leaf, so existing pages stay valid.
- **Dependency on what a node stands behind.** The server knows it (a module behind the agent, a command behind its
  module, a topic behind the group) and writes it once per dependency, not per page: a helper
  `behind(parentPath, hint)` gives `disabled { when: cond.unless(parentPath, 'true'), hint }`, e.g. «Працює лише з
  увімкненим агентом». A disabled section disables everything inside it, so a whole block behind one switch needs it
  once, on the section.
- The server still rejects an action whose node is disabled for the current state.

## Clients

- One evaluator per client (web `src/sdui`, Mac `Sources/Sdui`), shared by `show`, `disabled`, `locked`.
- The dependency index collects every path of every condition and bind of a node, so a change on any of them
  re-renders it. This is the part that "does not react" today.
- Unknown path → the leaf is false for `when`, true for `unless`; a node whose `show` cannot be evaluated is shown.

## Order

1. Contract: `UiCond`, helpers, validation, combined `bind`; shared fixtures.
2. Web evaluator + dependency index; Mac the same (sync log rows).
3. Server pages: replace static values and derived-per-node fields; first users: Awake «Старт» disabled on low
   battery without power (hint «Заряд N%, нижче порогу. Підключи живлення»), Telegram sections.
4. The audit of missing bindings (Codex) lists the nodes to move.

## Refinement (owner, 2026-12-20; not built, put into the plan)

Status: the decision of 2026-12-15 above was never built. On 2026-12-20 the owner restated it in his own shape, which
replaces the node fields above (`show` / `disabled.when`):

```ts
type UiCondition = {
  path: string;                                  // path in the state scope
  scope?: 'state' | 'draft';                     // draft: the client's session draft first, then state
  op: 'eq' | 'neq' | 'in' | 'nin' | 'truthy' | 'falsy';
  value?: string | number | boolean | (string | number | boolean)[];
};

interface UiNodeBase {
  bind?: UiNodeBind;              // ONE binding: the node's own value (show or change)
  disableIf?: UiCondition[];      // any true → disabled (visible, greyed, sends nothing)
  visibleIf?: UiCondition[];      // all true → visible
}
```

- One binding per node for its value; availability and visibility may have several conditions (owner's words).
- They are UI: the client evaluates them; nothing is sent to the server and the server pushes no view flags for them.
  The server keeps business rules and still rejects a forbidden write.
- `scope: 'draft'` is required for rows of the session draft (`target: 'session'`): before «Старт» their values live only
  in the client (`apps/web/src/sdui/session-draft.ts`), so a server path has nothing there.
- `show` / `showWhen` / `showUnless` and `locked.when` move to `visibleIf` / conditions; no second mechanism stays.
- `value` also allows `null` (`eq null` / `neq null`): a volume of 0 is falsy but present. No numeric ops: a threshold
  stays a business fact on the server (`awake.blocked`).
- Open: whether a hint goes with `disableIf` (per condition or per node); grouping beyond and / or is not needed yet.

First users:
- Awake: «Погасити екран» (`draft.start.display.off`) gets
  `disableIf: [{ scope: 'draft', path: 'start.lock', op: 'truthy' }]` (owner, 2026-12-21: the session draft lives on
  the client, the server keeps none; `docs/todo.md` A8); lock wins (the server already runs
  only `lock` when both are on). The hint under «Заблокувати» is removed.
- The audit of the server doing UI work (2026-12-20, artifact «Сервер робить роботу UI») lists the rest.

Order when it is taken from the plan:
1. This spec + the global `sdui` skill (its rule «a derived condition is a server state field» is replaced).
2. Contract `UiCondition`, one evaluator in contracts and its Mac twin, both renderers, the Awake rows (Sonnet).
3. Migrate `show` / `locked.when` to `visibleIf` on every page (separate step).

Related, same day: page tabs that do not fit keep the visible ones and put the rest into a custom «Ще» dropdown, never
turn the whole row into a select (`docs/shell-layout-spec.md`, owner of the code: `macontrol-navigation`).

## Evaluation on the client (owner, 2026-12-22)

- One hook per node returns `{ visible, disabled? }`. Visibility is evaluated first; a hidden node returns
  `{ visible: false }` and its `disableIf` is never evaluated.
- No `useMemo`. The node subscribes through the store selector, and the selector returns one of three constant objects
  (hidden, shown, shown and disabled). A state patch that does not change the answer gives the same object, so the
  node does not re-render.
- `scope: 'draft'` reads the client's session draft of the page's module (setting key without the leading `draft.`),
  then state. The Mac does the same with its own constants.
- Built on the web 2026-12-22; the Mac twin is in progress. No page uses conditions yet: the first is Awake's
  «Погасити екран» after A8 moves the draft to the client.
