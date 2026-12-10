import type { UiCompare } from '@macontrol/contracts';
import { formatTrafficBytes } from './format-traffic-bytes';

/** Порівняння з учора для рядка підсумку; `goodWhen` — для трафіку дорогої мережі менше краще. */
export function trafficCompare(today: number, yesterday: number, goodWhen?: UiCompare['goodWhen']): UiCompare {
  const compare: UiCompare = {
    previous: formatTrafficBytes(yesterday),
    deltaPct: yesterday > 0 ? Math.round(((today - yesterday) / yesterday) * 100) : null,
  };
  if (goodWhen) compare.goodWhen = goodWhen;
  return compare;
}
