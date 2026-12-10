import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { UiLayoutRequest } from '@macontrol/contracts';
import { BindNode } from '@my-nestjs-kit/nodes';
import { Subscription } from 'rxjs';
import { MacBridgeService } from '../mac-bridge/services/mac-bridge.service';
import { TRANSPORT_HOST } from '../transports/transports.service';
import { powerSourceOf } from './helpers/setting-power';
import { AUTO_REFRESH_PAGES_KEY } from './mac/constants/mac-settings';
import { ModulesService } from './modules.service';

/**
 * SwiftUI-рендерер Mac-аппки (scope mac). Сторінки сервер не шле сам: лише відповідає на `layout.get` з кешу
 * статичного збирання. Layout від даних не залежить, тож подій «сторінка змінилась» від даних немає; індекс і
 * `layout.updated` відкритим сторінкам ідуть лише після `layoutChanged$` (новий порядок меню). Значення йдуть
 * стейтом (`state.patch`). Натискання з аппки виконуються як дії з джерелом mac.
 */
@Injectable()
@BindNode({ bindings: [{ host: TRANSPORT_HOST, key: 'mac' }] })
export class MacUiListener implements OnModuleInit, OnModuleDestroy {
  private readonly _logger = new Logger(MacUiListener.name);
  private readonly _subscriptions: Subscription[] = [];
  private _shellRev = '';
  /** Сторінки, які аппка відкривала: лише їм `layout.updated` після зміни індексу. */
  private readonly _opened = new Set<string>();

  /** Транспорт `mac` для сторінки Агента (вузол хоста `transport`). */
  readonly id = 'mac' as const;
  readonly title = 'Mac';
  readonly icon = { symbol: 'macbook', tone: 'accent' as const };

  constructor(
    private readonly _bridge: MacBridgeService,
    private readonly _modules: ModulesService,
  ) {}

  status() {
    return { online: this._bridge.state !== null, hint: this._bridge.state?.host ?? 'Аппка мовчить' };
  }

  onModuleInit() {
    this._subscriptions.push(
      this._bridge.events$.subscribe((event) => void this._apply(event)),
      this._bridge.layoutRequests$.subscribe((request) =>
        this._open(request).catch((error: Error) => this._logger.warn(`layout.get failed: ${error.message}`)),
      ),
      this._modules.layoutChanged$.subscribe(() => void this._relayout()),
    );
    void this._sendShell();
  }

  onModuleDestroy() {
    this._subscriptions.forEach((subscription) => subscription.unsubscribe());
  }

  private async _apply(event: Parameters<ModulesService['dispatch']>[0]) {
    try {
      await this._modules.dispatch(event, 'mac');
    } catch (error) {
      this._logger.warn(`event from Mac rejected: ${(error as Error).message}`);
    }
  }

  /** `layout.get`: сторінка з кешу або `notModified`. */
  private async _open({ pageId, ifRev }: UiLayoutRequest) {
    const page = await this._modules.buildPage(pageId, 'mac');
    if (!page) {
      this._opened.delete(pageId);
      this._bridge.sendPageNotFound(pageId);
      return;
    }
    this._opened.add(pageId);
    if (page.rev === ifRev) this._bridge.sendPageNotModified(pageId, page.rev);
    else this._bridge.sendPage(page);
  }

  private async _sendShell() {
    const shell = await this._modules.buildShell('mac');
    if (shell.rev === this._shellRev) return;
    this._shellRev = shell.rev;
    this._bridge.sendShell(shell);
  }

  /** Індекс зібрано заново (порядок меню): новий індекс і подія відкритим сторінкам, чий `rev` змінився. */
  private async _relayout() {
    await this._sendShell();
    const auto = this._modules.settingFor('system', AUTO_REFRESH_PAGES_KEY, powerSourceOf(this._bridge.state)) === true;
    for (const pageId of this._opened) {
      const page = await this._modules.buildPage(pageId, 'mac');
      if (page) this._bridge.sendLayoutUpdated({ pageId, rev: page.rev, auto });
    }
  }
}
