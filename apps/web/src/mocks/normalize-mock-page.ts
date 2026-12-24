// TODO(cleanup): прибрати разом з усією папкою `mocks/`, коли нові екрани прийдуть із сервера і прев'ю стане непотрібним.
import type { UiNode, UiNodeProps, UiNodeRow, UiPage, UiPageInfo, UiPageLayout } from '@macontrol/contracts';

/**
 * Мок-сторінка (вкладені вузли, як пише модуль в агенті) → таблиця рядків, як її шле агент. Повторює
 * `normalizePage` агента без `node:crypto`: id рядка `<сторінка>.<вузол>`, вкладка — `<tabs>.<вкладка>`.
 */
export function normalizeMockPage(page: UiPage): UiPageLayout {
  const rows: UiNodeRow[] = [];
  const taken = new Set<string>([page.id]);

  const claim = (parentId: string, localId: string, scoped = false): string => {
    const flat = `${page.id}.${localId}`;
    let id = scoped || taken.has(flat) ? `${parentId}.${localId}` : flat;
    for (let n = 2; taken.has(id); n++) id = `${parentId}.${localId}~${n}`;
    taken.add(id);
    return id;
  };

  const add = (id: string, parentId: string | null, node: UiNodeProps): UiNodeRow => {
    const row: UiNodeRow = { id, parentId, children: [], node };
    rows.push(row);
    return row;
  };

  const walk = (nodes: UiNode[], parent: UiNodeRow) => {
    for (const node of nodes) {
      const id = claim(parent.id, node.id);
      parent.children.push(id);
      if (node.type === 'section') {
        const { id: _id, children, ...props } = node;
        walk(children, add(id, parent.id, props));
      } else if (node.type === 'drillList') {
        const { id: _id, items, ...props } = node;
        const row = add(id, parent.id, props);
        for (const { id: value, children, ...item } of items) {
          const itemId = claim(id, `${node.id}.${value}`);
          row.children.push(itemId);
          walk(children, add(itemId, id, { ...item, type: 'drillItem', value }));
        }
      } else if (node.type === 'tabs') {
        const { id: _id, tabs, ...props } = node;
        const row = add(id, parent.id, props);
        for (const tab of tabs) {
          const tabId = claim(id, tab.id, true);
          row.children.push(tabId);
          walk(tab.children, add(tabId, id, { type: 'tab', value: tab.id, label: tab.label }));
        }
      } else if (node.type === 'progress' && node.expand) {
        const { id: _id, expand, ...props } = node;
        const row = add(id, parent.id, { ...props, expand: { ...(expand.expanded !== undefined ? { expanded: expand.expanded } : {}) } });
        walk(expand.children, row);
      } else {
        const { id: _id, ...props } = node;
        add(id, parent.id, props as UiNodeProps);
      }
    }
  };

  walk(page.children, add(page.id, null, { type: 'page' }));
  return { id: page.id, rev: 'mock', root: page.id, nodes: Object.fromEntries(rows.map((row) => [row.id, row])) };
}

/** Сторінка без вузлів — рядок індексу роутів. */
export function pageInfo({ children: _children, ...info }: UiPage): UiPageInfo {
  return info;
}
