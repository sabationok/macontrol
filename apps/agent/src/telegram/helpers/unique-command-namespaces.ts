import type { BotCommandEntry } from '../services/bot-commands';

/** One entry per namespace, the first wins: a switch and a page row exist per namespace, not per command. */
export function uniqueCommandNamespaces(entries: BotCommandEntry[]): BotCommandEntry[] {
  const seen = new Set<string>();
  return entries.filter(({ namespace }) => !seen.has(namespace.namespace) && !!seen.add(namespace.namespace));
}
