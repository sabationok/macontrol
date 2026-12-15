import { NETWORK_COST_LABEL } from '../constants/networks';
import type { TrafficState } from '@macontrol/contracts';
import { TRAFFIC_LIMIT_DISABLED, trafficAppKey } from '../constants/traffic';
import type { TrafficAppLimitEntity } from '../entities/traffic-app-limit.entity';
import type { TrafficNetwork } from '../types/traffic-report.types';
import type { TrafficAppUsage } from '../types/traffic-usage.types';

export interface TrafficLiveInput {
  network: TrafficNetwork;
  economy: boolean;
  /** Ліміт дорогих мереж у МБ або `off`. */
  costlyLimit: number | null;
  /** Лічильник програм присилає звіти. */
  counting: boolean;
  /** Програми дня: з них лише назви (заголовок сторінки програми). */
  apps: TrafficAppUsage[];
  limits: TrafficAppLimitEntity[];
}

/** Id ліміту програми в id вузлів сторінки: `limit-<id>`. */
export function trafficLimitKey(limit: Pick<TrafficAppLimitEntity, 'id'>): string {
  return `limit-${limit.id}`;
}

/**
 * `traffic.live`: сирі прапорці, від яких залежить, що показує сторінка (лічильник присилає звіти, ліміт дорогих мереж
 * заданий).
 */
export function trafficRaw({ counting, costlyLimit }: Pick<TrafficLiveInput, 'counting' | 'costlyLimit'>): TrafficState['live'] {
  return { counting, costlyLimit: (costlyLimit ?? 0) > 0 };
}

/**
 * `traffic.view`: лише системні факти й рядки — мережа зараз і для кожної програми назва та вибраний ліміт (заголовок
 * сторінки й select). Цифри, списки й графіки — не стейт: сторінки просять їх джерелами `traffic.*` (`trafficData`).
 * Мережі (`networks`) додає `trafficNetworksView`.
 */
export function trafficView({ network, economy, apps, limits }: TrafficLiveInput): Omit<TrafficState['view'], 'networks'> {
  const name = network.name ?? 'невідома';
  const limitOf = new Map(limits.map((limit) => [limit.app, String(limit.limitMb)]));
  return {
    network: {
      title: network.cost ? `Мережа: ${name} · вартість ${NETWORK_COST_LABEL[network.cost].toLowerCase()}` : `Мережа: ${name}`,
      variant: network.costly === true ? 'warn' : 'info',
      text:
        network.costly === null
          ? 'Мережу ще не впізнано (воркер не сказав адресу роутера): весь трафік рахується як безкоштовний.'
          : economy
            ? 'Економ-режим увімкнено: ліміти діють.'
            : network.costly
              ? 'Економ-режим вимкнено: трафік лише рахується.'
              : 'Вартість низька чи не вказана: ліміти тут не діють.',
    },
    app: Object.fromEntries(apps.map((app) => [trafficAppKey(app.name), { name: app.name, limit: limitOf.get(app.name) ?? TRAFFIC_LIMIT_DISABLED }])),
  };
}
