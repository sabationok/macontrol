import type { UiModuleInfo, UiPageInfo } from '@macontrol/contracts';

/** Пункт меню: сторінка і один рівень її дітей. Глибше меню не йде. */
export interface SidebarNode {
  page: UiPageInfo;
  children: UiPageInfo[];
}

/** Група пунктів меню (modules / system / debug), відділена від інших. */
export interface SidebarSection {
  key: string;
  nodes: SidebarNode[];
}

export interface Nav {
  /** Від верхнього пункту меню до власника вкладок `T` (для детальної сторінки — до неї самої). Остання крихта відкриває `T`. */
  crumbs: UiPageInfo[];
  /** Діти `T`; сам `T` ніколи не вкладка. Порожньо на детальній сторінці й там, де в `T` немає дітей. */
  tabs: UiPageInfo[];
  /** Дитина `T` на шляху; на власній сторінці `T` — немає. */
  selectedTab?: string;
  sidebar: SidebarSection[];
}

/** Сторінка в навігації: без вікон (їхню навігацію будує вікно). Детальні сторінки сюди входять, але не в меню й не в вкладки. */
const inNav = (page: UiPageInfo) => !page.window;
const inMenu = (page: UiPageInfo) => inNav(page) && !page.detail;
/** Сторінки модуля й Debug без `parent` складаються під першу сторінку модуля; системні лежать окремо. */
const groupsModule = (page: UiPageInfo) => page.group === 'modules' || page.group === 'debug';

/**
 * Ієрархія з `parent` і більше ні з чого. Сторінка модуля без `parent`, яка не перша в модулі, — дитина першої: так
 * сервер описує звичайний модуль (Awake → сторінки), вкладені модулі (Бот, Менеджер) мають `parent` явно.
 */
function parentsOf(pages: UiPageInfo[]): Map<string, UiPageInfo | undefined> {
  const byId = new Map(pages.map((p) => [p.id, p]));
  const firstOf = new Map<string, UiPageInfo>();
  for (const page of pages) {
    if (!inMenu(page) || !groupsModule(page) || (page.parent && byId.has(page.parent))) continue;
    const key = `${page.group}/${page.module}`;
    if (!firstOf.has(key)) firstOf.set(key, page);
  }
  const result = new Map<string, UiPageInfo | undefined>();
  for (const page of pages) {
    const explicit = page.parent && page.parent !== page.id ? byId.get(page.parent) : undefined;
    const first = inMenu(page) && groupsModule(page) ? firstOf.get(`${page.group}/${page.module}`) : undefined;
    result.set(page.id, explicit ?? (first && first.id !== page.id ? first : undefined));
  }
  return result;
}

/** Від сторінки вгору по `parent`, корінь першим; цикл обривається на повторі. */
function chainOf(page: UiPageInfo, parents: Map<string, UiPageInfo | undefined>): UiPageInfo[] {
  const chain: UiPageInfo[] = [];
  const seen = new Set<string>();
  for (let at: UiPageInfo | undefined = page; at && !seen.has(at.id); at = parents.get(at.id)) {
    seen.add(at.id);
    chain.unshift(at);
  }
  return chain;
}

/** Діти сторінки в порядку індексу; сторінки її власного модуля йдуть перед вкладеними модулями. */
function childrenOf(page: UiPageInfo, pages: UiPageInfo[], parents: Map<string, UiPageInfo | undefined>, modules: UiModuleInfo[]): UiPageInfo[] {
  const order = new Map(modules.map((m, i) => [m.id, i]));
  const rank = (p: UiPageInfo) => (p.module === page.module ? -1 : (order.get(p.module) ?? modules.length));
  return pages
    .map((p, index) => ({ p, index }))
    .filter(({ p }) => inMenu(p) && parents.get(p.id)?.id === page.id)
    .sort((a, b) => rank(a.p) - rank(b.p) || a.index - b.index)
    .map(({ p }) => p);
}

/**
 * Меню: модулі, системні сторінки, Debug; у кожній групі верхні пункти. Діти показані лише в того верхнього пункту, у якому
 * лежить відкрита сторінка (owner, 2026-12-16 17:13); решта верхніх пунктів — один рядок. Порожні групи не потрібні.
 */
export function sidebarOf(pages: UiPageInfo[], modules: UiModuleInfo[], openId?: string): SidebarSection[] {
  const parents = parentsOf(pages);
  const open = pages.find((p) => p.id === openId && inNav(p));
  const holder = open ? chainOf(open, parents)[0]?.id : undefined;
  const order = new Map(modules.map((m, i) => [m.id, i]));
  // Вкладений модуль вимкнено — його сторінок у меню немає (вимкнений верхній лишається сірим пунктом).
  const hidden = new Set(modules.filter((m) => m.parent && m.disabled).map((m) => m.id));
  const visible = pages.filter((p) => inMenu(p) && !hidden.has(p.module));
  const tops = (group: UiPageInfo['group']) =>
    visible
      .map((p, index) => ({ p, index }))
      .filter(({ p }) => p.group === group && !parents.get(p.id))
      .sort((a, b) => (order.get(a.p.module) ?? modules.length) - (order.get(b.p.module) ?? modules.length) || a.index - b.index)
      .map(({ p }) => ({ page: p, children: p.id === holder ? childrenOf(p, visible, parents, modules) : [] }));
  return (['modules', 'system', 'debug'] as const).map((key) => ({ key, nodes: tops(key) })).filter((section) => section.nodes.length > 0);
}

/** Усі сторінки меню по порядку: пункт і його діти. */
export function sidebarPages(sidebar: SidebarSection[]): UiPageInfo[] {
  return sidebar.flatMap((section) => section.nodes.flatMap((n) => [n.page, ...n.children]));
}

/** Велика назва замість крихт — лише на власній сторінці верхнього пункту меню (одна крихта, вкладка не вибрана). Глибше — крихти. */
export function titleModeOf(nav: Pick<Nav, 'crumbs' | 'selectedTab'>, detail: boolean | undefined): boolean {
  return !detail && nav.selectedTab === undefined && nav.crumbs.length === 1;
}

/** Навігація для відкритої сторінки: крихти, вкладки, вибрана вкладка, меню. Чиста функція від ієрархії. */
export function navOf(pages: UiPageInfo[], modules: UiModuleInfo[], currentId: string | undefined): Nav {
  const sidebar = sidebarOf(pages, modules, currentId);
  const current = pages.find((p) => p.id === currentId && inNav(p));
  if (!current) return { crumbs: [], tabs: [], sidebar };
  const parents = parentsOf(pages);
  if (current.detail) return { crumbs: chainOf(current, parents), tabs: [], sidebar };
  const own = childrenOf(current, pages, parents, modules);
  const owner = own.length ? current : (parents.get(current.id) ?? current);
  const tabs = owner === current ? own : childrenOf(owner, pages, parents, modules);
  return { crumbs: chainOf(owner, parents), tabs, selectedTab: owner === current ? undefined : current.id, sidebar };
}

/**
 * Назва сторінки в меню, крихтах і заголовку: перша сторінка модуля (з якої він починається, у вкладеного — та, що
 * висить на сторінці іншого модуля) зветься `shell.modules[].title`, решта — своїм `title`. Клієнт нічого не вигадує.
 */
export function labelOf(pages: UiPageInfo[], modules: UiModuleInfo[]): (page: UiPageInfo) => string {
  const parents = parentsOf(pages);
  const titles = new Map(modules.map((m) => [m.id, m.title]));
  return (page) => {
    const parent = parents.get(page.id);
    const startsModule = groupsModule(page) && parent?.module !== page.module;
    return (startsModule ? titles.get(page.module) : undefined) ?? page.title;
  };
}
