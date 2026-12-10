# Runner on this Mac, started and managed by MaControl (plan, 2026-12-09)

Status: **draft, not agreed.** No code before the owner agrees the split below (global CLAUDE.md, "Responsibility
split comes first"). The runner itself is Deploy Hub's (`~/projects/deploy-hub`, owner session HRunner); this plan
covers only MaControl's side and what MaControl asks of the runner.

## Goal (owner, 2026-12-09)

One host, this Mac. The runner stays what it is: a standalone program that runs apps (PM2), leases their ports,
keeps their variables and logs, and can join the hub later or never. MaControl brings it up and manages it:
sees each app's load, stops or restarts an app, and limits one that eats the Mac. MaControl becomes the place where
the owner sees and controls everything running on this Mac. Dev Dashboard's job moves onto the runner (already
planned in deploy-hub `docs/runner.md`, "First host: this Mac").

## What the runner already gives (deploy-hub, read 2026-12-09)

- `deploy-hub-runner run --home <dir> --mode standalone|embedded`: the Rust supervisor starts Postgres, Redis,
  the PM2 daemon, the router and runner-api, restarts them with backoff, stops them in reverse.
  `--mode embedded` is for a parent app: the parent's token is read from `run/parent.token`.
- runner-api on loopback `3170`, every route behind a bearer token. Local operator access needs no hub.
- Routes MaControl needs: `GET /system/health`, `GET /system`, `GET /metrics`, `GET /services`,
  `POST /services/:name/:action` (start, stop, restart), logs, `PUT /services/:name/local-source` (run a project
  folder in place, dev mode).
- PM2 process info carries `cpu` and `memory_kb` per app.
- Over Tailscale: HRunner is adding it now (separate task).

## Who owns what

One direction: MaControl clients → MaControl server → runner-api → PM2 / the runner's processes. Answers and
events come back. The runner never calls MaControl.

| Part | Owns | Cannot |
|---|---|---|
| Runner (supervisor + runner-api + PM2) | apps, their ports, variables, logs, restarts, per-app stats; executes stop / restart / limit on its apps | know MaControl; depend on MaControl to keep apps running |
| MaControl server (`apps/agent`, new module `runner`) | starting the runner as its child (`--mode embedded`) and restarting it; the parent token; reading health and load; the Mac-level rules (when load is too high, what to do); history, notifications, Telegram; the SDUI pages | run or kill app processes itself; keep app data (ports, env, logs stay in the runner) |
| MaControl worker | macOS calls, as today | talk to the runner |
| Clients (web, Mac app, bot) | render the pages, send clicks | decide anything |

Start and stop: the MaControl server starts the runner at boot when the module is on, and stops it on module off.
**Open (A):** when the MaControl server restarts (an update, a crash), does the runner keep running with its apps
(preferred: the runner is detached, the server re-attaches to the running one by its pid / health) or restart with
the server?

## "Limit" on a Mac

macOS has no cgroups, so a hard CPU or memory cap like on a Linux VPS does not exist. What can be done:

- **Memory:** PM2 `max_memory_restart` per app: restarted when it grows past the limit.
- **CPU:** lower the app's priority (`renice`, or `taskpolicy -b`: background QoS, efficiency cores only on Apple
  silicon). The app keeps working, just slower and out of the owner's way.
- **Pause:** SIGSTOP / SIGCONT (frozen, keeps its memory).
- **Stop:** PM2 stop.

These run in the runner (it owns the processes): a new runner action per service, e.g.
`POST /services/:name/limit { cpu: 'normal' | 'background', memoryMb?: number }`. It is a request to HRunner, not
code in MaControl.

## Runner is a plugin, not a module (owner, 2026-12-09)

The runner is not hard-coded like the built-in modules. It is the first **plugin**: a JSON manifest that we write
and add to MaControl's plugin list. The runner itself knows nothing about MaControl and speaks only its own API.

- **Sidebar:** a separate section «Плагіни» under the modules.
- **One plugin host on the server** (one listener for every plugin, one protocol). It reads each manifest from the
  list, validates it, builds the plugin's pages once, and owns the plugin's state slice `plugins.<id>.*`.
- **The manifest declares everything:** id, title, version; the state schema of its slice; where the state comes
  from (the API calls to read and how often, and how a response maps into the slice, declaratively); settings defs;
  actions (name, input schema, the API call it makes); pages built only from our lib's node types, with `bind` /
  `show` into its own slice. No custom markup, no code in the manifest.
- **One route changes plugin state:** a click comes as `{ plugin, action, value }`, the host validates `value` by the
  action's schema, makes the declared call, then refreshes the slice and validates it by the state schema.
- **A plugin is a folder** (owner, 2026-12-09): `manifest.json` plus code — an adapter class and helpers. The adapter
  extends one base class `PluginAdapter` from the plugin host: the base reads and validates the manifest, gives it
  as a ready typed object (metadata, state schema, actions, pages), registers the plugin with the host and carries
  shared helpers (HTTP client with the declared auth, polling, schema validation, mapping by path). The plugin's own
  adapter adds only what the JSON cannot say: response transformers, a non-trivial call, a derived value.
- **Nothing the runner owns is known in advance** (owner, 2026-12-09): its infrastructure parts, apps, traffic per app
  and deploys come from the runner at runtime and are mapped into lists in the plugin's state slice. A page holds
  one row template per list, bound to that list (the dict / template mechanism), built once; a new part or app is a
  new state item, never a page rebuild. The manifest names only the kinds of rows, never the items.
- **For now plugins are in the repo**, built into the server (`apps/agent/src/plugins/<id>/`); loading folders at
  runtime from outside comes later, only when the protocol has settled.
- **Auth to the plugin's API** is declared as a reference (e.g. "bearer from this file"), never a secret inline.
- Pages of the runner plugin: the «пульт» mockup (`docs/mockups/runner-module.png`): status with restart / stop,
  apps with restart / stop / start, the last three deploys.

## Steps

1. Owner agrees this split and the open points below. Record the result in `CLAUDE.md` ("Who owns what").
2. HRunner: the limit action, `memoryMb` via PM2, a stable per-app load stream (or `GET /metrics` polled every few s).
3. MaControl server: module `runner`: spawn and watch the runner (`--mode embedded`, parent token), the runner
   client over loopback, health and load into AppState.
4. Mockup of the three pages, owner's yes.
5. Pages and actions (web first, then the Mac app), rules, notifications.
6. Move the dev servers the owner runs by hand (Dev Dashboard leases) onto the runner as local-source services.

## Open

- **A.** Server restart: the runner keeps running (detached) or restarts with it?
- **B.** Only apps run by the runner, or also processes started outside it (a `pnpm dev` in a terminal)? The
  latter would need the worker to find and signal arbitrary processes: a new boundary.
- **C.** Where the runner binary comes from: installed by Deploy Hub on its own (MaControl only finds it), or
  shipped inside the MaControl app?
- **D.** Automatic limits by rules, or only by the owner's click at first?
