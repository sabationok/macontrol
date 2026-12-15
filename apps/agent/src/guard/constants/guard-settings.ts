import type { SettingDefinition } from '@macontrol/contracts';

/** Налаштування Guard, які хост читає окремо від реєстру сторінок. `guard.timeout` — у хвилинах. */
export const GUARD_MODULE = 'guard';

export const GUARD_SETTINGS = {
  timeout: { default: 10, min: 5, max: 60 },
  /** Таймаут окремої зміни, хв: не менше за двохвилинний запас над пінгом (раз на 60 с). */
  changeTimeout: { min: 2, max: 60 },
} as const;

/** Власні налаштування Guard (не Awake): сторінки і рядка поки немає, тож `page` вказує на сторінку, якої не існує. */
export const GUARD_SETTING_DEFINITIONS: SettingDefinition[] = [
  {
    type: 'select',
    key: 'timeout',
    label: 'Таймаут Guard',
    hint: 'Скільки хвилин Guard тримає зміни без звістки від сервера, перш ніж повернути значення за замовчуванням.',
    icon: { symbol: 'timer', tone: 'orange' },
    page: GUARD_MODULE,
    default: GUARD_SETTINGS.timeout.default,
    options: [5, 10, 15, 20, 30, 45, 60].map((minutes) => ({ value: String(minutes), label: `${minutes} хв` })),
  },
];

export function guardTimeout(value: unknown): number | undefined {
  const { min, max } = GUARD_SETTINGS.timeout;
  const minutes = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof minutes === 'number' && Number.isSafeInteger(minutes) && minutes >= min && minutes <= max ? minutes : undefined;
}

export function changeTimeout(value: unknown): number | undefined {
  const { min, max } = GUARD_SETTINGS.changeTimeout;
  const minutes = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof minutes === 'number' && Number.isSafeInteger(minutes) && minutes >= min && minutes <= max ? minutes : undefined;
}
