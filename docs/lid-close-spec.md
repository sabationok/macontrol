# Lid closed during a session (2026-12-22)

Decision 008 (`docs/decisions/architecture/008-pause-media-on-lid-close.md`).

During Awake the worker's Awake plugin (`apps/worker/Plugins/Awake/main.swift`) watches the lid. When it closes:

| Step | Setting (per power source) | Guard change | Primitive |
|---|---|---|---|
| Lock the screen | `awake.settings.lock.lidClose` | `awake.lid.lock` | `screen.lock` |
| Pause what plays | `awake.settings.pause.lidClose` (default on) | `awake.lid.pause` | `media.pause` |
| Focus «Сон» on, off again on open | — | `awake.focus` | `shortcut.run` |

- Pause and lock are one-shot changes (`once`, `requires` the session's sleep lease), like the lock: nothing to undo,
  nothing resumes when the lid opens.
- `media.pause` sends MediaRemote's pause command (`MRMediaRemoteSendCommand`, command 1) to the current Now Playing
  app: Music, Spotify, a browser tab, a video player. A pause when nothing plays does nothing. Failure is soft (like a
  shortcut): it never keeps a lease.
- The pause runs before the lock, so sound stops even when the lock fails.
- The worker reports `lidPause` as a notice; the server only logs it.
