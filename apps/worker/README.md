# @macontrol/worker — MaControl Worker

Pure Swift subprocess of the MaControl server (`apps/agent`). The only part of MaControl that calls macOS.
It decides nothing: the server sends orders and the guard snapshot; the worker runs primitives and reports state.

- **Bundle:** `MaControlWorker.app` («MaControl Worker», LSUIElement), binary `Contents/MacOS/mc-worker`. It ships
  inside the server bundle (`MaControl.app/Contents/Library/Helpers/`). The server starts it, watches it and restarts
  it 3 s after it exits.
- **Protocol:** JSON lines over stdin / stdout, `packages/contracts/src/worker.ts`.
- **Session guard** (`Guard/`): holds the cached Awake / Sleeper snapshot (`worker-guard.json`) and ends sessions on
  its own when the server is gone. Events wait in `worker-events.json` until the server acks them (`guardAck`) or
  they are resent in `hello.pending`.
- **Hand-over:** SIGTERM means "exit and keep sleep as it is, the new worker takes over" (`Guard/WorkerHandover.swift`).
- **Emergency stop** (`Cli/`): `macontrol stop | status | help` (link from `scripts/install-cli.sh`). Sends SIGUSR1
  to the running worker, which ends Awake / Sleeper, restores sleep, clears the snapshot and exits with a
  `guardEvent` whose reason is `emergencyStop`. With no worker running, the command does the same from the cache.
- **Log:** `~/Library/Logs/MaControl/worker.log` (rotated at 1 MB; `MACONTROL_WORKER_LOG` overrides).
- **Grants:** the worker holds the Bluetooth and Location grants (bundle id `dev.vitalii.macontrol.dev` on dev). On
  dev builds, signed ad-hoc, a reinstall may drop them; that is accepted.

## Build

```bash
pnpm --filter @macontrol/worker build
```

The version is `version` in `package.json`; `workerVersion` in `main.swift` must match (the build script checks).
A new Swift file is added to the file list in `scripts/build-worker.sh`.
