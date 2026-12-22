# Mac app as a shell for the Web UI (owner, 2026-12-16 15:55)

Owner: «режим SwiftUI, коли він діє як обгортка для вебу». The Mac app gets a second way to draw the same server
pages: a window with a WKWebView over the local Web UI, next to the native SDUI renderer. Global skills: `webview-shell`
(native side), `mini-app-bridge` (web side).

## Who owns what (no change of owners)

- Server: unchanged owner of logic, state, pages, web sessions. It serves the static Web UI as now.
- Mac app: keeps the window, menu bar, Dock, the server start, the local socket. In shell mode it only hosts the
  WebView and the bridge; it decides nothing, as in native mode.
- Web UI: the same build the server serves; it detects the shell through the bridge and adapts (no own login screen,
  no browser chrome bits). It never talks to the app except through the bridge.

## Update (owner, 2026-12-22 23:53): a thin wrapper, so the app is not rebuilt for every UI change

«Нам треба так зробити вебку щоб не цілий білд сидів у маку а просто обгортку яка рендерить іфрейм і брідж так як
це у ранері є … Інакше треба буде оновлювати білд весь час». The Deploy Hub runner's Mac shell is the model: a
WKWebView that opens the UI by URL and embeds nothing, plus a bridge script that the **server serves**
(`GET /api/embed/bridge.js` there), so a change of the UI or of the bridge script needs no new app build.

What this changes here:
- **Web is the default mode** (`ui.mode` default `web`). The native renderer stays behind the setting until the
  owner says to remove it (no unasked removal); new UI work is done only for the web from now on, and the platform
  sync log stops marking UI rows «чекає Mac» once the shell is in.
- **The bridge script comes from the server**: `GET /api/shell/bridge.js` on the local agent (operator only, through
  the app's socket path), injected at document start for the server's origin, main frame only. The app's Swift side
  holds only the generic channel (`{ id, method, args }` → `{ id, ok, result | error }`, events `{ event, payload }`)
  and a few native plugins (theme, open link, mac-scope actions over `server.sock`, grants). The surface, the
  versioning and what the page does with it live in the script and in the web.
- **The app is rebuilt only for** a new native plugin or a shell fix, never for a page, a node or a style.
- The static web the agent serves stays where it is now (`agent-dev/web` in dev, the bundled copy in a release);
  `pnpm agent:dev:web` is enough to see a UI change in the app.

## Setting, not a fork

`Інтерфейс: Нативний | Веб` in the Mac app's own section «Вигляд» (client-owned like the theme, UserDefaults
`ui.mode`, default Веб since 2026-12-22). Switching swaps the window content at once; no relaunch. Both modes stay built and
shipped; neither is a variant app.

## Steps (each a piece of its own, Codex)

1. **Shell, read and click like the local web.** WKWebView at the server's local Web UI address. Sign-in without a
   password: the app asks the server over `server.sock` for a one-time web ticket (single use, 60 s), opens
   `/app/?ticket=…`; the server swaps it for the normal web session cookie and redirects without the ticket. Links to
   other hosts open in the default browser. Server down → the app's own «сервер недоступний» view, as in native mode.
2. **Bridge** `window.MaControl.WebApp` (injected at document start, only for the server's own origin): `host: 'mac'`,
   bridge version, `ready()` (the app hides its loading view on it), theme follow, `openExternal(url)`. The web sets
   `data-host="mac"` before paint and drops what the window already gives (the page title duplicate, the install
   prompt, the service worker).
3. **Mac-only actions through the app.** Buttons with scope mac («Надати…», grants) are disabled with a hint on the
   web today. In the shell the web sends them through the bridge; the app forwards them over `server.sock` as source
   mac, so the server's scope check stays where it is. Pages for the shell are fetched with the mac audience through
   the same path.

## Not sure (settled by default unless the owner says otherwise)

- Step 3 changes which audience the web gets inside the app; defaults to doing it only through the app's socket,
  never by a header the web could set itself.
- Removing the native renderer completely: only on the owner's word, once the shell is in use.
