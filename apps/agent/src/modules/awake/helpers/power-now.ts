import type { LiveValue, MacState, PowerSource } from '@macontrol/contracts';
import { formatHhmm } from '../../../common/format-hhmm';
import { formatBattery } from './format-battery';
import { POWER_NOW_TEXT } from '../constants/awake-pages';

/**
 * Помічає, коли змінилось джерело живлення: AppState перезбирається на кожну зміну стану Mac, тож перше значення з
 * новим джерелом і є часом перемикання (з точністю до перезбирання). Після старту сервера час невідомий.
 */
export class PowerSwitchTracker {
  private _power: PowerSource | null = null;
  private _since: string | null = null;

  observe(power: PowerSource, now: Date): string | null {
    if (this._power !== null && this._power !== power) this._since = now.toISOString();
    this._power = power;
    return this._since;
  }
}

/** `live.awake.powerNow*` для рядка «Зараз: …» вкладки «Налаштування»; без Mac — нічого (рядок схований). */
export function powerNowLive(mac: MacState | null, since: string | null): Record<string, LiveValue> {
  if (!mac) return {};
  const battery = mac.power === 'BAT';
  const switched = since ? formatHhmm(since) : null;
  return {
    powerNow: `Зараз: ${battery ? 'на батареї' : 'від мережі'} · ${formatBattery(mac.battery)}`,
    powerNowText: switched ? `${POWER_NOW_TEXT} Останнє перемикання о ${switched}.` : POWER_NOW_TEXT,
    powerNowIcon: battery ? { symbol: 'battery.50', tone: 'orange' } : { symbol: 'powerplug.fill', tone: 'green' },
  };
}
