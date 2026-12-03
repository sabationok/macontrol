import type { GuardThermal, SessionSource } from '@macontrol/contracts';

/** Сесія Awake, яку веде сервер. Дати — ISO. */
export interface AwakeSession {
  startedAt: string;
  until: string;
  /** Як її замовили: 2h, 30m. */
  duration: string;
  source: SessionSource;
  /**
   * `rev` першого знімка охорони з цією сесією: подія воркера з меншим `rev` стосується попередньої сесії.
   * Немає в сесіях, збережених до охорони у воркері.
   */
  guardRev?: number;
}

/** Сесія Sleeper: коли поставили і коли Mac засне. */
export interface SleeperSession {
  startedAt: string;
  sleepAt: string;
  minutes: number;
  source: SessionSource;
  /** Як у AwakeSession. */
  guardRev?: number;
}

/** Налаштування, з яких будується знімок охорони; рядки — як їх зберігає модуль ('off', '10', 'critical'). */
export interface WorkerGuardSettings {
  awakeBatteryStop: string;
  awakeBatteryWarn: string;
  awakeThermalStop: GuardThermal | null;
  /** Секунди; '-1' — як у системі. Окремого значення для батареї немає: обидва ліміти беруться звідси. */
  awakeDisplayOff: string;
  awakeLockOnLidClose: boolean;
  sleeperBattery: string;
  sleeperHeat: string;
}

export interface WorkerGuardInput {
  rev: number;
  awake: AwakeSession | null;
  sleeper: SleeperSession | null;
  settings: WorkerGuardSettings;
}

/** Результат повернення сну: виконав його сервер (`sleepDisabled`) чи воркер сам (подія охорони). */
export interface SleepRestoreResult {
  ok: boolean;
  error?: string;
}
