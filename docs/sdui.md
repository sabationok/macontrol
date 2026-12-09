# SDUI у MaControl — project spec

Локальні особливості для глобального скіла `sdui` (`~/.claude/skills/sdui/SKILL.md`) і агента `sdui-developer`. Загальні
правила (шари, таблиця вузлів, патчі, лінь, кеш, `bind` / `show`, контекст дії, застаріле дерево, роути) — лише в
скілі; тут тільки MaControl. Де цей файл конкретніший, він важить більше.

## 1. Клієнти й канали

| клієнт | індекс / сторінки / стейт |
|---|---|
| Mac-аппка (`mac/`) | JSON lines через `~/Library/Application Support/MaControl/server.sock`; стейт: `state.full` при підключенні й на `state.get`, далі `state.patch`; тости `notify` |
| Web UI локально / Tailscale (`web/`, `BUILD_TARGET=local`) | API агента на тому ж origin; статичний експорт, який роздає express агента; стейт і тости — NDJSON `GET /api/ui/live` (повний `GET /api/ui/state`) |
| Web UI на Vercel (`web/`, `*.vercel.ts(x)`) | Upstash, лише читання; керування — тільки в локальному Web UI; стейт — ключ `state` (scope all) через `/api/ui/state` раз на 5 с |
| Telegram-бот | екрани з тих самих `@Bot` / роутів, по одному на callback |

## 2. Карта (2026-11-28)

| що | де |
|---|---|
| Контракт UI на дроті (`UiShell`, `UiPageLayout`, `UiNodeRow`, scope, actions) | `contracts/src/ui.ts`; ключі сховища `STORE_STAGE_PREFIX` / `STORE_UI_KEYS` — `contracts/src/store.ts`; повідомлення Mac — `contracts/src/index.ts`; relay — `contracts/src/relay.ts` |
| Збирання: індекс і сторінка за `id` + scope-фільтр | `agent/src/modules/modules.service.ts` (`buildShell`, `buildPage`, `buildAll`); модулі пишуть вкладені `UiPage` / `UiNode` у `MacModule.pages(ctx)`, на дріт вони йдуть лише через `normalizePage` (`agent/src/modules/helpers/normalize-page.ts`: id рядка `<сторінка>.<вузол>`, `rev` = sha1 рядків) |
| HTTP локально | `agent/src/modules/ui.controller.ts`: `GET /api/ui/shell`, `GET /api/ui/pages/:pageId` (ETag `"local:<rev>"`, `304`, `private, no-cache` — `helpers/send-cached.ts`), `POST /api/ui/events` |
| Роутер (дії, екрани бота) | `agent/src/bot/` (`@Bot`, `@BotAction`, `@BotScreen`, `BotRouterService`) |
| Канал Mac | `agent/src/modules/mac-ui.listener.ts` + `agent/src/mac-bridge/`: `shell` при підключенні й зміні; `layout.get {pageId, ifRev}` → `layout.page` / `layout.notModified` / `layout.notFound`; останні 4 відкриті сторінки отримують зміни |
| Меню Dock (Mac) | сторінка `dock` (scope mac, не в індексі й не в Upstash): `MacModule.dockMenu(ctx)` → секція на модуль у `ModulesService._dockPage`; `MacUiListener` не витісняє її з відкритих; аппка — `mac/Sources/Dock/DockMenu.swift` (`timer` / `row` → сірий рядок, кнопка → пункт; кнопка-посилання `UiLinkButton.href` відкриває браузер, агентові нічого не йде; адресу дає лише сервер, тільки http(s) — `isLinkHref`) плюс своя секція «Інфо» (паспорт збірки, сервер) |
| Канал Web UI | `agent/src/web-ui/` |
| Upstash: публікація + пульс | `agent/src/presence/services/ui-sync.service.ts`: `macontrol:ui:shell` + `macontrol:ui:page:<id>`, пишуться лише сторінки зі зміненим `rev`, зниклі видаляються |
| Relay (webhooxy) | `agent/src/relay/services/relay-host/`: viewer просить `shell` / `page`, host розсилає `revs` |
| Читання на Vercel | `web/src/app/api/ui/shell/route.ts`, `web/src/app/api/ui/pages/[pageId]/route.ts` (без `qr` і `copy`, ETag `"all:<ns>:<rev>"`), `web/src/demo/` |
| Web рантайм | дані `web/src/live/use-ui-layout.ts` (індекс + сторінка на екрані, `If-None-Match`); рядки → вузли сторінки `web/src/sdui/page-layout.ts`; рендер `web/src/sdui/node-view.tsx`; роутинг `web/src/shell/app-shell.tsx`; компоненти лише з `@sabationok/umbra-ui` |
| Mac рантайм | `mac/Sources/Contract/UiLayout.swift` (`UiShell`, `UiPageLayout.renderNodes(state:)`), `mac/Sources/Contract/AppState.swift` (патч, `show`, `bind` над JSON), `mac/Sources/Core/ServerConnection.swift` (`open(pageId)`, копія AppState, тости), `mac/Sources/Sdui/`; компоненти з Umbra |
| AppState (власник) | `agent/src/app-state/`: `AppStateService` (збирання, дифф, `rev`, `full(scope)` / `patchFor`), мапа «гілка → scope» `constants/state-branch-scopes.ts`, Mac — `listeners/mac-state.listener.ts`, web — `app-state.controller.ts`, тости — `UiNotifyService` + `listeners/session-notify.listener.ts`; Upstash — `ui-sync.service.ts` |
| Web стейт | `web/src/sdui/app-state-store.ts` (стор поза React, `useAppState`), `web/src/live/use-live-state.ts` (канал, перепідключення на пропуск `rev`), `layoutNodes(layout, state)` у `web/src/sdui/page-layout.ts` |

## 3. Scope

`web` (Vercel теж) | `local` (Web UI агента, Mac) | `mac` (лише Mac-аппка: «Надати…», grant / revoke). Сервер
відмовляє в mac-діях з будь-якого іншого джерела. Vercel не отримує локальних гілок (адреси, ключі, `local`).

## 4. Погоджені відхилення

- **Хеш-роутинг** у web (`/app/#pageId`): одна статична сторінка в експорті, без редіректів (поки owner не вирішив
  інакше; чисті URL — відкрите питання).
- **Тема** належить кожному клієнту (owner, 2026-11-27): web `localStorage macontrol:theme`, Mac `UserDefaults theme`.
- **Вкладки «Налаштувань» від сервера, вміст «Вигляду» від клієнта** (owner, 2026-12-08; правило «one subject per
  page» зі скіла `sdui`): сервер дає `settings` з `tab: 'Загальні'` і дочірню системну сторінку `settings-appearance`
  «Вигляд» (`parent: 'settings'`, без вузлів). Її вміст (тема, акцент, фон, скло, таймер) малює кожен клієнт сам за id
  (web `apps/web/src/shell/client-pages.tsx`, Mac `AppShell.swift`). На stage preview інтерцептор так само додає
  `settings-preview` «Прев'ю» (`apps/web/src/mocks/preview-settings-page.ts`). Назви вкладок клієнт не вигадує.
- **Vercel тільки читає**: дій звідти немає; пульс агента `macontrol:ui:alive` з налаштування «Пульс для Vercel».
- Назви від сервера: `shell.modules[].title`, `page.title` (`CLAUDE.md`).
- **Індекс і сторінки під `/api/ui/…`**, не `/ui/…`: решта API агента теж під `/api`.
- **`rev` індексу — рядок** (sha1 змісту), як і `rev` сторінки, не лічильник: не скидається з рестартом сервера.
- **`layout.notFound {pageId}`** на Mac-каналі: сторінки немає (модуль вимкнули), аппка не чекає вічно.
- **`rev` стейту — лічильник** (+1 на патч, пропуск → `state.full`), на відміну від `rev` індексу і сторінки.
  Після рестарту сервера знову з 1: клієнт бачить пропуск і бере повний.
- **`show { path, when | unless }`** замість лише `when[]`: «видно, поки сесія йде» = `unless: ['null']`, без
  окремого похідного boolean на кожну гілку-обʼєкт. **`bind { props }`** (`defineProps`) — значення стейту в пропи
  вузла як є (кінець і початок таймера); `UiTimer.untilCaption` — підпис «<текст> HH:MM» рахує рендерер з `until`.
- **Вузол з `show` / `bind { props }` без статичного значення**: таймер сесії не несе `until` у layout, інакше
  layout мінявся б на кожен старт / стоп. Усі клієнти MaControl уже рахують стейт; клієнт без стейту побачить обидва
  варіанти.
- **Контрол налаштування читає там, куди пише** (owner, 2026-12-05): перемикач, список, поле, рядок з
  `control.setting` і вкладки з `setting` не несуть ні значення, ні `bind`. Адресу дає `settingStatePath(ref)`:
  `modules.<m>.<key>`; з `target: 'session'` — `sessionSettings.<m>.<key>` (`{ value, hint }`, ключ уже з `Battery`);
  з `power: 'current'` — `sessionSettingsNow.<m>.<key>` (поточне джерело, сервер сам додає `Battery` при записі).
  `resolveNodeProps` (web) і `AppStateJSON.resolve` (Mac) кладуть значення й підпис у пропи. Зміна налаштування,
  перевизначення сесії чи джерела живлення — лише `state.patch`, `rev` сторінки не міняється. Перемикач
  «Від мережі | Від акумулятора» стоїть на `live.system.powerTab`, підпис «· зараз» — `bind` вкладки на
  `live.system.powerTabsNow.<ac|battery>`.
- **Нових значень у строгих enum Swift не додаємо**: `UiButton.variant` лишився `filled | plain | destructive`, бо
  Mac декодує його строго; нові дії йдуть через `UiMenuItem` (`default | accent | warn | danger`, невідомий → `default`).
- **`UiNotice.dismiss?: UiAction`** замість `closable` (є дія — є хрестик); `once` / `remind` не в контракті — сервер
  сам вирішує, чи слати вузол.
- **Дії розв'язує сервер** (owner, 2026-11-27, варіант A): сторінка шле вже відфільтрований за станом список
  `UiMenuItem`, без `when`; стан — з timestamp-колонок (`revokedAt`, `disabledAt`, `dismissedAt`). Пункт `scope: 'mac'`
  у web видно сірим з `hint`, сервер його відхиляє з не-Mac джерела. Будує пункти лише
  `agent/src/modules/helpers/menu-item.ts`.
- **Обмеження Mac-рендерера**: `sendUiEvent` не повертає результату (форма закривається одразу, помилку сервер
  показує станом сторінки); `UiNotice.sticky` у `Form` не працює — сповіщення в потоці.
- **Модель довіри Web ↔ Mac** (рішення): секрети на web не потрапляють; на кожну web-сесію Mac генерує HMAC-ключ `S`,
  обгорнутий ключем з пароля (Argon2id), `S` лише в пам'яті вкладки; кліки = тіло + `ts` + `nonce` + `HMAC(S)`, вікно
  ±N хв, повтори відкидаються; «Завершити» сесію = `revokedAt` на `S`. Без `S` web бачить лише статуси й маски, дії
  зміни сірі («розблокуйте сесію») і відхиляються сервером.

- **Префікси сховища** (owner, 2026-12-03): агент публікує індекс, сторінки, стан і пульс у свій префікс сховища
  сайту (`STORE_STAGE_PREFIX[stage]`, ключі `STORE_UI_KEYS`), через виконавця сайту, без прямого доступу до Upstash.
  Деплой сайту читає лише префікс свого `STAGE`. Деталі — `docs/web-connect-spec.md`, розділ 4б.

## 5. Перехід

Рішення owner (2026-11-28): дерев більше немає, усе на індексі — вузли за `id` з `children` і `parentId`.

- [x] Стабільний серверний `id` вузла (`<сторінка>.<вузол>`), дріт `UiShell` + `UiPageLayout` з `rev`, усі канали
  з таблиці 1 (Mac `shell` + `layout.get`, `/api/ui/…` з ETag / 304, Upstash ключ на сторінку, Vercel, relay
  `shell` / `page` / `revs`). Клієнти збирають вузли лише сторінки на екрані.
- [x] Контракт `AppState`, `bind` / `show`, `defineBind` / `defineValueBind`, `applyStatePatch`, фікстури
  `contracts/fixtures/state/` (866c36a). Сервер `bind` і патчі стейту ще не шле.
- [x] Крок 1, перший зріз (2026-11-28): `AppStateService` (сесії, система, дозволи, налаштування модулів; одна
  мапа «гілка → scope»), `state.full` / `state.patch` по Mac socket і NDJSON `/api/ui/live`, ключ Upstash `state` +
  `/api/ui/state` на Vercel, `show` / `bind` у рантаймах web і Mac, тости сервера `notify` в обох. Сторінки Awake
  «Сесія» і Sleeper на `show` / `bind` (layout не залежить від `mac.active`: старт / стоп не міняють `rev`), рядок
  «Сон» (і на «Стан Mac»), перемикачі налаштувань модулів несуть `bind` на `modules.*`.
- [x] Вузли дій: `UiMenuItem`, `UiForm`, `item`, `notice`, `separator`, `UiSection.status / actions`, `UiTabs.sticky`;
  рендерери web (`web/src/sdui`) і Mac (`mac/Sources/Sdui`, `mac/Sources/Contract/UiActionTypes.swift`); сторінки
  Дозволи, Пристрої, Мережі, Пароль, Групи, Топіки, Tailscale, Поруч на `item` / `notice`.

Далі, по черзі (правила — у розділах скіла, тут лише що і де):

1. **Стейт і `bind`** — скіл «State, bind, show». Зроблено перший зріз (вище). Далі: «Дозволи» (sudoers і два
   «Надати…» на `permissions.*`), батарея / температура на «Сесії» і «Стані Mac» (зараз ще в layout, тож `rev`
   сторінки міняється з ними), системні слайдери (`system.volume` / `brightness`); таймер
   «Старт — до HH:MM» без сесії ще рахує сервер від `now` (layout міняється раз на хвилину). Pending 10 с. Перезбирання раз на 5 с у `ui-sync.service.ts` прибрано (2026-12-05); значення налаштувань у layout більше
   немає (2026-12-05, «читає там, куди пише»).
2. **Pull замість push** (рішення owner, 2026-12-05; заміняє «Layout patches»). Сервер сам сторінок не шле. Структуру
   клієнт бере одним запитом (Mac `layout.get {pageId, ifRev}`, web `/api/ui/…` з ETag). Коли структура відкритої
   сторінки змінилась, сервер шле лише `layout.updated {pageId, rev, auto}` (`pageId ''` — індекс, лише в NDJSON
   `/api/ui/live`): з `auto` клієнт тягне сторінку сам, без — показує «Сторінка оновилась · Оновити». `auto` — це
   налаштування `system.autoRefreshPages` («Автооновлення UI»). Mac: `MacUiListener._check` на
   `ModulesService.structureChanged$`; web: `LayoutUpdatesService`. Живі значення (батарея, тримачі, таймери) — лише
   `live.<module>.*` у стейті через `bind`. Upstash пише сторінки на `structureChanged$`, стейт — з `auditTime`.
   Ще в layout: значення select / switch налаштувань (зміна дає `layout.updated`).
3. **Ліниві вузли** — скіл «Lazy loading and caching»: `lazy: true` на згорнутих секціях і довгих списках,
   `GET /api/ui/nodes/:id` і `layout.get { nodeId }` на Mac.
4. **Застаріле дерево** — скіл «Stale layout, unknown nodes, node refresh». Зараз web мовчки не малює невідомий
   вузол, Mac робить `.unknown` → `EmptyView`, сервер на стару дію відповідає `invalidCommand` / «Unknown action».
   Джерело свіжих вузлів: Vercel — Upstash-роути, локальний web — API агента, Mac — `server.sock`.
5. **UI-роути і статистика** — скіл «Routes on the server». Роутер бота (`agent/src/bot/`) уже є, клік з web і Mac
   іде в ті самі `@BotAction`. `@UiRoute`, `@RouteQuery`, `@UiFilter`, лейаут `stats`, `StatsInterceptor`; сторінки
   статистики Awake, Sleeper, Webhooxy, Telegram, Агент, Групи → `@StatsRoute` (`UiModuleStats` +
   `build-stats-charts.ts` лишаються декларацією; приклад — `GROUPS_UI_STATS` з `GroupsStatsQuery extends StatsQuery`
   і `@UiFilter` на `key`). Потім `@ListRoute` (історія сесій, журнал), `@SettingsRoute`; `pages(ctx)` живе поруч,
   поки всі сторінки не на роутах, і тоді індекс перестане збиратися з `pages()` усіх модулів. Назви дій модуля —
   типізований юніон.
6. **Контекст дії** — скіл «Actions: one context string per control»: `UiAction { module, name, params }` → один
   `ctx` на контрол з `pageId`, `nodeId`, `rev`; `STALE_LAYOUT` замість «Unknown action». Кодування — див. відкриті
   питання.

Ще не зроблено поза кроками:
- Модуль `notices` (`agent/src/notices/`, repository + service + DTO, міграція `notice_states`: `id` = id нотісу +
  версія, напр. `proximity.bluetooth@1`, `dismissedAt`, `remindAt`, `createdAt`); дія `{ module: 'notices', name:
  'dismiss', params: { id } }`; `remind.after` рахує сервер від `dismissedAt` / `createdAt`. Перше застосування після
  «Поруч» — сесія, що втрачає систему: `notice` `error`, `sticky: 'bottom'` (`modules/helpers/session-card.ts`).
- Прибрати `UiButton` / `UiButtons` і `UiControl { type: 'button' }`, коли жодна сторінка їх не шле (разом зі Swift).
- Remote KV Store замість блоків «Upstash» і «Ключі Upstash (на цьому Mac)» на «Мережі»: `section` зі статусом і
  формою `backend` (лише бекенди з адаптером на сервері) · `source` (`config | url`) · `url`; без Envify — таблиця
  `connections` (`slug pk, type, provider, v, securedFields, values json, disabledAt`), ключ шифрування не в тій
  самій БД, у відповідь лише маски. Без рішення по відкритих питаннях — тільки `config` і статус.
- `ModulesService.treeChanged$` → `layoutChanged$` (TODO(cleanup); ним користується незакомічений tailscale.listener
  іншої сесії). Старий ключ `macontrol:ui:tree` спливає за TTL.

**Чекає мокапу** (`CLAUDE.md` «Mockup before UI code»), сервер не чіпає:
- `Telegram > Групи > Список груп | Топіки | Статистика`; на `Telegram` — можливості конектора (read-only, з
  маніфесту) і події бота з «Сповіщень»; `Telegram > Команди` — меню «/» приватного чату, у групах команд немає, у
  топіка лише свої (бот тримає закріплене повідомлення).
- Web UI: вкладки `Пароль` і `Сесії` окремо від входу.
- «Поруч» — модуль верхнього рівня поряд з Awake / Sleeper.
- «Сповіщення» без табу «Попередження»: перемикачі на сторінках своїх модулів.
- Пристрої: sticky-фільтр `Local | Priv | Proxy` з під-табами провайдерів (`Priv` → Tailscale, `Proxy` → Webhooxy),
  секції «Сполучити новий», «Сполучені», «Запити» фільтруються каналом.

## 6. Перевірки

- `pnpm --filter @macontrol/agent typecheck`, `pnpm --filter @macontrol/web typecheck`
- Swift: `scripts/build-mac.sh`; нові файли worker-а — у `scripts/build-worker.sh`
- Паритет контракту: агент `macontrol-contract-keeper`
- Сервер без перевстановлення аппки: `pnpm agent:dev`; аппку ставити лише без сесії Awake / Sleeper і з
  розблокованим екраном
- Коміт на `dev` зі changeset, коли owner помітить зміну; без push
- Кожен `item` має не більше одного набору дій; дозвіл «видано» дає лише `danger`; mac-дії у web сірі з `hint`.

## 7. Відкриті питання

- **Фільтри статистики**: спільні (зараз період — налаштування сервера) чи свої в кожного клієнта як query роуту.
- **Меню бота**: Mini App (`web_app`, HTTPS і вхід через `initData`) чи reply keyboard з розділами.
- **`#pageId` чи чисті URL** зі SPA fallback в express агента і на Vercel.
- **Кодування контексту дії по каналах**: інлайн base64url для web і Mac, ticket для бота (`callback_data` ≤ 64 байти);
  чи потрібен HMAC на інлайн, коли контекст несе щось, що дає доступ.
- Де живе роут: у класі `@Bot` (один роутер на бот і UI) чи окремий `@UiController` поруч.
- Списки (пристрої «Поруч», історія сесій): рядки-вузли чи окремий вузол-список з пагінованим запитом; поріг
  «довгого списку» для `lazy` і `?cursor=`.
- Vercel: патчі layout і стейту через Upstash / proxy (журнал ops) чи лише перечитування за ETag.
- Підписка клієнта лише на гілки AppState, які читають відкриті сторінки.
- Таймаут `pending`: один на всіх (10 с) чи в `bind` вузла; операції над масивами в патчах стейту.
- Remote KV Store: Upstash REST (URL + токен) одним полем не вміщується — URL лише як connection string, REST-пара
  лише в конфігу?; ключ шифрування — Keychain чи файл у `~/.config/awake` (600).
- Канал `local`: авто-вхід чи пароль, як у `proxy`.
- Альтернатива «довіреній мережі», яку owner згадував, ще не описана.

## 8. Блок налаштувань модуля (2026-12-04)

Деталі й контракт: `docs/module-settings-spec.md`.

- Налаштування модуля оголошене один раз і малюється одним спільним будівником для всіх модулів
  (`buildPowerSettingsBlock`). Виправлення рядка — у будівнику, тоді воно є на кожній сторінці.
- `power: 'both'` — два ключі: `<key>` (від мережі, зберігає старе значення) і `<key>Battery`; `power: 'battery'` —
  лише на акумуляторі. Блок починається з перемикача «Від мережі | Від акумулятора» (вигляд, не налаштування; старт —
  поточне джерело з « · зараз», обидва зі стейту `live.system.*`).
- Вкладка «Налаштування» модуля редагує значення за замовчуванням. Сторінка сесії повторює той самий блок як згорнутий
  розділ «Розширені налаштування» з `target: 'session'`; під кожним рядком «<значення> — за замовчуванням», завжди.
  Ефективне значення рахує сервер.
- Запис за фазою сесії: немає сесії — чернетка на наступну; іде — `locked` і відмова сервера; пауза — у сесію.

## 9. Статичне збирання, слухачі, стейт і розмітка (власник, 2026-12-09)

Чому: dev-агент їв памʼять, бо кожна подія даних перезбирала всі сторінки й заливала їх на Vercel (зміна виду
мережі перемальовувала й пересилала цілу сторінку). Тепер розмітка — як OpenAPI: збирається раз, має хеш,
кешується на клієнті; по дроту між змінами коду йдуть лише латки значень.

### Три частини, у кожної одна відповідальність

- **Слухач** (`@BotListener('traffic')`, клас `TrafficBotListener`): дії модуля через `@BotAction('networks.trusted',
  { params, value })`. Знає лише базу: змінив дані — і все; база шле доменну подію. Про стейт і UI не знає. Не
  привʼязаний до конкретного бота: працює в контексті того, що його підхопив. Discovery на старті збирає опис усіх
  дій (параметри, схема значення, довідник, клієнти, вимкнена / схована) — це опис бота, як OpenAPI.
- **Збирач стейту** (`@StateBranch('traffic')`): тримає схему своєї гілки (`networks = collection('id', { name,
  kind, trusted, … })`) і її значення. Підписник на доменну подію перераховує лише змінені записи й шле латку
  лише їх. `initial()` дає повний стейт при підключенні. Дія не пише стейт напряму: одне поле — один писар.
- **Розмітка** (`ui`-хелпери): знає структуру стейту й адреси дій. Читає зі стейту, пише в дії.

### Імена

- Усе деревом через крапку, як у формі: дія `traffic.networks.trusted`, поле `traffic.networks.<id>.trusted`.
  Назва дії = шлях у стейті без ключів колекцій; ключі (`id`) ідуть параметрами. Один адаптер переводить посилання
  `state.networks.item(page.id).trusted` у шлях читання й у адресу запису — руками ніхто не склеює.
- Без масла масляного: сторінка в модулі трафіку — `network` (адреса `traffic/network/7`), не `traffic-network`;
  кнопка в рядку «Довіра» — «Скасувати», не «Скасувати довіру»; поле — `trusted`, не `networkTrusted`.
- **Підпис не повторює контекст — жодного разу, ніде.** Рядок «Запис» → кнопки «Почати» / «Зупинити», не «Почати
  запис» / «Зупинити запис»; рядок «Довіра» → «Скасувати», не «Скасувати довіру»; сторінка в модулі трафіку →
  «Мережа». Перш ніж написати підпис, прочитай, що вже написано над ним (рядок, секція, сторінка), і викинь повтор.
  Здебільшого лишається одне слово — дієслово.
- Жодних злитих camelCase-імен, що склеюють контекст: `traffic.network.kind`, не `traffic.networkKind`; так для
  дій, полів стейту, довідників, подій, ключів налаштувань і id вузлів. camelCase лише всередині одного слова-поняття
  (`lastSeen`). Злите слово можна для одинокого листка: якщо в контексті лише одне поле, `<контекст><Поле>` може лишитись одним словом. Щойно полів кілька чи є вкладені, контекст стає рівнем: `<контекст>.<поле>`, `<контекст>.<інше>`.

### Розмітка

- Будується хелперами, як Markup у Телеграмі: `const { section, row, list, dynamicList, select, toggle, button } = ui`.
- Посилання лише конструкторами: `page.id`, `state.networks…`, `section.ctx.*`, `item.*`; знак `$` і шлях пише
  конструктор. На дроті посилання — обʼєкт (`{ "$state": … }`, `{ "$page": "id" }`, `{ "$item": "name" }`), тож
  текст ніколи не сплутається з посиланням.
- **Рядок один, зі слотами:** `leading` (іконка, чекбокс), `title`, `description`, `trailing` (значення, перемикач,
  селект, кнопка), `meter` (смужка фоном), `open` (куди веде; на вебі справжнє посилання, у Mac — NavigationLink),
  `menu`. Контрол праворуч ловить свій клік, решта рядка веде за `open`.
- **Варіанти замість нових сторінок:** будь-яка властивість (підпис, опис, контрол, `disabled`, видимість, ціла
  секція) може залежати від стейту чи контексту через `match(ref, cases)` / `is(ref, value)`. Сервер шле всі
  варіанти раз, клієнт вибирає.
- **Контексти — рівні:** сторінка (параметри роуту, `page.id`), секція (`context: { period }`), таб / сегмент,
  список (вибране), запис (`item`). Їх бачать лише діти. Живуть на клієнті, на сервер не йдуть.
- **`list`** — кілька відомих наперед пунктів масивом опцій, без ручних `row`.
- **`dynamicList`** — конфіг, не дані: `source` (посилання на колекцію), `key`, один `row`-мапінг (поля запису через
  `item.*`, спільний для всіх рядків, рядки читають його з контексту списку), `sort: { by: 'lastSeen', order }`
  (шлях від запису), `empty`. Записи клієнт бере зі стейту й мапить сам; 200 мереж — 200 записів даних і один шаблон.
  Параметр-ключ (`id`) у діях рядка сервер дописує сам з `key`.
- **`groupBy`** у `dynamicList` (поруч із `sort`): `groupBy: { by: 'kind', labels?: dict, order?: 'asc' | 'desc' }`
  — шлях від запису. Клієнт сам ділить записи на групи один раз (не фільтрує при кожному перемиканні) і над
  списком малює сегменти з назвами груп; вибрана група — локальний стейт списку. Правило UI: до 5 груп — сегменти,
  більше 5 — дропдаун; вирішує клієнт, список табів сервер не шле. Назва групи — значення поля або підпис з
  довідника (`labels`). Пізніше можливо: заданий сервером список табів = групування й фільтр разом (поки ні).
- **Локальний стейт і дії списку:** список тримає своє вибране (`select: { mode: 'many' }` — чекбокси ліворуч через
  контекст) і має свої дії (у футері чи тулбарі), які шлють вибрані ключі одним викликом («Забути вибрані»,
  «Закрити процеси»). Те саме для форм. Поки не потрібно — закладено в схему.
- **Компонент = база + конфіг варіанту.** Спільні поля (тип, значення, дія) — база; усе, що потрібно лише одному
  виду, лежить у `variant: { kind, … }` (розмічене обʼєднання за `kind`). Перемикач кнопкою:
  `variant: { kind: 'button', preset: 'cancel' }` — заготовка з ліби знає обидва стани; свої `states: { active, inactive }`
  лише для позаштатних (тоді підписи — одним словом, див. «Підпис не повторює контекст»). `preset` і `states` разом
  не можна. Стан кнопки вибирає клієнт за поточним значенням, не сервер.
- **Заготовки компонентів:** сервер каже варіант (`button.cancel`, `button.confirm`, `button.delete`, `input.secure`,
  `toggleButton(ref, { on: 'cancel', off: 'confirm' })`), а як він виглядає і яке слово на ньому мовою клієнта —
  знає ліба. TODO(owner): погодити виняток із «підписи лише з сервера» для стандартних слів заготовок.

### Діалоги

- Діалог описаний у метаданих дії, збирається раз тими ж хелперами (сітка рядків і клітинок, як інлайн-кнопки
  Телеграму) разом зі схемою валідації даними (тип, обовʼязковість, межі, формат). Має свій хеш.
- Сервер шле лише «покажи діалог <хеш> з такими параметрами й початковими значеннями». Клієнт бере його з кешу або
  один раз тягне. Веб перетворює схему на Zod для React Hook Form, Mac перевіряє своїм кодом, сервер перевіряє ще
  раз. Селект — посилання на довідник або список прямо в діалозі.

### Шар розмітки на клієнті

- Між звʼязком і малюванням стоїть сховище розмітки (веб і Mac однаково): сторінки, діалоги, довідники за хешем.
  Є хеш у кеші — з кешу; немає — один раз тягне й зберігає. Екрани хешів не знають. Кеш на диску, працює без
  інтернету. Сервер на ноутбуці, тож розмітці інтернет не потрібен узагалі.

### Перевірки на трьох рівнях

1. **Збирання на старті:** немає дії, на яку посилається контрол; тип поля стейту не збігається зі значенням дії;
   `match` не покриває значень; `page.id` без `params`; контекст секції не оголошений; поле `item.*` відсутнє в
   схемі колекції — сервер не стартує, помилка з місцем. Дія без розмітки — нормально (Телеграм, команда).
   Дію вимкнули чи вона не для цього клієнта — контрол сірий чи схований, як сказано в декораторі.
2. **Клієнт, збиральник контексту:** немає значення в `page` / `section` / `list` / `item` / `state` — запит не йде,
   вузол показує помилку з джерелом; опціональне не передається.
3. **Сервер при запиті:** `INVALID_PARAMS`.

- Читання шляху — один резолвер (reduce по сегментах) для всіх джерел. Обрив — не мовчазний `undefined`: резолвер
  знає сегмент і в dev логує раз на шлях. Відсутня гілка — нормальний стан.

### Порядок

Спершу веб (контракт, сервер, веб-клієнт), потім дзеркально Mac. Модулі переводяться по одному; трафік — перший.
