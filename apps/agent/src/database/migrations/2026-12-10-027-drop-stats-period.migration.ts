import { defineMigration } from '@my-nestjs-kit/sqlite';

/**
 * Форма AppState, крок 4.1 (docs/state-shape-spec.md): вкладка періоду статистики — стан вигляду клієнта, а не
 * налаштування сервера. Прибираємо збережені `statsPeriod` модулів, що вже на новій формі (awake, sleep, system, media,
 * keepers); решта модулів знімає своє у кроках 4.2–4.3.
 */
export const dropStatsPeriodMigration = defineMigration({
  name: '2026-12-10-027-drop-stats-period',
  up: (ctx) => ctx.exec(`DELETE FROM settings WHERE key = 'statsPeriod' AND module IN ('awake', 'sleep', 'system', 'media', 'keepers');`),
});
