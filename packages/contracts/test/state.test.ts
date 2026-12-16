import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { applyStatePatch, currentPower, defineBind, defineProps, isShown, readSetting, readStatePath, settingStatePath, resolveBind, resolveNodeProps, showUnless, showWhen, type StateMessage } from '../src/state.ts';

const load = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/state/${name}.json`, import.meta.url), 'utf8')) as StateMessage;

test('patch застосовується без мутації і дає очікувані значення', () => {
  const full = load('full');
  const patch = load('patch');
  assert.equal(full.type, 'state.full');
  assert.equal(patch.type, 'state.patch');
  if (full.type !== 'state.full' || patch.type !== 'state.patch') return;
  assert.equal(patch.rev, full.rev + 1);
  const next = applyStatePatch(full.state, patch.ops);
  assert.equal(readStatePath(next, 'permissions.system.location.state'), 'granted');
  assert.equal(readStatePath(next, 'awake.session'), null);
  assert.equal(readStatePath(next, 'sessions.active'), null);
  assert.equal(readStatePath(next, 'awake.settings.stop.battery'), 15);
  assert.equal(readStatePath(full.state, 'permissions.system.location.state'), 'notDetermined');
  assert.equal(readStatePath(next, 'mac'), readStatePath(full.state, 'mac'), 'незмінені гілки — ті самі обʼєкти');
});

test('resolveBind: мапа, boolean, null і fallback', () => {
  const full = load('full');
  if (full.type !== 'state.full') return;
  const bt = defineBind('switch', 'permissions.system.bluetooth.state', {
    granted: 'on', denied: 'off', notDetermined: 'off', restricted: 'disabled', requesting: 'pending',
  }, 'disabled');
  assert.equal(resolveBind(full.state, bt), 'on');
  assert.equal(resolveBind(full.state, defineBind('switch', 'media.live.muted', { true: 'on', false: 'off' }, 'disabled')), 'off');
  assert.equal(resolveBind(full.state, defineBind('status', 'sleep.session', { null: 'idle' }, 'ok')), 'idle');
  assert.equal(resolveBind(full.state, defineBind('status', 'mac.sleep.blockedBy', { null: 'idle', awake: 'ok', other: 'warn' }, 'idle')), 'ok');
  assert.equal(resolveBind(full.state, { component: 'switch', path: 'nope.x', map: {}, fallback: 'disabled' }), 'disabled');
  assert.equal(resolveBind(full.state, { component: 'switch', path: 'media.live.volume', map: { '40': 'on' }, fallback: 'disabled' }), 'disabled');
});

test('заборонені ключі в патчі відкидаються', () => {
  assert.throws(() => applyStatePatch({}, [{ path: '__proto__.polluted', value: 1 }]), /forbidden/);
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
  assert.equal(resolveBind({ a: 'x' }, { component: 'nav', path: 'a', map: { x: 'active' }, fallback: 'inactive' }), 'active');
  assert.equal(resolveBind({ a: 'toString' }, { component: 'nav', path: 'a', map: {}, fallback: 'inactive' }), 'inactive');
});

test('show: when / unless, null і обірваний шлях', () => {
  const full = load('full');
  if (full.type !== 'state.full') return;
  assert.equal(isShown(full.state, showWhen('awake.session', 'null')), false);
  assert.equal(isShown(full.state, showUnless('awake.session', 'null')), true);
  assert.equal(isShown(full.state, showWhen('sleep.session', 'null')), true);
  assert.equal(isShown(full.state, showWhen('sessions.active', 'awake')), true);
  assert.equal(isShown(full.state, showWhen('mac.sleep.blockedBy', 'awake', 'other')), true);
  assert.equal(isShown(full.state, { path: 'nope.x', when: ['true'] }), true);
  assert.equal(isShown(undefined, showWhen('awake.session', 'null')), true);
  // Сесії немає (гілка null): вузли фази не видно, `unless` — видно.
  assert.equal(isShown(full.state, showWhen('sleep.session.phase', 'running')), false);
  assert.equal(isShown(full.state, showWhen('sleep.session.phase', 'paused')), false);
  assert.equal(isShown(full.state, showUnless('sleep.session.phase', 'running')), true);
});

test('resolveNodeProps: пропи зі стейту, стан перемикача, без стейту — як є', () => {
  const full = load('full');
  if (full.type !== 'state.full') return;
  const timer = { type: 'timer', value: 'Не спить', until: null as string | null, bind: defineProps<{ until: unknown; from: unknown }>({ until: 'awake.session.until', from: 'awake.session.startedAt' }) };
  const resolved = resolveNodeProps(timer, full.state) as typeof timer & { from?: string };
  assert.equal(resolved.until, '2026-11-27T21:00:00.000Z');
  assert.equal(resolved.from, '2026-11-27T19:00:00.000Z');
  assert.equal(timer.until, null, 'без мутації');
  assert.equal(resolveNodeProps(timer, undefined), timer);
  const sw = { type: 'switch', value: true, bind: defineBind('switch', 'awake.settings.battery.dim', { true: 'on', false: 'off' }, 'off') };
  assert.equal(resolveNodeProps(sw, applyStatePatch(full.state, [{ path: 'awake.settings.battery.dim', value: true }])).value, true);
  const row = { type: 'row', control: { type: 'switch', value: false }, bind: defineBind('switch', 'media.live.muted', { true: 'on', false: 'off' }, 'off') };
  assert.deepEqual(resolveNodeProps(row, applyStatePatch(full.state, [{ path: 'media.live.muted', value: true }])).control, { type: 'switch', value: true });
  const select = { type: 'row', control: { type: 'select', value: 'none' }, bind: { value: 'traffic.view.networks.7.kind' } };
  assert.deepEqual(resolveNodeProps(select, applyStatePatch(full.state, [{ path: 'traffic.view.networks.7.kind', value: 'hotspot' }])).control, { type: 'select', value: 'hotspot' });
  assert.equal(resolveNodeProps(select, { traffic: { view: { networks: {} } } }).control, select.control, 'немає значення — як у layout');
  const both = { type: 'row', control: { type: 'select', value: 'auto' }, bind: defineProps<{ value: unknown; hint: unknown }>({ value: 'traffic.view.networks.7.cost', hint: 'traffic.view.networks.7.own' }) };
  const resolvedBoth = resolveNodeProps(both, applyStatePatch(full.state, [{ path: 'traffic.view.networks.7.cost', value: 'high' }, { path: 'traffic.view.networks.7.own', value: 'за видом — висока' }])) as typeof both & { hint?: string };
  assert.deepEqual(resolvedBoth.control, { type: 'select', value: 'high' });
  assert.equal(resolvedBoth.hint, 'за видом — висока');
});

test('налаштування: шлях, варіант живлення, null, сесія і чернетка, лист з дітьми', () => {
  const full = load('full');
  if (full.type !== 'state.full') return;
  const state = full.state;
  assert.equal(settingStatePath({ module: 'awake', key: 'stop.battery' }), 'awake.settings.stop.battery');
  assert.equal(settingStatePath({ module: 'awake', key: 'duration', power: 'battery' }), 'awake.settings.duration.battery');
  assert.equal(settingStatePath({ module: 'awake', key: 'duration', power: 'current' }), 'awake.settings.duration.ac', 'без стейту — ac');
  assert.equal(settingStatePath({ module: 'awake', key: 'duration', power: 'current', target: 'session' }, state), 'awake.session.settings.duration.battery');
  assert.equal(currentPower(state), 'battery');
  assert.equal(currentPower({ mac: { power: { source: 'unknown' } } }), 'ac');
  assert.equal(currentPower(undefined), 'ac');
  assert.deepEqual(readSetting(state, { module: 'awake', key: 'duration', power: 'current' }), { value: 60 });
  assert.deepEqual(readSetting(state, { module: 'awake', key: 'duration', power: 'ac' }), { value: 120 });
  // `null` — значення, не «немає».
  assert.deepEqual(readSetting(state, { module: 'awake', key: 'display.off', power: 'ac' }), { value: null });
  assert.equal(readSetting(state, { module: 'awake', key: 'nope', power: 'ac' }), undefined);
  // Сесія йде: `session.settings` і підпис; сесії немає: `draft.settings`.
  assert.deepEqual(readSetting(state, { module: 'awake', key: 'duration', target: 'session', power: 'current' }), { value: 90, hint: '2 год — за замовчуванням' });
  const idle = applyStatePatch(state, [{ path: 'awake.session', value: null }]);
  assert.deepEqual(readSetting(idle, { module: 'awake', key: 'duration', target: 'session', power: 'current' }), { value: 60, hint: '2 год — за замовчуванням' });
  assert.equal(readSetting(state, { module: 'awake', key: 'duration', power: 'ac' })?.hint, undefined, 'підпис лише в налаштуванні сесії');
  // Поля чернетки: `<m>.draft.<rest>`, не `<m>.settings.draft.<rest>`.
  assert.equal(settingStatePath({ module: 'awake', key: 'draft.mode' }), 'awake.draft.mode');
  assert.equal(settingStatePath({ module: 'awake', key: 'draft.start.lock' }), 'awake.draft.start.lock');
  assert.deepEqual(readSetting(state, { module: 'awake', key: 'draft.mode' }), { value: 'duration' });
  assert.equal(readSetting(state, { module: 'awake', key: 'draft.nope' }), undefined);
  // Лист з дітьми: значення перемикача — `on`.
  assert.deepEqual(readSetting(state, { module: 'telegram', key: 'events.ending.awake' }), { value: true });
  assert.deepEqual(readSetting(state, { module: 'telegram', key: 'events.ending.awake.lead' }), { value: 15 });
  // Вузли: select з `null` дає `'null'` на дроті, switch — boolean.
  const select = { type: 'select', module: 'awake', key: 'display.off', power: 'ac', options: [] };
  assert.equal((resolveNodeProps(select, state) as typeof select & { value?: string }).value, 'null');
  const sw = { type: 'switch', module: 'telegram', key: 'events.ending.awake' };
  assert.equal((resolveNodeProps(sw, state) as typeof sw & { value?: boolean }).value, true);
  const row = { type: 'row', control: { type: 'select', setting: { module: 'awake', key: 'duration', power: 'current' as const }, options: [] } };
  assert.equal((resolveNodeProps(row, state) as { control: { value?: string } }).control.value, '60');
  const timeRow = { type: 'row', control: { type: 'time', setting: { module: 'awake', key: 'start' }, value: '00:00' } };
  assert.equal((resolveNodeProps(timeRow, { awake: { settings: { start: '08:45' } } }) as { control: { value?: string } }).control.value, '08:45');
});

test('dict: варіанти й доступні дії з `<m>.options` / `<m>.actions`, поле форми зі стейту', () => {
  const state = {
    traffic: {
      options: { networkKind: [{ value: 'home', label: 'Домашня' }] },
      actions: {
        network: [
          { id: 'rename', label: 'Перейменувати', variant: 'default', action: { module: 't', name: 'r' }, form: { title: 'Назва', submit: 'OK', fields: [{ name: 'name', label: 'Назва', kind: 'text', bind: 'traffic.view.networks.{id}.own' }] } },
          { id: 'restore', label: 'Відновити', variant: 'accent', action: { module: 't', name: 'restore' } },
          { id: 'archive', label: 'Архівувати', variant: 'danger', action: { module: 't', name: 'archive' } },
        ],
      },
      view: { networks: { 1: { actions: ['rename', 'archive'], own: 'Дім' } } },
    },
  };
  const row = { type: 'row', control: { type: 'select', value: 'home', options: [] }, dict: { options: 'traffic.networkKind' } };
  assert.deepEqual((resolveNodeProps(row, state) as typeof row).control.options, [{ value: 'home', label: 'Домашня' }]);
  const section = { type: 'section', actions: [], dict: { actions: 'traffic.network', available: 'traffic.view.networks.1.actions', params: { id: 1 } } };
  const actions = (resolveNodeProps(section, state) as { actions: { id: string; action: { params?: object }; form?: { fields: { value?: string }[] } }[] }).actions;
  assert.deepEqual(actions[1].action.params, { id: 1 });
  assert.deepEqual(actions.map((a) => a.id), ['rename', 'archive']);
  assert.equal(actions[0].form?.fields[0].value, 'Дім');
  const missing = { type: 'section', actions: [{ id: 'x' }], dict: { actions: 'traffic.nope' } };
  assert.deepEqual((resolveNodeProps(missing, state) as typeof missing).actions, [{ id: 'x' }], 'немає довідника — запасні з розмітки');
  const malformed = { type: 'section', actions: [{ id: 'x' }], dict: { actions: 'nodot' } };
  assert.deepEqual((resolveNodeProps(malformed, state) as typeof malformed).actions, [{ id: 'x' }]);
});

test('item ops change one record of an array by id', () => {
  const state = { live: { nearby: [{ id: 'phone', rssi: -50 }, { id: 'buds', rssi: -70, name: 'AirPods' }] } };
  const set = applyStatePatch(state, [{ op: 'item.set', path: 'live.nearby', id: 'buds', set: { rssi: -75, name: null } }]);
  assert.deepEqual(set.live.nearby, [{ id: 'phone', rssi: -50 }, { id: 'buds', rssi: -75 }]);
  assert.equal(set.live.nearby[0], state.live.nearby[0]);
  const added = applyStatePatch(set, [{ op: 'item.add', path: 'live.nearby', item: { id: 'watch', rssi: -60 }, index: 1 }]);
  assert.deepEqual(added.live.nearby.map((item) => item.id), ['phone', 'watch', 'buds']);
  const removed = applyStatePatch(added, [{ op: 'item.remove', path: 'live.nearby', id: 'phone' }]);
  assert.deepEqual(removed.live.nearby.map((item) => item.id), ['watch', 'buds']);
});
