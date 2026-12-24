import type { GuardThermal, WorkerSessions } from '@macontrol/contracts';
import type { WorkerSessionsInput } from '../types/mac-session.types';

/**
 * Конфіг плагінів сесій з сесій і налаштувань сервера. Налаштування вже типізовані (число або null); нагрів
 * ('off', 'serious', 'critical') стає `GuardThermal | null`: воркер не знає ні налаштувань, ні їх значень за замовчуванням.
 */
export function buildWorkerSessions({ rev, awake, sleeper, settings }: WorkerSessionsInput): WorkerSessions {
  return {
    rev,
    awake: awake
      ? {
          until: awake.until,
          rev: awake.guardRev ?? Date.parse(awake.startedAt),
          batteryStop: percentOrNull(settings.awakeBatteryStop),
          thermalStop: thermalOrNull(settings.awakeThermalStop),
          displayOff: { ac: secondsOrNull(settings.awakeDisplayOff.ac), battery: secondsOrNull(settings.awakeDisplayOff.battery) },
          dimOnBattery: settings.awakeBatteryDim,
          lockOnLidClose: settings.awakeLockOnLidClose,
          pauseOnLidClose: settings.awakePauseOnLidClose,
          batteryWarn: percentOrNull(settings.awakeBatteryWarn),
        }
      : null,
    sleeper: sleeper
      ? {
          sleepAt: sleeper.sleepAt,
          rev: sleeper.guardRev ?? Date.parse(sleeper.startedAt),
          earlyBattery: percentOrNull(settings.sleeperBattery),
          earlyHeat: thermalOrNull(settings.sleeperHeat),
          fadeSound: settings.sleeperFade,
        }
      : null,
  };
}

/** 10 → 10; `null` чи поза 0…100 → null. */
function percentOrNull(value: number | null): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
}

/** 30 → 30; `null` (як у системі), 0 чи нечисло → null. */
function secondsOrNull(value: number | null): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function thermalOrNull(value: string): GuardThermal | null {
  return value === 'serious' || value === 'critical' ? value : null;
}
