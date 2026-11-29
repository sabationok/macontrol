import type { BotViaInfo } from '../../bot';
import type { ModuleSource } from '../../modules/types/module-source';
import { RELAY_PROXY_ID } from '../../relay/constants/relay-proxy';
import { TAILSCALE_PROXY_ID } from '../../tailscale/constants/tailscale-settings';

/**
 * Канал виклику з того, звідки його прийняв агент (не зі слів клієнта). null — Mac-аппка: їй дозволено все.
 * Web UI через relay webhooxy — канал webhooxy (Vercel лише робить rewrites туди). Невідомий проксі — вузол `proxy`.
 */
export function channelOf(source: ModuleSource, via: BotViaInfo): string | null {
  if (source === 'mac') return null;
  if (source === 'telegram') return 'telegram-macontrol-chat';
  if (via.proxy === TAILSCALE_PROXY_ID) return 'tailscale';
  if (via.proxy === RELAY_PROXY_ID) return 'webhooxy';
  if (via.proxy) return 'proxy';
  return 'lan';
}
