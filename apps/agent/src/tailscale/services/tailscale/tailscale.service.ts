import { Inject, Injectable, Logger } from '@nestjs/common';
import { BehaviorSubject } from 'rxjs';
import { AGENT_CONFIG, type AgentConfig } from '../../../config/agent-config';
import { isServingPort, rootProxyTarget } from '../../helpers/is-serving-port';
import { parseTailscaleStatus } from '../../helpers/parse-tailscale-status';
import { findTailscaleCli, runTailscale } from '../../helpers/run-tailscale';
import { TAILSCALE_LABEL } from '../../../connections';
import type { StatusFields } from '../../../modules/types/module-manifest';
import { TAILSCALE_ICON } from '../../constants/tailscale-icon';
import { TAILSCALE_NOTIFICATIONS } from '../../constants/tailscale-notifications';
import { TAILSCALE_SETTINGS } from '../../constants/tailscale-settings';
import { TailscaleNotifications, TailscaleProxies, TailscaleSettings, TailscaleStatus } from '../../tailscale.decorators';
import type { TailscaleState } from '../../types/tailscale-state.types';

const INITIAL: TailscaleState = { installed: false, running: false, dnsName: null, url: null, login: null, serving: false, error: null };

/**
 * Tailscale як проксі до вебу: `tailscale serve` веде https://<mac>.ts.net на tailnet-порт агента (TLS — у Tailscale).
 * serve веде на окремий порт агента лише на 127.0.0.1 (`tailnetPort`), тож запит туди — завжди з tailnet.
 */
@TailscaleSettings(TAILSCALE_SETTINGS)
@TailscaleNotifications(TAILSCALE_NOTIFICATIONS)
// A function of the instance: the proxy's status reads this service's state, and the title is read when the list is built.
@TailscaleProxies((owner) => {
  const service = owner as TailscaleService;
  return [
    {
      protocol: 'http',
      provider: 'tailscale',
      via: 'web',
      title: TAILSCALE_LABEL,
      icon: TAILSCALE_ICON,
      status: () => {
        const state = service.state;
        if (!state.installed) return { online: false, hint: 'Tailscale не встановлено' };
        if (!state.running) return { online: false, hint: state.error ?? 'Mac не в tailnet' };
        return { online: state.serving, hint: state.serving && state.url ? state.url : 'serve вимкнено' };
      },
    },
  ];
})
@Injectable()
export class TailscaleService {
  private readonly _logger = new Logger(TailscaleService.name);
  readonly state$ = new BehaviorSubject<TailscaleState>(INITIAL);

  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
  ) {}

  get state(): TailscaleState {
    return this.state$.value;
  }

  @TailscaleStatus()
  status(): StatusFields | null {
    const { installed, running, serving, dnsName } = this.state;
    return installed ? { running, serving, host: serving ? dnsName : null } : null;
  }

  /** Можна приймати запити з tailnet: Mac у tailnet і serve веде на агента. */
  get isServing(): boolean {
    return this.state.running && this.state.serving;
  }

  /** Запит з tailnet від власника Mac. Інші логіни tailnet (спільні пристрої, друзі) не пускаємо. */
  isOwner(login: string | null): boolean {
    return !!login && !!this.state.login && login.toLowerCase() === this.state.login.toLowerCase();
  }

  async refresh() {
    const cli = this._config.tailscale ? findTailscaleCli() : null;
    if (!cli) return this._set({ ...INITIAL });
    try {
      const status = parseTailscaleStatus(await runTailscale(cli, ['status', '--json']));
      const { tailnetPort, tailnetHttpsPort } = this._config;
      let serveStatus = status.running ? await runTailscale(cli, ['serve', 'status', '--json']) : '';
      // Раніше MaControl тримав корінь https:443; тепер він на своєму порту, а 443 вільний для інших програм.
      if (tailnetHttpsPort !== 443 && isServingPort(serveStatus, tailnetPort, 443)) {
        await runTailscale(cli, ['serve', '--https=443', '--set-path=/', 'off']);
        await runTailscale(cli, ['serve', '--bg', `--https=${tailnetHttpsPort}`, `http://127.0.0.1:${tailnetPort}`]);
        this._logger.log(`tailscale serve moved from https:443 to https:${tailnetHttpsPort}`);
        serveStatus = await runTailscale(cli, ['serve', 'status', '--json']);
      }
      const serving = status.running ? isServingPort(serveStatus, tailnetPort, tailnetHttpsPort) : false;
      const url = status.dnsName ? `https://${status.dnsName}${tailnetHttpsPort === 443 ? '' : `:${tailnetHttpsPort}`}` : null;
      this._set({ installed: true, ...status, url, serving, error: null });
    } catch (error) {
      const { message, cause } = error as Error;
      // Повний рядок CLI — лише в журнал і лише при зміні, щоб опитування не засмічувало його.
      if (message !== this.state.error) this._logger.warn(`tailscale status: ${cause ?? message}`);
      this._set({ ...INITIAL, installed: true, error: message });
    }
  }

  /**
   * Перемикач «Через Tailscale»: вмикає serve на tailnet-порт агента або прибирає його. Чужий serve не чіпаємо:
   * корінь, який уже веде на іншу програму, не перезаписуємо, а вимикаємо лише свій handler `/`
   * (`--https=<порт> off` без `--set-path` знімає весь порт разом із чужими шляхами).
   */
  async apply(enabled: boolean) {
    await this.refresh();
    const cli = this._config.tailscale ? findTailscaleCli() : null;
    const { running, serving } = this.state;
    if (!cli || !running || enabled === serving) return;
    const httpsPort = this._config.tailnetHttpsPort;
    try {
      if (enabled) {
        const taken = rootProxyTarget(await runTailscale(cli, ['serve', 'status', '--json']), httpsPort);
        if (taken) throw new Error(`https:${httpsPort} / уже веде на ${taken}: це інша програма, не перезаписую`);
        await runTailscale(cli, ['serve', '--bg', `--https=${httpsPort}`, `http://127.0.0.1:${this._config.tailnetPort}`]);
      } else await runTailscale(cli, ['serve', `--https=${httpsPort}`, '--set-path=/', 'off']);
      this._logger.log(`tailscale serve ${enabled ? 'on' : 'off'}`);
    } catch (error) {
      this._logger.warn(`tailscale serve failed: ${(error as Error).message}`);
      this._set({ ...this.state, error: (error as Error).message });
    }
    await this.refresh();
  }

  private _set(state: TailscaleState) {
    if (JSON.stringify(state) !== JSON.stringify(this.state)) this.state$.next(state);
  }
}
