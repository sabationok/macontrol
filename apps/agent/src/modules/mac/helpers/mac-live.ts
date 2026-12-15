import type { MacState } from '@macontrol/contracts';
import { formatBattery } from '../../awake/helpers/format-battery';
import { powerLabel } from '../../awake/helpers/power-label';
import { thermalPresentation } from '../../awake/helpers/thermal-presentation';

/**
 * `mac.view.*`: тексти рядків стану Mac для «Стану Mac» і картки «Стан» сесії Awake. Без Mac — порожньо: рядки
 * сховані (`mac.online`). `network` — лише локальним клієнтам (STATE_BRANCH_SCOPES).
 */
export function macLive(mac: MacState | null): Record<string, unknown> {
  if (mac === null) return {};
  const thermal = thermalPresentation(mac.thermal);
  return {
    battery: formatBattery(mac.battery),
    batteryPower: `${formatBattery(mac.battery)} · ${mac.power === 'AC' ? 'від мережі' : 'від батареї'}`,
    power: powerLabel(mac.power),
    thermal: thermal.label,
    thermalIcon: { symbol: 'thermometer.medium', tone: thermal.tone },
    lid: mac.lidClosed ? 'Закрита' : 'Відкрита',
    network: mac.ssid ?? '—',
    // Мітка в шапці модалки «Розширені налаштування» (owner, 2026-12-10: не «· зараз» у назві вкладки); сегменти блоку
    // стають на поточне джерело зі `mac.power.source`.
    powerBadge: { label: mac.power === 'BAT' ? 'Від акумулятора' : 'Від мережі', tone: 'gray' },
  };
}
