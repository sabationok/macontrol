// TODO(cleanup): видалити, коли профілі живлення в «Налаштуваннях сесії» прийдуть з агента.
import type { UiOption } from '@macontrol/contracts';
import { at, hhmm, type MockModule } from '../mock-module';

const DURATION_OPTIONS: UiOption[] = [
  { value: '60', label: '1 год' },
  { value: '120', label: '2 год' },
  { value: '240', label: '4 год' },
  { value: '0', label: 'Без обмеження' },
];

/**
 * Awake: доповнення живої сторінки «Налаштування сесії» (секції «Екран» і «Повернути сон» лишаються серверними).
 * Нове: поточне джерело живлення, притемнення на батареї, тривалість за замовчуванням для кожного джерела.
 */
export const awakeMock: MockModule = {
  moduleId: 'awake',
  module: { id: 'awake', title: 'Awake', icon: { symbol: 'cup.and.saucer.fill', tone: 'accent' }, permissions: [] },
  patches: [
    {
      pageId: 'session-settings',
      inserts: [
        {
          before: 'screen',
          nodes: (now) => [
            {
              id: 'power-now',
              type: 'notice',
              variant: 'info',
              icon: { symbol: 'powerplug.fill', tone: 'green' },
              title: 'Зараз: від мережі · 84%',
              text: `Сесія сама бере налаштування свого джерела, коли підключиш чи відключиш живлення. Останнє перемикання о ${hhmm(at(now, -95))}.`,
            },
          ],
        },
        {
          parent: 'screen',
          after: 'awake.displayOffBattery',
          nodes: () => [
            { id: 'battery-dim', type: 'switch', module: 'awake', key: 'batteryDim', label: 'Притемнювати на батареї', hint: 'Якщо ніхто не дивиться відео', value: true },
          ],
        },
        {
          after: 'screen',
          nodes: () => [
            {
              id: 'duration-by-power',
              type: 'section',
              title: 'Тривалість за замовчуванням',
              footer: 'Старт без вибору тривалості бере її з джерела, від якого Mac працює зараз.',
              children: [
                { id: 'duration-ac', type: 'select', module: 'awake', key: 'durationAc', label: 'Від мережі', icon: { symbol: 'powerplug.fill', tone: 'green' }, value: '240', options: DURATION_OPTIONS },
                { id: 'duration-battery', type: 'select', module: 'awake', key: 'durationBattery', label: 'На батареї', icon: { symbol: 'battery.75', tone: 'orange' }, value: '60', options: DURATION_OPTIONS },
              ],
            },
          ],
        },
      ],
    },
  ],
};
