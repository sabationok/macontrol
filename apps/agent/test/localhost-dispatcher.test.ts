import assert from 'node:assert/strict';
import dns from 'node:dns';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { getGlobalDispatcher, setGlobalDispatcher } from 'undici';
import { installLocalhostDispatcher } from '../src/common/localhost-dispatcher';

test('fetch routes localhost names to IPv4 and delegates other names to DNS', async (t) => {
  const previous = getGlobalDispatcher();
  const server = createServer((_, response) => response.end());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  installLocalhostDispatcher();
  const dispatcher = getGlobalDispatcher();
  t.after(async () => {
    setGlobalDispatcher(previous);
    server.close();
    await dispatcher.destroy();
  });

  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const lookup = t.mock.method(dns, 'lookup', () => { throw new Error('DNS called'); });
  for (const host of ['anything.localhost', 'localhost']) {
    const response = await fetch(`http://${host}:${address.port}/`);
    assert.equal(response.status, 200);
    await response.text();
  }
  assert.equal(lookup.mock.callCount(), 0);
  await assert.rejects(fetch('http://example.invalid/'));
  assert.equal(lookup.mock.calls[0].arguments[0], 'example.invalid');
});
