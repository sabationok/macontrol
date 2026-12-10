import { defineMigration } from '@my-nestjs-kit/sqlite';

/** Блокування «Поруч»: по одному рядку на кожне блокування, для статистики на сторінці. */
export const proximityLocksMigration = defineMigration({
  name: '2026-11-30-011-proximity-locks',
  up: (ctx) =>
    ctx.exec(`
      CREATE TABLE IF NOT EXISTS proximity_locks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        locked_at TEXT NOT NULL,
        device_name TEXT
      );
      CREATE INDEX IF NOT EXISTS proximity_locks_at ON proximity_locks(locked_at);
    `),
  down: (ctx) => ctx.exec(`DROP TABLE IF EXISTS proximity_locks;`),
});
