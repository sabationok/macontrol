import { defineMigration } from '@my-nestjs-kit/sqlite';

/**
 * Вебсесія знає точку входу (`local | lan | tailnet | web`) і для `web` з'єднання (`<type>.<provider>`): фільтр «Сесій» і
 * «Завершити всі» в налаштуваннях точки беруть їх звідси. Старі рядки: пристрій tailnet → tailnet, remote → web через
 * `proxy.webhooxy`, решта → local (LAN від цього Mac не відрізнити).
 */
export const webSessionsEntryMigration = defineMigration({
  name: '2026-12-10-024-web-sessions-entry',
  up: (ctx) =>
    ctx.exec(`
      ALTER TABLE web_sessions ADD COLUMN entry TEXT NOT NULL DEFAULT 'local';
      ALTER TABLE web_sessions ADD COLUMN connection TEXT;
      UPDATE web_sessions SET entry = 'tailnet' WHERE device_id IN (SELECT id FROM devices WHERE via = 'tailnet');
      UPDATE web_sessions SET entry = 'web', connection = 'proxy.webhooxy' WHERE device_id IN (SELECT id FROM devices WHERE via = 'remote');
    `),
  down: (ctx) =>
    ctx.exec(`
      ALTER TABLE web_sessions DROP COLUMN connection;
      ALTER TABLE web_sessions DROP COLUMN entry;
    `),
});
