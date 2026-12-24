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

## Resource rows as accordions, one resource page template (owner, 2026-12-18)

Owner: «Зараз» mixed system charts and bars into one block; he wants CPU and swap statistics, and the bars to be
accordions that open a chart with a «Деталі» link to the resource's own page, one template page for all resources.
Mockup: `docs/mockups/resources-split.png` (second round, waits for the owner's yes).

**Overview «Зараз»**
- The «Смужки / Графік» switch (`now.view` tabs) goes. Three progress rows stay: Процесор, Памʼять (was «Зайнято»),
  Своп (was «Своп на диску»). Each is an accordion: folded by default; open shows the resource's chart (Година /
  День / Тиждень) and a right-aligned button «Деталі» that opens the resource page.
- «Стиснуто» leaves the overview for the memory resource page.
- «Найбільше їдять» stays as it is.

**Resource page**: one builder `buildMemoryResourcePage(kind)`, `kind` ∈ `cpu` | `memory` | `swap`, three page ids `memory.resource.<kind>` (built 2026-12-18; not a route-param template, the pages differ in structure),
`detail: true`, parent `memory`, title Процесор / Памʼять / Своп.
- Section «Зараз»: the same progress row as the overview (no accordion). Memory adds «Стиснуто».
- Section «Статистика»: the chart of that resource with `average`.
- CPU adds «Найбільше їдять» (the overview's top list, same data part).

**Data**
- Memory: `memory.total` series field `used` (exists). Swap: field `swap.used` of the same series (already recorded,
  never shown). CPU: new gauge field `cpu` (total %) in the same series, written on every worker CPU report
  (`cpu$`) by the memory module. History starts with the update; older periods show no data.
- Data parts of `memory.overview`: `cpu.stats`, `total.stats` (exists), `swap.stats`; each cached with the same TTL
  as `totalStats`.

**Contract (new, generic, both clients)**
- `UiProgress.expand?: { expanded?: boolean; children: UiNode[] }`: the row is the accordion head (chevron at the
  start), `children` render under it. Open or folded is the renderer's view state; `expanded` only the start value.
- `UiOpenButton` in the `UiButton` union: `{ open: string }`, opens an app page by its route, same meaning as
  `UiItems.open`; nothing is sent to the server. Drawn as a plain button.

**Pieces**
1. Contract + server + web renderer (`apps/web/src/sdui`, lib shim if the lib lacks the accordion row), tests.
2. Mac renderer (`apps/mac`) for both contract additions, `BIN_ONLY=1` compile.
3. Changeset, sync row; `pnpm agent:dev:web`.

Owner's yes on the mockup, 2026-12-18, with one remark: the period switch of a chart (Година / День / Тиждень) is
small, step `xs`, at the right of the chart head; never a big control inside the chart. Applies to every chart with
periods, on web and Mac. The lib change (umbra-ui `ChartBlock`, Umbra `Chart.swift`) goes as a TEMP shim first.

## App page: tiles, one chart, «Інші й система» (owner, 2026-12-23)

Owner, from the phone: the «Зараз» tiles show dashes; switching Памʼять / Процесор makes the chart vanish and the page
jump; «Інші й система» in the donut does not open; a tap on a bar should show more; the chips on app cards should be
the same tiles as under the charts. Mockup: `docs/mockups/resources-app-tiles.png`.

Root causes:
- **Dashes** (fixed 2026-12-23): the web section drew `summary` tiles straight from the node, bypassing `NodeView`, so a
  tile's own `data` source was never fetched. Tiles now go through `show` and `data` like any node (the Mac already did).
- **Chart vanishes**: «Памʼять» and «Процесор» are two chart nodes in a client `tabs` node; `ViewSwitch` keys the
  content by tab, so each switch mounts a new chart that starts empty and fetches its data. The period switch inside
  `ChartBlock` keys columns by bucket start, so a period change remounts every bar too.
- **«Інші й система»**: the rest slice of `memoryDonut` carries no `open`; there is no page for it.

Fixes, not built (wait for the owner's yes on the mockup):
1. **Card chips → metric tiles.** App entries send `metrics: [{ label, value, tone }]` instead of `badges`; the item card
   draws them as the chart's metric grid (`.u-chart-metrics` look, as a lib component `Metrics`, shim first). Contract +
   server + web + Mac. «Зараз» tiles take the same look.
2. **One chart, two metrics.** The app page sends one chart node with metric views (`metrics: [{ id, label, periods }]`)
   instead of two charts in tabs; `ChartBlock` gets a second switch and keeps `Chart` mounted, columns keyed by index so
   bars transition; metric tile values roll (`RollingText`). Lib shim, contract, server, Mac.
3. **Tap on a bar**: a popover with the bucket range, value, difference from the average, processes and CPU at that
   moment. The biggest process per bucket is not stored today: a separate server piece, later.
4. **Page «Інші й система»** (`memory-others`): tiles, the system part (wired, kernel_task, WindowServer), then the apps
   outside the top, sorted like the app list; the rest slice gets `open`.
