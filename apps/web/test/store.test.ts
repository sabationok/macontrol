import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mapResults, ownTtlLimit, planCommands, StoreRuleError, TOUCH_SCRIPT } from '../src/server/store/store-commands.ts';
import { hashPassword, isAdminValid, isLoopbackRedirect, pkceMatches, randomToken, sha256, signAdmin, verifyPassword } from '../src/server/store/store-crypto.ts';

const ROOT = 'macontrol:store:data:dev:';
const TTL = 90 * 24 * 3600;
const touch = (key: string) => ['EVAL', TOUCH_SCRIPT, 1, `${ROOT}${key}`, TTL, ownTtlLimit(TTL)];

describe('planCommands', () => {
  it('publishes only to the exact UI channel of the authenticated prefix', () => {
    const command = ['PUBLISH', 'dev:ui:events', '{}'];
    assert.deepEqual(planCommands([command], ROOT, TTL).pipeline, [command]);
    for (const channel of ['other:ui:events', 'dev:ui:events:x', 'ui:events', 'dev:*', ROOT + 'ui:events']) {
      assert.throws(() => planCommands([['publish', channel, '{}']], ROOT, TTL), { code: 'COMMAND_NOT_ALLOWED' });
    }
  });

  it('prefixes keys and adds EX to a plain SET', () => {
    const plan = planCommands([['set', 'a', 'v']], ROOT, TTL);
    assert.deepEqual(plan.pipeline, [['SET', `${ROOT}a`, 'v', 'EX', TTL]]);
  });

  it('keeps an explicit SET TTL', () => {
    const plan = planCommands([['SET', 'a', 'v', 'PX', 500]], ROOT, TTL);
    assert.deepEqual(plan.pipeline, [['SET', `${ROOT}a`, 'v', 'PX', 500]]);
  });

  it('touches keys after writes and reads, and maps result slots back', () => {
    const plan = planCommands([['HSET', 'h', 'f', 'v'], ['HGET', 'h', 'f']], ROOT, TTL);
    assert.deepEqual(plan.pipeline, [['HSET', `${ROOT}h`, 'f', 'v'], touch('h'), ['HGET', `${ROOT}h`, 'f'], touch('h')]);
    assert.deepEqual(mapResults([{ result: 1 }, { result: 1 }, { result: 'v' }, { result: 1 }], plan, ROOT), [{ result: 1 }, { result: 'v' }]);
  });

  it('touches every key of MGET, none of inspection or TTL commands', () => {
    assert.deepEqual(planCommands([['MGET', 'a', 'b']], ROOT, TTL).pipeline, [['MGET', `${ROOT}a`, `${ROOT}b`], touch('a'), touch('b')]);
    for (const cmd of [['TTL', 'a'], ['EXISTS', 'a'], ['DEL', 'a'], ['EXPIRE', 'a', 60], ['HEXPIRE', 'h', 60, 'FIELDS', 1, 'f']]) {
      assert.equal(planCommands([cmd], ROOT, TTL).pipeline.length, 1, String(cmd[0]));
    }
  });

  it('keeps an own short TTL: SET EX is not touched, KEEPTTL is', () => {
    assert.equal(planCommands([['SET', 'alive', '1', 'EX', 60]], ROOT, TTL).pipeline.length, 1);
    assert.deepEqual(planCommands([['SET', 'a', 'v', 'KEEPTTL']], ROOT, TTL).pipeline[1], touch('a'));
    assert.equal(ownTtlLimit(TTL), 24 * 3600);
    assert.equal(ownTtlLimit(24 * 3600), 12 * 3600);
  });

  it('prefixes every key of DEL / MGET', () => {
    assert.deepEqual(planCommands([['DEL', 'a', 'b']], ROOT, TTL).pipeline, [['DEL', `${ROOT}a`, `${ROOT}b`]]);
  });

  it('keeps SCAN inside the root and strips it from the answer', () => {
    const plan = planCommands([['SCAN', 0, 'MATCH', 'ui:*', 'COUNT', 99999]], ROOT, TTL);
    assert.deepEqual(plan.pipeline, [['SCAN', '0', 'MATCH', `${ROOT}ui:*`, 'COUNT', 1000]]);
    assert.deepEqual(mapResults([{ result: ['7', [`${ROOT}ui:a`]] }], plan, ROOT), [{ result: ['7', ['ui:a']] }]);
  });

  it('refuses commands outside the allowlist', () => {
    for (const name of ['KEYS', 'FLUSHALL', 'EVAL', 'CONFIG', 'PUBLISH', 'RENAME']) {
      assert.throws(() => planCommands([[name, 'x']], ROOT, TTL), (e) => e instanceof StoreRuleError && e.code === 'COMMAND_NOT_ALLOWED');
    }
  });

  it('refuses bad shapes, keys and sizes', () => {
    const bad = (commands: unknown) => assert.throws(() => planCommands(commands, ROOT, TTL), (e) => e instanceof StoreRuleError && e.code === 'BAD_REQUEST');
    bad([]);
    bad('GET a');
    bad([['GET']]);
    bad([['GET', '']]);
    bad([['GET', 'a\nb']]);
    bad([['GET', 'x'.repeat(513)]]);
    bad([['SET', 'a', { v: 1 }]]);
    bad([['SCAN', 0, 'MATCH']]);
    bad(Array.from({ length: 101 }, () => ['GET', 'a']));
  });
});

describe('store crypto', () => {
  it('hashes and verifies passwords', async () => {
    const hash = await hashPassword('correct horse battery');
    assert.match(hash, /^scrypt\$/);
    assert.equal(await verifyPassword('correct horse battery', hash), true);
    assert.equal(await verifyPassword('wrong horse battery', hash), false);
    assert.equal(await verifyPassword('x', 'garbage'), false);
  });

  it('checks PKCE S256', () => {
    const verifier = randomToken();
    assert.equal(pkceMatches(verifier, sha256(verifier)), true);
    assert.equal(pkceMatches(`${verifier}x`, sha256(verifier)), false);
  });

  it('accepts only loopback http redirects', () => {
    assert.equal(isLoopbackRedirect('http://127.0.0.1:52011/connect/callback'), true);
    assert.equal(isLoopbackRedirect('http://[::1]:52011/cb'), true);
    assert.equal(isLoopbackRedirect('http://localhost:4000/cb'), true);
    for (const uri of ['https://127.0.0.1/cb', 'http://evil.com/cb', 'http://127.0.0.1.evil.com/cb', 'http://user@127.0.0.1/cb', 'http://127.0.0.1/cb#x', 'nonsense']) {
      assert.equal(isLoopbackRedirect(uri), false, uri);
    }
  });

  it('signs the admin cookie per prefix and password hash', () => {
    const exp = Math.floor(Date.now() / 1000) + 60; // seconds
    const value = signAdmin('dev', 'hash-1', exp);
    assert.equal(isAdminValid(value, 'dev', 'hash-1'), true);
    assert.equal(isAdminValid(value, 'other', 'hash-1'), false);
    assert.equal(isAdminValid(value, 'dev', 'hash-2'), false, 'a password change invalidates the cookie');
    assert.equal(isAdminValid(value, 'dev', 'hash-1', (exp + 1) * 1000), false);
    assert.equal(isAdminValid(undefined, 'dev', 'hash-1'), false);
  });
});
