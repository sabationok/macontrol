# Spec: env-набори сервісів і референси на них

Created 2026-12-15; reworked the same day by the owner's correction: «енв набір — це набір для кожного сервісу,
декілька, а не один, і з значенням за замовчуванням. Це буквально `qr.local_runner.URL`, отак має бути референс».
Mockup: `docs/mockups/env-sets.png`. Status: proposal, waits for the mockup's approval. Nothing built.

## Why

Addresses of other services are hardcoded per stage in `apps/agent/src/config/agent-config.ts` (`STAGE_DEPS`):
`qrServiceUrl`, `webUrl`, `webhooxyUrl`, `envifyUrl`. Switching the QR service from the local runner to Vercel needs an
env edit and a restart. The runner already solves this with named env sets and `${{ set.KEY }}` references.

## Model (as in the runner)

- **Service**: an outside thing the server talks to: `qr`, `web`, `webhooxy`, `envify`. Any number more.
- **Set**: one named variant of a service's variables. A service has several: `qr.local_runner`, `qr.vercel`. One of
  them is the service's **default set**.
- **Value**: `KEY=value` inside a set: `qr.local_runner.URL = http://qr-service-web-dev.localhost:3173`.
- **Reference**: whoever needs a value holds a reference, never a literal:
  - `${{ qr.local_runner.URL }}`: exactly that set;
  - `${{ qr.URL }}`: the service's default set.
  Switching the default set of `qr` moves every `${{ qr.URL }}` at once; a pinned `${{ qr.vercel.URL }}` stays.
- QR is not a connection: connections are transport types × providers (relay, tunnel, proxy, private network).

## Data

- `env_services`: `id`, `name` (slug, unique: `qr`), `title`, `defaultSetId`, `createdAt`, `deletedAt`.
- `env_sets`: `id`, `serviceId`, `name` (slug, unique per service: `local_runner`), `title`, `createdAt`, `deletedAt`.
- `env_values`: `id`, `setId`, `key` (`URL`, upper case like env), `value`, `kind` (`text` | `url` | `secret`),
  `updatedAt`; unique (`setId`, `key`). A `secret` value stores only a reference to the secret store, never the value;
  the page shows «задано / не задано».
- Migration seeds today's `STAGE_DEPS` as sets: `qr.local_runner` (default) and `qr.vercel`; `web.local_runner`
  (default) and `web.vercel`; `webhooxy.railway_dev`; `envify.vercel`.

## Who holds references

- A module declares in its manifest the config keys it reads, with a default reference:
  `{ key: 'qr.service.url', label: 'Сервіс QR', default: '${{ qr.URL }}' }`. The page of that module shows the row
  with a picker of references (`qr` default, `qr.local_runner`, `qr.vercel`) and the resolved value under it.
- Resolution: the module's stored reference (or its default) → `EnvResolver.resolve(ref)` → value. An env variable
  given at start (`QR_SERVICE_URL`) still wins for a run by hand, and the row says so.
- Modules own their branch: the env module owns services, sets and values; the module that reads a key owns only the
  reference it holds.

## Server

- Module `env-sets` (`apps/agent/src/env-sets`): entities, repositories, `EnvSetsService` (services, sets, values,
  `setDefault`), `EnvResolver.resolve('${{ … }}')`, a reference parser shared with the contracts.
- A change of a value or a default set patches state `env` and emits `env.changed`; QR links, the web store client and
  the bot's mini app button recompute. No restart.
- Writes are controlling data: `@Protect('encrypt')` on LAN, like other settings.

## UI (server pages, both clients)

- Page «Середовища»: one card per service; rows are its sets, the default one marked «за замовчуванням»; «Додати набір».
- Set modal from the row's gear: its `KEY = value` rows, the reference to copy (`${{ qr.local_runner.URL }}`),
  «Зробити за замовчуванням», «Видалити».
- A module row that reads a key: picker of references, resolved value under it in small blue text.

## Open steps

1. Owner approves the mockup.
2. Contracts: reference syntax and parser, manifest config-key declaration, state branch `env`.
3. Server module + migration + resolver; QR first, then web, webhooxy, envify; `STAGE_DEPS` goes away.
4. Pages; platform-sync row.
