import { Inject, Injectable } from '@nestjs/common';
import type { LiveValue, UiNode, UiPage } from '@macontrol/contracts';
import { AGENT_CONFIG, AgentConfig } from '../config/agent-config';
import { describeUserAgent } from '../devices/helpers/describe-user-agent';
import { DevicesBridgeService } from '../devices/services/devices-bridge.service';
import { PairingService } from '../devices/services/pairing.service';
import { AppSecretsService } from '../secrets';
import { OwnerProofService } from '../owner-proof';
import { map, merge } from 'rxjs';
import { jwtRowState, passwordRowState } from './helpers/secret-row';
import type { MacModule, ModuleContext } from '../modules/types/mac-module';
import { readWebInfo } from '../server-info/helpers/read-web-info';
import { DashboardPasswordService, EntryLoginSettingsService, WebSessionsService } from '../web-auth';
import { WebStoreService } from '../web-store';
import { WebUiAddressesService } from './services/web-ui-addresses.service';
import { WEB_UI_ICON, WEB_UI_MODULE } from './constants/web-ui';
import { WEB_UI_SETTINGS } from './constants/web-ui-settings';
import { devicesLive } from './helpers/devices-live';
import { webUiDockMenu } from './helpers/web-ui-dock-menu';
import { buildDevicesPage } from './pages/devices-page';
import { ConnectionsRegistry } from '../connections';
import { buildLoginPage, sessionsLive } from './pages/login-page';
import { WEB_UI_SESSIONS_SORT_KEY, type WebUiSessionsSort } from './constants/web-ui-settings';
import { buildNetworksPage } from './pages/networks-page';
import { buildOverviewPage, overviewLive } from './pages/overview-page';
import type { WebUiSnapshot, WebUiSessionRow } from './types/web-ui-snapshot.types';

/**
 * Модуль «Web UI»: усе про вебінтерфейс в одному місці — адреси, збірка, вхід, довірені мережі, пристрої.
 * Нових даних не заводить: читає сервіси, які ними вже володіють.
 */
@Injectable()
export class WebUiMacModule implements MacModule {
  readonly id = WEB_UI_MODULE;
  readonly title = 'Web UI';
  readonly description = 'Вебінтерфейс MaControl: де він відкривається, хто увійшов і які пристрої сполучені.';
  readonly icon = WEB_UI_ICON;
  readonly permissions: MacModule['permissions'] = [];
  readonly settings: MacModule['settings'] = WEB_UI_SETTINGS;

  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _password: DashboardPasswordService,
    private readonly _sessions: WebSessionsService,
    private readonly _pairing: PairingService,
    private readonly _secrets: AppSecretsService,
    private readonly _devicesBridge: DevicesBridgeService,
    private readonly _webStore: WebStoreService,
    private readonly _addresses: WebUiAddressesService,
    private readonly _owner: OwnerProofService,
    private readonly _entryLogin: EntryLoginSettingsService,
    private readonly _connections: ConnectionsRegistry,
  ) {}

  /** Адреси або їхні версії змінилися (LAN, Tailscale, запис деплою): `live.webui.addresses` і меню Dock. */
  get liveChanged$() {
    return merge(this._addresses.changed$, this._entryLogin.changed$, this._owner.changed$, this._secrets.changed$).pipe(map(() => undefined));
  }

  pages(ctx: ModuleContext): UiPage[] {
    const snapshot = this._snapshot(ctx);
    return [buildOverviewPage(snapshot.addresses, ctx.settingNode('heartbeat'), this._connections), buildLoginPage(snapshot, ctx.settingNode(WEB_UI_SESSIONS_SORT_KEY)), buildNetworksPage(snapshot), buildDevicesPage()];
  }

  /** `live.webui.*`: адреси і збірка, пристрої, запити й код сполучення — без перезбирання сторінок. */
  live(ctx: ModuleContext): Record<string, LiveValue> {
    return {
      sessions: sessionsLive(this._sessionRows(), ctx.setting<WebUiSessionsSort>(WEB_UI_SESSIONS_SORT_KEY), (key) => this._connections.label(key)) as unknown as LiveValue,
      ...overviewLive(this._addresses.list(), this._entryLogin, this._connections),
      // Пароль і ключ JWT: рядок «Пароль і ключі» тягне стан звідси (статус, чіп, час, пункт дії).
      password: passwordRowState(this._secretInput('dashboardPassword', this._password.isSet, 'MACONTROL_DASHBOARD_PASSWORD')) as unknown as LiveValue,
      jwtKey: jwtRowState(this._secretInput('jwtKey', !!this._secrets.get('jwtKey'), 'MACONTROL_JWT_KEY')) as unknown as LiveValue,
      // Підтвердження Touch ID для захищеної дії; Mac відкриває форму, коли воно з'явилось.
      proof: (this._owner.latest ? { id: this._owner.latest.id, action: this._owner.latest.action, expiresAt: this._owner.latest.expiresAt } : null) as LiveValue,
      ...devicesLive(this._devicesBridge.snapshot()),
    };
  }

  dockMenu(): UiNode[] {
    return webUiDockMenu(this._addresses.list());
  }

  private _secretInput(field: 'dashboardPassword' | 'jwtKey', configured: boolean, name: string) {
    return {
      configured,
      source: this._secrets.keys.find((key) => key.name === name)?.source ?? null,
      times: this._secrets.timesOf(field),
    };
  }

  private _snapshot(ctx: ModuleContext): WebUiSnapshot {
    const devices = this._pairing.devices();
    return {
      addresses: this._addresses.list(),
      web: readWebInfo(this._config.webPublishedDir, this._config.webDir),
      passwordSet: this._password.isSet,
      passwordSource: this._secrets.keys.find((key) => key.name === 'MACONTROL_DASHBOARD_PASSWORD')?.source ?? null,
      passwordTimes: this._secrets.timesOf('dashboardPassword'),
      jwtKey: {
        configured: !!this._secrets.get('jwtKey'),
        source: this._secrets.keys.find((key) => key.name === 'MACONTROL_JWT_KEY')?.source ?? null,
      },
      jwtKeyTimes: this._secrets.timesOf('jwtKey'),
      sessions: this._sessionRows(),
      remoteStore: {
        configured: !!(this._secrets.get('upstashUrl') && this._secrets.get('upstashToken')),
        source: this._secrets.keys.find((key) => key.name === 'UPSTASH_REDIS_REST_URL')?.source ?? null,
      },
      webStore: this._webStore.state,
      devices: devices.map((device) => ({
        id: device.id,
        name: describeUserAgent(device.userAgent),
        via: device.via,
        createdAt: device.createdAt,
        lastSeenAt: device.lastSeenAt,
      })),
      pendingRequests: this._pairing.pendingRequests().length,
    };
  }

  private _sessionRows(): WebUiSessionRow[] {
    const byId = new Map(this._pairing.devices().map((device) => [device.id, device]));
    return this._sessions.active().map((session) => ({
      id: session.id,
      deviceName: byId.has(session.deviceId) ? describeUserAgent(byId.get(session.deviceId)!.userAgent) : 'Невідомий пристрій',
      via: byId.get(session.deviceId)?.via ?? 'local',
      lastActiveAt: session.lastActiveAt,
      expiresAt: session.expiresAt,
      entry: session.entry,
      connection: session.connection,
    }));
  }
}
