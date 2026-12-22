import { Injectable } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { MODULE_MANIFESTS, type ModuleManifest } from '../modules/types/module-manifest';
import { NodesRegistry } from '@my-nestjs-kit/nodes';
import { proxyId, type AgentProxy } from './types/agent-proxy.types';
import type { AgentTransport } from './types/agent-transport.types';

/** Хост вузлів `@BindNode` для транспортів: ключ вузла = `AgentTransport.id`. */
export const TRANSPORT_HOST = 'transport';

type TransportNodes = Record<string, AgentTransport>;

/** Транспорти з вузлів Nest і проксі з маніфестів. */
@Injectable()
export class TransportsService {
  constructor(
    private readonly _nodes: NodesRegistry,
    private readonly _moduleRef: ModuleRef,
  ) {}

  list(): AgentTransport[] {
    const host = this._nodes.host<TransportNodes>(TRANSPORT_HOST);
    return host.keys().map((key) => host.getOrFail(key));
  }

  proxies(): AgentProxy[] {
    return this._moduleRef.get<readonly ModuleManifest[]>(MODULE_MANIFESTS, { strict: false })
      .flatMap((module) => module.proxies ?? [])
      .map((proxy) => ({ ...proxy, id: proxyId(proxy.protocol, proxy.provider) }));
  }
}
