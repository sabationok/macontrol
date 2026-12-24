---
id: 6
title: "Android shell: fingerprint instead of a password"
status: active
category: android
tags: [android, auth, biometric, owner-proof]
modules: [android, server]
date: 2026-12-22
relates: [5]
code: not-built
skill: pending
---

## Рішення

The Android shell asks for no password. It locks with the fingerprint (`BiometricPrompt`, device PIN as fallback) on launch and after a set time away, drawn like HRunner's Mac lock screen. Where the web asks for the owner password before a critical action, the shell signs the server's challenge with a Keystore key that needs the fingerprint for every use; the server accepts that device-key proof from a paired mobile device. Reach is the same as the web (every connection type it has).

Уточнено 2026-12-22: свій пароль із літер або PIN аппки (вибір перед першим входом) плюс відбиток, якщо дозволено; стан і налаштування аппки йдуть через брідж як SDUI і веб малює їх секцією «Аппка» в сайдбарі.

## Чому

Owner, 2026-12-22: «там все те саме. не треба паролю бо є тач ід. як це показувати можеш глянути у hrunner».

## Зараз у коді

Nothing built. The server's owner proof knows only the password kind.

## Підводні камені і факапи

none recorded

## Історія змін
