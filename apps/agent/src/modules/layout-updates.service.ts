import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { UiLayoutUpdated, UiScope } from '@macontrol/contracts';
import { Subject, type Subscription } from 'rxjs';
import { MacBridgeService } from '../mac-bridge/services/mac-bridge.service';
import { powerSourceOf } from './helpers/setting-power';
import { AUTO_REFRESH_PAGES_KEY } from './mac/constants/mac-settings';
import { ModulesService } from './modules.service';

/** Web UI агента (LAN, Tailscale) бачить scope local. */
const SCOPE: UiScope = 'local';

/**
 * Подія «є новіша сторінка» для Web UI агента (живий канал `/api/ui/live`). Layout збирається раз, тож подія буває
 * лише після `layoutChanged$` (новий порядок меню): повідомляє про сторінки, чий `rev` змінився; самі сторінки клієнт
 * тягне `GET /api/ui/pages/:id`. Shell — під `pageId: ''`.
 */
@Injectable()
export class LayoutUpdatesService implements OnModuleInit, OnModuleDestroy {
  readonly updated$ = new Subject<UiLayoutUpdated>();
  private _revs = new Map<string, string>();
  private _subscription: Subscription | null = null;

  constructor(
    private readonly _modules: ModulesService,
    private readonly _bridge: MacBridgeService,
  ) {}

  onModuleInit() {
    this._subscription = this._modules.layoutChanged$.subscribe(() => void this._check());
    void this._check();
  }

  onModuleDestroy() {
    this._subscription?.unsubscribe();
  }

  private async _check() {
    const { shell, pages } = await this._modules.buildAll(SCOPE);
    const next = new Map<string, string>([['', shell.rev], ...pages.map((page): [string, string] => [page.id, page.rev])]);
    const auto = this._modules.settingFor('system', AUTO_REFRESH_PAGES_KEY, powerSourceOf(this._bridge.state)) === true;
    for (const [pageId, rev] of next) {
      const known = this._revs.get(pageId);
      if (known !== undefined && known !== rev) this.updated$.next({ pageId, rev, auto });
    }
    this._revs = next;
  }
}
