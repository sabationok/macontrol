# Modules

A decision has 1–4 modules from here: the parts of the project it touches. Line format: «- `slug` — description».

- `server` — the NestJS server (`apps/agent`) as a whole
- `modules` — module registry, declarations, manifests
- `telegram` — the Telegram transport and bot
- `web` — the Web UI (`apps/web`)
- `mac` — the SwiftUI Mac app (`apps/mac`)
- `worker` — the Swift worker and guard
- `android` — the Android WebView shell (`apps/android`)
