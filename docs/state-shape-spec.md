# AppState: нова форма (проєкт, чекає «так» власника)

Чому: стейт зібраний за «як часто змінюється» (`modules`, `sessionSettings`, `sessionSettingsNow`, `live`, `charts`,
`dicts`, `system`), а не «чиє це». Дані одного модуля розкидані по 6 гілках, ключі з крапкою лежать плоско,
варіанти склеєні (`durationBattery`), магічні значення (`'-1'`, `'default'`, `'all'`), числа рядками.
Карта поточного стану: агентський звіт 2026-12-10 (в чаті). Правила — скіл `sdui` (State, bind, show).

## Правила

1. Верхній рівень — власник: модуль (`awake`, `sleep`, `keepers`, `media`, `telegram`, `groups`, `bot`, `webui`,
   `relay`, `tailscale`, `proximity`, `traffic`, `memory`, `debug`) або спільний предмет (`mac`, `server`,
   `permissions`, `notices`).
2. Усередині модуля — вид даних:
   - `settings` — збережені значення налаштувань (з БД, вкладені за крапкою);
   - `draft` — **скасовано** (власник, 2026-12-21: чернетка сесії лежить на клієнті, `docs/todo.md` A8; ще не
     зроблено); форма наступної сесії (було в налаштуваннях: `mode`, `until`, `startDisplayOff`, `startLock`);
   - `session` — поточний запуск (`sessions.<m>`) і його чинні налаштування `session.settings` (`sessionSettingsNow`);
   - `live` — свіжі показники (сирі значення);
   - `view` — тексти, мітки й тони, які сервер готує для вузлів (більшість нинішнього `live.*`);
   - `charts` — ряди графіків; `options` — динамічні списки варіантів.
3. Крапка в назві завжди = вкладеність. Ключ з крапкою всередині об'єкта заборонено.
4. Варіант за джерелом живлення — вкладений об'єкт: `duration: { ac: 120, battery: 120 }`. Налаштування з одним
   значенням — просто значення.
5. Без магічних значень: «як у системі», «за замовчуванням», «усі» → `null`; числа — числами (секунди, хвилини, байти).
6. Пронумеровані поля → масиви (`network1Name`, `network2Name` → `networks[]`). Пари `xValue/xUnit/xLabel` → об'єкт `x`.
7. Статичні варіанти select не дублюються в стейт: вони в лейауті вузла. У стейт ідуть лише динамічні (`until` за часом,
   ліміти застосунків трафіку).
8. Сесію тримає сам модуль (owner, 2026-12-10). На сервері її дає модуль через реєстр:
   `modules.get(name).getSession()`; збірник стейту лише кладе відповідь у `<m>.session`. Спільна гілка `sessions`
   лишається тільки реєстром: чи є зараз сесія і чия (`sessions.active: 'awake' | 'sleep' | null`), без даних сесії.
   Правило «одна сесія за раз» перевіряє реєстр, а не модулі один в одного.
9. Шляхи в цій таблиці описують, де значення лежить у стейті для `bind` / `show`. Структуру визначають типи
   контракту кожного модуля (`AwakeState`, `TrafficState`…), а `AppState` лише складає їх разом.
10. БД-ключі налаштувань можна лишити (мапа «ключ БД → шлях у стейті» в одному місці), але значення-сентинели
   мігруються в БД разом зі зміною типу.

## Було → стане

### Спільне

| було | стане |
|---|---|
| `system.online`, `system.host` | `mac.online`, `mac.host` |
| `system.battery`, `system.power` | `mac.power.battery`, `mac.power.source` (`ac` / `battery`) |
| `system.thermal` | `mac.thermal` |
| `system.lidClosed` | `mac.lid.closed` |
| `system.ssid` | `mac.network.wifi.ssid` (scope local) |
| `system.volume`, `system.muted` | `media.live.volume`, `media.live.muted` |
| `system.brightness` | `mac.display.brightness` |
| `system.sleepBlocked` + `system.sleepBlockedOutside` | `mac.sleep.blockedBy`: `null` / `awake` / `other` |
| `permissions.location`, `.bluetooth`, `permissions.system.sleepControl`, `.thermalRead` | `permissions.system.<grant>: { state, via: 'privacy' | 'sudoers' }` — один список |
| `live.permissions.modules` | `permissions.modules.<m>` |
| `live.system.*` (тексти, іконки, `powerTab`, `powerBadge`) | `mac.view.*` |
| `server.*` | без змін |
| `notices.dismissed` | без змін |
| `dicts.options['<m>.<key>']` | `<m>.options.<key>` (лише динамічні) |
| `charts.<m>.<id>` | `<m>.charts.<id>` |

### awake (sleep — так само: `minutes`, `fadeSound`, `sleepOnBattery`, `sleepOnHeat`)

| було | стане |
|---|---|
| `modules.awake.duration` + `durationBattery` (`'2h'`) | `awake.settings.duration: { ac: 120, battery: 120 }` (хвилини, `null` = без кінця) |
| `modules.awake.displayOff` + `displayOffBattery` (`'-1'`) | `awake.settings.display.off: { ac: null, battery: null }` (секунди; `null` = як у системі) |
| `modules.awake.lockOnLidClose` + `…Battery` | `awake.settings.lock.lidClose: { ac, battery }` |
| `modules.awake.thermalStop` + `…Battery` | `awake.settings.stop.thermal: { ac, battery }` |
| `modules.awake.batteryStop` (`'10'`) | `awake.settings.stop.battery: 10` (%) |
| `modules.awake.batteryDim` | `awake.settings.battery.dim` |
| `modules.awake.mode`, `until`, `startDisplayOff`, `startLock` | `awake.draft.mode`, `.until`, `.start.display.off`, `.start.lock` |
| `sessions.awake` (дані сесії) | `awake.session`, джерело — `modules.get('awake').getSession()` |
| `sessions.awake` / `sessions.sleeper` як «чи йде сесія» | `sessions.active: 'awake' \| 'sleep' \| null` (лише реєстр) |
| `sessionSettings.awake.*` (`{value, hint}`) | значення — `awake.settings`; підказки — `awake.view.settings.<key>.hint` |
| `sessionSettingsNow.awake.*` | `awake.session.settings.*` |
| `live.awake.card`, `plan`, `start`, `blocked`, `powerNow` | `awake.view.*` |
| `live.awake.history`, `log`, `summary` | `awake.history`, `awake.log`, `awake.view.summary` |
| `modules.awake.statsPeriod` | стан вигляду клієнта (UI storage), не стейт сервера |

### Інші модулі (за тими ж правилами)

| було | стане |
|---|---|
| `modules.telegram['commands.relay']` | `telegram.settings.commands.relay` |
| `modules.telegram['events.ending.awake']` + `['events.ending.awake.lead']` (`'15'`) | `telegram.settings.events.ending.awake: { on: true, lead: 15 }` |
| `modules.groups['topic.<src>']` | `groups.settings.topic.<src>` |
| `modules.relay['limits.*']` (`'default'`) | `relay.settings.limits.*` (числа, `null` = за замовчуванням) |
| `modules.traffic['apps.count']`, `apps.min`, `economyWhen`, `costlyLimit` | `traffic.settings.apps.count`, `.apps.min`, `.economy.when`, `.costly.limit` (числа) |
| `live.traffic.network1Name…network2Seen` | `traffic.view.networks[]` |
| `live.traffic.inValue/inUnit/inCompare` (out, costly так само) | `traffic.view.in: { value, unit, compare }` |
| `live.traffic.costlyUsed/Max/Label` | `traffic.view.costly.{used, max, label}` |
| `live.memory.usedValue/usedMax/usedLabel`, `swap*`, `notice*` | `memory.view.used`, `.swap`, `.notice` |
| `modules.memory['plan.*']`, `close.*`, `top.*` | `memory.settings.plan.*`, `.close.*`, `.top.*` (числа) |
| `modules.system.metricsCpu/Memory/Load/Thermal` | `mac.settings.metrics.{cpu, memory, load, thermal}` |
| `modules.system.batteryWarn` | `mac.settings.battery.warn` |
| `modules.bot.remoteTailscale`, `remoteWebhooxy` | `bot.settings.remote.{tailscale, webhooxy}` |
| `modules.webui['sessions.sort']`, `heartbeat` | `webui.settings.sessions.sort`, `.heartbeat` (секунди) |
| `live.webui.*` | `webui.view.*` / `webui.live.*` за видом |
| `modules.keepers.maxHold` (`'120'`) | `keepers.settings.maxHold: 120` |
| `modules.proximity.range`, `delay` | `proximity.settings.range: -75`, `.delay: 10` |
| `live.traffic.network*Trust`, `network*Trusted` | прибираються разом із «Довіреними мережами» |

## Відкриті питання

- `statsPeriod` (вкладка статистики) — переносимо на клієнта як стан вигляду?
- «Одразу» в «Гасити екран» зараз означає 5 с: лишаємо 5 с чи робимо справді 0?
- Варіанти живлення: `ac` / `battery` чи `mains` / `battery`?

## Як переносимо

Одним кроком на сервері, вебі, аппці, моках і прев'ю: контракт `AppState` → збірник стейту → `bind`/`show` у сторінках
→ клієнти (`dictEntry`, Swift `AppState`) → міграція БД для сентинелів і чисел-рядками. Перевірка: дамп стейту не має
жодного ключа з крапкою, жодного `'-1'` / `'default'` / `'all'`, жодної гілки `modules` / `sessionSettings*` / `dicts`.

## Рішення реалізації (2026-12-10)

- Ключ налаштування = шлях через крапку всюди: визначення, стейт, `UiSettingChange`, БД. Варіант живлення — поле
  `power: 'ac' | 'battery' | 'current'` у зміні й у вузлі; рядок БД `<key>` для ac і `<key>@battery` для battery;
  один хелпер `settingDbKey(definition, power)` замість `BATTERY_KEY_SUFFIX`. Міграція ORM перейменовує старі ключі.
- `SettingValue` має `null`; вибір із числовими варіантами має кодек, сервер декодує перед записом і стейтом;
  на дроті null-варіант — `'null'` (як у `BindKey`). «Одразу» = 5 с.
- Лист, що має й значення, й дітей, стає `{ on, ...діти }` (`events.ending.awake: { on, lead }`).
- `<m>.draft.settings` — чинні значення наступної сесії; `<m>.session.settings` — поточної.
- Модуль `system` у БД лишається `system`, гілка стейту — `mac` (поле `stateKey` модуля).
- `traffic.view.networks` — мапа за id мережі, а не масив: так рядок адресується шляхом із параметра маршруту.
- `StatePath` глибиною до 7.

## Свою частину стейту модуль веде сам (owner, 2026-12-10)

- Кожен модуль пише тільки у свою гілку. Ніхто не додає себе в чужу гілку і не викликає чужий `register`.
- Модуль лише декларує в маніфесті, які сповіщення він дає (`notifications`). Telegram отримує список маніфестів усіх
  модулів (реєстр модулів передає їх йому) і сам будує свої налаштування `telegram.settings.events.<source>.<type>`,
  свої сторінки й свій стейт. Так само `groups.settings.topic.<source>`.
- Надсилання: модуль публікує подію; слухач Telegram сам вирішує за своїми налаштуваннями, чи слати. Модулі не
  інжектять `TelegramNotificationsService`.
- Те саме для всіх модулів, що обслуговують інших: «Дозволи» (`permissions.modules.<m>` з `permissions` маніфестів),
  команди бота (`telegram.settings.commands.<ns>`), порядок меню, статистика, політика безпеки. Кожен такий модуль
  читає маніфести через реєстр і веде свою гілку сам.
- Прибрати: `notifications.register(...)` у `ModulesService` і в конструкторах модулів (`mac.mac-module.ts`),
  ін'єкції `TelegramNotificationsService` у модулях (крок 4).

## План (кроки, файли, скіли)

Кожен крок лишає збірку зеленою. Агент — Sonnet, скіли: `sdui`, `nestjs-resource`, `shared-contracts`
(для клієнтів ще `frontend`, `swiftui`). Перевірка кожного кроку: тести контракту, `tsc` і `build` агента (з перевіркою
сирого SQL), `tsc` вебу.

1. **Контракт** — зроблено. Нові типи `packages/contracts/src/app-state.ts`; `state.ts` (`StatePath` до 7, `readSetting`,
   `settingStatePath`, `dictEntry` з `<m>.options`), `modules.ts` (`settingDbKey`, `'@battery'`, `null`), `ui.ts` (`power`).
   Дії словників — `<m>.actions.<key>`.
2. **Налаштування** — іде. Ключі визначень на шляхи через крапку, кодек вибору (числа, null), одна міграція ORM у
   `apps/agent/src/database/migrations`, читачі й записувачі `ModulesService` та їхні виклики (Telegram, бот, знімок
   для guard `mac-sessions/helpers/build-worker-sessions.ts`, `session-ending`).
3. **Збирач стейту**: `app-state/services/app-state.service.ts` (гілки за модулями, `sessions.active`, `mac.*`,
   `permissions.system.<grant>`), `ModuleManifest.getSession()` у `modules/types/module-manifest.ts`, `modules.service.ts`
   (`liveState`, `dictsState`, `sessionSettingsState`, `settingsSnapshot` → по модулях), `app-state/constants/
   state-branch-scopes.ts` і `stateBranchScope` (fail-closed `mac`), `modules/live-charts.service.ts` (`<m>.charts`),
   `debug/helpers/strip-debug-branch.ts` (`debug.*`), `diff-state` без обходу ключів з крапкою.
4. **Модулі по одному** (awake, sleep, mac, media, keepers, traffic, memory, telegram, groups, bot, webui, relay,
   tailscale, proximity, permissions, debug): `live()` → `live` + `view`, шляхи `bind`/`show`/`locked`/`dict` у
   сторінках. Обслуговуючі модулі будують свою частину з маніфестів через реєстр: прибрати `notifications.register`
   у `modules.service.ts` і `modules/mac/mac.mac-module.ts`, ін'єкції `TelegramNotificationsService` у модулях
   (подія замість виклику). «Довірені мережі»: `traffic/helpers/traffic-network-dicts.ts`,
   `traffic-networks-live.ts`, `traffic/pages/traffic-network-page.ts`, `modules/mac/helpers/mac-live.ts`; `networks/*`
   і міграцію `2026-12-08-017-network-trust` прибирати лише після перевірки, що довіра ніде більше не потрібна.
5. **Клієнти й прибирання**: веб (`apps/web/src/sdui`, `src/shell`, `src/mocks`), Mac (`apps/mac/Sources/Contract/
   AppState.swift`, `Sdui`, читання `system.online`/`system.host` → `mac.*`), мок-воркер прев'ю
   (`apps/agent/preview/mock-worker.mjs`), прибрати перехідні типи, оновити `docs/sdui.md`.
   Потім аудит `macontrol-contract-keeper` і `pnpm agent:dev:web`.

### Рішення власника (2026-12-10)

- Період статистики — стан вигляду клієнта (вкладка-перемикач, сервер дає лише стартове значення); налаштування
  `statsPeriod` прибирається з усіх модулів у кроці 4, клієнти зберігають вибір самі в кроці 5.
- Мережі в трафіку — мапа за id.
- «Довірені мережі» прибираються повністю: інтерфейс, налаштування, дії, сервіси й таблиця (нова міграція, що її видаляє).

### Дані за запитом, не в стейті (owner, 2026-12-10)

- Графіки, статистика, журнали, події, історія й інші великі списки не лежать у стейті. Вузол отримує конфіг:
  джерело і фільтр (`data: { source: '<m>.<name>', query: { period, … } }`), і компонент сам просить дані, коли
  сторінка відкрита: HTTP-роут UI (`@StatsRoute` + `StatsInterceptor`, ETag) або `data.get` через сокет.
- Фільтр: вузол-контейнер (сторінка, секція) може дати фільтр контексту (`filter: { period: 'today', … }`, вибір
  у ньому — стан вигляду клієнта, напр. перемикач періоду). Вузол даних бере фільтри всіх предків від верхнього
  до найближчого і додає свої параметри зверху: `query = { ...фільтри предків, ...data.query }`. Свій параметр
  перекриває успадкований; `data.inherit: false` — лише власний фільтр.
- Свіжість: сервер шле `data.stale { source }` лише клієнтам із відкритою сторінкою, клієнт перезапитує.
- Статистика не є стейтом зовсім (owner, 2026-12-15): ні підсумків, ні чисел для карток. Її тримає лише вузол,
  поки він на екрані: завантажує при появі, отримує оновлення тільки своїх видимих джерел (`data.watch { sources }`
  від клієнта за видимими вузлами; сховався — `data.unwatch`), забуває, коли зник. У стейті лише стан системи і
  сесій (увімкнено, фаза, налаштування).
- Крок **4б**: роут даних, вузли графіків і списків на конфіг, клієнти (веб, Mac) запитують самі. Прибирає
  `<m>.charts`, `history`, `log`, `events`, `journal`, `records` зі стейту.

### Крок 3 — зроблено; що лишилось для кроку 4

- `readSetting` / `settingStatePath` у `packages/contracts/src/state.ts` для ключів `draft.*` ведуть у
  `<m>.settings.draft.*`, а стейт має `<m>.draft.*` — виправити першим.
- Функції `live()` модулів ще рахують `history` / `log`; у стейт вони не йдуть (`BIG_LIST_KEYS` у
  `modules.service.ts`, `TODO(step 4b)`), обчислення прибрати разом із переходом на роут даних (4б).
- `notifications.register` у `ModulesService` і `mac.mac-module.ts` ще є.

### Крок 4 — розбивка

- **4.1** `state.ts` (draft-шляхи); модулі awake, sleep, mac (system), media, keepers: `live()` → `view` / `live`
  за спекою, усі `bind` / `show` / `locked` / `dict` у їхніх сторінках (`apps/agent/src/modules/<m>/pages`,
  `apps/agent/src/mac-sessions/pages`, спільні білдери `modules/helpers/build-*`) на нові шляхи; `statsPeriod`
  прибрати з визначень цих модулів (перемикач періоду стає стартовим значенням вузла).
- **4.2** traffic, memory, proximity, relay, tailscale, webui, debug, permissions: те саме; «Довірені мережі»
  повністю (файли з кроку 4 плану + `networks/*`, міграція, що видаляє таблицю; перед цим grep, що логін її не читає).
- **4.3** Обслуговуючі модулі з маніфестів: Telegram `events`, groups topics, «Дозволи», команди бота, порядок меню
  будують своє з `ModulesRegistry`; прибрати `notifications.register` і ін'єкції `TelegramNotificationsService` у
  модулях, сповіщення — подією (`ModuleEventsService`, RxJS Subject для `module.notify`), слухач Telegram
  вирішує за своїми налаштуваннями.
- **4б** Роут даних (графіки, журнали, історія) з фільтром контексту — окремо після 5.

### Крок 4б — розбивка (2026-12-15, після трафіку Vercel)

Чому зараз: 4б так і не зробили, а `BIG_LIST_KEYS` у `modules.service.ts` — латка за назвою ключа. Нові великі
гілки (`memory.view.app` з графіками і статистикою кожної програми, `traffic.view.app`) її оминули: стейт важить
~180 КБ, з них ~150 КБ — ці дві гілки, і `UiSyncService` писав його у сховище Vercel кожні 10 с при кожному замірі
(~1,5 ГБ на добу, ліміт Vercel вичерпано, акаунт призупинено до 2027-01-13). Правило: статистика не є стейтом;
усе, що є графіком, списком, статистикою чи деталями програми, — джерело даних, яке клієнт просить, коли сторінка
відкрита.

- **4б.1 Контракт і сервер.** `packages/contracts/src/data.ts`: `UiDataSpec { source: string; query?: Record<string,
  string | number | boolean>; inherit?: boolean }`, `UiNodeBase.data?: UiDataSpec`, контейнер — `filter?`;
  `UiDataReply { source, rev, value }`; подія сокета `data.stale { source }`, запит `data.get { source, query, ifRev }`
  → `data.value` | `data.notModified`. Маніфест модуля: `data: [{ name, scope, build(query) }]` (лише декларація;
  реєстр збирає). `DataController` `GET /api/ui/data/:source?…` з ETag (`sendCached`), той самий обробник для
  `server.sock`. `data.stale` (або одразу нове значення) — лише клієнтам, чиї видимі вузли підписані на це джерело:
  `data.watch { sources }` / `data.unwatch` від клієнта, не за сторінкою.
- **4б.2 Пам'ять.** `memory.view.app`, `memory.view.top`, графіки груп і рядків → джерела `memory.app`,
  `memory.top`, `memory.group`; у стейті лишається тільки стан (рівень тиску пам'яті як стан системи), усі числа й смужки — з джерел. Сторінки memory-page,
  memory-group-page, memory-app-page — вузли з `data`.
- **4б.3 Трафік.** Так само: `traffic.view.app`, мережі за програмами → `traffic.app`, `traffic.networks`.
- **4б.4 Решта модулів.** `history`, `log`, `events`, `journal`, `records`, `audiences`, `rules`, `donut` → джерела;
  `BIG_LIST_KEYS` і `omitBigLists` видаляються; перевірка: тест, що `AppStateService.full('all')` < 20 КБ на
  моковому воркері прев'ю.
- **4б.5 Веб.** `apps/web/src/sdui`: хук `useNodeData(spec)` (фільтри предків + `data.query`, ETag, перезапит на
  `data.stale`, перемикач періоду — стан вигляду); вузли chart / list читають `value` замість `bind`.
- **4б.6 Mac.** Те саме в `apps/mac/Sources/Sdui` — лише з «так» власника на збірку.
- **4б.0 Жодного опитування (owner, 2026-12-15).** Клієнт отримує зміни лише через живий канал (SSE / WS /
  `server.sock`): стейт — патчами з `rev`, повний — лише при підключенні або на розрив `rev`; сторінки —
  `layout.patch` / `layout.stale`; дані — `data.stale`. Живість — heartbeat того ж каналу. Прибрати всі цикли:
  `use-polling.ts` і `intervalMs` у `use-ui-layout.ts` (без каналу — стан «немає зв'язку» і перепідключення з
  backoff, не опитування), `POLL_MS` у `local-app.tsx`, `request-pairing.ts` (статус спарювання — подією в тому ж
  каналі), `demo-app.tsx`. Хостований веб на Vercel живого каналу не має: читає сховище раз при відкритті й на
  кнопку «Оновити», без таймера; живі заміри туди не пишуться.
- **Частина джерела (2026-12-15, з 4б.2).** Одне джерело віддає пропи кількох вузлів; вузол бере свою частину через
  `query.part`. Значення `null` — вузол не малюється. Історія та журнали — теж джерела (`memory.events`).
- **4б.9 Залишки після переїзду вебу на раннер (2026-12-15).** При відкритті веб тягне індекс чотири рази й
  сторінку тричі (має бути по разу); `/api/web-config` відповідає 503 на раннері (маршрут лише для Vercel — не
  викликати поза ним). Веб на раннері ходить до сервера з токеном сервера — тимчасово, до ключів вебу за рішенням
  2026-12-07 (`next-nest-link`: пара публічний + приватний ключ на кожен веб, сервер видає й показує його в
  підключеннях). `TODO(cleanup)`: токен прибрати разом із появою ключів.
  Власник (2026-12-15): веб на раннері — не локальний клієнт. Усе, що йде через раннер (а тим паче через тунель),
  вважається публічним: веб має свої ключі, вхід за підписом і шифровану callback data, як LAN і webhooxy
  (`auth-flow-spec.md`, пам'ять «Network access model»). Поки шифрування нема, веб раннера не виставляється назовні.
- **4б.11 Веб на раннері — окремий хостинг, як Vercel (owner, 2026-12-15, замінює live-проксі з 4б.9).** Веб на
  раннері — такий самий деплой вебу, як на Vercel чи Render, лише хост інший. Він не ходить до сервера напряму і не
  тримає токен сервера: як і Vercel, читає сховище, тільки своє — Redis раннера (локальний Redis з префіксом
  `macontrol-web-dev:` за скілом `local-infra`) замість Upstash. Сховище сайту — провайдер (`upstash` | `redis`) за
  env, той самий виконавець `/api/store/exec`. Сервер підключається до цього вебу так само, як до Vercel
  (`MACONTROL_WEB_URL` / `webUrl` dev = адреса вебу раннера, поки Vercel на паузі): сторінки й індекс раз на збірку,
  стейт патчами при зміні, і **пульс** — єдиний періодичний запис; невдалий пульс чи запис вимикає зв'язок до
  ручного перезапуску (виправлення 4б.8: пульс прибрали помилково — власник казав «пульс може бути тільки»).
  Хости вебу — реєстр провайдерів (vercel, runner, render…), ядро не знає імені хоста. Шифрується лише callback
  data — дані, якими можна керувати Маком чи системою загалом, зокрема зміна будь-якого налаштування (контекст дії, що йде з кліком); не сторінки, не стейт і не пульс
  (owner, 2026-12-15).
  Як браузер дізнається про зміни без опитування: сервер пише патч у сховище й публікує його в канал сховища
  (`macontrol:ui:events`, Redis pub/sub; Upstash теж уміє); Next-сервер вебу тримає одну підписку й віддає браузеру
  SSE. Пульс іде тим самим каналом; немає пульсу довше за його період ×3 → веб показує «сервер недоступний».
  Браузер ходить лише до Next свого вебу, ніколи до сервера MaControl.
  Єдиний виняток (owner, 2026-12-15): веб, який роздає статикою сам сервер MaControl (локальний Web UI). Лише він
  говорить із сервером напряму. Усі інші веби (Vercel, раннер, Render, будь-який наступний) однакові: окремий
  хостинг, своє сховище, ключі вебу, шифрована callback data.
  Клієнт не знає про сервер, доки сервер сам не зареєструється у вебі через його Next-маршрут сховища
  (`/api/storage/…`, зараз `/api/store/exec`). Ні адреси сервера, ні його токена в env вебу. Це стосується й
  прев'ю: прохід `/api/server/*` (з 2026-12-09, ніхто не просив) прибирається, прев'ю-сервер реєструється у
  прев'ю-вебі так само.
  Після реєстрації (owner, 2026-12-15): сервер кладе у сховище вебу свій API URL; веб бере його у свого Next API і
  далі ходить на сервер напряму, як публічний клієнт (ключі вебу, вхід за підписом, шифрована callback data). Немає
  реєстрації чи сервер недоступний → веб читає лише сховище. Обмеження: сторінка на https не дістане http-адресу
  (mixed content, Private Network Access); для такого вебу URL має бути https (Tailscale-сертифікат, тунель).
  Стан (2026-12-15): зроблено веб на своєму сховищі (провайдер `upstash` | `redis`), без проходу до сервера; сервер
  пише стейт патчами, пульс і `layout.changed` у канал `<prefix>:ui:events`; Next віддає їх браузеру SSE; банер
  «Сервер недоступний» без пульсу 90 с; кнопки Mini App у Telegram лише для https-адреси. Не зроблено: реєстрація
  API URL (`ui:server`, сесія входу за підписом); для вебу раннера власник задає `STORE_RESERVE_KEY` і пароль входу.
- **4б.12 Клієнт сховища вебу обирає збірка (owner, 2026-12-16).** Збірка знає, де її запустять, тож драйвер
  сховища обирається під час `next build`, а не в рантаймі: `next.config.ts` рахує провайдера
  (`STORE_PROVIDER` = `upstash` | `redis`, якщо заданий; інакше `VERCEL` є → `upstash`, немає → `redis`; інше значення
  валить збірку) і ставить webpack-аліас `@store-driver` на один файл драйвера. У бандл потрапляє лише він: на Vercel —
  Upstash REST (лише `fetch`), на раннері чи іншому хості — Redis TCP (ioredis) з `REDIS_URL` і `REDIS_PREFIX`.
  Сховище «ключ — значення» (`StoreService` і решта серверних функцій) драйвера не знає: отримує готового клієнта
  через конструктор або від `getStoreClient()`, який один раз створює його з драйвера збірки. Чи сховище налаштоване,
  видно з env без з'єднання (`isStoreConfigured()` драйвера). Спільний інтерфейс і `StoreUnavailableError` живуть
  окремо від драйверів.
- **4б.13 Прев'ю-сервер публікує у прев'ю-веб, як dev (owner, 2026-12-16).** Прев'ю-сервер — такий самий сервер, як
  dev: йому дають адресу прев'ю-вебу (`webUrl` stage preview), він входить у сховище цього вебу через його Next-маршрут
  (`/api/store/exec`) і пише туди сторінки, індекс, стейт патчами і пульс. Про Redis чи Upstash сервер не знає: їх знає
  лише веб (4б.12). Прев'ю-веб на раннері отримує своє сховище (Redis раннера з префіксом `macontrol-web-preview:`),
  свій пароль входу сервера і свій ключ резерву. Копія dev у прев'ю (`dev-snapshot`, `/api/mock/snapshot`) і відмова
  SSE на stage preview прибираються, коли прев'ю-сервер пише сам; мок-модулі лишаються зверху, як були. Замінює
  «прев'ю без сховища» з 2026-12-09 і копію dev з 2026-12-06. Зроблено 2026-12-16.
- **4б.4б Решта стейту до 20 КБ (2026-12-15).** Після 4б.4 стейт ~26 КБ, історій там уже нема. Лишились списки
  записів (групи: прив'язки, права, теми; підказки сповіщень Telegram; події Telegram) → джерела даних; меню дій
  (`webui.view.*`, `memory.actions.*`, `permissions.view.*.actions`) → статичні дії в макеті з `bind` на
  `disabled`, без стейту; `server.banners` лишається фактом, але без повторів. Графіки `LiveChartsService` → джерела.
- **4б.10 `UiItem.data` → `UiItem.fields` (2026-12-15).** Ім'я `data` на вузлі зайняте джерелом даних; поля рядка
  списку стають `fields` (контракт, сервер, веб, Mac). Після цього рядок ліміту трафіку знову отримує бейдж
  статусу через `data`. Робиться після 4б.0 (той самий веб-рендерер).
- **4б.8 Сховище не пінгується (owner, 2026-12-15).** Жодного таймера до сховища, крім пульсу (див. 4б.11): ні стейту що
  10 с, ні статистики чи замірів у будь-якому вигляді, ні повторних спроб підключення за таймером
  (`WEB_STORE_RETRY_MS`). Запис лише на подію: нова збірка (індекс, сторінки) або зміна стану системи (не замірів).
  Невдалий запис або вхід вимикає зв'язок зі сховищем (`status: 'off'`, причина видна власнику) до ручного
  перезапуску власником (кнопка «Підключити» / перезапуск сервера); жодних повторів ні за таймером, ні наступною подією. Поки Vercel на паузі (до 2027-01-13),
  dev-сервер сховища не торкається взагалі (`webUrl` dev = null, `TODO(cleanup): повернути після 2027-01-13`).
- **4б.7 Vercel.** Індекс і сторінки пишуться у сховище раз на збірку сервера (owner, 2026-12-15): ключ з `rev`
  збірки; після перепідключення сервер спершу читає цей ключ і нічого не пише, якщо `rev` той самий (зараз
  `_forget()` переписує все при кожному підключенні). Пульс `alive` через функцію Vercel за таймером прибрати:
  офлайн видно з часу останнього запису стейту. `UiSyncService` пише тільки малий стейт; на хостованому вебі вузли даних показують «Дані — лише
  на Mac». Сховище не отримує джерел даних.

### Значення вибору (owner, 2026-12-10)

- Кожен варіант, який можна вибрати, — справжнє значення: `'disabled'` = «Заборонено / Вимкнено», `'system'`,
  `'all'`, `'unlimited'`, `'default'`.
- null або відсутній ключ = «Не визначено»: поля ще не торкались, діє значення за замовчуванням з визначення.
  Користувач null не вибирає.

## Правило значень варіантів (власник, 2026-12-11)

Кожен варіант, який користувач може вибрати, — справжнє значення. `'disabled'` — явне «Заборонено / Вимкнено»; решта слів: `'system'`, `'all'`, `'unlimited'`, `'default'`. `null` (або відсутній ключ) — «не визначено»: поле ніколи не чіпали, діє значення за замовчуванням з опису; `null` ніхто не вибирає (виняток: «Не вибрано» пристрою в Proximity). Числові select-и декодують числа в числа, слова лишаються рядками. Протокол воркера (`worker.ts`) має свої значення: відображення — лише в збирачі знімка (`build-worker-sessions.ts`). Міграція `030` перевела збережене.

## Крок 6: дані геть із лейаутів (аудит 2026-12-11)

Правило: сторінка збирається один раз; усе, що змінюється під час роботи, приходить патчем стейту (`bind` / `show`)
або списком зі стейту. Перезбирання сторінок шле лише `reorder()` (порядок меню); на зміну даних нічого не шлеться,
тому запечені дані просто застарівають до рестарту.

Механізм, а не місця (owner, 2026-12-11): один механізм на всі модулі, жодних своїх копій.
- **0а. Сторінка не бачить даних.** `pages()` модуля не отримує `ModuleContext` з даними і сервісів: лише статичне
  (визначення налаштувань, `settingNode`, маніфести). Тоді запекти дані неможливо, компілятор не дасть.
- **0б. Перевірка.** Тест збирає сторінки кожного модуля двічі при різних даних (порожні / заповнені сервіси) і
  вимагає однаковий `rev`. Нове запікання падає на тесті, а не в Web UI.
- **Списки** — лише вузол `items` з `bind` на `<m>.view.<список>` (як сесії у вході). **Сторінка на сутність** — лише
  шаблон маршруту з параметром (як `buildTrafficAppPage`). Інших способів немає.
Рішення власника (2026-12-11): збирач сторінок знає тільки шляхи, доступу до даних не має — ні в нових модулях, ні в
старих, без винятків. Тому збирач — не метод класу модуля (у класу є `this._service`), а окрема чиста функція
`layout(ctx: ModulePagesContext)` у `<module>/pages/`, де `ctx` дає лише шляхи і статичне (`settingNode`,
`settingDefinition`, `liveChart`, `liveSummary`, маніфести). Скрипт перевірки забороняє файлам `pages/` імпорт
сервісів, репозиторіїв, сутностей і `@nestjs/*`. Модулі переходять по одному; старий `pages(ctx)` видаляється разом з
останнім. Зараз дані в `pages()` беруть: traffic, web-ui, groups, telegram, relay, sleep, bot, awake.
Пункти нижче — перенесення на ці механізми.

Задачі (по одній на Codex, по порядку, кожна зі своїми перевірками: agent tsc, web tsc, сторінка у вебі):

1. web-ui · вхід (`login-page.ts`, `web-ui.mac-module.ts`): прибрати аргумент `snapshot`; рядки пароля й JWT лише з
   `bind` на `webui.view.password.*` / `webui.view.jwtKey.*` (вже є у `view()`).
2. web-ui · мережі (`networks-page.ts`): додати у `view()` `webui.view.webStore.*`, `webui.view.remoteStore.*`;
   статус, теги, placeholder форми через `bind`.
3. web-ui · огляд, адреси (`overview-page.ts`): список адрес — вузол-список на `webui.view.addresses`; `gear` теж зі
   стейту.
4. web-ui · огляд, вибір підключення (`overview-page.ts` `pickerActions`): дії вибору у `webui.view.picker.actions`.
5. traffic · мережі (`traffic-network-page.ts`, `traffic.mac-module.ts`): одна сторінка-шаблон `traffic-network` з
   параметром `id`, як `buildTrafficAppPage`; назва, MAC, ssid з `traffic.view.networks.<id>.*`.
6. traffic · ліміти (`traffic-limits-page.ts`): список на `traffic.view.limits` з шаблоном рядка; `limitMb`, `max` у
   стейт; «Лімітів немає» через `show`.
7. bot · транспорти й проксі (`bot-overview-page.ts`, `bot-stats-page.ts`): рядки зі списку `bot.view.transports` /
   `bot.view.proxies`; набір графіків фіксований, з `show`.
8. groups · провайдер (`groups-page.ts`): `groups.view.provider.*`, `groups.view.capabilities.<cap>` через `bind`.

Telegram (команди, джерела сповіщень) лишається: це маніфести, статичні після старту; лише перевірити, що
`_collect()` іде після реєстрації всіх маніфестів.

## Крок 7: стейт — лише дані (власник, 2026-12-16 20:15; не зроблено; пише Sonnet, коли Codex зайнятий — ліміт Claude до 17.12 на повну)

Власник: «чому ти у стейті тримаєш розмітку а не дані?» і «перероби стейт на чисті дані як оновиться ліміт».
Скасовує вид `view` з правила 2 (2026-12-10): він був перехідним місцем для старого `live.*` і тримає розмітку.

Правило (глобальне, скіли `state-design` і `sdui`):
- У стейті лише факти: значення, числа числами, списки, enum, похідні прапорці (`blocked: true`). Жодних підписів,
- Бізнес-факти (`blocked`, `phase`) лишаються у стейті; прапорці вигляду (card, start, locked, disabled, hint) — ні: це умови вузла `visibleIf` / `disableIf` (власник, 2026-12-21; [sdui-conditions-spec.md](sdui-conditions-spec.md)).
  тонів, кольорів, іконок, готових речень, відформатованих чисел.
- Як це виглядає, вирішує вузол у макеті: `bind.map` значення → стан / тон, словник підписів, форматер клієнта.
- Клієнтам (веб і Мак) потрібні форматери, яких немає: тривалість, час, відносний час, байти, відсоток, список
  через кому. Їхній перелік — у контракті, вузол називає форматер (`format: 'duration'`), клієнт малює.

Крапка в ключі заборонена (власник, 2026-12-16 23:52, після бага «Копіювати JSON» у вигляді «Колонки»): крапка
в шляху завжди вкладеність. Id, що сам є шляхом з крапкою (`debug.pages`, id сторінок у індексі, ключі summary), не
буває ключем мапи: мапа вкладається за сегментами id або стає списком `{ id, … }`. Стосується стейту і будь-якого
JSON, який клієнт обходить за шляхом (індекс сторінок, дані дебагу). Сервер відкидає запис ключа з крапкою
(перевірка в записі стейту і тест), тоді клієнтам не потрібне жодне екранування. Іде першим кроком 0 нижче.

Id без крапок (власник, 2026-12-17 00:02): крапка лишається тільки для шляху в об'єкті (стейт, `bind`). Id сторінок,
вузлів, довідників і модулів не містять крапки: роздільник `:` (`telegram:bot`, `telegram:bot:stats`), `/` лише в
адресі сторінки (маршрут), `_` всередині одного слова. Тоді id можна класти ключем куди завгодно. Окремий крок 8 після
ключів: перейменування id на сервері, вебі, Mac, у боті й сховищі (старі збережені id мігруються), план і бриф окремо.

Крок 0 зроблено (2026-12-17): у стейті, індексі, дебагу й ревізіях сторінок ключів із крапкою немає, сервер
відкидає такий запис. Лишився один ключ за id: `UiPageLayout.nodes` (мапа за id вузлів) у контракті. Його не
переробляємо на список: після кроку 8 id вузлів без крапок, і мапа за id стає допустимою.

Що знайдено (приклади, не весь перелік):
- `keepers.view.status { label: 'Не засне сам', tone: 'green' }`, `keepers.view.comment 'Тримають: Claude, …'`,
  `keepers.view.awake/sleeper { label: 'немає', tone: 'gray' }` → `keepers.blocked`, `keepers.holders[]`,
  а сесії вже є в `awake.session` / `sleep.session`.
- `telegram.view.summary['telegram.bot.stats-today']['total-src-telegram'] = "0"`: ключі з крапкою, числа
  рядками і статистика в стейті (порушує правило 3 і «дані за запитом, не в стейті», 2026-12-10). Статистика йде
  джерелом даних вузла, у стейті нічого.

- `sleep.view.summary['sleep.tracking-today' | '-days' | '-weeks' | '-months']` (власник, 2026-12-16 23:11, той
  самий скріншот показує ще й порожню гілку `sleep.view.settings {}`): це не модуль сну, а спільний механізм
  `LiveChartsService.registerSummary` (`apps/agent/src/modules/live-charts.service.ts`), що кладе підсумки
  кожної сторінки статистики в `<модуль>.view.summary.<id сторінки>`. Так само в awake, telegram, relay.
  Правиться механізм один раз, не по модулях: підсумок стає джерелом даних вузла сторінки статистики (як графік),
  у стейті нічого; `registerSummary` і `summaryStatePath` зникають. Порожні гілки (`settings {}`) у стейт не
  потрапляють. Іде кроком 1б, перед Keepers.
- `memory.view.names.<app> { title, groups: { <group>: 'Helper' } }`: назви програм — це дані (їх дає macOS), але
  лежать у `view` і повторюються (назва програми ще раз у `groups`). Стане `memory.apps.<app> { name, groups:
  { <group>: { name } } }`, мапа за id; сторінка програми бере заголовок звідти. `memory.actions` у стейті — теж
  розмітка: дії статичні в макеті, з `bind` / `disabled` на факти (рішення 4б, рядок про `memory.actions.*`).

Порядок (по одному модулю на агента: Codex, якщо вільний, інакше Sonnet; кожен зі своїми перевірками: agent tsc і тести, web tsc, Мак компіляція,
сторінка в прев'ю-вебі; Мак-аппку не ставимо без «так»):
0. Ключі без крапок: перевірка в записі стейту (відкидає ключ з крапкою, тест), індекс сторінок і дані дебагу
   переходять на вкладені мапи або списки `{ id }`; вигляд «Колонки» і «Копіювати JSON» тоді обходять шлях як є.
1. Контракт: форматери вузла (перелік, `format` на вузлі), рендер у вебі й Swift.
2. Keepers — зразок; показати власнику до решти.
3. Далі решта модулів з `view`: awake, sleep, mac, media, telegram (summary → джерело даних), webui, traffic,
   memory, bot, groups, relay, tailscale, proximity, permissions, debug.
4. Прибрати вид `view` з типів стейту і з `docs/sdui.md`; перевірка, що гілки `view` більше немає.

## Крок 8: id без крапок (план, 2026-12-17; не зроблено)

Правило (власник, 2026-12-17 00:02): роздільник у id — `:`, `/` лише в адресі сторінки, `_` всередині слова. Крапка
лишається там, де це шлях або ім'я: шляхи стейту і `bind`, імена дій, ключі налаштувань, події, назви метрик.
Адреси сторінок у браузері не міняються (`/app/web-ui/devices`), тож закладки живуть далі.

Що знайдено (аудит 2026-12-17):
- `packages/contracts/src/page-id.ts`: шаблон id з крапками, `pageId()` склеює крапкою; ним складають сторінки
  сервера (близько 30 викликів). Id вузлів пишуть руками: близько 50 літералів і 20 шаблонних рядків у
  `apps/agent/src/**/pages/*.ts` (найбільше `web-ui/pages/device-page.ts`, `traffic/pages/*`, `memory/pages/*`).
- Довідники: `dictEntry` у `packages/contracts/src/state.ts` і `apps/mac/Sources/Store/BindDict.swift` ділять id
  `<модуль>.<ключ>` за першою крапкою.
- Маршрут вебу: `apps/web/src/shell/route.ts` перетворює id ↔ адресу через крапку.
- Збережені id: сповіщення (`notices`, колонка `notice` у БД; `notices.service.ts` вкладає їх у
  `notices.dismissed` за крапками), ключ підключення `<тип>.<провайдер>` (`connections-registry.service.ts`),
  веб `localStorage` `macontrol:stats.period:<pageId>` (`sdui/node-view.tsx`), Mac `UserDefaults`
  `macontrol:items-view:<node.id>` (`ItemsNode.swift`) і ключ періоду в `TabsNode.swift`, сховище вебу
  `ui:page:<id>`.
- Бот: `callback_data` уже ділиться двокрапкою (`nav:<модуль>:<екран>`, `telegram-bot/helpers/callback-data.ts`),
  тож id екрана з `:` розірве розбір.
- Тести й фікстури з крапковими id: близько 20 файлів; моки прев'ю (`apps/web/src/mocks`) крапкових id не мають.

Рішення (планувальник, за правилами):
- Один помічник на кожен вид id у контракті: `pageId(...)` і новий `nodeId(page, ...segments)`, обидва склеюють
  `:` і перевіряють шаблон. Літерали id у сторінках переходять на них; тест обходить усі зібрані сторінки й падає на
  крапці в будь-якому id (сторінки, вузла, довідника).
- Збережені значення мігруються, а не губляться: міграція БД для `notice` і ключа підключення (`.` → `:`), веб і Mac
  читають старий ключ сховища раз, пишуть новий і стирають старий (`TODO(cleanup)`: прибрати читання старого
  ключа через місяць).
- Бот: id екрана в `callback_data` пишеться адресою з `/`; старі кнопки з крапкою розбирає той самий декодер
  (крапку читає як `/`), щоб старі повідомлення в чаті працювали.
- Сховище: старі ключі `ui:page:<id з крапкою>` прибирає синхронізація, коли індекс зміниться; перевірити, що
  `ui-sync.service.ts` видаляє сторінки, яких немає в новому індексі, інакше одноразове прибирання при старті.
- Mac: старий застосунок з новим сервером не впаде, лише довідники покажуть запасні значення з лейауту, доки Mac
  не перезібрано. Рядок у `docs/platform-sync.md`, збірка Mac лише з «так» власника.

Кроки (кожен окремим брифом, по черзі, з перевірками після кожного):
1. **8.1 Контракт.** `page-id.ts` (шаблон з `:`, `nodeId`), `dictEntry` за першою `:`, тести контракту.
2. **8.2 Сторінки сервера.** Усі `pages/*.ts` на помічники; тест-обхід «жодної крапки в id»; `ui-sync` прибирає
   старі сторінки; фікстури тестів.
3. **8.3 Збережене на сервері.** Міграції `notice` і ключа підключення, `notices.dismissed` вкладається за `:`;
   бот: кодування екрана і старі кнопки.
4. **8.4 Веб.** `route.ts`, ключ періоду в `localStorage` з переносом, тести вебу.
5. **8.5 Mac.** `BindDict.swift`, маршрут, ключі `UserDefaults` з переносом; лише компіляція `BIN_ONLY=1`.
6. **8.6 Перевірка.** `pnpm agent:dev:web`, прев'ю-сервер і прев'ю-веб; обхід стейту, індексу й сторінок на прев'ю:
   жодної крапки в id; переходи за старими адресами й закладками; бот на прев'ю вимкнений, тож бот — тестами.
