# Telegram: Бот і Менеджер

Approved by the owner on 2026-12-12. Mockup: `docs/mockups/telegram-bot-manager.{html,png}`.

## Owner, 2026-12-15: three levels, no «Огляд» tabs

- **Telegram** (sidebar item, its own page): the general Telegram settings — connection (API key, owner chat) and
  the like. It no longer repeats Bot's content.
- **Бот** and **Менеджер**: its children, the only entries under Telegram in the sidebar.
- Everything under Бот and Менеджер lives only on their pages: crumbs `Telegram › Бот` and one tab row of Bot's
  (or Manager's) children. What the lists below call «Огляд» is the page of Бот / Менеджер itself, not a tab.
- «Підключення» moves from Бот › Налаштування to the Telegram page.
- Navigation model: `docs/shell-layout-spec.md` § «Navigation».

## Sections and tabs

The sidebar entry is Telegram, with two sections. The separate «Групи» item leaves the menu.

- **Бот** is the private chat with the bot. Tabs:
  - **Огляд**:
    - «Інфо»: polling and the bot's name;
    - «Власник»: the owner chat and its state.
  - **Чати**: other private chats. A DrillList: list → chat in the same block.
  - **Команди**.
  - **Сповіщення**: what goes to a private chat. Sources are a DrillList, not a segmented bar.
  - **Статистика**.
  - **Налаштування**:
    - «Підключення»: API key and owner chat;
    - «Головна»: the menu button (see below).
- **Менеджер** covers groups, topics and publishing. Tabs:
  - **Огляд**: «Куди публікувати», «Права бота», «Доставка».
  - **Групи**: the list. The active / inactive / requests segment stays.
  - **Топіки**: one per module that asked for its own topic, plus the general topic.
  - **Сповіщення**: what goes to group topics.
  - **Статистика**.

## Module manifest: neutral, per place

The field `notifications?: TelegramNotificationSource` (`apps/agent/src/modules/types/module-manifest.ts`) becomes a neutral
`messaging` part. Telegram (and later Discord) builds its pages from it. No module knows a messenger.

```ts
interface ModuleMessaging {
  events?: MessagingEventDef[];     // id, label, importance, places, defaults
  commands?: MessagingCommandDef[]; // name, label, places
  topic?: { title: string; icon?: string }; // asks for its own topic in a group
}
type MessagingPlace = 'chat' | 'topic';     // chat = private chat with the bot, topic = the module's topic (or general)
// event: places: MessagingPlace[]  (where it may go), defaults: Partial<Record<MessagingPlace, boolean>>
// command: places: MessagingPlace[] (where it is offered and accepted)
```

- An event that is not allowed in a place never appears on that place's pages and is never sent there. For
  example, a login code is `places: ['chat']`.
- The owner switches every allowed event per place: «Бот → Сповіщення» for the chat, «Менеджер → Сповіщення» for
  topics. A changed value shows its default under it.
- The bot offers and accepts a command only where its `places` say. Each module topic gets its own command list
  (`setMyCommands` with scope chat + topic is not available in Telegram, so a topic gets a pinned keyboard message
  with its commands instead).
- A module without `topic` sends its topic events to the general topic.
- The old `privateOnly`, `viaMac` and `tabOf` map to this form. The migration is one module at a time; the old
  field is removed once the last module moves.

## Chats and login confirmation

- Chat state is one of Дозволено · Ігнорується · Заблоковано. It is managed from the chat's «•••» menu, which offers
  the other two states. «Дозволити» needs a password or Touch ID, the same as approving a device.
- **Підтвердження входу is a switch per chat, not per bot.** For the owner chat it is off by default, so the owner
  logs in without confirmation. For every other chat it is on by default.
- In a group, a command runs only for the owner or a chat in the «Дозволено» state. Commands from anyone else are
  ignored.

## Bot settings (Підключення)

- The API key and the owner chat move from `~/.config/awake/telegram.env` into the server's secret store. The file
  stays a fallback until the move is done.
- The key is never shown, only «задано · змінено <time>».
- «Замінити…» and «Змінити…» work only in the Mac app, with a password or Touch ID. On the web the rows are visible
  but the buttons are grey.

## Головна (owner, 2026-12-12)

Root cause: Telegram's menu button is either the command list or a web app. On 2026-12-10 it was set to `web_app`
«Web UI» (`telegram-bot.service.ts` `_setMenuButton`), so the command list became unreachable from the chat.

- **Home screen.** `/start` and the button «🏠 Головна» open one home message. It holds:
  - the modules' chat commands as buttons, from the manifests (`places` includes `chat`);
  - «Web UI» as a `web_app` button.
- **«🏠 Головна» on every screen.** It goes into the last row of every bot screen keyboard, next to «Оновити». This
  is done in the one place that builds screen keyboards, never per command.
- **Edit only the last message (owner, 2026-12-12).** A button press, «Оновити» or «Головна» on a message that is not
  the last message of its chat (or topic) sends a new message instead of editing the old one. The old one stays as it
  was. The bot keeps the last message id per chat and topic, taken from every incoming and outgoing message.
- **The menu button is a setting.** `telegram.bot.menuButton`: `web` | `commands`, default `web`. It sits in
  «Бот → Налаштування → Головна».

## Lib: DrillList

TODO(parity): Umbra DrillList

A block with its own navigation inside it: a list → a click → the item's content in the same block, with «‹ Назад»
in its head. The page and the tabs do not change. It is a lib component, built first in the web lib
(`@sabationok/umbra-ui`, shimmed in the app first) and in Umbra. The server sends only the items and their content.
It is used by «Чати» and both «Сповіщення» tabs.

## Order of work (Codex, small pieces)

1. The home screen, «Головна» on every screen keyboard, edit-only-the-last, plus the menu button setting. It is server only and
   unblocks the owner today.
2. DrillList in the web lib shim, then the SDUI node.
3. The manifest `messaging` part, the host mapping and the migration of the first module (Awake).
4. Places on Telegram pages: Бот / Менеджер sections and tabs, per-place switches.
5. Chats: state, the menu, the per-chat login confirmation.
6. Bot settings: secrets in the store, replace in the Mac app only.
7. Commands per topic: a pinned keyboard per module topic.
