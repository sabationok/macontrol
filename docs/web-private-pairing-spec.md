# Web: pairing from the private zone (2026-12-24)

Owner, 2026-12-24: pairing has a guest page and a private page with different logic. The private page is where a
signed-in device shows the QR for another device; the approval «Це ви?» is a global confirm over the private zone.
The web is a full client, like the web version of a messenger next to its app (decision 011).

Mockup: `docs/mockups/web-private-pairing.png`.

## Who may answer

The entry-point setting `devices.approve` («Хто дозволяє», section «Нові пристрої» of the entry settings):
`off` · `control` (default: devices with «Керування») · `signed-in`. The local entry is always `signed-in`.
`PairingApprovalsService.allowed(req)` checks it; the Mac (`agent` principal) always may. First answer wins.
A device approved through this route gets no «Керування» (`approve(id, false)`): control needs Touch ID, which only
the Mac asks; the owner turns it on for the device there.

## Server

- `GET /api/devices/approvals` → `DevicePairingApprovals { allowed, requests, link, note }`: the link of the entry the
  browser came through (local / lan → local, tailnet → tailnet, web → remote); `note` is the server's reason when
  there is no QR (not allowed here, channel off).
- `POST /api/devices/approvals/:requestId { approve }` → 404 when the request is gone, 403 when not allowed.
- `POST /api/devices/approvals/codes/reset` → «Новий код».
- State `webui.view.approvals.pending` (ids, scope local) wakes the clients; requests themselves come by the GET.
- Page `web-ui.devices.pair` (`WEB_UI_PAIR_PAGE`), a child of «Пристрої» with no nodes: its content is the client's.
  «Пристрої» → section «Сполучити новий»: the QR nodes for the Mac, an item that opens the pair page for the web.

## Web

- `ApprovalsHost` inside the live app's state provider: on a change of the pending ids it reads the approvals and
  opens one «Це ви?» dialog per request; gone requests close their dialog.
- `DevicePairContent` (client page content for `web-ui.devices.pair`): QR, «Код діє» with «Новий код», «Посилання»;
  the server's note when there is no QR. It refetches when the code runs out.

## Mac

Unchanged: it already shows the QR and answers.
