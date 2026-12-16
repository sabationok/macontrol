import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { dataRequestKey } from '../src/data-key.ts';

const vectors = JSON.parse(readFileSync(new URL('../fixtures/data-request-key.json', import.meta.url), 'utf8'));

test('dataRequestKey: спільні вектори з Mac', () => {
  for (const v of vectors) assert.equal(dataRequestKey(v.source, v.query), v.key, v.key);
});
