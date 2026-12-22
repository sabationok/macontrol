---
id: 7
title: "Deploy Hub asks Keepers over the API to keep the Mac awake"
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

While the Deploy Hub runner needs the Mac awake (a deploy, a build), it asks MaControl over the API; it does not hold sleep itself for now. It asks through Keepers, as one more app that holds the Mac (owner, 2026-12-22: Keepers is where «who still wants to keep the Mac awake or sleep later» lives), not through a new Awake route. A rule or the owner allows, Deploy Hub releases. Later Deploy Hub may hold it on its own; then this changes. MaControl stays the owner of holds, the guard and the history.

## Чому

Owner, 2026-12-22: «deploy hub або сам триматиме згодом. але поки може по api до маконтрол просити а у нас вже це має бути»; then «так у нас же є keepers там мало бути хто хоче ще тримати сон чи заснути потім».

## Зараз у коді

Keepers takes requests (`POST /api/keepers/requests`), but an allowed hold is only recorded and does not hold the Mac; the route has no principal for a service (a key with a scope), and the app name comes from the body. Plan and open choice (how a hold holds): `docs/service-keys-spec.md`.

## Підводні камені і факапи

none recorded

## Історія змін

- 2026-12-22: recorded.
- 2026-12-22: through Keepers, not a new Awake route (owner).

## Update 2026-12-22 21:46 (owner)

A hold keeps the Mac awake with the lid closed, each holder on its own: holders are counted in `mc-guard` over the one
`disablesleep` flag (spec `docs/service-keys-spec.md` § 1). Power assertions are rejected: any app can take one itself.
