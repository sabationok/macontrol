# Security audit: macontrol (partial)

Read-only. No secrets read; only existence and mode of secret files.

## Findings

| Severity | Rule | Path:line | Fix |
|---|---|---|---|
| high | Stream helper (incident 2026-12-11) | apps/agent/src/mac-bridge/services/mac-app-channel.service.ts (`send`, `_accept`: `client.write`) | Return value ignored: no `writableLength` cap, no stall timeout. Same class as the NDJSON incident, on the Mac app socket. Use the same stream helper: cap, stall timeout, destroy on breach, one warn. |
| medium | Cap on line protocols | mac-app-channel.service.ts (`createInterface({input: client})`); mac-worker/mac-worker.service.ts (worker stdout `createInterface`) | No max line length. A peer or subprocess sending no newline grows memory. Replace with a reader that discards past a limit (Swift side `JSONLine.read` already does this). |
| medium | Cap on queues | mac-worker/mac-worker.service.ts (`child.stdin.write`) | No `writableLength` cap on the worker stdin. A stuck worker makes state patches pile up. Cap and drop or restart the worker on breach. |
| medium | Cap on line protocols (Swift) | apps/worker/main.swift:322 (`while let line = readLine()`) | `readLine()` has no limit, each line is queued to main with no cap. Use the same capped reader as `JSONLine.read`; bound pending main-queue work. |
| medium | Live NDJSON fix completeness | apps/agent/src/app-state/app-state.controller.ts (`GET api/ui/live`) | Unfixed at the time of reading. The fix must also cover: `res.on('error'/'close')` (now only `req.on('close')`), a cap on concurrent live streams per client and in total, and the 25s keepalive write going through the same helper. |
| medium | Timeouts / limits on listeners | apps/agent/src/main.ts | Listeners on 0.0.0.0 (https and plain http) set no `requestTimeout`, `headersTimeout`, `keepAliveTimeout`, `maxConnections`. Set them explicitly. Plain http on LAN: confirm intended. |
| medium | Debug journal caps | apps/agent/src/debug/services/debug-recorder.service.ts | `_queue` unbounded between 1s flushes; `_counts` reset every hourly cleanup so the 5000 per-session cap is not durable; `capPayload` stringifies the whole payload before capping. Cap the queue, keep the count in the DB, cap before stringify. |
| low | Debug redaction | debug/helpers/redact.ts | Redaction is by key only; secrets in values or URLs (bot tokens) and non-matching keys pass. Add value patterns; add a key-count cap in `redactValue`. |
| low | Rate limit | apps/agent/src/auth (local strategy) | No limit on bearer guessing from the LAN; every authenticated request does a SQLite SELECT plus UPDATE `lastSeenAt` (write amplification). Throttle failures per IP; write `lastSeenAt` at most once a minute. |
| low | Input validation | devices.controller.ts, mac.controller.ts, keepers.controller.ts | No global `ValidationPipe`; bodies checked by hand or loose types. Keepers and mac routes validate by hand (fine); public pairing routes use `{ code?: string }`. Add DTOs with whitelist. |
| low | Cap on Maps | devices/services/pairing.service.ts `_codeRequestsByClient` | Keys of idle clients never pruned. Prune on the TTL sweep. |
| low | Restart loop | mac-worker.service.ts `_retry` | Fixed 3s restart, no backoff; worker stderr logged as warn with no rate limit. Add backoff and a log throttle. |
| low | Event loop | web-auth password-hash (scryptSync) | Sync scrypt blocks the loop (~50-100 ms per attempt); bounded by failure lockout but password length has no cap. Cap length; use async scrypt. |
| low | File modes | ~/Library/Application Support/MaControl/plugins/guard-leases.json, guard.pid; worker-events.json, worker-guard.json | Mode 644. They hold lease/event data, no secrets seen; set 600 for consistency. |

## Checked and clean

- Fetch sites in agent/src (web-store `_post`, web-ui-addresses, envify fetch) all have timeouts; envify retries are capped with backoff.
- Unix socket `server.sock` and Swift `guard.sock` are mode 600 (guard.sock: chmod 600 and listen backlog 8). Swift guard socket reader (`JSONLine.read`) caps line length and discards the oversized tail; the guard writer has `SO_SNDTIMEO` 2s.
- Secret files: agent.env, secrets.env, telegram.env, telegram-topics.env, sparkle_ed25519.key are 600; `tls`, `cache` are 700. Contents not read.
- CORS is an explicit origin list. Agent token compare uses `timingSafeEqual`. Pairing: code request rate limit (5/10 min, 3 pending), claim failure limit (20/10 min), high-entropy QR code.
- Keepers: per-request token with constant-time compare, text length caps, id validation; `/api/ui/events` validates the shape and caps the draft to 64 values.
- Debug journal: payload cap 32 KB, 5000 records per session, live buffer 100, 7-day retention, auth and devices routes not recorded, live stream excluded from the interceptor.
- Web: only `dangerouslySetInnerHTML` is for three fixed boot scripts in layout.tsx (no server text); `NEXT_PUBLIC_*` carry only stage and build target; external link has `rel="noopener noreferrer"`; live stream reconnect uses backoff 1s to 15s capped (use-live-state.ts); login routes add a fail delay.
- `_pending` map of worker requests is bounded by timeouts and cleared on exit; guard heartbeat interval cleared on shutdown.

## Not checked

- Remaining agent modules read only by grep: relay, webhooks, telegram groups/pins queues (`_queues` Maps), traffic and memory stat Maps (`_appStats`, `_groupStats`, `_rowTrends` cache keys: growth depends on key cardinality), tailscale, tls, owner-proof grants, stats hot buffer.
- Rx subscriptions and `setInterval` in listeners were listed (about 60 fields) but not reviewed one by one; the last grep for non-field subscribes failed (zsh glob) and was not re-run.
- apps/mac (socket client reconnect, decoder tolerance), apps/helper, mc-guard internals, sudoers rules (no sudoers file found by grep in tracked sources), apps/web proxy route `/api/server/*` token handling, store-reader routes.

## Proposed skill additions

1. Rule (swift.md and nestjs.md): "A child process stdin/stdout and a local unix socket are line protocols too: reader with max line length (discard to the next newline), writer with a `writableLength` cap and a stall timeout. `createInterface` and `readLine()` have no limit."
2. Incident-style entry: "2026-12-11 audit of macontrol: after the NDJSON fix, the same unchecked `write()` was found on the Mac app socket and the worker stdin, plus `readLine()` in the Swift worker. The stream rule must name every writer to a socket or pipe, not only `res.write`."
3. Checklist item (nestjs.md): "http.Server timeouts and `maxConnections` set explicitly on every listener bound beyond loopback."

## Plan (main session)
- One mechanism, not per-place fixes: a bounded writer for every outgoing stream (HTTP response, Unix socket, child
  stdin) with byte cap + stall timeout + close, and a bounded line reader (max line length) for every incoming line
  protocol (worker stdout, app socket; Swift side `readLine` in the worker). `openLiveStream` becomes one user of it.
- Then: server timeouts and connection caps in `main.ts`; cap on concurrent live streams; debug recorder queue cap.
- Low items after that.
- Status: чекає Codex, після 20:15 (new mechanism over server + Swift worker). The live NDJSON fix is already in.
