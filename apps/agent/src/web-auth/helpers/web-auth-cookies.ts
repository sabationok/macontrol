import type { CookieOptions, Response } from 'express';
import { RELAY_DEVICE_COOKIE, WEB_SESSION_COOKIE } from '@macontrol/contracts';
import { DEVICE_COOKIE_MAX_AGE_MS } from '../constants/web-auth';

/** Same-origin через `https://<mac>.ts.net`: TLS знімає serve, браузер бачить https, тож Secure працює. */
const BASE: CookieOptions = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' };

export function setDeviceCookie(res: Response, token: string) {
  res.cookie(RELAY_DEVICE_COOKIE, token, { ...BASE, maxAge: DEVICE_COOKIE_MAX_AGE_MS });
}

/** Куки без Secure: цей Mac і LAN ходять по простому http, тож Secure-кука там не встановилась би; зате Strict. */
const PLAIN: CookieOptions = { httpOnly: true, secure: false, sameSite: 'strict', path: '/' };

export interface SessionCookieOptions {
  /** 0 — без maxAge: кука до закриття браузера. Інакше кука живе стільки, а строк бездіяльності веде агент. */
  rememberMinutes?: number;
  /** Запит не з tailnet (цей Mac або LAN): простий http. */
  plain?: boolean;
}

export function setSessionCookie(res: Response, token: string, options: SessionCookieOptions = {}) {
  const base = options.plain ? PLAIN : BASE;
  const rememberMinutes = options.rememberMinutes ?? 0;
  res.cookie(WEB_SESSION_COOKIE, token, rememberMinutes > 0 ? { ...base, maxAge: rememberMinutes * 60_000 } : base);
}

export function clearSessionCookie(res: Response, plain = false) {
  res.clearCookie(WEB_SESSION_COOKIE, plain ? PLAIN : BASE);
}
