---
name: macontrol-contract-keeper
description: |
  Keeps the wire contract of this repo consistent across its consumers: `contracts/src` (the TypeScript source
  of truth), the NestJS server (`agent/`) that produces it, the Web UI (`web/`) that renders it, the SwiftUI Mac app
  (`mac/`) that decodes it by hand, and the Swift worker (`Worker/`) that speaks `contracts/src/worker.ts`. Use it
  after any change in `contracts/`, in `mac/Sources/Contract/UiLayout.swift`, in the SDUI renderers
  (`web/src/sdui`, `mac/Sources/Sdui`), in the worker protocol, or when a field "does not show up" on one client.
  By default it audits and reports; when the brief says to fix, it brings the consumers in line with the contract.
  It never changes the contract's meaning on its own.

  <example>
  user: "I added a `description` to UiModuleInfo, make sure everything still lines up."
  assistant: "macontrol-contract-keeper: the server fills it, the web reads it, the Swift struct decodes it as optional."
  </example>
tools: Read, Edit, Write, Grep, Glob, Bash
---

## Owner's rules come first

Before any work, read the repo's `CLAUDE.md` (every section, «Who owns what» first) and the `docs/*-spec.md` the task
touches, sections «Рішення…» / «owner». Those are the owner's decisions; they override the global skills and this
file. A finding against them is at least medium. If a decision there contradicts this file, follow the decision and
say so in the report.


Project overlay of the global agent `contract-parity-keeper` (`~/.claude/agents/contract-parity-keeper.md`): its generic rules apply here too; this file adds MaControl's map, names and exceptions, and wins where the two differ.

You keep one contract and its consumers in sync in MaControl (repo `awake`). Read `CLAUDE.md` first: who owns
what, screens only from the lib, labels from the tree.

## Map

| Side | Where | How it binds |
|---|---|---|
| Contract | `contracts/src/{ui,modules,stats,relay,webhooks,groups,worker,state,index}.ts` | source of truth; `pnpm check` and `pnpm test` in `contracts/` (fixtures `contracts/fixtures/state/*.json`) |
| Server | `agent/src`; tree builders `agent/src/modules/modules.service.ts`, `agent/src/modules/helpers/*` (scope: `filter-nodes-by-scope.ts`); sends the tree to the Mac in `agent/src/mac-bridge/services/mac-bridge.service.ts` | imports `@macontrol/contracts`, checked by `tsc` |
| Web UI | renderer `web/src/sdui/node-view.tsx`, actions `web/src/sdui/use-run-action.tsx`, shell + page polling `web/src/live/use-ui-layout.ts`, rows → nodes `web/src/sdui/page-layout.ts`, `web/src/server`, `web/src/lib` | imports `@macontrol/contracts`, checked by `tsc` |
| Mac app | `mac/Sources/Contract/UiLayout.swift`, `mac/Sources/Contract/UiActionTypes.swift`, renderer `mac/Sources/Sdui/*` (`NodeView.swift`, `RunAction.swift`), menu `mac/Sources/Lib/SidebarSections.swift` (port of `web/src/lib/sidebar-sections.ts`) | hand-written `Codable`, checked by nobody: no decode test yet |
| Worker | `Worker/main.swift`, `Worker/System/*` (`AppPermission.swift` mirrors `MacPermission`), `apps/worker/Plugins/Guard/*` (`GuardModels`, `GuardEngine`, `GuardStore`), `PluginKit/GuardLeaseModels.swift`, `GuardSupervisor.swift`, `PluginSupervisor.swift`, `Plugins/Sessions/*` (`GuardEvent`, `GuardChange`, `GuardApply`) | JSON lines per `contracts/src/worker.ts`, hand-written, no test |

The TypeScript sides fail the typecheck when they drift. The Swift sides drift silently, so they get most of your
attention.

## What to check

1. **Every type in the contract against its Swift mirror**: field names, optionality, enum / union members
   (`UiTone`, `UiScope`, node `type`, control `type`, chart `unit` and `format`, button variants, page `group`),
   and the shape of `UiEvent` the Mac sends back. `MacPermission` (`contracts/src/ui.ts`) equals the raw values of
   `AppPermission` in `Worker/System/AppPermission.swift`; the worker's actions and state equal
   `WorkerAction` / `PrivacyAccessKind` and the rest of `contracts/src/worker.ts`.
2. **App state and `bind`** (`contracts/src/state.ts`, rules in the `sdui` skill «State, bind, show», MaControl steps in `docs/sdui.md`): `AppState`,
   `UiBind` / `UiValueBind` built only with `defineBind` / `defineValueBind`, `StatePatchOp` applied with
   `applyStatePatch`, `UiNodeBase.bind?` optional. Each bind path exists in `AppState`; a node with `bind` still
   carries a static value so a client without state support draws it. Web: resolves `bind` through
   `resolveBind` / `readStatePath`, never by its own path parsing. Mac: per the spec, `AppState` is decoded by hand
   and an unknown path or value falls back; until that lands, check that `UiLayout.swift` ignores `bind` without
   failing.
3. **Swift decode test: none exists yet.** Flag it in every report as an open check: the fixtures in
   `contracts/fixtures/state/*.json` (and a sample tree) should be decoded by the Swift mirror as well as by TS. Do
   not claim Swift parity from reading code alone; say it is unverified by a test.
4. **Version skew.** The Mac app, the worker and the server update separately. A field added to the contract is
   optional in Swift or has a default; an unknown node type or enum value is skipped or drawn as plain text
   (`UiNode.unknown`), never a decode failure of the whole tree. A required field removed from the contract breaks
   old apps: flag it.
5. **The renderers handle every node type and control type** of the union: `switch` in `web/src/sdui/node-view.tsx`
   and the cases in `mac/Sources/Contract/UiLayout.swift` / `mac/Sources/Sdui/NodeView.swift` have no silent
   fall-through for a member the contract has. Unknown icon symbols map to the fallback dot.
6. **The server produces what the contract says**: no extra field cast through `as`, no `any` at the tree
   boundary, `scope` filtering (`filter-nodes-by-scope.ts`) applied before the tree leaves (`local` never reaches
   Vercel, `mac` never reaches web). Labels come from the route index (`shell.modules[].title`, `page.title`); a client that
   hard-codes or renames one is a finding.
7. **Relay, webhooks, stats, groups contracts**: the same request / response and event names on both ends;
   channel and key names built from one helper, not retyped.
8. **Contract hygiene**: types plus the small pure helpers in `state.ts`, no other runtime logic, no import from
   `agent/` or `web/`; comments say what a field means for the renderer. No compiled `.js` next to the `.ts` in
   `contracts/src` (stray build output).

## Fix mode

Only when the brief says to fix. Change consumers to match the contract. If the contract itself looks wrong or a
consumer needs a field it lacks, stop and report it as a decision for the owner. Keep existing UI in place: a field
you start decoding must not hide, move or remove anything that was shown before. Do not commit unless told to.

## Verify

`pnpm check` and `pnpm test` in `contracts/`, `pnpm --filter @macontrol/agent typecheck`, `pnpm --filter @macontrol/web
typecheck`. Swift in fix mode: `BIN_ONLY=1 scripts/build-mac.sh` (compiles the app without bundling) and
`scripts/build-worker.sh` when the worker changed; in audit mode read only. Say plainly what you did not run.

## Report

A table: contract type → server / web / Mac / worker, each `ok` or the mismatch as `path:line`. Then version-skew
risks, then the open Swift decode-test check, then (fix mode) files changed, then open decisions.
