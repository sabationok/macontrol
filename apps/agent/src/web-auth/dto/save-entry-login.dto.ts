import type { ApproveDevicesMode, LoginStrategy, NewDevicesMode } from '../constants/entry-login';
import type { EntryContext } from '../types/entry-login.types';

/** Нові значення входу однієї точки (одного з'єднання). Поля, яких немає, не чіпаються. */
export class SaveEntryLoginDto implements EntryContext {
  entry!: EntryContext['entry'];
  connection?: EntryContext['connection'];
  strategy?: LoginStrategy;
  rememberMinutes?: number;
  idleMinutes?: number;
  newDevices?: NewDevicesMode;
  approveDevices?: ApproveDevicesMode;
}
