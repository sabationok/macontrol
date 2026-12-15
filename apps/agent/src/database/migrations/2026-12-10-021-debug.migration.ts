import { defineMigration } from '@my-nestjs-kit/sqlite';

/** Debug: сесії запису (TTL, зупинка часом) і журнал того, що сервер отримав і надіслав. */
export const debugMigration = defineMigration({
  name: '2026-12-10-021-debug',
  up: (ctx) =>
    ctx.exec(`
      CREATE TABLE IF NOT EXISTS debug_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_kind TEXT NOT NULL,
        client_id TEXT,
        user_id TEXT,
        scopes TEXT NOT NULL,
        started_at TEXT NOT NULL,
        ends_at TEXT NOT NULL,
        stopped_at TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS debug_sessions_active ON debug_sessions(stopped_at, ends_at);
      CREATE TABLE IF NOT EXISTS debug_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id INTEGER NOT NULL REFERENCES debug_sessions(id) ON DELETE CASCADE,
        at TEXT NOT NULL,
        client TEXT NOT NULL,
        direction TEXT NOT NULL,
        channel TEXT NOT NULL,
        kind TEXT NOT NULL,
        name TEXT NOT NULL,
        correlation_id TEXT,
        status INTEGER,
        duration_ms INTEGER,
        size INTEGER,
        payload TEXT,
        truncated_at TEXT
      );
      CREATE INDEX IF NOT EXISTS debug_records_session ON debug_records(session_id, at);
      CREATE INDEX IF NOT EXISTS debug_records_at ON debug_records(at);
      CREATE INDEX IF NOT EXISTS debug_records_correlation ON debug_records(correlation_id);
    `),
  down: (ctx) => ctx.exec(`DROP TABLE IF EXISTS debug_records; DROP TABLE IF EXISTS debug_sessions;`),
});
