import type { UiNodeProps, UiPageInfo, UiPageLayout, UiShell } from '@macontrol/contracts';

/** Сторінки, з яких збирається зміст: `null` — сервер такої не знає, немає запису — ще не прийшла. */
export type AppPages = ReadonlyMap<string, UiPageLayout | null>;

/** Рядок плоского вигляду: як на дроті — id, батько, діти за порядком і пропи. Рядки йдуть списком: id — крапкові шляхи, не ключі. */
export interface AppIndexRow {
  id: string;
  kind: 'module' | 'page' | 'node';
  parentId: string | null;
  children: string[];
  /** Сторінка без вузлів у цього клієнта (рівень «Завантажене»). */
  loaded?: false;
  props: unknown;
}

/** Вузол сторінки разом з усіма дітьми: пропи вузла, `id` рядка і вкладені `children`. */
function nestedNode(layout: UiPageLayout, id: string): Record<string, unknown> | null {
  const row = layout.nodes[id];
  if (!row) return null;
  const children = row.children.flatMap((childId) => { const child = nestedNode(layout, childId); return child ? [child] : []; });
  return { id: row.id, ...(row.node as unknown as Record<string, unknown>), ...(children.length ? { children } : {}) };
}

function pageNodes(layout: UiPageLayout): Record<string, unknown>[] {
  return (layout.nodes[layout.root]?.children ?? []).flatMap((id) => { const node = nestedNode(layout, id); return node ? [node] : []; });
}

/** Модулі за порядком індексу; сторінка модуля, якого в списку немає, йде у своєму модулі після решти. */
function modulesOf(shell: UiShell): { id: string; info: unknown; pages: UiPageInfo[] }[] {
  const byModule = new Map<string, UiPageInfo[]>();
  for (const page of shell.pages) byModule.set(page.module, [...(byModule.get(page.module) ?? []), page]);
  const listed = shell.modules.map((module) => ({ id: module.id, info: module as unknown, pages: byModule.get(module.id) ?? [] }));
  const known = new Set(shell.modules.map((module) => module.id));
  const rest = [...byModule].filter(([id]) => !known.has(id)).map(([id, pages]) => ({ id, info: { id } as unknown, pages }));
  return [...listed, ...rest];
}

/** Дерево: модулі → сторінки → вузли → діти. Сторінка, якої клієнт не має, лишається записом індексу без `nodes`. */
export function appTree(shell: UiShell | null, pages: AppPages): Record<string, unknown> | undefined {
  if (!shell) return undefined;
  const tree: Record<string, unknown> = {};
  for (const module of modulesOf(shell)) {
    // Сторінки — список за порядком індексу: id сторінки (`debug.pages`) крапкою не буває ключем.
    const pageEntries = module.pages.map((info) => {
      const layout = pages.get(info.id);
      return layout ? { ...info, nodes: pageNodes(layout) } : { ...info, loaded: false };
    });
    tree[module.id] = { ...(module.info as Record<string, unknown>), pages: pageEntries };
  }
  return tree;
}

/** Індекс: список рядків, по одному на кожен id (модуль, сторінка, вузол) — плоско, із зв'язками `parentId` і `children`. */
export function appIndex(shell: UiShell | null, pages: AppPages): AppIndexRow[] | undefined {
  if (!shell) return undefined;
  const rows: AppIndexRow[] = [];
  for (const module of modulesOf(shell)) {
    rows.push({ id: module.id, kind: 'module', parentId: null, children: module.pages.map((page) => page.id), props: module.info });
    for (const info of module.pages) {
      const layout = pages.get(info.id);
      if (!layout) {
        rows.push({ id: info.id, kind: 'page', parentId: module.id, children: [], loaded: false, props: info });
        continue;
      }
      rows.push({ id: info.id, kind: 'page', parentId: module.id, children: layout.nodes[layout.root]?.children ?? [], props: info });
      for (const [id, row] of Object.entries(layout.nodes)) {
        if (id === layout.root) continue;
        rows.push({ id, kind: 'node', parentId: row.parentId ?? info.id, children: row.children, props: row.node as UiNodeProps });
      }
    }
  }
  return rows;
}
