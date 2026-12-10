import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Subscription, distinctUntilChanged, map, merge } from 'rxjs';
import type { DevicePairing, DevicePairingMode, DevicesSnapshot } from '@macontrol/contracts';
import { AGENT_CONFIG, AgentConfig } from '../../config/agent-config';
import { MacBridgeService } from '../../mac-bridge/services/mac-bridge.service';
import { RelayStateService } from '../../relay/state/relay-state.service';
import { TailscaleService } from '../../tailscale/services/tailscale';
import { findLanAddress } from '../../presence/helpers/find-lan-address';
import { describeUserAgent } from '../helpers/describe-user-agent';
import { DEVICE_PUBLIC_FIELDS } from '../constants/device-public-fields';
import { DevicesRepository } from '../repositories/devices.repository';
import { SecureChannelService } from '../../channel';
import { PairingService } from './pairing.service';

/**
 * Сторінка «Пристрої» в Mac-аппці: шле їй список сполучених пристроїв і посилання з кодом, виконує відкликання.
 * Іде лише через stdin/stdout, тобто лише з цього Mac: сполучений пристрій не може керувати іншими.
 */
@Injectable()
export class DevicesBridgeService implements OnModuleInit, OnModuleDestroy {
  private readonly _logger = new Logger(DevicesBridgeService.name);
  private _subscription?: Subscription;

  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _bridge: MacBridgeService,
    private readonly _devices: DevicesRepository,
    private readonly _pairing: PairingService,
    private readonly _relay: RelayStateService,
    private readonly _tailscale: TailscaleService,
    private readonly _channel: SecureChannelService,
  ) {}

  onModuleInit() {
    const relayOnlineChanged = this._relay.state$.pipe(
      map((state) => state.status === 'online'),
      distinctUntilChanged(),
    );
    const tailnetChanged = this._tailscale.state$.pipe(
      map((state) => `${state.running && state.serving}:${state.url}`),
      distinctUntilChanged(),
    );
    this._subscription = merge(relayOnlineChanged, tailnetChanged, this._pairing.changed$).subscribe(() => this._push());
    this._subscription.add(
      this._bridge.devices$.subscribe((request) => {
        // resetCodes сам шле changed$, тобто й знімок.
        if (request.action === 'newCode') return this._pairing.resetCodes();
        // Дозвіл і відкликання — захищені дії роутера бота (`approvePairing`, `revokeDevice`, Touch ID перед ними).
        // Міст їх не виконує: без доказу він дозволив би пристрій або відкликав його. Відхилення безпечне.
        if (request.action === 'revoke' || (request.action === 'answer' && request.approve)) {
          this._logger.warn(`devices ${request.action}: через міст вимкнено, лише захищена дія з Touch ID`);
        } else if (request.action === 'answer') {
          this._pairing.deny(request.requestId);
        }
        this._push();
      }),
    );
  }

  onModuleDestroy() {
    this._subscription?.unsubscribe();
  }

  private _push() {
    this._bridge.sendDevices(this.snapshot());
  }

  /** Пристрої, запити і посилання з кодом на кожен шлях; також для сторінки «Web UI → Пристрої» (QR там лише зі scope mac). */
  snapshot(): DevicesSnapshot {
    const devices = this._devices
      .findMany({}, { select: DEVICE_PUBLIC_FIELDS, order: { createdAt: 'DESC' } })
      .map(({ label, ...device }) => ({ ...device, name: label ?? describeUserAgent(device.userAgent) }));
    const requests = this._pairing.pendingRequests().map((request) => ({ ...request, name: describeUserAgent(request.userAgent) }));
    return { devices, requests, pairing: { local: this._localLink(), tailnet: this._tailnetLink(), remote: this._remoteLink() } };
  }

  /**
   * Локальне посилання на LAN-адресі, у будь-якій мережі. `k` — постійний ключ каналу сервера: з ним браузер
   * відкриває шифрований канал, і підмінити сервер у мережі вже не вийде (`docs/lan-channel-spec.md`).
   */
  private _localLink(): DevicePairing {
    const address = findLanAddress();
    if (!address) return { url: null, reason: 'noNetwork' };
    return this._link('local', `http://${address}:${this._config.httpPort}/`, { k: this._channel.publicKey });
  }

  /**
   * Tailscale: https://<mac>.ts.net через serve, з будь-якої мережі; пускає лише пристрої власника tailnet.
   * QR несе крок (`type`/`action`), а не сторінку: яку сторінку відкрити, вирішує веб (`/app/redirects`).
   */
  private _tailnetLink(): DevicePairing {
    const { url } = this._tailscale.state;
    if (!this._tailscale.isServing || !url) return { url: null, reason: 'tailnetOff' };
    const code = this._pairing.currentCodeInfo('tailnet');
    const query = new URLSearchParams({ type: 'pair', action: 'request', code: code.value });
    return { url: `${url}/app/redirects/?${query}`, expiresAt: new Date(code.expiresAt).toISOString() };
  }

  /** Дистанційне: сторінка /pair Web UI на Vercel, яка йде до Mac через relay. Без relay онлайн до Mac не достукатись. */
  private _remoteLink(): DevicePairing {
    if (!this._config.webhooxy) return { url: null, reason: 'disabled' };
    const dashboard = this._config.dashboardOrigins[0];
    if (!dashboard || this._relay.state.status !== 'online') return { url: null, reason: 'relayOff' };
    return this._link('remote', `${dashboard}/app/pair`);
  }

  private _link(mode: DevicePairingMode, base: string, extra: Record<string, string> = {}): DevicePairing {
    const code = this._pairing.currentCodeInfo(mode);
    const fragment = new URLSearchParams({ p: code.value, ...extra });
    return { url: `${base}#${fragment}`, expiresAt: new Date(code.expiresAt).toISOString() };
  }
}
