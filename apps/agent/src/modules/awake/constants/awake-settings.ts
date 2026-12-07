import type { SettingDefinition, UiOption } from '@macontrol/contracts';
import { UNTIL_OPTIONS } from '../../constants/until-options';
import { statsPeriodSetting } from '../../../stats';
import { AWAKE_SETTINGS_PAGE, AWAKE_TRACKING_PAGE } from './awake-pages';

export const DURATION_OPTIONS: UiOption[] = [
  { value: '30m', label: '30 хв' },
  { value: '1h', label: '1 год' },
  { value: '2h', label: '2 год' },
  { value: '4h', label: '4 год' },
  { value: '8h', label: '8 год' },
];

export const AWAKE_SETTINGS: SettingDefinition[] = [
  statsPeriodSetting(AWAKE_TRACKING_PAGE),
  {
    type: 'select',
    key: 'duration',
    label: 'Тривалість',
    icon: { symbol: 'timer', tone: 'accent' },
    default: '2h',
    page: AWAKE_SETTINGS_PAGE,
    power: 'both',
    options: DURATION_OPTIONS,
  },
  {
    type: 'select',
    key: 'mode',
    label: 'Як задати сесію',
    default: 'period',
    page: 'session',
    options: [
      { value: 'period', label: 'Період' },
      { value: 'time', label: 'Час' },
    ],
  },
  {
    type: 'select',
    key: 'until',
    label: 'Не спати до',
    default: '08:00',
    page: 'session',
    options: UNTIL_OPTIONS,
  },
  {
    type: 'switch',
    key: 'startDisplayOff',
    label: 'Погасити екран',
    icon: { symbol: 'display', tone: 'accent' },
    page: 'session',
    default: false,
  },
  {
    type: 'switch',
    key: 'startLock',
    label: 'Заблокувати',
    hint: 'Лише для цієї сесії: після неї вимикається',
    icon: { symbol: 'lock.fill', tone: 'accent' },
    page: 'session',
    default: false,
  },
  {
    type: 'select',
    key: 'displayOff',
    label: 'Гасити екран під час сесії',
    icon: { symbol: 'display', tone: 'accent' },
    page: AWAKE_SETTINGS_PAGE,
    power: 'both',
    default: '-1',
    options: [
      { value: '-1', label: 'Як у системі' },
      { value: '5', label: 'Одразу' },
      { value: '30', label: 'Через 30 с' },
      { value: '60', label: 'Через 1 хв' },
      { value: '120', label: 'Через 2 хв' },
      { value: '180', label: 'Через 3 хв' },
      { value: '300', label: 'Через 5 хв' },
      { value: '600', label: 'Через 10 хв' },
    ],
  },
  // Лише на батареї: притемнення робить воркер разом із «Гасити екран» (той самий облік відео й бездіяльності).
  {
    type: 'switch',
    key: 'batteryDim',
    label: 'Притемнювати на батареї',
    hint: 'Якщо ніхто не дивиться відео',
    icon: { symbol: 'sun.min.fill', tone: 'orange' },
    page: AWAKE_SETTINGS_PAGE,
    power: 'battery',
    default: true,
  },
  {
    type: 'switch',
    key: 'lockOnLidClose',
    label: 'Блокувати екран при закритті кришки',
    hint: 'Під час сесії Mac не засинає, тому сам не вимагатиме пароль',
    icon: { symbol: 'lock.laptopcomputer', tone: 'accent' },
    page: AWAKE_SETTINGS_PAGE,
    power: 'both',
    default: true,
  },
  {
    type: 'select',
    key: 'batteryStop',
    label: 'Повернути сон при заряді',
    icon: { symbol: 'battery.0', tone: 'red' },
    page: AWAKE_SETTINGS_PAGE,
    power: 'battery',
    default: '10',
    options: [
      { value: '5', label: '5%' },
      { value: '10', label: '10%' },
      { value: '15', label: '15%' },
      { value: '20', label: '20%' },
    ],
  },
  // Був сталим рядком «Критичний» (AWAKE_THERMAL_STOP); тепер налаштування з тим самим значенням за замовчуванням.
  {
    type: 'select',
    key: 'thermalStop',
    label: 'Повернути сон при перегріві',
    icon: { symbol: 'flame.fill', tone: 'orange' },
    page: AWAKE_SETTINGS_PAGE,
    power: 'both',
    default: 'critical',
    options: [
      { value: 'off', label: 'Ні' },
      { value: 'serious', label: 'Сильний' },
      { value: 'critical', label: 'Критичний' },
    ],
  },
];
