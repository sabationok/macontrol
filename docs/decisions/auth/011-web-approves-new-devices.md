---
id: 11
title: "Web approves new devices; who may answer is an entry-point setting"
status: active
category: auth
tags: [auth, settings, owner-proof]
modules: [server, web]
date: 2026-12-24
relates: [9, 10]
code: built
skill: state-design#8
---

## Рішення

1. The Web UI is a full client of MaControl, like the web version of a messenger next to its app: a signed-in browser
   may show the QR for a new device and answer «Це ви?», not only the Mac.
2. Who may answer is the entry-point setting `devices.approve` («Хто дозволяє»): `off` (лише Mac), `control`
   (пристрої з «Керуванням», the default) or `signed-in` (усі, хто увійшов). The local entry (this Mac) is always
   `signed-in`. The server checks it on every read and answer; the first answer wins, from any client.
3. «Це ви?» is one global dialog over every private page of the web, not a page; the QR is the private page
   «Пристрої · Сполучити новий» with the link of the entry the browser came through.
4. A device approved from the web comes in **without «Керування»**: only the Mac asks Touch ID, so only the Mac (or
   its toggle on the device) grants control. A stolen web session can then let a device in, but not one that controls the Mac.
5. Such choices are never put to the owner as questions: they become a setting with a default, and the session picks
   where the setting lives.

## Чому

Owner, 2026-12-24: «Не питай мене такі дебільні питання, якщо ти можеш це додати в конфіг»; «Додаєш в конфіг і все.
Просто ти можеш задати, де задати конфіг»; «Наш веб це аналог тг веб тобто є аппка а є веб версія».

## Зараз у коді

Server: `PairingApprovalsService` and `api/devices/approvals` (read, answer, new code), state `webui.view.approvals.pending`
(scope local), the setting in `entry-login` with the «Нові пристрої» select, the page `web-ui.devices.pair`.
Web: `ApprovalsHost` in the live app shell, `DevicePairContent` as the client content of the pair page.

## Підводні камені і факапи

none recorded

## Історія змін

- 2026-12-24 — created
