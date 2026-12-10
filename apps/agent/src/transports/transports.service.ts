import { Injectable } from '@nestjs/common';
import { NodesRegistry } from '@my-nestjs-kit/nodes';
import { proxyId, type AgentProxy } from './types/agent-proxy.types';
import type { AgentTransport } from './types/agent-transport.types';

/** Хост вузлів `@BindNode` для транспортів: ключ вузла = `AgentTransport.id`. */
export const TRANSPORT_HOST = 'transport';

type TransportNodes = Record<string, AgentTransport>;

/**
 * Реєстр транспортів Агента і проксі до них. Транспорти не реєструють себе самі: кожен клас з `@BindNode` (хост
 * `transport`) віддає `NodesRegistry`, а тут вони читаються з хоста. Проксі поки реєструються як раніше.
 */
@Injectable()
export class TransportsService {
  private readonly _proxies = new Map<string, AgentProxy>();

  constructor(private readonly _nodes: NodesRegistry) {}

  registerProxy(proxy: Omit<AgentProxy, 'id'>) {
    const id = proxyId(proxy.protocol, proxy.provider);
    this._proxies.set(id, { ...proxy, id });
  }

  list(): AgentTransport[] {
    const host = this._nodes.host<TransportNodes>(TRANSPORT_HOST);
    return host.keys().map((key) => host.getOrFail(key));
  }

  proxies(): AgentProxy[] {
    return [...this._proxies.values()];
  }
}
