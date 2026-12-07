/**
 * Звіт лічильника трафіку: накопичені байти кожного процесу від його старту (як у `nettop -P -x -J bytes_in,bytes_out`).
 * Дельти між звітами рахує сервер (`TrafficService.ingest`), тож пропущений звіт нічого не губить.
 * TODO(worker): переїде в `packages/contracts/src/worker.ts`, коли воркер почне його слати (див. `TrafficListener`).
 */
export interface TrafficReport {
  at: string;
  processes: TrafficProcessSample[];
}

export interface TrafficProcessSample {
  pid: number;
  /** Назва для людини: програма (`Google Chrome`), інакше ім'я процесу. Ключ статистики. */
  name: string;
  bytesIn: number;
  bytesOut: number;
}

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
