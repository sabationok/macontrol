import type { UiOption } from '@macontrol/contracts';

export const TRAFFIC_MODULE = 'traffic';
export const TRAFFIC_PAGE = 'traffic';
export const TRAFFIC_LIMITS_PAGE = 'traffic-limits';
export const TRAFFIC_NETWORKS_PAGE = 'traffic-networks';
/** Сторінка однієї мережі з реєстру (детальна, під «Мережі»). */
export const trafficNetworkPage = (id: number) => `traffic-network-${id}`;

/**
 * Байти програм: value — назва програми, status — напрям (`in` / `out`), seriesKey — мережа (`costly` / `free`).
 * Пише лише `TrafficService.ingest`.
 */
export const TRAFFIC_STAT_NS = 'traffic.apps';
export const TRAFFIC_IN = 'in';
export const TRAFFIC_OUT = 'out';
export const TRAFFIC_COSTLY = 'costly';
export const TRAFFIC_FREE = 'free';

export const KB = 1024;
export const MB = KB * 1024;
export const GB = MB * 1024;

/** Скільки програм показати в «Програми сьогодні». */
export const TRAFFIC_TOP_APPS = 12;

/** Частка ліміту, з якої рядок жовтий, і з якої червоний. */
export const TRAFFIC_WARN_AT = 0.8;
export const TRAFFIC_ALERT_AT = 1;

/** Ліміт на день у МБ; `off` — без ліміту. Спільні для мереж і програм. */
export const TRAFFIC_LIMIT_OFF = 'off';
export const TRAFFIC_LIMIT_OPTIONS: UiOption[] = [
  { value: TRAFFIC_LIMIT_OFF, label: 'Без ліміту' },
  { value: '500', label: '500 МБ / день' },
  { value: '1024', label: '1 ГБ / день' },
  { value: '2048', label: '2 ГБ / день' },
  { value: '5120', label: '5 ГБ / день' },
];
