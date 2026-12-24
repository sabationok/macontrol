---
id: 8
title: "Awake pauses what plays when the lid closes"
status: active
category: architecture
tags: [sessions, media]
modules: [server, worker]
date: 2026-12-22
relates: []
code: built
skill: pending
---

## Рішення

During an Awake session the Mac does not sleep, so closing the lid no longer stops sound or video by itself. The worker already catches the lid closing (it locks the screen); now it also sends the system «pause» command to whatever plays (MediaRemote, the same path as the media keys and Control Centre). A switch «Пауза при закритті кришки» in the Awake settings, on by default, per power source like the lock. Nothing resumes on open: the owner presses play.

## Чому

Owner, 2026-12-22: «ти так і не зробив, що коли закривається кришка, все, що відтворюється, ставиться на паузу … під час сесії, коли ми перехоплюємо відкриття-закриття, сон». Reference: Vorssaint reads Now Playing through MediaRemote (via perl on macOS 15.4+, since reading is gated) and sends commands to the player directly.

## Зараз у коді

Guard primitive `media.pause` (worker `System/MediaService.swift`, `MRMediaRemoteSendCommand(kMRPause)`), guard change `awake.lid.pause`, setting `awake.settings.pause.lidClose`, plan field `pauseOnLidClose`. Spec: `docs/lid-close-spec.md`.

## Підводні камені і факапи

- A media key (play / pause) toggles and would start Music when nothing plays; the MediaRemote pause command does neither.
- Reading Now Playing is gated since macOS 15.4; sending a command is not, so no perl adapter is needed for a pause.

## Історія змін

- 2026-12-22: recorded and built.
