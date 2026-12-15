import { defineMigration } from '@my-nestjs-kit/sqlite';

export const deviceControlMigration = defineMigration({
  name: '2026-12-11-031-device-control',
  up: (ctx) => {
    ctx.addColumnIfMissing('devices', 'control_allowed_at', 'TEXT');
    ctx.addColumnIfMissing('devices', 'paired_by', "TEXT NOT NULL DEFAULT 'mac'");
    ctx.addColumnIfMissing('devices', 'external_id', 'INTEGER');
    ctx.exec(`
      UPDATE devices
      SET control_allowed_at = created_at,
          paired_by = CASE WHEN via = 'local' AND label IS NOT NULL THEN 'local' ELSE 'mac' END;
    `);
  },
  down: (ctx) => {
    ctx.dropColumnIfExists('devices', 'external_id');
    ctx.dropColumnIfExists('devices', 'paired_by');
    ctx.dropColumnIfExists('devices', 'control_allowed_at');
  },
});
