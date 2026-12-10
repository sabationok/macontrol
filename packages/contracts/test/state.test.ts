import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { applyStatePatch, defineBind, defineProps, isShown, readStatePath, resolveBind, resolveNodeProps, showUnless, showWhen, type StateMessage } from '../src/state.ts';

const load = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/state/${name}.json`, import.meta.url), 'utf8')) as StateMessage;

test('patch застосовується без мутації і дає очікувані значення', () => {
  const full = load('full');
  const patch = load('patch');
  assert.equal(full.type, 'state.full');
  assert.equal(patch.type, 'state.patch');
  if (full.type !== 'state.full' || patch.type !== 'state.patch') return;
  assert.equal(patch.rev, full.rev + 1);
  const next = applyStatePatch(full.state, patch.ops);
  assert.equal(readStatePath(next, 'permissions.location'), 'granted');
  assert.equal(readStatePath(next, 'sessions.awake'), null);
  assert.equal(readStatePath(next, 'modules.awake.lowBatteryStop'), false);
  assert.equal(readStatePath(full.state, 'permissions.location'), 'notDetermined');
  assert.equal(next.system, full.state.system, 'незмінені гілки — ті самі обʼєкти');
});

test('resolveBind: мапа, boolean, null і fallback', () => {
  const full = load('full');
  if (full.type !== 'state.full') return;
  const bt = defineBind('switch', 'permissions.bluetooth', {
    granted: 'on', denied: 'off', notDetermined: 'off', restricted: 'disabled', requesting: 'pending',
  }, 'disabled');
  assert.equal(resolveBind(full.state, bt), 'on');
  assert.equal(resolveBind(full.state, defineBind('switch', 'system.muted', { true: 'on', false: 'off' }, 'disabled')), 'off');
  assert.equal(resolveBind(full.state, defineBind('status', 'sessions.sleeper', { null: 'idle' }, 'ok')), 'idle');
  assert.equal(resolveBind(full.state, { component: 'switch', path: 'nope.x', map: {}, fallback: 'disabled' }), 'disabled');
  assert.equal(resolveBind(full.state, { component: 'switch', path: 'system.volume', map: { '40': 'on' }, fallback: 'disabled' }), 'disabled');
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
  assert.equal(isShown(full.state, showWhen('sessions.awake', 'null')), false);
  assert.equal(isShown(full.state, showUnless('sessions.awake', 'null')), true);
  assert.equal(isShown(full.state, showWhen('sessions.sleeper', 'null')), true);
  assert.equal(isShown(full.state, showWhen('system.sleepBlocked', 'true')), true);
  assert.equal(isShown(full.state, { path: 'nope.x', when: ['true'] }), true);
  assert.equal(isShown(undefined, showWhen('sessions.awake', 'null')), true);
  // Сесії немає (гілка null): вузли фази не видно, `unless` — видно.
  assert.equal(isShown(full.state, showWhen('sessions.sleeper.phase', 'running')), false);
  assert.equal(isShown(full.state, showWhen('sessions.sleeper.phase', 'paused')), false);
  assert.equal(isShown(full.state, showUnless('sessions.sleeper.phase', 'running')), true);
});

test('resolveNodeProps: пропи зі стейту, стан перемикача, без стейту — як є', () => {
  const full = load('full');
  if (full.type !== 'state.full') return;
  const timer = { type: 'timer', value: 'Не спить', until: null as string | null, bind: defineProps<{ until: unknown; from: unknown }>({ until: 'sessions.awake.until', from: 'sessions.awake.startedAt' }) };
  const resolved = resolveNodeProps(timer, full.state) as typeof timer & { from?: string };
  assert.equal(resolved.until, '2026-11-27T21:00:00.000Z');
  assert.equal(resolved.from, '2026-11-27T19:00:00.000Z');
  assert.equal(timer.until, null, 'без мутації');
  assert.equal(resolveNodeProps(timer, undefined), timer);
  const sw = { type: 'switch', value: true, bind: defineBind('switch', 'modules.awake.lowBatteryStop', { true: 'on', false: 'off' }, 'off') };
  assert.equal(resolveNodeProps(sw, applyStatePatch(full.state, [{ path: 'modules.awake.lowBatteryStop', value: false }])).value, false);
  const row = { type: 'row', control: { type: 'switch', value: false }, bind: defineBind('switch', 'system.muted', { true: 'on', false: 'off' }, 'off') };
  assert.deepEqual(resolveNodeProps(row, applyStatePatch(full.state, [{ path: 'system.muted', value: true }])).control, { type: 'switch', value: true });  const select = { type: 'row', control: { type: 'select', value: 'none' }, bind: { value: 'live.traffic.network1Kind' } };
  assert.deepEqual(resolveNodeProps(select, applyStatePatch(full.state, [{ path: 'live.traffic.network1Kind', value: 'hotspot' }])).control, { type: 'select', value: 'hotspot' });
  assert.equal(resolveNodeProps(select, full.state).control, select.control, 'немає значення — як у layout');
  const both = { type: 'row', control: { type: 'select', value: 'auto' }, bind: defineProps<{ value: unknown; hint: unknown }>({ value: 'live.traffic.network1Cost', hint: 'live.traffic.network1CostHint' }) };
  const resolvedBoth = resolveNodeProps(both, applyStatePatch(full.state, [{ path: 'live.traffic.network1Cost', value: 'high' }, { path: 'live.traffic.network1CostHint', value: 'за видом — висока' }])) as typeof both & { hint?: string };
  assert.deepEqual(resolvedBoth.control, { type: 'select', value: 'high' });
  assert.equal(resolvedBoth.hint, 'за видом — висока');
});

test('dict: варіанти й доступні дії з довідників, поле форми зі стейту', () => {
  const state = {
    dicts: {
      options: { networkKind: [{ value: 'home', label: 'Домашня' }] },
      actions: {
        network: [
          { id: 'rename', label: 'Перейменувати', variant: 'default', action: { module: 't', name: 'r' }, form: { title: 'Назва', submit: 'OK', fields: [{ name: 'name', label: 'Назва', kind: 'text', bind: 'live.traffic.network{id}Own' }] } },
          { id: 'trust', label: 'Довірити', variant: 'accent', action: { module: 'w', name: 'add' } },
          { id: 'untrust', label: 'Не довіряти', variant: 'danger', action: { module: 'w', name: 'remove' } },
        ],
      },
    },
    live: { traffic: { network1Actions: ['rename', 'untrust'], network1Own: 'Дім' } },
  };
  const row = { type: 'row', control: { type: 'select', value: 'home', options: [] }, dict: { options: 'networkKind' } };
  assert.deepEqual((resolveNodeProps(row, state) as typeof row).control.options, [{ value: 'home', label: 'Домашня' }]);
  const section = { type: 'section', actions: [], dict: { actions: 'network', available: 'live.traffic.network1Actions', params: { id: 1 } } };
  const actions = (resolveNodeProps(section, state) as { actions: { id: string; action: { params?: object }; form?: { fields: { value?: string }[] } }[] }).actions;
  assert.deepEqual(actions[1].action.params, { id: 1 });
  assert.deepEqual(actions.map((a) => a.id), ['rename', 'untrust']);
  assert.equal(actions[0].form?.fields[0].value, 'Дім');
  const missing = { type: 'section', actions: [{ id: 'x' }], dict: { actions: 'nope' } };
  assert.deepEqual((resolveNodeProps(missing, state) as typeof missing).actions, [{ id: 'x' }], 'немає довідника — запасні з розмітки');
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
