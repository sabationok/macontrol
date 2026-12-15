import { generateWebKeys } from '@macontrol/channel';
import { Injectable } from '@nestjs/common';
import { SecureChannelService } from '../../channel';
import type { CreateWebClientDto } from '../dto/create-web-client.dto';
import type { WebClientEntity } from '../entities/web-client.entity';
import { WebClientsRepository } from '../repositories/web-clients.repository';
import { WebHostsRegistry } from './web-hosts.registry';
import { WebStoreSealer } from './web-store-sealer.service';

export interface WebClientEnv {
  MACONTROL_WEB_ID: string;
  MACONTROL_WEB_KEY: string;
  MACONTROL_SERVER_KEY: string;
}

export interface CreatedWebClient {
  client: WebClientEntity;
  env: WebClientEnv;
}

@Injectable()
export class WebClientsService {
  constructor(
    private readonly _clients: WebClientsRepository,
    private readonly _hosts: WebHostsRegistry,
    private readonly _channel: SecureChannelService,
    private readonly _sealer: WebStoreSealer,
  ) {}

  create(dto: CreateWebClientDto): CreatedWebClient {
    this._hosts.get(dto.host);
    const { webId, publicKey, privateKey } = generateWebKeys();
    const client = this._clients.create({
      webId,
      host: dto.host,
      label: dto.label,
      address: dto.address,
      publicKey,
      createdAt: new Date().toISOString(),
      revokedAt: null,
    });
    return { client, env: this._env(webId, privateKey) };
  }

  rotate(id: number): WebClientEnv {
    const client = this._require(id);
    if (client.revokedAt !== null) throw new Error('Веб відкликаний');
    const { publicKey, privateKey } = generateWebKeys();
    this._clients.update({ id }, { publicKey });
    this._sealer.forget(client.webId);
    return this._env(client.webId, privateKey);
  }

  revoke(id: number): void {
    const client = this._require(id);
    if (client.revokedAt === null) this._clients.update({ id }, { revokedAt: new Date().toISOString() });
    this._sealer.forget(client.webId);
  }

  list(): WebClientEntity[] {
    return this._clients.findMany({}, { order: { createdAt: 'DESC', id: 'DESC' } });
  }

  active(webId: string): WebClientEntity | null {
    const client = this._clients.findOne({ webId });
    return client?.revokedAt === null ? client : null;
  }

  private _require(id: number): WebClientEntity {
    const client = this._clients.findOne({ id });
    if (!client) throw new Error('Веб не знайдено');
    return client;
  }

  private _env(webId: string, privateKey: string): WebClientEnv {
    return {
      MACONTROL_WEB_ID: webId,
      MACONTROL_WEB_KEY: privateKey,
      MACONTROL_SERVER_KEY: this._channel.publicKey,
    };
  }
}
