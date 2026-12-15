import { Injectable } from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';
import { CONNECTION_TYPE_DICT, CONNECTION_TYPES, type ConnectionProviderStatus, type ConnectionType, type WebConnectionKey } from '@macontrol/contracts';
import { ConnectionProvider, type ConnectionProviderManifest } from '../decorators/connection-provider.decorator';
import type { ConnectionProviderDeclaration } from '../types/connection-provider.types';

/** Реєстр декларацій провайдерів з'єднань. */
@Injectable()
export class ConnectionsRegistry {
  constructor(private readonly _discovery: DiscoveryService) {}

  providers(): ConnectionProviderDeclaration[] {
    return this._discovery.getProviders({ metadataKey: ConnectionProvider.KEY })
      .map(({ instance }: { instance: ConnectionProviderManifest }) => instance.declaration());
  }

  /** Типи, які дає хоча б один зареєстрований провайдер (`direct` лишається поза: його провайдера немає). */
  types(): ConnectionType[] {
    return CONNECTION_TYPES.filter((type) => this.providersOf(type).length > 0);
  }

  providersOf(type: ConnectionType): ConnectionProviderDeclaration[] {
    return this.providers().filter((provider) => provider.types.includes(type));
  }

  /** Усі дійсні ключі `<type>.<provider>`. */
  keys(): WebConnectionKey[] {
    return this.types().flatMap((type) => this.providersOf(type).map((provider) => `${type}.${provider.id}` as WebConnectionKey));
  }

  isKey(key: string): boolean {
    return this.keys().includes(key as WebConnectionKey);
  }

  status(type: ConnectionType, provider: string): ConnectionProviderStatus {
    return this.providers().find((item) => item.id === provider)?.status(type) ?? { tone: 'gray', label: 'Невідомо', info: '' };
  }

  /** «Тип · провайдер» для людини; null, якщо ключа немає в реєстрі. */
  label(key: string | null): string | null {
    const [type, provider] = (key ?? '').split('.') as [ConnectionType?, string?];
    const typeLabel = type ? CONNECTION_TYPE_DICT[type]?.label : null;
    const providerLabel = provider ? this.providers().find((item) => item.id === provider)?.label : null;
    return typeLabel && providerLabel ? `${typeLabel} · ${providerLabel}` : null;
  }
}
