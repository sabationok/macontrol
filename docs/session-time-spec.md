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

- ~~Order in the card: tabs → timer → the active tab's row~~ and ~~`UiTabs.shared`~~: replaced at 14:00, below.

**Timer above, as its own block (owner, 2026-12-16 14:00, replaces the order above).** «Таймер тут загальний був і
є. А таби — це зміна секції, а не зміна пейджі. Секція під таймером.» The timer belongs to the page, not to a tab:
it is its own section at the very top of the page (after the status notices), with no title. The card under it starts
with the «Період | Час» tabs (kind 3), then the active tab's row, «Додати», start switches, advanced settings, buttons.
`UiTabs.shared` is removed from the contract and every client: nothing else used it.

### Three switches, the look follows the place (owner, 2026-12-16 13:34–13:35, replaces the `look` field)

The look of a switch is decided by where it stands, never by a node field (`UiTabs.look`, added at 13:29, is removed):

1. **A block's own state** (stats «Година | День | Тиждень» in a card head): the pill in the head, it may be a
   smaller size (`sm`).
2. **Page navigation** (the shell's underlined tab row of a page): starts at the **left**, in line with the crumbs
   (owner, 2026-12-16 17:10: centring was said about segmented button groups, not the navigation tabs).
3. **Tabs inside a section** (a `UiTabs` in a section, e.g. «Період | Час»): their own row at the top of the section, with **no background of its own** (owner, 2026-12-16 17:14,
   repeated: a tab row is never darker than what it sits on), the pill always **centred and stretched to the row's width** (items share it equally).
   More than 5 items or no room → the select, as everywhere.

4. **A page-wide switch that is not navigation** (a `UiTabs` at page level, e.g. a stats page's «Сьогодні | Дні |
   Тижні | Місяці» above all sections; owner 13:38, with a screenshot): at the top of the page, **centred, with no row
   background**. Its width is either the page width or the width of its content, depending on how many items there are
   and how long they are (the renderer decides; it never hugs the left edge).

The plan tabs are kind 3: the head row of the card, stretched; the timer is the block above the card.

Not done when written: the timer block (server), `shared` out of contract and web; Mac kinds 1–3
(Mac build only with the owner's yes).

### Switch look by its function, as a layout (owner, 2026-12-16 14:17, voice)

The look of a switch follows what it does, and each kind is a **layout** that owns its switch, never a switch inserted
by hand into some block:

- **Filter** (a filter section the page composes itself): its own row with no darker background (owner 17:14), the label on the left
  and the tabs (2–4 options) on the right. Filters are composed per page; there is no single filter layout.
- **Section change** (kind 3): the section layout carries its switch as its first row, stretched to the row's full
  width and centred.
- **Page navigation** (kind 2): a page-navigation layout with the tabs at the left, under the crumbs; never pushed inside a block.
- Kinds 1 (block state) and 4 (page-wide switch) stay as above.
- **Stats period is a filter** (owner, 2026-12-16 17:11, on the Telegram › Бот › Статистика screenshot): the stats
  page's «Сьогодні | Дні | Тижні | Місяці» is a filter, not a centred page-wide switch. Contract: `UiTabs.label?`
  (content, not look). A page-level `tabs` with a `label` renders as the filter row (no row background, label left,
  pill right, sticky as before); without a label it stays kind 4. `buildStatsPage` sends `label: 'Період'`.
  Web and server first; Mac `TabsNode.swift` waits (another session's uncommitted edits there).
- **Width of a centred switch** (owner, 2026-12-16 14:32, on the Mac screenshot): section change (kind 3), page
  navigation (kind 2) and the page-wide switch (kind 4) are always centred; their width is `fit` (the content's width)
  or `fill` (the row's width), picked by the renderer from the number of items and the length of their labels, never
  sent by the server. A left-aligned small pill (Mac build of 16.12 morning) is wrong for kinds 2–4.
