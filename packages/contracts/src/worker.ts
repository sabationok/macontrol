// Протокол сервер ↔ воркер (JSON lines через stdin/stdout воркера).
// Воркер — маленький процес на чистому Swift, єдиний, хто звертається до macOS. Його запускає сервер.
// Напрямок один: сервер просить, воркер виконує і звітує. Рішень воркер не приймає.
import type { PowerSource, ProximityReport, ThermalLevel } from './index';

/** Стан дозволу macOS (TCC) воркера. Запит показується лише за `requestAccess`, тобто з кнопки «Надати…». */
export type PrivacyAccess = 'granted' | 'denied' | 'restricted' | 'notDetermined';

/** Дозволи macOS, які належать воркеру (MaControl Worker). */
export type PrivacyAccessKind = 'location' | 'bluetooth';

export const PRIVACY_ACCESS_KINDS: readonly PrivacyAccessKind[] = ['location', 'bluetooth'];

/** Системна частина стану Mac: те, що воркер читає з macOS. Сесій тут немає, вони належать серверу. */
export interface WorkerState {
  host: string;
  battery: number | null;
  power: PowerSource;
  thermal: ThermalLevel;
  lidClosed: boolean;
  /** Сон вимкнено через `pmset disablesleep` (ким завгодно). */
  sleepBlocked: boolean;
  /** null без дозволу геолокації (його дає власник воркеру, MaControl Worker) або без Wi-Fi. */
  ssid: string | null;
  /** Гучність виходу 0…100; null — пристрій не дає її змінювати. */
  volume: number | null;
  muted: boolean;
  /** Яскравість вбудованого дисплея 0…100; null — його немає. */
  brightness: number | null;
  /** Секунди від останнього руху миші чи натискання клавіші. */
  idleSeconds: number;
  /** Дозволи, видані в системі (правила sudoers): `sleepControl`, `thermalRead`. */
  granted: string[];
  /** Дозволи macOS воркера: геолокація (назва Wi-Fi) і Bluetooth («Поруч»). Немає у воркера 0.1.0. */
  access?: Record<PrivacyAccessKind, PrivacyAccess>;
}

/** Примітиви, які воркер уміє виконати. */
export type WorkerAction =
  | 'lock'
  | 'displayOff'
  | 'volume'
  | 'mute'
  | 'brightness'
  /** `pmset -a disablesleep` через sudo (правило sudoers з install.sh): true — Mac не засинає навіть із закритою кришкою. */
  | 'sleepDisabled'
  /** Присипити Mac зараз. Не діє, поки сон вимкнено. */
  | 'sleepNow'
  /** Запустити скорочення з «Команд» з назвою `name` (`shortcuts run`). Скорочення створює власник; сервер вирішує, коли його запускати. */
  | 'shortcut'
  /** Видати або відкликати системний дозвіл `name`: воркер показує вікно пароля macOS і чекає відповіді власника. */
  | 'permissionGrant'
  | 'permissionRevoke'
  /**
   * Підтвердження власника: системне вікно Touch ID (або пароль Mac, коли Touch ID немає). `name` — чому питаємо,
   * macOS показує це у вікні. ok: false з `error: 'cancelled'` — власник відмовив. Яким діям потрібне, вирішує сервер.
   */
  | 'authenticate'
  /**
   * Сканувати Bluetooth для «Поруч»: `value` true / false, `name` — id вибраного пристрою ('' — не вибрано).
   * Поки ввімкнено, воркер раз на 2 с шле `proximity`. Без дозволу Bluetooth не сканує і запиту не показує.
   */
  | 'bluetoothScan'
  /**
   * Попросити дозвіл macOS `name` (PrivacyAccessKind): поки не визначено — системне вікно, після відмови — розділ
   * «Приватність і безпека». Лише з кнопки «Надати…» в аппці на Mac; сам воркер дозволів не питає.
   */
  | 'requestAccess';

export const WORKER_ACTIONS: readonly WorkerAction[] = ['lock', 'displayOff', 'volume', 'mute', 'brightness', 'sleepDisabled', 'sleepNow', 'shortcut', 'permissionGrant', 'permissionRevoke', 'authenticate', 'bluetoothScan', 'requestAccess'];

export interface WorkerRequest {
  id: string;
  action: WorkerAction;
  /** volume / brightness — 0…100, mute / sleepDisabled / bluetoothScan — boolean. */
  value?: number | boolean;
  /** permissionGrant / permissionRevoke — назва дозволу; authenticate — причина для вікна Touch ID; bluetoothScan — id пристрою; requestAccess — location | bluetooth. */
  name?: string;
}

export interface WorkerResult {
  id: string;
  ok: boolean;
  error?: string;
}

export type ServerToWorkerMessage = { type: 'request'; data: WorkerRequest };

export type WorkerToServerMessage =
  /** Перший рядок після старту. */
  | { type: 'hello'; data: { version: string; pid: number } }
  /** Раз на кілька секунд і одразу після кожної виконаної дії. */
  | { type: 'state'; data: WorkerState }
  | { type: 'result'; data: WorkerResult }
  /** Bluetooth-пристрої поруч, раз на 2 с, поки ввімкнено `bluetoothScan`. Рішення блокувати — за сервером. */
  | { type: 'proximity'; data: ProximityReport };
