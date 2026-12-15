import assert from 'node:assert/strict';
import { it } from 'node:test';
import { NextRequest } from 'next/server.js';
import { createApiRoute } from '../src/server/api/create-api-route.ts';
import { HttpException } from '../src/server/api/http-exception.ts';
import { StoreRuleError } from '../src/server/store/store-commands.ts';

const request = () => new NextRequest('https://example.test/api/proxy/auth/login?q=1');
const context = { params: Promise.resolve({ path: ['auth', 'login'] }) };

it('defaults params to an empty object without a route context', async () => {
  const route = createApiRoute().handle(({ params }) => params);
  const response = await route(request());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {});
});

it('defaults params to an empty object when params is undefined', async () => {
  const route = createApiRoute().handle(({ params }) => params);
  const response = await route(request(), { params: undefined });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {});
});

it('runs guards first, wraps matched hooks in middleware and serializes objects', async () => {
  const calls: string[] = [];
  const route = createApiRoute<{ path: string[] }>()
    .intercept({
      match: /^auth\//,
      onRequest() { calls.push('request'); },
      onResponse(_, response) {
        calls.push('response');
        response.headers.set('x-test', 'yes');
      },
    })
    .intercept({
      match: /^other\//,
      onRequest() { assert.fail(); },
      onResponse() { assert.fail(); },
    })
    .use(async (_, next) => {
      calls.push('before');
      const response = await next();
      calls.push('after');
      return response;
    })
    .guard(async () => { calls.push('guard'); })
    .handle(({ query, params }) => {
      calls.push('handler');
      return { q: query.get('q'), path: params.path };
    });
  const result = await route(request(), context);
  assert.deepEqual(calls, ['guard', 'before', 'request', 'handler', 'response', 'after']);
  assert.equal(result.headers.get('x-test'), 'yes');
  assert.deepEqual(await result.json(), { q: '1', path: ['auth', 'login'] });
});

it('filters guard exceptions without exposing details or reading the body', async () => {
  const req = new NextRequest(request().url, { method: 'POST', body: 'invalid' });
  const route = createApiRoute()
    .guard(() => { throw new HttpException(403, 'DENIED', 'Denied', { private: true }); })
    .handle(() => assert.fail());
  const result = await route(req, context);
  assert.equal(req.bodyUsed, false);
  assert.equal(result.status, 403);
  assert.deepEqual(await result.json(), { statusCode: 403, code: 'DENIED', message: 'Denied' });
});

it('preserves store rule codes', async () => {
  const route = createApiRoute().handle(() => { throw new StoreRuleError('COMMAND_NOT_ALLOWED', 'Denied'); });
  const result = await route(request(), context);
  assert.equal(result.status, 400);
  assert.deepEqual(await result.json(), { statusCode: 400, code: 'COMMAND_NOT_ALLOWED', message: 'Denied' });
});

it('logs an unexpected failure once and hides its message and stack', async t => {
  const log = t.mock.method(console, 'error', () => {});
  const route = createApiRoute().handle(async () => { throw new Error('private'); });
  const result = await route(request(), context);
  assert.equal(log.mock.callCount(), 1);
  assert.equal(result.status, 500);
  assert.deepEqual(await result.json(), { statusCode: 500, code: 'INTERNAL', message: 'Внутрішня помилка сервера' });
});

it('passes an open stream through untouched while running response hooks', async () => {
  const stream = new ReadableStream();
  const response = new Response(stream, { headers: { 'content-type': 'text/event-stream' } });
  const route = createApiRoute()
    .intercept({ onResponse(_, res) { res.headers.set('x-hook', 'yes'); } })
    .handle(() => response);
  const result = await route(request(), context);
  assert.equal(result, response);
  assert.equal(result.body, stream);
  assert.equal(stream.locked, false);
  assert.equal(result.headers.get('x-hook'), 'yes');
  await stream.cancel();
});

it('caches JSON per request and enforces the store body limit', async () => {
  const route = createApiRoute().handle(async ctx => {
    const body = await ctx.json();
    assert.equal(body, await ctx.json());
    assert.equal(body, ctx.body);
    return body;
  });
  const post = (body: string) => route(new NextRequest(request().url, { method: 'POST', body }), context);
  assert.deepEqual(await (await post('{"ok":true}')).json(), { ok: true });
  assert.equal((await post('[]')).status, 400);
  assert.equal((await post('x'.repeat(1024 * 1024 + 1))).status, 413);
});
