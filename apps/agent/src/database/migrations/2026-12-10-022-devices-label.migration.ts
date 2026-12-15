import { defineMigration } from '@my-nestjs-kit/sqlite';

/** Своя назва пристрою (напр. «Цей Mac · Chrome»), коли її не видно з User-Agent. */
export const devicesLabelMigration = defineMigration({
  name: '2026-12-10-022-devices-label',
  up: (ctx) => ctx.addColumnIfMissing('devices', 'label', 'TEXT'),
  down: (ctx) => ctx.dropColumnIfExists('devices', 'label'),
});
