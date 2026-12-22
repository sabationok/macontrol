import { showUnless, showWhen } from '@macontrol/contracts';
import type { UiNode } from '@macontrol/contracts';
import { sessionRunButtons, sessionStartButtons } from '../../helpers/session-card';
import type { ModuleContext } from '../../types/module-manifest';

/** Таймер сну йде / ні: за цією гілкою AppState перемикаються рядок стану і кнопки меню. */
const SESSION = 'sleep.session';

/**
 * Пункти Sleeper в меню Dock: поки таймер йде — «Засне о HH:MM» і «Скасувати | Пауза», на паузі — застиглий залишок і
 * «Скасувати | Продовжити», без нього — «Старт».
 */
export function sleepDockMenu(_ctx: ModuleContext): UiNode[] {
  return [
    {
      // Видно, поки сесія є; числа — з джерел (owner, 2026-12-10): йде — відлік до кінця, пауза — застиглий залишок.
      id: 'status',
      type: 'timer',
      value: 'Засинає',
      show: showUnless(SESSION, 'null'),
      sources: [
        { when: showWhen('sleep.session.phase', 'paused'), variant: { kind: 'paused', remaining: 'sleep.session.remainingSeconds' } },
        { variant: { kind: 'countdown', until: 'sleep.session.sleepAt', caption: 'Засне о', value: 'Засинає' } },
      ],
    },
    ...sessionRunButtons({ module: 'sleep', session: SESSION, id: 'run', stop: 'Скасувати' }),
    ...sessionStartButtons('sleep', 'idle'),
  ];
}
