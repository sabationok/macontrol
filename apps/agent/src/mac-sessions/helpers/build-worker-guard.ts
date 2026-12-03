import type { GuardThermal, WorkerGuard } from '@macontrol/contracts';
import type { WorkerGuardInput } from '../types/mac-session.types';

/**
 * Знімок охорони для воркера з сесій і налаштувань сервера. Рядкові налаштування ('off', '10', 'serious') стають
 * числами або null: воркер не знає ні налаштувань, ні їх значень за замовчуванням.
 */
export function buildWorkerGuard({ rev, awake, sleeper, settings }: WorkerGuardInput): WorkerGuard {
  return {
    rev,
    awake: awake
      ? { until: awake.until, batteryStop: percentOrNull(settings.awakeBatteryStop), thermalStop: settings.awakeThermalStop }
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

function thermalOrNull(value: string): GuardThermal | null {
  return value === 'serious' || value === 'critical' ? value : null;
}
