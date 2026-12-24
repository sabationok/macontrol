import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { SecurityLevel } from '../security/types/security-level.types';
import { QR_SERVICE_URL } from '../vendor/ts-qr-lib/url';

/**
 * `preview` (owner, 2026-12-09): сервер stage прев'ю на цьому ж Mac (`pnpm server:preview`) з мок-воркером замість
 * справжнього: власні порти, база, ключі й сокет, без бота, сховища, webhooxy і Tailscale. Його читає Web UI прев'ю.
 */
export type Stage = 'dev' | 'production' | 'preview';

/**
 * Залежності кожного stage: агент ходить лише в сервіси свого stage. Сервіс QR (`qrServiceUrl`) — один публічний
 * деплой для всіх stage (ts-qr-lib `QR_SERVICE_URL`), без стану; прев'ю бере адресу dev.
 */
const STAGE_DEPS: Record<Stage, { webhooxyUrl: string | null; envifyUrl: string | null; webUrl: string | null; qrServiceUrl: string; securityLevel: SecurityLevel }> = {
  dev: {
    webhooxyUrl: 'https://webhooks-proxy-dev.up.railway.app',
    envifyUrl: 'https://envify-manager.vercel.app',
    // TODO(cleanup): after 2027-01-13 dev may point back to Vercel by MACONTROL_WEB_URL
    webUrl: 'http://macontrol-web-dev.localhost:3173',
    qrServiceUrl: QR_SERVICE_URL.dev,
    securityLevel: 'low',
  },
  production: { webhooxyUrl: null, envifyUrl: null, webUrl: null, qrServiceUrl: QR_SERVICE_URL.production, securityLevel: 'high' },
  preview: { webhooxyUrl: null, envifyUrl: null, webUrl: 'http://macontrol-web-preview.localhost:3173', qrServiceUrl: QR_SERVICE_URL.dev, securityLevel: 'low' },
};

function readStage(value: string | undefined): Stage {
  const stage = value ?? 'dev';
  if (stage !== 'dev' && stage !== 'production' && stage !== 'preview') throw new Error(`MACONTROL_STAGE must be dev, production or preview, got ${stage}`);
  return stage;
}

/** Налаштування агента з env, які задає Mac-аппка при запуску підпроцесу. */
export interface AgentConfig {
  stage: Stage;
  /** Webhooxy (relay, вебхуки, дистанційне сполучення) взагалі ввімкнено: `MACONTROL_WEBHOOXY=on`. Без нього — ні сокета, ні пункту меню. */
  webhooxy: boolean;
  /** webhooxy того самого stage; null, поки для stage його немає. */
  webhooxyUrl: string | null;
  /** Envify того самого stage; токен сервісу лежить у ~/.config/awake/envify.env. */
  envifyUrl: string | null;
  /**
   * Web UI на Vercel того самого stage (`MACONTROL_WEB_URL`, за замовчуванням зі `STAGE_DEPS`): його сховище префіксів
   * (`/api/store/*`), CORS, адреса «Vercel» у списку адрес і кнопка mini app у Telegram; null — для stage його немає.
   * TODO(cleanup): discover published web URLs from Upstash (owner, later) — тоді адреса для показу піде звідти.
   */
  webUrl: string | null;
  /** Сервіс картинок QR (`QR_SERVICE_URL`, за замовчуванням зі `STAGE_DEPS`): клієнти отримують готову адресу `<img>`. */
  qrServiceUrl: string;
  /**
   * Мінімальна довжина пароля Web UI і його сховища (owner, 2026-12-18): dev і preview — 4, production — 12.
   * Правило живе лише тут; клієнти отримують його як `minLength` у формі.
   */
  /** Рівень безпеки за замовчуванням для stage; збережений вибір з «Безпеки» його перекриває. */
  securityLevel: SecurityLevel;
  /** Префікс сервера у тому сховищі (`MACONTROL_WEB_STORE_PREFIX`), за замовчуванням `macontrol-<stage>`. */
  webStorePrefix: string;
  port: number;
  /**
   * Порт простого http для локального сполучення через LAN (без сертифіката, тож без попереджень браузера).
   * HTTPS на `port` лишається для Web UI на Vercel: https-сторінка не може звертатися до http-адреси.
   */
  httpPort: number;
  /** Порт для `tailscale serve`, лише на 127.0.0.1: запит сюди — завжди з tailnet. */
  tailnetPort: number;
  /** Https-порт `tailscale serve` для Web UI (Tailscale дозволяє 443, 8443, 10000); 443 лишаємо іншим програмам. */
  tailnetHttpsPort: number;
  token: string;
  dbPath: string;
  webDir: string | null;
  /**
   * Опублікований Web UI поза аппкою (`scripts/publish-web-local.sh`): має перевагу над збіркою з бандла,
   * тож новий веб не потребує перевстановлення аппки. Папки може не бути — тоді лише `webDir`.
   */
  webPublishedDir: string;
  upstashUrl: string | null;
  upstashToken: string | null;
  /** Дозволений origin для CORS, лише для розробки Web UI через next dev. */
  corsOrigin: string | null;
  /** Origins Web UI, які можуть викликати агент напряму з браузера. */
  dashboardOrigins: string[];
  /** Каталог локального CA і сертифікатів агента. */
  tlsDir: string;
  /**
   * Сервер працює сам, без Mac-аппки (`MACONTROL_STANDALONE=1`): stdin не є каналом з аппкою, а до macOS
   * він ходить через воркер. Без прапорця — старий режим: підпроцес аппки.
   */
  standalone: boolean;
  /** Бінарник воркера (`MACONTROL_WORKER`); потрібен лише в режимі standalone. */
  workerPath: string | null;
  /** Unix-сокет для Mac-аппки як клієнта (`MACONTROL_APP_SOCKET`); лише standalone. */
  appSocketPath: string;
  /** Паспорт запущеного сервера (pid, файл збірки) поруч із сокетом. */
  serverInfoPath: string;
  /** Можна керувати `tailscale serve` цього Mac. На preview — ні: другий сервер переналаштував би справжній serve. */
  tailscale: boolean;
  /** Гарячий буфер статистики: `memory` (за замовчуванням) або `redis` (журнал дельт, переживає перезапуск). */
  statsHotBuffer: 'memory' | 'redis';
  /** Redis для журналу статистики (`MACONTROL_STATS_REDIS_URL`); лише коли statsHotBuffer = redis. */
  statsRedisUrl: string;
  /** Префікс ключів статистики в Redis (`MACONTROL_STATS_REDIS_PREFIX`), щоб не зачепити чужі ключі. */
  statsRedisPrefix: string;
}

function readStatsHotBuffer(value: string | undefined): 'memory' | 'redis' {
  const mode = value ?? 'memory';
  if (mode !== 'memory' && mode !== 'redis') throw new Error(`MACONTROL_STATS_HOT_BUFFER must be memory or redis, got ${mode}`);
  return mode;
}

export const AGENT_CONFIG = Symbol('AGENT_CONFIG');

/** Старі назви ключів у agent.env, які досі пише стара аппка. */
const LEGACY_KEYS: Record<string, string> = {
  AWAKE_AGENT_TOKEN: 'MACONTROL_AGENT_TOKEN',
  AWAKE_AGENT_PORT: 'MACONTROL_AGENT_PORT',
};

/**
 * Ключі сервера з `~/.config/awake/agent.env` (`MACONTROL_AGENT_ENV` міняє шлях). Сервер читає їх сам, тож будь-який
 * клієнт, що його запускає (стара аппка, Mac Umbra, скрипт), не носить токен. Значення з process.env мають перевагу.
 */
export function withAgentEnvFile(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const file = env.MACONTROL_AGENT_ENV || join(homedir(), '.config/awake/agent.env');
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return env;
  }
  const fromFile: NodeJS.ProcessEnv = {};
  for (const line of text.split('\n')) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (!match) continue;
    const value = match[2].trim().replace(/^(['"])(.*)\1$/, '$2');
    fromFile[match[1]] = value;
    const modern = LEGACY_KEYS[match[1]];
    if (modern && fromFile[modern] === undefined) fromFile[modern] = value;
  }
  return { ...fromFile, ...Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined && v !== '')) };
}

export function readAgentConfig(rawEnv: NodeJS.ProcessEnv = process.env): AgentConfig {
  const env = withAgentEnvFile(rawEnv);
  const token = env.MACONTROL_AGENT_TOKEN ?? '';
  if (token.length < 16) throw new Error('MACONTROL_AGENT_TOKEN missing or shorter than 16 characters');
  const listedOrigins = (env.MACONTROL_DASHBOARD_ORIGINS ?? '').split(',').map((origin) => origin.trim()).filter(Boolean);
  const stage = readStage(env.MACONTROL_STAGE);
  return {
    stage,
    webhooxy: env.MACONTROL_WEBHOOXY === 'on',
    webhooxyUrl: env.WEBHOOXY_URL || STAGE_DEPS[stage].webhooxyUrl,
    envifyUrl: env.ENVIFY_URL || STAGE_DEPS[stage].envifyUrl,
    webUrl: env.MACONTROL_WEB_URL || STAGE_DEPS[stage].webUrl,
    qrServiceUrl: env.QR_SERVICE_URL || STAGE_DEPS[stage].qrServiceUrl,
    securityLevel: STAGE_DEPS[stage].securityLevel,
    webStorePrefix: env.MACONTROL_WEB_STORE_PREFIX || `macontrol-${stage}`,
    port: Number(env.MACONTROL_AGENT_PORT ?? 47800),
    httpPort: Number(env.MACONTROL_AGENT_HTTP_PORT ?? Number(env.MACONTROL_AGENT_PORT ?? 47800) + 1),
    tailnetPort: Number(env.MACONTROL_AGENT_TAILNET_PORT ?? Number(env.MACONTROL_AGENT_PORT ?? 47800) + 2),
    tailnetHttpsPort: Number(env.MACONTROL_TAILNET_HTTPS_PORT ?? 10000),
    token,
    dbPath: env.MACONTROL_DB ?? join(homedir(), '.config/awake/awake.db'),
    webDir: env.MACONTROL_WEB_DIR || null,
    webPublishedDir: env.MACONTROL_WEB_PUBLISHED_DIR || join(homedir(), 'Library/Application Support/MaControl/web'),
    upstashUrl: env.UPSTASH_REDIS_REST_URL || null,
    upstashToken: env.UPSTASH_REDIS_REST_TOKEN || null,
    corsOrigin: env.MACONTROL_CORS_ORIGIN || null,
    // Web UI на Vercel свого stage (може викликати агент напряму по HTTPS); env лише додає інші адреси.
    dashboardOrigins: listedOrigins.length ? listedOrigins : STAGE_DEPS[stage].webUrl ? [STAGE_DEPS[stage].webUrl] : [],
    tlsDir: env.MACONTROL_TLS_DIR || join(homedir(), '.config/awake/tls'),
    standalone: env.MACONTROL_STANDALONE === '1',
    workerPath: env.MACONTROL_WORKER || null,
    appSocketPath: env.MACONTROL_APP_SOCKET || join(homedir(), 'Library/Application Support/MaControl/server.sock'),
    serverInfoPath: env.MACONTROL_SERVER_INFO || join(homedir(), 'Library/Application Support/MaControl/server.json'),
    tailscale: stage !== 'preview',
    statsHotBuffer: readStatsHotBuffer(env.MACONTROL_STATS_HOT_BUFFER),
    statsRedisUrl: env.MACONTROL_STATS_REDIS_URL || 'redis://127.0.0.1:6379',
    statsRedisPrefix: env.MACONTROL_STATS_REDIS_PREFIX || 'macontrol-agent',
  };
}
