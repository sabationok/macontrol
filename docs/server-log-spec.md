# Server log: kept across restarts, no secrets

Owner, 2026-12-12: «веди цей журнал так, щоб не логувати секрети; можна рефи на них чи маскування».

## What was wrong

- The server log is `~/.config/awake/agent.log`, next to the secrets, so nobody may read it.
- The Mac app truncates it on every start (`apps/mac/Sources/Core/ServerLauncher.swift` `launchIfNeeded`:
  `FileManager.createFile(atPath:contents: nil)` empties an existing file). On 2026-12-12 the server died twice
  (00:00 and 00:04, during a swap spike, no new build) and the log of the dead run was gone.
- Nothing records why the server ended (signal, exit code, an uncaught error, memory at that moment).
- Text is written as is, with colour codes; a secret that reaches a log line is written in clear.

## Rule

- The server owns its log, like the worker owns `worker.log`: `~/Library/Logs/MaControl/server.log`
  (`MACONTROL_LOG_DIR` changes the folder; preview: `.../MaControl/preview/server.log`). Appended, never truncated;
  rotated by size (5 MB, keep `server.1.log`…`server.3.log`). Plain text, no ANSI colours in the file.
- One redactor in the logger, before any write (file and stderr):
  - every value of a known secret is replaced by a ref `‹secret:NAME›`: the keys loaded from `agent.env`
    (`MACONTROL_AGENT_TOKEN`, bot token, Upstash, webhooxy, Envify, …: every key whose name matches
    `TOKEN|SECRET|KEY|PASSWORD|PASS|AUTH|COOKIE|SIGN`), and the app secrets the server reads from its secret files.
    Values shorter than 8 characters are not registered (too many false hits). A module that obtains a new secret at
    runtime registers it (`registerSecret(name, value)`).
  - patterns as a safety net: `Bearer <x>` → `Bearer ‹masked›`, Telegram bot token `\d{6,}:[\w-]{30,}` →
    `‹masked:telegram›`, `?token=` / `key=` query values, JSON fields named like the list above → `‹masked›`.
  - Error stacks go through the same redactor.
- The server writes its own end: `process.on('exit' | 'SIGTERM' | 'SIGINT' | 'uncaughtException' |
  'unhandledRejection')` → one line with the reason, uptime, RSS and heap, then flush. A `SIGKILL` (macOS kills under
  memory pressure) cannot be caught: the app writes it (below).
- A heartbeat line every 5 minutes with RSS, heap and the swap reading the server already has, so a death shows what
  came before it.

## Pieces (Codex, one at a time)

1. Server: logger to the file with rotation, redactor with secret refs and patterns, exit / signal lines, heartbeat;
   a test that a registered secret and each pattern never reach the file.
2. Mac app (build needs the owner's yes): `ServerLauncher` appends to `~/Library/Logs/MaControl/server.log` instead of
   truncating `agent.log`, and a `terminationHandler` writes «server ended: signal N / code N» (SIGKILL included).
3. Clean-up: `agent.log` in `~/.config/awake` is no longer written; mention moved in CLAUDE.md and docs.
