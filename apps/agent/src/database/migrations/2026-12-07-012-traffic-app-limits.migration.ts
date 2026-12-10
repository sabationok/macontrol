import { defineMigration } from '@my-nestjs-kit/sqlite';

/** «Трафік»: денні ліміти програм. Жива програма одна (частковий унікальний індекс), знятий ліміт — `deleted_at`. */
export const trafficAppLimitsMigration = defineMigration({
  name: '2026-12-07-012-traffic-app-limits',
  up: (ctx) =>
    ctx.exec(`
      CREATE TABLE IF NOT EXISTS traffic_app_limits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        app TEXT NOT NULL,
        limit_mb INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT,
        deleted_at TEXT
      );
      CREATE UNIQUE INDEX IF NOT EXISTS traffic_app_limits_live ON traffic_app_limits(app) WHERE deleted_at IS NULL;
    `),
  down: (ctx) => ctx.exec(`DROP TABLE IF EXISTS traffic_app_limits;`),
});
