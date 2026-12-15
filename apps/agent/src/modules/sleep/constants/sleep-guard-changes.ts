import type { GuardChange } from '@macontrol/contracts';

export const SLEEP_CHANGES = {
  timer: {
    key: 'sleep.timer', title: 'Таймер Sleeper',
    up: [], down: [],
  },
  action: {
    key: 'sleep.action', title: 'Сон за таймером Sleeper',
    up: [{ run: 'pmset.disablesleep', args: ['0'] }, { run: 'sleep.schedule' }],
    down: [{ run: 'sleep.cancel' }],
  },
  fade: {
    key: 'sleep.fade', title: 'Стишування звуку',
    up: [{ run: 'volume.set', args: ['0'] }],
    down: [{ run: 'volume.restore' }],
  },
} satisfies Record<string, GuardChange>;
