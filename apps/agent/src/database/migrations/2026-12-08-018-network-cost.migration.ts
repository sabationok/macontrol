import { defineMigration } from '@my-nestjs-kit/sqlite';

/**
 * «Дорога» (так / ні / як каже macOS) стає вартістю за рівнями: `networks.cost` — `auto` (за видом), `low`, `medium`,
 * `high`. Власне «так» — висока, «ні» — низька; «як каже macOS» — за видом: macOS більше вартість не задає.
 */
export const networkCostMigration = defineMigration({
  name: '2026-12-08-018-network-cost',
  up: (ctx) =>
    ctx.exec(`
      ALTER TABLE networks ADD COLUMN cost TEXT NOT NULL DEFAULT 'auto';
      UPDATE networks SET cost = CASE costly WHEN 'yes' THEN 'high' WHEN 'no' THEN 'low' ELSE 'auto' END;
      ALTER TABLE networks DROP COLUMN costly;
    `),
  down: (ctx) =>
    ctx.exec(`
      ALTER TABLE networks ADD COLUMN costly TEXT NOT NULL DEFAULT 'auto';
      UPDATE networks SET costly = CASE cost WHEN 'high' THEN 'yes' WHEN 'medium' THEN 'yes' WHEN 'low' THEN 'no' ELSE 'auto' END;
      ALTER TABLE networks DROP COLUMN cost;
    `),
});
