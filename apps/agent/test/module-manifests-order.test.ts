import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_MODULE_ORDER, sortByManifestsOrder } from '../src/modules/constants/module-order';

test('the manifests order equals DEFAULT_MODULE_ORDER whatever order the providers come in', () => {
  const shuffled = [...DEFAULT_MODULE_ORDER].reverse().map((id) => ({ id }));
  assert.deepEqual(sortByManifestsOrder(shuffled).map((module) => module.id), DEFAULT_MODULE_ORDER);
});

test('a module outside the list goes last, in the order it came', () => {
  const sorted = sortByManifestsOrder([{ id: 'zzz' }, { id: 'guard' }, { id: 'awake' }, { id: 'aaa' }]);
  assert.deepEqual(sorted.map((module) => module.id), ['awake', 'guard', 'zzz', 'aaa']);
});
