import { Inject, Injectable, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { isWebPortalManifest, normalizePortalDomain, WEB_PORTAL_MANIFEST_PATH } from '@macontrol/contracts';
import { Subject } from 'rxjs';
import { AGENT_CONFIG, AgentConfig } from '../../config/agent-config';
import { WEB_PORTAL_REFRESH_MS } from '../constants/web-portal';
import { WEB_STORE_TIMEOUT_MS } from '../constants/web-store';
import { describeWebStoreError, WebStoreError } from '../helpers/web-store-error';
import type { WebPortalManifestCheck, WebPortalState } from '../types/web-portal-state.types';

@Injectable()
export class WebPortalService implements OnApplicationBootstrap, OnModuleDestroy {
  readonly changed$ = new Subject<void>();
  readonly defaultOrigin: string | null;
  private _state: WebPortalState;
  private _etag: string | null = null;
  private _timer: NodeJS.Timeout | null = null;
  private _refreshing: Promise<void> | null = null;
  private _domainChange = 0;
  private _destroyed = false;

  constructor(@Inject(AGENT_CONFIG) config: AgentConfig) {
    this.defaultOrigin = normalizePortalDomain(config.webUrl ?? '');
    this._state = {
      origin: this.defaultOrigin, custom: null, status: null, checkedAt: null, error: null, manifest: null,
    };
  }

  get state(): WebPortalState {
    return this._state;
  }

  onApplicationBootstrap() {
    void this.refresh();
    this._timer = setInterval(() => void this.refresh(), WEB_PORTAL_REFRESH_MS);
  }

  onModuleDestroy() {
    this._destroyed = true;
    if (this._timer) clearInterval(this._timer);
  }

  refresh(): Promise<void> {
    if (this._destroyed || !this._state.origin) return Promise.resolve();
    if (this._refreshing) return this._refreshing;
    const origin = this._state.origin;
    const pending = this._check(origin).then((result) => {
      if (!this._destroyed && this._refreshing === pending) this._apply(origin, this._state.custom, result);
    }).finally(() => {
      if (this._refreshing === pending) this._refreshing = null;
    });
    this._refreshing = pending;
    this._state = { ...this._state, status: 'checking' };
    this.changed$.next();
    return pending;
  }

  async setDomain(input: string | null, force = false): Promise<void> {
    const custom = input === null ? null : normalizePortalDomain(input);
    if (input !== null && custom === null) throw new WebStoreError(null, 400, 'Невірна адреса');
    const change = ++this._domainChange;
    const origin = custom ?? this.defaultOrigin;
    const result = origin === null ? null : await this._check(origin);
    if (result && result.status !== 'ok' && !force) {
      throw new WebStoreError(null, 0, result.error ?? 'Не вдалося прочитати маніфест сайту');
    }
    if (this._destroyed || change !== this._domainChange) return;
    this._refreshing = null;
    // TODO(settings): persist as webui.settings.store.domain when the lead session wires the «Веб» config
    this._apply(origin, custom, result);
  }

  private async _check(origin: string): Promise<WebPortalManifestCheck> {
    const sameOrigin = origin === this._state.origin;
    const manifest = sameOrigin ? this._state.manifest : null;
    const etag = sameOrigin ? this._etag : null;
    try {
      const response = await fetch(`${origin}${WEB_PORTAL_MANIFEST_PATH}`, {
        headers: etag ? { 'If-None-Match': etag } : undefined,
        signal: AbortSignal.timeout(WEB_STORE_TIMEOUT_MS),
        redirect: 'error',
      });
      if (response.status === 304 && manifest) {
        return { status: 'ok', error: null, manifest, etag: response.headers.get('etag') ?? etag };
      }
      if (!response.ok) throw new WebStoreError(null, response.status, `HTTP ${response.status}`);
      const data: unknown = await response.json().catch((error: unknown) => {
        if (error instanceof SyntaxError) return null;
        throw error;
      });
      if (isWebPortalManifest(data)) {
        return { status: 'ok', error: null, manifest: data, etag: response.headers.get('etag') };
      }
      return { status: 'invalid', error: 'Невідомий формат маніфесту сайту', manifest: null, etag: null };
    } catch (error) {
      return { status: 'unreachable', error: describeWebStoreError(error), manifest, etag };
    }
  }

  private _apply(origin: string | null, custom: string | null, result: WebPortalManifestCheck | null): void {
    this._etag = result?.etag ?? null;
    this._state = {
      origin,
      custom,
      status: result?.status ?? null,
      checkedAt: result ? new Date().toISOString() : null,
      error: result?.error ?? null,
      manifest: result?.manifest ?? null,
    };
    this.changed$.next();
  }
}
