import type { TrafficSocketSample } from '@macontrol/contracts';
import type { NetworkCostLevel } from '../constants/networks';
export type { TrafficProcessSample, TrafficReport } from '@macontrol/contracts';

/**
 * Поточна мережа: назва і вартість з реєстру мереж (`NetworksService.costOf`). `costly` — платна (середня чи висока):
 * під ліміт і економ-режим. `costly: null` — мережі не знаємо (роутера не видно).
 */
export interface TrafficNetwork {
  name: string | null;
  cost: NetworkCostLevel | null;
  costly: boolean | null;
}

/** Останні накопичені лічильники процесу: база для дельти наступного звіту. */
export interface TrafficProcessCounters {
  name: string;
  in: number;
  out: number;
  sockets: ReadonlyMap<string, TrafficSocketSample>;
}
