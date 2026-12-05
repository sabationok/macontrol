// TODO(cleanup): видалити, коли модуль «Трафік» прийде з агента.
import type { UiChartPoint, UiOption } from '@macontrol/contracts';
import { shownWhenOn, type MockModule } from '../mock-module';

/** Шматок стейту мок-модуля: рядок нового ліміту з форми «Додати ліміт». */
const S = 'modules.traffic';

const MB = 1024 * 1024;

/** Останні 12 годин: прийнято і віддано по годинах, детерміновано (без Math.random — сторінка не «скаче»). */
function hourly(now: Date): UiChartPoint[] {
  const hour = new Date(now);
  hour.setMinutes(0, 0, 0);
  const points: UiChartPoint[] = [];
  for (let i = 11; i >= 0; i--) {
    const start = new Date(hour.getTime() - i * 3_600_000).toISOString();
    points.push({ start, series: 'Прийнято', value: Math.round((40 + ((i * 37) % 90)) * MB) });
    points.push({ start, series: 'Віддано', value: Math.round((5 + ((i * 13) % 20)) * MB) });
  }
  return points;
}

const LIMIT_OPTIONS: UiOption[] = [
  { value: 'off', label: 'Без ліміту' },
  { value: '500', label: '500 МБ / день' },
  { value: '1024', label: '1 ГБ / день' },
  { value: '2048', label: '2 ГБ / день' },
];

/** Трафік: скільки з'їли програми і ліміти на дорогих мережах. */
export const trafficMock: MockModule = {
  moduleId: 'traffic',
  module: { id: 'traffic', title: 'Трафік', icon: { symbol: 'arrow.up.arrow.down', tone: 'green' }, permissions: [] },
  state: [
    { path: `${S}.limits.new`, value: 'off' },
    { path: `${S}.newLimit.title`, value: '' },
    { path: `${S}.newLimit.status`, value: { label: '', tone: 'gray' } },
  ],
  routes: {
    addLimit: ({ app, limit }) => ({
      status: 201,
      ops: [
        { path: `${S}.limits.new`, value: 'on' },
        { path: `${S}.newLimit.title`, value: String(app) },
        { path: `${S}.newLimit.status`, value: { label: `0 МБ з ${limit} МБ`, tone: 'green' } },
      ],
      notify: { kind: 'success', title: 'Ліміт додано', detail: `${app} · ${limit} МБ на день` },
    }),
  },
  pages: (now) => [
    {
      id: 'traffic',
      module: 'traffic',
      title: 'Огляд',
      icon: { symbol: 'arrow.up.arrow.down', tone: 'green' },
      group: 'modules',
      children: [
        {
          id: 'network',
          type: 'notice',
          variant: 'warn',
          icon: { symbol: 'wifi', tone: 'orange' },
          title: 'Мережа: iPhone (хотспот) · дорога',
          text: 'Економ-режим увімкнено: фонові програми на паузі, ліміти діють.',
        },
        {
          id: 'network-limit',
          type: 'section',
          title: 'Ліміт хотспота',
          children: [
            { id: 'hotspot-used', type: 'progress', label: 'Сьогодні', icon: { symbol: 'personalhotspot', tone: 'orange' }, value: 640, max: 1024, valueLabel: '640 МБ з 1 ГБ', hint: 'На 80% — попередження, на 100% — економ-режим і пауза фонових програм', tone: 'green', warnAt: 0.8, alertAt: 1 },
          ],
        },
        {
          id: 'totals',
          type: 'section',
          kind: 'summary',
          title: 'Сьогодні',
          children: [
            { id: 'total-in', type: 'row', label: 'Прийнято', value: '1,2 ГБ', compare: { previous: '0,9 ГБ', deltaPct: 33 } },
            { id: 'total-out', type: 'row', label: 'Віддано', value: '180 МБ', compare: { previous: '210 МБ', deltaPct: -14 } },
            { id: 'total-hotspot', type: 'row', label: 'Через хотспот', value: '640 МБ', compare: { previous: '120 МБ', deltaPct: 433, goodWhen: 'down' } },
          ],
        },
        { id: 'chart', type: 'chart', title: 'По годинах', unit: 'hour', format: 'bytes', points: hourly(now), tones: { Прийнято: 'green', Віддано: 'accent' } },
        {
          id: 'apps',
          type: 'section',
          title: 'Програми сьогодні',
          children: [
            {
              id: 'apps-list',
              type: 'list',
              items: [
                { id: 'chrome', label: 'Google Chrome', value: '612 МБ', hint: '↓ 580 МБ · ↑ 32 МБ' },
                { id: 'dropbox', label: 'Dropbox', value: '340 МБ', hint: 'на паузі з 14:20 · дорога мережа' },
                { id: 'claude', label: 'Claude', value: '96 МБ', hint: '↓ 71 МБ · ↑ 25 МБ' },
                { id: 'softwareupdated', label: 'Оновлення macOS', value: '0 МБ', hint: 'відкладено до безкоштовної мережі' },
              ],
            },
          ],
        },
      ],
    },
    {
      id: 'traffic-limits',
      module: 'traffic',
      title: 'Ліміти',
      icon: { symbol: 'leaf.fill', tone: 'green' },
      group: 'modules',
      children: [
        {
          id: 'economy',
          type: 'section',
          title: 'Економ-режим',
          footer: 'На паузі програма не працює зовсім, доки режим не вимкнеться. Блокувати лише мережу macOS дозволяє тільки підписаному розширенню мережі.',
          children: [
            { id: 'economy-on', type: 'switch', module: 'traffic', key: 'economy', label: 'Економ-режим', icon: { symbol: 'leaf.fill', tone: 'green' }, value: true },
            {
              id: 'economy-when',
              type: 'select',
              module: 'traffic',
              key: 'economyWhen',
              label: 'Вмикати',
              value: 'expensive',
              options: [
                { value: 'expensive', label: 'На дорогих мережах' },
                { value: 'always', label: 'Завжди' },
                { value: 'manual', label: 'Лише вручну' },
              ],
            },
          ],
        },
        {
          id: 'network-limits',
          type: 'section',
          title: 'Ліміти мереж',
          footer: 'Лише дорогі мережі: хотспот і мережі з обмеженням трафіку. Порожнє поле — без ліміту.',
          children: [
            { id: 'net-hotspot-used', type: 'progress', label: 'iPhone (хотспот)', icon: { symbol: 'personalhotspot', tone: 'orange' }, value: 870, max: 1024, valueLabel: '870 МБ з 1 ГБ', warnAt: 0.8, alertAt: 1, tone: 'green' },
            { id: 'net-hotspot-limit', type: 'input', module: 'traffic', key: 'netLimit.hotspot', kind: 'number', label: 'Ліміт на день', value: 1024, min: 50, max: 100000, step: 50, unit: 'МБ' },
            { id: 'net-hotspot-name', type: 'input', module: 'traffic', key: 'netName.hotspot', kind: 'text', label: 'Назва в звітах', placeholder: 'Як у Wi-Fi', value: 'iPhone (хотспот)' },
          ],
        },
        {
          id: 'limits',
          type: 'section',
          title: 'Ліміти програм',
          actions: [
            {
              id: 'add-limit',
              label: 'Додати ліміт',
              icon: { symbol: 'plus', tone: 'accent' },
              variant: 'default',
              action: { module: 'traffic', name: 'addLimit' },
              form: {
                title: 'Ліміт програми',
                submit: 'Додати',
                fields: [
                  { name: 'app', label: 'Програма', kind: 'text', placeholder: 'Dropbox', required: true },
                  { name: 'limit', label: 'На день', kind: 'number', min: 10, max: 100000, step: 10, unit: 'МБ', value: '500', required: true },
                ],
              },
            },
          ],
          footer: 'Ліміт перевищено — програма стає на паузу до кінця доби або до безкоштовної мережі.',
          children: [
            { id: 'limit-chrome', type: 'item', title: 'Google Chrome', status: { label: '612 МБ з 1 ГБ', tone: 'green' }, control: { type: 'select', value: '1024', options: LIMIT_OPTIONS, setting: { module: 'traffic', key: 'limit.chrome' } } },
            { id: 'limit-chrome-used', type: 'progress', label: 'Google Chrome сьогодні', value: 612, max: 1024, valueLabel: '612 з 1024 МБ', warnAt: 0.8, alertAt: 1, tone: 'green' },
            { id: 'limit-dropbox', type: 'item', title: 'Dropbox', status: { label: 'на паузі', tone: 'orange' }, control: { type: 'select', value: '500', options: LIMIT_OPTIONS, setting: { module: 'traffic', key: 'limit.dropbox' } } },
            { id: 'limit-dropbox-used', type: 'progress', label: 'Dropbox сьогодні', value: 512, max: 500, valueLabel: '512 з 500 МБ', warnAt: 0.8, alertAt: 1, tone: 'green' },
            {
              // Місце під ліміт з форми: назву й лічильник кладе маршрут `addLimit`.
              id: 'limit-new',
              ...shownWhenOn(`${S}.limits.new`),
              type: 'item',
              title: '',
              bind: { props: { title: `${S}.newLimit.title`, status: `${S}.newLimit.status` } },
            },
          ],
        },
      ],
    },
  ],
};
