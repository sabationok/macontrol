import type { CookieOptions, Response } from 'express';
import { RELAY_DEVICE_COOKIE, WEB_SESSION_COOKIE } from '@macontrol/contracts';
import { DEVICE_COOKIE_MAX_AGE_MS } from '../constants/web-auth';

/** Same-origin через `https://<mac>.ts.net`: TLS знімає serve, браузер бачить https, тож Secure працює. */
const BASE: CookieOptions = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' };

export function setDeviceCookie(res: Response, token: string) {
  res.cookie(RELAY_DEVICE_COOKIE, token, { ...BASE, maxAge: DEVICE_COOKIE_MAX_AGE_MS });
}

/** `rememberMinutes` 0 — без maxAge: кука до закриття браузера. Інакше кука живе стільки, а строк бездіяльності веде агент. */
export function setSessionCookie(res: Response, token: string, rememberMinutes = 0) {
  res.cookie(WEB_SESSION_COOKIE, token, rememberMinutes > 0 ? { ...BASE, maxAge: rememberMinutes * 60_000 } : BASE);
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(WEB_SESSION_COOKIE, BASE);
}
