import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { pickStoreProvider } from '../store-provider.config.ts';

describe('pickStoreProvider', () => {
  it('takes STORE_PROVIDER when set', () => {
    assert.equal(pickStoreProvider({ STORE_PROVIDER: 'redis', VERCEL: '1' }), 'redis');
    assert.equal(pickStoreProvider({ STORE_PROVIDER: 'upstash' }), 'upstash');
  });
  it('defaults to upstash on Vercel and redis elsewhere', () => {
    assert.equal(pickStoreProvider({ VERCEL: '1' }), 'upstash');
    assert.equal(pickStoreProvider({}), 'redis');
  });
  it('throws on an unknown value', () => {
    assert.throws(() => pickStoreProvider({ STORE_PROVIDER: 'memcached' }), /STORE_PROVIDER/);
  });
});
