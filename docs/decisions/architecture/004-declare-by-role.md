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

Discovery index shim and the temporary adapter `ModuleDeclarationsService` (builds `ModuleManifest`s, removed after D4). Eight modules moved (D2 pieces 1–2); the rest still hand-listed in `HAND_LISTED_MODULES`.

## Підводні камені і факапи

none recorded

## Історія змін

- 2026-12-22 — created
