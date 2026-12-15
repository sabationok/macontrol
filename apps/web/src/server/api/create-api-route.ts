import type { NextRequest } from 'next/server';
import { HttpException, UiNotFoundException } from './http-exception.ts';
import { readBody } from './read-body.ts';

type Params = Record<string, string | string[]>;
type Step<T> = T | Promise<T>;
type Next = () => Promise<Response>;

export interface ApiContext<P extends Params, M> {
  req: NextRequest;
  params: P;
  query: URLSearchParams;
  body?: Record<string, unknown>;
  json: () => ReturnType<typeof readBody>;
  meta: M;
}

interface Interceptor<C> {
  match?: RegExp;
  onRequest?: (ctx: C) => Step<void>;
  onResponse?: (ctx: C, response: Response) => Step<Response | void>;
}

function filter(error: unknown): Response {
  if (error instanceof HttpException) {
    const { status, code, message } = error;
    const body = { statusCode: status, code, message };
    if (error instanceof UiNotFoundException) {
      return Response.json({ ...body, reason: message }, { status, headers: { 'Cache-Control': 'no-store' } });
    }
    return Response.json(body, { status });
  }
  console.error('[api]', error);
  return Response.json({ statusCode: 500, code: 'INTERNAL', message: 'Внутрішня помилка сервера' }, { status: 500 });
}

export function createApiRoute<P extends Params = {}, M = undefined>() {
  type Context = ApiContext<P, M>;
  const guards: Array<(ctx: Context) => Step<void>> = [];
  const middleware: Array<(ctx: Context, next: Next) => Step<Response>> = [];
  const interceptors: Interceptor<Context>[] = [];

  return {
    guard(fn: (ctx: Context) => Step<void>) {
      guards.push(fn);
      return this;
    },
    use(fn: (ctx: Context, next: Next) => Step<Response>) {
      middleware.push(fn);
      return this;
    },
    intercept(hooks: Interceptor<Context>) {
      interceptors.push(hooks);
      return this;
    },
    handle(handler: (ctx: Context) => Step<object>) {
      // Next's generated route checks inspect the last overload.
      function route(req: NextRequest, context?: { params?: Promise<P> }): Promise<Response>;
      function route(req: NextRequest, context: { params: Promise<P> }): Promise<Response>;
      async function route(req: NextRequest, context?: { params?: Promise<P> }): Promise<Response> {
        try {
          const url = new URL(req.url);
          let pending: ReturnType<typeof readBody> | undefined;
          const ctx: Context = {
            req, params: (await context?.params) ?? ({} as P), query: url.searchParams,
            meta: undefined as M, // Protected stacks populate this in their first guard.
            json: () => pending ??= readBody(req).then(body => ctx.body = body),
          };
          for (const guard of guards) await guard(ctx);

          async function run() {
            const segments = Object.values(ctx.params).find(Array.isArray);
            const path = segments?.join('/') ?? url.pathname.replace(/^\/(?:api\/)?/, '');
            const active = interceptors.filter(({ match }) => !match || path.search(match) >= 0);
            for (const hook of active) await hook.onRequest?.(ctx);
            const result = await handler(ctx);
            let response = result instanceof Response ? result : Response.json(result);
            for (const hook of active) response = await hook.onResponse?.(ctx, response) ?? response;
            return response;
          }

          const dispatch = async (index: number): Promise<Response> => {
            const fn = middleware[index];
            return fn ? fn(ctx, () => dispatch(index + 1)) : run();
          };
          return await dispatch(0);
        } catch (error) {
          return filter(error);
        }
      }
      return route;
    },
  };
}
