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

## Setting, not a fork

`Інтерфейс: Нативний | Веб` in the Mac app's own section «Вигляд» (client-owned like the theme, UserDefaults
`ui.mode`, default Нативний). Switching swaps the window content at once; no relaunch. Both modes stay built and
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
- Whether native mode stays the default once the shell is good: default stays Нативний until the owner switches.
