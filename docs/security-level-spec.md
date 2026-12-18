# Рівень безпеки аппки

Owner, 2026-12-18: «пароль зараз робимо не довгий… це може додати у конфіг… який рівень безпеки аппки загалом —
можливо краще». Replaces the per-stage `passwordMinLength` in the agent config (commit of 2026-12-18): the stage now
gives only the **default level**; the owner picks the level as a setting.

## Decided (planner, by the owner's words and `state-design` §§ 7–8)

- Setting `security.level` of the module «Безпека» (`apps/agent/src/security`), values:
  | value | label | password from |
  |---|---|---|
  | `low` | Низький | 4 characters |
  | `normal` | Звичайний | 8 characters |
  | `high` | Високий | 12 characters |
- Default by stage, from `STAGE_DEPS` (`agent-config.ts`): dev and preview → `low`, production → `high`. The field
  `passwordMinLength` leaves the config; `securityLevel` (the default) takes its place.
- The level → the rules, in one place of the security module (`SECURITY_LEVELS` constant: value, label, hint,
  `passwordMinLength`). Nothing else holds a number.
- One reader, `SecurityLevelService` in the security module: `level()` (stored or the stage default) and
  `passwordMinLength()`. web-auth (`DashboardPasswordService`) and web-ui (`WebUiBot.setPassword`, the password form in
  `secret-row.ts` via `web-ui.mac-module.ts`) read the minimum from it instead of `AgentConfig`. Reading another
  module's exported service is fine; nobody writes the security branch but the security module.
- The minimum applies when a password is **set**. A stored password stays valid when the level goes up (the server
  keeps only a public key and cannot know the length); `isSet` no longer compares lengths at all.
- Where: the page «Безпека» gets a first section «Рівень» with one select row «Рівень» (options with their hint) and a
  footer «Діє на наступний пароль Web UI. Типово для цього stage: <label>.» The page is Mac-only already, so the level is
  changed only on the Mac; the server also refuses a write of `security.level` from any source but the Mac app.
- The password row on «Підключення · Ключі аппки» keeps getting `minLength` in its form from the server (the client
  states no number).

## Open (later, not in this step)

- What else the level may drive: web session length, LAN sign-in, which channels are allowed by default. Not now.

## Steps

1. Constants + service + setting def in the security module; stage default in `STAGE_DEPS`.
2. Move the three readers off `AgentConfig.passwordMinLength`; drop the field.
3. «Рівень» section on the security page; refuse non-Mac writes.
4. Tests: default per stage, stored value wins, password min per level, non-Mac write refused.
5. Changeset (patch, Ukrainian) + `docs/platform-sync.md` row; `pnpm agent:dev:web`; `graphify update .`.
