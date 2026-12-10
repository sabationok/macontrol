import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { STORE_UI_MAX_BODY_BYTES, STORE_UI_MAX_PAGES } from '@macontrol/contracts';
import type { StoreUiPublishBody, StoreUiRevs } from '@macontrol/contracts';
import { auditTime, Subscription } from 'rxjs';
import { AppStateService } from '../../app-state/services/app-state.service';
import { ModulesService } from '../../modules/modules.service';
import { WEB_UI_MODULE } from '../../web-ui/constants/web-ui';
import { HEARTBEAT_OFF } from '../../web-ui/constants/web-ui-settings';
import { describeWebStoreError, UI_PUBLISHER, WebStoreError, WebStoreService, type UiPublisher } from '../../web-store';
import { UI_PUBLISH_RETRY_MS, UI_STATE_EVERY_MS } from '../constants/ui-sync';
import type { UiPageChange, UiSyncPart } from '../types/ui-sync.types';

@Injectable()
export class UiSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly _logger = new Logger(UiSyncService.name);
  private readonly _subs = new Subscription();
  private readonly _dirty = new Set<UiSyncPart>();
  private readonly _oversized = new Map<UiSyncPart, string>();
  private _revs: StoreUiRevs | null = null;
  private _lastEvery: number | null | undefined;
  private _lastBeatAt = 0;
  private _heartbeat: NodeJS.Timeout | null = null;
  private _retry: NodeJS.Timeout | null = null;
  private _retryIndex = 0;
  private _connected = false;
  private _generation = 0;
  private _running: Promise<void> | null = null;
  private _destroyed = false;
  private _lastError: string | null = null;

  constructor(
    @Inject(UI_PUBLISHER) private readonly _publisher: UiPublisher,
    private readonly _store: WebStoreService,
    private readonly _modules: ModulesService,
    private readonly _state: AppStateService,
  ) {}

  onModuleInit() {
    this._subs.add(this._store.changed$.subscribe(() => this._updateConnection()));
    this._subs.add(this._modules.layoutChanged$.subscribe(() => this._markDirty('layout')));
    this._subs.add(this._state.patches$.pipe(auditTime(UI_STATE_EVERY_MS)).subscribe(() => this._markDirty('state')));
    this._subs.add(this._modules.settingChanged$.subscribe((change) => {
      if (change.module === WEB_UI_MODULE) this._markDirty('alive');
    }));
    this._updateConnection();
  }

  async onModuleDestroy() {
    this._destroyed = true;
    this._subs.unsubscribe();
    this._clearTimers();
    // Дочікуємося активного запису, щоб він не відновив пульс після DELETE.
    await this._running;
    try {
      await this._publisher.dropAlive();
    } catch (error) {
      this._logger.warn(`Не вдалося видалити пульс Web UI: ${describeWebStoreError(error)}`);
    }
  }

  private _updateConnection(): void {
    const connected = this._store.state.status === 'connected';
    if (connected === this._connected) return;
    this._connected = connected;
    this._generation++;
    this._clearTimers();
    this._retryIndex = 0;
    this._revs = null;
    this._lastEvery = undefined;
    this._oversized.clear();
    if (connected) this._markDirty('layout', 'state', 'alive');
  }

  private _markDirty(...parts: UiSyncPart[]): void {
    for (const part of parts) this._dirty.add(part);
    this._start();
  }

  private _start(): void {
    if (this._destroyed || !this._connected || this._running || this._retry || !this._dirty.size) return;
    const generation = this._generation;
    this._running = Promise.resolve().then(() => this._flush(generation)).finally(() => {
      this._running = null;
      this._start();
    });
  }

  private async _flush(generation: number): Promise<void> {
    let part: UiSyncPart | null = null;
    try {
      if (!this._current(generation)) return;
      if (!this._revs) {
        const revs = await this._publisher.revs();
        if (!this._current(generation)) return;
        this._revs = revs;
      }
      for (const next of ['layout', 'state', 'alive'] as const) {
        if (!this._current(generation)) return;
        if (!this._dirty.delete(next)) continue;
        part = next;
        this._oversized.delete(part);
        if (part === 'layout') await this._publishLayout(generation, this._revs);
        if (part === 'state' && this._state.rev !== this._revs.state) {
          await this._publishDocument(generation, 'state', { state: this._state.full('all') }, 'Стан Web UI');
        }
        if (part === 'alive') await this._beat(generation);
      }
      if (!this._current(generation)) return;
      this._retryIndex = 0;
      const oversized = [...this._oversized.values()].join('. ');
      if (oversized) this._reportError(oversized);
      else {
        this._publisher.reportError(null);
        this._lastError = null;
      }
    } catch (error) {
      if (!this._current(generation)) return;
      if (part) this._dirty.add(part);
      // Запит міг записати дані до втрати відповіді. На повторі звіряємо сайт з актуальними документами.
      this._revs = null;
      this._reportError(describeWebStoreError(error));
      const delay = UI_PUBLISH_RETRY_MS[this._retryIndex];
      this._retryIndex = Math.min(this._retryIndex + 1, UI_PUBLISH_RETRY_MS.length - 1);
      this._retry = setTimeout(() => {
        this._retry = null;
        this._start();
      }, delay);
    }
  }

  private async _publishLayout(generation: number, revs: StoreUiRevs): Promise<void> {
    const { shell, pages } = await this._modules.buildAll('all');
    const target = this._store.target;
    if (!target || !this._current(generation)) return;
    const ids = new Set(pages.map((page) => page.id));
    const changes: UiPageChange[] = [];
    for (const page of pages) {
      if (revs.pages[page.id] !== page.rev) changes.push([page.id, page]);
    }
    for (const id of Object.keys(revs.pages)) {
      if (!ids.has(id)) changes.push([id, null]);
    }

    const { limits } = target.store;
    const bodyBytes = Math.min(limits.bodyBytes, STORE_UI_MAX_BODY_BYTES);
    const pageLimit = Math.min(Math.floor(limits.pages), STORE_UI_MAX_PAGES);
    const emptyBodyBytes = Buffer.byteLength(JSON.stringify({ pages: {} }));
    let batch: UiPageChange[] = [];
    let batchBytes = emptyBodyBytes;
    for (const change of changes) {
      if (!this._current(generation)) return;
      const [id, page] = change;
      // Розмір однієї JSON-властивості без фігурних дужок. Між властивостями додається кома.
      const bytes = Buffer.byteLength(JSON.stringify({ [id]: page })) - 2;
      if (emptyBodyBytes + bytes > bodyBytes || pageLimit < 1) {
        this._recordOversized('layout', `Сторінка «${id}»`);
        continue;
      }
      if (batch.length >= pageLimit || batchBytes + bytes + (batch.length ? 1 : 0) > bodyBytes) {
        await this._publishPages(generation, batch);
        batch = [];
        batchBytes = emptyBodyBytes;
      }
      batchBytes += bytes + (batch.length ? 1 : 0);
      batch.push(change);
    }
    await this._publishPages(generation, batch);
    // Індекс має посилатися лише на сторінки, запис яких підтвердив сайт.
    const published = this._revs;
    if (this._current(generation) && published && published.shell !== shell.rev &&
      pages.every((page) => Object.hasOwn(published.pages, page.id))) {
      await this._publishDocument(generation, 'layout', { shell }, 'Індекс Web UI');
    }
  }

  private async _publishPages(generation: number, pages: UiPageChange[]): Promise<void> {
    if (!pages.length || !this._current(generation)) return;
    try {
      await this._publish(generation, { pages: Object.fromEntries(pages) });
    } catch (error) {
      if (!(error instanceof WebStoreError && error.status === 413)) throw error;
      if (!this._current(generation)) return;
      if (pages.length === 1) {
        this._recordOversized('layout', `Сторінка «${pages[0][0]}»`);
        return;
      }
      const middle = Math.floor(pages.length / 2);
      await this._publishPages(generation, pages.slice(0, middle));
      await this._publishPages(generation, pages.slice(middle));
    }
  }

  private async _publishDocument(
    generation: number, part: UiSyncPart, body: StoreUiPublishBody, label: string,
  ): Promise<boolean> {
    const target = this._store.target;
    if (!target || !this._current(generation)) return false;
    const maxBytes = Math.min(target.store.limits.bodyBytes, STORE_UI_MAX_BODY_BYTES);
    if (Buffer.byteLength(JSON.stringify(body)) <= maxBytes) {
      try {
        await this._publish(generation, body);
        return this._current(generation);
      } catch (error) {
        if (!(error instanceof WebStoreError && error.status === 413)) throw error;
      }
    }
    if (this._current(generation)) this._recordOversized(part, label);
    return false;
  }

  private async _publish(generation: number, body: StoreUiPublishBody): Promise<void> {
    const revs = await this._publisher.publish(body);
    if (this._current(generation)) this._revs = revs;
  }

  private async _beat(generation: number): Promise<void> {
    if (this._heartbeat) clearTimeout(this._heartbeat);
    this._heartbeat = null;
    const every = this._heartbeatSeconds();
    const now = Date.now();
    const nextAt = every === null ? now : this._lastBeatAt + every * 1000;
    const due = every !== this._lastEvery || (every !== null && now >= nextAt);
    if (due) {
      const sent = await this._publishDocument(generation, 'alive', { alive: { at: new Date(now).toISOString(), every } }, 'Пульс Web UI');
      if (!this._current(generation)) return;
      if (sent) {
        this._lastEvery = every;
        this._lastBeatAt = now;
      }
    }
    if (every !== null) {
      const delay = Math.max(0, (due ? now + every * 1000 : nextAt) - Date.now());
      this._heartbeat = setTimeout(() => this._markDirty('alive'), delay);
    }
  }

  private _heartbeatSeconds(): number | null {
    const value = this._modules.context(WEB_UI_MODULE).setting<string>('heartbeat');
    const seconds = Number(value);
    return value === HEARTBEAT_OFF || !Number.isFinite(seconds) || seconds <= 0 ? null : seconds;
  }

  private _current(generation: number): boolean {
    return !this._destroyed && this._connected && this._generation === generation;
  }

  private _recordOversized(part: UiSyncPart, label: string): void {
    this._oversized.set(part, this._oversized.get(part) ?? `${label} перевищує ліміт публікації сайту (413)`);
  }

  private _reportError(error: string): void {
    this._publisher.reportError(error);
    if (error !== this._lastError) this._logger.warn(`Публікація для Web UI не вдалася: ${error}`);
    this._lastError = error;
  }

  private _clearTimers(): void {
    if (this._heartbeat) clearTimeout(this._heartbeat);
    if (this._retry) clearTimeout(this._retry);
    this._heartbeat = null;
    this._retry = null;
  }
}
