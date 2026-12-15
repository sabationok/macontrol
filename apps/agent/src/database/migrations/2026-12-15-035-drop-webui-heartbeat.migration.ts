import { defineMigration } from '@my-nestjs-kit/sqlite';

/** Пульс для Vercel прибрано (spec `state-shape-spec.md` 4б.8): збережене значення налаштування більше нікому не потрібне. */
export const dropWebuiHeartbeatMigration = defineMigration({
  name: '2026-12-15-035-drop-webui-heartbeat',
  up: (ctx) => ctx.exec(`DELETE FROM settings WHERE module = 'webui' AND key = 'heartbeat';`),
  down: () => undefined,
});
