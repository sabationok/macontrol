import type { Request } from 'express';

/**
 * Хто прийшов. Роут дивиться лише на це, а не на канал:
 * - `agent` — Mac-аппка, розробка (головний токен агента);
 * - `web` — сполучений пристрій з живою вебсесією (Tailscale: кукі `mc_device` + `mc_session`; LAN: підписаний
 *   канал + `x-mc-session` у кадрі);
 * - `web-device` — сполучений пристрій без сесії: пускає тільки на вхід підписом.
 */
export type Principal =
  | { kind: 'agent' }
  | { kind: 'web'; deviceId: number; sessionId: string }
  | { kind: 'web-device'; deviceId: number };

export type PrincipalKind = Principal['kind'];

/** Канал, яким прийшов запит; кожен має свою стратегію guard-а. */
export type AuthStrategyId = 'local' | 'tailscale';

/** Що guard поклав у запит. */
export interface AuthContext {
  strategy: AuthStrategyId;
  principal: Principal | null;
}

export type AuthedRequest = Request & { auth?: AuthContext };
