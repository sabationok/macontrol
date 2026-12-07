import type { SettingDefinition } from '@macontrol/contracts';
import { TRAFFIC_LIMIT_OPTIONS, TRAFFIC_LIMITS_PAGE } from './traffic';

export const TRAFFIC_ECONOMY_KEY = 'economy';
export const TRAFFIC_ECONOMY_WHEN_KEY = 'economyWhen';
export const TRAFFIC_COSTLY_LIMIT_KEY = 'costlyLimit';

export type TrafficEconomyWhen = 'expensive' | 'always' | 'manual';

/** Налаштування «Трафіку»: усі стоять на сторінці «Ліміти» (`page`), тож «Налаштування» їх не дублюють. */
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
    default: '1024',
    options: TRAFFIC_LIMIT_OPTIONS,
    page: TRAFFIC_LIMITS_PAGE,
  },
];
