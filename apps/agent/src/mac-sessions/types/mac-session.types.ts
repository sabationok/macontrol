import type { SessionSource, SettingValue } from '@macontrol/contracts';

/** Перевизначення налаштувань для однієї сесії: ключ значення (`<key>Battery` — від акумулятора) → значення. */
export type SessionOverrides = Record<string, SettingValue>;

/**
 * Спільне для сесій Awake і Sleeper: перевизначення і пауза. Пауза знімає вплив сесії на Mac, але зберігає залишок
 * часу й налаштування; на паузі кінець сесії (`until` / `sleepAt`) не діє, діє `remainingSeconds`.
 */
export interface SessionCommon {
  /** Немає в сесіях, збережених до перевизначень. */
  overrides?: SessionOverrides;
  /** ISO; null чи немає — сесія йде. */
  pausedAt?: string | null;
  /** Лише на паузі: скільки секунд лишилось. */
  remainingSeconds?: number | null;
}

/** Сесія Awake, яку веде сервер. Дати — ISO. */
export interface AwakeSession extends SessionCommon {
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
export interface SleeperSession extends SessionCommon {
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
  /** 'off' | 'serious' | 'critical' для поточного джерела живлення. */
  awakeThermalStop: string;
  awakeDisplayOff: WorkerGuardDisplayOff;
  /** «Притемнювати на батареї»: лише значення від акумулятора. */
  awakeBatteryDim: boolean;
  /** Для поточного джерела живлення: зміна джерела — новий знімок. */
  awakeLockOnLidClose: boolean;
  sleeperBattery: string;
  sleeperHeat: string;
}

/** «Гасити екран» для кожного джерела, секунди рядком; '-1' — як у системі. */
export interface WorkerGuardDisplayOff {
  ac: string;
  battery: string;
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
