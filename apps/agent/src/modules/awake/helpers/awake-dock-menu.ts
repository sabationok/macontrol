import { defineProps, showUnless, showWhen } from '@macontrol/contracts';
import type { UiButtons, UiNode, UiTimer } from '@macontrol/contracts';
import { sessionRunButtons, sessionStartButtons } from '../../helpers/session-card';
import type { ModuleContext } from '../../types/mac-module';

/** Сесія Awake йде / ні: за цією гілкою AppState перемикаються рядок стану і кнопки меню. */
const SESSION = 'sessions.awake';

/**
 * Пункти Awake в меню Dock. Поки сесія йде — «Не спить до HH:MM» (кінець зі стейту; безстрокова — «Не спить»),
 * «Стоп | Пауза», на паузі — застиглий залишок і «Стоп | Продовжити», як на картці сесії; без сесії — «Старт». Далі «Погасити екран зараз» і «Заблокувати
 * Mac», а «Повернути сон» — лише коли сон вимкнено поза сесією (`system.sleepBlockedOutside`).
 */
export function awakeDockMenu(ctx: ModuleContext): UiNode[] {
  const blocked = ctx.missingPermission('sleepControl');
  return [
    {
      id: 'status',
      type: 'timer',
      value: 'Не спить',
      untilCaption: 'Не спить до',
      show: showUnless(SESSION, 'null'),
      bind: defineProps<UiTimer>({ until: 'sessions.awake.until', remainingSeconds: 'sessions.awake.remainingSeconds' }),
    },
    ...sessionRunButtons({ module: 'awake', session: SESSION, id: 'run', stop: 'Стоп' }, blocked),
    ...sessionStartButtons('awake', 'idle', blocked),
    nowButtons(true),
    nowButtons(false),
    {
      id: 'restore-sleep',
      type: 'buttons',
      show: showWhen('system.sleepBlockedOutside', 'true'),
      buttons: [{ id: 'restore', label: 'Повернути сон', variant: 'plain', action: { module: 'awake', name: 'restoreSleep' } }],
    },
  ];
}

/** «Погасити» і «Заблокувати»: поки Mac офлайн — ті самі кнопки сірі (`system.online`). */
function nowButtons(online: boolean): UiButtons {
  return {
    id: online ? 'now' : 'now-offline',
    type: 'buttons',
    show: showWhen('system.online', online ? 'true' : 'false'),
    buttons: [
      { id: 'display-off', label: 'Погасити екран зараз', variant: 'plain', disabled: !online, action: { module: 'awake', name: 'displayOff' } },
      { id: 'lock', label: 'Заблокувати Mac', variant: 'plain', disabled: !online, action: { module: 'awake', name: 'lock' } },
    ],
  };
}
