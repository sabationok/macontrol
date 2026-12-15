import type { UiDrillList, UiDrillListItem } from '@macontrol/contracts';

export function drillListNode(
  id: string,
  items: UiDrillListItem[],
  options: Pick<UiDrillList, 'open' | 'scope'> = {},
): UiDrillList {
  return { id, type: 'drillList', items, ...options };
}
