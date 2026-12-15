# Worker plugins: the worker as a supervisor of subprocesses

Status: **approved** (owner, 2026-12-10). Steps 1–2 done (uncommitted).

## Why

Today every capability lives inside one binary, `mc-worker`: memory, traffic, CPU, Bluetooth, the session guard and
the system primitives. Two problems follow from that:
- any change reinstalls the whole worker;
- a heavy or crashing part (a process scan, `nettop`) shares a process with the guard that keeps the Mac safe.

The owner's direction: new things are not written into the worker itself. Each becomes a **plugin**, its own small
process, which the worker starts, configures, watches and stops.

## Who owns what (one direction stays)

```
server  →  worker (supervisor)  →  plugin  →  macOS
        ←                       ←          (reports and events come back)
```

**Server**
- Owns logic and settings, as before.
- Says which plugins run and with what config (`plugin.config`).
- Never talks to a plugin directly.

**Worker**
- Supervises the plugins:
  - starts and stops them;
  - forwards config to a plugin and its reports and events back;
  - restarts a crashed plugin with backoff;
  - reports plugin status (`plugin.status`: running, stopped, crashed, version).
- Decides nothing about content.
- Keeps the one-shot primitives (lock, display off, volume, mute, brightness, sleep now) and the TCC responsibility
  trampoline.

**Plugin**
- One capability: it measures or guards and reports facts.
- A plain executable inside `MaControlWorker.app/Contents/MacOS/plugins/mc-<id>`, so its macOS grants are the
  worker's (same bundle, same responsible process).
- Speaks JSON lines over stdin / stdout with the worker, in the same envelope as worker ↔ server.

## Plugin manifest

Every plugin answers `hello` with:

```ts
interface PluginHello {
  id: string;                 // 'memory', 'guard', 'traffic', 'cpu', 'bluetooth'
  version: string;
  protocol: number;           // plugin ↔ worker protocol version
  lifetime: 'worker' | 'detached';   // dies with the worker, or survives it
}
```

- **`worker` lifetime.** When stdin closes (the worker is gone), the plugin exits. Memory, traffic, CPU and
  Bluetooth are like this.
- **`detached` lifetime.** The plugin keeps running without a worker and waits to be adopted. The guard is like this.

## Detached plugins and the reinstall (the guard)

The guard plugin holds the last snapshot and keeps guarding while nobody is connected. Its handover:
1. The new worker (after a reinstall) finds the running guard by its pid file and connects to it over a local socket
   (`plugins/guard.sock`).
2. It reads the guard's state: session, snapshot, version.
3. Same version → it adopts the running guard.
4. Newer version → it starts the new guard, which takes the snapshot and the duties, confirms, and only then is the
   old one told to exit.

Sleep blocking is `pmset disablesleep`, a system setting, so a handover has no gap.

This extends today's `WorkerHandover` (pid file, our binary only). The emergency stop (`macontrol stop`) reaches the
guard too: through the worker, or straight from the pid file when there is no worker.

## Config and on / off

- The server sends `plugin.config { id, enabled, config }`, for example memory `{ fastMs, fullMs, watch[] }`. The
  worker starts, stops or forwards accordingly.
- A plugin validates its config and answers `plugin.error` on a bad one. Defaults live in the plugin, so it runs
  before the first config arrives.
- Plugin settings are module settings on the server, as now. Nothing is configured on the client.

## Build and versions

- Each plugin is its own `swiftc` target in `apps/worker/Plugins/<Id>/`. A small shared folder
  (`apps/worker/PluginKit/`: JSON lines, log, hello) is compiled into each.
- `scripts/build-worker.sh` builds the worker and the plugins into one bundle.
- A plugin version lives in its manifest; `plugin.status` shows it on the server's «Воркер» page.
- A later step may update one plugin without reinstalling the worker. Not in the first step.

## Order of work

1. **Supervisor and plugin protocol** in the worker, plus `PluginKit`, plus the first plugin: **memory**, with the
   adaptive plan (fast and full measures, attention mode decided by the server, a watch list, a top-5 snapshot on a
   spike).
2. **Guard plugin** (`detached`) with adoption and handover. The session guard moves out of the worker.
3. Traffic, CPU and Bluetooth become plugins (`worker` lifetime).
4. The worker is left as supervisor, primitives and trampoline.

## Owner's direction, 2026-12-10 (evening): decided

### Guard: returns the system to its defaults after any change (up / down, like migrations)
- The guard brings the Mac back to its defaults after **any** change, not only sleep. It runs all the time.
- **Modules declare their changes in their manifest**, the way a module adds its Telegram commands. Each change is a
  pair like a TypeORM migration:
  ```ts
  interface GuardChange {
    key: string;          // 'awake.sleep', 'awake.focus', 'awake.lid', 'sleeper.shortcut' — dot path, module first
    title: string;        // for the guard page and events
    up: GuardCommand[];   // what the change does
    down: GuardCommand[]; // how to return to the default
    timeout?: string;     // key of the module setting with this change's own time («час без сну»), else guard.timeout
  }
  type GuardCommand = { run: GuardPrimitive; args?: string[] }; // never a shell string
  ```
- The server collects every module's `GuardChange`s and sends them to the guard in the snapshot; the guard keeps its
  copy and works with no server.
- **The guard runs both sides.** A module asks «apply `awake.sleep`» → the guard runs `up`, holds a lease on it, and
  runs `down` when the lease ends: no ping for the timeout, `until` passed, the module releases it, or emergency stop.
  Then it records the event and keeps it for the server. Since every change goes through the guard, none can be made
  without its way back.
- **Commands are primitives, not shell.** `GuardPrimitive` is a fixed list the guard implements (`pmset.disablesleep`,
  `pmset.set`, `focus.set`, `shortcut.run`, …) with checked arguments; the privileged ones are the commands the
  sudoers rules already allow. A manifest can combine them but never pass code, so a bad snapshot cannot run
  anything new. A new kind of change needs a new primitive in the guard first.
- One-shot user actions (volume, brightness, lock, display off now, sleep now) are not changes.
- Timeouts: the guard's own `guard.timeout` (default 10 minutes, 5–60) is the default; a change may point to its
  module's own setting instead. The guard page (leases, last ping, declared changes, the setting) comes after a
  mockup.

### Awake and Sleeper as plugins
- Each keeps its session logic (timer, battery and heat thresholds, when to start and end) and makes system changes
  only by asking the guard to apply its declared changes. `worker` lifetime: they may die with the worker, because the guard holds the lease.
- The guard keeps only the safety net (leases, restore, emergency stop), no session logic.

### Grants live in the plugin that uses them
- A plugin that needs a macOS grant is its own small bundle and owns that grant, because a grant covers only the
  process that uses it:
  - **Wi-Fi** plugin, bundle «MaControl Wi-Fi» (`dev.vitalii.macontrol.wifi(.dev)`): Location grant.
  - **Bluetooth** plugin, bundle «MaControl Bluetooth» (`dev.vitalii.macontrol.bluetooth(.dev)`): Bluetooth grant.
- These two are plain transports: a standard set of commands and nothing about how they are used.
  - Wi-Fi: `wifi.current` (name, signal, channel), `wifi.scan`, `wifi.interface`.
  - Bluetooth: `bluetooth.scan { seconds }` (devices with signal), `bluetooth.device { id }`, later connect / read /
    write when a module needs them.
  - They read and pass on; they keep no state about a feature. «Поруч», trust by distance, network rules — all of that
    is the server's logic over these commands. A new use never changes the bundle (so its grant stays); only a new
    kind of command does.
- Each bundle has its own responsibility trampoline and its own «Надати…» request, passed through the worker.
- Shared privileged rights (sleep, `pmset`, the sudoers scripts) belong to the worker bundle and are shared with the
  plugins through it: the plugins ask the worker, they do not hold their own.
- A plugin bundle is rebuilt only when its own sources change: the build keeps the previous signed bundle when the
  source hash is the same. With ad-hoc signing a grant is bound to the binary's hash, so rebuilding the worker or
  another plugin never asks again. Moving to the new bundle ids asks for each grant once (accepted on dev).

- Session plugins report a failure of their own request to the server as a `notice`: `sleepBlock` with `ok: false`
  for Awake, `sleeperArm` with `ok: false` for Sleeper (the timer lease was not taken). The server closes that session
  on the notice. A respawned plugin releases leases of its own keys that belong to no current plan.

- **Reconcile after any restart (owner rule, 2026-12-10).** After a restart of the server, the guard, the worker or a
  plugin, and after the Mac wakes, the guard checks both the real system state and the server's state and brings
  them in line:
  - Guard start, worker / plugin respawn and wake: each lease whose effect is readable is compared with the system.
    A lease whose effect is missing is re-applied (still valid) or closed with an event (`failed`, reason
    `reconcile`). A system value changed from its default with no lease over it is put back **only** if the guard's own
    durable record (`applied` in the lease cache) shows the guard changed it; a value the user changed by hand is
    never touched. Every correction is an event (`reapplied` / `restored`, reason `reconcile`) the server logs once.
  - Readable today: sleep block (`pmset`) and output volume. Not readable (so not reconciled): shortcut effects
    (focus «Сон», session shortcuts), `display.off`, `screen.lock`, the scheduled sleep.
  - Guard hello: the server sends the snapshot and its sessions (`plugin.config`); the guard answers with its leases
    and the system reading (`guard.state.system`). A session the server holds active with no lease is re-requested
    through a new plan, or ended with a notice if it has expired. A lease with no session is released (the sweep).

### New order
3. Guard leases + always on; Awake and Sleeper as plugins.
4. Wi-Fi and Bluetooth plugin bundles; check that their grants survive a worker rebuild.
5. Traffic and CPU as plugins. 6. The worker is left as supervisor, primitives and trampoline.

## Not sure

- Does Bluetooth scanning keep its TCC grant when it runs in a child process rather than the trampolined worker?
  It needs a check on step 3 before it moves.
- Updating one plugin without the app: later, if wanted.
