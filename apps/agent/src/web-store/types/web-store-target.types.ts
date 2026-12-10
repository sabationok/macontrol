import type { WebPortalHttpStore } from '@macontrol/contracts';

export interface WebStoreTarget {
  origin: string;
  store: WebPortalHttpStore;
}

export interface WebStoreErrorResponse {
  code?: string;
  message?: string;
}
