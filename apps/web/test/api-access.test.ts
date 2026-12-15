import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { it } from 'node:test';
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server.js';
import { NextRequest } from 'next/server.js';

// Node runs these modules outside Next. Isolate the store and session verifier.
const modules: Record<string, string> = {
  '../stage-config.vercel': 'export const readStage = () => process.env.NEXT_PUBLIC_STAGE',
  '../store/store-http.vercel': 'export const cookieReader = null',
  '../store/store-service.vercel': 'export const storeService = null',
  '../web-login.vercel': "export const SESSION_COOKIE = 'session', isSessionValid = async value => value === 'valid'",
};
const hooks = registerHooks({
  resolve(name, context, next) {
    if (name === 'next/server') return next('next/server.js', context);
    if (name === '@/server/web-login.vercel') name = '../web-login.vercel';
    if (Object.hasOwn(modules, name)) {
      return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(modules[name]) };
    }
    if (name === '@/mocks/preview-stage') name = './mocks/preview-stage';
    if (name.startsWith('.') && !name.endsWith('.ts')) name += '.ts';
    return next(name, context);
  },
});
const { sessionRoute, previewOpenRoute } = await import('../src/server/api/stacks.ts');
const { config } = await import('../src/middleware.ts');
hooks.deregister();

for (const stage of ['dev', 'preview']) {
  for (const stack of [sessionRoute, previewOpenRoute]) {
    it(`${stack.name} checks session access on ${stage}`, async t => {
      const previous = process.env.NEXT_PUBLIC_STAGE;
      t.after(() => {
        if (previous === undefined) delete process.env.NEXT_PUBLIC_STAGE;
        else process.env.NEXT_PUBLIC_STAGE = previous;
      });
      process.env.NEXT_PUBLIC_STAGE = stage;
      const handler = stack().handle(() => ({}));
      for (const method of ['GET', 'HEAD', 'PUT']) {
        for (const cookie of ['', 'session=invalid', 'session=valid']) {
          const req = new NextRequest(stack === sessionRoute ? 'https://example.test/api/web-config' : 'https://example.test/api/ui/state', { method, headers: { cookie } });
          const response = await handler(req, { params: Promise.resolve({}) });
          const open = stage === 'preview' && (stack === previewOpenRoute || method !== 'PUT');
          assert.equal(response.status, open || cookie === 'session=valid' ? 200 : 401, `${method} ${cookie}`);
        }
      }
    });
  }
}

it('matches only protected hosted pages', () => {
  const matches = (url: string) => unstable_doesMiddlewareMatch({ config, nextConfig: {}, url });
  for (const url of ['/', '/app', '/app/settings']) assert.equal(matches(url), true, url);
  for (const url of ['/app/login', '/app/store', '/app/connect', '/api/ui/state', '/_next/x', '/icon.png']) {
    assert.equal(matches(url), false, url);
  }
});
