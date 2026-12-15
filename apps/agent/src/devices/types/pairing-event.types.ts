import type { DevicePairingMode } from '@macontrol/contracts';

/**
 * Що сталося з пристроєм на шляху `via`: запит на сполучення, відповідь Mac, або вже сполучений пристрій
 * знову з'явився після перерви (`connected`, «вхід»). Модулі шляхів (Tailscale, Webhooxy) шлють з цього сповіщення.
 */
export type PairingEvent = {
  via: DevicePairingMode;
  userAgent: string | null;
} & (
  | { type: 'requested' | 'connected' }
  | { type: 'approved' | 'denied'; requestId: string }
);
