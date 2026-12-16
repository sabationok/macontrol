# Session time: «Додати» and «До» on the session card

Owner, 2026-12-16: the mockup `docs/mockups/awake-extend-until.png` is approved. The idea comes from Vorssaint.
Applies to both modules on the shared session card (`apps/agent/src/modules/helpers/session-card.ts`): Awake
«Не спати до» and Sleeper «Заснути о».

## Behaviour

**«Додати» row.** One row with a `choice` control: chips `+15 хв`, `+30 хв`, `+1 г`, `+2 г`, each with its own `extend` action.
- Shown while a session runs or is paused (`show` by the session phase), once for the whole row.
- Endless session (∞): decided 2026-12-16, not built. No endless session exists today, so there is no disabled state
  and no `isEndless` guard in the code; both come back with the feature.
- Running: the end moves later by N minutes.
- Paused: the remainder grows by N minutes.

**«До» row.** A time field (`HH:MM`) set to the session's current end.
- Confirming sets the end to the next such time: today if it is still ahead, otherwise tomorrow.
- Same visibility as «Додати».

**«Час» tab on the plan.** The `draft.until` select (48 half-hour options, `UNTIL_OPTIONS`) becomes the same time field,
minute precision. Its value format `HH:MM` stays, so stored drafts survive.

**Time field popover**, a new lib component:
- Header: the title («До») and the typed value.
- Two wheels, hours and minutes, each scrolled on its own by mouse or trackpad.
- Footer: «Сьогодні · 59 хв» or «Завтра · 23 г 10 хв», and the confirm button.
  - Confirm button with no session: «Почати», which starts the session until that time.
  - Confirm button while a session runs: «Змінити».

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
- New commands `extend` (value: minutes, one of 15 | 30 | 60 | 120) and `endAt` (value: `HH:MM`).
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
  `extend` takes only 15 | 30 | 60 | 120 minutes, and `endAt` always resolves through `nextOccurrence`, which returns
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
- The same `TimeField` as a shim in `apps/mac/Sources/UI/Molecules`, plus the `time` input in the renderer.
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
