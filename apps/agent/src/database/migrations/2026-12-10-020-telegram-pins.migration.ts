import { defineMigration } from '@my-nestjs-kit/sqlite';

/** Закріплені ботом повідомлення: одне на вид (`kind`), з id повідомлення й останнім текстом. */
export const telegramPinsMigration = defineMigration({
  name: '2026-12-10-020-telegram-pins',
  up: (ctx) =>
    ctx.exec(`
      CREATE TABLE IF NOT EXISTS telegram_pins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL,
        chat_id TEXT NOT NULL,
        message_id INTEGER NOT NULL,
        text TEXT NOT NULL,
        pinned_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT
      );
      CREATE UNIQUE INDEX IF NOT EXISTS telegram_pins_kind ON telegram_pins(kind);
    `),
  down: (ctx) => ctx.exec(`DROP TABLE IF EXISTS telegram_pins;`),
});
