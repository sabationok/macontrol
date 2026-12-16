# Mac app: structure like open_design, then parity with the web

Owner, 2026-12-16: «дороби аппку до рівня вебу … розділити код на молекули і атоми окремо, стани окремо, розмітка
як у open_design». Rules for the split: the global skill `swift-umbra-ui` (Swift twin of `open-design-ui`), written
the same day. The parity backlog is `docs/mac-audit-spec.md` (fix order) and the rows waiting on Mac in
`docs/platform-sync.md`. This spec only orders the work and maps files; it repeats neither.

## Part A: structure (no behaviour change)

Every piece is moves and splits only: `git mv`, then fix nothing but what the move breaks. The build collects
`Sources/**/*.swift` with `find`, so moves need no build-list edit. Check after every piece:
`BIN_ONLY=1 bash scripts/build-mac.sh` (compiles, installs nothing). No changeset (pure refactor).

### Target tree of `apps/mac/Sources`

```
App/                 MaControlApp
Core/                ServerConnection (transport only), SocketLink, ServerLauncher, ServerClock, DebugReporter, PerfProbe
Contract/            Codable mirror only, no logic
  AppState.swift       the state type and its decoding
  Route.swift
  Actions/             one file per action type (from UiActionTypes.swift)
  Nodes/               one file per node type + Node.swift (the enum and its decoder) (from UiLayout.swift)
Store/               client state and logic, no views, testable
  StatePatch.swift     patch apply / rev (out of ServerConnection)
  Bind.swift           bind / show / locked / source resolution (out of AppState.swift)
  LayoutCache.swift    page cache, watch / unwatch, instantiate (out of ServerConnection + UiLayout)
  SessionDraft.swift, TimerModel.swift, Format.swift (remaining, clock, formatValue, formatBucket)
Renderer/
  NodeView.swift       dispatcher only: a switch on the node type
  Atoms/               StatusNode, SettingSwitchNode, SettingSelectNode, PendingSelect, SliderControl, ControlView,
                       TextNode, NoticeNode, QrNode, DonutNode, ChartNode, InputNodes, ItemToolButton, SortPicker
  Molecules/           SectionNode, ModalSection, SectionActions, MenuOf, RowNode, TileNode, ButtonsNode, ListNode,
                       ItemNode, ItemsNode, DrillListNode, PickerNode, TabsNode, TimerNode, TimerView, PageNodes,
                       Form/ (FormFields, FieldError), Debug/ (DebugNodes)
  Actions/             RunAction (no markup), SduiOpen, environment keys (motion, skeleton)
Shell/               AppShell, PageWindows, PageWaiting, Appearance, ThemeBoot, TimerSection, TimerSound
  Navigation/          SidebarSections (from Lib/; owner: the macontrol-navigation agent), PageBanner (from Lib/)
UI/                  Umbra.swift (the one import point) + TEMP shims of lib pieces, each file headed
                     `// TEMP umbra shim — target: Umbra/<Layer>/<Name>`
  Atoms/               Primitives, DurationField, FlipClock, WheelText, Ticking
  Molecules/           Picker, QrImageCard, JsonViewer, MasterDetail
Dock/
Vendor/Umbra, Vendor/DevIndicator   untouched
```

`Ui/` → `UI/` and `Lib/` → gone. macOS has a case-insensitive disk: rename in two steps (`git mv Ui UI.tmp && git mv
UI.tmp UI`).

### Pieces, in order

1. **A1 Folders.** The moves of whole files above (App, Core, Lib → Shell/Navigation, Ui → UI/Atoms|Molecules, Sdui →
   Renderer + Store for the files that move whole: SessionDraft, TimerModel, FlipClock, WheelText, FormFields,
   FieldError, DebugNodes, ItemsNode, InputNodes, RunAction). TEMP headers on the UI shims.
2. **A2 NodeView.** `Sdui/NodeView.swift` (≈1000 lines) split one struct per file into Renderer/Atoms|Molecules as
   listed; free functions to `Store/Format.swift`; environment keys to `Renderer/Actions/Environment.swift`;
   `Ticking` + `PausableSchedule` to `UI/Atoms/Ticking.swift`. `NodeView.swift` keeps only the dispatcher.
3. **A3 Contract.** `UiLayout.swift` (≈1200) and `UiActionTypes.swift` (≈360) split one node / action type per file.
   Instantiation and cache logic found inside `UiLayout.swift` go to `Store/LayoutCache.swift`.
4. **A4 State out of views and transport.** From `AppState.swift`: bind / show / source resolution → `Store/Bind.swift`.
   From `ServerConnection.swift`: patch apply → `Store/StatePatch.swift`, page cache and watch → `Store/LayoutCache.swift`;
   `ServerConnection` keeps sending, receiving and routing messages. Same behaviour; the audit fixes come in Part B.
5. **A5 Check.** No Swift file in `Sources` (outside Vendor) over ≈300 lines, except the contract node decoder; every
   `UI/` file has the TEMP header; `macontrol-swift-reviewer` on the diff; `graphify update .`.

## Part B: parity with the web

After Part A is merged. Each piece has its own commit, a changeset in Ukrainian and its row in
`docs/platform-sync.md` set to «є» for Mac. The Mac app is built and installed only with the owner's yes for that build.

| # | Piece | Source | Owner of the code |
|---|---|---|---|
| B1 | Atomic patch apply, resync barrier, notFound eviction and unavailable state, socket writes on a bounded queue | audit step 3 | Store/, Core/ |
| B2 | Input drafts kept until accepted, form identity, pending per control with the request outcome, dismissal rollback, slider / input / tabs follow remote values | audit step 4 | Store/, Renderer/ |
| B3 | Navigation: `navOf` and `NavHeader` as on the web, one level in the sidebar, no `tab`, muted / status pages | sync rows 15.12, audit step 5 | macontrol-navigation agent |
| B4 | History and log nodes read `data` from `query.part` (step 4б.6) | sync row 15.12 | Renderer/, Store/ |
| B5 | Auth on every action button, Touch ID buttons, proof lifecycle, sorting fields, QR expiry | sync row 12.12, audit step 6 | Renderer/Actions, Store/ |
| B6 | Flip hinge and generation, server clock smoothing, countdown end | audit step 7 | UI/Atoms/FlipClock, Store/ |
| B7 | Patch re-render by dependencies, window cache release, motion gates, error copy, unknown nodes | audit step 8 | Store/, Renderer/ |

Audit steps 1–2 (server Start admission, conditions over several values) are server and contract work, done apart.

## Part C: the lib

The Umbra package itself (`~/projects/umbra-ui/packages/swift`) still groups by category (Controls, Layout,
Feedback …). Moving it onto the layers of `swift-umbra-ui` and taking the app's TEMP shims in is the
umbra-ui-maintainer's work in that repo, released as one version; the app then re-vendors it and deletes the shims.
`Vendor/Umbra` is never edited in this repo.
