# Platform sync log

One row per owner-visible change; a column per client. A client is built or released only when no row waits on it.
A row leaves once every column is done and installed.

| Change | Web UI | Mac app | Telegram bot |
|---|---|---|---|
| LAN: encrypted channel and sign-in by signature, the password never travels (2026-12-15) | done | no meaning: the app talks to the server over the local socket | no meaning: the bot goes through Telegram, not LAN |
| LAN: pages and state are read plain, only actions and setting changes go encrypted (2026-12-15) | done | no meaning: the app talks to the server over the local socket | no meaning: the bot goes through Telegram, not LAN |
