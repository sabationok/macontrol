# Server watchdog spec

Owner, 2026-12-11, after the server hung (live stream without backpressure, 1.5 GB, app and Telegram dead): a
separate safeguard process watches the server and restarts it when it hangs or grows; the app may do it too if cheap.

## Today
- The app starts the server when none runs; with the app closed nobody restarts a dead or hung server.
- `mc-guard` is detached, survives the server, owns leases and restores system changes; it does not watch the server.
- A hung event loop cannot heal itself: everything inside the server stops with it.

## Proposal (recommended)
**`mc-guard` owns server liveness**, the app only shows it.
- Server exposes `GET /api/health` on loopback (no token, no data): `{ rev, uptime, rss, eventLoopLagMs,
  liveStreams, liveBufferedBytes, eventsPerMin }`, and keeps answering the socket ping.
- Guard every 10 s: health with a 3 s timeout + the server pid's RSS from the OS (works even when the server hangs).
  Thresholds come in the server's snapshot (defaults: 3 missed checks in a row, RSS > 1 GB for 30 s, lag > 5 s for
  30 s, events/min over a cap).
- On breach: log the reason and the last health to `guard.log`, SIGTERM, SIGKILL after 5 s, start the server again
  from the path in `server.json`; back off (1, 2, 5 min) and stop after 5 restarts in 30 min with a Mac notification.
  Leases keep running meanwhile (guard already owns them), so no session drops.
- After restart the server gets `restartedBy: guard, reason` and sends one Telegram notice.
- App: when its socket ping fails it shows «Сервер перезапускається» and waits; it never kills the server itself, so
  there is one owner of the restart.
- Server side, cheap and first: the stream backpressure fix (done now) and caps per `app-security`.

## Rejected
- **App as the watchdog**: dead when the app is closed — exactly when the server must live alone.
- **launchd KeepAlive**: restarts only on exit, not on a hang; and a second supervisor next to the guard.
- **Watchdog thread inside the server**: can exit on loop lag, but nothing restarts it; useful only as an extra.

## Status
Decided (owner, 19:49): the guard owns restart. чекає Codex, після 20:15 (new mechanism in
Swift + server).

## The app during a hang (owner, 19:49)

### Why the banner said «Сервер активний»
`ServerConnection.connected` is the socket link state (`link.onState`). A hung server keeps its Unix socket open
(the kernel holds it), so the link stayed «up» while nothing answered. There is no heartbeat on the app socket: the
HTTP live stream has `clock` every 25 s, the socket channel has none.

Fix (mechanism, owner 19:57): two interceptors on the client's transport, the same idea as the web preview
interceptor; one chain on web and on Mac.
- **Normal interceptor** (always on): passes every call to the server and times it. A call with no answer in
  5 s, or no line at all from the server for 25 s (a `{type:'clock'}` heartbeat every 10 s on the app socket; the
  HTTP live stream already has one), flips the client's own link state to `unresponsive`. The banner reads that
  state: «Сервер активний» / «Сервер не відповідає» (orange, «Гард перезапустить») / «Сервер недоступний» (red).
  The Dock menu line uses the same state.
- **Unresponsive interceptor** (on only while the link state is `unresponsive`): takes every action (a switch, a
  filter, a sort, a button) before it is sent and answers at once with a toast «Сервер не відповідає — дію не
  виконано»; nothing is queued or replayed later. The control returns to its state from the store (no `pending`
  left hanging). Values are **not** greyed and nothing is disabled: the page stays as it was.
- The first line from the server (any answer or the heartbeat) flips the state back and takes the unresponsive
  interceptor out; the client then asks `state.full` and the open page with `ifRev` as on a reconnect.
- The link state is client view state about the transport, not server data, so the client owns it; it never feeds
  a rule on the server.

### Why no pages were shown
The app's page cache is memory only (`pages`, 24 pages, `ServerConnection.swift`); after a relaunch it is empty, and
a page never opened since launch has nothing to show. The `sdui` skill asks for a disk cache for a cold start.

Fix: a disk cache of page layouts and the shell in `~/Library/Caches/<app bundle id>/ui/` (one file per page,
`{ row, rev, fetchedAt }`, max age 24 h, cap 64 pages). On open: draw from memory or disk at once, marked
«збережена копія» while the server does not answer; revalidate with `ifRev` as today. The last full state is kept with the same max age
and drawn as is (not greyed); actions on it hit the unresponsive interceptor.

Status: чекає Codex, після 20:15 (contract + server + Swift); the Swift part needs the owner's yes for the app build.
