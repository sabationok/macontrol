import type { UiNode, UiPage } from '@macontrol/contracts';

/** Перевіряємо повне дерево до фільтрації за scope. */
export function assertTabsPlacement(page: Pick<UiPage, 'id' | 'children'>): void {
  function walk(nodes: UiNode[], parent: 'page' | 'section' | 'tab' | 'drillItem' | 'expand'): void {
    for (const [index, node] of nodes.entries()) {
      if (node.type === 'tabs') {
        if (index !== 0 || (parent !== 'page' && parent !== 'section')) {
          throw new Error(`Page "${page.id}": tabs "${node.id}" must be first in a page or section`);
        }
        for (const tab of node.tabs) walk(tab.children, 'tab');
      } else if (node.type === 'section') {
        walk(node.children, 'section');
      } else if (node.type === 'drillList') {
        for (const item of node.items) walk(item.children, 'drillItem');
      } else if (node.type === 'progress' && node.expand) {
        walk(node.expand.children, 'expand');
      }
    }
  }
  walk(page.children, 'page');
}
