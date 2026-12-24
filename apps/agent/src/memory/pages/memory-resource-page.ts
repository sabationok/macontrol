import type { UiNode, UiPage } from '@macontrol/contracts';
import { MEMORY_MODULE, MEMORY_PAGE, memoryResourcePage, type MemoryResourceKind } from '../constants/memory';
import type { ModulePagesContext } from '../../modules/types/module-manifest';
import { MEMORY_RESOURCE, memoryResourceChart, memoryResourceRow, overview } from './memory-resource-nodes';
import { memoryTopSections } from './memory-page';
import { showUnless } from '@macontrol/contracts';

/**
 * Сторінка ресурсу (Процесор / Памʼять / Своп): один будівник на всі. «Зараз» — та сама смужка, що й на огляді (без акордеона),
 * «Статистика» — той самий графік. Процесор додає «Найбільше їдять», памʼять — «Стиснуто». Детальна, батько — «Огляд».
 */
export function buildMemoryResourcePage(kind: MemoryResourceKind, ctx: ModulePagesContext): UiPage {
  const spec = MEMORY_RESOURCE[kind];
  const now: UiNode[] = [memoryResourceRow(kind)];
  if (kind === 'memory') now.push({ id: 'compressed', type: 'row', label: 'Стиснуто', show: showUnless('memory.live.pressure', 'none'), data: overview('compressed') });
  return {
    id: memoryResourcePage(kind),
    module: MEMORY_MODULE,
    title: spec.title,
    icon: spec.icon,
    group: 'modules',
    parent: MEMORY_PAGE,
    detail: true,
    children: [
      { id: 'now', type: 'section', title: 'Зараз', children: now },
      { id: 'stats', type: 'section', title: 'Статистика', children: [memoryResourceChart(kind)] },
      ...(kind === 'cpu' ? memoryTopSections(ctx) : []),
    ],
  };
}
