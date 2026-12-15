import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { isPlainRead } from '../src/index.ts';

test('plain reads allow only GET and HEAD on the listed paths, ignoring query strings', () => {
  for (const path of ['/api/ui/shell', '/api/ui/pages/home', '/api/ui/state', '/api/ui/live', '/api/auth/session']) {
    assert.equal(isPlainRead('GET', path), true, path);
    assert.equal(isPlainRead('HEAD', path + '?from=a/b'), true, path);
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) assert.equal(isPlainRead(method, path), false, method);
  }
});

test('other reads and ambiguous page paths require the channel', () => {
  for (const path of ['/api/ui/shellx', '/api/ui/live/', '/api/ui/events', '/api/auth/session/touch', '/api/channel/hello',
    '/api/ui/pages', '/api/ui/pages/', '/api/ui/pages/a/b', '/api/ui/pages/a%2Fb', '/api/ui/pages/..']) {
    assert.equal(isPlainRead('GET', path), false, path);
  }
});
