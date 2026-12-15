import type { UiPage } from '@macontrol/contracts';
import { MEMORY_DATA, MEMORY_HISTORY_PAGE, MEMORY_MODULE, memoryDataSource } from '../constants/memory';

/** «Памʼять · Історія»: підйоми тиску, попередження, закриті програми. Рядки — з джерела `memory.events`. */
export function buildMemoryHistoryPage(): UiPage {
  return {
    id: MEMORY_HISTORY_PAGE,
    module: MEMORY_MODULE,
    title: 'Історія',
    icon: { symbol: 'clock.arrow.circlepath', tone: 'gray' },
    group: 'modules',
    children: [
      {
        id: 'events',
        type: 'section',
        title: 'Події',
        footer: 'Зберігаються 30 днів.',
        children: [{ id: 'events.list', type: 'list', empty: 'Подій ще не було', items: [], data: { source: memoryDataSource(MEMORY_DATA.events) } }],
      },
    ],
  };
}
