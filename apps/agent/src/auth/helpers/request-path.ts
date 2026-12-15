import type { Request } from 'express';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/** Яким шляхом прийшов запит. */
export type RequestPath =
  /** Цей Mac (аппка, розробка). */
  | { type: 'loopback' }
  /** `tailscale serve` на окремий порт; `login` — власник пристрою в tailnet, якщо serve його передав. */
  | { type: 'tailnet'; login: string | null }
  /** Інша адреса: LAN. */
  | { type: 'lan' };

/**
 * Tailnet визначає порт, а не заголовок: serve веде на окремий порт, що слухає лише 127.0.0.1. Заголовку
 * `Tailscale-User-Login` вірмо лише там: serve додає його сам і вирізає копії клієнта (для tagged-пристроїв його немає).
 */
export function requestPath(req: Request, tailnetPort: number): RequestPath {
  if (req.socket.localPort === tailnetPort) {
    const login = req.headers['tailscale-user-login'];
    return { type: 'tailnet', login: typeof login === 'string' && login ? login : null };
  }
  return LOOPBACK.has(req.socket.remoteAddress ?? '') ? { type: 'loopback' } : { type: 'lan' };
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
const FORWARD_HEADERS = ['forwarded', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto'];

/**
 * Запит справді від цього Mac, а не тунелю (ngrok, `cloudflared` тощо), який з'єднується з агентом із loopback:
 * сокет loopback, `Host` і `Origin` теж loopback, заголовків проксі немає. Вхід без сполучення дає лише такий запит.
 */
export function isDirectLoopback(req: Request, tailnetPort: number): boolean {
  if (requestPath(req, tailnetPort).type !== 'loopback') return false;
  if (FORWARD_HEADERS.some((name) => req.headers[name] !== undefined)) return false;
  if (!LOOPBACK_HOSTS.has(hostnameOf(req.headers.host))) return false;
  const origin = req.headers.origin;
  return origin === undefined || LOOPBACK_HOSTS.has(hostnameOf(origin));
}

/** Ім'я хоста з `Host` (`127.0.0.1:47801`) чи `Origin` (`http://localhost:3173`); не розібралось — порожній рядок. */
function hostnameOf(value: string | undefined): string {
  if (!value) return '';
  try {
    return new URL(value.includes('://') ? value : `http://${value}`).hostname.toLowerCase();
  } catch {
    return '';
  }
}
