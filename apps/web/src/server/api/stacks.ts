import type { NextRequest } from 'next/server';
import { isPreviewStage } from '../../mocks/preview-stage';
import { readStage } from '../stage-config.vercel';
import { isSessionValid, SESSION_COOKIE } from '../web-login.vercel';
import { HttpException } from './http-exception';
import { cookieReader } from '../store/store-http.vercel';
import { storeService } from '../store/store-service.vercel';
import { createApiRoute } from './create-api-route';

type Prefix = { prefix: string };
type Meta = Awaited<ReturnType<typeof storeService.requireAdmin>>;

export const publicRoute = <P extends Record<string, string | string[]> = {}>() => createApiRoute<P>();

export const storeAdminRoute = <P extends Prefix = Prefix>() =>
  createApiRoute<P, Meta>().guard(async ctx => {
    ctx.meta = await storeService.requireAdmin(ctx.params.prefix, cookieReader(ctx.req));
  });

export const storeTokenRoute = () =>
  createApiRoute<{}, Meta>().guard(async ctx => {
    ctx.meta = await storeService.requireToken(ctx.req.headers.get('authorization'));
  });

export function previewOnly() {
  if (readStage() !== 'preview') throw new HttpException(404, 'NOT_FOUND', 'Не знайдено');
}

export function notOnPreview() {
  if (readStage() === 'preview') throw new HttpException(404, 'NOT_FOUND', 'Не знайдено');
}

async function requireWebSession(req: NextRequest) {
  if (!(await isSessionValid(req.cookies.get(SESSION_COOKIE)?.value))) {
    throw new HttpException(401, 'UNAUTHORIZED', 'Потрібен вхід');
  }
}

export const sessionRoute = <P extends Record<string, string | string[]> = {}>() =>
  createApiRoute<P>().guard(({ req }) => {
    if (isPreviewStage() && (req.method === 'GET' || req.method === 'HEAD')) return;
    return requireWebSession(req);
  });

export const previewOpenRoute = <P extends Record<string, string | string[]> = {}>() =>
  createApiRoute<P>().guard(({ req }) => {
    if (!isPreviewStage()) return requireWebSession(req);
  });
