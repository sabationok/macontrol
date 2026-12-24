import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyDataValue, dataKey, dataPath, mergeDataQuery } from '../src/sdui/node-data.ts';

describe('mergeDataQuery', () => {
  it('ancestors from top to nearest, the node query wins', () => {
    const query = mergeDataQuery([{ app: 'a', period: 'day' }, { period: 'week' }], { source: 's', query: { part: 'x', app: 'b' } });
    assert.deepEqual(query, { app: 'b', period: 'week', part: 'x' });
  });

  it('inherit false keeps only the own query', () => {
    assert.deepEqual(mergeDataQuery([{ app: 'a' }], { source: 's', query: { part: 'x' }, inherit: false }), { part: 'x' });
  });

  it('skips missing filters', () => {
    assert.deepEqual(mergeDataQuery([undefined, { a: 1 }], { source: 's' }), { a: 1 });
  });
});

describe('dataKey / dataPath', () => {
  it('is canonical: order of keys does not matter', () => {
    assert.equal(dataKey('m.x', { b: 2, a: 'x' }), dataKey('m.x', { a: 'x', b: 2 }));
    assert.equal(dataKey('m.x', { b: 2, a: 'x' }), 'm.x?a=x&b=2');
    assert.equal(dataKey('m.x', {}), 'm.x');
  });

  it('drops non-finite numbers and encodes values', () => {
    assert.equal(dataPath('m.x', { a: 'a b', n: Number.NaN }), '/api/ui/data/m.x?a=a%20b');
  });
});

describe('applyDataValue', () => {
  it('null hides the node', () => {
    assert.equal(applyDataValue({ type: 'row', label: 'a' }, null), null);
  });

  it('object fields go over static props', () => {
    assert.deepEqual(applyDataValue({ type: 'row', label: 'a', value: '1' }, { value: '2' }), { type: 'row', label: 'a', value: '2' });
  });

  it('no value yet keeps the node as is', () => {
    const props = { type: 'row', label: 'a' };
    assert.equal(applyDataValue(props, undefined), props);
  });

  it('a non-object value is ignored', () => {
    const props = { type: 'row', label: 'a' };
    assert.equal(applyDataValue(props, 5), props);
  });
});
