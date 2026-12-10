import { defineProps } from '@macontrol/contracts';
import type { SleepTimerRecord, UiList, UiPage } from '@macontrol/contracts';
import { SLEEP_HISTORY_LIMIT } from '../constants/sleep-limits';
import { sleepTimerListItem } from '../helpers/sleep-timer-list-item';

/** `live.sleep.history`: останні таймери рядками списку. */
export function sleepHistoryLive(timers: SleepTimerRecord[]): UiList['items'] {
  return timers.slice(0, SLEEP_HISTORY_LIMIT).map(sleepTimerListItem);
}

/** «Історія таймерів»: лише список; підсумки й графіки — на «Трекінгу». Рядки — з `live.sleep.history`. */
export function buildHistoryPage(): UiPage {
  return {
    id: 'sleep-history',
    module: 'sleep',
    title: 'Історія таймерів',
    icon: { symbol: 'clock.arrow.circlepath', tone: 'accent' },
    group: 'modules',
    children: [
      {
        id: 'history',
        type: 'section',
        title: `Останні ${SLEEP_HISTORY_LIMIT}`,
        children: [
          {
            id: 'timers',
            type: 'list',
            items: [],
            bind: defineProps<UiList>({ items: 'live.sleep.history' }),
            empty: 'Ще не було жодного таймера',
          },
        ],
      },
    ],
  };
}
