# Know-how map: what goes global, what stays

Owner, 2026-12-16 (global rule «Know-how goes global» in `~/.claude/CLAUDE.md`): a project uses the global skills,
keeps new things as a noted local extension until they prove themselves, then lifts them. This is the sorting of
MaControl's specs on 2026-12-16 (planner).

## A. Already global: the project keeps only its specifics

| Project doc | Global home |
|---|---|
| `sdui.md`, `sdui-conditions-spec.md`, `shell-layout-spec.md`, `web-routes-spec.md` | skill `sdui` |
| `state-shape-spec.md` (a module owns its branch, manifests) | skills `state-design`, `sdui` |
| preview interceptor and mock modules (CLAUDE.md «Web stages») | skill `preview-stage` |
| Debug module | skill `debug-mode` |
| `telegram-pair-spec.md` | skills `code-login`, `bot-login` |
| `mia-id-plan.md` | skill `mia-id-client`, agent `mia-id-integrator` |
| `ui-sizes-spec.md` | skill `ui-density` |
| `list-layout-spec.md` | umbra-ui `ListLayout` and its lib spec |
| `web-api-routes-spec.md` | skills `frontend-nextjs`, `next-nest-link` |
| `mac-structure-spec.md` | skills `swift-umbra-ui`, `swiftui` |
| `platform-sync.md` | global rule «Several clients: a sync log» |
| Android shell research | skills `webview-shell`, `mini-app-bridge`, `sdui` § Widgets |

## B. Proven here, no global home yet: lift

1. **Signed and encrypted device channel** (`lan-channel-spec.md`, `packages/channel`, built 2026-12-10): every
   request signed by the device key, bodies that control the Mac or the system encrypted, no trusted network, the
   server key pinned at pairing. Home: a new global skill `device-channel`, linked from `auth-identity` and
   `code-login`.
2. **Hosted web as a store reader** (`web-connect-spec.md`, `state-shape-spec.md` 4б.13, built 2026-12-16): the
   server publishes pages, index, state patches and a pulse into the web's own key-value store through the web's
   API; the web never calls the server; the store driver is picked at build. Home: skill `sdui` (a section on remote
   viewers through a store), linked from `preview-stage`.
3. **Detached guard with leases** (`worker-plugins-spec.md` step 3, merged): modules declare reversible system
   changes; a separate guard process applies them under leases, restores defaults on lease expiry, server loss or an
   emergency stop, and keeps its events until the server confirms. Home: a new global skill `system-guard`, linked
   from `swiftui` (privileged helper).
4. **Connections by type × provider** (`connection-channels-spec.md`, `auth-flow-spec.md`): a device connects by a
   channel type (local, LAN, private network, relay, tunnel), each provider declares the types it gives, pairing and
   trust per device. The rule is in the global CLAUDE.md; the model and the pairing per channel are not. Home: skill
   `code-login` (a section on channels).

## C. Local extensions, not proven yet

- Server watchdog (`server-watchdog-spec.md`) and the server log without secrets (`server-log-spec.md`): candidates
  for `app-security` / `nestjs` once both run a while.
- Android shell and its widget dashboard: rules already in `sdui` § Widgets by the owner's word; nothing built, so
  the section is a design until the shell proves it.
- `env-sets-spec.md`: belongs to the Deploy Hub runner, not to MaControl; handed to the Runner session.

## D. Product, stays in the project

Session time and screensaver, traffic zones and roaming, memory, tracking roadmap, sidebar order, Mac audit,
security audit, restructuring, `SPEC.md`, `REMOTE.md`, the webhooxy relay contract.
