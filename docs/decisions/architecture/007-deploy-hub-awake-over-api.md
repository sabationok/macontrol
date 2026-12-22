---
id: 7
title: "Deploy Hub asks Awake over the API for a session; Keepers is only the list"
status: active
category: architecture
tags: [integrations, sessions, auth]
modules: [server]
date: 2026-12-22
relates: []
code: not-built
skill: pending
---

## Рішення

While the Deploy Hub runner needs the Mac awake (a deploy, a build), it asks MaControl over the API for an **Awake
session**; it does not hold sleep itself for now. Owner, 2026-12-22 22:04:

- **Awake alone owns sleep blocking** and its restore. It runs **several sessions at once**; each records who started
  it: manual (the owner) or a service over the API (Deploy Hub, a webhook). The Mac stays awake until the latest
  session ends. Sleep later is the same with Sleeper.
- **Permission is asked only for more time than is already granted**: a request that ends before the current latest
  end just joins; one that ends later is asked (per-app rule allow / ask / deny, or the owner).
- **Keepers is only a view**: one list of who holds or delays sleep (Awake and Sleeper sessions, macOS assertions),
  plus the log. It decides nothing, holds nothing and starts no sessions.
- A session holds the closed lid like any Awake session; the usual battery, heat and «Заснути зараз» guards apply.
- Later Deploy Hub may hold it on its own; then this changes.

## Чому

Owner, 2026-12-22: «deploy hub або сам триматиме згодом. але поки може по api до маконтрол просити»; then, correcting
the first reading: «тільки модуль Awake відповідає за блокування сну … він може вести декілька сесій, і там вказано,
хто почав … треба питати дозвіл тільки, якщо просять сесію довшу, ніж вже є визначений час»; «Keepers … це просто
логи … чисто для списку сесій». A power assertion per holder was rejected: any app can take one itself.

## Зараз у коді

Not built. Awake has one session at a time. Keepers takes requests (`POST /api/keepers/requests`) with rules and a
Telegram question; an allowed request only gets recorded. That request/rule logic moves to Awake; Keepers keeps the
list. Plan: `docs/service-keys-spec.md`.

## Підводні камені і факапи

- First reading (same day) put holds into Keepers and counted holders in the guard; the owner corrected it.

## Історія змін

- 2026-12-22: recorded.
- 2026-12-22 21:46: holds keep a closed lid awake.
- 2026-12-22 22:04: Awake owns it with several sessions; Keepers is only a list (owner).
- 2026-12-22 22:16: one integration route for every request kind; the decision goes back as a signed webhook to the
  key's callback or the request's `callbackUrl`, nothing waits on the owner (owner, «як пейменти»).
