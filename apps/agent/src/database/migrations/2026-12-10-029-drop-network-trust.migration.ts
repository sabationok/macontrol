import { defineMigration } from '@my-nestjs-kit/sqlite';

/**
 * «Довірені мережі» прибрано повністю (owner, 2026-12-10): довіри мережі більше немає ні в інтерфейсі, ні в налаштуваннях,
 * ні в сервісах. Реєстр мереж (вид і вартість для «Трафіку») лишається, тож зникає лише стовпець довіри.
 */
export const dropNetworkTrustMigration = defineMigration({
  name: '2026-12-10-029-drop-network-trust',
  up: (ctx) => {
    ctx.exec('DROP TABLE IF EXISTS trusted_networks');
    ctx.dropColumnIfExists('networks', 'trusted_at');
  },
  down: (ctx) => ctx.addColumnIfMissing('networks', 'trusted_at', 'TEXT'),
});
