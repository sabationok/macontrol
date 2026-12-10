import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { StoreUiPublishBody, StoreUiPublishResponse, StoreUiRevs } from '@macontrol/contracts';
import { Subject, Subscription } from 'rxjs';
import { REDIS_PUBLISHER_UNAVAILABLE } from '../constants/ui-publisher';
import { describeWebStoreError, WebStoreError } from '../helpers/web-store-error';
import type { UiPublisher, UiPublishState } from '../types/ui-publisher.types';
import type { WebStoreTarget } from '../types/web-store-target.types';
import { WebPortalService } from './web-portal.service';
import { WebStoreService } from './web-store.service';

@Injectable()
export class HttpUiPublisher implements UiPublisher, OnModuleInit, OnModuleDestroy {
  readonly changed$ = new Subject<void>();
  private readonly _subs = new Subscription();
  private _target: WebStoreTarget | null = null;
  private _state: UiPublishState = { status: 'off', at: null, error: null };

  constructor(
    private readonly _store: WebStoreService,
    private readonly _portal: WebPortalService,
  ) {}

  get state(): UiPublishState {
    return this._state;
  }

  onModuleInit() {
    this._subs.add(this._store.changed$.subscribe(() => this._updateAvailability()));
    this._subs.add(this._portal.changed$.subscribe(() => this._updateAvailability()));
    this._updateAvailability();
  }

  onModuleDestroy() {
    this._subs.unsubscribe();
  }

  publish(body: StoreUiPublishBody): Promise<StoreUiRevs> {
    return this._run(async (target) => {
      const result = await this._store.request<StoreUiPublishResponse>('POST', target.store.routes.publish, body);
      return this._requireRevs(result?.revs);
    }, true);
  }

  revs(): Promise<StoreUiRevs> {
    return this._run(async (target) => this._requireRevs(
      await this._store.request<StoreUiRevs>('GET', target.store.routes.revs),
    ));
  }

  async dropAlive(): Promise<void> {
    if (!this._store.target || this._store.state.status !== 'connected') return;
    await this._run((target) => this._store.request('DELETE', target.store.routes.alive));
  }

  reportError(error: string | null): void {
    if (error === null && this._state.status !== 'error') return;
    this._set({ ...this._state, status: error === null ? 'ok' : 'error', error });
  }

  private _requireRevs(revs: StoreUiRevs | null | undefined): StoreUiRevs {
    if (!revs || !revs.pages || typeof revs.pages !== 'object' || Array.isArray(revs.pages) ||
      (revs.shell !== null && typeof revs.shell !== 'string') ||
      (revs.state !== null && typeof revs.state !== 'number')) {
      throw new WebStoreError(null, 0, 'Сайт повернув невірні ревізії Web UI');
    }
    return revs;
  }

  private async _run<T>(request: (target: WebStoreTarget) => Promise<T>, publish = false): Promise<T> {
    const target = this._store.target;
    if (!target) throw new WebStoreError(null, 0, this._state.error ?? 'Сховище Web UI не підключене');
    if (publish) this._set({ ...this._state, status: 'publishing', error: null });
    try {
      const result = await request(target);
      if (publish && this._store.target === target) {
        this._set({ status: 'ok', at: new Date().toISOString(), error: null });
      }
      return result;
    } catch (error) {
      if (this._store.target === target) {
        this.reportError(this._store.state.error ?? describeWebStoreError(error));
        void this._portal.refresh();
      }
      throw error;
    }
  }

  private _updateAvailability(): void {
    const target = this._store.target;
    const targetChanged = target !== this._target;
    this._target = target;
    if (!target || targetChanged) {
      const { manifest, error } = this._portal.state;
      const reason = manifest?.store?.kind === 'redis'
        ? REDIS_PUBLISHER_UNAVAILABLE
        : error ?? (manifest && !manifest.store ? 'Сховище на сайті не налаштоване' : null);
      this._set({ status: 'off', at: null, error: target ? null : reason });
    } else if (this._store.state.status === 'error') {
      this.reportError(this._store.state.error ?? 'Сховище Web UI не підключене');
    }
  }

  private _set(state: UiPublishState): void {
    const { status, at, error } = this._state;
    if (status === state.status && at === state.at && error === state.error) return;
    this._state = state;
    this.changed$.next();
  }
}
