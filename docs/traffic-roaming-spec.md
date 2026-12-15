# Traffic: roaming by location (TODO, waits for Codex limit)

Owner, 2026-12-11: «відстеження роумінгу за GPS для трафіку… або відклади у туду коли буде більше ліміту». Deferred:
the weekly Codex limit is low. Start after the weekly reset, as small Codex pieces.

## Idea

- A hotspot network (traffic module already knows the network kind) gets a **home country** setting.
- The worker already has the Location grant (Wi-Fi name). It reports the current country (reverse geocode on the Mac,
  country code only, no coordinates leave the worker).
- Home country = normal tariff; any other country = **roaming**: the network's state shows «Роумінг», limits switch to a
  separate (smaller) roaming limit, and a Telegram notification fires when roaming starts.

## Owner (who does what)

- Worker: reports `location.country` (ISO code) on change, only while traffic asks for it and the grant is given. Decides nothing.
- Server, traffic module: per-network settings `home.country`, `roaming.limit`; derived `traffic.network.roaming`
  in its own state branch; publishes an event for the notification (Telegram builds it from the manifest).
- Clients: render the state, nothing else.

## Open questions (to the owner, before code)

- Roaming limit per network or one global?
- Home country picked by hand, or taken from the first country seen on that hotspot?
- Countries in one tariff zone (EU roam-like-at-home): a list of «home» countries instead of one?

## Pieces for Codex (after the questions)

1. Contract + worker: `location.country` report, mock worker gives it too.
2. Traffic settings + derived state + page rows (mockup first: rows on the network page).
3. Notification on roaming start, roaming limit applied.
