import { defineMigration } from '@my-nestjs-kit/sqlite';

/** Коли ключ сповіщення Telegram йшов востаннє: захист від повторів після рестарту (`dedupe` сповіщення). */
export const telegramNoticeSentMigration = defineMigration({
  name: '2026-12-10-025-telegram-notice-sent',
  up: (ctx) =>
    ctx.exec(`
      CREATE TABLE IF NOT EXISTS telegram_notice_sent (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        key TEXT NOT NULL,
        sent_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS telegram_notice_sent_key ON telegram_notice_sent(key);
    `),
  down: (ctx) => ctx.exec(`DROP TABLE IF EXISTS telegram_notice_sent;`),
});
