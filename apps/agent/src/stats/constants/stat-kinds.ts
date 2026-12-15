import { BOT_JOURNAL_STAT_KINDS } from '../../bot-journal/constants/bot-stats';
import { GROUPS_STAT_KINDS } from '../../groups/constants/groups-stats';
import { MEMORY_STAT_KINDS } from '../../memory/constants/memory';
import { SERVER_INFO_STAT_KINDS } from '../../server-info/constants/server-stats';
import { SESSIONS_STAT_KINDS } from '../../sessions/constants/session-stats';
import { TELEGRAM_STAT_KINDS } from '../../telegram/constants/telegram-metrics';
import { TRAFFIC_STAT_KINDS } from '../../traffic/constants/traffic';
import { WEBHOOKS_STAT_KINDS } from '../../webhooks/constants/webhook-stats';

export type StatKind = 'counter' | 'gauge';

const kinds = new Map<string, StatKind>();
for (const declarations of [
  BOT_JOURNAL_STAT_KINDS,
  GROUPS_STAT_KINDS,
  MEMORY_STAT_KINDS,
  SERVER_INFO_STAT_KINDS,
  SESSIONS_STAT_KINDS,
  TELEGRAM_STAT_KINDS,
  TRAFFIC_STAT_KINDS,
  WEBHOOKS_STAT_KINDS,
]) {
  for (const [namespace, kind] of Object.entries(declarations)) {
    if (kinds.has(namespace)) throw new Error('Duplicate stats namespace: ' + namespace);
    kinds.set(namespace, kind);
  }
}

export function statKind(namespace: string, expected?: StatKind): StatKind {
  const kind = kinds.get(namespace);
  if (!kind) throw new Error('Undeclared stats namespace: ' + namespace);
  if (expected && kind !== expected) throw new Error(`Stats namespace ${namespace} is ${kind}, expected ${expected}`);
  return kind;
}

/** Generic totals and timelines expose only additive fields. */
export function isAdditiveStatus(kind: StatKind, status: string): boolean {
  return kind === 'counter' || status === 'n' || status === 'sum';
}
