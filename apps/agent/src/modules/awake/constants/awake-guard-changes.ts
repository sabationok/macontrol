import type { GuardChange } from '@macontrol/contracts';

export const AWAKE_CHANGES = {
  sleep: {
    key: 'awake.sleep', title: 'Блокування сну',
    up: [{ run: 'pmset.disablesleep', args: ['1'] }],
    down: [{ run: 'pmset.disablesleep', args: ['0'] }],
  },
  shortcuts: {
    key: 'awake.shortcuts', title: 'Команди сесії Awake',
    up: [{ run: 'shortcut.run', args: ['mc-awake-start'] }],
    down: [{ run: 'shortcut.run', args: ['mc-awake-stop'] }],
  },
  focus: {
    key: 'awake.focus', title: 'Фокус «Сон»',
    up: [{ run: 'shortcut.run', args: ['mc-focus-sleep-on'] }],
    down: [{ run: 'shortcut.run', args: ['mc-focus-sleep-off'] }],
  },
  lidLock: {
    key: 'awake.lid.lock', title: 'Блокування екрана при закритті кришки',
    up: [{ run: 'screen.lock' }], down: [],
  },
  lidPause: {
    key: 'awake.lid.pause', title: 'Пауза відтворення при закритті кришки',
    up: [{ run: 'media.pause' }], down: [],
  },
  displayOff: {
    key: 'awake.display.off', title: 'Гасіння екрана за бездіяльності',
    up: [{ run: 'display.off' }], down: [],
  },
  restoreSleep: {
    key: 'awake.sleep.restore', title: 'Повернення сну вручну',
    up: [{ run: 'pmset.disablesleep', args: ['0'] }], down: [],
  },
} satisfies Record<string, GuardChange>;
