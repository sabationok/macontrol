import { defineMigration } from '@my-nestjs-kit/sqlite';

/**
 * Форма AppState, крок 4.2 (docs/state-shape-spec.md): решта модулів теж віддає вкладку періоду статистики клієнту.
 * Прибираємо збережені `statsPeriod` груп, Telegram, relay і бота (міграція 027 зняла решту).
 */
export const dropStatsPeriodRestMigration = defineMigration({
  name: '2026-12-10-028-drop-stats-period-rest',
  up: (ctx) => ctx.exec(`DELETE FROM settings WHERE key = 'statsPeriod';`),
});
