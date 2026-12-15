import { SLEEP_DATA, sleepDataSource } from '../constants/sleep-data';
import { SLEEP_HISTORY_PAGE } from '../constants/sleep-pages';
import type { SleepTimerRecord, UiList, UiPage } from '@macontrol/contracts';
import { SLEEP_HISTORY_LIMIT } from '../constants/sleep-limits';
import { sleepTimerListItem } from '../helpers/sleep-timer-list-item';

/** `sleep.history`: останні таймери рядками списку. */
export function sleepHistoryLive(timers: SleepTimerRecord[]): UiList['items'] {
  return timers.slice(0, SLEEP_HISTORY_LIMIT).map(sleepTimerListItem);
}

/** «Історія таймерів»: лише список; підсумки й графіки — на «Трекінгу». Рядки — з `sleep.history`. */
export function buildHistoryPage(): UiPage {
  return {
    id: SLEEP_HISTORY_PAGE,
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
            data: { source: sleepDataSource(SLEEP_DATA.history) },
            empty: 'Ще не було жодного таймера',
          },
        ],
      },
    ],
  };
}
