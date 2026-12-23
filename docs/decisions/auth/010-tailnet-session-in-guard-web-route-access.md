---
id: 10
title: "Tailnet session is opened by the auth guard; the web has one route table with access kinds"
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
2. **Web.** One route table names each page's access: `private` (needs a session), `guest` (login, pairing: only
   without a session; with one → home), `public` (no check). One guard over all pages asks the server once
   (`GET /api/web-auth/session`) and routes by the table: private without a session → the server's `next`; guest with
   a session → `next` or home. Pages decide nothing about access themselves.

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
