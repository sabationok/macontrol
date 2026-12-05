import type { LiveValue, MacState } from '@macontrol/contracts';
import { formatBattery } from '../../awake/helpers/format-battery';
import { powerLabel } from '../../awake/helpers/power-label';
import { thermalPresentation } from '../../awake/helpers/thermal-presentation';

/**
 * `live.system.*`: тексти рядків стану Mac для «Стану Mac» і картки «Стан» сесії Awake. Без Mac — порожньо: рядки
 * сховані (`system.online`). `network` — лише локальним клієнтам (STATE_BRANCH_SCOPES).
 */
export function macLive(mac: MacState | null, trusted: boolean): Record<string, LiveValue> {
  if (mac === null) return {};
  const thermal = thermalPresentation(mac.thermal);
  return {
    battery: formatBattery(mac.battery),
    batteryPower: `${formatBattery(mac.battery)} · ${mac.power === 'AC' ? 'від мережі' : 'від батареї'}`,
    power: powerLabel(mac.power),
    thermal: thermal.label,
    thermalIcon: { symbol: 'thermometer.medium', tone: thermal.tone },
    lid: mac.lidClosed ? 'Закрита' : 'Відкрита',
    network: `${mac.ssid ?? '—'}${trusted ? ' · довірена' : ''}`,
  };
}
