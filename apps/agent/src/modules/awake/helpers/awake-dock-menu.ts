import { showUnless, showWhen } from '@macontrol/contracts';
import type { UiButtons, UiNode } from '@macontrol/contracts';
import { sessionRunButtons, sessionStartButtons } from '../../helpers/session-card';
import type { ModuleContext } from '../../types/module-manifest';

/** Сесія Awake йде / ні: за цією гілкою AppState перемикаються рядок стану і кнопки меню. */
const SESSION = 'awake.session';

/**
 * Пункти Awake в меню Dock. Поки сесія йде — «Не спить до HH:MM» (кінець зі стейту; безстрокова — «Не спить»),
 * «Стоп | Пауза», на паузі — застиглий залишок і «Стоп | Продовжити», як на картці сесії; без сесії — «Старт». Далі «Погасити екран зараз» і «Заблокувати
 * Mac», а «Повернути сон» — лише коли сон вимкнено поза сесією (`mac.sleep.blockedBy`).
 */
export function awakeDockMenu(ctx: ModuleContext): UiNode[] {
  return [
    {
      // Видно, поки сесія є; числа — з джерел (owner, 2026-12-10): йде — відлік до кінця, пауза — застиглий залишок.
      id: 'status',
      type: 'timer',
      value: 'Не спить',
      show: showUnless(SESSION, 'null'),
      sources: [
        { when: showWhen('awake.session.phase', 'paused'), variant: { kind: 'paused', remaining: 'awake.session.remainingSeconds' } },
        { variant: { kind: 'countdown', until: 'awake.session.until', caption: 'Не спить до', value: 'Не спить' } },
      ],
    },
    ...sessionRunButtons({ module: 'awake', session: SESSION, id: 'run', stop: 'Стоп' }),
    ...sessionStartButtons('awake', 'idle'),
    nowButtons(true),
    nowButtons(false),
    {
      id: 'restore-sleep',
      type: 'buttons',
      show: showWhen('mac.sleep.blockedBy', 'other'),
      buttons: [{ id: 'restore', label: 'Повернути сон', variant: 'plain', action: { module: 'awake', name: 'restoreSleep' } }],
    },
  ];
}

/** «Погасити» і «Заблокувати»: поки Mac офлайн — ті самі кнопки сірі (`mac.online`). */
function nowButtons(online: boolean): UiButtons {
  return {
    id: online ? 'now' : 'now.offline',
    type: 'buttons',
    show: showWhen('mac.online', online ? 'true' : 'false'),
    buttons: [
      { id: 'display-off', label: 'Погасити екран зараз', variant: 'plain', disabled: !online, action: { module: 'awake', name: 'displayOff' } },
      { id: 'lock', label: 'Заблокувати Mac', variant: 'plain', disabled: !online, action: { module: 'awake', name: 'lock' } },
    ],
  };
}
