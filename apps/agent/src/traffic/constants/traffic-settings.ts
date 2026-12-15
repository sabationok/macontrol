import type { SettingDefinition } from '@macontrol/contracts';
import { TRAFFIC_LIMIT_DISABLED, TRAFFIC_LIMIT_OPTIONS, TRAFFIC_LIMITS_PAGE, TRAFFIC_PAGE } from './traffic';

export const TRAFFIC_ECONOMY_KEY = 'economy';
export const TRAFFIC_ECONOMY_WHEN_KEY = 'economy.when';
export const TRAFFIC_COSTLY_LIMIT_KEY = 'costly.limit';
/** Фільтр «Програми сьогодні» (рахує сервер): скільки програм і від якого обсягу (МБ). */
export const TRAFFIC_APPS_COUNT_KEY = 'apps.count';
export const TRAFFIC_APPS_MIN_KEY = 'apps.min';
/** «Усі» в `apps.count`. */
export const TRAFFIC_APPS_ALL = 'all';
/** «Без ліміту» в `costly.limit`. */
export const TRAFFIC_COSTLY_UNLIMITED = 'unlimited';

export type TrafficEconomyWhen = 'expensive' | 'always' | 'manual';

/** Налаштування «Трафіку»: стоять на своїх сторінках (`page`: «Ліміти», фільтр списку — «Огляд»), тож «Налаштування» їх не дублюють. */
export const TRAFFIC_SETTINGS: SettingDefinition[] = [
  {
    type: 'switch',
    key: TRAFFIC_ECONOMY_KEY,
    label: 'Економ-режим',
    icon: { symbol: 'leaf.fill', tone: 'green' },
    default: true,
    page: TRAFFIC_LIMITS_PAGE,
  },
  {
    type: 'select',
    key: TRAFFIC_ECONOMY_WHEN_KEY,
    label: 'Вмикати',
    default: 'expensive',
    options: [
      { value: 'expensive', label: 'На дорогих мережах' },
      { value: 'always', label: 'Завжди' },
      { value: 'manual', label: 'Лише вручну' },
    ],
    page: TRAFFIC_LIMITS_PAGE,
  },
  {
    type: 'select',
    key: TRAFFIC_COSTLY_LIMIT_KEY,
    label: 'Ліміт на день',
    icon: { symbol: 'personalhotspot', tone: 'orange' },
    default: 1024,
    // Числове налаштування: «Без ліміту» — `unlimited`; у словнику лімітів програм те саме слово — `disabled`.
    options: TRAFFIC_LIMIT_OPTIONS.map((option) => (option.value === TRAFFIC_LIMIT_DISABLED ? { ...option, value: TRAFFIC_COSTLY_UNLIMITED } : option)),
    page: TRAFFIC_LIMITS_PAGE,
  },
  {
    type: 'select',
    key: TRAFFIC_APPS_COUNT_KEY,
    label: 'Показати',
    default: TRAFFIC_APPS_ALL,
    options: [
      { value: '10', label: '10' },
      { value: '20', label: '20' },
      { value: TRAFFIC_APPS_ALL, label: 'Усі' },
    ],
    page: TRAFFIC_PAGE,
  },
  {
    type: 'select',
    key: TRAFFIC_APPS_MIN_KEY,
    label: 'Від',
    default: 0,
    options: [
      { value: '0', label: 'Будь-якого обсягу' },
      { value: '1', label: '1 МБ' },
      { value: '10', label: '10 МБ' },
      { value: '100', label: '100 МБ' },
    ],
    page: TRAFFIC_PAGE,
  },
];
