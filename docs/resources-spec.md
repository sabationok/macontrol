# Resources: memory and CPU in one module (owner, 2026-12-17)

Mockup approved by the owner on 2026-12-17: `docs/mockups/resources-module.png`. Builds on `docs/memory-spec.md`
(module `memory`), whose remarks 1–6 of 2026-12-17 come first: one lib tab component, path as a short description,
stability badge, «Система» opens, «Смужки / Графік».

## Decided

- The menu entry and title «Памʼять» become «Ресурси». The module id stays `memory`: state branch, stats namespaces,
  settings and history keep their keys. Only labels change.
- Tabs: «Огляд», «Програми» (new), «Історія», «Налаштування».
- **Огляд · Зараз**: the view switch «Смужки / Графік» (memory-spec G2), then the rows «Процесор» (new: total % of all
  cores, subtitle the number of cores, a state badge), «Памʼять», «Своп на диску».
- **Огляд · Найбільше їдять**: the section's view switch «Памʼять / Процесор» picks the sort. Each row has two values:
  memory and CPU %. The top N stays as today. The section ends with one drill row «Усі програми ›» (count in the
  description) that opens the tab «Програми». The rows «Решта · N програм» and «Система» leave this section.
- **Програми** (task manager): search, the existing «Показати» filter as a select, the list of every app with memory
  and CPU %, sorted by a column header (memory by default, CPU). Every app opens its page as today. The list ends
  with «Система» (wired + compressed), which opens the system page. The «Решта» page is gone: here every app is visible.
- **App page**: a new row «Процесор» in «Зараз»; the chart in «Статистика» gets the switch «Памʼять / Процесор».
- Telegram warnings about CPU are later, not in this work. No new macOS grant.

## Where CPU comes from (one scan)

Today there are two scans of every process: the memory plugin (`apps/worker/Plugins/Memory/MemoryService.swift`,
`proc_pid_rusage` v4 for the footprint, every app) and the worker's `apps/worker/System/CpuService.swift` (rusage v2 for
CPU time, top ten apps every 10 s). The server reads only `total` and `macontrol` of the CPU report
(`server-info.service.ts` `_recordCpu`); `CpuReport.apps` is used by nobody.

- The memory plugin's full scan also reads `ri_user_time + ri_system_time` from the same rusage v4 call, keeps the
  last time per pid, and sends `cpu` (% of one core over the time since the previous scan, like Activity Monitor) on
  `MemoryReportApp`, `MemoryReportGroup` and `MemoryReportProcess`. All optional: the first scan and old workers send
  none, the server shows «—».
- `CpuReport.apps` and its computation in `CpuService` are removed. `total`, `cores`, `macontrol` stay: the server
  page keeps its charts.
- The «Процесор» row of «Зараз» takes `total` and `cores` from the worker's CPU report, which the memory module reads
  from the worker bridge (`cpu$`), the same way server-info does. Reading the bridge's stream writes nobody's branch.
- Per-app CPU history for the app page chart: a gauge value `cpu` next to the app's memory series, recorded at full
  scans only.

## Pieces, in order

1. Worker + contract: `cpu` fields on the memory report; drop `CpuReport.apps`; the mock worker sends `cpu`. Checks:
   `scripts/build-worker.sh` (compile only), contract typecheck, agent tests.
2. Server: labels «Ресурси»; state carries `cpu` per app, group and process; «Зараз» row «Процесор»; «Найбільше їдять»
   two values, sort switch, drill row; the tab page «Програми» with «Система» at the end; the «Решта» page and its
   rows removed. A row with two trailing values: if the row node cannot show them, the web lib (`apps/web/src/ui`)
   and the Mac Umbra shim get it first.
3. App page: «Процесор» row and the chart switch, with the per-app CPU gauge.
4. Changeset (Ukrainian), a row in `docs/platform-sync.md`, web check on the static web (`pnpm agent:dev:web`).
   The Mac app renders the same nodes; its build waits for the owner's yes.
