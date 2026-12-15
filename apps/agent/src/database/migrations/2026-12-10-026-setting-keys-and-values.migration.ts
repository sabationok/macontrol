import { defineMigration } from '@my-nestjs-kit/sqlite';
import type { MigrationContext } from '@my-nestjs-kit/sqlite';

/**
 * Форма AppState, крок 2 (docs/state-shape-spec.md): ключі налаштувань стають шляхами через крапку, варіант від
 * акумулятора — рядком `<key>@battery` (було `<key>Battery`), значення-сентинели й числа-рядки — типізованими
 * значеннями (`'-1'`, `'default'`, `'all'`, `'off'`, `'0'` → `null`; `'30'` → `30`; `'2h'` → `120` хвилин).
 * Чернетки й перевизначення збережених сесій (`mac-sessions`) переходять так само. Значення, яке не вдалося
 * розібрати, видаляється: діє значення за замовчуванням. `statsPeriod` не чіпаємо (стане станом клієнта).
 */
type Value = string | number | boolean | null;
type Convert = (value: unknown) => Value | undefined;

interface Rule {
  /** Новий ключ; без нього — той самий. */
  key?: string;
  /** Нове значення; `undefined` — значення не розібрати, рядок видаляється. */
  convert?: Convert;
  /** Було `power: 'both'`: існував рядок `<old>Battery`. */
  both?: boolean;
}

const asNumber: Convert = (value) => {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  return Number.isFinite(n) ? n : undefined;
};
/** Число, а вказаний сентинел — `null`. */
const numberOr = (sentinel: string): Convert => (value) => (value === sentinel || value === null ? null : asNumber(value));
const asMinutes: Convert = (value) => {
  if (typeof value === 'number') return value;
  const match = typeof value === 'string' ? /^(\d+)([mhd])$/.exec(value.toLowerCase()) : null;
  if (!match) return undefined;
  return Number(match[1]) * { m: 1, h: 60, d: 1440 }[match[2] as 'm' | 'h' | 'd'];
};
const asMode: Convert = (value) => (value === 'period' || value === 'duration' ? 'duration' : value === 'time' || value === 'until' ? 'until' : undefined);
const nullOnEmpty: Convert = (value) => (value === '' || value === null ? null : typeof value === 'string' ? value : undefined);

const RULES: Record<string, Record<string, Rule>> = {
  awake: {
    duration: { convert: asMinutes, both: true },
    mode: { key: 'draft.mode', convert: asMode },
    until: { key: 'draft.until' },
    startDisplayOff: { key: 'draft.start.display.off' },
    startLock: { key: 'draft.start.lock' },
    displayOff: { key: 'display.off', convert: numberOr('-1'), both: true },
    batteryDim: { key: 'battery.dim' },
    lockOnLidClose: { key: 'lock.lidClose', both: true },
    batteryStop: { key: 'stop.battery', convert: asNumber },
    thermalStop: { key: 'stop.thermal', both: true },
  },
  sleep: {
    minutes: { convert: asNumber, both: true },
    mode: { key: 'draft.mode', convert: asMode },
    until: { key: 'draft.until' },
    fadeSound: { both: true },
    sleepOnBattery: { convert: numberOr('off') },
    sleepOnHeat: { both: true },
  },
  system: {
    batteryWarn: { key: 'battery.warn', convert: asNumber },
    metricsCpu: { key: 'metrics.cpu' },
    metricsMemory: { key: 'metrics.memory' },
    metricsLoad: { key: 'metrics.load' },
    metricsThermal: { key: 'metrics.thermal' },
  },
  bot: { remoteTailscale: { key: 'remote.tailscale' }, remoteWebhooxy: { key: 'remote.webhooxy' } },
  traffic: {
    economyWhen: { key: 'economy.when' },
    costlyLimit: { key: 'costly.limit', convert: asNumber },
    'apps.count': { convert: numberOr('all') },
    'apps.min': { convert: asNumber },
  },
  memory: {
    bigApp: { convert: numberOr('off') },
    swapAlert: { convert: numberOr('off') },
    repeat: { convert: asNumber },
    'close.wait': { convert: asNumber },
    'top.count': { convert: numberOr('all') },
    'top.min': { convert: asNumber },
  },
  keepers: { maxHold: { convert: (value) => (value === '0' || value === 0 || value === null ? null : asNumber(value)) } },
  proximity: { range: { convert: asNumber }, delay: { convert: asNumber }, device: { convert: nullOnEmpty } },
  relay: Object.fromEntries(
    ['limits.maxViewers', 'limits.maxPayloadBytes', 'limits.sendTimeoutMs', 'limits.viewerSend.ratePerSec', 'limits.viewerSend.queueSize', 'limits.hostBroadcast.ratePerSec'].map((key) => [key, { convert: numberOr('default') }]),
  ),
  webui: { heartbeat: { convert: numberOr('off') } },
  guard: { timeout: { convert: asNumber } },
  telegram: { 'events.ending.awake.lead': { convert: asNumber }, 'events.ending.sleep.lead': { convert: asNumber } },
};

const BATTERY = 'Battery';
const POWER_SUFFIX = '@battery';

interface Converted {
  key: string;
  /** `undefined` — значення не розібрати. */
  value: Value | undefined;
}

/** Старий ключ і значення модуля → новий ключ і значення; `null` — ключ без змін (нічого міняти). */
function convertEntry(module: string, key: string, value: unknown): Converted | null {
  const rules = RULES[module];
  if (!rules) return null;
  let rule = rules[key];
  let suffix = '';
  if (!rule && key.endsWith(BATTERY) && rules[key.slice(0, -BATTERY.length)]?.both) {
    rule = rules[key.slice(0, -BATTERY.length)];
    suffix = POWER_SUFFIX;
    key = key.slice(0, -BATTERY.length);
  }
  if (!rule) return null;
  return { key: `${rule.key ?? key}${suffix}`, value: rule.convert ? rule.convert(value) : (value as Value) };
}

function convertOverrides(module: string, overrides: Record<string, unknown>): Record<string, Value> {
  const result: Record<string, Value> = {};
  for (const [key, value] of Object.entries(overrides)) {
    const converted = convertEntry(module, key, value);
    if (!converted) result[key] = value as Value;
    else if (converted.value !== undefined) result[converted.key] = converted.value;
  }
  return result;
}

interface SettingRow extends Record<string, unknown> {
  module: string;
  key: string;
  value: string;
}

const STORE = 'mac-sessions';
const SESSION_OWNER: Record<string, string> = { awake: 'awake', sleeper: 'sleep', 'awake.draft': 'awake', 'sleeper.draft': 'sleep' };

function migrateSettings(ctx: MigrationContext) {
  const rows = ctx.query<SettingRow>(`SELECT module, key, value FROM settings WHERE module <> '${STORE}'`);
  const remove = ctx.db.prepare('DELETE FROM settings WHERE module = ? AND key = ?');
  const upsert = ctx.db.prepare('INSERT OR REPLACE INTO settings (module, key, value) VALUES (?, ?, ?)');
  for (const row of rows) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(row.value);
    } catch {
      continue; // зіпсований рядок пропускаємо: міграція не падає, діє значення за замовчуванням
    }
    const converted = convertEntry(row.module, row.key, parsed);
    if (!converted) continue;
    remove.run(row.module, row.key);
    if (converted.value !== undefined) upsert.run(row.module, converted.key, JSON.stringify(converted.value));
  }
}

/** Збережені сесії (`{ …, overrides }`) і їх чернетки (`{ ключ: значення }`): рядок JSON у `settings`. */
function migrateStoredSessions(ctx: MigrationContext) {
  const rows = ctx.query<SettingRow>(`SELECT module, key, value FROM settings WHERE module = '${STORE}'`);
  const update = ctx.db.prepare('UPDATE settings SET value = ? WHERE module = ? AND key = ?');
  for (const row of rows) {
    const owner = SESSION_OWNER[row.key];
    if (!owner) continue;
    let stored: Record<string, unknown>;
    try {
      const raw: unknown = JSON.parse(row.value);
      if (typeof raw !== 'string' || raw === '') continue;
      stored = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      continue; // зіпсований рядок пропускаємо
    }
    const isDraft = row.key.endsWith('.draft');
    const next = isDraft
      ? convertOverrides(owner, stored)
      : { ...stored, ...(stored.overrides && typeof stored.overrides === 'object' ? { overrides: convertOverrides(owner, stored.overrides as Record<string, unknown>) } : {}) };
    update.run(JSON.stringify(JSON.stringify(next)), row.module, row.key);
  }
}

export const settingKeysAndValuesMigration = defineMigration({
  name: '2026-12-10-026-setting-keys-and-values',
  up: (ctx) => {
    migrateSettings(ctx);
    migrateStoredSessions(ctx);
  },
});
