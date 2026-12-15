import { Injectable } from '@nestjs/common';
import { TAILSCALE_LABEL } from '../../connections';
import { ConnectionProvider, type ConnectionProviderDeclaration, type ConnectionProviderManifest } from '../../connections';
import { TailscaleService } from './tailscale/tailscale.service';

/** Оголошує Tailscale як провайдера `tunnel` (serve / funnel) і `private-network` (tailnet). */
@Injectable()
@ConnectionProvider()
export class TailscaleConnectionProvider implements ConnectionProviderManifest {
  constructor(
    private readonly _tailscale: TailscaleService,
  ) {}

  declaration(): ConnectionProviderDeclaration {
    return {
      id: 'tailscale',
      label: TAILSCALE_LABEL,
      description: 'Приватна мережа tailnet; serve виводить Web UI на https з адресою *.ts.net.',
      types: ['tunnel', 'private-network'],
      status: (type) => {
        const state = this._tailscale.state;
        if (!state.installed) return { tone: 'gray', label: 'Не встановлено', info: 'Tailscale не встановлено на цьому Mac.' };
        if (!state.running) return { tone: 'gray', label: 'Вимкнено', info: state.error ?? 'Mac не в tailnet.' };
        if (type === 'tunnel') return state.serving ? { tone: 'green', label: 'Працює', info: state.url ?? 'serve увімкнено' } : { tone: 'gray', label: 'Вимкнено', info: 'serve вимкнено' };
        return { tone: 'green', label: 'Працює', info: 'Mac у tailnet.' };
      },
    };
  }
}
