---
id: 1
title: "Button without a handler answers 404 and only warns at start"
status: active
category: sdui
tags: [actions, errors]
modules: [server]
date: 2026-12-22
relates: []
code: not-built
skill: pending
---

## Рішення

A page node or a bot screen may name an action that has no handler. A click on it answers 404, the server never fails. Once after the pages are built, every named action is looked up in the index of handlers; a missing one is a warning in the log. A handler with no button is fine (bot-only or terminal actions).

## Чому

Owner, 2026-12-22: a missing handler is a 404, caught as a warn, it must not bring the service down.

## Зараз у коді

Not built. Plan: `docs/todo.md` D2.

## Підводні камені і факапи

none recorded

## Історія змін

- 2026-12-22 — created
