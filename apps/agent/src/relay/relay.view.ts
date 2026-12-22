import { Inject, Injectable } from '@nestjs/common';
import type { RelayState, UiPage } from '@macontrol/contracts';
import { AGENT_CONFIG, type AgentConfig } from '../config/agent-config';
import { BotCallsChartsService } from '../bot-journal';
import { UiModuleView, type ProxyDeclaration } from '../modules/declarations';
import type { ModuleContext, StatusFields } from '../modules/types/module-manifest';
import { WebhookChartsService, WebhooksService } from '../webhooks';
import { RELAY_NOTIFICATIONS } from './constants/relay-notifications';
import { RELAY_PROXY_ID } from './constants/relay-proxy';
import { RELAY_SETTINGS } from './constants/relay-settings';
import { RELAY_STATUS_VIEW } from './helpers/relay-status-label';
import { relayView } from './helpers/relay-view';
import { buildRelayLimitsPage } from './pages/relay-limits-page';
import { buildRelayPage } from './pages/relay-page';
import { buildRelaySessionsPage } from './pages/relay-sessions-page';
import { buildRelayTrackingPage, type RelayTrackingPoints } from './pages/relay-tracking-page';
import { RelayNotifications, RelayProxies, RelaySettings, RelayStatus, RelayUiModule } from './relay.decorators';
import { RelayStateService } from './state/relay-state.service';

const RELAY_ICON = { symbol: 'antenna.radiowaves.left.and.right', tone: 'accent' } as const;

/**
 * Модуль Webhooxy у MaControl (проксі до вебу): host, ліміти, трекінг і сесії, лише в SwiftUI. Сповіщення — у Telegram. Сам сокет — RelayHostService.
 * id лишається `relay`, щоб збережені налаштування (`relay.enabled`) і команда /relay не змінились.
 */
// Settings stay even when webhooxy is off in the agent (the host reads them): the menu entry is then grey.
@RelaySettings(RELAY_SETTINGS)
@RelayNotifications((owner) => (owner as RelayView).notifications())
@RelayProxies((owner) => (owner as RelayView).proxies())
@RelayUiModule({ title: 'Webhooxy', icon: RELAY_ICON })
@Injectable()
export class RelayView extends UiModuleView {
  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _state: RelayStateService,
    private readonly _calls: BotCallsChartsService,
    private readonly _webhooks: WebhooksService,
    private readonly _webhookCharts: WebhookChartsService,
  ) {
    super();
  }

  /** Telegram notifications exist only while webhooxy is on in the agent. */
  notifications() {
    return this._config.webhooxy ? RELAY_NOTIFICATIONS : undefined;
  }

  /** Two proxies (`ws`, `http`) over the same state; none while webhooxy is off. */
  proxies(): readonly ProxyDeclaration[] {
    if (!this._config.webhooxy) return [];
    const status = () => {
      const { status, reason, viewers } = this._state.state;
      const label = RELAY_STATUS_VIEW[status].label;
      return { online: status === 'online', hint: status === 'online' ? `${label}, сесій: ${viewers.length}` : (reason ?? label) };
    };
    return [
      { protocol: 'ws', provider: 'webhooxy', via: 'web', title: 'Webhooxy WS', icon: RELAY_ICON, status },
      { protocol: 'http', provider: 'webhooxy', via: 'web', title: 'Webhooxy HTTP', icon: RELAY_ICON, status },
    ];
  }

  /** Жорстко вимкнено в агенті: без `MACONTROL_WEBHOOXY=on` пункт меню сірий і не відкривається. */
  override disabled(): string | null {
    return this._config.webhooxy ? null : 'Вимкнено в агенті (MACONTROL_WEBHOOXY)';
  }

  override pages(ctx: ModuleContext): UiPage[] {
    return [
      buildRelayPage(ctx.settingNode('enabled')),
      buildRelayLimitsPage(ctx),
      buildRelayTrackingPage(ctx, this._trackingPoints()),
      buildRelaySessionsPage(),
    ];
  }

  override live(): RelayState['live'] {
    const { status, viewers } = this._state.state;
    return { status, viewerCount: viewers.length };
  }

  /** `relay.view.*`: стан host-а, сесії, підключення і що з лімітів діє. */
  override view(ctx: ModuleContext): Record<string, unknown> {
    return relayView(this._state.state, (key) => ctx.settingDefinition(key).hint);
  }

  /** Дії через проксі — з журналу бота; решта — події увімкненого вебхука relay. */
  private _trackingPoints(): RelayTrackingPoints {
    return {
      actions: (window) => this._calls.byProxy(window, { [RELAY_PROXY_ID]: '' }),
      // Вебхук шукаємо на кожен тік: його могли замінити, не перебудувавши сторінку.
      events: (window, labels) => this._webhookCharts.eventPoints(this._webhooks.findActive('relay')?.id ?? null, window, labels),
    };
  }

  // TODO(cleanup): the status sits on the view, the module has no service of its own.
  @RelayStatus()
  status(): StatusFields | null {
    if (!this._config.webhooxy) return null;
    const { status, viewers } = this._state.state;
    return { status, viewers: viewers.length };
  }
}
