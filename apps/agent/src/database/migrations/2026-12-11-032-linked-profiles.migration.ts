import { defineMigration } from '@my-nestjs-kit/sqlite';

export const linkedProfilesMigration = defineMigration({
  name: '2026-12-11-032-linked-profiles',
  up: (ctx) => ctx.exec(`
    CREATE TABLE IF NOT EXISTS linked_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      adapter TEXT NOT NULL,
      external_id INTEGER NOT NULL,
      username TEXT,
      name TEXT NOT NULL,
      first_seen_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      blocked_at TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS linked_profiles_adapter_external_id ON linked_profiles(adapter, external_id);
  `),
  down: (ctx) => ctx.exec('DROP TABLE IF EXISTS linked_profiles'),
});
