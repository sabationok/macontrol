import type { UiNode, UiPage } from '@macontrol/contracts';

/** Перевіряємо повне дерево до фільтрації за scope. */
export function assertTabsPlacement(page: Pick<UiPage, 'id' | 'children'>): void {
  function walk(nodes: UiNode[], parent: 'page' | 'section' | 'tab' | 'drillItem'): void {
    for (const [index, node] of nodes.entries()) {
      if (node.type === 'tabs') {
        if (index !== 0 || (parent !== 'page' && parent !== 'section')) {
          throw new Error(`Page "${page.id}": tabs "${node.id}" must be first in a page or section`);
        }
        if (node.shared) walk(node.shared, 'tab');
        for (const tab of node.tabs) walk(tab.children, 'tab');
      } else if (node.type === 'section') {
        walk(node.children, 'section');
      } else if (node.type === 'drillList') {
        for (const item of node.items) walk(item.children, 'drillItem');
      }
    }
  }
  walk(page.children, 'page');
}
