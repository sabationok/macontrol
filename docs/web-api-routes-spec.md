# Web: Next `/api/**` routes on one builder (2026-12-15)

The auth session found this, and the owner noticed it the same day. None of the 19 route handlers in `apps/web/src/app/api/**` is built with `createApiRoute()`. The global skill `frontend-nextjs` § «Route builder for `/api/**`» requires that builder.

Today each family carries its own wrapper. The store routes use `handle()` in `server/store/store-http.vercel.ts`. The auth, ui, mock and web-config routes hand-write `NextResponse.json({ code, message }, { status })` each.

The session gate is the global `middleware.ts`, with a negative-lookahead matcher. The skill lists that as an antipattern.

## Decided (planner, by the skill)

- **One builder:** `apps/web/src/server/api/create-api-route.ts`, with `HttpException` in `http-exception.ts` and `index.ts` exports.
  - API: `createApiRoute().guard(fn).use(mw).intercept({ match?, onRequest?, onResponse? }).handle(fn)`.
  - It returns a Next handler `(req, { params })`.
  - The order is fixed: guards → middlewares → onRequest → handler → onResponse.
  - The context is `{ req, params, query, body? }`; the body is read lazily by `ctx.json()`, with the size cap taken from `readBody`.
  - The handler may return a `Response` / `NextResponse` or a plain object, which becomes JSON.
- **One exception filter in the builder:**
  - `HttpException(status, code, message, details?)` becomes `{ statusCode, code, message }` with that status.
  - The project keeps `code`, which clients already read (the agent's shape). `statusCode` is added for the skill.
  - Any other error becomes a `500` `{ statusCode: 500, code: 'INTERNAL', message }`, without the stack, logged once.
  - The store errors map in one place: the filter knows `StoreHttpError`, `StoreRuleError` and `StoreUnavailableError` (the same codes as `handle()` today). Better still, those classes extend `HttpException`, so the filter needs no list.
  - No `try/catch` in a handler body.
- **Shared stacks as values** in `server/api/stacks.ts`:
  - `publicRoute()`: open routes (login, logout, `/api/store/token`, `/api/store/authorize`, …).
  - `sessionRoute()`: `.guard(requireWebSession)`, the dashboard login cookie. This replaces the `/api/*` branch of `middleware.ts`.
  - `storeAdminRoute()`: `.guard(requireStoreAdmin)`, i.e. `storeService.requireAdmin` by the `[prefix]` param. A guard may put what it resolved onto the context (`ctx.meta`).
  - `storeTokenRoute()`: the store exec token.
  - `previewOnly` / `notOnPreview` guards replace the `isPreviewStage()` branches in `middleware.ts` and in the handlers.
- **`middleware.ts`** stops touching `/api/**` at all. Its matcher becomes `/app/:path*` and only redirects pages to `/app/login`.
  - The exclusions move to the positive matcher: the login, store and connect pages are excluded by name under `/app`.
  - That the page gate stays in middleware is an open question to the owner (below). Until then it stays, for pages only.
- **Every route file** starts from a stack and keeps `export const dynamic` / `runtime` as it is.
  - `handle()` and the hand-written error JSON are deleted once nothing uses them.
- **SSE route** `/api/ui/events`: the builder must pass a streaming `Response` through untouched. The `onResponse` interceptors still run, on headers only.

## Pieces (Codex, one at a time)

1. The builder, `HttpException`, the filter, the stacks, and unit tests (order, filter, match, plain-object JSON, streaming passthrough). Then move the `store/*` family (9 files) and delete `handle()`.
2. Move `auth/*`, `ui/*` (with SSE), `mock/*` and `web-config`. Move the API gate out of `middleware.ts` and narrow its matcher. Add a test that every `app/api/**/route.ts` imports from `@/server/api` and exports no bare function.

Checks for each piece:
- `pnpm --filter @macontrol/web exec tsc --noEmit` and `pnpm --filter @macontrol/web test`;
- the web build (`scripts/web-dev.sh` build step only);
- `graphify update .`.

There is no changeset: nothing the owner can see changes. The only exception is error bodies that gain `statusCode`, which no client shows.

## Status (2026-12-15)

Pieces 1 and 2 are done, not committed: all 19 routes are on the stacks. `previewOpenRoute()` covers the two routes that preview leaves open for writes. The builder takes a missing `params` (static routes). `middleware.ts` guards pages only (`/`, `/app/**` without login / store / connect). A test checks that every route is built from a stack. Checked live on the runner (dev and preview) and on the local Web UI.

## Open (owner)

- The page gate. The skill says no session gate in `middleware.ts`: pages are guarded by the client shell plus the backend. For the hosted web, the backend is the Next API itself (every `/api/ui/*` is `sessionRoute`). So the shell could show the login page on a 401 instead of a redirect from middleware. Then `middleware.ts` goes away.
  - Proposal: do it in a third piece after 1–2.
