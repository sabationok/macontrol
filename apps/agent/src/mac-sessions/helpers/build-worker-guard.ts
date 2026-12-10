import type { GuardThermal, WorkerGuard } from '@macontrol/contracts';
import { SHORTCUT } from '../constants/mac-sessions';
import type { WorkerGuardInput } from '../types/mac-session.types';

/**
 * Знімок охорони для воркера з сесій і налаштувань сервера. Рядкові налаштування ('off', '10', 'serious') стають
 * числами або null: воркер не знає ні налаштувань, ні їх значень за замовчуванням.
 */
export function buildWorkerGuard({ rev, awake, sleeper, settings }: WorkerGuardInput): WorkerGuard {
  return {
    rev,
    awake: awake
      ? {
          until: awake.until,
          batteryStop: percentOrNull(settings.awakeBatteryStop),
          thermalStop: thermalOrNull(settings.awakeThermalStop),
          displayOff: { ac: secondsOrNull(settings.awakeDisplayOff.ac), battery: secondsOrNull(settings.awakeDisplayOff.battery) },
          dimOnBattery: settings.awakeBatteryDim,
          lockOnLidClose: settings.awakeLockOnLidClose,
          batteryWarn: percentOrNull(settings.awakeBatteryWarn),
          shortcuts: {
            start: SHORTCUT.awakeStart,
            stop: SHORTCUT.awakeStop,
            focusOn: SHORTCUT.focusSleepOn,
            focusOff: SHORTCUT.focusSleepOff,
          },
        }
      : null,
    sleeper: sleeper
      ? { sleepAt: sleeper.sleepAt, earlyBattery: percentOrNull(settings.sleeperBattery), earlyHeat: thermalOrNull(settings.sleeperHeat) }
      : null,
  };
}

/** '10' → 10; 'off', порожнє чи поза 0…100 → null. */
function percentOrNull(value: string): number | null {
  if (value === 'off' || value.trim() === '') return null;
  const percent = Number(value);
  return Number.isFinite(percent) && percent >= 0 && percent <= 100 ? percent : null;
}

/** '30' → 30; '-1' (як у системі), 0 чи нечисло → null. */
function secondsOrNull(value: string): number | null {
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

function thermalOrNull(value: string): GuardThermal | null {
  return value === 'serious' || value === 'critical' ? value : null;
}
