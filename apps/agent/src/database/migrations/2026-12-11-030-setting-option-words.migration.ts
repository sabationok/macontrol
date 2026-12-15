import { defineMigration } from '@my-nestjs-kit/sqlite';
import type { MigrationContext } from '@my-nestjs-kit/sqlite';

/**
 * Правило значень (owner, 2026-12-11): кожен варіант, який можна вибрати, — справжнє значення. `'disabled'` — явне
 * «Вимкнено», слова `'system'`, `'all'`, `'unlimited'`, `'default'` — решта варіантів; `null` лишається «не визначено».
 * Крок 2 зробив із вибраних варіантів `null`; тут вони стають словами, а `'off'` — `'disabled'`.
 */
type Value = string | number | boolean | null;

interface Words {
  /** Слово замість збереженого `null`. */
  nullTo?: string;
  /** `'off'` → `'disabled'`. */
  offToDisabled?: boolean;
}

const RELAY_LIMITS = ['limits.maxViewers', 'limits.maxPayloadBytes', 'limits.sendTimeoutMs', 'limits.viewerSend.ratePerSec', 'limits.viewerSend.queueSize', 'limits.hostBroadcast.ratePerSec'];

/** Модуль → ключ (без `@battery`) → що міняти. */
const RULES: Record<string, Record<string, Words>> = {
  awake: { 'display.off': { nullTo: 'system' }, 'draft.start.display.off': { nullTo: 'system' }, 'stop.thermal': { offToDisabled: true } },
  sleep: { sleepOnBattery: { nullTo: 'disabled' }, sleepOnHeat: { offToDisabled: true } },
  system: Object.fromEntries(['metrics.cpu', 'metrics.memory', 'metrics.load', 'metrics.thermal'].map((key) => [key, { offToDisabled: true }])),
  traffic: { 'apps.count': { nullTo: 'all' }, 'costly.limit': { nullTo: 'unlimited' } },
  memory: { alertLevel: { offToDisabled: true }, bigApp: { nullTo: 'disabled' }, swapAlert: { nullTo: 'disabled' }, 'top.count': { nullTo: 'all' } },
  keepers: { maxHold: { nullTo: 'unlimited' } },
  relay: Object.fromEntries(RELAY_LIMITS.map((key) => [key, { nullTo: 'default' }])),
  webui: { heartbeat: { nullTo: 'disabled' } },
};

const POWER_SUFFIX = '@battery';

/** Нове значення або `undefined`, якщо міняти нічого. */
function convert(module: string, key: string, value: unknown): Value | undefined {
  const words = RULES[module]?.[key.endsWith(POWER_SUFFIX) ? key.slice(0, -POWER_SUFFIX.length) : key];
  if (!words) return undefined;
  if (value === null && words.nullTo) return words.nullTo;
  if (value === 'off' && words.offToDisabled) return 'disabled';
  return undefined;
}

function convertOverrides(module: string, overrides: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(overrides)) result[key] = convert(module, key, value) ?? value;
  return result;
}

interface SettingRow extends Record<string, unknown> {
  module: string;
  key: string;
  value: string;
}

const STORE = 'mac-sessions';
const SESSION_OWNER: Record<string, string> = { awake: 'awake', sleeper: 'sleep', 'awake.draft': 'awake', 'sleeper.draft': 'sleep' };

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined; // зіпсований рядок не чіпаємо
  }
}

function migrateSettings(ctx: MigrationContext) {
  const rows = ctx.query<SettingRow>(`SELECT module, key, value FROM settings WHERE module <> '${STORE}'`);
  const update = ctx.db.prepare('UPDATE settings SET value = ? WHERE module = ? AND key = ?');
  for (const row of rows) {
    const parsed = parse(row.value);
    if (parsed === undefined) continue;
    const next = convert(row.module, row.key, parsed);
    if (next !== undefined) update.run(JSON.stringify(next), row.module, row.key);
  }
}

/** Збережені сесії (`{ …, overrides }`) і їх чернетки: рядок JSON у `settings`, подвійно закодований, як писав 026. */
function migrateStoredSessions(ctx: MigrationContext) {
  const rows = ctx.query<SettingRow>(`SELECT module, key, value FROM settings WHERE module = '${STORE}'`);
  const update = ctx.db.prepare('UPDATE settings SET value = ? WHERE module = ? AND key = ?');
  for (const row of rows) {
    const owner = SESSION_OWNER[row.key];
    const raw = owner ? parse(row.value) : undefined;
    if (!owner || typeof raw !== 'string' || raw === '') continue;
    const stored = parse(raw);
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) continue;
    const record = stored as Record<string, unknown>;
    const next = row.key.endsWith('.draft')
      ? convertOverrides(owner, record)
      : { ...record, ...(record.overrides && typeof record.overrides === 'object' ? { overrides: convertOverrides(owner, record.overrides as Record<string, unknown>) } : {}) };
    update.run(JSON.stringify(JSON.stringify(next)), row.module, row.key);
  }
}

export const settingOptionWordsMigration = defineMigration({
  name: '2026-12-11-030-setting-option-words',
  up: (ctx) => {
    migrateSettings(ctx);
    migrateStoredSessions(ctx);
  },
});
