import { isIPv4 } from 'node:net';

export function isTelegramButtonUrl(url: string): boolean {
  const parsed = URL.parse(url);
  if (!parsed || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) return false;

  const hostname = parsed.hostname.replace(/\.$/, '');
  return hostname !== 'localhost' && hostname !== '[::1]' && !(isIPv4(hostname) && hostname.startsWith('127.'));
}

