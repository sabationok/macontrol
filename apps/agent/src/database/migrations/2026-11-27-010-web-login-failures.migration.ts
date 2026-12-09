import { defineMigration } from '@my-nestjs-kit/sqlite';

/** Хибні спроби пароля Web UI: ліміт спроб на пристрій більше не скидається рестартом агента. */
export const webLoginFailuresMigration = defineMigration({
  name: '2026-11-27-010-web-login-failures',
  up: (ctx) =>
    ctx.exec(`
      CREATE TABLE IF NOT EXISTS web_login_failures (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        device_id INTEGER NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
        failed_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS web_login_failures_device ON web_login_failures(device_id, failed_at);
    `),
  down: (ctx) => ctx.exec(`DROP TABLE IF EXISTS web_login_failures;`),
});
