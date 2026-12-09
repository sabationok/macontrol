import { defineMigration } from '@my-nestjs-kit/sqlite';

/** Keepers: правила програм (жива програма одна, прибране — `deleted_at`) і запити програм тримати Mac без сну. */
export const keepersMigration = defineMigration({
  name: '2026-12-07-014-keepers',
  up: (ctx) =>
    ctx.exec(`
      CREATE TABLE IF NOT EXISTS keeper_rules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        app TEXT NOT NULL,
        title TEXT NOT NULL,
        rule TEXT NOT NULL,
        max_hold_minutes INTEGER,
        origin TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT,
        deleted_at TEXT
      );
      CREATE UNIQUE INDEX IF NOT EXISTS keeper_rules_live ON keeper_rules(app) WHERE deleted_at IS NULL;
      CREATE TABLE IF NOT EXISTS keeper_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        app TEXT NOT NULL,
        title TEXT NOT NULL,
        reason TEXT,
        via TEXT NOT NULL,
        token TEXT NOT NULL,
        hold_minutes INTEGER,
        created_at TEXT NOT NULL,
        allowed_at TEXT,
        denied_at TEXT,
        hold_until TEXT,
        ended_at TEXT,
        end_reason TEXT
      );
      CREATE INDEX IF NOT EXISTS keeper_requests_app ON keeper_requests(app);
    `),
  down: (ctx) => ctx.exec(`DROP TABLE IF EXISTS keeper_requests; DROP TABLE IF EXISTS keeper_rules;`),
});
