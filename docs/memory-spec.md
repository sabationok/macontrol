# Memory module

## The list misses the long tail (owner, 2026-12-11)

Seen: «Найбільше їдять» with «Показати: Усі» shows ten apps. Activity Monitor lists many more (redis-server,
postgres, node, a dozen `claude` CLIs, Codex…), each small, together gigabytes. Watching and tracking may stay on the
picked apps, but the page must not lose the rest.

Root: the worker cuts the scan to ten apps (`apps/worker/Plugins/Memory/MemoryService.swift`, `topCount = 10`) before
sending, so «Усі» on the server means «the ten the worker sent», and the list has no row for what was cut (only the
donut has «Інші й система»).

Fix:
- Worker sends every app it groups (title, bytes, processes count) with no cap; per-process groups only for the
  first twenty, the rest get them when the app page asks (the watch path already does this by key).
- Server applies «Показати» and «Від» and always closes the list with two rows: «Решта · N програм» (the sum of what
  the filter hid; opens the full list) and «Система» (wired + compressed), so the rows add up to used memory.
- Owner, 2026-12-15: everything is tracked and written to the DB, every app the worker groups, not only the picked
  ones; the goal is to know what happens to the whole Mac. Picked apps only get alerts and the watch view; an alert
  on «Решта» as one sum may come later.
- Sampling never depends on whether anyone is looking: programs keep running when nobody watches. How often the
  worker scans is set only by attention mode (calm: slow steps; spike or overuse: fast).

Not built; Swift worker + server, one Codex piece each.

## Chart: details on hover and tap (owner, 2026-12-11)

Seen: hovering a bar shows only «20:59 · 3.9» in the head (no unit, nothing else); a tap on the phone shows nothing.

Fix (lib `Chart` / `ChartBlock` in umbra-ui, a shim in the app first; all stats charts get it, not only memory):
- Hover on desktop, tap on phone selects a bar; a tap elsewhere or on it again clears. The selected bar stays lit.
- Under the chart a details row for the selected bucket: time range, the value with its unit (formatted by the
  server, `valueLabel` per point like the donut slices), and the bucket's note when it has one.
- The server gives each point its details: `valueLabel`, and for a marked bucket a `note` (memory: «стрибок +X ГБ
  за хв» and the top apps of that minute, which the spike report already carries).

## Chart: gaps counted as zero

Seen on the same chart: a gap of no data (the Mac asleep or the server down) gives «Мінімум 0,0 ГБ», and the first
bar after it is marked as a spike «+3,9 ГБ за хв».
Root: `apps/agent/src/stats/helpers/chart-period-view.ts` skips only the leading zeros; a gap in the middle stays 0 and feeds the min, the average (2,4 ГБ instead of ~3,8) and the spike check against the previous bucket.
Fix: a bucket with no sample stays empty (null) in the series; min / average skip it; the spike check compares only
two buckets that both have samples and are next to each other.

## «Вільно» overstates free memory (owner, 2026-12-11)

The bar «N з 24» is not a sum of the top apps: the worker counts used = app memory + wired + compressed from the
kernel, the same as Activity Monitor's «Використано». The gap to the system's «no memory left» is the file cache:
macOS fills the rest with cached files and gives them back on demand, so our «вільно» = total − used counts the cache
as free.
Fix: the worker also sends `cachedBytes` (external pages) and `freeBytes` (free pages); the bar shows three parts:
used, cache, free; the page's status and alerts follow the kernel pressure level and swap, never «вільно».

## Overuse is not caught (owner, 2026-12-11)

Seen: macOS shows memory running out while MaControl stays calm. Live reading at 21:20: kernel pressure level
normal, swap 4,9 of 6 GB used and growing.
Root:
- The swap alert is a percent of the swap total (default 85%), but macOS grows the swap total on its own by adding
  swap files, so the percent rarely reaches the threshold while the Mac is already swapping gigabytes.
- The pressure state reads only `kern.memorystatus_vm_pressure_level`, which flips to warning late; nothing looks at
  how fast swap and compression grow.
Fix:
- Worker also sends swap-out / page-out counters and `kern.memorystatus_level` (free percent).
- Server derives one memory state from: kernel level, swap used in GB and its growth (e.g. +1 GB in 10 min),
  compressed share, pageouts per minute. Thresholds are settings with defaults; the swap alert moves from a percent of
  total to GB used and growth.
- The page head shows that derived state and its reason («Своп росте: +1,2 ГБ за 10 хв»).

## No history of the whole memory (owner, 2026-12-11)

Seen: charts exist only per app; there is no chart of the whole Mac's memory.
Root: the service records gauges only per app, group and row (`MEMORY_APP_STAT_NS` …); totals are never stored.
Fix: record a total gauge each sample (used, cache, compressed, swap, pressure level) in its own namespace; the main
memory page gets «Статистика» over it (Година / День / Тиждень), used + cache stacked, swap as its own series, buckets
under pressure marked; the same chart rules as above (no zeros for gaps, details on hover / tap).
- Spikes are caught on the total too (owner, 2026-12-11): the spike check runs over the total series (used and swap),
  not only per app; a total spike records which apps grew in that minute (from the full app list) and goes into the
  events and alerts like an app spike.

## Attention mode on a total spike (owner, 2026-12-11)

Today: the worker reads totals every 5 s (`memory.fast`) and scans apps every minute; attention (2 s / 5 s) turns on
only when the kernel pressure level leaves normal (`memory.service.ts`, the plan). Stats are stored once a minute, so a
spike that comes and goes inside a minute is lost.
Target:
- Totals stay frequent (5 s) and are the spike detector: the server checks each `memory.fast` against a short
  baseline (used, swap, compressed) for a jump, plus the overuse signals above.
- A total spike (or any overuse signal) turns attention on: the worker scans the top 10–20 apps every 2–5 s, the
  spike report names which of them grew.
- Leaving attention is gradual, as with watched apps: while it stays calm the interval steps up (e.g. 5 s → 10 s →
  20 s → 60 s), a new jump drops it back to the shortest step at once.
- Stored history keeps one-minute buckets, but each bucket stores min / max / last, not just one value, so a short
  spike shows on the chart as the bucket's max.
- Steps and the top size are settings with defaults.

## Codex review (2026-12-15) and decisions

Planner decisions on the review's questions:
- The bar shows physical composition (used, cache, free; wired and compressed as a breakdown); the app list is
  attribution by footprint. When they differ, the gap is a labelled row, never folded into «вільно».
- Calm full scans step 5 → 10 → 20 → 60 s as above; live freshness is split (fast totals keep the page live, so a
  60 s app scan never blanks it).
- Daily buckets follow the Mac's local calendar day.
- The Mac gets the donut tabs too (it renders donut now); the web-only scope on them goes away.

Build order for the total chart, one Codex piece each:
1. Contract + worker readings (sampledAt, cache, free, wired, pageouts, swapouts, available %, unavailable fields),
   mock worker, sample mapping on the server.
2. Durable gauge aggregation in stats (n, sum, min, max, last, lastAt), legacy rows still readable.
3. Record totals `memory.total` once per fast sample.
4. Chart gaps (null points) and point details in contract, web and Mac.
5. Total «Статистика» on the main memory page (Година / День / Тиждень), used + cache stacked, swap apart.
Then: overuse state and alerts, long tail, attention steps, app identity.

## Full list of apps with paths, and faster steps while watched (owner, 2026-12-17)

Seen: owner compared our page with Vorssaint's process list: there every process owner is a row with its path
(`/Applications/Claude.app/...`, `~/Library/.../claude`), the long tail of `claude`, `node`, `postgres` is visible,
and helpers sit under the app that owns them. Ours shows ten apps and no path. Owner: «web first, we test there».

Piece A (now, one coding run; G4 + G12 + G3 + path):
- Worker (`apps/worker/Plugins/Memory/MemoryService.swift`): drop `topCount`; send every app it groups, sorted by
  bytes. Per-process `groups` only for the first 20 (rest without `groups`). New field `path`: the `.app` path for an
  app, else the executable path of its largest process. Spike snapshot stays the first five.
- Contract (`packages/contracts/src/worker.ts`): `MemoryReportApp.path?: string` (optional, old workers lack it);
  `MemoryReport.apps` comment «усі програми, за спаданням»; `bytes` comment says footprint, not RSS (G12).
- Server keys (G4): an app key never depends on rank. Bundle apps keep today's slug of the bundle name (history stays);
  on a slug collision the suffix is a short hash of the path (or title), never `-2` by order.
- Server tracking: gauge series for every app of at least `MEMORY_TRACK_MIN_BYTES` (10 MB); apps under it are summed
  into one series `rest`. Group and row series only where the worker sent groups.
- List «Найбільше їдять»: «Показати» and «Від» filter as today; each card shows its path as `copy` («Шлях»). The list
  closes with two plain rows: «Решта · N програм» (bytes the filter hid) and «Система» (wired + compressed), so the
  rows add up to used memory.
- Mock worker (`apps/agent/preview/mock-worker.mjs`) sends `path` and a tail of small apps.
- Web first; the Mac renders the same nodes (row in `docs/platform-sync.md`), the worker change needs an app reinstall.

Piece B (after A is checked on the web, own spec section first): helpers grouped under the app that owns them by the
responsible process (G8), so the separate `claude` CLI sessions show as their own rows with their child processes.

Cadence (owner, 2026-12-17, replaces «never by whether a client is looking» from 2026-12-15 for the step size only):
the base scan always runs, slow when calm. The step gets shorter when either a client has the module's page open (the
server knows it from page loads and live subscriptions) or attention mode is on. Attention mode can be pinned to one
app: that app gets the short step and full detail while pinned. Applies to the expensive trackers (memory now, CPU
when it exists; CPU is not tracked yet). Not built; planned after piece B together with G7.

## Summary · root causes ranked

1. The server discards almost all fast telemetry. A Mac can swap heavily at normal kernel pressure without entering attention or showing a warning. There is **no stored whole-Mac gauge series** for used, cache, compression, swap or pressure.
2. The worker discards owners before the server can filter, attribute growth or retain history. The remaining process footprints and kernel physical totals have different accounting bases. Adding a system row alone cannot reconcile them.
3. Stats lose information twice. Gauges retain only sums and counts. Chart conversion then turns absence into zero, distorting averages, minima and spike markers.
4. App and group charts already share a template. Their numeric point contract lacks gaps and details. Eagerly expanding that template’s data for every newly visible app would multiply reads and payload size.

## Findings

| Severity | Area | Path:line | What is wrong | Root cause | Proposed fix | Owner |
|---|---|---|---|---|---|---|
| high | Overuse | Service:80–93,261–295,315–328 · M/constants/memory-settings.ts:74–77 · M/pages/memory-page.ts:29,51–68 | 4.9/6 = 81.7% stays below 85%. Growing swap capacity lowers the ratio. Normal pressure hides the notice. Progress colors use fixed percentages. | Only pressure changes survive fast input. Separate full-report checks use a moving denominator. | Compute one state and reason from validated fast readings, absolute swap, timed growth, compression share, pageout rates and kernel severity. Bind colors, header, alerts and attention to it. Migrate settings. | server |
| high | Free and cache | W/MemoryService.swift:12–27 · C/worker.ts:463–475 · M/helpers/memory-view.ts:51–57,77–85 · M/pages/memory-page.ts:125–129 | «Вільно» includes reclaimable cache and other residuals. The used bar has one value. | No cache/free readings. Donut subtracts used from physical RAM. | Send measured cache/free and wired, distinguish unclassified bytes, render a segmented bar and correct legend. | worker / contract / server / web / mac |
| high | Missing data | W/MemoryService.swift:14–25,31–35,45–51 · M/helpers/memory-sample-from-report.ts:97 | Failed reads can look like zero memory, unused swap or normal pressure. | Nil and unknown values default to healthy readings. | Mark individual fields unavailable, preserve real zero, break baselines and avoid false recovery. | worker / contract / server |
| high | Long tail | W/MemoryService.swift:69–104,108–117 · C/worker.ts:477–481 · M/helpers/memory-sample-from-report.ts:66–93 · M/pages/memory-page.ts:167–180 | «Усі» has at most ten owners, sometimes fewer after title merging. Even visible apps can miss a component. Hidden count covers only received rows. | Sorted prefix precedes merge and filters. Watch returns bytes for known PIDs, no group fetch. | Send all readable summaries, enrich first 20 and requested stable keys, separate watched history from visibility. Add navigable hidden count and byte sum plus explicit system accounting. | worker / contract / server |
| high | False spikes | S/helpers/stat-gauge-average.ts:5–8 · S/helpers/stat-timeline-charts.ts:5–12 · S/helpers/chart-period-view.ts:31–46 · M/helpers/memory-app-stats.ts:38–45 | [4, missing, 4] GiB becomes [4, 0, 4], mean 2.67, minimum 0 and a false +4 spike. Leading gaps can also mark the first sample. All measured zeros look empty. | Missing means become 0. First positive trims metrics only. Marking scans all indices including future points. | Preserve null, skip absent/future buckets, require adjacent valid timestamps per series. Preserve zero and counter semantics. | server / contract |
| high | Total history and peaks | Service:218–238,247–259 · S/services/stats/stats.service.ts:43–74,175–192 · S/repositories/metric-snapshots.repository.ts:21–48 | No total chart source. Two readings 2 and 8 give mean 5 in either order. Last and extrema cannot be recovered. | Only app/group/row gauges, additive sum and n throughout. | Record totals once per fast sample and add timestamp-aware gauge aggregation through persistence and reads. | server |
| high | Attention and attribution | Service:80–119 · W/main.swift:60–87 · W/MemoryService.swift:93 · C/worker.ts:414 | A jump at steady pressure cannot trigger a scan. A pressure rise requests five largest by size, the server only acknowledges the ID. No growth attribution or gradual recovery. | Binary pressure plan, no rolling detector or stored evidence. | Compare timed fast samples, request immediate scan, diff complete comparable snapshots, record evidence, reset on new jumps and step down after calm. | server / worker |
| high | App identity and close | M/helpers/memory-sample-from-report.ts:9–12,66–93 · M/pages/memory-page.ts:205–209 · Service:196–203 | Colliding slugs such as A+B and A B can exchange keys when ranking reverses. A previously confirmed action can resolve to a different bundle. History also mixes. | Rank-dependent suffix and fresh lookup by mutable key. | Use stable owner IDs, bind confirmation to the selected bundle identity and reject stale mismatches. Keep merged display groups separate from close targets. | worker / contract / server |
| med | Group detail | W/ProcessGroups.swift:9,24,51–54,72 · M/helpers/memory-group-view.ts:109–155 · M/helpers/memory-view.ts:104–115 | Eight groups plus «Інші», at most 40 members each. A partial member list fills 100% while the center uses all bytes. Age and component sums may be incomplete. App list share uses machine RAM while its donut uses app bytes. | Different denominators and silent truncation. | Carry omitted count/bytes, add a residual slice and row, use the same stated denominator and mark partial ages. | worker / server |
| med | Watch | M/constants/memory-settings.ts:40–46 · Service:88–93,111–119,227–235,299–310 · W/main.swift:14–20,42–51 | Watched apps outside top ten get no gauge or big-app evaluation. Unselected top apps get both. More than 32 entries can reject the plan. | Free text is split without matching validation. Fast watch map ignored. | Validate and deduplicate before saving, surface plan errors, separate selected tracking and full-list discovery. | server |
| med | Chart details | C/ui.ts:390–399 · apps/mac/Sources/Contract/UiLayout.swift:710–717 · Web:1040–1076 · Mac:868–887 | Neither adapter receives per-bucket range, unit label or note. | Numeric point with optional series/mark only. | Extend both decoders and library components, support selection and clearing, render server labels. | contract / web / mac |
| med | Eager state | M/memory.mac-module.ts:59–72 · Service:62–64,141–183,224–226 · M/helpers/memory-view.ts:37–40,124–127 | Three timelines per app and group on cache miss, even «Інші» which is skipped on write. Row timelines and events also enter state. Expired app/group keys stay allocated. | TTL gates recompute without eviction. All details built before filtering. | Bound caches, skip unreachable groups, fetch heavy detail on demand via shared data nodes where supported. Keep small summaries bound. | server |
| med | Row series | M/helpers/memory-group-view.ts:73–83,133–135 · M/constants/memory.ts:29 · S/constants/stat-limits.ts:4 · S/services/stats/stats.service.ts:260–274 · Service:173–181 | Raw display args/folder enter persistent keys. Over 255 characters drops the series. Two nearby observations can be described as an hour of growth. Peak is the largest bucket mean. | Display text doubles as identity, elapsed coverage ignored. | Use bounded opaque IDs, actual elapsed labels and true maxima. Avoid persisting arguments. | server |
| med | Units and rounding | M/helpers/format-gb.ts:1–15 · M/helpers/memory-view.ts:18,40,51–55,148 · Service:137,302–305 | Binary GiB labelled ГБ. 40 MiB displays 0.0, 7.96 GiB rounds to red at 8 even with another threshold. History rounds twice to integers. | Rounding before comparisons and progress, fixed badge threshold. | Keep bytes for logic, share thresholds and formatter, use MiB for small values and explicit binary units or agreed localization. | server |
| low | Conventions | M/constants/memory-notifications.ts:5–10,22–23 · M/constants/memory-settings.ts:8–11,35 · M/pages/memory-page.ts:190 · Service:134,338 · S/services/stats/stats.service.ts:152 | Sibling pressureYellow/pressureRed, legacy prefixed card IDs, repeated «памʼять» in context, inline service shapes. | Mixed conventions after migration. | Migrate pressure.yellow/red and related saved preferences compatibly, scope IDs, shorten contextual labels, name filter/message/timeline types. | server |
| low | Boundaries and cleanup | Service:12,71,338–344 · S/helpers/chart-period-view.ts:2 · M/pages/memory-group-page.ts:9–11 · M/memory.mac-module.ts:10,71 | Telegram-specific dedupe dependency, shared stats imports Memory date helper, stale route comment and Live name. | Presentation and delivery concerns cross module boundaries. | Move date formatting to common, dedupe to shared delivery layer, correct route comment and rename live list helper consistently. | server |

### Layout of the total chart (mockup `docs/mockups/memory-total.png`, owner feedback 2026-12-14)

- Owner, 2026-12-15 (replaces the third-level header tabs): no new pages and no extra tab row. The section «Зараз»
  keeps its two bars (memory, swap) and gets a small segmented switch on the right of its head: «Смужки» |
  «Графік». «Графік» shows the same section as charts (whole memory over time). A pure view switch: the client
  keeps which one is shown, the server sends the start value.
- «Статистика»: period segment (Година / День / Тиждень), chart «Уся пам'ять» (used + cache stacked bars, swap as a
  line over them, a white tick for the peak inside the bucket, gaps empty), legend, then the number blocks (Середнє,
  Пік, Мінімум, Стрибків), then the selected bar's details (range, values, the spike comment).
- Explanations go into tooltips (ⓘ), never as text under a row (app-wide rule).

Chart contract, backward compatible (an installed Mac app must not break on a new server):
- a gap is a point with `gap: true` (value 0 for old decoders), never `null`;
- optional per point: `end`, `peak`, `label` (formatted values for the details), `note` (spike comment);
- optional `lines` on the chart / period: overlay series drawn as a line (swap).
Web first: contract + web renderer + web shell; the Mac renderer and shell follow as their own piece, built only with
the owner's yes. Each waits as a row in `docs/platform-sync.md`.

Status 2026-12-15: pieces 1–3 done (readings, durable gauge stats, `memory.total` recorded while tracking is on),
not committed yet. Piece 4 (chart contract + web renderer) and piece 5 (total «Статистика» and the small header tabs)
чекають Codex, після 18:03 (2026-12-15): contract change across layers, not for a fallback model. Brief for piece 4 is
ready (contract, gap-aware chart helpers, ChartBlock shim on the web, mock charts).

## Comparison with Vorssaint (2026-12-15)

Owner installed Vorssaint (open source, GPL-3.0: ideas only, no code copied) as a reference for tracking and look.
Full audit: scratchpad report `vorssaint-memory-audit.md` (session-local); the outcome is here.

- **Whole-Mac counting is right.** Our `used` (app + wired + compressed) is the same approach as theirs and Activity
  Monitor's. Missing only: the tag-storage term and the newer VM statistics struct (small worker change).
- **They keep no history.** Their graphs are an in-memory ring of about a hundred and twenty samples, no per-app or
  per-group history, nothing persisted. Our durable history (whole Mac, apps, groups, rows) is already ahead; what is
  missing is drawing it.
- **Taken from them:** helper processes grouped into apps by the responsible process (with the bundle path as a
  fallback); hold the last good reading for a few misses before showing «unavailable»; no fast sampling while nobody
  watches and no alert needs it; the one-line head (pressure tone, «used of total») with compressed, cache and swap
  rows under it; «measuring…» instead of zeros while data is missing.
- **Not taken:** their onboarding (a generic feature picker) and the menu-bar glance (Mac-only, later, owner's call).

### Defects found (ours)

| id | Defect | Fix | Layer | Size |
|---|---|---|---|---|
| G4 | App key gets a `-2` suffix by rank, so an app's series can switch key when ranks change | key from bundle id or path hash, title only for display | server | S |
| G1 | Chart gaps drawn as zero | `gap: true` points, line breaks, «немає даних» in the tooltip (piece 4) | contract, server, web, Mac | M |
| G2 | No whole-Mac chart on the page | view switch «Смужки / Графік» in «Зараз» over `memory.total` (piece 5) | server, web, Mac | M — done 2026-12-17 (server + web; Mac build waits) |
| G3 | Worker sends only the top ten apps, the rest has no history | all apps above a size floor plus an aggregated tail | worker, contract, server | M |
| G5 | Swap alert is a percent of a moving total | absolute swap used and growth per window, swapout rate | server, settings | M |
| G7 | Attention mode reacts to pressure only | spike on fast totals switches it earlier | server | S |
| G11 | A failed read leaves a hole at once | hold last good value a few misses, flag it for charts | server | S |
| G8 | Helpers grouped only by bundle path | responsible-process owner first, bundle path fallback | worker | M |
| G9 | No tag-storage term | newer VM struct with count checks | worker | S |
| G12 | Contract comment says RSS, value is footprint | fix the comment | contract | S |

Rejected (owner, 2026-12-15): Vorssaint's «no sampling while nobody watches». Our cadence follows attention mode only.

Order (each piece one Codex run): G4 + G12 → G3 (track every app) → piece 4 (G1) → piece 5 (G2, web first) → G5 + G7
+ G11 → G8 + G9. Mac renderer of the chart after the web is approved (web first, then Mac). Status: «чекає Codex, після 18:03
(2026-12-15)»; G4 + G12 are small and may go to Sonnet if Codex stays out.
