import type { SettingDefinition, UiOption } from '@macontrol/contracts';
import { AWAKE_PAGE, AWAKE_SETTINGS_PAGE, AWAKE_TRACKING_PAGE } from './awake-pages';
import { CUSTOM_DURATION } from '../../helpers/custom-duration';

/** Тривалість сесії, хвилини. */
export const DURATION_OPTIONS: UiOption[] = [
  { value: '30', label: '30 хв' },
  { value: '60', label: '1 год' },
  { value: '120', label: '2 год' },
  { value: '240', label: '4 год' },
  { value: '480', label: '8 год' },
];

export const AWAKE_SETTINGS: SettingDefinition[] = [
  {
    type: 'select',
    key: 'duration',
    label: 'Тривалість',
    icon: { symbol: 'timer', tone: 'accent' },
    default: 120,
    page: AWAKE_SETTINGS_PAGE,
    power: 'both',
    options: DURATION_OPTIONS,
    custom: CUSTOM_DURATION,
  },
  {
    type: 'select',
    key: 'draft.mode',
    label: 'Як задати сесію',
    default: 'duration',
    page: AWAKE_PAGE,
    options: [
      { value: 'duration', label: 'Період' },
      { value: 'until', label: 'Час' },
    ],
  },
  {
    type: 'time',
    key: 'draft.until',
    label: 'Не спати до',
    default: '08:00',
    page: AWAKE_PAGE,
  },
  {
    type: 'switch',
    key: 'draft.start.display.off',
    label: 'Погасити екран',
    icon: { symbol: 'display', tone: 'accent' },
    page: AWAKE_PAGE,
    default: false,
  },
  {
    type: 'switch',
    key: 'draft.start.lock',
    label: 'Заблокувати',
    hint: 'Лише для цієї сесії: після неї вимикається',
    icon: { symbol: 'lock.fill', tone: 'accent' },
    page: AWAKE_PAGE,
    default: false,
  },
  {
    type: 'select',
    key: 'display.off',
    label: 'Гасити екран під час сесії',
    icon: { symbol: 'display', tone: 'accent' },
    page: AWAKE_SETTINGS_PAGE,
    power: 'both',
    default: 'system',
    options: [
      { value: 'system', label: 'Як у системі' },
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
    key: 'battery.dim',
    label: 'Притемнювати на батареї',
    hint: 'Якщо ніхто не дивиться відео',
    icon: { symbol: 'sun.min.fill', tone: 'orange' },
    page: AWAKE_SETTINGS_PAGE,
    power: 'battery',
    default: true,
  },
  {
    type: 'switch',
    key: 'lock.lidClose',
    label: 'Блокувати екран при закритті кришки',
    hint: 'Під час сесії Mac не засинає, тому сам не вимагатиме пароль',
    icon: { symbol: 'lock.laptopcomputer', tone: 'accent' },
    page: AWAKE_SETTINGS_PAGE,
    power: 'both',
    default: true,
  },
  {
    type: 'select',
    key: 'stop.battery',
    label: 'Повернути сон при заряді',
    icon: { symbol: 'battery.0', tone: 'red' },
    page: AWAKE_SETTINGS_PAGE,
    power: 'battery',
    default: 10,
    options: [
      { value: '5', label: '5%' },
      { value: '10', label: '10%' },
      { value: '15', label: '15%' },
      { value: '20', label: '20%' },
      { value: '25', label: '25%' },
    ],
    custom: { label: 'Свій…', title: 'Свій відсоток', field: 'Заряд', variant: { kind: 'number', min: 1, max: 99, unit: '%' } },
  },
  // Був сталим рядком «Критичний» (AWAKE_THERMAL_STOP); тепер налаштування з тим самим значенням за замовчуванням.
  {
    type: 'select',
    key: 'stop.thermal',
    label: 'Повернути сон при перегріві',
    icon: { symbol: 'flame.fill', tone: 'orange' },
    page: AWAKE_SETTINGS_PAGE,
    power: 'both',
    default: 'critical',
    options: [
      { value: 'disabled', label: 'Ні' },
      { value: 'serious', label: 'Сильний' },
      { value: 'critical', label: 'Критичний' },
    ],
  },
];
