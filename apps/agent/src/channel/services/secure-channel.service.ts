import { Inject, Injectable } from '@nestjs/common';
import { dirname, join } from 'node:path';
import { decodeBase64Url, deviceBodyKeyFromServer, encodeBase64Url, generateKeyPair, publicKeyOf, webStoreKey } from '@macontrol/channel';
import { readPrivateJson, writePrivateJson } from '../../common/private-json-file';
import { AGENT_CONFIG, type AgentConfig } from '../../config/agent-config';

const KEY_FILE = 'channel-key.json';

interface ChannelKeyFile {
  privateKey: string;
}

/**
 * Постійний X25519-ключ сервера (`docs/lan-channel-spec.md`). Лежить поруч із базою (0600), його публічна частина
 * їде в QR і в `GET /api/encryption`. Приватний ключ не виходить за цей клас: назовні — лише похідні ключі.
 */
@Injectable()
export class SecureChannelService {
  private readonly _staticKey: Uint8Array;
  readonly publicKey: string;

  constructor(@Inject(AGENT_CONFIG) config: AgentConfig) {
    const path = join(dirname(config.dbPath), KEY_FILE);
    const stored = readPrivateJson<ChannelKeyFile>(path);
    let key = stored?.privateKey ? decodeBase64Url(stored.privateKey) : null;
    if (!key || key.length !== 32) {
      key = generateKeyPair().privateKey;
      writePrivateJson(path, { privateKey: encodeBase64Url(key) } satisfies ChannelKeyFile);
    }
    this._staticKey = key;
    this.publicKey = publicKeyOf(key);
  }

  /** Ключ сховища одного вебу. */
  webStoreKey(webPublicKey: string, webId: string): Uint8Array {
    return webStoreKey(this._staticKey, webPublicKey, webId);
  }

  /** Ключ підпису і тіла запитів пристрою (`docs/lan-channel-spec.md`); кидає на кривий ключ пристрою. */
  deviceBodyKey(devicePublicKey: string, deviceId: number): Uint8Array {
    return deviceBodyKeyFromServer(this._staticKey, devicePublicKey, deviceId);
  }
}
