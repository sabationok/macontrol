# Module settings, session overrides and pause (approved 2026-12-04)

Approved mockup: `docs/mockups/module-defaults.png` (HTML next to it; copy both from the main checkout
`~/projects/macontrol/docs/mockups/` if missing here). Branch `feat/module-settings`, built on `feat/worker-guard`.

## Rules (owner)

- Module defaults live in the module's own tab «Налаштування», never in the system page «Налаштування».
- A session may override them. The session page has an accordion section «Більше»: the same rows as
  the module tab, for this session only, collapsed by default. Under each row the hint is
  «<значення за замовчуванням> — за замовчуванням» (e.g. «15% — за замовчуванням»), always, even when equal.
- Both blocks (module tab and accordion) start with a segmented switch «Від мережі | Від акумулятора» (`tabs` node,
  ids `ac` / `battery`, no `setting`; `value` = the current power source; on the accordion the current one's label
  gets « · зараз»). Rows that depend on power show the value for that source.
- Without a session, accordion edits are for the next session: a draft **on the client**, sent whole with «Старт»
  (owner, 2026-12-21; the server-side draft described below is retired, `docs/todo.md` A8, not built yet).
  During a session the accordion is locked (greyed, hint «Постав на паузу, щоб змінити») and changes only on pause.
- Pause (Awake and Sleeper): withdraws the session's effect on the Mac, keeps the remaining time and the session's
  settings. While paused the Mac behaves as without MaControl (paused Awake + closed lid → sleeps; paused Sleeper +
  a movie → stays awake while the movie holds it). «Продовжити» resumes with the remaining time and the new
  settings. Buttons stay two: idle «Старт»(Awake: «Стоп» hidden as now), running «Стоп | Пауза», paused
  «Стоп | Продовжити».

## Contract (done, `packages/contracts`)

- `SettingBase.power?: 'both' | 'battery'`. `both`: two stored values, `<key>` (from the mains, keeps old stored
  values) and `<key>Battery` (`BATTERY_KEY_SUFFIX`). The battery node's key is `<key>Battery`. `battery`: only on
  battery (charge thresholds), one key.
- `UiSection.collapsible?: { expanded?: boolean }` — accordion; open / closed is renderer state.
- `UiSection.locked?: { when: UiShow; hint: string }` — content visible but not changeable while the state matches.
- `UiSettingChange.target?: 'session'` — a session override, not a default.
- AppState `sessions.awake|sleeper`: `SessionStateOf<…>` adds `phase: 'running' | 'paused'`, `pausedAt`,
  `remainingSeconds`; on pause `until` / `sleepAt` are null.

## Server (`apps/agent`)

Settings:
- Awake (`awake-settings.ts`), all on page `session-settings`: `duration` (power both), `displayOff` (both; options
  as now plus 3 / 5 / 10 min), `lockOnLidClose` (both), `batteryStop` (battery), new `thermalStop` (both; options
  «Ні» off, «Сильний» serious, «Критичний» critical; default critical — replaces the fixed row and the constant
  `AWAKE_THERMAL_STOP`). `startDisplayOff`, `startLock`, `mode`, `until` stay as they are on the session page.
- Sleeper (`sleep-settings.ts`): `minutes` (both), `sleepOnBattery` (battery), `sleepOnHeat` (both) move to a new
  page `sleep-settings` «Налаштування» (tab after «Sleeper»). The system page loses the Sleeper section (moves, not
  removed). «Стишувати звук наприкінці» from the mockup is NOT built (new feature, later).
- Rename the Awake page «Налаштування сесії» → «Налаштування» (page id stays `session-settings`).
- The host's setting store accepts `<key>Battery` for `power: 'both'` definitions (validation, defaults, read via
  ctx). One helper `settingFor(key, power)` picks the value for a source.
- Session start: duration and every other value are taken for the current power source; when the source changes
  during a session, the guard snapshot already carries both (`displayOff.ac/battery`); thresholds that are
  battery-only apply only on battery. Where the worker snapshot has one value (`thermalStop`, `lockOnLidClose`),
  send the current source's value and resend the snapshot when the power source changes.

Session overrides:
- Stored per module with the session (`AwakeSession.overrides` / `SleeperSession.overrides`: `Record<string,
  SettingValue>`), and a draft per module for the next session (persisted like the sessions, `_save` / `_load`).
- `UiSettingChange` with `target: 'session'`: no session → write the draft; session paused → write the session's
  overrides; session running → reject (the same way other refused writes are refused).
- Effective value = override ?? module default (for the source). Used by the guard snapshot and the plan.
- One shared builder (both modules, «one layout, many pages»): `buildPowerSettingsBlock(ctx, module, keys, mode)`
  where mode `defaults` (module tab: plain setting nodes) or `session` (accordion: nodes with `target: 'session'`
  in their change, value = effective, hint «<default label> — за замовчуванням»). The accordion section:
  `{ type: 'section', title: 'Більше', collapsible: {}, locked: { when: showWhen('sessions.<m>.phase',
  'running'), hint: 'Постав на паузу, щоб змінити' } }`. Setting nodes need a way to send `target: 'session'`: add an
  optional `target?: 'session'` to `UiSwitch` / `UiSelect` (and to `UiRow` select control's `setting`) in the
  contract, and the clients pass it into `UiSettingChange`.
- Sleeper main page: the accordion replaces the old «Заснути раніше» section and the «На батареї» row.

Pause:
- Actions `pause` / `resume` on modules `awake` and `sleep` (bot commands too if the module has `stop`).
- Pause: `pausedAt` = now, remaining = until − now; the session leaves the guard snapshot (worker gives sleep back,
  stops dimming / lid lock; it runs the stop shortcut — acceptable for now); timers do not fire; history records a
  pause. Resume: until = now + remaining, `pausedAt` null, the snapshot carries the session again with effective
  settings. Stop while paused ends the session normally.
- A server restart keeps a paused session paused.
- AppState: `phase`, `pausedAt`, `remainingSeconds`; the session card shows the remaining time frozen on pause.

## Clients

- Web (`apps/web`): render `collapsible` sections as an accordion and `locked` as greyed with the hint (a lib
  component in `@sabationok/umbra-ui` first), pass `target` from a node into `UiSettingChange`, the timer on pause shows
  `remainingSeconds` frozen. Preview mocks in `src/mocks` keep compiling.
- Mac (`apps/mac`): the same in the SwiftUI renderer and the contract mirror (`Sources/Contract`). Components come
  from swift-umbra-lib (module `Umbra`); if it has no accordion, do not hand-roll one in the app — report it.

## Out of scope

«Стишувати звук наприкінці» (Sleeper), the memory module, the web review fixes.

## Custom number in a select (owner, 2026-12-16)

«Повернути сон при заряді» offers more steps and a typed value.

- Options: 5, 10, 15, 20, 25 %. Below them the entry «Свій…», which asks for a number from 1 to 99.
- Generic, not battery-only: a select setting may declare `custom: { min, max, unit, label, title, field }`. The server
  copies it into the select node and the row control, validates a typed value against the range (whole numbers only) and
  builds the label of such a value as `<number><unit>`.
- Clients add the «Свій…» entry to the dropdown, ask for the number in their existing form dialog (number field with
  min, max, unit) and send the same setting change as for a listed option (a session draft on the session page). A
  current value that is not in the list is shown as `<number><unit>`. The clients hold no range or unit of their own.
- Other percent settings keep their lists until the owner asks.

## «Свій…» by kind: number or duration wheel (owner, 2026-12-16 14:36, voice)

A dropdown with «Свій…» is one component for every setting. What the custom entry asks for depends on the value's
kind, and the asking always happens in a modal, never inside the dropdown:
- `number` (e.g. «Повернути сон при заряді»): the existing form dialog with a number field (min, max, unit).
- `duration` (e.g. «Тривалість» in Awake and Sleeper): a modal with the drum wheel of hours and minutes, the same
  wheel the «Час» tab uses (web `TimeField` wheel, Mac `TimeWheel`). Range 5 min – 24 h, step 5 min (placeholder,
  tune later).

Contract: `UiSelectCustom` becomes a base plus a per-kind config (`variant: { kind: 'number', min, max, unit } |
{ kind: 'duration', min, max, step }`, all in minutes for duration), labels (`label`, `title`, `field`) stay on the
base. The server validates the chosen value against the variant; clients render the modal by `kind`. A custom value
shows in the dropdown as its formatted label (e.g. «2 год 35 хв») and stays selectable until another is chosen.
