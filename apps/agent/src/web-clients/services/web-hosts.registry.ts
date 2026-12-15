import { Injectable } from '@nestjs/common';
import type { WebHostId, WebHostProvider } from '../types/web-host.types';

@Injectable()
export class WebHostsRegistry {
  private readonly _hosts = new Map<WebHostId, WebHostProvider>();

  register(provider: WebHostProvider): void {
    this._hosts.set(provider.id, provider);
  }

  get(id: WebHostId): WebHostProvider {
    const host = this._hosts.get(id);
    if (!host) throw new Error('Невідомий хост вебу');
    return host;
  }

  list(): WebHostProvider[] {
    return [...this._hosts.values()];
  }
}
