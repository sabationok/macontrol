import type { ChannelKeys, ReplayWindow } from '@macontrol/channel';

/** Відкритий канал у пам'яті сервера; рестарт їх стирає, браузер робить новий `hello`. */
export interface OpenChannel {
  id: string;
  keys: ChannelKeys;
  /** Пристрій, що підписав `hello`; null — анонімний канал (лише публічні роути: сполучення). */
  deviceId: number | null;
  replay: ReplayWindow;
  lastUsedAt: number;
}

/** Що middleware каналу кладе в запит після розшифрування. */
export interface ChannelContext {
  id: string;
  deviceId: number | null;
}
