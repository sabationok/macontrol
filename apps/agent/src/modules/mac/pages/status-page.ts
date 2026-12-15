import { defineProps, showWhen } from '@macontrol/contracts';
import type { UiPage, UiRow } from '@macontrol/contracts';
import type { ModulePagesContext } from '../../types/mac-module';
import { SYSTEM_PAGE } from '../constants/mac-pages';
import { sleepRows } from '../../awake/helpers/sleep-row';

const ONLINE = showWhen('mac.online', 'true');

/**
 * «Стан Mac»: лише структура. Значення рядків (заряд, живлення, температура, кришка, мережа) — з `mac.view.*`
 * (`macLive`), тож сторінка не міняється, коли міняється стан Mac.
 */
export function buildStatusPage(ctx: ModulePagesContext): UiPage {
  return {
    id: SYSTEM_PAGE,
    module: 'system',
    title: 'Стан Mac',
    icon: { symbol: 'waveform.path.ecg', tone: 'green' },
    group: 'system',
    children: [
      // Статус — плашкою згори, не рядком серед значень (owner, 2026-12-10).
      { id: 'no-data', type: 'notice', variant: 'info', icon: { symbol: 'wifi.slash', tone: 'gray' }, text: 'Немає даних', show: showWhen('mac.online', 'false') },
      {
        id: 'rows',
        type: 'section',
        children: macRows(),
      },
      // Стосується Mac загалом, а не сесії: попередження приходить і без Awake.
      { id: 'warnings', type: 'section', title: 'Попередження', children: [ctx.settingNode('battery.warn')] },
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
      bind: defineProps<UiRow>({ value: 'mac.view.battery' }),
    },
    {
      id: 'power',
      type: 'row',
      label: 'Живлення',
      value: '—',
      icon: { symbol: 'powerplug.fill', tone: 'accent' },
      show: ONLINE,
      bind: defineProps<UiRow>({ value: 'mac.view.power' }),
    },
    {
      id: 'thermal',
      type: 'row',
      label: 'Температура',
      value: '—',
      icon: { symbol: 'thermometer.medium', tone: 'green' },
      show: ONLINE,
      bind: defineProps<UiRow>({ value: 'mac.view.thermal', icon: 'mac.view.thermalIcon' }),
    },
    {
      id: 'lid',
      type: 'row',
      label: 'Кришка',
      value: '—',
      icon: { symbol: 'laptopcomputer', tone: 'gray' },
      show: ONLINE,
      bind: defineProps<UiRow>({ value: 'mac.view.lid' }),
    },
    {
      id: 'network',
      type: 'row',
      scope: 'local',
      label: 'Мережа',
      value: '—',
      icon: { symbol: 'wifi', tone: 'accent' },
      show: ONLINE,
      bind: defineProps<UiRow>({ value: 'mac.view.network' }),
    },
  ];
}
