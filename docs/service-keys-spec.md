# Other services keep the Mac awake through Awake sessions (2026-12-22)

Decision 007 (`docs/decisions/architecture/007-deploy-hub-awake-over-api.md`), owner 2026-12-22 22:04. Global rules
for the key: skill `auth-identity` § 8 and `references/machines.md`.

## Who owns what

- **Awake** alone blocks and restores sleep. Sleep later is **Sleeper**. Each runs its own sessions.
- **Keepers** is a view: one list of who holds or delays sleep (Awake and Sleeper sessions with their origin, macOS
  assertions) and the log. It decides nothing and starts nothing. Its request route, rules and Telegram question move
  to Awake (rules per app) and the old `POST /api/keepers/requests` goes away with its callers moved.

## 1. Several Awake sessions

- A session has `origin`: `manual` (the owner, any client) or `service` (key name, e.g. «Deploy Hub runner») with its
  `holder` and `reason`. Several may run at once.
- The Mac stays awake until the **latest end** of all running sessions. The guard keeps one Awake change
  (`disablesleep`) with that end; a new end moves the lease. No change in the guard engine.
- A new request:
  - ends before or at the current latest end → joins at once, nothing asked;
  - ends later, or nothing runs → the app's rule (allow / ask / deny; new apps by «Нові програми»); «ask» goes to the
    owner (Telegram, page) and the request waits.
- A manual start while a longer session runs joins the same way; the UI shows the end that actually holds.
- Ending one session ends only it; sleep comes back when the last one ends. «Зупинити» on the Awake page stops all
  (the owner wins), a service session can be ended alone from the list.
- Guards as today for all sessions: battery threshold, heat, «Заснути зараз», `macontrol stop`. A closed lid holds like
  any Awake session.

## 2. Service key

- A key per caller: `mcs_<id>.<secret>`; stored sha256 + first 8 chars, `name`, `scopes`, `createdAt`,
  `lastUsedAt`, `revokedAt`. Bearer on this Mac only (local, non-LAN path, like the agent token).
- Principal `{ kind: 'service', keyId, name, scopes }`; passes only routes that name it and carry its scope; else 403.
- The app is the key's name, never the body.
- Keys: `POST/GET/DELETE /api/service-keys` for the agent principal only, plus `pnpm service-key:create <name>
  <scopes>` that prints the key once. A page comes later, mockup first.
- Agreed deviation from `machines.md`: same-Mac callers send the key per request; no token exchange until a caller
  lives on another host.

## 3. Route for services (sent to the Deploy Hub runner, 2026-12-22)

Idempotent by holder, for a heartbeat caller:

- `PUT /api/awake/sessions/:holder` `{ reason: 1..120 chars, ttlSeconds: 30..600 }` → `{ holder, status, until }`,
  `status` = `allowed` | `waiting` | `denied`, `until` epoch ms (when `allowed`). A repeat renews; a renewal within
  the granted end never asks again.
- `DELETE /api/awake/sessions/:holder` → 204, also for an unknown holder.
- `GET /api/awake/sessions` → `{ sessions: [{ holder, reason, status, until }] }`, this key's only.
- `holder`: `[a-z0-9_:-]{1,64}`. Scope `awake`. 401 bad key, 403 no scope, 400 bad body, 503 worker unreachable.
  Envelope `{ data, statusCode, message }`.
- Sleeper gets the same shape later (`/api/sleeper/…`, scope `sleeper`) when a caller needs it.

## Open (settings, not owner questions)

- A heartbeat that renews by `ttlSeconds` keeps moving its end: «within the granted end» means within the end the
  rule or the owner granted at the first ask, plus a per-app max hold (Awake setting, default 2 h). Past it → asked
  again.
- A closed lid on battery for service sessions: Awake setting per app, default «лише на зарядці».

## Not in this piece

- The key page (mockup first), callers on other hosts, the Deploy Hub side (its own session).
