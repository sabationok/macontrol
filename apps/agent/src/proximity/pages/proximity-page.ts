import { defineProps } from '@macontrol/contracts';
import type { StatePath, UiItem, UiNode, UiNotice, UiPage, UiRow, UiSelect } from '@macontrol/contracts';
import type { ModulePagesContext } from '../../modules/types/module-manifest';
import { onceNotice } from '../../notices';
import { PROXIMITY_MODULE, PROXIMITY_PAGE } from '../constants/proximity-settings';

/** Шлях у `proximity.view.*` (`proximityView`). */
const livePath = (key: string): StatePath => `${PROXIMITY_MODULE}.view.${key}`;

/** Налаштування на сторінці; перший — вмикач, під ним причина, коли Bluetooth немає. */
const SETTING_KEYS = ['enabled', 'device', 'range', 'delay', 'when'] as const;

/**
 * «Поруч»: налаштування блокування і що Mac бачить зараз. Лише Mac і локальний Web UI: назви пристроїв особисті.
 * Лише структура: плашка, стан, статистика, сірі налаштування без Bluetooth і варіанти «Пристрою» — зі стейту
 * (`proximity.view.*`, довідник `proximity.device`), тож новий звіт воркера сторінку не міняє.
 */
export function buildProximityPage(ctx: ModulePagesContext): UiPage {
  return {
    id: PROXIMITY_PAGE,
    module: PROXIMITY_MODULE,
    title: 'Поруч',
    icon: { symbol: 'iphone.radiowaves.left.and.right', tone: 'indigo' },
    group: 'modules',
    scope: 'local',
    children: [
      // Плашка і стан завжди на місці: перемикач «Блокувати» міняє лише їхній текст, сторінка не скаче.
      // Плашка — вузол сторінки, не секції: нотіс сам має фон і рамку, друга рамка йому не потрібна.
      absenceBanner(),
      { id: 'status', type: 'section', children: statusRows() },
      {
        id: 'stats',
        type: 'section',
        title: 'Статистика блокувань',
        children: [
          statsRow('today', 'Сьогодні'),
          statsRow('week', 'За 7 днів'),
          statsRow('month', 'За 30 днів'),
        ],
      },
      {
        id: 'settings',
        type: 'section',
        title: 'Блокування',
        // Без дозволу Bluetooth (чи без BLE) форма видна сірою: Mac однаково нічого не почує.
        children: SETTING_KEYS.map((key) => settingNode(ctx, key)),
      },
      {
        id: 'bluetooth.notice',
        type: 'notice',
        variant: 'warn',
        text: 'Спарте iPhone чи Apple Watch з Mac у Системних параметрах → Bluetooth, інакше iOS міняє адресу і Mac його губить. Розблоковує лише пароль або Apple Watch.',
        // Порада до форми над нею, тож лишається тут; прочитав — закрив, і вона не вертається (owner, 2026-12-10).
        ...onceNotice('proximity.bluetooth@1'),
      },
    ],
  };
}

/** Вузол налаштування, сірий зі стейту (`proximity.view.settings.locked`); у вмикача ще й підказка з причиною. */
function settingNode(ctx: ModulePagesContext, key: (typeof SETTING_KEYS)[number]): UiNode {
  const node = ctx.settingNode(key);
  const locked = livePath('settings.locked');
  return {
    ...node,
    bind: defineProps<UiSelect>(key === 'enabled' ? { disabled: locked, hint: livePath('settings.hint') } : { disabled: locked }),
  };
}

/** Плашка про відсутність: заголовок, текст, тон і вид — з `proximity.view.banner`. */
function absenceBanner(): UiNotice {
  return {
    id: 'absence-banner',
    type: 'notice',
    variant: 'info',
    icon: { symbol: 'exclamationmark.triangle', tone: 'gray' },
    text: '—',
    bind: defineProps<UiNotice>({
      variant: livePath('banner.variant'),
      icon: livePath('banner.icon'),
      title: livePath('banner.title'),
      text: livePath('banner.text'),
    }),
  };
}

function statusRows(): UiNode[] {
  return [
    { id: 'bluetooth', type: 'item', title: 'Bluetooth', bind: defineProps<UiItem>({ status: livePath('bluetooth') }) },
    {
      id: 'device',
      type: 'row',
      label: 'Пристрій не вибрано',
      icon: { symbol: 'iphone', tone: 'orange' },
      bind: defineProps<UiRow>({ label: livePath('device.label'), value: livePath('device.value'), icon: livePath('device.icon') }),
    },
    {
      id: 'watching',
      type: 'row',
      label: 'Стеження',
      value: '—',
      icon: { symbol: 'eye', tone: 'gray' },
      bind: defineProps<UiRow>({ value: livePath('watching.value'), icon: livePath('watching.icon') }),
    },
    {
      id: 'last-lock',
      type: 'row',
      label: 'Останнє блокування',
      value: '—',
      icon: { symbol: 'lock.fill', tone: 'indigo' },
      bind: defineProps<UiRow>({ value: livePath('lastLock') }),
    },
  ];
}

function statsRow(period: 'today' | 'week' | 'month', label: string): UiRow {
  return { id: `stats-${period}`, type: 'row', label, value: '—', bind: defineProps<UiRow>({ value: livePath(`stats.${period}`) }) };
}
