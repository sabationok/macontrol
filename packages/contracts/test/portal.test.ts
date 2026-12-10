import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { isWebPortalManifest, normalizePortalDomain, WEB_PORTAL_HTTP_ROUTES } from '../src/portal.ts';
import { STORE_UI_MAX_BODY_BYTES, STORE_UI_MAX_PAGES } from '../src/store.ts';

const httpManifest = {
  manifest: 1,
  project: 'macontrol',
  name: 'MaControl (Dev)',
  stage: 'dev',
  url: 'https://macontrol-dev.vercel.app',
  version: '1.0.0',
  store: {
    kind: 'http',
    routes: WEB_PORTAL_HTTP_ROUTES,
    limits: { bodyBytes: STORE_UI_MAX_BODY_BYTES, pages: STORE_UI_MAX_PAGES },
    ttlDays: 7,
  },
  transports: [{ type: 'relay', provider: 'webhooxy', enabled: false }],
};

test('isWebPortalManifest: HTTP, Redis або відсутнє сховище', () => {
  assert.equal(isWebPortalManifest(httpManifest), true);
  assert.equal(isWebPortalManifest({ ...httpManifest, store: { kind: 'redis', provider: 'upstash' } }), true);
  assert.equal(isWebPortalManifest({ ...httpManifest, store: null }), true);
});

test('isWebPortalManifest: перевіряє вкладені поля', () => {
  const { kind, limits, routes, ttlDays } = httpManifest.store;
  assert.equal(isWebPortalManifest({ ...httpManifest, store: { kind, limits, ttlDays } }), false);
  assert.equal(isWebPortalManifest({
    ...httpManifest,
    store: { kind, limits, ttlDays, routes: { ...routes, publish: 'api/store/ui' } },
  }), false);
  assert.equal(isWebPortalManifest({ ...httpManifest, store: { kind, limits, routes, ttlDays: '7' } }), false);
  assert.equal(isWebPortalManifest({ ...httpManifest, stage: 'staging' }), false);
  assert.equal(isWebPortalManifest({
    ...httpManifest,
    transports: [{ type: 'unknown', provider: 'webhooxy', enabled: true }],
  }), false);
});

test('normalizePortalDomain: повертає origin сайту', () => {
  assert.equal(normalizePortalDomain('  macontrol-dev.vercel.app  '), 'https://macontrol-dev.vercel.app');
  assert.equal(normalizePortalDomain('https://EXAMPLE.com/app?mode=dev#status'), 'https://example.com');
  assert.equal(normalizePortalDomain('example.com:8443'), 'https://example.com:8443');
  assert.equal(normalizePortalDomain('http://localhost:3000/api/manifest'), 'http://localhost:3000');
  assert.equal(normalizePortalDomain('http://127.0.0.1/'), 'http://127.0.0.1');
});

test('normalizePortalDomain: відхиляє некоректні адреси', () => {
  for (const bad of [
    '', 'not a host', '/app', '//example.com', 'https://', 'https:///example.com',
    'https://user@example.com', 'https://example.com:99999', 'ftp://example.com',
    'http://example.com', 'http://localhost.example.com', 'http://127.1',
  ]) {
    assert.equal(normalizePortalDomain(bad), null, bad);
  }
});
