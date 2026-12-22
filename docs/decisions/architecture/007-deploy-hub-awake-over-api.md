---
id: 7
title: "Deploy Hub asks MaControl over the API to keep the Mac awake"
status: active
category: architecture
tags: [integrations, sessions]
modules: [server]
date: 2026-12-22
relates: []
code: not-built
skill: pending
---

## Рішення

While the Deploy Hub runner needs the Mac awake (a deploy, a build), it asks MaControl over the API to start or end an Awake session; it does not hold sleep itself for now. Later Deploy Hub may hold it on its own; then this changes. MaControl stays the owner of sessions, the guard and the history.

## Чому

Owner, 2026-12-22: «deploy hub або сам триматиме згодом. але поки може по api до маконтрол просити а у нас вже це має бути».

## Зараз у коді

Not built for another service. A session starts only by a UI action from a principal `agent` (the app's own token) or `web` (a paired device with a session). There is no principal for a machine client (a service key with a scope), so Deploy Hub has no proper way in; handing it the agent token is not one. Needed: a service principal (key per caller, scope `awake`), a small route to start / end a session with a reason and a caller name, the caller shown in the session card and history.

## Підводні камені і факапи

none recorded

## Історія змін

- 2026-12-22: recorded.
