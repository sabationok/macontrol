# @macontrol/worker — MaControl Worker

Pure Swift worker for the MaControl server (`apps/agent`). The worker runs one-shot macOS primitives, supervises
plugins, and relays state and events.

- **Bundle:** `MaControlWorker.app` («MaControl Worker», LSUIElement), binary `Contents/MacOS/mc-worker`. It ships
  inside the server bundle (`MaControl.app/Contents/Library/Helpers/`). The server starts it, watches it and restarts
  it 3 s after it exits.
- **Protocol:** JSON lines over stdin / stdout, `packages/contracts/src/worker.ts`.
- **Awake and Sleeper** (`Plugins/Awake/`, `Plugins/Sleeper/`): worker-lifetime plugins evaluate timers and thresholds.
  They request effects by key from the detached Guard using the module's declarations.
- **Guard** (`Plugins/Guard/`): runs a declared change's `up` and restores with `down` on release, deadline,
  heartbeat timeout, or emergency stop. The server pings every minute while leases are active. Declarations,
  leases and unacknowledged events are cached in `plugins/guard-leases.json` and work with the server offline.
  On reconnect the guard replays pending events from the cache over `plugins/guard.sock`.
- **Hand-over:** the new worker uses SIGTERM and `worker.pid` to replace the old worker. It adopts the detached
  guard at the same version. For an upgrade, the new guard starts and waits for the cache ownership lock while
  the old guard finishes its queued effects. The successor reads the cache with `pmset disablesleep` still set
  and confirms adoption before the old guard exits.
- **Emergency stop** (`Cli/`): `macontrol stop | status | help` (link from `scripts/install-cli.sh`). SIGUSR1
  reaches `mc-guard` through the worker or via `plugins/guard.pid`. The guard rolls back active leases and logs
  `emergencyStop`. If both processes are gone, the CLI starts `mc-guard --stop` to restore the cached changes.
- **Log:** `~/Library/Logs/MaControl/worker.log` (rotated at 1 MB; `MACONTROL_WORKER_LOG` overrides).
- **Grants:** the worker holds the Bluetooth and Location grants (bundle id `dev.vitalii.macontrol.dev` on dev). On
  dev builds, signed ad-hoc, a reinstall may drop them; that is accepted.

## Build

```bash
pnpm --filter @macontrol/worker build
```

The version is `version` in `package.json`; `workerVersion` in `main.swift` must match (the build script checks).
The build script compiles and signs `mc-worker`, `mc-memory`, `mc-guard`, `mc-awake`, and `mc-sleeper`. The guard version is in `PluginKit/GuardSocket.swift`.
