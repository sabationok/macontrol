import { defineMigration } from '@my-nestjs-kit/sqlite';

/** Одноразові сповіщення сторінок (`UiNotice.once`): рядок на ID, закрите — `dismissed_at`. */
export const noticesMigration = defineMigration({
  name: '2026-12-10-019-notices',
  up: (ctx) =>
    ctx.exec(`
      CREATE TABLE IF NOT EXISTS notice_states (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        notice TEXT NOT NULL,
        dismissed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT
      );
      CREATE UNIQUE INDEX IF NOT EXISTS notice_states_notice ON notice_states(notice);
    `),
  down: (ctx) => ctx.exec(`DROP TABLE IF EXISTS notice_states;`),
});
