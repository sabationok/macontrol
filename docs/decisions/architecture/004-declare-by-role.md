---
id: 4
title: "Modules declare by role through the discovery index"
status: active
category: architecture
tags: [declarations, discovery]
modules: [modules, server]
date: 2026-12-22
relates: []
code: partial
skill: pending
---

## Рішення

A module declares itself by role on the class that owns each thing: `@UiModule` on its view (`UiModuleView` with `pages`, `live`, `view`), `@Settings`, `@Permissions`, `@Messaging`, `@GuardChanges`, `@Proxies` on its service, `@Status` and `@DataSource` on methods. One discovery index reads them; serving modules (Telegram, permissions, menu, stats) build from it. No module registers itself into another.

## Чому

Owner, 2026-12-10 and again 2026-12-21: a module owns its own branch and nothing else; manifests as hand-written classes were rejected.

## Зараз у коді

Every module declares by role (D2 done); the hand list is gone. The temporary adapter `ModuleDeclarationsService` still builds `ModuleManifest`s for the readers; it goes with D4. `status()` sits on the view with a TODO where a module has no service.

## Підводні камені і факапи

none recorded

## Історія змін

- 2026-12-22 — created
- 2026-12-22 — all modules moved, hand list removed
