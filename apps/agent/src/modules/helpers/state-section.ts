import { defineProps, showWhen } from '@macontrol/contracts';
import type { UiRow, UiSection } from '@macontrol/contracts';
import { sleepRows } from './sleep-row';

/**
 * Секція «Стан» сторінок сесій (Awake, Sleeper): сон, батарея, температура. Тексти зі стейту (`mac.view.*`, модуль
 * «Стан Mac»), тож сторінка не міняється разом із зарядом і температурою; видно, поки Mac на звʼязку.
 */
export function stateSection(): UiSection {
  return { id: 'state', type: 'section', title: 'Стан', show: showWhen('mac.online', 'true'), children: stateRows() };
}

function stateRows(): UiRow[] {
  return [
    ...sleepRows(),
    {
      id: 'battery',
      type: 'row',
      label: 'Батарея',
      value: '—',
      icon: { symbol: 'battery.75', tone: 'green' },
      bind: defineProps<UiRow>({ value: 'mac.view.batteryPower' }),
    },
    {
      id: 'thermal',
      type: 'row',
      label: 'Температура',
      value: '—',
      icon: { symbol: 'thermometer.medium', tone: 'green' },
      bind: defineProps<UiRow>({ value: 'mac.view.thermal', icon: 'mac.view.thermalIcon' }),
    },
  ];
}
