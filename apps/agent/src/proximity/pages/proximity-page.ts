import type { BluetoothState, UiNode, UiNotice, UiPage, UiTone } from '@macontrol/contracts';
import { formatClock } from '../../modules/helpers/format-clock';
import { withSettingState } from '../../modules/helpers/with-setting-state';
import type { ModuleContext } from '../../modules/types/mac-module';
import { PROXIMITY_MODULE, PROXIMITY_PAGE } from '../constants/proximity-settings';
import type { ProximityState } from '../types/proximity-state.types';

const BLUETOOTH: Record<BluetoothState, { label: string; tone: UiTone }> = {
  on: { label: 'Увімкнено', tone: 'green' },
  off: { label: 'Вимкнено на Mac', tone: 'orange' },
  unauthorized: { label: 'Немає дозволу Bluetooth: «Надати…» на сторінці «Дозволи» в аппці на Mac', tone: 'red' },
  unsupported: { label: 'Mac не підтримує Bluetooth LE', tone: 'red' },
  unknown: { label: 'Запускається…', tone: 'gray' },
};

/** «Поруч»: налаштування блокування і що Mac бачить зараз. Лише Mac і локальний Web UI: назви пристроїв особисті. */
export function buildProximityPage(ctx: ModuleContext, state: ProximityState): UiPage {
  const noBluetooth =
    state.bluetooth === 'unauthorized' || state.bluetooth === 'unsupported' ? BLUETOOTH[state.bluetooth].label : null;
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
      absenceBanner(state, Date.now()),
      { id: 'status', type: 'section', children: statusRows(state) },
      {
        id: 'stats',
        type: 'section',
        title: 'Статистика блокувань',
        children: [
          { id: 'stats-today', type: 'row', label: 'Сьогодні', value: String(state.stats.today) },
          { id: 'stats-week', type: 'row', label: 'За 7 днів', value: String(state.stats.week) },
          { id: 'stats-month', type: 'row', label: 'За 30 днів', value: String(state.stats.month) },
        ],
      },
      {
        id: 'settings',
        type: 'section',
        title: 'Блокування',
        // Без дозволу Bluetooth (чи без BLE) форма видна сірою: Mac однаково нічого не почує.
        children: ['enabled', 'device', 'range', 'delay', 'when'].map((key) =>
          withSettingState(ctx.settingNode(key), noBluetooth ? { disabled: true, ...(key === 'enabled' ? { hint: noBluetooth } : {}) } : {}),
        ),
      },
      {
        id: 'proximity-bluetooth-notice',
        type: 'notice',
        variant: 'warn',
        text: 'Спарте iPhone чи Apple Watch з Mac у Системних параметрах → Bluetooth, інакше iOS міняє адресу і Mac його губить. Розблоковує лише пароль або Apple Watch.',
      },
    ],
  };
}

/**
 * Плашка про відсутність: чого бракує, щоб блокування спрацювало, або куди йде відлік до блокування.
 * Є завжди (і коли все гаразд, і коли блокування вимкнене), щоб верх сторінки не зникав. Одна плашка, найважливіша причина.
 */
function absenceBanner(state: ProximityState, now: number): UiNotice {
  const { config } = state;
  // Сірий та індиго — стан, про який варто знати; помаранчевий і червоний — блокування зараз не спрацює.
  const warn = (title: string, text: string, tone: UiTone): UiNotice => ({
    id: 'absence-banner',
    type: 'notice',
    variant: tone === 'orange' || tone === 'red' ? 'warn' : 'info',
    icon: { symbol: 'exclamationmark.triangle', tone },
    title,
    text,
  });

  if (!config.enabled) return warn('Блокування вимкнено', 'Увімкніть «Блокувати, коли я далеко» нижче', 'gray');
  if (state.bluetooth !== 'on') {
    const reason = state.bluetooth === null ? { label: 'Помічник не надсилає даних', tone: 'gray' as UiTone } : BLUETOOTH[state.bluetooth];
    return warn('Блокування не працює', `Bluetooth: ${reason.label}`, reason.tone);
  }
  if (config.device === '') return warn('Пристрій не вибрано', 'Mac не блокуватиме, доки не вибрано iPhone чи Watch', 'orange');
  if (!state.watching) return warn('Не стежить', 'Блокування лише під час сесії', 'gray');
  const name = state.targetName ?? 'Пристрій';
  if (state.farSince === null) {
    return { id: 'absence-banner', type: 'notice', variant: 'info', icon: { symbol: 'checkmark.shield', tone: 'green' }, title: `${name} поруч`, text: 'Mac заблокується, коли він віддалиться' };
  }

  const lockAt = Date.parse(state.farSince) + config.delayMs;
  if (now >= lockAt) return warn(`Заблоковано: ${name} далеко`, `з ${formatClock(state.farSince)}`, 'indigo');
  return warn(`${name} ${state.target ? 'далеко' : 'не видно'}`, `Mac заблокується о ${formatClock(new Date(lockAt).toISOString())}, якщо не повернеться`, 'orange');
}

function statusRows(state: ProximityState): UiNode[] {
  const { config } = state;
  const bluetooth = state.bluetooth === null ? { label: 'Помічник не надсилає даних', tone: 'gray' as UiTone } : BLUETOOTH[state.bluetooth];
  return [
    { id: 'bluetooth', type: 'item', title: 'Bluetooth', status: { label: bluetooth.label, tone: bluetooth.tone } },
    {
      id: 'device',
      type: 'row',
      label: state.targetName ?? 'Пристрій не вибрано',
      value: deviceValue(state),
      icon: { symbol: 'iphone', tone: state.target && state.target.rssi >= config.range ? 'green' : 'orange' },
    },
    {
      id: 'watching',
      type: 'row',
      label: 'Стеження',
      value: watchingValue(state),
      icon: { symbol: 'eye', tone: state.config.enabled && state.watching ? 'accent' : 'gray' },
    },
    {
      id: 'last-lock',
      type: 'row',
      label: 'Останнє блокування',
      value: state.lastLockAt ? formatClock(state.lastLockAt) : '—',
      icon: { symbol: 'lock.fill', tone: 'indigo' },
    },
  ];
}

function deviceValue(state: ProximityState): string {
  if (state.config.device === '') return '';
  if (!state.target) return 'не видно';
  const rssi = Math.round(state.target.rssi);
  return `${rssi} dBm · ${rssi >= state.config.range ? 'поруч' : 'далеко'}`;
}

function watchingValue(state: ProximityState): string {
  if (!state.config.enabled) return 'вимкнено';
  if (state.config.device === '') return 'виберіть пристрій';
  if (!state.watching) return state.config.when === 'session' ? 'чекає на сесію' : 'чекає на Bluetooth';
  return state.farSince ? `далеко з ${formatClock(state.farSince)}` : 'активне';
}
