// TODO(cleanup): видалити, коли модуль «Памʼять» прийде з агента.
import type { UiItem, UiOption } from '@macontrol/contracts';
import { at, hhmm, shownWhenOn, type MockModule } from '../mock-module';

/** Шматок стейту мок-модуля: які програми ще в списку «Найбільше їдять». */
const S = 'modules.memory';
const TITLES: Record<string, string> = { claude: 'Claude', chrome: 'Google Chrome', webstorm: 'WebStorm', macontrol: 'MaControl' };

/** Програма зі списку «Найбільше їдять»: «Закрити…» з підтвердженням; сам MaControl закрити не можна. */
function app(id: string, title: string, size: string, hint: string, closable = true): UiItem {
  return {
    id: `app-${id}`,
    ...shownWhenOn(`${S}.apps.${id}`),
    type: 'item',
    title,
    status: { label: size, tone: closable && parseFloat(size) >= 8 ? 'red' : 'gray' },
    comment: hint,
    actions: closable
      ? [
          {
            id: 'close',
            label: 'Закрити…',
            variant: 'danger',
            action: { module: 'memory', name: 'closeApp', params: { app: id } },
            confirm: {
              title: `Закрити ${title}?`,
              text: 'Спершу мʼяко, як ⌘Q. Якщо за кілька секунд не закриється — примусово, незбережене пропаде.',
              ok: 'Закрити',
            },
          },
        ]
      : undefined,
  };
}

const SIZE_OPTIONS: UiOption[] = [
  { value: '4', label: '4 ГБ' },
  { value: '8', label: '8 ГБ' },
  { value: '16', label: '16 ГБ' },
  { value: 'off', label: 'Ні' },
];

/**
 * Події Памʼяті для месенджерів: модуль лише оголошує їх, а що приймати, вирішує кожен месенджер у своїх
 * «Сповіщеннях» (вкладка «Памʼять»). Сам модуль про Telegram чи інші месенджери не знає.
 */
const NOTIFICATIONS = [
  { type: 'pressureYellow', label: 'Тиск на памʼять жовтий', icon: { symbol: 'exclamationmark.triangle.fill', tone: 'yellow' } },
  { type: 'pressureRed', label: 'Тиск на памʼять червоний', icon: { symbol: 'exclamationmark.octagon.fill', tone: 'red' } },
  { type: 'bigApp', label: 'Програма їсть забагато', icon: { symbol: 'memorychip', tone: 'orange' } },
  { type: 'swapFull', label: 'Своп майже повний', icon: { symbol: 'internaldrive', tone: 'orange' } },
] as const;

/** Памʼять: тиск, своп, хто найбільше їсть, коли попереджати. Цифри — заглушки. */
export const memoryMock: MockModule = {
  moduleId: 'memory',
  module: { id: 'memory', title: 'Памʼять', icon: { symbol: 'memorychip', tone: 'yellow' }, permissions: [] },
  patches: [
    {
      pageId: 'telegram-notifications',
      inserts: [
        {
          parent: 'events-tabs',
          tab: { id: 'memory', label: 'Памʼять' },
          nodes: () =>
            NOTIFICATIONS.map((event) => ({
              id: `memory-${event.type}`,
              type: 'switch' as const,
              module: 'telegram',
              key: `events.memory.${event.type}`,
              label: event.label,
              icon: { symbol: event.icon.symbol, tone: event.icon.tone },
              value: true,
            })),
        },
      ],
    },
  ],
  state: Object.keys(TITLES).map((id) => ({ path: `${S}.apps.${id}`, value: 'on' })),
  routes: {
    closeApp: ({ app }) => ({
      status: 202,
      ops: [{ path: `${S}.apps.${app}`, value: 'off' }],
      notify: { kind: 'success', title: `${TITLES[String(app)] ?? String(app)} закрито` },
    }),
  },
  pages: (now) => [
    {
      id: 'memory',
      module: 'memory',
      title: 'Огляд',
      icon: { symbol: 'memorychip', tone: 'yellow' },
      group: 'modules',
      children: [
        {
          id: 'pressure',
          type: 'notice',
          variant: 'warn',
          icon: { symbol: 'exclamationmark.triangle.fill', tone: 'yellow' },
          title: 'Тиск на памʼять: жовтий',
          text: 'Своп майже повний і росте. Попередження надіслано о ' + hhmm(at(now, -12)) + '.',
        },
        {
          id: 'now',
          type: 'section',
          title: 'Зараз',
          children: [
            { id: 'used', type: 'progress', label: 'Зайнято', icon: { symbol: 'memorychip', tone: 'yellow' }, value: 19.8, max: 24, valueLabel: '19,8 з 24 ГБ', tone: 'green', warnAt: 0.75, alertAt: 0.9 },
            { id: 'swap', type: 'progress', label: 'Своп на диску', icon: { symbol: 'internaldrive', tone: 'orange' }, value: 8.2, max: 9, valueLabel: '8,2 з 9 ГБ · росте', hint: 'macOS скидає на диск те, що не влазить у памʼять', tone: 'green', warnAt: 0.7, alertAt: 0.85 },
            { id: 'compressed', type: 'row', label: 'Стиснуто', value: '4,1 ГБ' },
          ],
        },
        {
          id: 'top',
          type: 'section',
          title: 'Найбільше їдять',
          footer: 'Програма рахується разом зі своїми процесами. Самого MaControl закрити не можна.',
          children: [
            app('claude', 'Claude', '21,3 ГБ', 'росте третю годину'),
            app('chrome', 'Google Chrome', '3,1 ГБ', '42 процеси разом'),
            app('webstorm', 'WebStorm', '2,4 ГБ', 'стабільно'),
            app('macontrol', 'MaControl', '0,3 ГБ', 'сервер і воркер', false),
          ],
        },
      ],
    },
    {
      id: 'memory-history',
      module: 'memory',
      title: 'Історія',
      icon: { symbol: 'clock.arrow.circlepath', tone: 'gray' },
      group: 'modules',
      children: [
        {
          id: 'events',
          type: 'section',
          title: 'Події',
          children: [
            {
              id: 'events-list',
              type: 'list',
              items: [
                { id: 'e1', label: `Сьогодні ${hhmm(at(now, -12))} · жовтий`, value: 'Claude 21 ГБ', hint: 'попередження надіслано' },
                { id: 'e2', label: `Сьогодні ${hhmm(at(now, -75))} · червоний`, value: 'Claude 23 ГБ', hint: 'закрито з повідомлення' },
                { id: 'e3', label: `Сьогодні ${hhmm(at(now, -110))} · жовтий`, value: 'Claude 14 ГБ', hint: 'попередження надіслано' },
                { id: 'e4', label: 'Вчора 16:12 · норма', value: '—', hint: 'після 25 хв жовтого' },
              ],
            },
          ],
        },
      ],
    },
    {
      id: 'memory-settings',
      module: 'memory',
      title: 'Налаштування',
      icon: { symbol: 'gearshape', tone: 'gray' },
      group: 'modules',
      children: [
        {
          id: 'alerts',
          type: 'section',
          title: 'Коли попереджати',
          footer: 'Що Памʼять вважає приводом попередити. Автоматично нічого не закривається: лише попередження і кнопка «Закрити». Які з цих попереджень отримувати, обирає кожен месенджер у своїх сповіщеннях.',
          children: [
            {
              id: 'level',
              type: 'select',
              module: 'memory',
              key: 'alertLevel',
              label: 'З якого рівня',
              value: 'yellow',
              options: [
                { value: 'yellow', label: 'Жовтий' },
                { value: 'red', label: 'Червоний' },
                { value: 'off', label: 'Ні' },
              ],
            },
            { id: 'big-app', type: 'select', module: 'memory', key: 'bigApp', label: 'Програма більша за', value: '8', options: SIZE_OPTIONS },
            {
              id: 'swap-limit',
              type: 'select',
              module: 'memory',
              key: 'swapAlert',
              label: 'Своп заповнений на',
              value: '85',
              options: [
                { value: '70', label: '70%' },
                { value: '85', label: '85%' },
                { value: 'off', label: 'Ні' },
              ],
            },
            {
              id: 'repeat',
              type: 'select',
              module: 'memory',
              key: 'repeat',
              label: 'Повторювати не частіше',
              value: '30',
              options: [
                { value: '10', label: '10 хв' },
                { value: '30', label: '30 хв' },
                { value: '60', label: '1 год' },
              ],
            },
          ],
        },
      ],
    },
  ],
};
