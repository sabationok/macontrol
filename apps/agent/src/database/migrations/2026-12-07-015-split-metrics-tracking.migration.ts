import { defineMigration } from '@my-nestjs-kit/sqlite';

/**
 * Заміри по одному (owner, 2026-12-07): спільне `system.metricsTracking` стає чотирма ключами (процесор, пам'ять,
 * навантаження, нагрів) з тим самим значенням; старий ключ зникає.
 */
const NEW_KEYS = ['metricsCpu', 'metricsMemory', 'metricsLoad', 'metricsThermal'];

export const splitMetricsTrackingMigration = defineMigration({
  name: '2026-12-07-015-split-metrics-tracking',
  up: (ctx) =>
    ctx.exec(`
      ${NEW_KEYS.map((key) => `INSERT OR IGNORE INTO settings (module, key, value) SELECT module, '${key}', value FROM settings WHERE module = 'system' AND key = 'metricsTracking';`).join('\n      ')}
      DELETE FROM settings WHERE module = 'system' AND key = 'metricsTracking';
    `),
  down: (ctx) =>
    ctx.exec(`
      INSERT OR IGNORE INTO settings (module, key, value) SELECT module, 'metricsTracking', value FROM settings WHERE module = 'system' AND key = 'metricsCpu';
      DELETE FROM settings WHERE module = 'system' AND key IN (${NEW_KEYS.map((key) => `'${key}'`).join(', ')});
    `),
});
