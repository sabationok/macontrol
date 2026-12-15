import { Inject, Injectable } from '@nestjs/common';
import { WEBHOOXY_LABEL } from '../../connections';
import { ConnectionProvider, type ConnectionProviderDeclaration, type ConnectionProviderManifest } from '../../connections';
import { AGENT_CONFIG, type AgentConfig } from '../../config/agent-config';

/** Оголошує webhooxy як провайдера `relay`, `tunnel` і `proxy`; стан — чи ввімкнено його на цьому сервері. */
@Injectable()
@ConnectionProvider()
export class WebhooxyConnectionProvider implements ConnectionProviderManifest {
  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
  ) {}

  declaration(): ConnectionProviderDeclaration {
    return {
      id: 'webhooxy',
      label: WEBHOOXY_LABEL,
      description: 'Наш сервіс: relay, проксі і тунель для Web UI поза домашньою мережею.',
      types: ['relay', 'tunnel', 'proxy'],
      status: () =>
        this._config.webhooxy
          ? { tone: 'green', label: 'Працює', info: this._config.webhooxyUrl ?? 'Адреса Webhooxy не задана.' }
          : { tone: 'gray', label: 'Вимкнено', info: 'Webhooxy вимкнено на сервері.' },
    };
  }
}
