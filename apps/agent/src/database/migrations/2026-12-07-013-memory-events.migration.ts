import { defineMigration } from '@my-nestjs-kit/sqlite';

/** Події модуля «Памʼять» для сторінки «Історія». */
export const memoryEventsMigration = defineMigration({
  name: '2026-12-07-013-memory-events',
  up: (ctx) =>
    ctx.exec(`
      CREATE TABLE IF NOT EXISTS memory_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        occurred_at TEXT NOT NULL,
        kind TEXT NOT NULL,
        pressure TEXT NOT NULL,
        app_title TEXT,
        app_bytes INTEGER,
        note TEXT
      );
      CREATE INDEX IF NOT EXISTS memory_events_at ON memory_events(occurred_at);
    `),
  down: (ctx) => ctx.exec(`DROP TABLE IF EXISTS memory_events;`),
});
