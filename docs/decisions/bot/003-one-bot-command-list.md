---
id: 3
title: "One list of bot commands for menu, handlers, /start and settings"
status: active
category: bot
tags: [commands, navigation, settings]
modules: [telegram]
date: 2026-12-22
relates:
  - { to: 2, type: depends-on }
code: partial
skill: pending
---

## Рішення

One reader of the module registry gives the bot command list (module, name, label, places), in the one module order. The Telegram command menu, the command handlers, `/start` and the settings page «Команди» all render that list; none reads the `@Bot` namespaces on its own.

## Чому

Owner, 2026-12-22: commands in Telegram did not match the list on the settings page. Three readers disagreed.

## Зараз у коді

Built: `BotCommandsService` in `apps/agent/src/telegram/services/bot-commands`. Until every module declares commands in `messaging.commands` (D8), the reader falls back to `@Bot` command.

## Підводні камені і факапи

none recorded

## Історія змін

- 2026-12-22 — created
- 2026-12-22 — one reader built; menu, /start and settings render it
