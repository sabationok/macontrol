import { RELAY_LIMIT_KEYS } from '../constants/relay-settings';

/** Частина RelayLimitsDef, яку задають select-и: `limits.viewerSend.queueSize = '20'` → `{ viewerSend: { queueSize: 20 } }`. */
export type RelayLimitsOverride = Record<string, number | Record<string, number>>;

export function buildRelayLimits(read: (key: string) => number | 'default' | null): RelayLimitsOverride {
  const limits: RelayLimitsOverride = {};
  for (const key of RELAY_LIMIT_KEYS) {
    const value = read(key);
    if (typeof value !== 'number') continue;
    const [, field, nested] = key.split('.');
    if (nested) limits[field] = { ...((limits[field] as Record<string, number>) ?? {}), [nested]: value };
    else limits[field] = value;
  }
  return limits;
}
