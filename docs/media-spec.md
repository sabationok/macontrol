# Media module

## Keyboard backlight (owner, 2026-12-17)

Seen: the module «Медіа» controls volume, mute and the built-in display brightness, but not the keyboard
backlight; nothing in the repo reads or sets it.

Owner, 2026-12-17 (later the same evening): for now only the UI: the row «Підсвітка» in section «Клавіатура», slider
always disabled with «—» and footer «Недоступно.». The worker part below waits for the owner's word.

Plan for the real control (one piece, after the memory full-list piece lands, because both touch the worker contract):
- Worker: `apps/worker/System/KeyboardBacklightService.swift`, same shape as `BrightnessService`. Private framework
  `CoreBrightness`, class `KeyboardBrightnessClient` loaded at runtime (`NSClassFromString` after `dlopen`), no root,
  no TCC: `copyKeyboardBacklightIDs` → first id; `brightnessForKeyboard:` (0…1) and `setBrightness:forKeyboard:`.
  Missing class, no id (external keyboard only, lid closed) → `nil` / `false`. Add the file to every list in
  `scripts/build-worker.sh` where `BrightnessService.swift` is.
- Contract `packages/contracts/src/worker.ts`: state field `keyboardBacklight?: number | null` (0…100; optional, old
  workers lack it); action `keyboardBacklight` with `value` 0…100, added to `WORKER_ACTIONS`.
- Worker `main.swift`: state reports it next to `brightness`; the action sets it.
- Server: app state `mac.keyboard.backlight` next to `mac.display.brightness` (`app-state.service.ts`); media action
  `keyboardBacklight` like `brightness`; preview mock worker reports and changes it.
- Page «Медіа»: section «Клавіатура», row «Підсвітка» with the same level slider (step 5), grey row with «—» when
  null; footer «Лише вбудована клавіатура.» Bot: the main media screen shows it and a level screen like brightness.
- Changeset + row in `docs/platform-sync.md` (web and Mac render the same nodes; the worker change needs a reinstall).

Not sure: macOS may turn the backlight off by itself on idle or ambient light; setting a level does not change that
system auto-adjust. Kept as is unless the owner asks.
