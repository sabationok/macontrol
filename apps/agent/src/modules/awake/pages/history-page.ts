import { defineProps } from '@macontrol/contracts';
import type { SessionRecord, UiList, UiPage } from '@macontrol/contracts';
import { TRACKING_HISTORY_LIMIT } from '../constants/session-limits';
import { AWAKE_HISTORY_PAGE } from '../constants/awake-pages';
import { sessionListItem } from '../helpers/session-list-item';

/** `live.awake.history`: останні сесії рядками списку. */
export function awakeHistoryLive(sessions: SessionRecord[], now: Date): UiList['items'] {
  return sessions.map((session) => sessionListItem(session, now));
}

/** «Історія сесій»: список останніх сесій, окремо від графіків трекінгу. Рядки — з `live.awake.history`. */
export function buildAwakeHistoryPage(): UiPage {
  return {
    id: AWAKE_HISTORY_PAGE,
    module: 'awake',
    title: 'Історія сесій',
    icon: { symbol: 'clock.arrow.circlepath', tone: 'accent' },
    group: 'modules',
    children: [
      {
        id: 'history',
        type: 'section',
        title: `Останні ${TRACKING_HISTORY_LIMIT}`,
        children: [
          {
            id: 'sessions',
            type: 'list',
            items: [],
            bind: defineProps<UiList>({ items: 'live.awake.history' }),
            empty: 'Ще не було жодної сесії',
          },
        ],
      },
    ],
  };
}
