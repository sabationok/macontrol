# Реструктуризація MaControl: список змін

Розкладка зон відповідальності погоджена 2026-11-29. Позначки: `[x]` зроблено, `[ ]` відкрито, `[?]` чекає рішення.

## 1. Структура репозиторію

- [x] `agent/` → `apps/agent` (NestJS-сервер, головний процес).
- [x] `Helper/` → `apps/helper` (Swift-хелпер, єдиний, хто викликає macOS). Збирається у `apps/helper/build`.
- [x] `web/` → `apps/web` (Web UI на Next.js).
- [x] `mac/` → `apps/mac` (SwiftUI-аплікація). Збирається у `apps/mac/build`.
- [x] `app/` → `apps/app` (пакет `macontrol`, власник версій changesets).
- [x] `contracts/` → `packages/contracts` (`@macontrol/contracts`).
- [x] Swift-ресурси і інструменти належать аппці: `Resources/AppIcon.icns`, `tools/*.swift`, `scripts/parity-append.swift` → `apps/mac/{Resources,tools}`.
- [x] Документи, які стосуються лише агента, → `apps/agent/docs/` (tailscale-network-review, webhooxy-proxy-request, supergroups-module-spec, sqlite-orm-spec, auth-proxy-spec). Крос-зонні спеки лишаються в `docs/`.
- [x] `pnpm-workspace.yaml` (`apps/*`, `packages/*`), `.gitignore`, `scripts/*`, `packages/contracts` tsconfig/check, `CLAUDE.md` оновлено на нові шляхи. `pnpm-lock.yaml` перегенеровано.
- [x] Прибрано стейл: `releases/Awake-1.3.zip` (локальна копія, не трекалась), `appcast.xml` (Sparkle-фід, на цій машині його ніхто не читає: єдиний встановлений застосунок `MaControl__Dev.app` без `SUFeedURL` і без Sparkle), `Resources/awake` (старий bash-скрипт, без посилань у коді).
- [ ] Відкрито: `build/` у корені (старий вихід, gitignored) і `Resources/agent` (вихід збірки, gitignored). Вирішує користувач.
- [ ] `apps/ui`: компонентна бібліотека web. Зараз `web/src/ui` містить 2 файли, тож це окремий пакет, а не готова бібліотека. [?] Вирішити, чи робимо пакет зараз.
- [ ] Оновити `pnpm-workspace.yaml`, `package.json`-скрипти, `scripts/*.sh` і `build-info.mjs`, `CLAUDE.md`, `.gitignore`.
- [ ] Зовнішнє: у Vercel-проєкті `macontrol-umbra` `rootDirectory` вказує на `web-umbra` (`web/.vercel/project.json`). Після переїзду в `apps/web` треба виставити `apps/web` у dashboard. Це дія користувача.
- [ ] Зовнішнє: `scripts/build-mac.sh` і `scripts/build-helper.sh` вказують на шляхи `mac/` і `Helper/`. Перевірити збірку після переїзду.

## 2. Фікси

- [x] Прибрати `Vendor/Sparkle`. В активному коді посилань немає, лишилися тільки історичні згадки в docs. Апдейтер не підключений (`docs/SPEC.md:33`).
- [x] Прибрати стрейові `contracts/src/*.js` (збірки, які не відстежуються git).
- [?] `contracts/fixtures/state/*.json`: використовує `contracts/test/state.test.ts`, тобто це вхід автоматичного тесту. За правилом проєкту fixture лишається, а mock видаляється. Залишено; якщо треба прибрати, видаляємо разом із тестом.
- [ ] Entity без `BaseEntity`, таблиця без `TableName`. Див. розділ 4.
- [ ] DTO й query без валідації. Відкладено за побажанням: API агента поки не валідуємо.

## 3. Модулі агента

- [ ] `agent/src/modules/` → `sdui/` із `SduiModule`. Залишається тільки рушій: `ModulesService` → `SduiService`, `ui.controller.ts` → `sdui.controller.ts` на `/api/ui`, побудова сторінок.
- [ ] Сторінки фічей переїжджають у `<feature>/pages/`: `awake/`, `mac/`, `sleep/`, `media/`, `keepers/`, `bot/`.
- [ ] Фічі реєструються в SDUI явно через `SduiModule.forRoot({ features: [...] })`. Кореневий `modules.module.ts` стає списком фічей.
- [ ] `transports/`: реєстрація адаптерів явна, `TransportsModule.forRoot({ adapters: [...] })`. Метадані через `@TransportMeta({ id, kind, status })` або `@TransportStatusCheck()`, без сканування за рефлексією.

## 4. Сутності й контракти

- [?] `TableName` enum і `@Entity(TableName.X)` у всіх сутностях. Зараз `@Entity('metric_snapshots')` із рядком.
- [?] `BaseEntity` з `id`, `createdAt`, `updatedAt`, `deletedAt`. Для `MetricSnapshotEntity` це зміна схеми: складений первинний ключ переходить на surrogate `id` плюс unique-індекс, потрібна міграція `awake.db`.
- [ ] Контракт `Base` у `packages/contracts`.
- [ ] ORM `@my-nestjs-kit/sqlite` (npm): `BaseEntity` і `TableName` поширити через `my-nestjs-kit-maintainer`, а не локально.

## 5. Контракти: розбиття MacState

- [ ] `MacState` (`contracts/src/index.ts:19`, ~20 полів) розбити на малі контракти за зонами: сесія (`until`, `startedAt`, `duration`, `sleepStartedAt`, `sleepAt`), живлення (`battery`, `power`, `thermal`, `lidClosed`), мережа (`ssid`, `host`), аудіо (`volume`, `muted`), дисплей (`brightness`), застосунок (`appVersion`, `active`).
- [ ] `MacState` стає композицією з цих контрактів.

## 6. Рефакторинг

- [x] Стек `stats`: порти `StatsHotBuffer` і `StatsSnapshotStore`, адаптери memory / redis / sqlite. Місце: `agent/src/stats/` (переїде разом з агентом).
- [ ] `stats` переносимо в `apps/agent/src/stats` (тут уже є) і перевіряємо, що він не тягне залежності від `modules/`.
- [ ] Розкласти `services/` і `helpers/` у фічах, які зараз мають однакові імена між модулями.

## 7. Відкладено

- [ ] MCP-сервер над агентом. Це новий процес-клієнт; спершу треба його розкладку (клієнт API, без власного стану).
- [ ] Валідація DTO й query через `class-validator` (шим `src/my-nestjs-kit/validation/`).
- [ ] Валідація API агента.

## Перевірка після кожного кроку

- `pnpm typecheck` в агенті і в контрактах.
- `check:sql` (правило без raw SQL у модулях).
- Збірка агента (`pnpm build:agent`).
- Збірка web (`pnpm build:web:local`), якщо змінено web.
