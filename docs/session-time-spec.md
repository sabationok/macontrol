# Session time: «Додати» and «До» on the session card

Owner, 2026-12-16: the mockup `docs/mockups/awake-extend-until.png` is approved. The idea comes from Vorssaint.
Applies to both modules on the shared session card (`apps/agent/src/modules/helpers/session-card.ts`): Awake
«Не спати до» and Sleeper «Заснути о».

## Behaviour

Owner, 2026-12-16 (later the same day, overrides the mockup): chips `+15 хв`, `+20 хв`, `+30 хв`; the «До» row on the
session card is dropped, because the plan already has its own «Час» tab, and that tab gets the wheel time selector.

**«Додати» row.** One row with a `choice` control: chips `+15 хв`, `+20 хв`, `+30 хв`, each with its own `extend` action.
- Shown while a session runs or is paused (`show` by the session phase), once for the whole row.
- Endless session (∞): decided 2026-12-16, not built. No endless session exists today, so there is no disabled state
  and no `isEndless` guard in the code; both come back with the feature.
- Running: the end moves later by N minutes.
- Paused: the remainder grows by N minutes.

**«До» row.** Dropped (owner, 2026-12-16): the end time is chosen in the «Час» tab of the plan. The `endAt` command
and whatever only the row used (state paths, row props, DTO, tests) go away with it.

**«Час» tab on the plan.** The `draft.until` select (48 half-hour options, `UNTIL_OPTIONS`) becomes the same time field,
minute precision. Its value format `HH:MM` stays, so stored drafts survive.

**Time field popover**, a new lib component:
- Header: the title («До») and the typed value.
- Two wheels, hours and minutes, each scrolled on its own by mouse or trackpad.
- Footer: «Сьогодні · 59 хв» or «Завтра · 23 г 10 хв», and the confirm button.
  - Confirm button with no session: «Почати», which starts the session until that time.
  - Confirm button while a session runs: «Змінити».

**Wheel look** (owner 2026-12-16: «такий як у Vorssaint, з крутилкою, у наших стилях»; reference: the owner's
Vorssaint screenshot of 2026-12-16 01:33). The first build was a plain scroll list of small numbers; it becomes a drum:
- Each wheel shows three rows: the one before, the picked one, the one after. Hours and minutes stand side by side with
  a «:» between them.
- The picked row sits on a fixed tile (accent-soft fill, medium radius) in big accent digits (about 36 px, semibold,
  tabular). The rows above and below are smaller and dimmed; a click on one picks it.
- Scrolling by mouse wheel or trackpad turns the drum one row per step and snaps; the numbers wrap (23 → 00, 59 → 00),
  like the keyboard.
- Header: the title on the left, the typed value on the right as a small pill whose active segment is highlighted.
- Same on the web (`TimeField`) and the Mac (`TimeField`, `TimeWheel`); tokens only, no new colours.

Time field keyboard:

| Key | What it does |
|---|---|
| Digits | Type into the active segment; after two digits the cursor moves to minutes. |
| ↑ / ↓ | One step up or down. |
| Tab | Move between segments. |
| Enter | Confirm. |
| Esc | Close. |

## Owners

**Server** (`mac-sessions.service.ts`):
- Command `extend` (value: minutes, one of 15 | 20 | 30). `endAt` is removed with the «До» row.
- Both follow the `_resume` pattern:
  - change `until` / `sleepAt`, or `remainingSeconds` when paused;
  - set a new `guardRev`;
  - `_saveSession`, a log line, `_publish`.
- Both are rejected:
  - with no session;
  - when a value is invalid: the bot handler validates through `ExtendSessionDto` / `EndAtSessionDto`
    (`apps/agent/src/mac-sessions/dto`) before the command queue and answers error code `INVALID_VALUE`,
    which reaches the client; the service no longer logs and returns silently.
- «In the past» and «more than 24 h ahead» cannot happen by construction (decision, not omission):
  `extend` takes only 15 | 20 | 30 minutes, and `endAt` always resolves through `nextOccurrence`, which returns
  a time in (now, now + 24 h].
- The day caption is the server's: `<module>.view.endAt` (`HH:MM`), `<module>.view.endDay` (`today` | `tomorrow` | null)
  and `<module>.view.endIn` (minutes, null without a session) are computed on the server clock for the CURRENT end
  of the session (`sessionEndView`, `helpers/format-clock.ts`).
- The client sends only the minutes or the typed time. The server computes the end; the guard gets it with the next snapshot.
- Actions are routed like `pause` / `resume`.
- The bot and the Dock menu are not touched in this task.

**Contract** (`packages/contracts`):
- A setting / input kind `time` (value `HH:MM`) for the field.
- A row control `choice` (`options: { id, label, action }[]`) for the chips; the row keeps its label, icon and `show` once.
- The «До» row is a `time` control whose change sends the `endAt` action.
- `confirmLabel?` on `UiInput` and `UiFormField` (the `time` control had it): the confirm button text comes from the
  server («Зберегти» for an input, «Обрати» for a form field, «Змінити» on the «До» row), never from the client.

**Web:**
- The component `TimeField` goes into `apps/web/src/ui-shim` as a TEMP umbra shim. Upstream to `@sabationok/umbra-ui` later, in a batch.
- The SDUI renderer draws the `time` input with it.
- The caption «Сьогодні / Завтра · N» of the saved end comes from the server (`endDay`, `endIn`). The client counts it
  itself only as a local preview of a typed, not yet saved value.

**Mac:**
- The same `TimeField` (header, two wheels, footer, keyboard) as a shim in `apps/mac/Sources/UI/Molecules`, plus the
  `time` input / form field in the renderer for the «Час» tab, and the `choice` row control for the chips.
- Done after the Mac structure PR (`docs/mac-structure-spec.md`) is merged, so the files land in their new places.

## Done when

- Server unit tests for `extend` (running, paused, no session) and `endAt` (later today, rolls to tomorrow, bad value gives `INVALID_VALUE` for Awake and Sleeper).
- The web shows both rows and the field on Awake and Sleeper. Checked on the local static web (`pnpm agent:dev:web`).
- One changeset in Ukrainian and a row in `docs/platform-sync.md` (web є, Mac чекає).

## Open questions

- Mac decodes an unknown control badly (a decode failure may drop the whole page); its decoder must tolerate unknown
  controls before `time` and `choice` ship there (Mac session).
- Endless session: how ∞ is started and shown is decided 2026-12-16 and not built; then the «Додати» / «До» rows get
  a disabled state with the hint «Безстрокова сесія».
- Closed: chips as a separate `buttons` node versus a row control; resolved by the `choice` control.

## Card order and the plan tabs (owner, 2026-12-16 13:29)

The owner's correction after the tabs placement check moved the timer under the «Період | Час» switch and drew the
switch as a segmented pill on the left:

- «Період | Час» are **in-page tabs**, not a segmented mode switch: they swap what is set (a duration or a time of
  day), not how the same content is shown. They stand at the top of the card, **centred, without a background**
  (the underlined tab row, `NavTabs` / `ChoiceNavTabs`), as the page's inner navigation. More than 5 items or no room
  → the select, as everywhere.
- Order in the card: tabs → timer → the active tab's row («Тривалість» or «Час») → «Додати» → start switches →
  advanced settings → buttons. The timer is the same in both tabs.
- Contract: `UiTabs.shared?: UiNode[]` — nodes shown under the tab row and above the active tab's children, the same
  for every tab (the timer here). The tabs placement check stays as it is (tabs first in the section).
- Look: `UiTabs.look?: 'tabs' | 'segmented'` (default `segmented`, today's look, so the other tabs nodes do not
  change). `tabs` — the tab row, centred, no background: the switch swaps what the block holds. `segmented` — the pill:
  the same content shown another way (stats period, battery / charger variants). The plan tabs on Awake and the sleep
  timer send `look: 'tabs'`; every client draws it the same way.

Not done when written: contract field, server order (Awake, Sleeper), web look and `shared`, Mac look and `shared`
(Mac build only with the owner's yes).
