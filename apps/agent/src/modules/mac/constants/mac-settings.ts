import type { SettingDefinition } from '@macontrol/contracts';
import { SYSTEM_PAGE } from './mac-pages';
import { INTERFACE_SETTINGS_SECTION } from '../../constants/settings-sections';

/** Коли сервер пише замір у статистику: ніколи, поки йде сесія Awake чи таймер Sleeper, або завжди. */
export const METRICS_TRACKING = { disabled: 'disabled', session: 'session', always: 'always' } as const;
export type MetricsTracking = (typeof METRICS_TRACKING)[keyof typeof METRICS_TRACKING];

/** Окремий ключ на кожен замір (owner, 2026-12-07); старий спільний `metricsTracking` розніс міграція 015. */
export const METRIC_KEYS = { cpu: 'metrics.cpu', memory: 'metrics.memory', load: 'metrics.load', thermal: 'metrics.thermal' } as const;
export type MetricKind = keyof typeof METRIC_KEYS;
const METRIC_KEY_SET = new Set<string>(Object.values(METRIC_KEYS));
export const isMetricKey = (key: string) => METRIC_KEY_SET.has(key);

const METRIC_OPTIONS = [
  { value: METRICS_TRACKING.disabled, label: 'Вимкнено' },
  { value: METRICS_TRACKING.session, label: 'Лише під час сесії' },
  { value: METRICS_TRACKING.always, label: 'Завжди' },
];

function metricSetting(kind: MetricKind, label: string, hint: string, symbol: string): SettingDefinition {
  return { type: 'select', key: METRIC_KEYS[kind], label, hint, icon: { symbol, tone: 'orange' }, default: METRICS_TRACKING.session, options: METRIC_OPTIONS };
}

/** Чи клієнти самі підтягують сторінку після події `layout.updated`, чи показують «Сторінка оновилась · Оновити». */
export const AUTO_REFRESH_PAGES_KEY = 'autoRefreshPages';

export const MAC_SETTINGS: SettingDefinition[] = [
  {
    type: 'select',
    key: 'battery.warn',
    label: 'Попередження про заряд',
    icon: { symbol: 'battery.25', tone: 'yellow' },
    page: SYSTEM_PAGE,
    default: 25,
    options: [
      { value: '15', label: '15%' },
      { value: '20', label: '20%' },
      { value: '25', label: '25%' },
      { value: '30', label: '30%' },
    ],
  },
  metricSetting('cpu', 'Заміри процесора', 'Процесор усього Mac і частин MaControl (сервер, воркер, аппка) раз на 10 с, від воркера.', 'cpu.fill'),
  metricSetting('memory', "Заміри пам'яті", "Пам'ять сервера раз на 10 с.", 'memorychip'),
  metricSetting('load', 'Заміри навантаження', 'Середнє навантаження Mac раз на 10 с.', 'gauge.with.dots.needle.67percent'),
  metricSetting('thermal', 'Заміри нагріву', 'Тепловий стан Mac раз на 10 с.', 'thermometer.medium'),
  {
    type: 'switch',
    key: AUTO_REFRESH_PAGES_KEY,
    label: 'Автооновлення UI',
    hint: 'Коли сервер змінив сторінку, аппка і Web UI підтягують її самі. Вимкнено — над сторінкою з’являється «Оновити».',
    icon: { symbol: 'arrow.clockwise', tone: 'accent' },
    // Стосується всіх клієнтів, не Mac: секція «Інтерфейс», ключ лишається `system.autoRefreshPages` (owner, 2026-12-07).
    section: INTERFACE_SETTINGS_SECTION,
    default: true,
  },
];
