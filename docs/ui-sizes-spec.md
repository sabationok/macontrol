# Control sizes, tabs and the JSON viewer (owner, 2026-12-11)

Mockup: `docs/mockups/json-viewer.png`. Global rules: skill `ui-density` (axes density × scale × font, steps
`xs | sm | md | lg`, phone block), skill `frontend` (copy bar).

## Decided

- **Sizes live in the lib, inside the global axes.** Every control takes `size?: ControlSize` (default `md`); the
  step's numbers come from the project's density / scale / font tokens, desktop and phone apart. Nothing is sized in
  the app.
- **ButtonGroup** (today `Segmented`, `.u-seg`): props `size`, `height?` (an explicit override of the step's min
  height, still × scale), `width: 'fit' | 'fill'` (fit = as wide as its labels; fill = stretches, segments share the
  width equally). Keeps `marked` (moves from the app shim into the lib).
- **NavTabs** (page tabs, underlined): same `size`, `height?`, `width: 'fit' | 'fill'`; on a phone the default step is
  one up (comfortable density), as with buttons.
- **Phone density and hover go into the lib**: the phone token block (`@media (width < 40rem)`, 16px field text floor,
  44px targets) and every `:hover` rule wrapped in `@media (hover: hover)`. Then the app deletes
  `apps/web/src/ui-shim/phone-density.css` (both its blocks). This replaces the two app patches.
- **JsonViewer** moves into the lib (app shim `apps/web/src/ui-shim/JsonViewer.tsx` + `json-viewer.css` are deleted):
  - slots, all optional: `header`, `footer`, `menu` (extra items for the gear menu);
  - the bar holds the path field and a gear button; its menu: «Вигляд» (ButtonGroup Дерево / Текст), «Текст»
    (A− / percent / A+, steps 80–160%), «На весь екран», «Копіювати JSON», then the `menu` slot items;
  - full screen: the viewer over everything (a modal sheet), same bar plus ✕; Escape and ✕ return;
  - text scale is the viewer's own CSS variable, multiplied on top of the global font axis;
  - the copy icon of a row shows on hover (pointer) or on the tapped / focused row (touch), never on every row.
- **Text scale is kept per device** (client instance state, `localStorage` key `macontrol:json.textScale`), not synced.
- **Mac app** follows the same API in Swift `Umbra` (ButtonGroup / NavTabs sizes, JsonViewer gear and full screen),
  then the Mac app is rebuilt and installed once all of this is done (owner's yes, 2026-12-11).

## Order

1. umbra-ui web: size / height / width on ButtonGroup and NavTabs; phone token block; hover wrapped. Dev snapshot.
2. umbra-ui web: JsonViewer with slots, gear menu, full screen, text scale. Dev snapshot.
3. macontrol web: bump the lib, delete the shims above, Debug pages use the lib JsonViewer. Checks + `pnpm agent:dev:web`.
4. umbra-ui Swift: the same API; macontrol Mac catches up (macontrol-client-catchup).
5. Build and install the Mac app (`scripts/build-mac.sh`), check on the Mac.
