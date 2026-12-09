import { defineMigration } from '@my-nestjs-kit/sqlite';

/**
 * Довіра переїжджає з назви Wi-Fi на мережу (MAC роутера): `networks.trusted_at`. Мережі, де бачили довірену назву,
 * стають довіреними з того ж часу; таблиця за назвами зникає — назву Wi-Fi може взяти будь-хто.
 */
export const networkTrustMigration = defineMigration({
  name: '2026-12-08-017-network-trust',
  up: (ctx) =>
    ctx.exec(`
      ALTER TABLE networks ADD COLUMN trusted_at TEXT;
      UPDATE networks SET trusted_at = (
        SELECT MIN(t.added_at) FROM trusted_networks t, json_each(networks.ssids) j WHERE j.value = t.ssid
      );
      DROP TABLE IF EXISTS trusted_networks;
    `),
  down: (ctx) =>
    ctx.exec(`
      CREATE TABLE IF NOT EXISTS trusted_networks (ssid TEXT PRIMARY KEY, added_at TEXT NOT NULL);
      ALTER TABLE networks DROP COLUMN trusted_at;
    `),
});
