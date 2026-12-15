import { sealStoreValue } from '@macontrol/channel';
import { Injectable } from '@nestjs/common';
import { SecureChannelService } from '../../channel';
import { WebClientsRepository } from '../repositories/web-clients.repository';

interface CachedKey {
  publicKey: string;
  key: Uint8Array;
}

@Injectable()
export class WebStoreSealer {
  private readonly _keys = new Map<string, CachedKey>();

  constructor(
    private readonly _clients: WebClientsRepository,
    private readonly _channel: SecureChannelService,
  ) {}

  forget(webId: string): void {
    this._keys.delete(webId);
  }

  seal(webId: string, storeKey: string, value: string): string {
    // Навіть за наявності ключа в кеші перевіряємо відкликання.
    const client = this._clients.findOne({ webId });
    if (!client || client.revokedAt !== null) throw new Error('Веб невідомий або відкликаний');
    let cached = this._keys.get(webId);
    if (!cached || cached.publicKey !== client.publicKey) {
      cached = { publicKey: client.publicKey, key: this._channel.webStoreKey(client.publicKey, webId) };
      this._keys.set(webId, cached);
    }
    return sealStoreValue(cached.key, storeKey, value);
  }
}
