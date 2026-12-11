import type { BluetoothState, LiveValue, UiIcon, UiNotice, UiStatusBadge, UiTone } from '@macontrol/contracts';
import { formatClock } from '../../modules/helpers/format-clock';
import type { ProximityState } from '../types/proximity-state.types';

const BLUETOOTH: Record<BluetoothState, UiStatusBadge> = {
  on: { label: 'Увімкнено', tone: 'green' },
  off: { label: 'Вимкнено на Mac', tone: 'orange' },
  unauthorized: { label: 'Немає дозволу Bluetooth: «Надати…» на сторінці «Дозволи» в аппці на Mac', tone: 'red' },
  unsupported: { label: 'Mac не підтримує Bluetooth LE', tone: 'red' },
  unknown: { label: 'Запускається…', tone: 'gray' },
};

/** Воркер ще не звітував або давно мовчить. */
const NO_REPORT: UiStatusBadge = { label: 'Воркер не надсилає даних', tone: 'gray' };

/** Плашка «Поруч» у стейті: те, що міняється у вузлі `notice`. */
type Banner = Pick<UiNotice, 'variant' | 'icon' | 'title' | 'text'>;

/**
 * `live.proximity.*`: плашка, стан Bluetooth і пристрою, стеження, останнє блокування, статистика і чи форма
 * налаштувань сіра (без дозволу Bluetooth чи без BLE). `settings.hint` — підказка вмикача: причина або її звичайний
 * текст (`enabledHint`).
 */
export function proximityLive(state: ProximityState, enabledHint: string | undefined, now: number): Record<string, LiveValue> {
  const noBluetooth = state.bluetooth === 'unauthorized' || state.bluetooth === 'unsupported' ? BLUETOOTH[state.bluetooth].label : null;
  const deviceTone: UiTone = state.target && state.target.rssi >= state.config.range ? 'green' : 'orange';
  const watchingIcon: UiIcon = { symbol: 'eye', tone: state.config.enabled && state.watching ? 'accent' : 'gray' };
  return {
    banner: banner(state, now),
    bluetooth: state.bluetooth === null ? NO_REPORT : BLUETOOTH[state.bluetooth],
    device: { label: state.targetName ?? 'Пристрій не вибрано', value: deviceValue(state), icon: { symbol: 'iphone', tone: deviceTone } },
    watching: { value: watchingValue(state), icon: watchingIcon },
    lastLock: state.lastLockAt ? formatClock(state.lastLockAt) : '—',
    stats: { today: String(state.stats.today), week: String(state.stats.week), month: String(state.stats.month) },
    settings: { locked: noBluetooth !== null, hint: noBluetooth ?? enabledHint ?? null },
  };
}

/**
 * Чого бракує, щоб блокування спрацювало, або куди йде відлік до блокування. Є завжди (і коли все гаразд, і коли
 * блокування вимкнене), щоб верх сторінки не зникав. Одна плашка, найважливіша причина.
 */
function banner(state: ProximityState, now: number): Banner {
  const { config } = state;
  // Сірий та індиго — стан, про який варто знати; помаранчевий і червоний — блокування зараз не спрацює.
  const warn = (title: string, text: string, tone: UiTone): Banner => ({
    variant: tone === 'orange' || tone === 'red' ? 'warn' : 'info',
    icon: { symbol: 'exclamationmark.triangle', tone },
    title,
    text,
  });

  if (!config.enabled) return warn('Блокування вимкнено', 'Увімкніть «Блокувати, коли я далеко» нижче', 'gray');
  if (state.bluetooth !== 'on') {
    const reason = state.bluetooth === null ? NO_REPORT : BLUETOOTH[state.bluetooth];
    return warn('Блокування не працює', `Bluetooth: ${reason.label}`, reason.tone);
  }
  if (config.device === '') return warn('Пристрій не вибрано', 'Mac не блокуватиме, доки не вибрано iPhone чи Watch', 'orange');
  if (!state.watching) return warn('Не стежить', 'Блокування лише під час сесії', 'gray');
  const name = state.targetName ?? 'Пристрій';
  if (state.farSince === null) {
    return { variant: 'info', icon: { symbol: 'checkmark.shield', tone: 'green' }, title: `${name} поруч`, text: 'Mac заблокується, коли він віддалиться' };
  }

  const lockAt = Date.parse(state.farSince) + config.delayMs;
  if (now >= lockAt) return warn(`Заблоковано: ${name} далеко`, `з ${formatClock(state.farSince)}`, 'indigo');
  return warn(`${name} ${state.target ? 'далеко' : 'не видно'}`, `Mac заблокується о ${formatClock(new Date(lockAt).toISOString())}, якщо не повернеться`, 'orange');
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
