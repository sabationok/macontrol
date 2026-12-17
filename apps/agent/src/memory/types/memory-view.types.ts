import type { MemoryEventEntity } from '../entities/memory-event.entity';
import type { AppTrend } from '../helpers/app-trend';
import type { MemorySample } from './memory-sample.types';

/** Що видно на сторінках «Памʼяті» зараз: останній замір, тренди програм, останнє попередження, події. */
export interface MemoryView {
  sample: MemorySample | null;
  /** Ключ програми → чи росте вона за останні пів години. */
  trends: Record<string, AppTrend>;
  /** ISO останнього надісланого попередження про тиск; null — не було за цей підйом. */
  warnedAt: string | null;
  /** Чи своп росте (за останні пів години). */
  swapTrend: AppTrend;
  events: MemoryEventEntity[];
  /** Останній звіт процесора воркера (Mac разом): `total` — % усіх ядер, `cores` — їх число; null — звіту ще немає. Лише читається, ніхто з нього не пише. */
  cpu: { total: number; cores: number } | null;
}

/** Як «Закрити…» закриває програму: мʼяко й чекати `waitSeconds`, потім примусово, якщо `force`. */
export interface MemoryClosePolicy {
  waitSeconds: number;
  force: boolean;
}

/** Цифри всієї памʼяті для рядка «Система» під списком програм; невідомі — `undefined`. */
export interface MemoryTopTotals {
  wiredBytes?: number;
  compressedBytes?: number;
}
