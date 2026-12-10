import { defineMigration } from '@my-nestjs-kit/sqlite';

/** Ключ пристрою з локального сполучення: ним пристрій підписує шифрований канал (`docs/lan-channel-spec.md`). */
export const devicePublicKeyMigration = defineMigration({
  name: '2026-12-10-019-device-public-key',
  up: (ctx) => ctx.addColumnIfMissing('devices', 'public_key', 'TEXT'),
  down: (ctx) => ctx.dropColumnIfExists('devices', 'public_key'),
});
