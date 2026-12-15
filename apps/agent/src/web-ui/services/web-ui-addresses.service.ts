import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ENTRY_POINT_DICT } from '@macontrol/contracts';
import { Subject, type Subscription } from 'rxjs';
import { AGENT_CONFIG, type AgentConfig } from '../../config/agent-config';
import { findLanAddress } from '../../presence/helpers/find-lan-address';
import { readWebInfo } from '../../server-info/helpers/read-web-info';
import { parseWebBuildPassport, webBuildLabel } from '../../server-info/helpers/web-build-passport';
import { TailscaleService } from '../../tailscale/services/tailscale';
import type { WebUiAddress } from '../types/web-ui-snapshot.types';

/** LAN-адреса подій не має: список перевіряється так часто, зміни йдуть у `changed$`. */
const CHECK_EVERY_MS = 60_000;
/** Версія деплою Vercel міняється рідко, а запит дешевий. */
const DEPLOY_VERSION_EVERY_MS = 10 * 60_000;
const DEPLOY_VERSION_TIMEOUT_MS = 5_000;

/**
 * Єдиний список адрес Web UI: його беруть головна сторінка модуля, меню Dock і закріплене повідомлення в Telegram;
 * клієнти своїх списків не мають.
 * - local / lan / tailnet — адреси самого сервера, версія — його збірка вебу;
 * - web — адреса з конфігу (`AgentConfig.webUrl`), версія — паспорт `/build-info.json` того деплою;.
 */
@Injectable()
export class WebUiAddressesService implements OnModuleInit, OnModuleDestroy {
  /** Список чи версії змінилися. */
  readonly changed$ = new Subject<void>();
  private readonly _logger = new Logger(WebUiAddressesService.name);
  private _deployVersion: string | null = null;
  private _signature = '';
  private _timers: NodeJS.Timeout[] = [];
  private _subscription: Subscription | null = null;

  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _tailscale: TailscaleService,
  ) {}

  onModuleInit() {
    this._subscription = this._tailscale.state$.subscribe(() => this._check());
    this._timers.push(setInterval(() => this._check(), CHECK_EVERY_MS));
    if (this._config.webUrl) {
      void this._readDeployVersion();
      this._timers.push(setInterval(() => void this._readDeployVersion(), DEPLOY_VERSION_EVERY_MS));
    }
    for (const timer of this._timers) timer.unref();
  }

  onModuleDestroy() {
    for (const timer of this._timers) clearInterval(timer);
    this._subscription?.unsubscribe();
  }

  list(): WebUiAddress[] {
    const { httpPort, webUrl } = this._config;
    const lan = findLanAddress();
    // `state.url` несе й порт `tailscale serve` (не 443 за замовчуванням).
    const tailnet = this._tailscale.isServing ? this._tailscale.state.url : null;
    const serverVersion = webBuildLabel(readWebInfo(this._config.webPublishedDir, this._config.webDir));
    const entries: WebUiAddress[] = [
      { id: 'local', entry: 'local', label: ENTRY_POINT_DICT.local.label, symbol: ENTRY_POINT_DICT.local.symbol, url: `http://127.0.0.1:${httpPort}`,
        up: true, note: 'Працює завжди, поки запущений сервер.', version: serverVersion },
      {
        id: 'lan',
        entry: 'lan',
        label: ENTRY_POINT_DICT.lan.label,
        symbol: ENTRY_POINT_DICT.lan.symbol,
        url: lan ? `http://${lan}:${httpPort}` : null,
        up: !!lan,
        note: lan ? 'З пристроїв у тій самій мережі, після входу.' : 'Немає мережі.',
        version: lan ? serverVersion : null,
      },
      {
        id: 'tailnet',
        entry: 'tailnet',
        label: ENTRY_POINT_DICT.tailnet.label,
        symbol: ENTRY_POINT_DICT.tailnet.symbol,
        url: tailnet,
        up: !!tailnet,
        note: tailnet ? 'З будь-якої мережі, лише пристрої твого tailnet.' : 'Tailscale serve вимкнено.',
        version: tailnet ? serverVersion : null,
      },
      {
        id: 'web',
        entry: 'web',
        label: ENTRY_POINT_DICT.web.label,
        symbol: ENTRY_POINT_DICT.web.symbol,
        url: webUrl,
        up: !!webUrl,
        note: webUrl ? 'Web UI поза домом; з’єднання обирається під час входу.' : 'Не налаштовано',
        version: webUrl ? this._deployVersion : null,
      },
    ];
    return entries;
  }

  private async _readDeployVersion() {
    let next: string | null = null;
    try {
      const response = await fetch(new URL('/build-info.json', this._config.webUrl as string), { signal: AbortSignal.timeout(DEPLOY_VERSION_TIMEOUT_MS) });
      if (response.ok) next = webBuildLabel(parseWebBuildPassport(await response.json()));
    } catch (error) {
      this._logger.debug(`Версія вебу на Vercel недоступна: ${error instanceof Error ? error.message : String(error)}`);
    }
    this._deployVersion = next;
    this._check();
  }

  private _check() {
    const signature = JSON.stringify(this.list());
    if (signature === this._signature) return;
    this._signature = signature;
    this.changed$.next();
  }
}
