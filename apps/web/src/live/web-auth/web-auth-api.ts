import type { AccessPathInfo, DeviceLocalLogin, WebLoginBody, WebSessionInfo } from '@macontrol/contracts';
import { callAgent } from '@/live/pairing/agent-api';

/** Вхід у Web UI через API агента на тому ж сайті: сесію і кукі веде агент. */
export const webAuthApi = {
  session: () => callAgent<WebSessionInfo>('/api/auth/session', null),
  touch: () => callAgent<WebSessionInfo>('/api/auth/touch', null, { method: 'POST', body: '{}' }),
  login: (body: WebLoginBody) => callAgent<WebSessionInfo>('/api/auth/login', null, { method: 'POST', body: JSON.stringify(body) }),
  logout: () => callAgent<null>('/api/auth/logout', null, { method: 'POST', body: '{}' }),
};

/** Web UI відкрито через `tailscale serve`: там вхід кукі й паролем, у LAN — токен пристрою. */
export function isTailnetHost(): boolean {
  return typeof location !== 'undefined' && location.hostname.endsWith('.ts.net');
}

/** Вхід без Tailscale: який шлях бачить агент і вхід паролем з браузера на цьому Mac (токен пристрою замість кукі). */
export const accessApi = {
  path: () => callAgent<AccessPathInfo>('/api/devices/path', null),
  localLogin: (password: string) => callAgent<DeviceLocalLogin>('/api/devices/local-login', null, { method: 'POST', body: JSON.stringify({ password }) }),
};
