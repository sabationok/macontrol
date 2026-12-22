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

- A key per caller: `mcs_<id>.<secret>`; stored sha256 + first 8 chars, `name`, `scopes`, `callbackUrl?`, `callbackOrigins`, webhook secret, `createdAt`,
  `lastUsedAt`, `revokedAt`. Bearer on this Mac only (local, non-LAN path, like the agent token).
- Principal `{ kind: 'service', keyId, name, scopes }`; passes only routes that name it and carry its scope; else 403.
- The app is the key's name, never the body.
- Keys: `POST/GET/DELETE /api/service-keys` for the agent principal only, plus `pnpm service-key:create <name>
  <scopes>` that prints the key once. A page comes later, mockup first.
- Agreed deviation from `machines.md`: same-Mac callers send the key per request; no token exchange until a caller
  lives on another host.

## 3. One integration route, the answer as a webhook (owner, 2026-12-22 22:16)

Like payments: a request comes in, gets an immediate receipt, and the decision goes back later as a webhook. Nothing
waits on an open request for the owner's answer.

**In: one route for every kind of request**

- `POST /api/integrations/requests` `{ kind, holder, reason?, durationSeconds, callbackUrl? }` → `202 { requestId,
  kind, holder, status, until? }`.
- `durationSeconds`: 60..86400. How often a caller renews is the caller's own config, not ours (owner, 2026-12-22:
  not every minute; about every 15 minutes by default, set in the caller's config). A renewal asks for the next
  stretch, so a caller renewing every 15 min sends a little more than that (e.g. 20 min) to cover a late renewal.
- `kind` is a key from the module registry, not a route per module: Awake declares `awake.session`, Sleeper later
  `sleeper.session`. The integrations core knows no module; a module declares the kinds it takes in its manifest
  and handles them (skill `provider-registry`). Unknown kind → 400.
- `status` in the receipt: `allowed` (within the time already granted, or the rule is allow), `waiting` (asked of
  the owner), `denied`.
- The same `holder` again = the same session: it renews or extends it (a new end later than granted asks again).
- `DELETE /api/integrations/requests/:requestId` ends it (204). `GET /api/integrations/requests?kind=` lists this
  key's requests with their status, for a caller that lost a webhook.
- Auth: service key (§ 2), scope = the kind's module (`awake`). 401 / 403 / 400; never 503 for an answer still to come.

**Out: a webhook on every change**

- Events: `<kind>.allowed`, `<kind>.denied`, `<kind>.ended` (by the owner, a guard or `macontrol stop`),
  `<kind>.expired`. Body `{ eventId, event, requestId, holder, until?, reason?, at }`.
- Target: the callback URL registered with the caller's key (its connection), or `callbackUrl` from the request only
  when its origin is one the key allows (no free target: SSRF guard). No URL → no webhook; the caller polls `GET`.
- Signed like any webhook we send (skill `webhooks` § 7): per-key secret, timestamp, `eventId` for idempotency,
  retries with backoff, a failing mark after the cap, nothing secret in the body.
- An outbound webhook never decides anything: Awake already changed the session, the webhook only tells the caller.

## Open (settings, not owner questions)

- A renewal moves the end: «within the granted end» means within the end the rule or the owner granted, plus a
  per-app max hold (Awake setting, default 2 h). Past it → asked again.
- A closed lid on battery for service sessions: Awake setting per app, default «лише на зарядці».

## Not in this piece

- The key page (mockup first), callers on other hosts, the Deploy Hub side (its own session).
