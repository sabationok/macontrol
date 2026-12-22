---
id: 5
title: "Android dashboard is a server page drawn by the web"
status: active
category: android
tags: [android, dashboard, screensaver, widgets]
modules: [web, server, android]
date: 2026-12-22
relates: [4]
code: not-built
skill: pending
---

## Рішення

The dashboard (which is also the screensaver) is a server page with widget nodes, drawn by the Web UI inside the Android shell. The same page then shows on the web and in the Mac app. The shell's screensaver mode only opens that page full screen and keeps the screen on. A native widget grid comes only if the web page is not smooth enough on the device.

Its own layout (owner, 2026-12-22): no navigation at all, only the widgets full screen, like the screensaver; offered only when the Android shell's bridge is present.

## Чому

Owner, 2026-12-22, answering the open question in `docs/android-shell-spec.md`: «Веб-сторінка». One renderer, ready sooner, the same on every client. This replaces the 2026-12-16 decision of a native grid inside the app (`docs/research/android-dashboard.md`).

## Зараз у коді

Nothing built: no shell, no dashboard page.

## Підводні камені і факапи

none recorded

## Історія змін
