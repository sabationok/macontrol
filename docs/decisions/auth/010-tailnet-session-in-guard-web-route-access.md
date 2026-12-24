---
id: 10
title: "Tailnet session is opened by the auth guard; the web guards access per zone"
status: active
category: auth
tags: [auth, tailscale, routing, web]
modules: [server, web]
date: 2026-12-23
relates: [9]
code: built
skill: route-access; auth-identity#9
---

## Рішення

1. **Server.** Through Tailscale there is no sign-in step at all. On any request of the tailnet owner without a live
   session, the auth guard itself opens it: a device (`via: tailnet`) when the browser has none, then a session, both
   cookies set on that same response. The request goes on as `web`. `POST /api/devices/tailnet/enter` and the
   pairing page's call to it go away. «Нові пристрої: Заборонено» on the Tailscale entry still blocks a new device;
   then the client gets the usual `next` step.
2. **Web.** Access is by zone, not by a path table (owner, 2026-12-24, replaces the table of 2026-12-23). A zone is a
   route group with one guard in its layout that renders its pages or not: `(guest)` (login, pairing) → `GuestGuard`
   asks the server once (`GET /api/web-auth/session`), with a session it goes to `next` or home; the dashboard is
   guarded by `SessionGate`; public pages (redirects, connect, store) sit outside the groups. Pages decide nothing
   about access themselves.

## Чому

Owner, 2026-12-23: «Не треба пароля на тейлскейл значить що ти логіниш автоматично і створюєш токени сесії»,
«Тоді вебка буде розуміти що юзер вже залогінений», «Тобто нам немає концепції паблік прайвет роутів… Ти це якось
костилями рішаєш». The tailnet phone landed on the password page after idle, and the login page showed even with a
live session, because each page decided access on its own.

## Зараз у коді

Being built.

## Підводні камені і факапи

- Idle logout or «Вийти» on Tailscale only ends the session; the next request opens a new one. That is the owner's
  model: Tailscale is the proof, there is nothing to sign in with.

## Історія змін

- 2026-12-23: recorded.
