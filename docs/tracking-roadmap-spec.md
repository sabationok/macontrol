# Tracking roadmap after the Vorssaint comparison (2026-12-15)

Status (owner, 2026-12-15): a TODO list, not now. First we fix what we have (memory, navigation, the rest of the
existing UI); this list is taken up only after that, on the owner's word.

Vorssaint (open-source Mac menu-bar app, GPL-3.0, 2026) tracks the Mac far wider than we do. It has no remote
access, API, Telegram, durable history or several clients; those stay our ground. We use it as a reference of
behaviour only: no code, key tables or strings copied. Memory has its own plan in `docs/memory-spec.md`.

## Where they lead (what we lack)

Temperatures from the SMC (CPU, GPU, battery) · fan speed and fan control · power detail (watts in and out,
adapter, health, cycles, time left) · GPU load · CPU per core and core type · disk space, I/O, low-space alert · live
network speed · process list and kill · accessory batteries and USB devices · keep-awake automation conditions · a
large module catalog with an onboarding that lets the user pick features.

## Rules for us

- Each new metric is a module with its manifest (stats, notifications, permissions, pages); the worker reads, the
  server owns data and alerts, clients render.
- Cadence is set by the server: a slow base step always runs (programs keep running when nobody watches). The step
  gets shorter while a client has the module's page open or attention mode is on; attention can be pinned to one app
  (owner, 2026-12-17, replaces the 2026-12-15 «never by whether a client is looking»).
- Alerts go through one neutral alert engine on the server (metric, threshold, hold time on fresh reads, cooldown,
  channels Telegram / web / Mac).
- Every new page starts with a mockup; every owner-visible change gets a row in `docs/platform-sync.md`.

## Checklist from their source (owner, 2026-12-17)

The full feature list is taken from Vorssaint's source as a checklist only (`docs/references/vorssaint-features.md`):
behaviour, not code; every implementation, layout and name is ours. Idea from the owner, not decided yet: a feature
may first land as UI only (its section and rows, controls disabled with «Недоступно.»), and the function is built
later step by step, as done for the keyboard backlight in «Медіа» (`docs/media-spec.md`). First comes this spec and
the roadmap; the UI-first step waits for the owner's word per wave.

## Proposed order (updated 2026-12-17 from their source, `docs/references/vorssaint-features.md`)

0. Now: memory full list with paths (piece A), then helpers grouped by owner app (piece B), then the watched /
   attention cadence (`docs/memory-spec.md`). Keyboard backlight row in «Медіа» as UI only (`docs/media-spec.md`).
1. Wave 1, the worker we have, no new grants (each S–M): microphone mute next to sound · CPU total and per core ·
   live battery and power (watts, health, cycles, time left) · disk free space and speed · live network speed ·
   GPU load · SMC temperatures read only (our own sensor table per chip) · speed test on request.
   Prerequisite: the worker metrics foundation (the server tells the worker which metrics at which step; the step
   follows the cadence rule above).
2. Wave 2, new modules: alert engine on the server (metric, threshold, hold time, cooldown; Telegram / web / Mac) ·
   processes and ports with kill behind owner proof (secure actions) · accessory batteries and USB · keepers
   automation conditions (apps running, on power, external display) · AI agent limits (Claude / Codex sessions and
   limits from local logs, to Telegram) · quit all apps with exceptions · module catalog and onboarding (Mac app,
   own mockup).
3. Wave 3, new grant or more risk, only on the owner's word: screenshot on request (Screen Recording, owner proof) ·
   external monitor brightness by DDC · fan control as a guard lease with restore · Bluetooth off on sleep · now
   playing and calendar.
Skipped: local desktop tweaks with no remote use (windows, Dock, spaces, mouse and keyboard tweaks, snippets,
clipboard history, Finder extras, screen recorder, OCR, colour picker, notch, cleaner, Homebrew, audio mixer, port
manager UI apart from wave 2).
