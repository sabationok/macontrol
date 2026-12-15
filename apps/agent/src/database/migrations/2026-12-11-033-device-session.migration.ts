import { defineMigration } from '@my-nestjs-kit/sqlite';

/** Перевизначення «Сесії» для пристрою: null — взяти налаштування входу точки (за замовчуванням). */
export const deviceSessionMigration = defineMigration({
  name: '2026-12-11-033-device-session',
  up: (ctx) => {
    ctx.addColumnIfMissing('devices', 'idle_minutes', 'INTEGER');
    ctx.addColumnIfMissing('devices', 'remember_minutes', 'INTEGER');
  },
  down: (ctx) => {
    ctx.dropColumnIfExists('devices', 'remember_minutes');
    ctx.dropColumnIfExists('devices', 'idle_minutes');
  },
});
