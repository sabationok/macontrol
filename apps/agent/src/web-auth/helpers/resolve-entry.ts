import type { Request } from 'express';
import { isDirectLoopback, requestPath } from '../../auth/helpers/request-path';
import type { EntryContext } from '../types/entry-login.types';

/**
 * Точка входу запиту: цей Mac (прямий loopback), tailnet або LAN. Loopback через тунель чи проксі (інший Host, заголовки
 * проксі) вважається LAN, як і в `GET /api/devices/path`. `web` сюди не доходить: веб на Vercel приходить крізь relay,
 * його контекст (`WEB_WEBHOOXY_CONTEXT`) задає сам relay.
 */
export function entryOfRequest(req: Request, tailnetPort: number): EntryContext {
  const path = requestPath(req, tailnetPort).type;
  if (path === 'tailnet') return { entry: 'tailnet' };
  if (path === 'loopback' && isDirectLoopback(req, tailnetPort)) return { entry: 'local' };
  return { entry: 'lan' };
}

/** Контекст входу «через webhooxy»: веб на Vercel сьогодні сягає Mac цим з'єднанням (`proxy.webhooxy`). */
export const WEB_WEBHOOXY_CONTEXT: EntryContext = { entry: 'web', connection: 'proxy.webhooxy' };
