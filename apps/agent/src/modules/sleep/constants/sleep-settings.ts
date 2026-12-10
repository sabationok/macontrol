import type { SettingDefinition } from '@macontrol/contracts';
import { UNTIL_OPTIONS } from '../../constants/until-options';
import { SLEEP_TIMER_OPTIONS } from './sleep-timer-options';
import { statsPeriodSetting } from '../../../stats';
import { SLEEP_SETTINGS_PAGE, SLEEP_TRACKING_PAGE } from './sleep-pages';

/** Як у сесії Awake: вкладка «Період» (через скільки) або «Час» (о котрій). */
export const SLEEP_SETTINGS: SettingDefinition[] = [
  statsPeriodSetting(SLEEP_TRACKING_PAGE),
  {
    type: 'select',
    key: 'minutes',
    label: 'Тривалість',
    icon: { symbol: 'timer', tone: 'indigo' },
    default: '30',
    page: SLEEP_SETTINGS_PAGE,
    power: 'both',
    options: SLEEP_TIMER_OPTIONS,
  },
  {
    type: 'select',
    key: 'mode',
    label: 'Як задати таймер',
    default: 'period',
    page: 'sleep-timer',
    options: [
      { value: 'period', label: 'Період' },
      { value: 'time', label: 'Час' },
    ],
  },
  {
    type: 'select',
    key: 'until',
    label: 'Заснути о',
    default: '01:00',
    page: 'sleep-timer',
    options: UNTIL_OPTIONS,
  },
  // Стишує сервер (примітив volume воркера) і повертає гучність, коли таймер скінчився, скасований чи на паузі.
  {
    type: 'switch',
    key: 'fadeSound',
    label: 'Стишувати звук наприкінці',
    hint: 'Останні 5 хв',
    icon: { symbol: 'speaker.wave.1.fill', tone: 'indigo' },
    page: SLEEP_SETTINGS_PAGE,
    power: 'both',
    default: true,
  },
  // Переїхали з системних «Налаштувань» у вкладку «Налаштування» Sleeper (owner, 2026-12-04).
  {
    type: 'select',
    key: 'sleepOnBattery',
    label: 'Приспати раніше при заряді',
    hint: 'Коли йде таймер і Mac на батареї',
    icon: { symbol: 'battery.25', tone: 'orange' },
    page: SLEEP_SETTINGS_PAGE,
    power: 'battery',
    default: '10',
    options: [
      { value: 'off', label: 'Ні' },
      { value: '5', label: '5%' },
      { value: '10', label: '10%' },
      { value: '15', label: '15%' },
      { value: '20', label: '20%' },
      { value: '25', label: '25%' },
      { value: '30', label: '30%' },
      { value: '40', label: '40%' },
    ],
  },
  {
    type: 'select',
    key: 'sleepOnHeat',
    label: 'Приспати раніше при перегріві',
    hint: 'Коли йде таймер',
    icon: { symbol: 'thermometer.high', tone: 'red' },
    page: SLEEP_SETTINGS_PAGE,
    power: 'both',
    default: 'critical',
    options: [
      { value: 'off', label: 'Ні' },
      { value: 'serious', label: 'Сильному' },
      { value: 'critical', label: 'Критичному' },
    ],
  },
];
