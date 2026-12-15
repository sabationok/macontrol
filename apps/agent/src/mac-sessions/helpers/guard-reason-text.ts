import type { GuardEvent } from '@macontrol/contracts';
import { STOP_REASON } from '../constants/mac-sessions';

/** Причина з події воркера → текст STOP_REASON, який уже читають історія, журнал і Telegram. */
export function guardReasonText(event: GuardEvent): string {
  switch (event.reason) {
    case 'timer':
      return STOP_REASON.timer;
    case 'asleep':
      return STOP_REASON.asleep;
    case 'lowBattery':
      return event.battery === null ? STOP_REASON.lowBattery : `${STOP_REASON.lowBattery} ${event.battery}%`;
    case 'overheat':
      return `${STOP_REASON.overheat} (${event.thermal})`;
    case 'interrupted':
      return STOP_REASON.interrupted;
    case 'emergencyStop':
      return STOP_REASON.emergencyStop;
  }
}
