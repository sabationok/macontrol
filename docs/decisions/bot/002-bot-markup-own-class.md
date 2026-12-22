---
id: 2
title: "Bot markup stays its own class, a catch-up agent keeps it level with pages"
status: active
category: bot
tags: [bot-markup, catch-up]
modules: [telegram, modules]
date: 2026-12-22
relates: []
code: partial
skill: pending
---

## Рішення

Bot screens stay their own classes (`@Bot` with `@BotScreen`), apart from the module's pages (`UiModuleView`). A catch-up agent keeps them level: every page action has a bot button or is marked app-only, and every module with pages has a bot screen. Gaps show as warnings at start, by the check of decision 1.

## Чому

Owner, 2026-12-22: the bot markup may stay a separate class, but then a sub-agent must keep it up to date; Telegram navigation is poor now. Deriving the bot screen from the page was the other option.

## Зараз у коді

Bot classes exist for most modules; proximity, tailscale and guard have none. Catch-up agent not created yet.

## Підводні камені і факапи

none recorded

## Історія змін

- 2026-12-22 — created
