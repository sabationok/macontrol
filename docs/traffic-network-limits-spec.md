# Traffic: limit per network (plan, mockup first)

Owner, 2026-12-16 17:18: «ліміт трафіку мають бути додані і на певну мережу, а не тільки на аппку чи загалом».
Mockup: `docs/mockups/traffic-network-limits.html` / `.png`. Code waits for the owner's yes on the mockup.

## Today

- «Трафік → Ліміти» has the economy mode, one daily limit for all costly networks (`costly.limit`), and app limits
  (`traffic_app_limits`, one per app, daily).
- Traffic is counted per zone (`TRAFFIC_ZONE_SUBJECT`) and as two series, costly / free. There is no count per network,
  so a per-network limit needs its own series first.

## Proposal

- **Data.** `networks` gets two columns: `limitMb` (nullable integer, null = no limit) and `limitPeriod` (`day` |
  `month`, default `day`). Migration `traffic-network-limits`. A network limit is a property of that network, so it
  lives on its row; no separate table.
- **Counting.** The traffic service writes the internet-zone bytes of each report into one more series, subject
  `network`, subject id = the network id of the current network (`NetworksService.current`). Unknown network → not
  counted there. Only `internet` counts (zones spec).
- **Period** is a setting with a default, not a question: day (default) or month (a mobile plan). Month = calendar
  month by local time.
- **Where it is set.**
  - The network's own page («Трафік → Мережі → <мережа>»): new section «Ліміт» after «Що це за мережа»: a select
    «На день / На місяць», a select of the size (same options as apps, «Без ліміту» removes it), and a progress bar
    «Використано» for the current period.
  - «Трафік → Ліміти»: new section «Мережі» between «Ліміт дорогих мереж» and «Ліміти програм»: one row per network
    that has a limit (name, size select, progress), and «Додати ліміт» with a form (network select from known
    networks, size, period).
- **What happens on reaching it:** the same as other limits today: warn / alert tones on the bar and a notification at
  the alert threshold. Pausing apps still waits on the worker (economy note).
- **Order with the costly limit:** both apply; the stricter one shows red first. A network with its own limit is still
  part of «дорогі мережі» if it is costly.
- **Telegram:** `/limits` lists network limits too (traffic bot).

## Not sure (to the owner)

1. A month limit resets on the 1st, or on a day the owner picks (a mobile plan's billing day)?
2. Should an app limit be settable inside one network (app × network), or are network and app limits enough?

## Steps after the yes

1. Server: migration, entity columns, DTOs, series per network, service methods, data source `traffic.limits` gets
   network usage.
2. Server pages: network page section, limits page section, bot list.
3. Web check on the dev static web; Mac follows by the sync log.
