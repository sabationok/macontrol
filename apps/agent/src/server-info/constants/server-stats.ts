/** Запити до API: value — шлях (`loopback` | `lan` | `tailnet`), status — клас відповіді (`2xx`, `4xx`, `5xx`…). */
export const SERVER_REQUESTS_STAT_NS = 'server.requests';
/** Старти процесу агента: value `start`, status `count`. */
export const SERVER_STARTS_STAT_NS = 'server.starts';
/**
 * Процесор зі звіту воркера (`recordGaugeSample`): `total` — весь Mac, % усіх ядер; `server`, `worker`, `app` — частини
 * MaControl, % одного ядра. Старий `server.cpu` (лише процес сервера) більше не пишемо.
 */
export const MAC_CPU_STAT_NS = 'mac.cpu';
/** Пам'ять процесу в байтах: value `rss` і `heap`. */
export const SERVER_MEMORY_STAT_NS = 'server.memory';
/** Навантаження Mac (load average за 1 хв): value `load`. */
export const SERVER_LOAD_STAT_NS = 'server.load';
/** Нагрів Mac з воркера (ProcessInfo.thermalState): value `level`, 0 норма · 1 теплий · 2 гарячий · 3 критичний. */
export const SERVER_THERMAL_STAT_NS = 'server.thermal';

export const SERVER_INFO_STAT_KINDS = {
  [SERVER_REQUESTS_STAT_NS]: 'counter',
  [SERVER_STARTS_STAT_NS]: 'counter',
  [MAC_CPU_STAT_NS]: 'gauge',
  [SERVER_MEMORY_STAT_NS]: 'gauge',
  [SERVER_LOAD_STAT_NS]: 'gauge',
  [SERVER_THERMAL_STAT_NS]: 'gauge',
} as const;
