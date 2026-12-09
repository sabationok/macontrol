import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { STORE_UI_KEYS } from '@macontrol/contracts';
import type { StoreCommand, UiAlive } from '@macontrol/contracts';
import { auditTime, type Subscription } from 'rxjs';
import { AppStateService } from '../../app-state/services/app-state.service';
import { ModulesService } from '../../modules/modules.service';
import { WEB_UI_MODULE } from '../../web-ui/constants/web-ui';
import { HEARTBEAT_OFF } from '../../web-ui/constants/web-ui-settings';
import { WebStoreService } from '../../web-store';

/**
 * Стейт на сайт не частіше, ніж раз на стільки: це повний стейт одним ключем по HTTP, тож сплеск патчів — один
 * запис, а не запис на кожен звіт воркера. Vercel — перегляд, секундна свіжість йому не потрібна.
 */
const STATE_EVERY_MS = 10_000;
/** Ключ пульсу живе 2,5 інтервалу: один пропущений пульс ще не офлайн. */
const ALIVE_TTL_FACTOR = 2.5;

/**
 * Публікація для Web UI на Vercel (scope all) у префікс цього сервера в сховищі сайту (`WebStoreService`,
 * `STORE_UI_KEYS`): індекс роутів, кожна сторінка під своїм ключем, AppState і окремо пульс агента. TTL записів —
 * префікса (сховище ставить його саме і продовжує при кожному зверненні); пульс має свій короткий. Пишеться лише те,
 * чий `rev` змінився (і все після кожного підключення); сторінка, якої більше немає, стирається. Без опитування:
 * індекс і сторінки — раз (статичне збирання) і після `layoutChanged$` (порядок меню), стейт — після патчів, пульс — таймером з
 * налаштування Web UI «Пульс для Vercel». Дій з Vercel немає: керування йде у Web UI самого агента.
 */
@Injectable()
export class UiSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly _logger = new Logger(UiSyncService.name);
  private _shellRev = '';
  /** `rev` AppState, уже записаний на сайт. */
  private _stateRev = 0;
  /** Сторінка → `rev`, уже записаний на сайт. */
  private readonly _pageRevs = new Map<string, string>();
  private _lastBeatAt = 0;
  /** Інтервал, з яким писали пульс востаннє: зміна налаштування пише пульс одразу. undefined — ще не писали. */
  private _lastEvery: number | null | undefined = undefined;
  private _timer: NodeJS.Timeout | null = null;
  private _failing = false;
  private _wasConnected = false;
  private readonly _subs: Subscription[] = [];

  constructor(
    private readonly _store: WebStoreService,
    private readonly _modules: ModulesService,
    private readonly _state: AppStateService,
  ) {}

  /** Публікує, лише поки сховище підключене. Нове підключення — публікується все наново. */
  onModuleInit() {
    this._subs.push(
      this._store.changed$.subscribe(() => {
        const connected = this._store.state.status === 'connected';
        if (connected && !this._wasConnected) {
          this._forget();
          void this.sync();
        }
        this._wasConnected = connected;
      }),
      this._modules.layoutChanged$.subscribe(() => void this._whenConnected(() => this._publishLayout())),
      this._state.patches$.pipe(auditTime(STATE_EVERY_MS)).subscribe(() => void this._whenConnected(() => this._publishState())),
      this._modules.settingChanged$.subscribe((change) => change.module === WEB_UI_MODULE && void this._whenConnected(() => this._beat())),
    );
    void this.sync();
  }

  async onModuleDestroy() {
    if (this._timer) clearTimeout(this._timer);
    this._subs.forEach((sub) => sub.unsubscribe());
    if (!this._connected) return;
    // Сервер зупиняється сам: Vercel одразу бачить офлайн, а не чекає, поки ключ протухне.
    await this._run([['DEL', STORE_UI_KEYS.alive]]);
  }

  private get _connected(): boolean {
    return this._store.state.status === 'connected';
  }

  /** Після нового підключення префікс міг бути іншим чи порожнім: усе опубліковане вважається невідомим. */
  private _forget() {
    this._shellRev = '';
    this._stateRev = 0;
    this._pageRevs.clear();
    this._lastEvery = undefined;
  }

  async sync() {
    await this._whenConnected(async () => {
      await this._publishLayout();
      await this._publishState();
      await this._beat();
    });
  }

  private async _whenConnected(run: () => Promise<void>) {
    if (this._connected) await run();
  }

  private async _publishLayout() {
    const { shell, pages } = await this._modules.buildAll('all');
    const ids = new Set(pages.map((page) => page.id));
    for (const page of pages) {
      if (this._pageRevs.get(page.id) === page.rev) continue;
      if (await this._run([['SET', STORE_UI_KEYS.page(page.id), JSON.stringify(page)]])) this._pageRevs.set(page.id, page.rev);
    }
    for (const id of [...this._pageRevs.keys()].filter((known) => !ids.has(known))) {
      if (await this._run([['DEL', STORE_UI_KEYS.page(id)]])) this._pageRevs.delete(id);
    }
    // Індекс — після сторінок: Vercel не побачить у меню сторінку, якої ще немає на сайті.
    if (shell.rev === this._shellRev) return;
    if (await this._run([['SET', STORE_UI_KEYS.shell, JSON.stringify(shell)]])) this._shellRev = shell.rev;
  }

  /** AppState (scope all) для `show` / `bind` на Vercel: один ключ, лише коли змінився `rev`. */
  private async _publishState() {
    if (this._state.rev === this._stateRev) return;
    const full = this._state.full('all');
    if (await this._run([['SET', STORE_UI_KEYS.state, JSON.stringify(full)]])) this._stateRev = full.rev;
  }

  /** Пише пульс і ставить наступний через інтервал з налаштування; вимкнений пульс пишеться раз. */
  private async _beat() {
    if (this._timer) clearTimeout(this._timer);
    this._timer = null;
    const every = this._heartbeatSeconds();
    const now = Date.now();
    const changed = every !== this._lastEvery;
    const due = every !== null && now - this._lastBeatAt >= every * 1000;
    if (changed || due) {
      const alive: UiAlive = { at: new Date(now).toISOString(), every };
      // Вимкнений пульс пишеться один раз з TTL префікса: Vercel знає, що стан невідомий, а не що агент упав.
      const command: StoreCommand = every === null ? ['SET', STORE_UI_KEYS.alive, JSON.stringify(alive)] : ['SET', STORE_UI_KEYS.alive, JSON.stringify(alive), 'EX', Math.ceil(every * ALIVE_TTL_FACTOR)];
      if (await this._run([command])) {
        this._lastBeatAt = now;
        this._lastEvery = every;
      }
    }
    if (every !== null) this._timer = setTimeout(() => void this._whenConnected(() => this._beat()), every * 1000);
  }

  private _heartbeatSeconds(): number | null {
    const value = this._modules.context(WEB_UI_MODULE).setting<string>('heartbeat');
    const seconds = Number(value);
    return value === HEARTBEAT_OFF || !Number.isFinite(seconds) || seconds <= 0 ? null : seconds;
  }

  /** Команди на сайт; `true` — усі пройшли. Помилка пишеться в лог раз, до відновлення. */
  private async _run(commands: StoreCommand[]): Promise<boolean> {
    try {
      const { results } = await this._store.exec(commands);
      const failed = results.find((item) => 'error' in item);
      if (failed && 'error' in failed) throw new Error(failed.error);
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
