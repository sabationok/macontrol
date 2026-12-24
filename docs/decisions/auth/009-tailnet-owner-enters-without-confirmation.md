---
id: 9
title: "The tailnet owner enters the Web UI without any confirmation"
status: active
category: auth
tags: [auth, tailscale, pwa]
modules: [server, web]
date: 2026-12-22
relates: []
code: built
skill: auth-identity#9
---

## Рішення

Through Tailscale (`tailscale serve`, the owner's tailnet login checked by the server) a browser gets in at once: no QR, no «Це ви?» on the Mac, no Telegram confirmation, no password. The server makes a device (`via: tailnet`) and a session for any browser of the tailnet owner on `POST /api/devices/tailnet/enter`; a browser that already has its device just gets a new session. The device shows in «Пристрої» and can be revoked there. «Нові пристрої: Заборонено» on the Tailscale entry still blocks new ones. The Mac is told by the usual «Пристрій увійшов через Tailscale» notice.

## Чому

Owner, 2026-12-22: «А хіба по тейлскейл нам треба підтвердження? … Так роби без підтвердження через тейлскейл». Tailscale already proves it is the owner (auth-flow spec: Tailscale is a local path, nothing extra). The Telegram confirmation was broken and blocked the PWA on the phone.

## Зараз у коді

`TailscaleStrategy.entryStep` sends a browser without a session to the pairing page; `TailnetPairingPage` calls `tailnet/enter` first and falls back to the old pairing only when it is refused. `PairingService.tailnetOwnerDevice`.

## Підводні камені і факапи

- Logout on Tailscale leads to the login page; reopening the app enters again on its own. Logout there only ends the session.

## Історія змін

- 2026-12-22: recorded and built.
