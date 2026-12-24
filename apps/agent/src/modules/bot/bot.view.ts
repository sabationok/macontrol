import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Subscription } from 'rxjs';
import { DataStaleEvent } from '../../common/events/data-stale.event';
import { ModuleEventsService } from '../../common/events/module-events.service';
import { AGENT_CONFIG, type AgentConfig } from '../../config/agent-config';
import type { SettingValue, UiPage } from '@macontrol/contracts';
import { BotRouterService } from '../../bot';
import { BotCallsChartsService, BotJournalService } from '../../bot-journal';
import { BOT_EVENTS_PAGE_LIMIT } from '../../bot-journal/constants/bot-journal-limits';
import { TransportsService } from '../../transports';
import { MACONTROL_BOT } from '../constants/macontrol-bot';
import { UiModuleView } from '../declarations';
import { BOT_DATA, botDataSource } from './constants/bot-data';
import type { ModuleContext, StatusFields } from '../types/module-manifest';
import { AGENT_ENABLED_SETTING } from './constants/agent-enabled';
import { BOT_NOTIFICATIONS } from './constants/bot-notifications';
import { REMOTE_ACCESS_SETTINGS, remotePathOf, type RemotePath } from './constants/remote-access';
import { botJournalLive, buildBotJournalPage } from './pages/bot-journal-page';
import { botOverviewLive, buildBotOverviewPage } from './pages/bot-overview-page';
import { buildBotStatsPage } from './pages/bot-stats-page';
import { BotDataSource, BotNotifications, BotSettings, BotStatus, BotUiModule } from './bot.decorators';

/**
 * Модуль Агент у MaControl: наш бот (BotRouterService) і транспорти, через які в нього приходять дії
 * (Mac, веб, Telegram), з проксі до них (webhooxy, Tailscale → веб). Своє налаштування — «Віддалений доступ» (який шлях);
 * перемикачі самих шляхів — у модулях tailscale і relay, команди Telegram — у модулі Telegram. Сповіщення Агента реєструє в Telegram.
 */
@BotSettings([AGENT_ENABLED_SETTING, ...REMOTE_ACCESS_SETTINGS])
@BotNotifications(BOT_NOTIFICATIONS)
@BotUiModule({ title: 'Агент', icon: { symbol: 'cpu.fill', tone: 'accent' } })
@Injectable()
export class BotView extends UiModuleView implements OnModuleInit, OnModuleDestroy {
  private _subscription: Subscription | null = null;

  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _router: BotRouterService,
    private readonly _journal: BotJournalService,
    private readonly _calls: BotCallsChartsService,
    private readonly _transports: TransportsService,
    private readonly _events: ModuleEventsService,
  ) {
    super();
  }

  override pages(ctx: ModuleContext): UiPage[] {
    const proxies = this._transports.proxies();
    return [
      buildBotOverviewPage(ctx, this._transports.list(), proxies),
      buildBotJournalPage(),
      buildBotStatsPage(ctx, this._calls, this._router.namespaces(MACONTROL_BOT), proxies),
    ];
  }

  /** `bot.view.*`: стан транспортів і проксі з викликами за сьогодні, сірі шляхи «Віддаленого доступу». */
  override view(ctx: ModuleContext): Record<string, unknown> {
    return botOverviewLive(this._transports.list(), this._transports.proxies(), this._journal.metrics(), this._remoteAvailability(ctx));
  }

  /** Журнал викликів: рядки лише за запитом сторінки «Журнал». Не стейт. */
  @BotDataSource(BOT_DATA.journal)
  journal() {
    return { items: botJournalLive(this._journal.findEvents({ pagination: { limit: BOT_EVENTS_PAGE_LIMIT } }), this._transports.proxies()) };
  }

  onModuleInit() {
    this._subscription = this._journal.changed$.subscribe(() => this._events.publish(DataStaleEvent.type, new DataStaleEvent(botDataSource(BOT_DATA.journal))));
  }

  onModuleDestroy() {
    this._subscription?.unsubscribe();
  }

  /** Недоступний шлях не вмикається й в обхід UI (Telegram, старий клієнт); вимкнути можна завжди. */
  override rejectSetting(key: string, value: SettingValue, ctx: ModuleContext): string | null {
    const path = remotePathOf(key);
    if (!path || value !== true) return null;
    return this._remoteAvailability(ctx)[path] ? null : `Шлях ${path} вимкнено у його модулі`;
  }

  /** Чи шлях доступний: модуль увімкнено у своїй вкладці (і webhooxy — в агенті). */
  private _remoteAvailability(ctx: ModuleContext): Record<RemotePath, boolean> {
    return {
      tailscale: ctx.setting<boolean>('enabled', 'tailscale'),
      webhooxy: this._config.webhooxy && ctx.setting<boolean>('enabled', 'relay'),
    };
  }

  // TODO(cleanup): the status sits on the view; move it to the journal service once the journal module can import the decorator.
  @BotStatus()
  status(): StatusFields {
    return { eventsToday: this._journal.metrics().today.total ?? 0 };
  }
}
