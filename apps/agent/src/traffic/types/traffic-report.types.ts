export type { TrafficProcessSample, TrafficReport } from '@macontrol/contracts';

/**
 * Поточна мережа: назва з воркера (`ssid`) і чи вона дорога (macOS `NWPath.isExpensive` — хотспот iPhone, мобільний
 * інтернет — або `isConstrained` — «Режим низького трафіку»). `costly: null` — воркер ще не каже.
 */
export interface TrafficNetwork {
  name: string | null;
  costly: boolean | null;
}

/** Останні накопичені лічильники процесу: база для дельти наступного звіту. */
export interface TrafficProcessCounters {
  name: string;
  in: number;
  out: number;
}
