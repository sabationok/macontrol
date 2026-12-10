import 'server-only';
import {
  REDIS_KEY_PREFIX,
  STORE_DEFAULT_TTL_SECONDS,
  STORE_MAX_PREFIXES,
  STORE_MIN_PASSWORD,
  STORE_PREFIX_PATTERN,
  STORE_UI_KEYS,
  STORE_UI_MAX_PAGES,
  isReservedStorePrefix,
  storeStageTtlSeconds,
  type StoreErrorCode,
  type StoreExecResponse,
  type StoreKeysPage,
  type StorePrefixDetails,
  type StorePrefixList,
  type StoreTokenInfo,
  type StoreTokenResponse,
  type StoreUiPublishBody,
  type StoreUiPublishResponse,
  type StoreUiRevs,
} from '@macontrol/contracts';
import { mapResults, planCommands, touchKey } from './store-commands';
import { hashPassword, isLoopbackRedirect, pkceMatches, randomToken, sameSecret, sha256, signAdmin, verifyPassword, isAdminValid } from './store-crypto';
import { upstashStore, type StoreRedis } from './store-redis.vercel';

/**
 * Міні-стор (spec `docs/web-connect-spec.md`). Службові ключі й дані — під `macontrol:store:` у тому самому Upstash:
 * - `meta:prefixes` — множина імен; `meta:prefix:<p>` — JSON (хеш пароля, TTL, дата);
 * - `code:<sha>` — одноразовий код на 2 хв; `token:<sha>` — токен → префікс; `tokens:<p>` — hash id → опис;
 * - `fail:<p>:<клієнт>` — невдалі паролі за 15 хв з одного клієнта (хеш IP), `fail-all:<p>` — з усіх разом; `data:<p>:<ключ>` — дані клієнта.
 * Токени й коди зберігаються лише як sha256: витік бази не дає готового токена.
 */
const BASE = `${REDIS_KEY_PREFIX}store:`;
const K = {
  prefixes: `${BASE}meta:prefixes`,
  prefix: (p: string) => `${BASE}meta:prefix:${p}`,
  code: (sha: string) => `${BASE}code:${sha}`,
  token: (sha: string) => `${BASE}token:${sha}`,
  tokens: (p: string) => `${BASE}tokens:${p}`,
  fail: (p: string, client: string) => `${BASE}fail:${p}:${client}`,
  failAll: (p: string) => `${BASE}fail-all:${p}`,
  data: (p: string) => `${BASE}data:${p}:`,
};

const CODE_TTL_SECONDS = 120;
const FAIL_WINDOW_SECONDS = 15 * 60;
const MAX_FAILS = 10;
/** Загальна стеля невдач на префікс за вікно — проти підбору з багатьох адрес. Вища за клієнтську, щоб чужий підбір рідко зачіпав власника. */
const MAX_PREFIX_FAILS = 100;
/** KEYS: лічильник клієнта, загальний. ARGV: вікно, ліміт клієнта. Повертає {клієнт, загальний}. */
const FAIL_SCRIPT =
  "local c = redis.call('INCR', KEYS[1]) redis.call('EXPIRE', KEYS[1], ARGV[1], 'NX') " +
  "if c > tonumber(ARGV[2]) then return {c, 0} end " +
  "local a = redis.call('INCR', KEYS[2]) redis.call('EXPIRE', KEYS[2], ARGV[1], 'NX') return {c, a}";
const ADMIN_HOURS = 2;
const MIN_TTL_DAYS = 1;
const MAX_TTL_DAYS = 365;
const DAY = 24 * 3600;

export const ADMIN_COOKIE = (prefix: string) => `mc_store_${prefix}`;
export const ADMIN_MAX_AGE = ADMIN_HOURS * 3600;

export class StoreHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: StoreErrorCode,
    message: string,
  ) {
    super(message);
  }
}

interface PrefixMeta {
  name: string;
  passwordHash: string;
  ttlSeconds: number;
  createdAt: string;
}

interface CodeRecord {
  prefix: string;
  redirectUri: string;
  challenge: string;
  label: string | null;
}

interface TokenRecord {
  prefix: string;
  id: string;
  createdAt: string;
  label: string | null;
}

const fail = (status: number, code: StoreErrorCode, message: string) => new StoreHttpError(status, code, message);

function checkName(name: unknown): string {
  if (typeof name !== 'string' || !STORE_PREFIX_PATTERN.test(name)) {
    throw fail(400, 'BAD_REQUEST', 'Назва префікса: 2–32 символи, малі латинські літери, цифри й дефіс');
  }
  return name;
}

function checkTtlDays(days: unknown): number {
  const value = Number(days);
  if (!Number.isInteger(value) || value < MIN_TTL_DAYS || value > MAX_TTL_DAYS) {
    throw fail(400, 'BAD_REQUEST', `TTL — ціле число днів від ${MIN_TTL_DAYS} до ${MAX_TTL_DAYS}`);
  }
  return value * DAY;
}

/** Ключ резерву з env проєкту; коротший за 32 символи вважається незаданим — тоді префікси stage не створити зовсім. */
const MIN_RESERVE_KEY = 32;

function checkReserve(name: string, reserveKey: unknown) {
  if (!isReservedStorePrefix(name)) return;
  const key = process.env.STORE_RESERVE_KEY;
  if (key && key.length >= MIN_RESERVE_KEY && sameSecret(reserveKey, key)) return;
  throw fail(403, 'PREFIX_RESERVED', `Префікс «${name}» зарезервовано за сервером MaControl свого stage: створює його лише він`);
}

function checkNewPassword(password: unknown): string {
  if (typeof password !== 'string' || password.length < STORE_MIN_PASSWORD) {
    throw fail(400, 'BAD_REQUEST', `Пароль — щонайменше ${STORE_MIN_PASSWORD} символів`);
  }
  return password;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function checkUiBody(body: unknown): asserts body is StoreUiPublishBody {
  if (!isRecord(body)) throw fail(400, 'BAD_REQUEST', 'Тіло — JSON-об’єкт');
  const { pages, shell, state, alive } = body;
  if (pages !== undefined) {
    if (!isRecord(pages)) throw fail(400, 'BAD_REQUEST', 'pages має бути об’єктом');
    const entries = Object.entries(pages);
    if (entries.length > STORE_UI_MAX_PAGES) {
      throw fail(413, 'PAYLOAD_TOO_LARGE', `Не більше ${STORE_UI_MAX_PAGES} сторінок у пакеті`);
    }
    for (const [id, page] of entries) {
      if (!/^[A-Za-z0-9._-]+$/.test(id) || id === '.' || id === '..' ||
          (page !== null && (!isRecord(page) || page.id !== id || typeof page.rev !== 'string'))) {
        throw fail(400, 'BAD_REQUEST', 'Некоректний id або rev сторінки');
      }
    }
  }
  if (shell !== undefined && (!isRecord(shell) || typeof shell.rev !== 'string')) {
    throw fail(400, 'BAD_REQUEST', 'shell.rev має бути рядком');
  }
  if (state !== undefined && (!isRecord(state) || typeof state.rev !== 'number' || !Number.isFinite(state.rev))) {
    throw fail(400, 'BAD_REQUEST', 'state.rev має бути числом');
  }
  if (alive !== undefined) {
    if (!isRecord(alive) || typeof alive.at !== 'string') {
      throw fail(400, 'BAD_REQUEST', 'alive.at має бути рядком');
    }
    const { every } = alive;
    if (every !== null && (typeof every !== 'number' || every <= 0 || !Number.isSafeInteger(Math.ceil(every * 2.5)))) {
      throw fail(400, 'BAD_REQUEST', 'alive.every має бути додатним числом або null');
    }
  }
}

export class StoreService {
  constructor(private readonly _redis: StoreRedis = upstashStore) {}

  isConfigured(): boolean {
    return this._redis.isConfigured;
  }

  private _ready() {
    if (!this.isConfigured()) throw fail(503, 'STORE_UNAVAILABLE', 'Upstash не налаштовано в проєкті');
  }

  private async _meta(name: string): Promise<PrefixMeta | null> {
    const raw = await this._redis.command<string | null>(['GET', K.prefix(name)]);
    if (!raw) return null;
    const meta = JSON.parse(raw) as PrefixMeta;
    // Префікс stage: TTL з карти stage, а не той, що записали при створенні.
    return { ...meta, ttlSeconds: storeStageTtlSeconds(meta.name) ?? meta.ttlSeconds };
  }

  async requireMeta(name: unknown): Promise<PrefixMeta> {
    this._ready();
    const meta = await this._meta(checkName(name));
    if (!meta) throw fail(404, 'PREFIX_NOT_FOUND', 'Такого префікса немає');
    return meta;
  }

  async list(): Promise<StorePrefixList> {
    this._ready();
    const names = (await this._redis.command<string[]>(['SMEMBERS', K.prefixes])).sort();
    const metas = await Promise.all(names.map((name) => this._meta(name)));
    const prefixes = metas.filter((m): m is PrefixMeta => m !== null).map(({ name, createdAt }) => ({ name, createdAt }));
    return { prefixes, free: Math.max(0, STORE_MAX_PREFIXES - prefixes.length) };
  }

  /**
   * «Довіра першим трьом»: створити може будь-хто, поки префіксів менше трьох. Крім префіксів stage — їх читає сайт,
   * тож для них потрібен ключ резерву (`checkReserve`), який має лише сервер MaControl.
   */
  async create(nameInput: unknown, passwordInput: unknown, ttlDays: unknown = STORE_DEFAULT_TTL_SECONDS / DAY, reserveKey: unknown = null): Promise<PrefixMeta> {
    this._ready();
    const name = checkName(nameInput);
    checkReserve(name, reserveKey);
    const password = checkNewPassword(passwordInput);
    const ttlSeconds = storeStageTtlSeconds(name) ?? checkTtlDays(ttlDays);
    if ((await this._redis.command<number>(['SCARD', K.prefixes])) >= STORE_MAX_PREFIXES) {
      throw fail(409, 'PREFIX_LIMIT', `Уже є ${STORE_MAX_PREFIXES} префікси: нових не створити`);
    }
    const meta: PrefixMeta = { name, passwordHash: await hashPassword(password), ttlSeconds, createdAt: new Date().toISOString() };
    const created = await this._redis.command<string | null>(['SET', K.prefix(name), JSON.stringify(meta), 'NX']);
    if (created !== 'OK') throw fail(409, 'PREFIX_EXISTS', 'Такий префікс уже є');
    await this._redis.command(['SADD', K.prefixes, name]);
    // Двоє створили одночасно: той, хто переліз ліміт, відкочується.
    if ((await this._redis.command<number>(['SCARD', K.prefixes])) > STORE_MAX_PREFIXES) {
      await this._redis.pipeline([['SREM', K.prefixes, name], ['DEL', K.prefix(name)]]);
      throw fail(409, 'PREFIX_LIMIT', `Уже є ${STORE_MAX_PREFIXES} префікси: нових не створити`);
    }
    return meta;
  }

  /**
   * Пароль префікса з лічильником невдач на клієнта (хеш IP): спроба резервується атомарним INCR ще до перевірки,
   * тож паралельні запити не проскочать ліміт; понад 10 за 15 хв — пауза. Лічильник окремий для кожного клієнта:
   * чужі невдалі спроби не блокують власника з іншої адреси. Успіх скидає лічильник.
   */
  async checkPassword(meta: PrefixMeta, password: unknown, client: string): Promise<void> {
    const key = K.fail(meta.name, client);
    const all = K.failAll(meta.name);
    // Атомарно: спроба клієнта рахується завжди, загальна — лише поки клієнт у своєму ліміті, щоб заблокований
    // клієнт не з'їдав загальну стелю і не блокував нею власника.
    const counted = await this._redis.command<[number, number] | null>(['EVAL', FAIL_SCRIPT, 2, key, all, FAIL_WINDOW_SECONDS, MAX_FAILS]);
    if (!Array.isArray(counted)) throw fail(503, 'STORE_UNAVAILABLE', 'Сховище не відповіло');
    if (Number(counted[0]) > MAX_FAILS || Number(counted[1]) > MAX_PREFIX_FAILS) throw fail(429, 'TOO_MANY_ATTEMPTS', 'Забагато спроб. Спробуй за 15 хвилин.');
    if (typeof password === 'string' && (await verifyPassword(password, meta.passwordHash))) {
      await this._redis.pipeline([['DEL', key], ['DECR', all]]);
      return;
    }
    throw fail(401, 'INVALID_PASSWORD', 'Неправильний пароль префікса');
  }

  // ── Керування префіксом (кука після пароля) ──

  adminCookie(meta: PrefixMeta): string {
    return signAdmin(meta.name, meta.passwordHash, Math.floor(Date.now() / 1000) + ADMIN_MAX_AGE);
  }

  async requireAdmin(name: unknown, cookie: (cookieName: string) => string | undefined): Promise<PrefixMeta> {
    const meta = await this.requireMeta(name);
    if (!isAdminValid(cookie(ADMIN_COOKIE(meta.name)), meta.name, meta.passwordHash)) {
      throw fail(401, 'UNAUTHORIZED', 'Потрібен пароль префікса');
    }
    return meta;
  }

  async details(meta: PrefixMeta): Promise<StorePrefixDetails> {
    const raw = await this._redis.command<string[]>(['HGETALL', K.tokens(meta.name)]);
    const tokens: StoreTokenInfo[] = [];
    for (let i = 1; i < raw.length; i += 2) {
      const record = JSON.parse(raw[i]) as TokenRecord & { sha: string };
      tokens.push({ id: record.id, createdAt: record.createdAt, label: record.label });
    }
    tokens.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { name: meta.name, createdAt: meta.createdAt, defaultTtl: meta.ttlSeconds, tokens };
  }

  /** Зміна TTL чи пароля. Новий пароль гасить куки керування (ключ підпису — хеш пароля); токени лишаються. */
  async update(meta: PrefixMeta, patch: { ttlDays?: unknown; password?: unknown }): Promise<PrefixMeta> {
    const next: PrefixMeta = { ...meta };
    if (patch.ttlDays !== undefined) {
      if (storeStageTtlSeconds(meta.name) !== null) throw fail(400, 'BAD_REQUEST', 'TTL префікса stage задає сам stage');
      next.ttlSeconds = checkTtlDays(patch.ttlDays);
    }
    if (patch.password !== undefined) next.passwordHash = await hashPassword(checkNewPassword(patch.password));
    await this._redis.command(['SET', K.prefix(meta.name), JSON.stringify(next)]);
    return next;
  }

  async revokeToken(meta: PrefixMeta, id: string): Promise<void> {
    const raw = await this._redis.command<string | null>(['HGET', K.tokens(meta.name), id]);
    if (!raw) throw fail(404, 'BAD_REQUEST', 'Такого токена немає');
    const { sha } = JSON.parse(raw) as { sha: string };
    await this._redis.pipeline([['DEL', K.token(sha)], ['HDEL', K.tokens(meta.name), id]]);
  }

  /** Префікс зі всіма даними й токенами. Звільняє місце для нового. */
  async remove(meta: PrefixMeta): Promise<void> {
    let cursor = '0';
    do {
      const [next, keys] = await this._redis.command<[string, string[]]>(['SCAN', cursor, 'MATCH', `${K.data(meta.name)}*`, 'COUNT', 500]);
      if (keys.length) await this._redis.command(['DEL', ...keys]);
      cursor = next;
    } while (cursor !== '0');
    const tokens = await this._redis.command<string[]>(['HVALS', K.tokens(meta.name)]);
    const shas = tokens.map((raw) => (JSON.parse(raw) as { sha: string }).sha);
    await this._redis.pipeline([
      ...shas.map((sha) => ['DEL', K.token(sha)]),
      ['DEL', K.tokens(meta.name), K.failAll(meta.name), K.prefix(meta.name)],
      ['SREM', K.prefixes, meta.name],
    ]);
  }

  /** Ключі префікса для перегляду: тип і TTL поруч, без значень. */
  async keys(meta: PrefixMeta, cursor: string): Promise<StoreKeysPage> {
    const root = K.data(meta.name);
    const [next, full] = await this._redis.command<[string, string[]]>(['SCAN', /^\d+$/.test(cursor) ? cursor : '0', 'MATCH', `${root}*`, 'COUNT', 100]);
    if (full.length === 0) return { keys: [], cursor: next };
    const info = await this._redis.pipeline(full.flatMap((key) => [['TYPE', key], ['TTL', key]]));
    const value = (i: number) => ('result' in info[i] ? info[i].result : null);
    const keys = full.map((key, i) => ({ key: key.slice(root.length), type: String(value(2 * i) ?? '?'), ttl: Number(value(2 * i + 1) ?? -2) }));
    keys.sort((a, b) => a.key.localeCompare(b.key));
    return { keys, cursor: next };
  }

  // ── Підключення клієнта: код → токен ──

  /**
   * Сторінка Connect: пароль префікса (або створення префікса) → одноразовий код на 2 хв для цього `code_challenge` і
   * `redirect_uri` → адреса переадресації. Переадресація лише на loopback.
   */
  async authorize(input: {
    prefix: unknown;
    password: unknown;
    redirect_uri: unknown;
    state: unknown;
    code_challenge: unknown;
    code_challenge_method: unknown;
    client_name?: unknown;
    create?: { ttlDays?: unknown } | null;
  }, client: string): Promise<string> {
    this._ready();
    const redirectUri = typeof input.redirect_uri === 'string' && isLoopbackRedirect(input.redirect_uri) ? input.redirect_uri : null;
    if (!redirectUri) throw fail(400, 'BAD_REQUEST', 'redirect_uri — лише http://127.0.0.1 / localhost цього комп’ютера');
    if (input.code_challenge_method !== 'S256' || typeof input.code_challenge !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(input.code_challenge)) {
      throw fail(400, 'BAD_REQUEST', 'Потрібен code_challenge S256');
    }
    if (typeof input.state !== 'string' || input.state.length < 8 || input.state.length > 256) throw fail(400, 'BAD_REQUEST', 'Потрібен state');
    const name = checkName(input.prefix);
    let meta = await this._meta(name);
    if (!meta && input.create) meta = await this.create(name, input.password, input.create.ttlDays ?? STORE_DEFAULT_TTL_SECONDS / DAY);
    else if (!meta) throw fail(404, 'PREFIX_NOT_FOUND', 'Такого префікса немає');
    else await this.checkPassword(meta, input.password, client);
    const label = typeof input.client_name === 'string' ? input.client_name.slice(0, 80) : null;
    const code = randomToken();
    const record: CodeRecord = { prefix: name, redirectUri, challenge: input.code_challenge, label };
    await this._redis.command(['SET', K.code(sha256(code)), JSON.stringify(record), 'EX', CODE_TTL_SECONDS]);
    const target = new URL(redirectUri);
    target.searchParams.set('code', code);
    target.searchParams.set('state', input.state);
    return target.toString();
  }

  /**
   * `POST /api/store/token`. Два способи:
   * - `authorization_code` — після сторінки Connect: код одноразовий (GETDEL), PKCE і `redirect_uri` мусять збігтися;
   * - `password` — клієнт без браузера (сервер MaControl сам себе підключає): пароль префікса, а якщо префікса ще
   *   немає і `create` — створює його, поки є вільні місця (довіра першим трьом). Невдалі паролі рахуються так само.
   */
  async exchange(body: Record<string, unknown>, client: string): Promise<StoreTokenResponse> {
    this._ready();
    if (body.grant_type === 'password') return this._passwordGrant(body, client);
    const invalid = () => fail(400, 'INVALID_GRANT', 'Код недійсний або протермінований');
    if (body.grant_type !== 'authorization_code' || typeof body.code !== 'string' || typeof body.code_verifier !== 'string') throw invalid();
    const raw = await this._redis.command<string | null>(['GETDEL', K.code(sha256(body.code))]);
    if (!raw) throw invalid();
    const record = JSON.parse(raw) as CodeRecord;
    if (record.redirectUri !== body.redirect_uri || !pkceMatches(body.code_verifier, record.challenge)) throw invalid();
    const meta = await this._meta(record.prefix);
    if (!meta) throw invalid();
    return this._issueToken(meta, record.label);
  }

  private async _passwordGrant(body: Record<string, unknown>, client: string): Promise<StoreTokenResponse> {
    const name = checkName(body.prefix);
    let meta = await this._meta(name);
    if (!meta && body.create) {
      const ttlDays = typeof body.create === 'object' && body.create !== null ? (body.create as { ttlDays?: unknown }).ttlDays : undefined;
      meta = await this.create(name, body.password, ttlDays ?? STORE_DEFAULT_TTL_SECONDS / DAY, body.reserve_key);
    } else if (!meta) throw fail(404, 'PREFIX_NOT_FOUND', 'Такого префікса немає');
    else await this.checkPassword(meta, body.password, client);
    return this._issueToken(meta, typeof body.client_name === 'string' ? body.client_name.slice(0, 80) : null);
  }

  private async _issueToken(meta: PrefixMeta, label: string | null): Promise<StoreTokenResponse> {
    const token = `mcs_${randomToken()}`;
    const sha = sha256(token);
    const info: TokenRecord = { prefix: meta.name, id: sha.slice(0, 12), createdAt: new Date().toISOString(), label };
    await this._redis.pipeline([
      ['SET', K.token(sha), JSON.stringify(info)],
      ['HSET', K.tokens(meta.name), info.id, JSON.stringify({ ...info, sha })],
    ]);
    return { access_token: token, token_type: 'Bearer', prefix: meta.name, default_ttl: meta.ttlSeconds };
  }

  /**
   * `POST /api/store/password` з дійсним токеном: новий пароль префікса одразу, без старого пароля. Токен уже доводить
   * доступ до префікса; так клієнт (сервер MaControl) міняє свій пароль, коли власник задає новий на Mac.
   */
  async changePassword(meta: PrefixMeta, password: unknown): Promise<void> {
    await this.update(meta, { password });
  }

  /** Bearer-токен → префікс. Відкликаний або префікс видалено — 401. */
  async requireToken(authorization: string | null): Promise<PrefixMeta> {
    this._ready();
    const token = authorization?.match(/^Bearer\s+(mcs_[A-Za-z0-9_-]{20,})$/)?.[1];
    if (!token) throw fail(401, 'UNAUTHORIZED', 'Потрібен токен префікса');
    const raw = await this._redis.command<string | null>(['GET', K.token(sha256(token))]);
    const meta = raw ? await this._meta((JSON.parse(raw) as TokenRecord).prefix) : null;
    if (!meta) throw fail(401, 'UNAUTHORIZED', 'Токен відкликано або префікса більше немає');
    return meta;
  }

  async exec(meta: PrefixMeta, body: { commands?: unknown; atomic?: unknown }): Promise<StoreExecResponse> {
    const root = K.data(meta.name);
    // Читачі UI також йдуть через exec. Пульс зберігає строк життя, заданий при публікації.
    const plan = planCommands(body.commands, root, meta.ttlSeconds, root + STORE_UI_KEYS.alive);
    const raw = await this._redis.pipeline(plan.pipeline, body.atomic === true);
    return { results: mapResults(raw, plan, root) };
  }

  async publishUi(meta: PrefixMeta, body: unknown): Promise<StoreUiPublishResponse> {
    checkUiBody(body);
    const root = K.data(meta.name);
    const revsKey = root + STORE_UI_KEYS.revs;
    const commands: (string | number)[][] = [];
    for (const [id, page] of Object.entries(body.pages ?? {})) {
      const key = root + STORE_UI_KEYS.page(id);
      if (page === null) {
        commands.push(['DEL', key], ['HDEL', revsKey, `page:${id}`]);
      } else {
        commands.push(
          ['SET', key, JSON.stringify(page), 'EX', meta.ttlSeconds],
          ['HSET', revsKey, `page:${id}`, page.rev],
        );
      }
    }
    if (body.shell !== undefined) {
      commands.push(
        ['SET', root + STORE_UI_KEYS.shell, JSON.stringify(body.shell), 'EX', meta.ttlSeconds],
        ['HSET', revsKey, 'shell', body.shell.rev],
      );
    }
    if (body.state !== undefined) {
      commands.push(
        ['SET', root + STORE_UI_KEYS.state, JSON.stringify(body.state), 'EX', meta.ttlSeconds],
        ['HSET', revsKey, 'state', body.state.rev],
      );
    }
    if (body.alive !== undefined) {
      const { every } = body.alive;
      const expiry = every === null ? [] : ['EX', Math.ceil(every * 2.5)];
      commands.push(['SET', root + STORE_UI_KEYS.alive, JSON.stringify(body.alive), ...expiry]);
    }
    return { revs: await this._readUiRevs(meta, commands) };
  }

  async uiRevs(meta: PrefixMeta): Promise<StoreUiRevs> {
    return this._readUiRevs(meta, []);
  }

  async dropAlive(meta: PrefixMeta): Promise<void> {
    await this._redis.command(['DEL', K.data(meta.name) + STORE_UI_KEYS.alive]);
  }

  private async _readUiRevs(meta: PrefixMeta, commands: (string | number)[][]): Promise<StoreUiRevs> {
    const key = K.data(meta.name) + STORE_UI_KEYS.revs;
    commands.push(touchKey(key, meta.ttlSeconds), ['HGETALL', key]);
    const results = await this._redis.pipeline(commands);
    const last = results.at(-1);
    if (results.length !== commands.length || results.some((item) => 'error' in item) ||
        !last || !('result' in last) || !Array.isArray(last.result)) {
      throw fail(503, 'STORE_UNAVAILABLE', 'Не вдалося отримати ревізії Web UI');
    }
    const fields = new Map<string, string>();
    for (let i = 0; i + 1 < last.result.length; i += 2) {
      fields.set(String(last.result[i]), String(last.result[i + 1]));
    }
    const state = Number(fields.get('state'));
    const pages = Object.fromEntries([...fields]
      .filter(([field]) => field.startsWith('page:'))
      .map(([field, rev]) => [field.slice('page:'.length), rev]));
    return { shell: fields.get('shell') ?? null, state: Number.isFinite(state) ? state : null, pages };
  }

  /**
   * Читання сайтом свого префікса (stage → префікс): GET ключів через той самий виконавець, тож читання продовжує їм
   * TTL, а пульс зберігає свій короткий. Префікса ще немає — `null`.
   */
  async readOwn(prefix: string, keys: string[]): Promise<(string | null)[] | null> {
    this._ready();
    const meta = await this._meta(prefix);
    if (!meta) return null;
    const { results } = await this.exec(meta, { commands: keys.map((key) => ['GET', key]) });
    return results.map((item) => ('result' in item && typeof item.result === 'string' ? item.result : null));
  }
}

export const storeService = new StoreService();
