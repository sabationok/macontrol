/** Заголовки, яких журнал не пише: авторизація, кукі, `x-*-token` / `x-*-key` / `x-*-proof`. */
const SECRET_HEADER = /^(authorization|proxy-authorization|cookie|set-cookie|x-.*-(token|key|proof|secret|signature))$/i;
/** Поля з назвою пароля, секрету, токена чи ключа (`jwtKey`, `api_key`), підпису, `initData` Telegram. */
const SECRET_FIELD = /(passw|secret|token|proof|cookie|authorization|signature|initdata|apikey|api_key|private_?key|[a-z]Key$)/i;
export const REDACTED = '[redacted]';
const MAX_DEPTH = 24;

/** Копія заголовків без секретних. */
export function redactHeaders(headers: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(headers).map(([name, value]) => [name, SECRET_HEADER.test(name) ? REDACTED : value]));
}

/** Копія значення, де секретні поля замінено на `[redacted]` (на будь-якій глибині). */
export function redactValue(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') {
    return value
      .replace(/(Код )\d{6}(?=: звір з екраном пристрою)/g, '$1[redacted]')
      .replace(/(webui-pairing-(?:request|allow|deny)-)[\w-]{22}/g, '$1[redacted]');
  }
  if (value === null || typeof value !== 'object') return value;
  if (depth > MAX_DEPTH) return '[depth]';
  if (Array.isArray(value)) return value.map((item) => redactValue(item, depth + 1));
  const out: Record<string, unknown> = {};
  const pairingAction = 'name' in value && (value.name === 'approvePairing' || value.name === 'denyPairing');
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if ((key === 'code' && typeof item === 'string' && /^\d{6}$/.test(item)) || (pairingAction && key === 'params')) {
      out[key] = REDACTED;
      continue;
    }
    out[key] = SECRET_FIELD.test(key) && item !== null && typeof item !== 'object' ? REDACTED : redactValue(item, depth + 1);
  }
  return out;
}

/** Маршрути входу й сполучення: їхні тіла не пишуться зовсім (лише роут, статус, час). */
const AUTH_ROUTES = [/^\/api\/auth(\/|$)/, /^\/api\/devices(\/|$)/];
export const isAuthRoute = (path: string): boolean => AUTH_ROUTES.some((route) => route.test(path));
