# Platform sync log

One row per owner-visible change; a column per client. A client is built or released only when no row waits on it.
A row leaves once every column is done and installed.

| Change | Web UI | Mac app | Telegram bot |
|---|---|---|---|
| LAN: every browser request is signed by the paired device key, pages are read plain, the server config decides what is encrypted (2026-12-15) | done | no meaning: the app talks to the server over the local socket | no meaning: the bot goes through Telegram, not LAN |
