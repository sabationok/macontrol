// TODO(cleanup): видалити, коли стишування звуку, тривалість на батареї і «Заснути раніше» біля таймера прийдуть з агента.
import type { UiOption } from '@macontrol/contracts';
import type { MockModule } from '../mock-module';

const MINUTES: UiOption[] = [15, 30, 45, 60, 90].map((n) => ({ value: String(n), label: `${n} хв` }));

const CHARGE: UiOption[] = [{ value: 'off', label: 'Ні' }, ...[10, 15, 20, 25, 30, 40].map((n) => ({ value: String(n), label: `${n}%` }))];

const HEAT: UiOption[] = [
  { value: 'off', label: 'Ні' },
  { value: 'fair', label: 'Помірному' },
  { value: 'serious', label: 'Сильному' },
  { value: 'critical', label: 'Критичному' },
];

/**
 * Sleeper: доповнення живої сторінки таймера (відлік, «Період» | «Час» і кнопки лишаються серверними).
 * Нове: стишування звуку наприкінці і окрема тривалість, коли Mac на батареї (перед кнопками); «Заснути раніше» за
 * зарядом і температурою — біля самої сесії, а не лише на «Налаштуваннях» (ті самі ключі, ширший вибір).
 */
export const sleeperMock: MockModule = {
  moduleId: 'sleep',
  module: { id: 'sleep', title: 'Sleeper', icon: { symbol: 'moon.zzz.fill', tone: 'indigo' }, permissions: [] },
  patches: [
    {
      pageId: 'sleep-timer',
      inserts: [
        {
          parent: 'timer',
          before: 'timer-buttons',
          nodes: () => [
            { id: 'fade-sound', type: 'switch', module: 'sleep', key: 'fadeSound', label: 'Стишувати звук наприкінці', hint: 'Останні 5 хв', icon: { symbol: 'speaker.wave.1.fill', tone: 'indigo' }, value: true },
            { id: 'battery-minutes', type: 'select', module: 'sleep', key: 'batteryMinutes', label: 'На батареї', hint: 'Тривалість, якщо Mac не на зарядці', icon: { symbol: 'battery.50', tone: 'orange' }, value: '30', options: MINUTES },
          ],
        },
        {
          after: 'timer',
          nodes: () => [
            {
              id: 'sleep-early',
              type: 'section',
              title: 'Заснути раніше',
              footer: 'Діє, поки йде таймер: Mac засне одразу, щойно спрацює будь-яка умова.',
              children: [
                { id: 'early-charge', type: 'select', module: 'sleep', key: 'sleepOnBattery', label: 'Коли заряд нижче', hint: 'Лише на батареї', icon: { symbol: 'battery.25', tone: 'orange' }, value: '25', options: CHARGE },
                { id: 'early-heat', type: 'select', module: 'sleep', key: 'sleepOnHeat', label: 'При перегріві', icon: { symbol: 'thermometer.high', tone: 'red' }, value: 'serious', options: HEAT },
              ],
            },
          ],
        },
      ],
    },
  ],
};
