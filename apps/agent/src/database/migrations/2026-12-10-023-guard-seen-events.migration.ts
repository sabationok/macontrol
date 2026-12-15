import { defineMigration } from '@my-nestjs-kit/sqlite';

/** Id подій охорони, які сервер уже записав: після рестарту вони не потрапляють в історію вдруге. */
export const guardSeenEventsMigration = defineMigration({
  name: '2026-12-10-023-guard-seen-events',
  up: (ctx) =>
    ctx.exec(`
      CREATE TABLE IF NOT EXISTS guard_seen_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS guard_seen_events_event_id ON guard_seen_events(event_id);
    `),
  down: (ctx) => ctx.exec(`DROP TABLE IF EXISTS guard_seen_events;`),
});
