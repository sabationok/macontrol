import { defineMigration } from '@my-nestjs-kit/sqlite';

/** Порядок за замовчуванням на момент міграції (копія `DEFAULT_MODULE_ORDER`; міграція не залежить від коду). */
const DEFAULT_ORDER = [
  'awake', 'sleep', 'keepers', 'media', 'system', 'telegram', 'groups', 'bot', 'webui', 'relay', 'tailscale',
  'proximity', 'traffic', 'memory', 'permissions', 'security', 'debug', 'guard',
];
const STEP = 10;

interface SettingRow {
  value: string;
}

/**
 * Порядок меню в таблиці `module_order` замість рядка `host.moduleOrder` у налаштуваннях. Таблиця засівається збереженим
 * рядком (якщо був), далі кожним id зі списку за замовчуванням, якого ще немає, у порядку списку; позиції кроком 10.
 * Рядок налаштувань видаляється.
 */
export const moduleOrderMigration = defineMigration({
  name: '2026-12-11-034-module-order',
  up: (ctx) => {
    ctx.exec(`
      CREATE TABLE IF NOT EXISTS module_order (
        module_id TEXT PRIMARY KEY,
        position INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT
      );
    `);
    const saved = ctx.query<SettingRow>(`SELECT value FROM settings WHERE module = 'host' AND key = 'moduleOrder'`)[0];
    const parsed: unknown = saved ? JSON.parse(saved.value) : '';
    const ids: string[] = typeof parsed === 'string' && parsed ? parsed.split(',') : [];
    const ordered = [...new Set([...ids, ...DEFAULT_ORDER])];
    const now = new Date().toISOString();
    ordered.forEach((id, index) => {
      ctx.query(
        `INSERT OR IGNORE INTO module_order (module_id, position, created_at) VALUES (?, ?, ?)`,
        id,
        (index + 1) * STEP,
        now,
      );
    });
    ctx.exec(`DELETE FROM settings WHERE module = 'host' AND key = 'moduleOrder';`);
  },
  down: (ctx) => ctx.exec(`DROP TABLE IF EXISTS module_order;`),
});
