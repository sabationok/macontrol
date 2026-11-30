// Протокол сервер ↔ помічник (JSON lines через stdin/stdout помічника).
// Помічник — маленький процес на чистому Swift, єдиний, хто звертається до macOS. Його запускає сервер.
// Напрямок один: сервер просить, помічник виконує і звітує. Рішень помічник не приймає.
import type { PowerSource, ProximityReport, ThermalLevel } from './index';

/** Стан дозволу macOS (TCC) помічника. Запит показується лише за `requestAccess`, тобто з кнопки «Надати…». */
export type PrivacyAccess = 'granted' | 'denied' | 'restricted' | 'notDetermined';

/** Дозволи macOS, які належать помічнику (MaControl Helper). */
export type PrivacyAccessKind = 'location' | 'bluetooth';

export const PRIVACY_ACCESS_KINDS: readonly PrivacyAccessKind[] = ['location', 'bluetooth'];

/** Системна частина стану Mac: те, що помічник читає з macOS. Сесій тут немає, вони належать серверу. */
export interface HelperState {
  host: string;
  battery: number | null;
  power: PowerSource;
  thermal: ThermalLevel;
  lidClosed: boolean;
  /** Сон вимкнено через `pmset disablesleep` (ким завгодно). */
  sleepBlocked: boolean;
  /** null без дозволу геолокації (його дає власник помічнику, MaControl Helper) або без Wi-Fi. */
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
  /** Дозволи macOS помічника: геолокація (назва Wi-Fi) і Bluetooth («Поруч»). Немає у помічника 0.1.0. */
  access?: Record<PrivacyAccessKind, PrivacyAccess>;
}

/** Примітиви, які помічник уміє виконати. */
export type HelperAction =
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
  /** Видати або відкликати системний дозвіл `name`: помічник показує вікно пароля macOS і чекає відповіді власника. */
  | 'permissionGrant'
  | 'permissionRevoke'
  /**
   * Підтвердження власника: системне вікно Touch ID (або пароль Mac, коли Touch ID немає). `name` — чому питаємо,
   * macOS показує це у вікні. ok: false з `error: 'cancelled'` — власник відмовив. Яким діям потрібне, вирішує сервер.
   */
  | 'authenticate'
  /**
   * Сканувати Bluetooth для «Поруч»: `value` true / false, `name` — id вибраного пристрою ('' — не вибрано).
   * Поки ввімкнено, помічник раз на 2 с шле `proximity`. Без дозволу Bluetooth не сканує і запиту не показує.
   */
  | 'bluetoothScan'
  /**
   * Попросити дозвіл macOS `name` (PrivacyAccessKind): поки не визначено — системне вікно, після відмови — розділ
   * «Приватність і безпека». Лише з кнопки «Надати…» в аппці на Mac; сам помічник дозволів не питає.
   */
  | 'requestAccess';

export const HELPER_ACTIONS: readonly HelperAction[] = ['lock', 'displayOff', 'volume', 'mute', 'brightness', 'sleepDisabled', 'sleepNow', 'shortcut', 'permissionGrant', 'permissionRevoke', 'authenticate', 'bluetoothScan', 'requestAccess'];

export interface HelperRequest {
  id: string;
  action: HelperAction;
  /** volume / brightness — 0…100, mute / sleepDisabled / bluetoothScan — boolean. */
  value?: number | boolean;
  /** permissionGrant / permissionRevoke — назва дозволу; authenticate — причина для вікна Touch ID; bluetoothScan — id пристрою; requestAccess — location | bluetooth. */
  name?: string;
}

export interface HelperResult {
  id: string;
  ok: boolean;
  error?: string;
}

export type ServerToHelperMessage = { type: 'request'; data: HelperRequest };

export type HelperToServerMessage =
  /** Перший рядок після старту. */
  | { type: 'hello'; data: { version: string; pid: number } }
  /** Раз на кілька секунд і одразу після кожної виконаної дії. */
  | { type: 'state'; data: HelperState }
  | { type: 'result'; data: HelperResult }
  /** Bluetooth-пристрої поруч, раз на 2 с, поки ввімкнено `bluetoothScan`. Рішення блокувати — за сервером. */
  | { type: 'proximity'; data: ProximityReport };
