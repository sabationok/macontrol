/**
 * Маніфест сайту Web UI, доступний через `GET /api/manifest`.
 * Публічний і не містить секретів. Специфікація: `docs/webui-store-http-spec.md` §1а.
 */
export interface WebPortalManifest {
  manifest: 1;
  project: 'macontrol';
  name: string;
  stage: 'dev' | 'production' | 'preview';
  url: string;
  version: string;
  store: WebPortalStore | null;
  transports: WebPortalTransport[];
}

export interface WebPortalHttpStore {
  kind: 'http';
  routes: { token: string; publish: string; revs: string; alive: string };
  limits: { bodyBytes: number; pages: number };
  ttlDays: number;
}

export interface WebPortalRedisStore {
  kind: 'redis';
  provider: 'upstash';
}

export type WebPortalStore = WebPortalHttpStore | WebPortalRedisStore;
export type WebPortalStoreKind = WebPortalStore['kind'];

export type WebPortalTransportType = 'relay' | 'tunnel' | 'proxy' | 'privateNetwork';

export interface WebPortalTransport {
  type: WebPortalTransportType;
  provider: string;
  enabled: boolean;
}

export const WEB_PORTAL_MANIFEST_PATH = '/api/manifest';
export const WEB_PORTAL_HTTP_ROUTES: WebPortalHttpStore['routes'] = {
  token: '/api/store/token',
  publish: '/api/store/ui',
  revs: '/api/store/ui/revs',
  alive: '/api/store/ui/alive',
};

export type WebPortalCheckStatus = 'ok' | 'checking' | 'unreachable' | 'invalid';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStore(value: unknown): value is WebPortalStore {
  if (!isRecord(value)) return false;
  if (value.kind === 'redis') return value.provider === 'upstash';
  if (value.kind !== 'http') return false;

  const { routes, limits, ttlDays } = value;
  return isRecord(routes) &&
    [routes.token, routes.publish, routes.revs, routes.alive]
      .every((route) => typeof route === 'string' && route.startsWith('/')) &&
    isRecord(limits) &&
    Number.isFinite(limits.bodyBytes) &&
    Number.isFinite(limits.pages) &&
    Number.isFinite(ttlDays);
}

function isTransport(value: unknown): value is WebPortalTransport {
  return isRecord(value) &&
    (value.type === 'relay' || value.type === 'tunnel' || value.type === 'proxy' || value.type === 'privateNetwork') &&
    typeof value.provider === 'string' &&
    typeof value.enabled === 'boolean';
}

/** Перевіряє форму маніфесту, отриманого від сайту. */
export function isWebPortalManifest(value: unknown): value is WebPortalManifest {
  return isRecord(value) &&
    value.manifest === 1 &&
    value.project === 'macontrol' &&
    typeof value.name === 'string' &&
    (value.stage === 'dev' || value.stage === 'production' || value.stage === 'preview') &&
    typeof value.url === 'string' &&
    typeof value.version === 'string' &&
    (value.store === null || isStore(value.store)) &&
    Array.isArray(value.transports) &&
    value.transports.every(isTransport);
}

/** Повертає origin сайту. HTTP дозволено лише для localhost і 127.0.0.1. */
export function normalizePortalDomain(input: string): string | null {
  const domain = input.trim();
  if (!domain || /[\s\\]/.test(domain)) return null;

  const hasScheme = /^https?:\/\//i.test(domain);
  if (!hasScheme && /[/?#]/.test(domain)) return null;

  const address = hasScheme ? domain : `https://${domain}`;
  const authority = address.match(/^https?:\/\/([^/?#]+)/i)?.[1];
  if (!authority || authority.includes('@')) return null;

  try {
    const url = new URL(address);
    if (url.protocol === 'http:' && !/^(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(authority)) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}
