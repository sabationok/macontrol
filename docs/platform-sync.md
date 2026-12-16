# Platform sync log

Every change the owner can notice gets a row here in the same task that makes it, whichever platform it starts on.
A row says where it is done and where it still has to come. The Mac app is built only when no row has the Mac column
at «чекає» (owner, 2026-12-12: «у аппці додано всі зміни як і у вебі»).

- Columns: **Сервер** (`apps/agent`), **Веб** (`apps/web`), **Mac** (`apps/mac`, incl. the vendored Umbra).
- Values: `є` done in the working tree · `чекає` must be ported · `—` has no meaning there (say why in the note) ·
  `збірка` done but not in an installed build yet.
- A row leaves the table when every column is `є` or `—` and the Mac app with it is installed; the history is git.
- A deliberate difference stays as a row with `—` and the reason, so nobody ports it by mistake.
- `macontrol-client-catchup` reads this file first; a session that ships something on one client adds the row.

| Дата | Зміна | Сервер | Веб | Mac | Примітка |
| --- | --- | --- | --- | --- |
| 16.12 | Модальні вікна зі склом: фон під ними розмитий і просвічує, кути більш заокруглені, як у системних діалогах macOS | — | є | збірка | Веб: `u-modal` (`ui-shim/modal.css`). Mac: скло в Umbra `Modal`, листи без свого фону (`presentationBackground(.clear)`); перевірено лише компіляцію, не встановлено. |
| 16.12 | «Тривалість» (Awake, Sleeper): «Свій…» відкриває вікно з барабаном годин і хвилин, 5 хв – 24 год, крок 5 хв | є | є | збірка | Mac: перевірено лише компіляцію, не встановлено. |
| 16.12 | «Повернути сон при заряді»: варіанти 5–25% і «Свій…» з вікном, де вписується цілий відсоток 1–99 | є | є | збірка | Mac: перевірено лише компіляцію, не встановлено. |
| 16.12 | Власна сторінка модуля (Awake…) більше не вкладка поруч зі своїми дітьми: у шапці її назва заголовком, вкладки лише дочірні; глибше заголовок стає крихтами, шапка нижча (анімація, без неї за зменшеного руху) | — | є | збірка | Mac: `Shell/Nav/NavOf.swift` (порт `navOf`), `NavHeader`/`AppShell`; перевірено лише компіляцію, не встановлено. |
| 16.12 | Таймер сесії — окремий блок угорі сторінки, картка під ним починається з вкладок «Період \| Час» | є | є | чекає | Mac: прибрати `shared`, якщо його додано в розбір |
| 16.12 | Після перезапуску сервер оновлює змінені сторінки навіть за незмінного індексу | є | є | — | Веб dev і прев’ю отримує оновлення через сховище. Mac читає сторінки напряму. |
| 16.12 | Awake і Sleeper — «Період / Час» по центру в окремому рядку на всю ширину, таймер під ними. У заголовку статистики перемикач менший | є | є | чекає | Mac — підтримати `shared`, розтягнути вкладки секції та зменшити перемикач у заголовку. |
| 16.12 | Прев'ю читає власне сховище, куди пише прев'ю-сервер, замість застиглої копії dev; вкладку «Прев'ю» з вибором інтервалу копії прибрано | є | є | — | Mac: у аппки прев'ю немає. Сервер: `scripts/server-preview.sh` передає `MACONTROL_WEB_URL` / `MACONTROL_WEB_STORE_PASSWORD` / `MACONTROL_WEB_STORE_RESERVE_KEY`. |
| 16.12 | Вибір часу на трьох рядках із підсвіченим значенням і переходом через нуль. Одна подія прокручування зміщує барабан щонайбільше на один рядок | — | є | є | На Mac ще не перевірено у збірці. |
| 16.12 | Бокове меню ховається у висувну панель у вікні вужчому за 820 | — | є | є | |
| 16.12 | Мінімальна ширина вікна аппки 480 | — | — | є | Веб: ширину вікна визначає браузер. |
| 16.12 | Вузьке вікно: сторінка не ширша за вікно, крихти шапки скорочуються («…», потім лише «‹» і назва), вкладки й перемикачі стають списком | — | перевірити (головна сесія) | є | Mac: `UI/Molecules/NavHeader.swift` (тимчасова підміна), `ChoiceNavTabs`, `ChoiceSwitch`, панель списку в `ItemsNode`. |
| 16.12 | Mac читає невідомий вид елемента (`control`) як «без елемента»: рядок лишається з назвою, сторінка не падає; невідоме поле форми — як текст. Справжні чіпи й поле часу вкладки «Час» для Mac — окремими рядками, коли з'являться | — | — | є | Mac: `UiControl.unsupported`, перевірка `scripts/check-unknown-control.sh`. Mac: чіпи й поле часу є. |
| 16.12 | Період на сторінках статистики — рядок-фільтр: «Період» зліва, вибір справа (раніше перемикач по центру) | є | є | чекає | Mac: `TabsNode` у режимі сторінки читає `label` (зараз поле ігнорується; файл має чужі незакомічені правки). |
| 16.12 | Рядок вкладок і фільтра більше не темніший за картку (без власного фону; на сторінці й у секції) | є | є | чекає | Mac: `TabsNode` прибрати фон рядка. |
| 16.12 | Розділ «Розширені налаштування» на сторінці сесії тепер зветься «Більше» | є | є | є | Мітка приходить із сервера. |
| 16.12 | Перемикачі сторінок і блоків, список понад п’ять пунктів, джерела сповіщень Telegram | є | є | чекає | На Mac перевірити розміщення й вибір із довгого списку. |
| 16.12 | Вкладки навігації в шапці починаються зліва, в одній лінії з крихтами; центр лишається лише у перемикачів сегментів | — | є | чекає | Mac: `ChoiceNavTabs` вирівняно `.leading`, компіляція зелена, не встановлено. |
| 15.12 | Кнопки «Web UI» і «Відкрити» лише для HTTPS, інакше в меню чату — команди | є | — | — | Кнопки Telegram формує лише сервер. |
| 15.12 | Підключення до сервісів Deploy Hub за адресами *.localhost | є | — | — | Зміна лише в запитах сервера Node.js. |
| 15.12 | 4б.11 В · Веб одразу показує зміни й повідомляє про недоступність сервера Mac після 90 с без пульсу | є | є | — | Лише веб на хостингу. Mac має власний канал. |
| 15.12 | 4б.11 Б · Сервер публікує стан Mac, зміни сторінок і пульс кожні 30 с | є | є | — | Веб підписується на канал свого сховища. Локальний клієнт Mac без змін. |
| 15.12 | 4б.11 А · Веб на раннері читає власне сховище, прев’ю використовує знімок і моки | є | є | — | Реєстрація сервера в частині Б. Локальний веб на Mac без змін. |
| 12.12 | Кнопки з Touch ID | чекає | чекає | є | вебу: видно, вимкнено з підказкою «Лише в аппці на Mac»; чекає Codex, після 12:33 |
| 12.12 | Ще не підключені сторінки приглушені в меню (`muted`) | є | чекає | є | чекає Codex, після 12:33 |
| 12.12 | Пульсуюча точка в рядку | — | є | — | свідомо: Mac без нескінченних анімацій (батарея) |
| 15.12 | Одна модель навігації: `navOf`, `NavHeader`, меню на один рівень, без `tab` | є | є | чекає | Mac: `Lib/SidebarSections.swift` ще читає `tab` (декодує як nil), порт — окремий шматок, збірка лише з «так» власника |
| 15.12 | «Памʼять»: цифри, списки й графіки з джерел даних `memory.overview` / `.app` / `.group` / `.events`, не зі стейту (крок 4б.2) | є | чекає (4б.5: сторінки порожні) | є | клієнт має читати `data` вузла з `query.part`; `null` у значенні — вузол не малюється |
| 15.12 | Сервер не пінгує сховище: налаштування «Пульс для Vercel» і `ui:alive` прибрано; сайт не показує «Mac онлайн / офлайн» | є | є | — | Mac цього пульсу не мав. TODO(4б.7): офлайн за часом останнього запису |
| 15.12 | Веб не питає сервер за таймером: індекс і сторінка читаються раз, зміни йдуть живим каналом; Vercel-веб читає сховище при відкритті й на «Оновити» (крок 4б.0, 4б.9) | чекає (4б.0-server: подія сполучення в каналі) | є | — | Mac не опитував. Поки сервер не віддає рішення сполучення довгим запитом чи подією, сторінки сполучення (`/pair`) не дочекаються відповіді Mac |
| 15.12 | «Трафік»: цифри, списки й графіки з джерел даних `traffic.overview` / `.app` / `.limits` / `.networks`, не зі стейту (крок 4б.3) | є | чекає (4б.5: сторінки порожні) | є | клієнт читає `data` вузла з `query.part`; `null` — вузол не малюється. Рядок ліміту програми втратив бейдж статусу (`UiItem.data` збігається з `UiNodeBase.data`): стан каже смуга під ним |
| 15.12 | Історії й журнали з джерел даних, не зі стейту (крок 4б.4): `awake.history` / `.log`, `sleep.history`, `keepers.others` / `.apps` / `.rules`, `bot.journal`, `debug.records.local` / `.records.mac` / `.audiences.local` / `.audiences.all`; збирач більше не відкидає «великі» ключі | є | чекає (4б.5: ці сторінки порожні) | є | клієнт читає `data` вузла з `query.part` (Керувальники); `null` — вузол не малюється. Залишок у стейті — не історії (банери, підказки, меню дій): бюджет 20 КБ ще не досягнуто |

## Канал і вхід на LAN (клієнти: Web UI, Mac app, Telegram bot)

One row per owner-visible change; a column per client. A client is built or released only when no row waits on it.
A row leaves once every column is done and installed.

| Change | Web UI | Mac app | Telegram bot |
|---|---|---|---|
| LAN: every browser request is signed by the paired device key, pages are read plain, the server config decides what is encrypted (2026-12-15) | done | no meaning: the app talks to the server over the local socket | no meaning: the bot goes through Telegram, not LAN |
| Add-time chips (+15 / +20 / +30 хв) on Awake / Sleeper session cards and the wheel time field in the «Час» tab (2026-12-16) | done | є | no meaning: the bot keeps its own extend action |
| Narrow window: smaller crumbs that fold, tab rows and segmented controls that do not fit become a select, grids cannot outgrow the window (2026-12-16) | done | waits: `mac-structure` session | no meaning: the bot has no layout |
| Page tab row centred in the content column; starts from the left where it cannot fit (2026-12-16) | done | done in source, compile-checked, not built or installed | no meaning: the bot has no layout |
