import type { UiDataSpec, UiItems, UiPage } from '@macontrol/contracts';
import { MEMORY_DATA, MEMORY_MODULE, MEMORY_PAGE, MEMORY_SYSTEM_PAGE, memoryDataSource } from '../constants/memory';

const overview = (part: string): UiDataSpec => ({ source: memoryDataSource(MEMORY_DATA.overview), query: { part } });

/**
 * «Памʼять · Система»: привʼязана й стиснена памʼять. Це підсумки ядра: воркер не дає їх за процесами, тож розбивки немає;
 * лише `kernel_task`, якщо він є в замірі. Детальна, дані з `memory.overview`.
 */
export function buildMemorySystemPage(): UiPage {
  return {
    id: MEMORY_SYSTEM_PAGE,
    module: MEMORY_MODULE,
    title: 'Система',
    icon: { symbol: 'memorychip', tone: 'yellow' },
    group: 'modules',
    parent: MEMORY_PAGE,
    detail: true,
    children: [
      {
        id: 'system.parts',
        type: 'section',
        footer: 'macOS не ділить цю памʼять за процесами.',
        children: [
          { id: 'wired', type: 'row', label: 'Привʼязана', hint: 'Памʼять ядра й драйверів, її не можна стиснути чи вивантажити.', data: overview('system.wired') },
          { id: 'compressed', type: 'row', label: 'Стиснена', hint: 'Сторінки програм, які macOS стиснула замість свопу.', data: overview('system.compressed') },
        ],
      },
      kernelItems('web'),
      kernelItems('mac'),
    ],
  };
}

function kernelItems(scope: 'web' | 'mac'): UiItems {
  return { id: scope === 'web' ? 'system.kernel' : 'system.kernel.mac', type: 'items', scope, items: [], data: overview(`system.kernel.${scope}`) };
}
