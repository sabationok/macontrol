# Android shell for the Web UI (owner, 2026-12-22)

Owner: «обгортка для вебу на андроїд вже, щось як фон бокс, але краще; потім пейджа з метриками, поки скрінсейвер і
дашборд і все, що є у вебі». Builds on the owner's decisions of 2026-12-16 in `docs/research/android-dashboard.md`
(pairing like the web, client kind `mobile`, web from the server never from the APK, dashboard = screensaver, widgets
server-driven). Global skills: `webview-shell` (native side), `mini-app-bridge` (web side), `sdui` § Widgets,
`ui-density`. Status: plan, open questions below; no code.

## Stack

- **Kotlin, native Android app, `androidx.webkit` WebView**, Compose for the shell's own few screens (connect,
  «сервер недоступний», settings of the shell). Lives in this repo as `apps/android` (like `apps/mac`), Gradle wrapper,
  versioned with `macontrol` as one unit.
- Donor: `~/projects/android-paas-app` (a working Kotlin WebView shell: setup screen, WebView factory, system bars).
  Code is taken, not linked.
- Rejected: Capacitor / Cordova (built to ship the web inside the APK; the bridge would be theirs, not ours),
  Flutter (a second UI language for three screens; its WebView is a plugin over the same Android WebView), a PWA / TWA
  (cannot keep the screen on reliably, no injected bridge, no screensaver), React Native (same as Flutter).

## Who owns what

- **Server**: unchanged owner of logic, state, pages, sessions, pairing. Registers the device as client kind `mobile`
  (own row in clients, own debug channel, own scope). Declares the dashboard widgets (catalog) like pages.
- **Web UI**: the same build the server serves. Detects the shell through the bridge (`host: 'android'`) and adapts
  (no browser chrome bits, no install prompt). All screens stay web.
- **Android shell**: renders the server's Web UI, decides nothing. Owns only what a browser cannot: camera for the
  pairing QR, the device key in Keystore, screen on, the screensaver mode (when to show, dimming, pixel shift, start on
  charge), the offline screen, its own settings (theme follows the web). Never holds screens, routes or rules of the
  product.
- One direction: shell → server (through the web or its own channel for pairing); the server never calls the shell.

## Runs alone

- The server runs without the shell; the shell without a server shows «сервер недоступний» and retries
  (`webview-shell` § Offline).
- Dev: `./gradlew :app:installDebug` from `apps/android` to a device over adb (no watch). Prod: a signed APK installed
  by hand (store later, research §9 q10).

## Steps (each a piece of its own)

1. **Shell over the web.** Connect screen (scan the server's QR, paste the link, type an address), WebView at the
   server's Web UI, origin-locked navigation, offline screen with backoff, screen on while charging, system back →
   WebView history. Bridge `window.MaControl.WebApp` (`host: 'android'`, `ready()`, `openLink`, theme).
2. **Pairing as `mobile`.** The web's pairing flow, with the key held natively (`getAxiosConfig()` adapter per
   `webview-shell` § Auth). Server: client kind `mobile`.
1a. **Splash and offline** (owner 2026-12-22): a native splash from launch until the page calls `ready()`
   (fallback timeout), showing which Mac and which connection it is reaching; a native «Mac not answering» screen
   instead of the WebView error page, with backoff retries, «retry now» and «other connection» at the bottom.
2a. **The web inside the shell is the browser's web** (owner 2026-12-22): same build, same pages, nothing
   Android-only in it except the widgets layout below, which the bridge unlocks.
3. **Dashboard + screensaver.** One web route with its own layout (owner 2026-12-22): no app shell, no sidebar, no
   header, no crumbs or tabs, only the widget grid full screen; pages of the dashboard by swipe with dots. It is
   offered only when the page runs inside the Android shell (the bridge is there, host `android`); in a plain browser
   and in the Mac app it is not in the menu. The widgets are server nodes (decision 005). Awake mode = the grid at full
   light with its buttons; screensaver mode = the same grid dimmed, read only, pixel shift, the shell turns it on after
   idle on the charger; a touch goes back.
3a. **Lock by fingerprint, no password** (owner 2026-12-22, decision 006). Look and flow as HRunner's Mac shell
   (`~/projects/deploy-hub/docs/runner-mac.md` § Flow, refs `docs/references/touch-id-login/`): a dark lock screen
   with one big fingerprint circle, `BiometricPrompt`, with the app's own PIN on a glass keypad as the fallback (ref `~/projects/ui-learning/components/2026-12-18-glass-password-keyboard`, skill `layouts` § Glass: own keys as glass tiles, wrong PIN shakes and clears), on launch and after the app was
   away for a set time (shell setting, default 15 min). The screensaver shows over the lock without unlocking (read
   only); a touch that leaves it asks for the fingerprint if the lock time passed. Critical actions: where the web asks
   for the owner password (owner proof), the shell signs the server's challenge with a Keystore key that needs the
   fingerprint for each use; the server accepts that device-key proof for a paired `mobile` device. Server part:
   owner-proof gets a device-key proof kind (its own piece).
3b. **Dashboard widgets, first set** (owner 2026-12-22): resource readings (CPU, memory, network, disk), battery
   charge, the Awake session and the Sleeper timer. A session widget shows only while that session runs
   (`visibleIf` on the session state); with nothing running the grid closes up.
3c. **App lock and its settings** (owner 2026-12-22). Before the first entry the shell asks, on its own native
   screen, for an app password (letters) or a PIN, the owner's choice, and whether the fingerprint may unlock. The lock
   then takes the fingerprint (if allowed) or that password / PIN: a password with the system keyboard, a PIN with the
   shell's own glass keys at the bottom. It is the app's secret, never the server's password. The shell exposes its
   state and its settings page through the bridge as SDUI (nodes, values, actions: method set, fingerprint on,
   lock timeout, screensaver); the web renders them as a sidebar section «Аппка» only when the bridge is there, and
   the actions go back to the shell. «Змінити» opens the native screen behind the fingerprint. The server knows
   nothing of it.
4. Later: a metrics page (owner: «потім»), home screen widgets.

## Open questions (owner)

- ~~Q1. Dashboard: web page or native grid?~~ Decided 2026-12-22: a web page (`docs/decisions/android/005`).
- ~~Q2. Device~~ Decided 2026-12-22: a spare phone that lives on a charger. Defaults: screen on while charging,
  the screensaver starts by itself after a few idle minutes on the charger, dim at night, pixel shift.
- ~~Q3. Reach~~ Decided 2026-12-22: the same as the web, every connection type the web has (LAN, Tailscale, …).
- «Фон бокс»: unclear which product; taken as a Fully Kiosk–style wall display (screen on, screensaver, start on boot).
