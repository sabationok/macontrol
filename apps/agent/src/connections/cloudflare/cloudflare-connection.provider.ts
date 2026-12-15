import { Injectable } from '@nestjs/common';
import { ConnectionProvider, type ConnectionProviderManifest } from '../decorators/connection-provider.decorator';
import type { ConnectionProviderDeclaration } from '../types/connection-provider.types';

/** Cloudflare Tunnel: поки лише оголошення; стан «Не налаштовано», доки тунель не налаштовано. */
@Injectable()
@ConnectionProvider()
export class CloudflareConnectionProvider implements ConnectionProviderManifest {
  declaration(): ConnectionProviderDeclaration {
    return {
      id: 'cloudflare',
      label: 'Cloudflare',
      description: 'Cloudflare Tunnel (cloudflared) виводить Web UI з Mac назовні без відкритого порту.',
      types: ['tunnel'],
      status: () => ({ tone: 'gray', label: 'Не налаштовано', info: 'Тунель Cloudflare ще не налаштовано.' }),
    };
  }
}
