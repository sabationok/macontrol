import type { AppResponse } from '@macontrol/contracts';
import {
  ENCRYPTION_CONFIG_PATH,
  PROTECTION_ERROR_CODES,
  SIGN_HEADERS,
  deviceBodyKeyFromDevice,
  newNonce,
  routeMode,
  sealBody,
  signRequest,
  type ProtectionConfig,
} from '@macontrol/channel';
import type { AgentError } from '@/live/pairing/agent-api';
import { deviceKeys } from './device-keys';

export const SERVER_KEY_MISMATCH = 'SERVER_KEY_MISMATCH';

const RELOAD_CODES = new Set<string>(Object.values(PROTECTION_ERROR_CODES));

let config: Promise<ProtectionConfig | null> | null = null;
const keyCache = new Map<string, Uint8Array>();

/** Забути конфіг і ключі: після нового сполучення чи відкликання. */
export function resetProtection(): void {
  config = null;
  keyCache.clear();
}

// TODO(cleanup): before the first `encrypt` route — the config comes unsigned, so a LAN attacker can downgrade
// `encrypt` to `sign`. The server signs it with its key; a paired browser sends nothing until it verifies
// (docs/lan-channel-spec.md § «Відкриті кроки»).
function loadConfig(): Promise<ProtectionConfig | null> {
  if (!config) {
    const pending = fetch(ENCRYPTION_CONFIG_PATH, { credentials: 'same-origin', cache: 'no-store' })
      .then(async (res) => ((await res.json().catch(() => null)) as AppResponse<ProtectionConfig | null> | null))
      .then((body) => (body?.ok ? (body.data ?? null) : null));
    config = pending;
    pending.catch(() => {
      if (config === pending) config = null;
    });
  }
  return config;
}

function mismatch(): AgentError {
  return Object.assign(new Error('Сервер не той, з яким сполучено'), { code: SERVER_KEY_MISMATCH, status: 495 }) as AgentError;
}

function bodyKey(device: { deviceId: number; privateKey: string }, serverKey: string): Uint8Array {
  const id = `${device.deviceId}|${serverKey}`;
  let key = keyCache.get(id);
  if (!key) {
    key = deviceBodyKeyFromDevice(device.privateKey, serverKey, device.deviceId);
    keyCache.set(id, key);
  }
  return key;
}

async function send(path: string, init: RequestInit, cfg: ProtectionConfig | null): Promise<Response> {
  const device = deviceKeys.device();
  const savedKey = deviceKeys.serverKey();
  const base: RequestInit = { ...init, credentials: 'same-origin' };
  if (!cfg || !device || !savedKey) return fetch(path, base);
  if (cfg.serverKey !== savedKey) throw mismatch();
  const method = (init.method ?? 'GET').toUpperCase();
  const mode = routeMode(cfg, method, path);
  if (mode === 'plain') return fetch(path, base);
  if (init.body !== undefined && init.body !== null && typeof init.body !== 'string') throw new TypeError('Protected body must be a JSON string');
  const key = bodyKey(device, cfg.serverKey);
  const time = Date.now();
  if (mode === 'encrypt') {
    const sealed = sealBody(key, { method, path, deviceId: device.deviceId, time, plain: (init.body as string | undefined) || 'null' });
    return fetch(path, { ...base, body: JSON.stringify(sealed) });
  }
  const body = (init.body as string | null | undefined) ?? undefined;
  const nonce = newNonce();
  const headers = new Headers(init.headers);
  headers.set(SIGN_HEADERS.device, String(device.deviceId));
  headers.set(SIGN_HEADERS.time, String(time));
  headers.set(SIGN_HEADERS.nonce, nonce);
  headers.set(SIGN_HEADERS.sig, signRequest(key, { method, path, deviceId: device.deviceId, time, nonce, body }));
  return fetch(path, { ...base, headers });
}

/**
 * Запит до API агента з LAN за конфігом сервера (`GET /api/encryption`, `docs/lan-channel-spec.md`): `plain` як є,
 * `sign` з підписом пристрою, `encrypt` з шифрованим тілом. Без конфігу (`null`) чи без сполученого пристрою — звичайний
 * `fetch`. Сервер просить підпис чи шифр, а конфіг застарів — перечитуємо його і повторюємо запит один раз.
 */
export async function protectedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const res = await send(path, init, await loadConfig());
  if (res.status !== 403) return res;
  const code = ((await res.clone().json().catch(() => null)) as AppResponse<unknown> | null)?.error?.code;
  if (!code || !RELOAD_CODES.has(code)) return res;
  resetProtection();
  return send(path, init, await loadConfig());
}
