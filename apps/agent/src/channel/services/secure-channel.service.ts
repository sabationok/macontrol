import { Inject, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import {
  decodeBase64Url,
  encodeBase64Url,
  generateKeyPair,
  openRequest,
  publicKeyOf,
  ReplayWindow,
  serverChannelKeys,
  webStoreKey,
  type ChannelHelloReply,
  type ChannelRequest,
} from '@macontrol/channel';
import { readPrivateJson, writePrivateJson } from '../../common/private-json-file';
import { AGENT_CONFIG, type AgentConfig } from '../../config/agent-config';
import type { OpenChannel } from '../types/channel.types';

/** Канал без запитів довше — забувається. */
const CHANNEL_IDLE_MS = 30 * 60 * 1000;
/** Більше відкритих каналів не тримаємо: найстаріший іде першим. */
const MAX_CHANNELS = 256;
const KEY_FILE = 'channel-key.json';

interface ChannelKeyFile {
  privateKey: string;
}

/** Результат розшифрування кадру: канал і запит у ньому. */
export interface OpenedFrame {
  channel: OpenChannel;
  counter: number;
  request: ChannelRequest;
}

/**
 * Шифрований канал Web UI ↔ сервер (`docs/lan-channel-spec.md`). Постійний X25519-ключ сервера лежить поруч із
 * базою (0600), його публічна частина їде в QR. Канали — лише в пам'яті. Хто підписав `hello`, вирішує модуль
 * пристроїв; тут лише криптографія і строки.
 */
@Injectable()
export class SecureChannelService {
  private readonly _staticKey: Uint8Array;
  readonly publicKey: string;
  private readonly _channels = new Map<string, OpenChannel>();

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

  /** Новий канал на одноразовий ключ браузера `clientEphemeral`; кидає RangeError на кривий ключ. */
  open(clientEphemeral: string, deviceId: number | null): ChannelHelloReply {
    this._prune();
    const id = randomBytes(16).toString('base64url');
    const ephemeral = generateKeyPair();
    const keys = serverChannelKeys(ephemeral.privateKey, this._staticKey, clientEphemeral, id);
    this._channels.set(id, { id, keys, deviceId, replay: new ReplayWindow(), lastUsedAt: Date.now() });
    return { id, e: ephemeral.publicKey, s: this.publicKey };
  }

  /** null — каналу немає (рестарт, строк); кидає, якщо кадр підроблено або повторено. */
  openFrame(id: string, frame: string): OpenedFrame | null {
    const channel = this._channels.get(id);
    if (!channel || Date.now() - channel.lastUsedAt > CHANNEL_IDLE_MS) {
      this._channels.delete(id);
      return null;
    }
    const { counter, request } = openRequest(channel.keys.c2s, id, frame);
    if (!channel.replay.accept(counter)) throw new RangeError('Replayed frame');
    channel.lastUsedAt = Date.now();
    return { channel, counter, request };
  }

  private _prune(): void {
    const now = Date.now();
    for (const [id, channel] of this._channels) if (now - channel.lastUsedAt > CHANNEL_IDLE_MS) this._channels.delete(id);
    while (this._channels.size >= MAX_CHANNELS) {
      const oldest = [...this._channels.values()].reduce((a, b) => (a.lastUsedAt <= b.lastUsedAt ? a : b));
      this._channels.delete(oldest.id);
    }
  }
}
