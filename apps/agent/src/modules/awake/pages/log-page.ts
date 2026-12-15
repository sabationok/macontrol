import { AWAKE_DATA, awakeDataSource } from '../constants/awake-data';
import { AWAKE_LOG_PAGE } from '../constants/awake-pages';
import type { LogRecord, UiList, UiPage } from '@macontrol/contracts';
import { formatClock } from '../../helpers/format-clock';
import { isToday } from '../helpers/is-today';

/** `awake.log`: записи журналу рядками списку; дата — лише не за сьогодні. */
export function awakeLogLive(logs: LogRecord[], now: Date): UiList['items'] {
  return logs.map((log) => ({
    id: String(log.id),
    label: log.text,
    value: formatClock(log.at),
    hint: isToday(log.at, now) ? undefined : new Date(log.at).toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' }),
  }));
}

/** Сторінка «Журнал» системна: видна і на Mac, і у вебі, тож без scope local. Рядки — з `awake.log`. */
export function buildLogPage(): UiPage {
  return {
    id: AWAKE_LOG_PAGE,
    module: 'awake',
    title: 'Журнал',
    icon: { symbol: 'list.bullet.rectangle', tone: 'gray' },
    group: 'system',
    children: [
      {
        id: 'entries',
        type: 'section',
        children: [
          {
            id: 'logs',
            type: 'list',
            items: [],
            data: { source: awakeDataSource(AWAKE_DATA.log) },
            empty: 'Записів ще немає',
          },
        ],
      },
    ],
  };
}
