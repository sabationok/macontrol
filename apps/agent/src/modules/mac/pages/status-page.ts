import { defineProps, showWhen } from '@macontrol/contracts';
import type { UiPage, UiRow } from '@macontrol/contracts';
import type { ModuleContext } from '../../types/mac-module';
import { sleepRows } from '../../awake/helpers/sleep-row';

const ONLINE = showWhen('system.online', 'true');

/**
 * «Стан Mac»: лише структура. Значення рядків (заряд, живлення, температура, кришка, мережа) — з `live.system.*`
 * (`macLive`), тож сторінка не міняється, коли міняється стан Mac.
 */
export function buildStatusPage(ctx: ModuleContext): UiPage {
  return {
    id: 'status',
    module: 'system',
    title: 'Стан Mac',
    icon: { symbol: 'waveform.path.ecg', tone: 'green' },
    group: 'system',
    children: [
      {
        id: 'rows',
        type: 'section',
        children: [{ id: 'no-data', type: 'row', label: 'Немає даних', show: showWhen('system.online', 'false') }, ...macRows()],
      },
      // Стосується Mac загалом, а не сесії: попередження приходить і без Awake.
      { id: 'warnings', type: 'section', title: 'Попередження', children: [ctx.settingNode('batteryWarn')] },
    ],
  };
}

function macRows(): UiRow[] {
  return [
    ...sleepRows(),
    {
      id: 'battery',
      type: 'row',
      label: 'Батарея',
      value: '—',
      icon: { symbol: 'battery.75', tone: 'green' },
      show: ONLINE,
      bind: defineProps<UiRow>({ value: 'live.system.battery' }),
    },
    {
      id: 'power',
      type: 'row',
      label: 'Живлення',
      value: '—',
      icon: { symbol: 'powerplug.fill', tone: 'accent' },
      show: ONLINE,
      bind: defineProps<UiRow>({ value: 'live.system.power' }),
    },
    {
      id: 'thermal',
      type: 'row',
      label: 'Температура',
      value: '—',
      icon: { symbol: 'thermometer.medium', tone: 'green' },
      show: ONLINE,
      bind: defineProps<UiRow>({ value: 'live.system.thermal', icon: 'live.system.thermalIcon' }),
    },
    {
      id: 'lid',
      type: 'row',
      label: 'Кришка',
      value: '—',
      icon: { symbol: 'laptopcomputer', tone: 'gray' },
      show: ONLINE,
      bind: defineProps<UiRow>({ value: 'live.system.lid' }),
    },
    {
      id: 'network',
      type: 'row',
      scope: 'local',
      label: 'Мережа',
      value: '—',
      icon: { symbol: 'wifi', tone: 'accent' },
      show: ONLINE,
      bind: defineProps<UiRow>({ value: 'live.system.network' }),
    },
  ];
}
