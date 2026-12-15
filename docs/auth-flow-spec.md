# Spec: auth flow за каналами

Статус: спек, 2026-11-24. Завдання від lead-сесії: 9 знахідок трасування (HEAD `219efea` + незакомічений ORM) і 4 рішення
власника від 2026-11-23. Кожну знахідку підтверджено в коді (посилання нижче). Наживо через проксі не перевірялось.
Флоу в mia-flow: `http://localhost:3210/macontrol/pairing`.

Звідси посилаються: [auth-proxy-spec.md](../apps/agent/docs/auth-proxy-spec.md) (guard, стратегії, пароль, proxy через Vercel),
[connection-channels-spec.md](connection-channels-spec.md) (адреса `<networkType>:<channel>:<webUiHost>`, gateway).
Цей документ головний для кроків флоу; там, де вони розходяться, діє цей.

## Принципи (рішення власника 2026-11-23)

1. **Auth один на агента, не на канал** (Б4). Пароль, ковзна сесія, довіра пристрою і сполучення живуть в агенті
   (`agent/src/web-auth`, `agent/src/devices`, SQLite). Канал — лише стратегія guard-а: впізнає, звідки прийшло, і віддає
   principal. Жоден канал не має свого пароля, своїх сесій чи свого формату сполучення.
2. **Один власник пароля і сесії — агент** (А5). Vercel не тримає пароль і сесію (див. «Що лишається на Vercel»).
3. **Сховище конфігу Web UI знає лише логіка Web UI** (Б2). Канали в Upstash / Redis / KV нічого не пишуть. Канал, що
   став готовим, шле подію готовності `{ channel, state, address }`. `WebUiListener` в агенті (listener-патерн кіта, модуль
   Web UI) оновлює за нею опубліковану ціль. Upstash-клієнт переїжджає з `agent/src/presence` у модуль Web UI (А9).
4. **Свічі активних каналів належать Серверу** (Б1): `bot.remoteTailscale`, `bot.remoteWebhooxy` переїжджають з
   Агент → Огляд у «Сервер», разом зі збереженими значеннями.
5. **Без «relay» у наших іменах** (Б3). Наші імена: `proxy` (режим `http` | `ws` всередині), `webhooks`, id провайдера
   `webhooxy`. Wire-імена webhooxy (`relay:request`, namespace `/relay`, `X-Relay-Auth`) лишаються тільки на межі
   протоколу (клієнт webhooxy в агенті і заголовки проксі). Це стосується і коду при наступному дотику:
   `relay-request.service.ts` → `proxy-request.service.ts`, `RELAY_COOKIE_PREFIX` → `AGENT_COOKIE_PREFIX`,
   `contracts/src/relay.ts` → `proxy.ts`; документи — нижче.

## Канали і стратегії

| Канал | Адреса | Стратегія | Носій пристрою | Носій сесії |
|---|---|---|---|---|
| local | `local:loopback` / `local:lan:<ip>` | `local` | Bearer токен пристрою (LAN, http) | немає: LAN без пароля, лише довірена Wi-Fi |
| tailscale | `local:tailscale:<mac>.ts.net` | `tailscale` | кука `mc_device` | кука `mc_session` |
| webhooxy | `remote:webhooxy:<webUiHost>` | `webhooxy` | кука `mc_device` | кука `mc_session` |

LAN лишається на Bearer, поки немає https (auth-proxy-spec, відкрите питання 2). Principal `agent` (Mac-аппка, stdin,
розробка) приходить лише через `local` на loopback.

## Флоу 1. Сполучення

Один контракт для всіх каналів (А2): `pair` → `requestId` → poll. Старий формат `pair → { token }` прибрати.

| Крок | Маршрут | Principal | Що несе | SQLite | Подія |
|---|---|---|---|---|---|
| 1. Mac показує QR | — (Mac-аппка, локально) | `agent` | код одноразовий, TTL 2 хв, свій на канал | — | — |
| 2. Скан → запит | `POST /api/devices/pair { code }` | `@Public()` | код у body | — (запит у пам'яті `PairingService`) | `pairing.requested { channel, userAgent }` |
| 3. Mac питає «Дозволити?» | — | — | — | — | — |
| 4. Poll | `GET /api/devices/pair/:requestId` | `@Public()` | `requestId` | на `approved`: `devices` (`token_hash`, адреса підключення, `created_at`) | `pairing.approved` / `pairing.denied` |
| 5. Видача носія | відповідь poll на `approved` | — | local: `{ status, token }` у body; tailscale, webhooxy: кукі `mc_device` (400 днів) + `mc_session` (перша сесія 5 хв), без токена в body | `web_sessions` (лише cookie-канали) | — |

- Код з одного каналу в іншому не приймається (як зараз). «Новий код» скидає всі.
- Web UI в direct mode (`web/src/features/sdui/sources/hybrid-source.ts:41-50`) зараз чекає `{ token }` від `pair`, а
  агент віддає `{ requestId }` (`agent/src/devices/devices.controller.ts:26`) — direct mode переходить на poll, як
  сторінка `/pair`. Тоді `pair()` у hybrid-source стає тим самим хуком, що й `use-remote-pairing`.
- **Подія однакова для будь-якого каналу** (А3). Зараз Telegram-сповіщення отримує лише `via === 'tailnet'`
  (`agent/src/tailscale/listeners/tailscale-events.listener.ts:49`), тож LAN і проксі мовчать. Підписник сповіщень
  переїжджає з модуля tailscale в модуль сповіщень і слухає всі `pairing.*`; канал і `userAgent` — лише поля події, текст
  повідомлення показує канал («Новий пристрій через Tailscale / Wi-Fi / webhooxy»).

## Флоу 2. Підключення (вхід)

| Крок | Маршрут | Principal | Що несе | SQLite | Подія |
|---|---|---|---|---|---|
| 1. Shell gate | `GET /api/auth/session` | `web` або 401 `next: auth/login` | `mc_device` + `mc_session` | — (не продовжує, див. Флоу 3) | — |
| 2. Вхід паролем | `POST /api/auth/login { password, idleMinutes }` | `web-device` | `mc_device`, пароль у body | `web_sessions` (нова), ліміт спроб на пристрій | `auth.login { channel, deviceId }` |
| 3. Квиток viewer-а (поки є WS viewer) | `POST /api/devices/connect` (зараз `POST /connect` у власному роутері `relay-request.service.ts:37`) | `web` | `mc_session` | — | `device.connected { channel, deviceId }` |

**Vercel-проксі не перевіряє вхід** (А1). Зараз `web/src/app/api/mac/[...path]/route.vercel.ts:24` вимагає для
`connect` Vercel-куку `awake_session`, тож пристрій, сполучений через проксі, отримує 401 і не підключається ніколи. Має
бути так: проксі пропускає все, а пускати чи ні вирішує агент за principal.

| Маршрут через проксі | Хто проходить |
|---|---|
| `POST /api/devices/pair`, `GET /api/devices/pair/:requestId` | будь-хто (`@Public()`), агент перевіряє код |
| `POST /api/auth/login` | `web-device` (лише `mc_device`) |
| `GET /api/auth/session`, `POST /api/auth/touch`, `POST /api/auth/logout` | `web` |
| `POST /api/devices/connect` і решта API | `web` |

Маршрути вище — роути HTTP-застосунку агента. Через проксі зараз іде не він, а окремий роутер
`relay-request.service.ts` (`/pair`, `/pair/:id`, `/connect`) з `via: 'remote'` і без `web-auth`. Ціль — доставляти
запит з webhooxy в той самий HTTP-застосунок in-process (auth-proxy-spec, відкрите питання 3), тоді таблиця вище діє для
всіх каналів однаково, а власний роутер зникає.

`device.connected` — це та сама подія, що й для інших каналів, канал — поле. Telegram-сповіщення про вхід —
налаштування модуля сповіщень, не каналу.

## Флоу 3. Сесія

Ковзна сесія: `idle_minutes` 2 / 5 / 10, `now - last_active_at > idle_minutes` → відкликається.

**Активність — це дія користувача, а не polling** (А4). Зараз `WebSessionsService.validate`
(`agent/src/web-auth/services/web-sessions.service.ts:43`) оновлює `last_active_at` на кожен запит, а Web UI опитує кожні
2 с (`use-ui-tree.ts:10`, `use-hybrid-tree.ts:16`), тож поки вкладка відкрита, сесія не спливає ніколи. Має бути так:

- `validate` лише перевіряє і повертає `expiresAt`, нічого не пише;
- `last_active_at` продовжують тільки:
  - `POST /api/auth/touch` — його шле `use-idle-logout` на мишу, клавіші, дотик, скрол (не частіше ніж раз на хвилину);
  - `POST /api/auth/login` (нова сесія);
  - дії користувача: `POST /api/ui/events` (дія чи налаштування модуля). Мутація — це завжди дія людини;
- `GET` (дерево UI, статистика, `auth/session`) сесію не продовжують;
- `devices.last_seen_at` — «коли пристрій востаннє був видно», до сесії не має стосунку. Пишеться не частіше ніж раз на
  хвилину на пристрій (`pairing.service.ts:164` зараз пише на кожен запит).

| Крок | Маршрут | Principal | SQLite | Подія |
|---|---|---|---|---|
| Дія | `POST /api/auth/touch`, `POST /api/ui/events` | `web` | `web_sessions.last_active_at` | — |
| Сплив | будь-який запит після idle | → `web-device`, 401 `next: auth/login` | `web_sessions.revoked_at` | `auth.expired { deviceId }` |
| Вихід | `POST /api/auth/logout` | `web` | `web_sessions.revoked_at`, кука `mc_session` чиститься | `auth.logout { deviceId }` |

## Флоу 4. Відкликання

| Крок | Звідки | Principal | SQLite | Подія |
|---|---|---|---|---|
| Відкликати пристрій | Mac-аппка (команда `revoke` через `devices-bridge.service.ts:49`) або Telegram | `agent` / бот | `devices` (видалення або `revoked_at`), усі його `web_sessions.revoked_at` | `device.revoked { channel, deviceId }` |
| Живі з'єднання | — | — | — | WS: агент закриває viewer-а цього пристрою (kick); http: наступний запит → 401 |

Відкликання однакове для всіх каналів: пристрій прив'язаний до каналу, але гасить його агент, не канал.

## Звідки дія: source з principal (А8)

Зараз `onSettingChanged` модулів шле в Mac завжди `'web'` (`agent/src/modules/awake/awake.mac-module.ts:49`), тож Mac пише
«Web UI: …» і на команду з Telegram чи самої аппки. Має бути так: source береться з principal запиту і доходить до модуля
разом зі зміною.

| Principal / вхід | `ModuleSource` |
|---|---|
| `agent` (Mac-аппка, stdin) | `mac` |
| `device`, `web` | `web` |
| бот (оновлення Telegram) | `telegram` |
| `web-device` | налаштувань не міняє (403) |

`ModulesService.dispatch(event, source)` вже знає source. Його треба передати далі: `onSettingChanged(key, value, ctx,
source)` (або `ctx.source`), і `ctx.sendToMac(command, source)` бере його звідти, а не літерал. Канал у source не входить
(див. коментар `module-source.ts`): канал іде полем адреси.

## Що лишається на Vercel (А5)

Зараз два набори пароль + сесія: Vercel (`awake_session`, `DASHBOARD_PASSWORD`, `SESSION_SECRET`,
`web/src/server/session-cookie.ts`) і агент (`mc_session`, `MACONTROL_DASHBOARD_PASSWORD`). Лишається один — агент.

На Vercel лишається тільки:
- статика Web UI і Next-проксі `api/proxy/[...path]` (перейменування `api/mac`);
- читання цілі зі сховища (`baseUrl`, ключ підпису, `headers`) на кожен запит і підпис `X-Proxy-Sign`;
- сторінки `/app/login`, `/app/pair` — ті самі, що в local-збірці, і ходять на агент через проксі.

Прибрати після переходу: `awake_session`, `awake_idle`, `DASHBOARD_PASSWORD`, `SESSION_SECRET`, `isValidSession`,
перевірку в `route.vercel.ts:24`, видачу Upstash-доступу за Vercel-сесією.

## Перехід на `/api/proxy` без падіння dev (А7)

Зараз Vercel-проксі шле `X-Relay-Key` на `/api/relay/rooms/:roomId/request/*` (`route.vercel.ts:34-36`), а webhooxy
PR #16 цей шлях прибирає. Порядок, щоб dev не впав у день мержу #16:

1. **Агент:** стратегія `webhooxy` приймає обидва шляхи: старий `relay:request` без `x-webhooxy-proxy-url` і новий з
   `X-Proxy-Sign`, перевіреним через `verifyProxySign(secret, headers['x-webhooxy-proxy-url'], headers['x-proxy-sign'])`.
2. **Агент:** канал webhooxy шле подію готовності; `WebUiListener` публікує ціль (`baseUrl` = `<webhooxy>/api/proxy`,
   ключ підпису, `headers` з `X-Relay-Auth`).
3. **Vercel:** проксі бере ціль зі сховища, якщо вона там є, і шле на `/api/proxy` з `X-Proxy-Sign`. Немає цілі — старий
   шлях з `X-Relay-Key`. Деплой dev.
4. **Перевірка на dev:** сполучення, вхід, дія через новий шлях (спершу на гілці webhooxy з #16, задеплоєній у dev).
5. **webhooxy:** мерж PR #16 у dev — лише після кроку 4. Запит про порядок мержу йде в сесію webhooxy.
6. **Прибрати:** запасний шлях у проксі, `WEBHOOXY_RELAY_REQUEST_KEY`, `WEBHOOXY_ROOM`, `WEBHOOXY_WORKSPACE` з env
   Vercel, старий шлях у стратегії агента.

## Порядок реалізації

Реалізацію не починати, поки власник не закомітить ORM (у робочому дереві ~76 незакомічених файлів `agent/src`, зокрема
`devices`, `web-auth`, `sessions`). Після коміту:

1. А2 (pair → poll у direct mode), А3 (подія сполучення для всіх каналів), А8 (source з principal) — малі й незалежні.
2. А4 (активність без polling) — `web-auth` + `use-idle-logout`.
3. А1 + А5 + А7 разом, бо це один перехід Vercel-проксі; А7 залежить від webhooxy PR #16.
4. Б1 (свічі в «Сервер») — з етапом 6 плану (`docs/plans/2026-11-23-channels-naming-plan.md`).

## Пароль, критичні команди, захист каналу (рішення власника 2026-11-27)

**Пароль лишається на сервері.** Вхід порівнює пароль, як зараз (`DashboardPasswordService`). Варіант «сервер не знає
пароля» (пароль лише розблоковує ключ пристрою, логін — підпис `nonce`; OPAQUE для входу без QR) відкладено.

- Задається і змінюється лише в Mac-аппці через Touch ID (сторінка «Вхід», уже є). Забув пароль — задаєш новий там
  же: старий не потрібен, Touch ID підтверджує власника. Пароль ніде не показується.
- Ціль: на диску не пароль, а хеш. Зараз `secrets.env` тримає його відкритим текстом, а scrypt рахується з сіллю
  процесу лише для порівняння. Має бути `scrypt$N$r$p$salt$hash` з власною сіллю; значення з env / Envify можна
  дати і відкритим текстом, і в цьому форматі.
- Зміна пароля і серія хибних спроб — сповіщення власнику (Telegram; email не маємо). Ліміт спроб переживає
  рестарт агента.
- Пароль приймається лише по https (tailnet, Vercel); на LAN по http — ніколи.

**Критичні команди з Web UI підтверджуються в боті.** Бот лишається як є. Команда, яка змінює захист або дає доступ
(список уточнити: зняти блокування, вимкнути «Поруч», дозволити пристрій, змінити пароль чи ключі), з Web UI не
виконується одразу: агент шле в чат бота кнопку «Підтвердити», і лише після неї виконує. З Mac — як зараз, Touch ID.

**Політика — за каналом, а не «Web UI» загалом** (власник, 2026-11-27). Ризик компрометації залежить від шляху, яким
прийшла команда: Mac-аппка, бот (текст), Telegram Mini App (через Vercel, з `initData`, підписаним токеном бота),
Web UI локально (LAN), Web UI через Tailscale, Web UI через проксі (Vercel), Web UI через webhooks (webhooxy).
Сторінка «Безпека» — зведення за каналами («N з 7 дозволено») і кнопка «Відкрити…», що відкриває окреме вікно
«Безпека · Канали» (кнопка `UiWindowButton`). Кожен канал — окрема сторінка в індексі (`window`, `parent`, `status`,
`muted`): вікно будує з них навігацію (Umbra `Tree`) і бере сторінку вибраного каналу за `id`, як головне вікно, тож
зміни приходять наживо без перезбирання аппки. Дерево каналів: Private Networks ›
Tailscale; Proxy › webhooxy › Тунель | Вебхуки; Telegram › бот › Команди в чаті | Mini App › з Vercel | з Tailscale;
Local › LAN. Vercel як канал немає: він лише робить rewrites і сам не знає, куди стукатись, тож запити через relay —
канал webhooxy. Вузол успадковує дозволи батьківського, доки не задасть свої; у рядку «так / ні» («через бот» —
наступний крок). Mac не показується: йому дозволено все. Лише Mac (scope `mac`): Web UI цього не бачить, сервер
приймає зміни лише з source `mac`. Вузла-дерева в контракті немає (рішення в `docs/sdui.md`: усе на індексі). Дефолти:
усе «ні», крім: таймер сну — з будь-якого каналу; «Лишити без сну» (Awake / Sleeper) — Mac, бот, Web UI через
Tailscale. Канал агент бере з `via` запиту і principal, не з того, що каже клієнт.

**Секрети в Envify.** Значення там — або відкритий текст, або вже зашифроване нами (з префіксом формату, напр.
`mc-enc:v1:…`): агент знає формат і розшифровує сам, Envify бачить лише шифротекст. Розшифрування на фронтенді
(щоб побачити значення) — окрема робота, у тому числі на боці Envify.

**Підпис і шифрування — наступний етап** (схеми в сесії «Auth flow»): ключі пристрою при сполученні через QR,
відбиток ключа агента в QR, підпис команд (`method + path + hash тіла + час + nonce`), секрети через ECDH + AES-GCM,
`extractable: false` у браузері. Тоді зникає довірена Wi-Fi. Порядок: спершу публічна Wi-Fi і Mini App, webhooxy
останнім.

**Канал на LAN (власник, 2026-12-10).** Сторінка (html, js) іде звичайним http, а кожен виклик API, колбек і команда —
зашифрованими. Деталі протоколу: `docs/lan-channel-spec.md`. Як пункти «наступного етапу» вище лягли в код:
- відбиток ключа агента в QR — статичний X25519-ключ сервера у фрагменті `#p=<код>&k=<S>`;
- ECDH + AES-GCM → X25519 + ChaCha20-Poly1305 на `@noble/*`: http на LAN не «безпечний контекст», `crypto.subtle`
  там немає, тож і `extractable: false` там неможливий; ключі каналу живуть лише в пам'яті вкладки;
- підпис кожної команди (`method + path + hash тіла + час + nonce`) — кожен запит запечатано ключем каналу разом із
  методом, шляхом і тілом, лічильник у кадрі не дає повторити запит (вікно 1024); пристрій має свій Ed25519-ключ
  із сполучення і підписує ним `hello` каналу; токена пристрою на LAN більше немає;
- пароль не їде нікуди: вхід підписом `auth-by-sign` (і на LAN, і на Tailscale), сервер тримає лише публічний ключ.

**Бандл з Vercel.** Самоперевірка хешу бандлу нічого не дає. Основне: кнопка Mini App веде на `https://<mac>.ts.net`
(код віддає агент; перевірити, що webview Telegram бачить MagicDNS). Запасне: агент звіряє хеші деплою Vercel зі
своєю збіркою і блокує вхід з origin Vercel при розбіжності.

**Tailscale serve** (зроблено 2026-11-27): агент вимикає лише свій handler `/` (`--set-path=/ off`) і не перезаписує
корінь 443, зайнятий іншою програмою. Далі: свій шлях (`--set-path=/macontrol`) або порт, з `basePath` у Web UI.

## Модель доступу: план (2026-12-15)

Рішення власника 2026-11-23, підтверджені 2026-12-09 і 2026-12-15; тут лише як вони лягають у код. Діє над
старішими рядками вище (LAN на Bearer, Vercel без власного входу — А5).

| Шлях | Що діє |
|---|---|
| Mac-аппка (`server.sock`), браузер на `127.0.0.1`, Tailscale | нічого додаткового: loopback і tailnet-порт ідуть відкрито (TLS на tailnet дає serve) |
| LAN / будь-яка Wi-Fi | шифрований канал на весь `/api/*` + вхід підписом (`lan-channel-spec.md`, зроблено 2026-12-10, у `dev` не був) |
| webhooxy | лише кадри того самого каналу: webhooxy бачить шифротекст, власний роутер `/pair`, `/connect` прибирається |
| кожен хостований веб (Vercel, раннер, Render…), усе через раннер чи тунель | веб — окремий клієнт зі своєю парою ключів; читає лише своє сховище; дані в сховищі зашифровані для цього вебу; вхід у веб — підписом |

**Пароль ніде не їде.** Сервер тримає лише credential `auth-by-sign` (публічний ключ, сіль, параметри KDF). Браузер
рахує ключ із пароля сам і підписує challenge. Так і на LAN, і на Tailscale, і на хостованому вебі.

### Хостований веб = клієнт із ключами

- **Пара ключів вебу** (X25519): створює сервер, по одній на веб × stage. Публічна частина і `webId` лишаються на
  сервері (таблиця вебів), приватна йде лише в env вебу (`MACONTROL_WEB_ID`, `MACONTROL_WEB_KEY`) разом із
  публічним ключем сервера `MACONTROL_SERVER_KEY` (закріплений у env, ніколи не береться зі сховища). Публічний
  ключ називає веб, приватний доводить його: без нього веб не прочитає жодного значення.
- **Шифрування сховища.** Ключ даних вебу = `HKDF(ECDH(ключ сервера S, ключ вебу), salt = webId, info =
  "macontrol-web-store:v1")` — статичний обмін, у сховище жоден ключ не пишеться. Кожне значення (`ui:shell`,
  `ui:page:*`, `ui:state`, патчі стану, пульс, повідомлення pub/sub) — `mcs1.<nonce>.<шифротекст>`,
  XChaCha20-Poly1305, AAD = ім'я ключа. Імена ключів лишаються відкритими (виконавець маршрутизує за префіксом).
  Веб без ключів або значення без `mcs1.` — помилка, відкритого запасного шляху немає.
- **Вхід у хостований веб.** Сервер публікує credential власника (`auth:owner`, теж зашифровано для вебу).
  Next-сервер вебу видає challenge, браузер підписує його, Next звіряє підпис і ставить свою куку сесії
  (HMAC-ключ із приватного ключа вебу). `DASHBOARD_PASSWORD` і `SESSION_SECRET` прибираються.
- **Реєстр хостів** (провайдери `vercel`, `runner`, `render`…): ядро знає лише «веб» і «хост»; адаптер хоста каже, як
  ключі потрапляють у env цього хоста. Сервер показує кожен веб у списку підключень (хост, stage, коли створено,
  «Відкликати» = нова пара, старі дані нечитні).
- Шов зі сховищем (4б.11, головна сесія): порт `WebStoreSealer.seal(webId, storeKey, value)` в агенті і
  `openStored(storeKey, sealed)` у читанні вебу; транспорт (`WebStoreService.exec`) не міняється. Узгоджено через
  нотатку `store-encryption-interface.md`.

### Порядок (малими шматками, кожен зі своїми перевірками)

1. Канал LAN і вхід підписом (гілка 2026-12-10) — перенести на `dev`.
2. `web-seal` у `packages/channel`: ключі вебу, ключ даних, `seal` / `open`, тест-вектори.
3. Модуль `web-clients` в агенті: таблиця вебів, реєстр хостів, генерація пари, `WebStoreSealer`.
4. Читання і вхід на вебі (`apps/web/src/server`) — після 4б.11 або разом із головною сесією.
5. webhooxy лише кадрами каналу.
6. Список підключень показує веби — коли модуль `connections` буде в `dev`.

### Пропозиції власнику

- **Як приватний ключ потрапляє на хост.** Пропоную: раннер — сервер пише його в env проєкту раннера сам (усе на
  цьому Mac); Vercel і Render — кнопка на Mac із Touch ID запускає CLI хоста (`vercel env add`), ключ іде з процесу
  в процес і ніде не показується. Альтернатива — показати ключ один раз і вставити руками (простіше, але ключ
  потрапляє в буфер обміну).
- Після переходу власник один раз задає пароль на Mac заново (старий хеш не дає credential) і заново сполучає
  пристрої на LAN (у них немає ключа пристрою).

## Відкрите

- Чи лишається WS viewer (`connect`, квиток), коли весь Web UI ходить через `/api/proxy` у режимі `ws`. Якщо ні —
  крок 3 Флоу 2 і `relay:authorize` / kick зникають, відкликання діє через 401.
- Telegram-сповіщення про кожен вхід (`auth.login`) чи лише про нові пристрої — налаштування модуля сповіщень.
