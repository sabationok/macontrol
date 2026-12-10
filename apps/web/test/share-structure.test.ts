import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { shareStructure } from '../src/sdui/share-structure.ts';

describe('shareStructure', () => {
  it('returns prev when everything is equal', () => {
    const prev = { a: [1, { b: 'x' }], c: null };
    assert.equal(shareStructure(prev, { a: [1, { b: 'x' }], c: null }), prev);
  });

  it('keeps unchanged siblings by reference and replaces only the changed path', () => {
    const prev = [{ id: 'a', v: 1 }, { id: 'b', v: 2 }];
    const next = shareStructure(prev, [{ id: 'a', v: 1 }, { id: 'b', v: 3 }]);
    assert.notEqual(next, prev);
    assert.equal(next[0], prev[0]);
    assert.deepEqual(next[1], { id: 'b', v: 3 });
  });

  it('treats an added or removed key as a change', () => {
    const prev: Record<string, number> = { a: 1 };
    assert.notEqual(shareStructure(prev, { a: 1, b: 2 }), prev);
    assert.notEqual(shareStructure({ a: 1, b: 2 } as Record<string, number>, { a: 1 }), prev);
  });

  it('a changed row is replaced, its sibling row and an untouched section stay the same objects', () => {
    const tree = [
      { id: 's1', type: 'section', children: [{ id: 'volume', type: 'row', value: 10 }, { id: 'host', type: 'row', value: 'Mac' }] },
      { id: 's2', type: 'section', children: [{ id: 'cpu', type: 'row', value: 3 }] },
    ];
    const next = shareStructure(tree, [
      { id: 's1', type: 'section', children: [{ id: 'volume', type: 'row', value: 11 }, { id: 'host', type: 'row', value: 'Mac' }] },
      { id: 's2', type: 'section', children: [{ id: 'cpu', type: 'row', value: 3 }] },
    ]);
    assert.notEqual(next[0], tree[0]);
    assert.notEqual(next[0].children[0], tree[0].children[0]);
    assert.equal(next[0].children[1], tree[0].children[1]);
    assert.equal(next[1], tree[1]);
  });
});
