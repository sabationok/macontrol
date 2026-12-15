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
- Cadence is set by the server's tracking and attention rules, never by whether a client is looking (owner,
  2026-12-15): programs keep running when nobody watches.
- Alerts go through one neutral alert engine on the server (metric, threshold, hold time on fresh reads, cooldown,
  channels Telegram / web / Mac).
- Every new page starts with a mockup; every owner-visible change gets a row in `docs/platform-sync.md`.

## Proposed order

1. Memory (in progress, `docs/memory-spec.md`).
2. Worker metrics foundation: the server tells the worker which metrics at which interval; read timestamps and
   gap-safe counters.
3. Power, extended (watts, adapter, health, cycles, time left).
4. GPU load and CPU per core (lib component for the core matrix first: web `src/ui`, Umbra).
5. Thermal: SMC temperatures and fan speed, read only.
6. Alert engine on the server, first alerts on temperature, battery, disk, sustained CPU.
7. Disk module. 8. Live network speed. 9. Process list and kill behind owner proof and a module permission.
10. Accessory batteries and USB. 11. Keep-awake automation conditions on keepers.
12. Onboarding: pick modules, then their grants, on the Mac app (needs its own mockup).
Later, only on the owner's word: fan control (as a guard lease with restore). Skipped: audio mixer, clipboard,
cleaner, notch, Homebrew, port manager.
