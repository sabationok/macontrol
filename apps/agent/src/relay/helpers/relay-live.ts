import type { LiveValue } from '@macontrol/contracts';
import { RELAY_LIMIT_KEYS } from '../constants/relay-settings';
import type { RelayStateSnapshot } from '../types/relay-status.types';
import { effectiveLimit } from './effective-limit';
import { relaySessionListItem } from './relay-session-list-item';
import { RELAY_STATUS_VIEW } from './relay-status-label';

/** Ключ ліміту в стейті: `limits.<поле>` → `<поле>` (`live.relay.limits.hints.<поле>`). */
export function relayLimitStateKey(key: string): string {
  return key.replace(/^limits\./, '');
}

/**
 * `live.relay.*`: стан host-а, скільки сесій зараз, рядки підключення (URL, чого бракує; null — рядка немає), сесії
 * списком і що з лімітів діє у webhooxy (`limits.hints.<поле>`: «Діє: …» або звичайна підказка налаштування).
 */
export function relayLive(state: RelayStateSnapshot, settingHint: (key: string) => string | undefined): Record<string, LiveValue> {
  const view = RELAY_STATUS_VIEW[state.status];
  const { connection } = state;
  const missing = connection?.missing ?? [];
  return {
    host: {
      status: { label: view.label, tone: view.tone, pulse: state.status === 'connecting' },
      ...(state.reason ? { comment: state.reason } : {}),
    },
    viewers: String(state.viewers.length),
    url: connection ? { value: connection.url ?? 'немає для цього stage', hint: `stage ${connection.stage}` } : null,
    missing: missing.length ? { value: String(missing.length), hint: missing.join(', ') } : null,
    sessions: state.viewers.map(relaySessionListItem),
    limits: {
      footer: state.limits.error
        ? `webhooxy не прийняв останні ліміти (${state.limits.error}); діють попередні.`
        : 'Діють одразу, без перепідключення. «Як у webhooxy» — поле не передається.',
      hints: Object.fromEntries(
        RELAY_LIMIT_KEYS.map((key) => {
          const effective = effectiveLimit(state.limits.effective, key);
          return [relayLimitStateKey(key), effective === null ? (settingHint(key) ?? null) : `Діє: ${effective}`];
        }),
      ),
    },
  };
}
