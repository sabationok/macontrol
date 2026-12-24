# PWA over Tailscale: a thin shell, the UI from one web deploy (owner, 2026-12-22 23:53–23:57)

Owner: «Нам треба так зробити вебку щоб не цілий білд сидів у маку а просто обгортку яка рендерить іфрейм і брідж
так як це у ранері є … Інакше треба буде оновлювати білд весь час … Про те щоб не тримати статичний білд а лише легку
обгортку». Model: the Deploy Hub runner's web shell (`~/projects/deploy-hub/docs/embed-bridge.md` §9). Global skills:
`webview-shell` (shell side, here a web page instead of native), `mini-app-bridge` (page side).

## Now

The agent serves the whole static Web UI build (`agent-dev/web` in dev, the copy bundled in the app) on the tailnet
address; the PWA installs that. Every UI change needs `pnpm agent:dev:web` on the Mac, and a release needs a new app.

## Target

| Part | Owns | Cannot |
|---|---|---|
| Agent (Mac) | the tailnet origin; serves only the **shell** (one small page, manifest, icons, a service worker that caches only the shell) and `/api/*`; the web session cookie (tailnet enter, decision 009); the list of UI origins it may frame | serve the UI build |
| Shell (page on the tailnet origin) | the installable PWA, a full-screen iframe of the UI, splash until `ready()`, its own «сервер недоступний» screen, the bridge: forwards the frame's API calls and streams to its own `/api/*` with its cookie | decide anything, take a full URL from the frame, forward outside `/api/` |
| UI (one web deploy per stage) | every screen, as now; in a frame it detects the shell and sends API calls and SSE through the bridge | hold a credential, call the agent directly |

One direction: UI frame → bridge (`postMessage`, exact origin checks both ways) → shell → agent `/api/*`. Answers and
stream chunks come back the same way. Without the shell the UI works as now (browser, Telegram, store reader).

- **Channel `frame`** as in the runner: page → `window.parent.postMessage(json, shellOrigin)`, shell →
  `iframe.contentWindow.postMessage(json, uiOrigin)`; requests `{ id, method, args }`, replies `{ id, ok, result | error }`,
  events `{ event, payload }`. The page starts the handshake (`bridge.hello`); trust comes from the reply's origin.
- **Methods**: `bridge.hello`, `ready`, `http.request { rid, method, path, headers, body?, stream }` (path must start with
  `/api/`, no `..`, no scheme or host; cookies and auth headers from the frame are dropped), `http.abort { rid }`,
  `openLink { url }`, `theme.set { colorScheme }` (the shell's status bar colour). Events: stream chunks, `visibility`.
- **Updates**: a UI change is one deploy of the web; the agent and the app are not rebuilt. The shell changes rarely; its
  service worker updates it on the next start.
- **Same-site cookies**: the shell's cookie is first-party on the tailnet origin; the frame holds none, so Safari / iOS
  third-party cookie rules do not matter.

## Status (owner, 2026-12-23)

Not built yet: until it is, the agent keeps serving the static build on the tailnet as it is now.

## Open (owner)

1. **Where the UI is deployed for the phone.** It must be HTTPS and reachable from the phone. Recommended now: the
   runner's web service of this repo exposed on the tailnet as its own HTTPS port (needs a `tailscale serve` change,
   owner's yes); later Vercel once its pause ends. Not: the agent itself (that is the build we drop).
2. **Offline and cold start** (owner, 2026-12-23): with a thin shell the service worker may still cache what the
   frame shows. Options: nothing (shell only, the frame needs the network); the UI's hashed static files and the route
   index plus page layouts (structure, by ETag, revalidated on use, sdui «Client node cache»), never state or `/api`
   answers; or the last pages too, read-only with their age shown. Recommended: the structure only.
3. The Mac app keeps its bundled web for now; whether it moves onto the same shell is a separate question.

## Steps (after the answer)

1. Bridge contract in `packages/contracts` (`frame` channel types) and the agent's allowed UI origins (config).
2. Shell page + manifest + shell-only service worker, served by the agent on the tailnet origin; the agent stops serving
   the UI build there.
3. Web: frame client (`shell/host` gets host type `pwa-shell`), API client and SSE through the bridge, `ready()`.
4. Deploy the UI on the chosen host, check the install and a live session from the phone.
