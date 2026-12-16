import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { STORE_UI_CHANNEL, STORE_UI_KEYS } from '@macontrol/contracts';
import type { StoreCommand, UiStoreEvent, UiStoreRevs } from '@macontrol/contracts';
import type { Subscription } from 'rxjs';
import { ModulesService } from '../../modules/modules.service';
import { WebStoreService } from '../../web-store';
import { AppStateService } from '../../app-state/services/app-state.service';
import { UI_PULSE_MS, UI_PULSE_TIMEOUT_MS } from '../presence.constants';

type PatchEvent = Extract<UiStoreEvent, { type: 'state.patch' }>;

/** Hosted Web UI, scope all. Only the pulse runs periodically (state-shape-spec 4б.11). */
@Injectable()
export class UiSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly _logger = new Logger(UiSyncService.name);
  private _shellRev = '';
  /** Сторінка → `rev`, уже записаний на сайт. */
  private readonly _pageRevs = new Map<string, string>();
  private _failing = false;
  private _pulse?: ReturnType<typeof setInterval>;
  private _debounce?: ReturnType<typeof setTimeout>;
  private _patches?: Subscription;
  private _pending?: PatchEvent;
  private _stateWrites = Promise.resolve();
  private _generation = 0;
  private readonly _subs: Subscription[] = [];

  constructor(
    private readonly _store: WebStoreService,
    private readonly _modules: ModulesService,
    private readonly _state: AppStateService,
  ) {}

  /** При кожному підключенні звіряє індекс і сторінки з `ui:revs`. */
  onModuleInit() {
    this._subs.push(
      this._store.changed$.subscribe(() => this._linkChanged()),
      this._modules.layoutChanged$.subscribe(() => void this._whenConnected(() => this._publishLayout())),
    );
    this._linkChanged();
  }

  onModuleDestroy() {
    this._subs.forEach((sub) => sub.unsubscribe());
    this._stop();
  }

  private _stop() {
    this._generation++;
    clearInterval(this._pulse);
    clearTimeout(this._debounce);
    this._pulse = undefined;
    this._pending = undefined;
    this._patches?.unsubscribe();
  }

  private _linkChanged() {
    if (!this._connected) return this._stop();
    if (this._pulse) return;
    this._pulse = setInterval(() => {
      const at = new Date().toISOString();
      void this._run([['SET', STORE_UI_KEYS.pulse, at, 'EX', UI_PULSE_TIMEOUT_MS / 1000], this._publish({ type: 'pulse', at })]);
    }, UI_PULSE_MS);
    this._patches = this._state.patches$.subscribe((patch) => {
      const { rev, ops } = this._state.patchFor(patch, 'all');
      // AppState increments rev by one, including for patches filtered down to no ops.
      this._pending ??= { type: 'state.patch', from: rev - 1, rev, ops: [] };
      this._pending.rev = rev;
      this._pending.ops.push(...ops);
      clearTimeout(this._debounce);
      this._debounce = setTimeout(() => {
        this._writeState(this._pending);
        this._pending = undefined;
      }, 500);
    });
    this._writeState();
    void this.sync();
  }

  private _writeState(event?: PatchEvent) {
    const generation = this._generation;
    const commands: StoreCommand[] = [['SET', STORE_UI_KEYS.state, JSON.stringify(this._state.full('all'))]];
    if (event) commands.push(this._publish(event));
    // Keep slow requests from overwriting a newer snapshot.
    this._stateWrites = this._stateWrites.then(async () => {
      if (generation === this._generation) await this._run(commands);
    });
  }

  private _publish(event: UiStoreEvent): StoreCommand {
    return ['PUBLISH', STORE_UI_CHANNEL(this._store.state.prefix), JSON.stringify(event)];
  }

  private get _connected(): boolean {
    return this._store.state.status === 'connected';
  }

  /** Без коректного запису `ui:revs` публікує весь макет. */
  async sync() {
    await this._whenConnected(async () => {
      const stored = await this._storedRevs();
      this._shellRev = stored?.shell ?? '';
      this._pageRevs.clear();
      for (const [id, rev] of Object.entries(stored?.pages ?? {})) this._pageRevs.set(id, rev);
      await this._publishLayout();
    });
  }

  private async _whenConnected(run: () => Promise<void>) {
    if (this._connected) await run();
  }

  private async _storedRevs(): Promise<UiStoreRevs | null> {
    try {
      const { results } = await this._store.exec([['GET', STORE_UI_KEYS.revs]]);
      const first = results[0];
      if (!first || 'error' in first || typeof first.result !== 'string') return null;
      const revs = JSON.parse(first.result) as Partial<UiStoreRevs> | null;
      if (typeof revs?.shell !== 'string' || !revs.pages || typeof revs.pages !== 'object'
        || Array.isArray(revs.pages) || Object.values(revs.pages).some((rev) => typeof rev !== 'string')) return null;
      return { shell: revs.shell, pages: revs.pages };
    } catch {
      return null;
    }
  }

  private async _publishLayout() {
    const { shell, pages } = await this._modules.buildAll('all');
    let changed = false;
    const ids = new Set(pages.map((page) => page.id));
    for (const page of pages) {
      if (this._pageRevs.get(page.id) === page.rev) continue;
      if (!(await this._run([['SET', STORE_UI_KEYS.page(page.id), JSON.stringify(page)]]))) return;
      this._pageRevs.set(page.id, page.rev);
      changed = true;
    }
    for (const id of [...this._pageRevs.keys()].filter((known) => !ids.has(known))) {
      if (!(await this._run([['DEL', STORE_UI_KEYS.page(id)]]))) return;
      this._pageRevs.delete(id);
      changed = true;
    }
    // Індекс — після сторінок: Vercel не побачить у меню сторінку, якої ще немає на сайті.
    if (shell.rev !== this._shellRev) {
      if (!(await this._run([['SET', STORE_UI_KEYS.shell, JSON.stringify(shell)]]))) return;
      this._shellRev = shell.rev;
      changed = true;
    }
    if (!changed) return;
    const revs: UiStoreRevs = { shell: this._shellRev, pages: Object.fromEntries(this._pageRevs) };
    await this._run([
      ['SET', STORE_UI_KEYS.revs, JSON.stringify(revs)],
      this._publish({ type: 'layout.changed', rev: revs.shell }),
    ]);
  }

  /** Команди на сайт; `true` — усі пройшли. Помилка пишеться в лог раз, до відновлення. */
  private async _run(commands: StoreCommand[]): Promise<boolean> {
    if (!this._connected) return false;
    try {
      await this._store.exec(commands);
      if (this._failing) this._logger.log('Публікація для Web UI відновилась');
      this._failing = false;
      return true;
    } catch (error) {
      if (!this._failing) this._logger.warn(`Публікація для Web UI не вдалась: ${(error as Error).message}`);
      this._failing = true;
      return false;
    }
  }
}
