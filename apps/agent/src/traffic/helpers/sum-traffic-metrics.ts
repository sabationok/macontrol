import type { StatMetrics } from '@macontrol/contracts';
import { TRAFFIC_IN, TRAFFIC_OUT } from '../constants/traffic';
import type { TrafficBytes } from '../types/traffic-usage.types';

/** Байти бакета по напрямах: усі програми разом. */
export function sumTrafficMetrics(metrics: StatMetrics): TrafficBytes {
  let bytesIn = 0;
  let bytesOut = 0;
  for (const statuses of Object.values(metrics)) {
    bytesIn += statuses[TRAFFIC_IN] ?? 0;
    bytesOut += statuses[TRAFFIC_OUT] ?? 0;
  }
  return { in: bytesIn, out: bytesOut };
}
