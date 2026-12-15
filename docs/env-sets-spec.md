# Spec: середовища (набори адрес і конфігів, як env sets у ранері)

Created 2026-12-15 from the owner's request: «зроби список envs щось як от у runner і можеш мати тоді різні конфіги
як от доступ до qr server локально чи версель просто підміняючи можна і окремою таблицею у бд для таких от речей;
якщо немає connections тоді qr-server буде черговим connection entity». Mockup: `docs/mockups/env-sets.png`.
Status: proposal, waits for the mockup's approval. Nothing built.

## Why

Addresses of other services are hardcoded per stage in `apps/agent/src/config/agent-config.ts` (`STAGE_DEPS`):
`qrServiceUrl`, `webUrl`, `webhooxyUrl`, `envifyUrl`. Switching the QR service from the local runner to Vercel needs an
env edit and a restart. The global rule says the address comes from env, and the runner already has named env sets.

## Decision (planner, by existing rules)

- **One table pair, not a connection.** Connections are transport types × providers (relay, tunnel, proxy, private
  network); the QR service is not a transport. So the owner's first option: a separate table for such values.
  `connections` stays a code registry.
- **Env set** = a named set of values, like `deploy-hub-runner env project`: «Локально · ранер», «Vercel», any
  number more. One set is active per stage. The server reads a value as: active set → the module's default → none.
- **Keys are declared by modules** in their manifest (`env: [{ key, label, kind: 'url' | 'text' | 'secret', default }]`),
  dot names: `qr.service.url`, `web.url`, `webhooxy.url`, `envify.url`. The env module builds its pages from the
  manifests; no module writes into it (modules own their branch).
- **`STAGE_DEPS` becomes the defaults** of those keys; an env variable (`QR_SERVICE_URL`, …) still wins for a run by
  hand, as today, and the page shows that the value is pinned by env.
- **Secrets are not values here.** A key of kind `secret` stores only a reference to the secret store (`secrets`
  module), never the value; the page shows «задано / не задано».

## Data

- `env_sets`: `id`, `name` (slug, unique), `title`, `stage` (`dev` | `production` | `preview`), `activatedAt` (nullable
  time; the active set of a stage is the one with the latest `activatedAt`), `createdAt`, `deletedAt`.
- `env_values`: `id`, `setId`, `key`, `value`, `updatedAt`; unique (`setId`, `key`). A key absent from a set means
  «за замовчуванням».
- Migration seeds two sets for `dev`: «Локально · ранер» (QR and web on `*.localhost:3173`, active) and «Vercel»
  (`qr-coder-srv.vercel.app`, `macontrol-dev.vercel.app`).

## Server

- Module `env-sets` (`apps/agent/src/env-sets`): entities, repository, `EnvSetsService` (`list`, `create`, `rename`,
  `activate`, `setValue`, `resetValue`, `remove`), `EnvResolver.get(key)` used by everyone who now reads
  `AgentConfig.qrServiceUrl` / `webUrl` / … .
- A change of the active set or a value patches state `env.active` and `env.values` and emits `env.changed`; the QR
  link in state, the web store client and the bot's mini app button recompute from it. No restart.
- Actions are controlling data: `@Protect('encrypt')` on LAN, like other settings writes.

## UI (pages from the server, both clients)

- Sidebar «Середовища» under the server module group; page = list of sets (title, stage, «Активне» badge, count of
  overridden keys), «Додати».
- Set page (or modal from the row's gear, like the webs list): rows per declared key, grouped by module; value with
  the default under it in small blue text («… — за замовчуванням»), «Скинути» per row, «Зробити активним» in the head.
- Where a value is used (QR in pairing, web rows in the overview) a small line «з середовища «Локально · ранер»».

## Open steps

1. Owner approves the mockup.
2. Contracts: manifest `env` declaration, state branch `env`.
3. Server module + migration + resolver; switch QR first, then web, webhooxy, envify.
4. Pages; platform-sync row (web and Mac render the same pages, no Mac code expected).
