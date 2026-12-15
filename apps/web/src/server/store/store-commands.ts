import { HttpException } from '../api/http-exception.ts';
import { STORE_UI_CHANNEL } from '@macontrol/contracts/src/store.ts';
import type { StoreCommand, StoreExecResult } from '@macontrol/contracts';

/**
 * Виконавець міні-стору без мережі: перевіряє команди клієнта, дописує префікс у кожну позицію ключа, а кожне
 * звернення (читання чи запис) продовжує ключу TTL префікса. Чиста логіка (без `server-only`), щоб її перевіряв
 * `node --test`.
 */

/** Де в команді ключі: перший аргумент, усі аргументи, або SCAN (шаблон MATCH). */
type KeyRule = 'first' | 'all' | 'scan';

interface CommandRule {
  keys: KeyRule;
  /**
   * Звернення до ключа — читання чи запис — продовжує його життя до TTL префікса (див. `TOUCH_SCRIPT`). Без цього
   * прапорця: перегляд (TYPE, TTL, EXISTS), видалення і самі команди TTL, щоб не перебивати те, що задав клієнт.
   */
  touch?: boolean;
}

const T = { keys: 'first', touch: true } as const;
const F = { keys: 'first' } as const;

/** Лише ці команди. Нема тут — відмова: усе, що бачить чи чіпає чуже (KEYS, FLUSH*, EVAL, CONFIG, ACL…). */
const RULES: Record<string, CommandRule> = {
  GET: T,
  SET: T,
  GETDEL: F,
  MGET: { keys: 'all', touch: true },
  DEL: { keys: 'all' },
  EXISTS: { keys: 'all' },
  TYPE: F,
  EXPIRE: F,
  PEXPIRE: F,
  TTL: F,
  PTTL: F,
  INCR: T,
  INCRBY: T,
  DECR: T,
  DECRBY: T,
  APPEND: T,
  STRLEN: T,
  HSET: T,
  HINCRBY: T,
  HGET: T,
  HMGET: T,
  HGETALL: T,
  HKEYS: T,
  HVALS: T,
  HLEN: T,
  HEXISTS: T,
  HDEL: T,
  // TTL окремих полів хешу (Redis 7.4+, Upstash). Поле живе не довше за весь ключ; HSET поля скидає його TTL.
  HEXPIRE: F,
  HPEXPIRE: F,
  HTTL: F,
  HPTTL: F,
  HPERSIST: F,
  LPUSH: T,
  RPUSH: T,
  LRANGE: T,
  LLEN: T,
  LINDEX: T,
  LTRIM: T,
  LPOP: T,
  RPOP: T,
  SADD: T,
  SREM: T,
  SMEMBERS: T,
  SISMEMBER: T,
  SCARD: T,
  ZADD: T,
  ZREM: T,
  ZRANGE: T,
  ZCARD: T,
  ZSCORE: T,
  SCAN: { keys: 'scan' },
};

/**
 * Продовження життя ключа після звернення. Ключ без TTL (новий хеш, SET … KEEPTTL) або з TTL, довшим за поріг,
 * отримує TTL префікса. Ключ, якому клієнт задав свій короткий TTL (пульс, одноразовий код), його зберігає —
 * інакше читання пульсу тримало б «живим» агента, якого вже немає. Скрипт наш, клієнтові EVAL не дозволено.
 */
export const TOUCH_SCRIPT =
  "local t = redis.call('TTL', KEYS[1]) if t == -1 or t > tonumber(ARGV[2]) then return redis.call('EXPIRE', KEYS[1], ARGV[1]) end return 0";

/** Поріг «свого» TTL: коротший за добу (або за половину TTL префікса, якщо той малий) — клієнтів, його не чіпаємо. */
export const ownTtlLimit = (ttlSeconds: number) => Math.min(24 * 3600, Math.floor(ttlSeconds / 2));

export const STORE_MAX_COMMANDS = 100;
const MAX_KEY_LENGTH = 512;
const MAX_SCAN_COUNT = 1000;
const SET_TTL_OPTIONS = new Set(['EX', 'PX', 'EXAT', 'PXAT', 'KEEPTTL']);
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/** Без parameter properties: файл запускає `node --test` у режимі strip-only. */
export class StoreRuleError extends HttpException<'BAD_REQUEST' | 'COMMAND_NOT_ALLOWED'> {
  constructor(code: 'BAD_REQUEST' | 'COMMAND_NOT_ALLOWED', message: string) {
    super(400, code, message);
  }
}

type Arg = string | number;

export interface StorePlan {
  /** Що піде в Upstash: команди клієнта з префіксами і додані продовження TTL (`TOUCH_SCRIPT`). */
  pipeline: Arg[][];
  /** Для кожної команди клієнта — індекс її результату в `pipeline` і чи це SCAN (ключі треба зрізати). */
  slots: { index: number; scan: boolean }[];
}

function checkKey(key: unknown, at: string): string {
  if (typeof key !== 'string' || key.length === 0 || key.length > MAX_KEY_LENGTH || CONTROL_CHARS.test(key)) {
    throw new StoreRuleError('BAD_REQUEST', `${at}: ключ має бути рядком 1–${MAX_KEY_LENGTH} символів без керівних символів`);
  }
  return key;
}

function checkArg(value: unknown, at: string): Arg {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  throw new StoreRuleError('BAD_REQUEST', `${at}: аргумент має бути рядком або числом`);
}

function planScan(args: Arg[], root: string, at: string): Arg[] {
  const [cursor, ...rest] = args;
  if (cursor === undefined || !/^\d+$/.test(String(cursor))) throw new StoreRuleError('BAD_REQUEST', `${at}: SCAN потребує курсор`);
  let match = '*';
  let count: number | null = null;
  let type: string | null = null;
  for (let i = 0; i < rest.length; i += 2) {
    const option = String(rest[i]).toUpperCase();
    const value = rest[i + 1];
    if (value === undefined) throw new StoreRuleError('BAD_REQUEST', `${at}: ${option} без значення`);
    if (option === 'MATCH') match = checkKey(value, at);
    else if (option === 'COUNT') count = Math.min(Math.max(1, Number(value) || 1), MAX_SCAN_COUNT);
    else if (option === 'TYPE') type = String(value);
    else throw new StoreRuleError('BAD_REQUEST', `${at}: SCAN не знає ${option}`);
  }
  return ['SCAN', String(cursor), 'MATCH', root + match, ...(count ? ['COUNT', count] : []), ...(type ? ['TYPE', type] : [])];
}

/**
 * Перевіряє і переписує команди клієнта. `root` — повний префікс ключів (`macontrol:store:data:<prefix>:`), він
 * не містить символів шаблону, тож і MATCH лишається в його межах.
 */
export function planCommands(commands: unknown, root: string, ttlSeconds: number): StorePlan {
  if (!Array.isArray(commands) || commands.length === 0 || commands.length > STORE_MAX_COMMANDS) {
    throw new StoreRuleError('BAD_REQUEST', `commands: від 1 до ${STORE_MAX_COMMANDS} команд`);
  }
  const pipeline: Arg[][] = [];
  const slots: StorePlan['slots'] = [];
  commands.forEach((command: unknown, n) => {
    const at = `commands[${n}]`;
    if (!Array.isArray(command) || typeof command[0] !== 'string') throw new StoreRuleError('BAD_REQUEST', `${at}: команда — масив [ім'я, ...аргументи]`);
    const name = command[0].toUpperCase();
    if (name === 'PUBLISH') {
      // The authenticated root ends with :<prefix>: (prefixes cannot contain colons).
      const prefix = root.split(':').at(-2);
      if (!prefix || command.length !== 3 || command[1] !== STORE_UI_CHANNEL(prefix)) {
        throw new StoreRuleError('COMMAND_NOT_ALLOWED', `${at}: канал не дозволено`);
      }
      slots.push({ index: pipeline.length, scan: false });
      pipeline.push([name, command[1], checkArg(command[2], at)]);
      return;
    }
    const rule = RULES[name];
    if (!rule) throw new StoreRuleError('COMMAND_NOT_ALLOWED', `${at}: команда ${name} не дозволена`);
    const args = command.slice(1).map((arg, i) => checkArg(arg, `${at}[${i + 1}]`));
    if (rule.keys === 'scan') {
      slots.push({ index: pipeline.length, scan: true });
      pipeline.push(planScan(args, root, at));
      return;
    }
    if (args.length === 0) throw new StoreRuleError('BAD_REQUEST', `${at}: ${name} потребує ключ`);
    const keyCount = rule.keys === 'all' ? args.length : 1;
    const full = args.map((arg, i) => (i < keyCount ? root + checkKey(arg, at) : arg));
    let touch = rule.touch === true;
    if (name === 'SET') {
      const ttlOption = args.slice(2).find((arg) => SET_TTL_OPTIONS.has(String(arg).toUpperCase()));
      if (!ttlOption) full.push('EX', ttlSeconds);
      // Без опції — EX уже стоїть; зі своїм EX/PX — свій TTL лишається. Продовжуємо лише KEEPTTL.
      touch = String(ttlOption ?? '').toUpperCase() === 'KEEPTTL';
    }
    slots.push({ index: pipeline.length, scan: false });
    pipeline.push([name, ...full]);
    if (touch) {
      const limit = ownTtlLimit(ttlSeconds);
      for (const key of full.slice(0, keyCount)) pipeline.push(['EVAL', TOUCH_SCRIPT, 1, key, ttlSeconds, limit]);
    }
  });
  return { pipeline, slots };
}

/** Результати Upstash → по одному на команду клієнта; із ключів SCAN зрізається префікс. */
export function mapResults(raw: StoreExecResult[], plan: StorePlan, root: string): StoreExecResult[] {
  return plan.slots.map(({ index, scan }) => {
    const item = raw[index] ?? { error: 'немає результату' };
    if (!scan || !('result' in item) || !Array.isArray(item.result)) return item;
    const [cursor, keys] = item.result as [string, string[]];
    return { result: [cursor, keys.map((key) => (key.startsWith(root) ? key.slice(root.length) : key))] };
  });
}
