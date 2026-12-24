# Web: pairing from the private zone (draft, 2026-12-24)

Owner, 2026-12-24: pairing has a guest page and a private page with different logic. The private page is where a
signed-in device shows the QR for another device and approves it («Це ви?»); the approval is a global confirm in
the private zone, otherwise it is missed on other pages.

Mockup: `docs/mockups/web-private-pairing.png`.

## Plan (waits for the owner's answers below)

1. Server: the «Сполучити новий» section of `apps/agent/src/web-ui/pages/devices-page.ts` loses `scope: 'mac'` for
   the allowed web principals; `devices.controller.ts` accepts `approve` / `deny` from them (today Mac only).
2. Server state: pending pairing requests as a state branch of the devices module (`devices.pairing.pending`:
   id, device label, channel, code, expiresAt). First answer wins; the branch clears for everyone.
3. Web: a private route `/app/devices/pair` (route group `(private)`), and one confirm host in `PrivateGuard`'s
   subtree that opens «Це ви?» from that state branch on any private page.
4. Mac app: unchanged (it already has both); platform-sync row says so.

## Open (owner)

- Which signed-in devices may approve: every one, or only those with «Керування».
- Approval over Tailscale too, or only LAN and the Mac.
