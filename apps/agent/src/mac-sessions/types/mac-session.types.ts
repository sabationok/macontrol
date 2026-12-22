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
export interface WorkerSessionsSettings {
  /** Відсоток; `null` — не повертати. */
  awakeBatteryStop: number | null;
  awakeBatteryWarn: number | null;
  /** 'off' | 'serious' | 'critical' для поточного джерела живлення. */
  awakeThermalStop: string;
  awakeDisplayOff: WorkerSessionsDisplayOff;
  /** «Притемнювати на батареї»: лише значення від акумулятора. */
  awakeBatteryDim: boolean;
  /** Для поточного джерела живлення: зміна джерела — новий знімок. */
  awakeLockOnLidClose: boolean;
  /** Для поточного джерела живлення. */
  awakePauseOnLidClose: boolean;
  /** Відсоток; `null` — «Ні». */
  sleeperBattery: number | null;
  sleeperHeat: string;
  sleeperFade: boolean;
}

/** «Гасити екран» для кожного джерела, секунди; `null` — як у системі. */
export interface WorkerSessionsDisplayOff {
  ac: number | null;
  battery: number | null;
}

export interface WorkerSessionsInput {
  rev: number;
  awake: AwakeSession | null;
  sleeper: SleeperSession | null;
  settings: WorkerSessionsSettings;
}

/** Результат повернення сну від Guard. */
export interface SleepRestoreResult {
  ok: boolean;
  error?: string;
}

/** Сповіщення про стан, що може миготіти (живлення, нагрів): таймер затримки і про що вже сказали. */
export interface StateNoticeEntry {
  timer: NodeJS.Timeout | null;
  said: string | null;
}
