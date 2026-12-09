import { defineMigration } from '@my-nestjs-kit/sqlite';

/**
 * Реєстр мереж: одна мережа — один рядок за MAC роутера (шлюзу), хоч би як звався Wi-Fi. Назву, вид і «дорога»
 * задає власник; `ssids` — назви Wi-Fi, які воркер бачив у цій мережі.
 */
export const networksMigration = defineMigration({
  name: '2026-12-08-016-networks',
  up: (ctx) =>
    ctx.exec(`
      CREATE TABLE IF NOT EXISTS networks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        router_mac TEXT NOT NULL UNIQUE,
        name TEXT,
        kind TEXT,
        costly TEXT NOT NULL DEFAULT 'auto',
        ssids TEXT NOT NULL DEFAULT '[]',
        first_seen_at TEXT NOT NULL,
        last_seen_at TEXT NOT NULL
      );
    `),
  down: (ctx) => ctx.exec(`DROP TABLE IF EXISTS networks;`),
});
