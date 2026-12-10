import type { WebPortalCheckStatus, WebPortalManifest } from '@macontrol/contracts';

export interface WebPortalState {
  origin: string | null;
  custom: string | null;
  status: WebPortalCheckStatus | null;
  checkedAt: string | null;
  error: string | null;
  manifest: WebPortalManifest | null;
}

export interface WebPortalManifestCheck {
  status: 'ok' | 'unreachable' | 'invalid';
  error: string | null;
  manifest: WebPortalManifest | null;
  etag: string | null;
}
