import type { SettingDefinition } from '@macontrol/contracts';
import { UNTIL_OPTIONS } from '../../constants/until-options';
import { SLEEP_TIMER_OPTIONS } from './sleep-timer-options';
import { statsPeriodSetting } from '../../../stats';
import { SLEEP_TRACKING_PAGE } from './sleep-pages';

/** Як у сесії Awake: вкладка «Період» (через скільки) або «Час» (о котрій). */
export const SLEEP_SETTINGS: SettingDefinition[] = [
  statsPeriodSetting(SLEEP_TRACKING_PAGE),
  {
    type: 'select',
    key: 'minutes',
    label: 'Тривалість',
    default: '30',
    page: 'sleep-timer',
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
  // Без поля page: обидва на «Налаштуваннях» у секції Sleeper.
  {
    type: 'select',
    key: 'sleepOnBattery',
    label: 'Приспати раніше при заряді',
    hint: 'Коли йде таймер і Mac на батареї',
    icon: { symbol: 'battery.25', tone: 'orange' },
    default: '10',
    options: [
      { value: 'off', label: 'Ні' },
      { value: '5', label: '5%' },
      { value: '10', label: '10%' },
      { value: '15', label: '15%' },
      { value: '20', label: '20%' },
    ],
  },
  {
    type: 'select',
    key: 'sleepOnHeat',
    label: 'Приспати раніше при перегріві',
    hint: 'Коли йде таймер',
    icon: { symbol: 'thermometer.high', tone: 'red' },
    default: 'critical',
    options: [
      { value: 'off', label: 'Ні' },
      { value: 'serious', label: 'Сильному' },
      { value: 'critical', label: 'Критичному' },
    ],
  },
];
