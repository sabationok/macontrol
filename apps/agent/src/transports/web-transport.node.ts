import { Inject, Injectable } from '@nestjs/common';
import { BindNode } from '@my-nestjs-kit/nodes';
import { AGENT_CONFIG, type AgentConfig } from '../config/agent-config';
import { TRANSPORT_HOST } from './transports.service';

/**
 * Транспорт `web`: HTTP-сервер агента, Web UI у домашній мережі (LAN). Поки агент живий — він слухає.
 * Окремий провайдер, а не контролер `UiController`: Nest віддає вузли `@BindNode` лише з провайдерів.
 */
@Injectable()
@BindNode({ bindings: [{ host: TRANSPORT_HOST, key: 'web' }] })
export class WebTransportNode {
  readonly id = 'web' as const;
  readonly title = 'Веб';
  readonly icon = { symbol: 'network', tone: 'accent' as const };

  constructor(@Inject(AGENT_CONFIG) private readonly _config: AgentConfig) {}

  status() {
    return { online: true, hint: `https, порт ${this._config.port}` };
  }
}
