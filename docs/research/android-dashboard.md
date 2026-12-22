# Android as an always-on dashboard for a Mac: field research

Date: 2026-12-16. Research, plus the owner's first decisions right below. Nothing is built.

**How reliable this is.** Everything comes from web search results (store listings, READMEs, blogs, forums). No app was installed or tried. Prices and features are vendor claims; where sources disagree it is said. "What people like" is filled only where a source says something; search results carried very few user opinions, so it is the weakest column. Popularity (installs, stars) was not measured.

## Decided by the owner (2026-12-16)

These override the research below where they differ.

- **The Android shell connects exactly like the web.** It pairs with the server the same way the Web UI does: the
  camera scans the server's QR code (and the other pairing ways the web has), the person confirms, and the device gets
  its own key. No separate pairing flow for Android.
- **A client kind of its own: mobile apps.** The server registers such a device as a mobile app (client kind
  `mobile`), not as a web client: its own row in the client list, its own channel in the debug journal, its own scope
  for what it may see and do. Android is the first; an iOS shell would be the same kind.
- **The web comes from the server, never from the APK.** The shell ships no web build. It opens the static Web UI that
  the MaControl server itself shares (local and LAN, `agent-dev/web` in dev), so every open shows the freshest build
  the server has, with no APK update for a web change. The shell adds only what a browser cannot: the camera for the
  QR, screen-on, the offline screen «сервер недоступний», later the native widgets.
- **Widgets live inside the app, not on the Android home screen.** (Superseded 2026-12-22 for the grid: the dashboard is a server web page, decision 005.) Android home screen and lock screen widgets
  are put off. The shell has its own dashboard screen: a grid where the person places widgets where they want,
  several pages of it (like launcher pages), swiped between.
- **The dashboard doubles as a screensaver.** The same configurable grid is what shows on the charger, not a static
  picture: the screensaver is set up by arranging its widgets.
- **Widgets are server-driven.** The server sends the catalog of widget definitions once, as a list; the app keeps
  it in its local database and draws from it. A definition is plain JSON: the kind (value, chart, gauge…), its
  version, the sizes it supports on the grid and what it shows at each size, which server event it subscribes to
  (events over the socket, no endpoints and no polling), the version of the event's data it expects. New or changed
  widgets come from the server with no app update.
- **Unsupported widgets are marked and removed.** The app compares the catalog with what it can draw: a kind it does
  not know, an event the server no longer sends or closed for this device, or a data version it does not speak →
  the placed widget shows «більше не підтримується» and the person removes it. Nothing breaks the grid.
- The general widget rules live in the global `sdui` skill (section «Widgets»); this file keeps only MaControl's specifics.
- The placement (which widget, which page, where, what size) is the app's own view state, kept in its local
  database; whether it is mirrored to the server per device follows the SDUI storage manifest rule.
- Not decided yet: the open questions in section 9, and how the shell reaches the server away from home
  (Tailscale or another connection type).

## Short answer

- **Nobody does the whole idea in one app.** Mac remotes, AI-usage widgets, kiosk browsers, StandBy-style clocks and macro pads are five separate kinds of product.
- **The closest analogues:** Vitals Remote (Mac stats, control and alerts on Android), Home Assistant Companion (WebView plus native widgets, launcher mode, keep screen on), Fully Kiosk (always-on wall display), Stream Deck / Touch Portal (button grid).
- **AI limits on a phone** exist only as third-party apps. Those that call undocumented endpoints or reuse OAuth tokens are fragile. The good pattern is the computer collects the numbers and the phone only shows them.
- **For MaControl** the natural shape is a thin native shell: the existing web UI in a WebView, plus a small native grid of widgets fed by the Mac server, plus screen-on and screensaver behaviour.

## 1. Mac and PC monitoring and control from Android

| Product | Shows / does | Connects | Native vs web | Price | Notes |
|---|---|---|---|---|---|
| [Vitals Remote](https://play.google.com/store/apps/details?id=com.syntaxlabtechnology.vitals.remote) with [Vitals](https://vitalsmac.com/) for Mac | CPU, GPU, memory, battery; alerts (hot, out of memory, stuck process); Mac control, clipboard, files, terminal | Mac app; home Wi-Fi, Tailscale away | Native Android app (not checked) | Mac licence about $15 at launch, sources differ ([pricing](https://vitalsmac.com/pricing)); Android price not found | New: first release a few weeks old. The nearest competitor to the monitoring half |
| [Seam](https://github.com/aveterosystems/seam/pull/86) | Notifications, texts, clipboard, files; a PR adds Mac battery, storage, CPU, memory | Direct, end-to-end encrypted | Native | Open source | Mac stats were still a pull request |
| [Power Remote](https://www.ntwind.com/remote/power.html) | Sleep, lock, wake, timed keep-awake with auto-release | LAN discovery, Wake-on-LAN | Native | Not checked | Timed keep-awake is the same idea as our Awake module |
| [macremote](https://play.google.com/store/apps/details?id=app.tn07.macremote) ([code](https://github.com/tejasnafde/macremote)) | Media, volume, brightness, lock, sleep timer with volume fade | Small Mac server on LAN | Expo / React Native; FastAPI + Hammerspoon server | Free, open source | The volume fade before sleep is a nice touch |
| [Remote Wake](https://remote-wake.vercel.app/) | Keeps the Mac awake with the lid closed, terminal | Tailscale | Mixed (not checked) | Free, open source | |
| [MacGo](https://macgo.app/android), [RealVNC Viewer](https://www.realvnc.com/en/blog/remote-access-mac-from-android/), [Mighty Mouse](https://getmightymouse.com/blog/control-mac-from-android/), [HackMote](https://www.badcaos.com/Hackmote/explore/ways-to-use-a-remote/use-spare-android-phone-as-mac-remote/), [Mac Remote Controller](https://macremotecontrollerwebpage.netlify.app/) | Mouse, keyboard, screen, remote buttons | LAN or vendor relay | Native | Mixed | Remote control, not dashboards. MacGo says it cannot wake or unlock a Mac |
| [HWMonitor PRO](https://play.google.com/store/apps/details?id=com.cpuid.hwmonitorpro) | Sensors of remote machines | LAN agent | Native | Paid | Windows and Android, not Mac |
| [AIDA64 SensorPanel / RemoteSensor](https://forums.aida64.com/topic/15290-android-sensor-panel/) | Custom sensor panel on a spare tablet | PC pushes to the device over LAN | Web page or app | Paid PC licence | Windows only; users complain about fixed resolution and keeping the tablet charged |

A real iStat Menus style Mac monitor with a mature Android companion was **not found** other than Vitals. That gap was not searched exhaustively.

## 2. AI usage limits

No official Anthropic or OpenAI limits dashboard for a phone turned up. (One [article](https://en.androidguias.com/claude-permite-crear-widgets-personalizados-desde-android-12-e-ios-26-4-los-planes-pro-max-y-ultra-ya-pueden-probarlos-en-beta/) reports beta custom Claude home-screen widgets on Android 12+ for paid plans, with a daily query cap; not verified, and not a limits meter as such.)

| Product | Shows | Gets the data | Notes |
|---|---|---|---|
| [Limits for Claude](https://github.com/Tattanu/limits-for-claude) | Android widget: session, weekly, per model; several styles | Reads the claude.ai usage page on the phone | Sideload APK |
| [claude-android-widget](https://github.com/NONATO-03/claude-android-widget) | Claude limits widget | Undocumented OAuth usage endpoint with a Claude Code token | The endpoint returns 429 often ([issue](https://github.com/anthropics/claude-code/issues/31637)) |
| [claude-usage-widget](https://github.com/mtvxlqq/claude-usage-widget) | 5 hour and weekly, reset countdown | Companion server on the computer | |
| [AIUsage](https://github.com/alex018/AIUsage) | Claude Code, Codex, Gemini; "even pace" mark | Sign-in inside the app, hidden WebView | The pace mark is worth copying |
| [token-view](https://github.com/frotrue/token-view/pull/3) | 4×2 widget: Claude and Codex, 5 hour and weekly | Desktop app collects, phone only shows | The pattern that fits MaControl |
| [CodexBar](https://dudarik.com/en/blog/codexbar/) (Mac, [iPhone app](https://apps.apple.com/us/app/codexbar-usage-of-ai/id6760216772)) | Session, weekly, credits, countdowns, pace; widgets | Mac collects, iCloud syncs to the iPhone | No Android companion found |
| [ClaudeBar](https://github.com/tddworks/ClaudeBar), [Usagebar](https://github.com/betoxf/Usagebar) (Mac) | Quotas of several assistants | Local CLI sessions and provider APIs | No Android side |
| [TRMNL recipes](https://trmnl.com/recipes/claude-code-dashboard-278858), [Clawdmeter](https://techcrunch.com/2026/05/14/clawdmeter-turns-your-claude-code-usage-stats-into-a-tiny-desktop-dashboard/) | Claude Code usage on e-ink or a small display | Script on the Mac posts to the display | Shows there is demand for a physical "glance" meter |

**Where a Mac server can read the numbers**

- **Claude Code:** the documented route is the `rate_limits` field (five hour and seven day, used percent and reset time) passed to the status line command, for Pro/Max, after the first response ([issue describing it](https://github.com/anthropics/claude-code/issues/82656), [guide](https://swapbiswas.com/blog/claude-code-statusline/)). Per-model limits are not in it yet.
- **Codex:** the app server method `account/rateLimits/read` ([OpenAI docs](https://developers.openai.com/codex/app-server/)), marked experimental. Separately, the owner's machine already derives Codex limits from the session logs into a local state file, which is a ready source.
- **Avoid:** the undocumented OAuth usage endpoint. One [third-party reading of the terms](https://github.com/Jbmanllr/accroster/issues/3) says reusing Claude Code tokens in other tools is not allowed; that is an opinion, not an Anthropic ruling.
- Numbers from logs or the status line are only as fresh as the last run, so a widget must show the reading time.

## 3. Home lab and server dashboards

| Product | Shows | Connects | Native vs web | Price | Notes |
|---|---|---|---|---|---|
| [Home Assistant Companion](https://companion.home-assistant.io/docs/integrations/android-webview) | Any HA dashboard; widgets, sensors, push; [launcher mode](https://companion.home-assistant.io/docs/integrations/android-home-app-launcher) with keep screen on | LAN or remote URL | WebView dashboard, native shell and widgets | Free, open source | The main example of the hybrid we want. [Widgets](https://companion.home-assistant.io/docs/integrations/android-widgets) refresh about every 30 minutes by default; faster costs permissions and battery |
| [DashWall](https://play.google.com/store/apps/details?id=schematic.ha), [R1HA](https://github.com/itskenny0/r1ha) | HA dashboards drawn natively | HA API | Native | Not checked | Server describes, client draws: the SDUI analogue |
| [Beszel : Dashboard](https://play.google.com/store/apps/details?id=com.beszeldashboard.app), [beszel-android](https://github.com/bayroqdor/beszel-android) | Server CPU, memory, disk; home screen widgets | Beszel API | Native / cross platform | Ads, one-time removal | |
| [glances-android](https://github.com/mcungl/glances-android) | Native widgets for [Glances](https://nicolargo.github.io/glances/) servers | Glances REST API | Native widgets | Open source | Widgets only, no dashboard |
| [KumaAlert](https://kumaalert.app/uptime-kuma-android-app/), [PocketKuma](https://kuma.pocketsized.app/) | [Uptime Kuma](https://uptimekuma.co/) monitors, push, widgets, Wear OS | Kuma server | Native | Not checked | Uptime Kuma has no official app |
| Homepage, Dashy | Service tiles and widgets | Web server | Web only | Free | No Android client turned up; used in a browser or kiosk. Not searched individually |

## 4. Kiosk, keep screen on, screensaver

| Product | Does | Native vs web | Price | Notes |
|---|---|---|---|---|
| [Fully Kiosk Browser](https://wormpoplabs.com/blogs/guides/home-assistant-wall-dashboard-kiosk-apps-compared) | Screen always on, motion / sound wake, screensaver, lockdown, start on boot, remote admin | WebView shell with native control | One-time licence, about $8 to $11 per device by different sources | The usual wall tablet answer |
| [WallPanel](https://github.com/TheTimeWalker/wallpanel-android), [WallMode](https://community.home-assistant.io/t/wallmode-a-free-open-source-android-kiosk-app-for-home-assistant/1024625), [simple-kiosk](https://github.com/Lean724/simple-kiosk), [SeHomeWall](https://community.home-assistant.io/t/sehomewall-for-home-assistant/1022170) | WebView kiosk, some with motion detection and screensaver | WebView | Free, open source | WallPanel's maintenance status is unclear |
| [StandBy Mode Pro](https://zetabitapps.com/standbymodepro), [myStandby](https://www.mystandby.app/) | Clock faces, widget duo / quad layouts, auto start on charging | Native; hosts other apps' widgets | Freemium | The reference for the "charger on the desk" experience (after iOS StandBy) |
| [Android 16 lock screen widgets and screen savers](https://9to5google.com/2025/08/20/android-qpr2-lock-screen-widgets/) | Widgets shown while charging ([overview](https://www.androidauthority.com/standby-mode-on-android-phones-3558674/)) | System | Free | Rollout by device varies; check the target phone |

A plain browser tab in full screen does not reliably keep the screen on, block exit or wake the device ([comparison](https://tarahome.ai/blog/home-assistant-wall-tablet-dashboard-stays-awake/)); that is the reason for a native shell.

## 5. Button grids (control from a spare device)

| Product | Does | Connects | Price |
|---|---|---|---|
| [Touch Portal](https://dashpadd.com/old-tablet-stream-deck/) | Grid of buttons and pages for macOS / Windows | Desktop app, LAN | Free tier, one-time upgrade about $14 |
| [Deckboard](https://techpoint.africa/guide/best-stream-deck-alternatives-tested/) | 3×4 grid | Desktop app, LAN | Free with ads, about $5 pro |
| [Macro Deck](https://www.kitze.io/posts/stream-deck-for-free) | Grid, also opens in a browser | Desktop app, LAN | Free, open source |
| [Stream Deck Mobile](https://alternativeto.net/software/elgato-stream-deck-mobile) | Elgato's grid on a phone | Elgato desktop app | A few free keys, paid tier |

People use these mainly to give an old tablet a second life. The grid with pages and a desktop-side editor is the shared recipe.

## 6. Android constraints that shape the design

- **Home screen widgets refresh rarely.** `updatePeriodMillis` cannot go below 30 minutes; WorkManager gives about 15 ([advanced widgets](https://developer.android.com/develop/ui/views/appwidgets/advanced), [Glance](https://developer.android.com/develop/ui/compose/glance/create-app-widget)). Live CPU or a countdown needs **our own grid inside a foreground app**, not launcher widgets.
- **Screen on** in a foreground app is a window flag ([docs](https://developer.android.com/develop/background-work/background-tasks/awake/screen-on)). A system screensaver is a [`DreamService`](https://developer.android.com/reference/android/service/dreams/DreamService) that can host our views, including a WebView. Hosting other apps' widgets is [`AppWidgetHost`](https://developer.android.com/reference/android/appwidget/AppWidgetHost). (These three are reference links from general Android knowledge, not fetched in this research.)
- **Local network permission.** Apps targeting Android 17 (API 37) need `ACCESS_LOCAL_NETWORK` to reach a LAN address ([docs](https://developer.android.com/privacy-and-security/local-network-permission)).
- **Installing our own APK.** Google's developer verification started on 30 September 2026 in a few countries, with a global rollout announced for 2027 ([Android blog](https://android-developers.googleblog.com/2026/03/android-developer-verification-rolling-out-to-all-developers.html)). ADB install stays exempt and there is an "advanced flow" for unverified apps ([Android Authority](https://www.androidauthority.com/android-sideloading-changes-timeline-3679204/)). For a personal app this is friction, not a block; re-check before release.
- **Burn-in and battery.** An always-lit OLED screen risks burn-in ([Android Authority](https://www.androidauthority.com/screen-burn-in-801760/)); heat speeds up battery swelling. Usual measures: dim at night, shift pixels, dark theme, screen on only while charging, the phone's own charge limit if it has one. No solid source on long-term 24/7 charging was found.

## 7. How WebView and native parts are mixed

| Pattern | Who does it | For us |
|---|---|---|
| Web dashboard in a WebView, native shell around it (screen on, boot, wake, offline screen) | Fully Kiosk, WallPanel, WallMode | Cheapest first step; our web UI already exists |
| WebView for full pages, native widgets, push and sensors beside it | Home Assistant Companion | The target shape |
| Server describes, native client draws everything | DashWall, R1HA; our Mac app | Consistent with SDUI, but a whole second native renderer to keep in step |
| Fully native app over an API | Vitals Remote, Kuma and Beszel clients | Most work |
| Desktop collects, phone only shows | token-view, CodexBar, TRMNL | Matches our ownership rules |

## 8. Patterns worth taking for MaControl

1. **The phone is one more client.** It renders and sends clicks; the Mac server owns data and rules. AI limits are read on the Mac and no provider token ever reaches the phone.
2. **Hybrid, in steps.** Step one: WebView of the existing web UI, screen on, offline screen. Step two: a native grid with a few widget kinds. Step three: screensaver, home screen widgets.
3. **Widgets are declared on the server.** A module says what it can show (value, gauge, ring, sparkline, button, countdown) the same way it declares pages; the app has one renderer per kind and knows no module by name. The grid layout is stored on the server per device.
4. **Few widget kinds, first set:** Mac state (awake session with time left), battery and thermal, CPU / memory / network, Claude and Codex limits with reset countdown and pace mark, media and volume, buttons (lock, display off, sleep).
5. **Live only while visible**, over the existing live stream (`GET /api/ui/live`), no polling. Every tile shows "as of" time and a clear "server unavailable" state.
6. **Pairing by QR** with a per-device key and a view-only role: a phone lying on a desk should not be able to do dangerous things by default.
7. **Transport:** LAN and Tailscale first. The LAN path needs our signed and encrypted channel ([spec](../lan-channel-spec.md)); its implementation was not yet merged into `dev` when checked today, and a native client would have to speak it too.
8. **Desk behaviour as settings:** screen on only while charging, schedule and night dimming, pixel shift, start on charge.
9. **Timed actions with auto-release** (as Power Remote does) fit our session model and are safe to put on a big button.
10. **Do not copy:** token-based usage scraping, a macro editor as large as Touch Portal's, full kiosk lockdown before it is needed.

Existing global skills that would cover a later build: `webview-shell`, `mini-app-bridge`, `code-login`, `ui-density`.

## 9. Open questions for the owner

1. A **spare phone or tablet** that stays on a charger, or your **daily phone**? This decides screen-on, screensaver and battery behaviour.
2. What do you want to see **at a glance**, in order? Which five widgets first?
3. **Look only, or control too?** If control, which actions, and do any need confirmation?
4. **Away from home** (through Tailscale), or only on the home network?
5. ~~An own grid inside the app, home screen widgets, or both?~~ Decided: own grid first, home screen widgets later.
6. ~~Screensaver or screen on?~~ Decided: the configurable dashboard is the screensaver.
7. **AI limits:** Claude and Codex only, or others too? Is "as of the last run" fresh enough?
8. What are the **"other things"** besides the Mac: servers and deploys, home devices, calendar, weather?
9. Should the grid also appear in the **web UI and the Mac app**, or only on Android?
10. Is **installing the APK by hand** fine, or should it go through a store?

## Gaps to close before a spec

- Try Vitals Remote, Home Assistant Companion and Fully Kiosk on the real device.
- Confirm the Android version of the target device (lock screen widgets, local network permission).
- Check the status line `rate_limits` field on the owner's Claude Code version.
- Homepage / Dashy clients, KDE Connect on macOS and user reviews were not researched.
