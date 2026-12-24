# my-nestjs-kit shims (temporary)

Local copies of kit packages, imported only through the `@my-nestjs-kit/<pkg>` alias. Each file starts with
`// TEMP my-nestjs-kit shim — target: @my-nestjs-kit/<pkg>`. Delete a folder and its alias entry once the kit
ships the package in a version that works on Nest 11 (see the maintainer).

| Folder | Target package | Why a shim | Deviation |
|---|---|---|---|
| `discovery/` | `@my-nestjs-kit/discovery` | D1 discovery index pending kit support | Local prototype |
| `nodes/` | `@my-nestjs-kit/nodes` | npm `0.1.0-dev.*` peers Nest 10.4 and needs `@my-nestjs-kit/core` (needs `@nestjs/websockets`) | `nodes-host.ts` throws macontrol's `AppException` instead of the kit's `AppHttpException` |

`sqlite` — from npm `@my-nestjs-kit/sqlite`, no shim (the vendored copy `src/nest-kit/sqlite` was removed 2026-12-09).
