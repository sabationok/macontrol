// Перевірка типів bind: `tsc -p contracts`. Кожен @ts-expect-error мусить бути помилкою.
import { defineBind, defineValueBind, showUnless, showWhen, type StatePath } from '../src/state.ts';

defineBind('switch', 'permissions.system.bluetooth.state', {
  granted: 'on', denied: 'off', notDetermined: 'off', restricted: 'disabled', requesting: 'pending',
}, 'disabled');

// @ts-expect-error — пропущено 'requesting': мапа мусить покрити кожне значення
defineBind('switch', 'permissions.system.bluetooth.state', { granted: 'on', denied: 'off', notDetermined: 'off', restricted: 'off' }, 'off');

// @ts-expect-error — 'active' не стан switch
defineBind('switch', 'permissions.system.location.state', { granted: 'active', denied: 'off', notDetermined: 'off', restricted: 'off', requesting: 'pending' }, 'off');

// @ts-expect-error — шляху немає в AppState
defineBind('status', 'permissions.camera', {}, 'idle');

defineBind('switch', 'media.live.muted', { true: 'on', false: 'off' }, 'disabled');
defineBind('status', 'sessions.active', { null: 'idle', awake: 'ok', sleep: 'ok' }, 'ok');
defineBind('status', 'awake.session', { null: 'idle' }, 'ok');
defineBind('switch', 'awake.settings.battery.dim', { true: 'on', false: 'off' }, 'disabled');
defineBind('status', 'permissions.system.thermalRead.state', { granted: 'ok', missing: 'warn' }, 'idle');

defineValueBind('media.live.volume');
// @ts-expect-error — шляху немає
defineValueBind('media.live.fanSpeed');
// Глибина 7: awake.session.settings.display.off.battery
defineValueBind('awake.session.settings.display.off.battery');
defineValueBind('traffic.view.networks.7.name');

showWhen('awake.session', 'null');
showUnless('mac.lid.closed', 'false');
showWhen('mac.sleep.blockedBy', 'awake', 'other', 'null');
// @ts-expect-error — у mac.sleep.blockedBy немає значення 'yes'
showWhen('mac.sleep.blockedBy', 'yes');
// @ts-expect-error — шляху немає
showWhen('sessions.nap', 'null');

// Шлях сягає глибини 7.
export const deep: StatePath = 'awake.draft.settings.display.off.ac';

// Час сесії: день і хвилини кінця — шляхи стейту, значення контролу `choice`, підпис підтвердження від сервера.
defineValueBind('awake.view.endDay');
defineValueBind('sleep.view.endIn');
export const sessionTimeControl: import('../src/ui.ts').UiControl = {
  type: 'choice',
  options: [{ id: 'm15', label: '+15 хв', action: { module: 'awake', name: 'extend', params: { minutes: 15 } } }],
};
export const timeInput: import('../src/ui.ts').UiInput['confirmLabel'] = 'Зберегти';
export const timeField: import('../src/ui.ts').UiFormField['confirmLabel'] = 'Обрати';
