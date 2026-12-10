import {
  STORE_DEFAULT_TTL_SECONDS,
  STORE_UI_MAX_BODY_BYTES,
  STORE_UI_MAX_PAGES,
  WEB_PORTAL_HTTP_ROUTES,
  type WebPortalManifest,
} from '@macontrol/contracts';

const NAMES: Record<WebPortalManifest['stage'], string> = {
  dev: 'MaControl (Dev)',
  preview: 'MaControl (Preview)',
  production: 'MaControl',
};

export function buildManifest(
  stage: WebPortalManifest['stage'],
  url: string,
  version: string,
  configured: boolean,
): WebPortalManifest {
  return {
    manifest: 1,
    project: 'macontrol',
    name: NAMES[stage],
    stage,
    url,
    version,
    store: configured && stage !== 'preview' ? {
      kind: 'http',
      routes: WEB_PORTAL_HTTP_ROUTES,
      limits: { bodyBytes: STORE_UI_MAX_BODY_BYTES, pages: STORE_UI_MAX_PAGES },
      ttlDays: STORE_DEFAULT_TTL_SECONDS / (24 * 3600),
    } : null,
    transports: [],
  };
}
