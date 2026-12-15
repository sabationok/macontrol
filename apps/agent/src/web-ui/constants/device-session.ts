import type { DeviceSessionKey } from '../../devices/types/device-session.types';

/**
 * Варіанти «Сесії» пристрою: лише ці значення (хвилини) приймає `setDeviceSession`. Усі лежать у межах налаштувань
 * входу точки (`IDLE_*` / `REMEMBER_*`), тож перевизначення не виходить за те, що точка дозволяє.
 * `minutes: 0` для бездіяльності — без ліміту, для «Пам'ятати вхід» — кука до закриття браузера.
 */
export const DEVICE_IDLE_OPTIONS: readonly { minutes: number; label: string }[] = [
  { minutes: 0, label: 'ніколи' },
  { minutes: 1, label: '1 хв' },
  { minutes: 5, label: '5 хв' },
  { minutes: 15, label: '15 хв' },
  { minutes: 30, label: '30 хв' },
  { minutes: 60, label: '1 год' },
  { minutes: 240, label: '4 год' },
  { minutes: 1440, label: '24 год' },
];

export const DEVICE_REMEMBER_OPTIONS: readonly { minutes: number; label: string }[] = [
  { minutes: 0, label: 'не пам’ятати' },
  { minutes: 60, label: '1 год' },
  { minutes: 360, label: '6 год' },
  { minutes: 1440, label: '1 день' },
  { minutes: 10080, label: '7 днів' },
  { minutes: 43200, label: '30 днів' },
  { minutes: 129600, label: '90 днів' },
];

export const DEVICE_SESSION_OPTIONS: Record<DeviceSessionKey, readonly { minutes: number; label: string }[]> = {
  idleMinutes: DEVICE_IDLE_OPTIONS,
  rememberMinutes: DEVICE_REMEMBER_OPTIONS,
};

/** Назва варіанта за хвилинами; немає в списку — порожньо (значення точки могло бути своїм). */
export function deviceSessionLabel(key: DeviceSessionKey, minutes: number): string {
  return DEVICE_SESSION_OPTIONS[key].find((option) => option.minutes === minutes)?.label ?? `${minutes} хв`;
}
