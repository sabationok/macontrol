import type { SettingDefinition } from '@macontrol/contracts';
import { MEMORY_SETTINGS_PAGE } from './memory';

/** Ключі налаштувань «Памʼяті» (`memory.<key>`). */
export const MEMORY_SETTING = {
  alertLevel: 'alertLevel',
  bigApp: 'bigApp',
  swapAlert: 'swapAlert',
  repeat: 'repeat',
  /** «Закрити…»: скільки чекати мʼякого закриття (с) і чи закривати потім примусово. */
  closeWait: 'close.wait',
  closeForce: 'close.force',
} as const;

/** «Ні» в будь-якому з порогів: не попереджати. */
export const MEMORY_OFF = 'off';

/**
 * Коли Памʼять вважає, що є привід попередити. Автоматично нічого не закривається. Які з цих попереджень отримувати,
 * обирає кожен месенджер у своїх «Сповіщеннях» (вкладка «Памʼять»).
 */
export const MEMORY_SETTINGS: SettingDefinition[] = [
  {
    type: 'select',
    key: MEMORY_SETTING.alertLevel,
    label: 'З якого рівня',
    page: MEMORY_SETTINGS_PAGE,
    default: 'yellow',
    options: [
      { value: 'yellow', label: 'Жовтий' },
      { value: 'red', label: 'Червоний' },
      { value: MEMORY_OFF, label: 'Ні' },
    ],
  },
  {
    type: 'select',
    key: MEMORY_SETTING.bigApp,
    label: 'Програма більша за',
    page: MEMORY_SETTINGS_PAGE,
    default: '8',
    options: [
      { value: '4', label: '4 ГБ' },
      { value: '8', label: '8 ГБ' },
      { value: '16', label: '16 ГБ' },
      { value: MEMORY_OFF, label: 'Ні' },
    ],
  },
  {
    type: 'select',
    key: MEMORY_SETTING.swapAlert,
    label: 'Своп заповнений на',
    page: MEMORY_SETTINGS_PAGE,
    default: '85',
    options: [
      { value: '70', label: '70%' },
      { value: '85', label: '85%' },
      { value: MEMORY_OFF, label: 'Ні' },
    ],
  },
  {
    type: 'select',
    key: MEMORY_SETTING.repeat,
    label: 'Повторювати не частіше',
    page: MEMORY_SETTINGS_PAGE,
    default: '30',
    options: [
      { value: '10', label: '10 хв' },
      { value: '30', label: '30 хв' },
      { value: '60', label: '1 год' },
    ],
  },
  {
    type: 'select',
    key: MEMORY_SETTING.closeWait,
    label: 'Чекати',
    page: MEMORY_SETTINGS_PAGE,
    default: '5',
    options: [
      { value: '3', label: '3 с' },
      { value: '5', label: '5 с' },
      { value: '10', label: '10 с' },
      { value: '30', label: '30 с' },
    ],
  },
  {
    type: 'switch',
    key: MEMORY_SETTING.closeForce,
    label: 'Потім примусово',
    page: MEMORY_SETTINGS_PAGE,
    default: true,
  },
];
