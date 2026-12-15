import type { AccessPathInfo, DeviceLocalLogin, WebLoginBody, WebSessionInfo, WebSignChallenge } from '@macontrol/contracts';
import { callAgent } from '@/live/pairing/agent-api';

/** Вхід у Web UI через API агента: сесію веде агент (Tailscale — кукі, LAN — у шифрованому каналі). */
export const webAuthApi = {
  session: () => callAgent<WebSessionInfo>('/api/auth/session'),
  touch: () => callAgent<WebSessionInfo>('/api/auth/touch', { method: 'POST', body: '{}' }),
  /** Крок 1 входу підписом: challenge для цього пристрою. */
  challenge: () => callAgent<WebSignChallenge>('/api/auth/challenge', { method: 'POST', body: '{}' }),
  /** Крок 2: підпис challenge; пароль лишається в браузері. */
  login: (body: WebLoginBody) => callAgent<WebSessionInfo>('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => callAgent<null>('/api/auth/logout', { method: 'POST', body: '{}' }),
};

/** Вхід без Tailscale: який шлях бачить агент і вхід паролем з браузера на цьому Mac (агент ставить кукі сесії). */
export const accessApi = {
  path: () => callAgent<AccessPathInfo>('/api/devices/path'),
  localLogin: (password: string) => callAgent<DeviceLocalLogin>('/api/devices/local-login', { method: 'POST', body: JSON.stringify({ password }) }),
};
