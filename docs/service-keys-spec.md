# Other services keep the Mac awake through Keepers (2026-12-22)

Decision 007 (`docs/decisions/architecture/007-deploy-hub-awake-over-api.md`): Deploy Hub asks MaControl over the API
to keep the Mac awake. Owner, 2026-12-22: this is what Keepers is for («хто хоче ще тримати сон чи заснути потім»),
not a new Awake route. Deploy Hub is one more app in Keepers: it asks, a rule or the owner allows, it releases.
Global rules for the key: skill `auth-identity` § 8 and `references/machines.md`.

## What exists

- `POST /api/keepers/requests { app, title, reason, holdMinutes }` → a request with a token; `GET` / `DELETE
  /api/keepers/requests/:id` with `x-keeper-token`. Rules per app (allow / deny / ask), «Нові програми», max hold,
  Telegram question, «Програми» page, expiry.
- Gaps:
  1. **An allowed hold does not hold the Mac** (`TODO(worker)` in `keeper-requests.service.ts`): it is only recorded.
  2. **Who may call**: the route is open to the agent token and web sessions only; a service on the same Mac has
     neither, and `app` is taken from the body, so any caller can name itself «Deploy Hub».
  3. **Sleep later**: the Sleeper timer and the end of an Awake session ignore holders.

## 1. A hold holds: root cause and the fix

Root cause: the guard knows one owner per system change. Awake's change is `pmset disablesleep 1` up / `0` down; a
second lease on the same setting (a keeper) would be undone when the Awake session ends. There is no «several
holders» anywhere below Keepers.

- **A (proposed)**: each allowed hold is a macOS power assertion held by `mc-guard` (`PreventUserIdleSystemSleep`,
  named «MaControl: <app>»), one lease per hold with its `until`. macOS counts assertions itself, so holds never
  undo each other or the Awake session; a dead server leaves the guard's lease running to `until`; `macontrol stop`
  drops them. Keepers already reads assertions, so the hold shows like any other. Limit: it does not keep a closed
  lid awake on battery (that stays the Awake session's `disablesleep`). Cost: one guard primitive pair in Swift
  (assertion create / release by lease), the Keepers module declares the guard change, the server applies the lease
  on allow and releases it on end / expiry / revoke. Worker rebuild.
- **B**: `disablesleep` becomes a shared change with a holder count in the guard; Awake and Keepers both take it.
  Holds with the lid closed too. Cost: guard engine rework (shared keys, counted down), Awake moves onto it, more
  risk in the part that must never leave the Mac without sleep.

**Owner, 2026-12-22 21:46: each holder on its own, and it holds with the lid closed.** A power assertion is what any
app can take by itself, so it gives the owner nothing; MaControl's value is keeping a closed lid awake. So:

- macOS has one global `disablesleep` flag and counts nothing, so the count lives in `mc-guard`: the change
  `sleep.disabled` gets a set of holders, each its own lease with its own `until`. The flag goes up with the first
  holder and down only when the last one leaves or expires. An Awake session is just one more holder.
- Each holder is seen apart (who, why, until) on the «Програми» page and in `macontrol stop`, which drops all.
- The same guards as Awake apply to every holder: battery threshold, heat, the owner's «Заснути зараз». Whether a
  service may hold a closed lid on battery is a Keepers setting per app, default «лише на зарядці».
- Cost: guard engine (shared key with holders, counted down, cache of holders across restarts), Awake moves onto it,
  Keepers applies a lease on allow and releases it on end / expiry / revoke. Worker rebuild. The risky part is the
  guard that must never leave the Mac without sleep: tests for «last holder gone → flag down», expiry with the
  server dead, `macontrol stop`.

## 2. Service key

- A key per caller: `mcs_<id>.<secret>`; stored sha256 + first 8 chars, `name`, `scopes`, `createdAt`,
  `lastUsedAt`, `revokedAt`. Bearer on this Mac only (local, non-LAN path, like the agent token).
- Principal `{ kind: 'service', keyId, name, scopes }`; passes only routes that name it and carry its scope
  (`keepers`); else 403.
- On the Keepers route the app is the key's name, never the body: a service cannot speak for another app.
- Keys: `POST/GET/DELETE /api/service-keys` for the agent principal only, plus `pnpm service-key:create <name>
  <scopes>` that prints the key once for the caller's env (Deploy Hub: a runner env value). A page to list and
  revoke keys comes later, with a mockup first.
- Agreed deviation from `machines.md`: same-Mac callers send the key per request; no access / refresh exchange and no
  enrollment until a caller lives on another host.

## 3. Sleep later

- The Sleeper timer fires while a hold runs → a Keepers setting `keepers.settings.sleepWhileHeld`: «Чекати, поки
  відпустять» (default) | «Спати все одно». Waiting ends at the hold's `until`, so it is never endless.
- An Awake session ends while a hold runs → the Mac simply stays awake by the hold; nothing to decide.

## 4. Route for services (agreed with the Deploy Hub runner, 2026-12-22)

A service holds the Mac by a heartbeat, so the route is idempotent by holder instead of POST + token:

- `PUT /api/keepers/holds/:holder` `{ reason: 1..120 chars, ttlSeconds: 30..600 }` → `{ holder, status, until }`,
  `status` = `allowed` | `waiting` | `denied`, `until` in epoch ms (only when `allowed`). A repeat renews the hold.
  `waiting`: the Keepers rule for this app is «ask», the owner answers in Telegram or on the «Програми» page; the
  caller keeps renewing and is not held yet. `denied`: stop renewing until the rule changes.
- `DELETE /api/keepers/holds/:holder` → 204, also for an unknown holder.
- `GET /api/keepers/holds` → `{ holds: [{ holder, reason, status, until }] }`, only this key's holds.
- `holder`: `[a-z0-9_:-]{1,64}`, no dots, chosen by the caller (`deploy-hub:<host id>`). The app is the key's name.
- Auth: `Authorization: Bearer mcs_<id>.<secret>`, scope `keepers`. 401 bad key, 403 no scope, 400 bad body,
  503 the worker is unreachable. Responses use the agent's usual envelope `{ data, statusCode, message }`.
- The owner's own actions win: «Заснути зараз», the Sleeper rules (§ 3); a closed lid on battery holds only if the app's setting allows it (default: on the charger only).
- Expiry: a hold not renewed by `until` ends; the Deploy Hub runner renews every 60 s with `ttlSeconds` 180.
- Status: not built. Mechanism decided (§ 1, holders in the guard); waits for the owner's go to start.

## Not in this piece

- The key page (mockup first), enrollment, callers on other hosts.
- The Deploy Hub side: its own session (`~/projects/deploy-hub`).
