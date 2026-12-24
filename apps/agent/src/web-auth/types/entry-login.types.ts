import type { EntryPoint, WebConnectionKey } from '@macontrol/contracts';
import type { ApproveDevicesMode, LoginStrategy, NewDevicesMode } from '../constants/entry-login';

/** Для чого читаємо налаштування: точка входу і, для `web`, з'єднання, яким реально прийшов запит. */
export interface EntryContext {
  entry: EntryPoint;
  connection?: WebConnectionKey | null;
}

/** Дійсні налаштування входу точки (значення за замовчуванням уже підставлені). */
export interface EntryLogin {
  strategy: LoginStrategy;
  /** Хвилини; 0 — не пам'ятати. */
  rememberMinutes: number;
  /** Хвилини; 0 — ніколи. */
  idleMinutes: number;
  newDevices: NewDevicesMode;
  /** Хто з цієї точки дозволяє нові пристрої; для `local` завжди `signed-in`. */
  approveDevices: ApproveDevicesMode;
}
