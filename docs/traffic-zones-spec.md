# Traffic: zones (Mac, local network, internet)

Owner, 2026-12-12: «треба вести дані сервісів які у локальній мережі і які у зовнішній світ».

## What was wrong

The worker read `nettop -P` per process with no interface filter, so loopback traffic (local Redis, dev servers, MCP
servers on 127.0.0.1) was counted as network traffic: «node» showed hundreds of MB a day that never left the Mac.
A first fix (`-t external`) dropped loopback entirely; this spec replaces it: nothing is dropped, every byte gets a zone.

## Zones

| Zone | Key | Remote address |
|---|---|---|
| Inside the Mac | `mac` | loopback: `127.0.0.0/8`, `::1` |
| Local network | `lan` | `10/8`, `172.16/12`, `192.168/16`, link-local `169.254/16`, `fe80::/10`, ULA `fc00::/7`, Tailscale `100.64/10` and `fd7a:115c:a1e0::/48`, multicast / broadcast |
| Internet | `internet` | everything else |

Tailscale peers count as `lan` (our private network). Limits, economy mode and costly-network accounting (roaming)
count only `internet` (owner, 2026-12-12: «ти все сумуєш і воно гризе у аппці ліміти трафіку»).

## How it is measured (worker)

One `nettop -L 1 -x -n -J bytes_in,bytes_out` run (no `-P`) prints each process line followed by its socket lines
`tcp4 <local>:<port><-><remote>:<port>,in,out`. The worker reports per process:
- `bytesIn` / `bytesOut`: the process line (cumulative since process start, as today);
- `sockets`: per socket key (`proto local<->remote`) its cumulative bytes and `zone`, classified by the remote address
  (`*` remote = listening / unconnected: zone by the local address, loopback → `mac`, else `lan`).

## How it is counted (server)

Per process per report: delta of the process total as today. Socket deltas are summed by zone (same socket key as in
the previous report; a new key counts from zero). The rest of the process delta (sockets that opened and closed
between two reports) goes to `internet`, the zone where short HTTP calls live; a known approximation, noted in the UI
hint. Stats get one series per zone (`traffic.zone.mac|lan|internet`) next to the per-app metrics.

## Pages

«Трафік» shows `internet` by default; a segmented switch on the stats block «Інтернет · Локальна мережа · Mac» (a
mode of one block, so segmented, not tabs). Per-app rows show the zone split in their hint. Mockup before the UI
piece.

## Pieces

1. Contract + worker: `TrafficProcessSample.sockets?: { key, zone, bytesIn, bytesOut }[]`, the classifier with
   tests, the nettop run without `-P`; revert the `-t external` filter. The server ignores `sockets` until piece 2.
2. Server: zone deltas, zone series, the remainder rule, tests.
3. UI (after a mockup): the zone switch and per-app hints.
