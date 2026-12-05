// TODO(cleanup): прибрати разом з усією папкою `mocks/`, коли нові екрани прийдуть із сервера.
import type { UiNode, UiNodeRow, UiPageLayout } from '@macontrol/contracts';
import type { PagePatch, PatchInsert } from './mock-module';
import { normalizeMockPage } from './normalize-mock-page';

const PREVIEW_LABEL = "Прев'ю";
/** Префікс локальних id вставок: не зіткнутися з вузлами сервера. */
const ID_PREFIX = 'pv-';

/** Позначка на верхньому вузлі вставки: секція — бейдж, рядок — підпис у hint, повідомлення — у заголовку. */
function markPreview(node: UiNode): UiNode {
  const id = ID_PREFIX + node.id;
  switch (node.type) {
    case 'section':
      return { ...node, id, status: { label: PREVIEW_LABEL.toLowerCase(), tone: 'orange' } };
    case 'notice':
      return { ...node, id, title: node.title ? `${PREVIEW_LABEL} · ${node.title}` : PREVIEW_LABEL };
    case 'switch':
    case 'select':
    case 'row':
      return { ...node, id, hint: node.hint ? `${PREVIEW_LABEL} · ${node.hint}` : PREVIEW_LABEL };
    default:
      return { ...node, id };
  }
}

function insertAt(children: string[], ids: string[], at: PatchInsert, rowId: (local: string) => string): string[] | null {
  const anchor = at.before ?? at.after;
  if (!anchor) return [...children, ...ids];
  const index = children.indexOf(rowId(anchor));
  if (index < 0) return null;
  const cut = at.before ? index : index + 1;
  return [...children.slice(0, cut), ...ids, ...children.slice(cut)];
}

/**
 * Живу сторінку сервера доповнює новими вузлами з `patches`. Вставки нормалізуються тим самим кодом, що й мок-сторінки,
 * і переносяться під свого батька. Сервер не має батька чи сусіда — вставку пропускаємо, сторінка лишається серверною.
 */
export function patchLayout(layout: UiPageLayout, patches: PagePatch[], now: Date): UiPageLayout {
  const own = patches.filter((p) => p.pageId === layout.id);
  if (own.length === 0) return layout;
  const rowId = (local: string) => `${layout.id}.${local}`;
  const nodes: Record<string, UiNodeRow> = { ...layout.nodes };
  let changed = false;
  for (const insert of own.flatMap((p) => p.inserts)) {
    const parentId = insert.parent ? rowId(insert.parent) : layout.root;
    const parent = nodes[parentId];
    if (!parent) continue;
    // Нова вкладка в серверних `tabs`: вузли — її вміст, рядок вкладки стає дитиною серверних вкладок.
    const inserted = insert.tab
      ? [{ id: `tabs-${insert.tab.id}`, type: 'tabs' as const, tabs: [{ id: insert.tab.id, label: `${insert.tab.label} · ${PREVIEW_LABEL.toLowerCase()}`, children: insert.nodes(now) }] }]
      : insert.nodes(now);
    const added = normalizeMockPage({ id: layout.id, module: '', title: '', icon: { symbol: '', tone: 'gray' }, group: 'modules', children: inserted.map(markPreview) });
    const wrapper = insert.tab ? added.nodes[added.root].children[0] : null;
    const top = wrapper ? added.nodes[wrapper].children : added.nodes[added.root].children;
    if (top.some((id) => nodes[id])) continue;
    const children = insertAt(parent.children, top, insert, rowId);
    if (!children) continue;
    for (const row of Object.values(added.nodes)) {
      if (row.id === added.root || row.id === wrapper) continue;
      nodes[row.id] = row.parentId === added.root || row.parentId === wrapper ? { ...row, parentId } : row;
    }
    nodes[parentId] = { ...parent, children };
    changed = true;
  }
  return changed ? { ...layout, rev: `${layout.rev}+preview`, nodes } : layout;
}

/** Сторінки, які прев'ю доповнює: у меню вони з позначкою «прев'ю». */
export const patchedPageIds = (patches: PagePatch[]) => new Set(patches.map((p) => p.pageId));
