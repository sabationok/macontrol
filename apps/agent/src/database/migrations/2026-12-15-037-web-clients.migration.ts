import { defineMigration } from '@my-nestjs-kit/sqlite';

/** На сервері залишається лише публічний ключ вебу. */
export const webClientsMigration = defineMigration({
  name: '2026-12-15-037-web-clients',
  up: (ctx) =>
    ctx.exec(`
      CREATE TABLE IF NOT EXISTS web_clients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        web_id TEXT NOT NULL UNIQUE,
        host TEXT NOT NULL,
        label TEXT NOT NULL,
        address TEXT,
        public_key TEXT NOT NULL,
        created_at TEXT NOT NULL,
        revoked_at TEXT
      );
    `),
  down: (ctx) => ctx.exec(`DROP TABLE IF EXISTS web_clients;`),
});
