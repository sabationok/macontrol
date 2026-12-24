import type { EntryPoint } from '@macontrol/contracts';

export const LOGIN_STRATEGIES = ['none', 'password'] as const;
export type LoginStrategy = (typeof LOGIN_STRATEGIES)[number];
export const NEW_DEVICES_MODES = ['off', 'code'] as const;
export type NewDevicesMode = (typeof NEW_DEVICES_MODES)[number];
/**
 * Хто з цієї точки може дозволити новий пристрій («Це ви?»): ніхто (лише Mac-аппка), пристрої з «Керуванням» або кожен,
 * хто увійшов. Браузер на цьому Mac може завжди, для нього налаштування немає.
 */
export const APPROVE_DEVICES_MODES = ['off', 'control', 'signed-in'] as const;
export type ApproveDevicesMode = (typeof APPROVE_DEVICES_MODES)[number];
export const APPROVE_DEVICES_DEFAULT: ApproveDevicesMode = 'control';

/** Модуль, під яким лежать налаштування входу точок (`settings.module`). */
export const ENTRY_LOGIN_MODULE = 'webui';
/** Ключі налаштувань; кожен варіант (точка, а для `web` ще й з'єднання) — окреме збережене значення `<key>.<variant>`. */
export const LOGIN_STRATEGY_KEY = 'login.strategy';
export const LOGIN_REMEMBER_KEY = 'login.remember';
export const LOGIN_IDLE_KEY = 'login.idle';
export const DEVICES_NEW_KEY = 'devices.new';
export const DEVICES_APPROVE_KEY = 'devices.approve';

/** Пам'ятати вхід: хвилини; 0 — не пам'ятати (кука сесії). Від 1 години до 90 днів. */
export const REMEMBER_MIN_MINUTES = 60;
export const REMEMBER_MAX_MINUTES = 90 * 24 * 60;
export const REMEMBER_DEFAULT_MINUTES = 7 * 24 * 60;
/** Вихід при бездіяльності: хвилини; 0 — ніколи. Від 1 хв до 24 год. */
export const IDLE_MIN_MINUTES = 1;
export const IDLE_MAX_MINUTES = 24 * 60;
export const IDLE_DEFAULT_MINUTES = 15;

export const DEFAULT_STRATEGY: Record<EntryPoint, LoginStrategy> = { local: 'password', lan: 'password', tailnet: 'password', web: 'password' };

/** Ключі налаштувань входу точки. */
export type EntryLoginKey = typeof LOGIN_STRATEGY_KEY | typeof LOGIN_REMEMBER_KEY | typeof LOGIN_IDLE_KEY | typeof DEVICES_NEW_KEY | typeof DEVICES_APPROVE_KEY;
