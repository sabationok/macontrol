import { WEB_AUTH_NOTIFICATIONS } from './constants/web-auth-notifications';
import { Inject, Injectable } from '@nestjs/common';
import type { UiNode, UiPage } from '@macontrol/contracts';
import { AGENT_CONFIG, AgentConfig } from '../config/agent-config';
import { describeUserAgent } from '../devices/helpers/describe-user-agent';
import { DevicesBridgeService } from '../devices/services/devices-bridge.service';
import { PairingService } from '../devices/services/pairing.service';
import { AppSecretsService } from '../secrets';
import { SecurityLevelService } from '../security';
import { OwnerProofService } from '../owner-proof';
import { map, merge, type Observable } from 'rxjs';
import { jwtRowState, passwordRowState } from './helpers/secret-row';
import { UiModuleView } from '../modules/declarations';
import type { ModuleContext } from '../modules/types/module-manifest';
import { readWebInfo } from '../server-info/helpers/read-web-info';
import { DashboardPasswordService, EntryLoginSettingsService, WebSessionsService } from '../web-auth';
import { WebStoreService } from '../web-store';
import { WebUiAddressesService } from './services/web-ui-addresses.service';
import { WEB_UI_ICON } from './constants/web-ui';
import { devicesView } from './helpers/devices-view';
import { deviceDicts, deviceViews } from './helpers/device-page';
import type { ModuleDictionaries } from '../modules/types/module-manifest';
import { LinkedProfilesService } from '../devices/services/linked-profiles.service';
import type { PairingAdapter } from '../devices/types/pairing-adapter.types';
import { webUiDockMenu } from './helpers/web-ui-dock-menu';
import { buildDevicesPage } from './pages/devices-page';
import { buildPairPage } from './pages/pair-page';
import { buildDevicePage } from './pages/device-page';
import { ConnectionsRegistry } from '../connections';
import { buildLoginPage, sessionsView } from './pages/login-page';
import { buildNetworksPage } from './pages/networks-page';
import { buildOverviewPage, overviewView } from './pages/overview-page';
import type { WebUiSnapshot, WebUiSessionRow } from './types/web-ui-snapshot.types';
import { WebUiNotifications, WebUiUiModule } from './web-ui.decorators';

/**
 * Модуль «Web UI»: усе про вебінтерфейс в одному місці — адреси, збірка, вхід і пристрої.
 * Нових даних не заводить: читає сервіси, які ними вже володіють.
 */
@WebUiNotifications(WEB_AUTH_NOTIFICATIONS)
@WebUiUiModule({ title: 'Web UI', description: 'Вебінтерфейс MaControl: де він відкривається, хто увійшов і які пристрої сполучені.', icon: WEB_UI_ICON })
@Injectable()
export class WebUiView extends UiModuleView {
  /** Адреси або їхні версії змінилися (LAN, Tailscale, запис деплою): `webui.view.addresses` і меню Dock. */
  override readonly liveChanged$: Observable<void>;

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
    private readonly _profiles: LinkedProfilesService,
    private readonly _level: SecurityLevelService,
  ) {
    super();
    this.liveChanged$ = merge(this._addresses.changed$, this._entryLogin.changed$, this._owner.changed$, this._secrets.changed$, this._level.changed$).pipe(map(() => undefined));
  }

  override pages(ctx: ModuleContext): UiPage[] {
    const snapshot = this._snapshot(ctx);
    return [buildOverviewPage(snapshot.addresses, this._connections), buildLoginPage(), buildNetworksPage(snapshot), buildDevicesPage(), buildDevicePage(), buildPairPage()];
  }

  /** `webui.device.<id>.<поле>`: дії сторінки пристрою (назва, сесія, відкликання) — по одному пристрою. */
  override dicts(): ModuleDictionaries {
    return deviceDicts(this._devicesBridge.snapshot().devices);
  }

  /** `webui.live`: підтвердження Touch ID для захищеної дії; Mac відкриває форму, коли воно з'явилось. */
  override live(): Record<string, unknown> {
    return { proof: (this._owner.latest ? { id: this._owner.latest.id, action: this._owner.latest.action, expiresAt: this._owner.latest.expiresAt } : null) };
  }

  /** `webui.view.*`: адреси і збірка, пристрої, запити й код сполучення — без перезбирання сторінок. */
  override view(ctx: ModuleContext): Record<string, unknown> {
    return {
      sessions: sessionsView(this._sessionRows(), (key) => this._connections.label(key)),
      ...overviewView(this._addresses.list(), this._entryLogin, this._connections),
      // Пароль і ключ JWT: рядок «Пароль і ключі» тягне стан звідси (статус, чіп, час, пункт дії).
      password: passwordRowState(this._secretInput('dashboardPassword', this._password.isSet, 'MACONTROL_DASHBOARD_PASSWORD'), this._level.passwordMinLength()),
      jwtKey: jwtRowState(this._secretInput('jwtKey', !!this._secrets.get('jwtKey'), 'MACONTROL_JWT_KEY')),
      ...devicesView(this._devicesBridge.snapshot(), (adapter, externalId) => this._profileName(adapter, externalId)),
      // Глобальне «Це ви?» у Web UI: лише id запитів, що чекають; самі запити браузер бере з `api/devices/approvals`, якщо йому можна.
      approvals: { pending: this._pairing.pendingRequests().map((request) => request.id) },
      device: deviceViews(this._devicesBridge.snapshot().devices, (adapter, externalId) => this._profileName(adapter, externalId), (context) => this._entryLogin.effective(context)),
    };
  }

  override dockMenu(): UiNode[] {
    return webUiDockMenu(this._addresses.list());
  }

  /** Ім'я профілю мессенджера, що сполучив пристрій: «@username» або ім'я. Лише читання, профілі веде модуль пристроїв. */
  private _profileName(adapter: PairingAdapter, externalId: number): string | null {
    const profile = this._profiles.findByExternal(adapter, externalId);
    if (!profile) return null;
    return profile.username ? `@${profile.username}` : profile.name;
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
