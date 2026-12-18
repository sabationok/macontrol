# Двосторонній графік (вхідне вгорі, вихідне внизу)

Owner, 2026-12-18 (screenshot of Activity Monitor «Пакети»): «треба додати двосторонній: коли внизу вихідний трафік,
а зверху вхідний».

## Decided (planner)

- Contract `UiChart` (`packages/contracts/src/ui.ts`) gets an optional `mirror?: { below: string[] }`: the series named
  in `below` are drawn **down** from a zero line in the middle, the rest **up**. Each side has its own scale (max of
  that side), labels on the axis show absolute values (no minus sign). Bars of one side at one `start` stack as today.
- A client that does not know `mirror` draws the old stacked chart: nothing breaks (Swift decodes it as optional).
- The average line and `limit` stay for the upper side only; with `mirror` the server sends no `average`.
- First use: the Traffic overview chart «По годинах» (`apps/agent/src/traffic/pages/traffic-page.ts`, `liveChart`
  with series «Прийнято» / «Віддано»): `mirror: { below: ['Віддано'] }`. `liveChart` passes the field through.
  Later candidates (traffic of one app, one network) take it when they get two series.
- Web: `apps/web/src/sdui/node-view.tsx` chart renderer (near the `series` / `tones` code). Mac: `UiChart.swift`
  (contract mirror) and the chart view `apps/mac/Sources/Vendor/Umbra/Media/Chart.swift` (TEMP shim edits allowed,
  marked for the lib batch). Tone per series from `tones` as now; a hairline zero line between the halves.
- Hover / tooltip shows both values of the bucket («Прийнято … · Віддано …»).

## Steps

1. Contract field + Swift mirror (`macontrol-contract-keeper` checks parity).
2. Server: `liveChart` pass-through, traffic overview sets it; test that the page carries `mirror`.
3. Web renderer + test; Mac renderer (`BIN_ONLY=1` compile only, no install).
4. Changeset (patch) + `docs/platform-sync.md` row (Mac «чекає збірки»).
