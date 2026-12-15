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

## Decision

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
