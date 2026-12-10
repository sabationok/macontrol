import { defineProps } from '@macontrol/contracts';
import type { UiList, UiPage } from '@macontrol/contracts';
import { MEMORY_HISTORY_PAGE, MEMORY_MODULE } from '../constants/memory';

/** «Памʼять · Історія»: підйоми тиску, попередження, закриті програми. Рядки — з `live.memory.events`. */
export function buildMemoryHistoryPage(): UiPage {
  return {
    id: MEMORY_HISTORY_PAGE,
    module: MEMORY_MODULE,
    title: 'Історія',
    icon: { symbol: 'clock.arrow.circlepath', tone: 'gray' },
    group: 'modules',
    children: [
      {
        id: 'memory-events',
        type: 'section',
        title: 'Події',
        footer: 'Зберігаються 30 днів.',
        children: [{ id: 'memory-events-list', type: 'list', empty: 'Подій ще не було', items: [], bind: defineProps<UiList>({ items: 'live.memory.events' }) }],
      },
    ],
  };
}
