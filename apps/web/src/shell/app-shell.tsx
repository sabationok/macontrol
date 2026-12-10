'use client';
import type { UiPageInfo, UiShell } from '@macontrol/contracts';
import { ChevronRight, CircleAlert, CircleCheck, DatabaseZap, Info, Menu, Power, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { levelOf, pathToPage, sidebarPages, sidebarSections, type SidebarNode } from '@/lib/sidebar-sections';
import { PageNodes } from '@/sdui/node-view';
import type { PageStore } from '@/sdui/page-layout';
import { DialogHost } from '@/sdui/dialogs';
import { useAppStateStore, useStateSelector } from '@/sdui/app-state-store';
import { instantiateInfo, instantiatePage, pageRoute, parseRoute, resolveNodeProps } from '@macontrol/contracts';
import { usePageNodes } from '@/sdui/use-page-nodes';
import { useRuntime, type LogType } from '@/sdui/runtime';
import { ClientPageContent, isClientPage } from './client-pages';
import { IconButton, SectionHint, Skeleton, Spinner, SymbolIcon, withViewTransition } from '@sabationok/umbra-ui';

/** Де сторінку видно, якщо не всюди: тихий рядок у самому низу сторінки, не в шапці. */
const SCOPE_NOTE: Partial<Record<NonNullable<UiPageInfo['scope']>, string>> = {
  local: 'Лише на Mac',
  mac: 'Лише в аппці MaControl',
};

/**
 * Сторінка живе в hash (`#awake`). Старий Web UI тримав її в `?page=<id>`: такі посилання при відкритті
 * переносимо в hash і прибираємо з адреси.
 */
function useHash(): [string, (id: string) => void] {
  const [hash, setHash] = useState('');
  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    const legacy = search.get('page');
    if (legacy && !window.location.hash) {
      search.delete('page');
      const rest = search.toString();
      history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}#${encodeURIComponent(legacy)}`);
    }
    // Без декодування цілого hash: роут сторінки-шаблону (`memory-app/<key>`) кодує кожен параметр окремо, і `/` у
    // значенні не має ламати сегменти. Декодує `parseRoute`.
    const read = () => setHash(window.location.hash.slice(1));
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  // Стан міняємо одразу (не чекаючи hashchange), щоб перехід сторінки встиг зняти новий кадр.
  return [
    hash,
    (id) => {
      window.location.hash = id;
      setHash(id);
    },
  ];
}

export interface ShellProps {
  shell: UiShell;
  /** Сторінки, які клієнт уже має; сторінку на екрані Shell відкриває сам (`open`). */
  pages: PageStore;
  /** Банер над вмістом сторінки (джерело даних, зв'язок із сервером). */
  banner?: ReactNode;
  /** Примітка внизу бічного меню (лише Vercel / demo). */
  sideNote?: ReactNode;
  /** Праворуч у шапці: значок режиму (Vercel / demo) або кнопка «Забути пристрій» / «Вийти» (локально). */
  trailing?: ReactNode;
}

/** Тости, які шле сервер (сесію перезапущено, зупинено), у чергу тостів рантайму. Текст — від сервера. */
function useServerToasts() {
  const store = useAppStateStore();
  const { toast } = useRuntime();
  useEffect(() => {
    if (!store) return;
    const off = store.onNotify((notify) => toast(notify.kind, notify.title, notify.detail ?? ''));
    return () => {
      off();
    };
  }, [store, toast]);
}

const NO_PARAMS: Readonly<Record<string, string>> = {};

/** Каркас Web UI: бічне меню з індексу роутів, шапка з назвою модуля, крихти (з третього рівня), вкладки рівня і вузли сторінки. Потрібен рантайм вище. */
export function Shell({ shell, pages, banner, sideNote, trailing }: ShellProps) {
  const sections = useMemo(() => sidebarSections(shell), [shell]);
  const all = useMemo(() => sidebarPages(sections), [sections]);
  const [hash, go] = useHash();
  const [drawer, setDrawer] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  // Липкі елементи сторінки (перемикачі режимів) стають під смугу шапки, якої б висоти вона не була.
  useEffect(() => {
    const head = headRef.current;
    const main = mainRef.current;
    if (!head || !main) return;
    const observer = new ResizeObserver(() => main.style.setProperty('--page-sticky-top', `${head.offsetHeight}px`));
    observer.observe(head);
    return () => observer.disconnect();
  }, []);
  // Hash — роут: id сторінки і, для сторінки-шаблону (`UiPage.params`), значення параметрів (`memory-app/<key>`).
  const route = useMemo(() => parseRoute(hash, (id) => shell.pages.find((p) => p.id === id)?.params), [hash, shell.pages]);
  // Детальна сторінка (картка «Памʼяті» → програма) не в меню: шукаємо її в індексі окремо.
  const page = all.find((p) => p.id === route.pageId) ?? shell.pages.find((p) => p.id === route.pageId && p.detail) ?? all[0];
  const params = page?.id === route.pageId ? route.params : NO_PARAMS;
  /** Адреса сторінки з параметрами поточного роуту: предок-шаблон у крихтах бере свої з них (група → програма). */
  const routeOf = (p: UiPageInfo) => (p.params?.length ? pageRoute(p.id, p.params, params) : p.id);
  const current = page ? routeOf(page) : '';
  const detail = page?.detail ? page : null;
  const path = useMemo(() => pathToPage(sections, page, shell.pages), [sections, page, shell.pages]);
  const [open, setOpen] = useState<Set<string>>(() => new Set(path.slice(0, -1).map((n) => n.page.id)));
  // `disabled` модуля може йти зі стейту (`bind`): тоді меню сіріє і оживає без перебудови каркаса. Селектор вертає
  // рядок, тож каркас перемальовується лише коли змінилось саме це.
  const boundDisabled = useStateSelector((state) =>
    JSON.stringify(shell.modules.filter((m) => m.bind).map((m) => [m.id, (resolveNodeProps(m as never, state) as { disabled?: string | null }).disabled ?? null])),
  );
  const disabledOf = (p: UiPageInfo) => {
    const m = shell.modules.find((x) => x.id === p.module);
    if (!m) return undefined;
    if (!m.bind) return m.disabled;
    const hit = (JSON.parse(boundDisabled) as [string, string | null][]).find(([id]) => id === m.id);
    return hit?.[1] ?? undefined;
  };
  // Назви сторінок-шаблонів — зі стейту (`bind` з `{ключ}`): індекс один на всі записи. Селектор вертає рядок, тож
  // каркас перемальовується лише коли змінилась сама назва.
  const boundTitles = useStateSelector((state) =>
    JSON.stringify(
      path.filter((n) => n.page.bind).map((n) => [n.page.id, (resolveNodeProps(instantiateInfo(n.page, params) as never, state) as { title?: string }).title ?? n.page.title]),
    ),
  );
  const titleOf = useMemo(() => new Map(JSON.parse(boundTitles) as [string, string][]), [boundTitles]);
  const titled = (p: UiPageInfo): UiPageInfo => (titleOf.has(p.id) ? { ...p, title: titleOf.get(p.id)! } : p);
  const labelOf = useMemo(() => moduleLabels(shell, sections), [shell, sections]);
  const pathKey = path.map((n) => n.page.id).join('/');
  const pageId = page?.id;
  const template = pageId ? pages.get(pageId) : undefined;
  // Шаблон приходить і кешується один на всі записи; значення роуту підставляємо тут, у клієнті.
  const layout = useMemo(() => (template ? instantiatePage(template, params) : undefined), [template, params]);
  // Каркас читає зі стейту лише хост і «онлайн» (примітиви): патч інших значень його не перемальовує. Прев'ю без Mac дає стейт лише зі своїми
  // гілками (налаштування моків), без `system`.
  const hasSystem = useStateSelector((state) => state?.system !== undefined);
  const online = useStateSelector((state) => state?.system?.online === true);
  const host = useStateSelector((state) => state?.system?.host);
  const nodes = usePageNodes(layout);
  useServerToasts();

  // Сторінка на екрані: клієнт тягне лише її і тримає свіжою; інших сторінок не просить.
  useEffect(() => {
    if (pageId) pages.open(pageId);
  }, [pageId, pages]);

  // Предки поточної сторінки в меню завжди розгорнуті.
  useEffect(() => {
    const ids = pathKey.split('/').slice(0, -1).filter(Boolean);
    setOpen((prev) => (ids.every((id) => prev.has(id)) ? prev : new Set([...prev, ...ids])));
  }, [pathKey]);

  const navigate = (id: string) => {
    if (id === current) return setDrawer(false);
    withViewTransition(() => {
      go(id);
      setDrawer(false);
    });
  };
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const { level, tabs: pageTabs } = detail ? { level: null, tabs: [] } : levelOf(path);
  // Назва вкладки — `tab`, якщо сервер дав окрему від назви в меню («Налаштування» → «Загальні»).
  const tabs = pageTabs.map((t) => ({ key: t.id, title: t.tab ?? t.title, selected: t.id === page?.id }));
  // Шапка завжди називає верхній пункт меню (модуль або системну сторінку); вкладки під нею — навігація всередині.
  // Крихти лише глибше другого рівня: окремим рядком між шапкою і вкладками, від модуля до рівня вкладок.
  const top = path[0];
  const levelAt = level ? path.findIndex((n) => n.page.id === level.page.id) : -1;
  const crumbs = levelAt > 0 ? path.slice(0, levelAt + 1) : [];
  // Детальна сторінка: один рядок крихт замість назви («Памʼять › Огляд › node»). Перша сторінка модуля в шляху
  // дає дві крихти — модуль і саму сторінку («Огляд»), обидві ведуть на неї.
  const detailCrumbs = detail
    ? path.flatMap((n, i) => {
        const info = titled(n.page);
        const id = routeOf(n.page);
        const label = info.detail ? info.title : labelOf(info);
        const own = info.tab ?? info.title;
        return i === 0 && i < path.length - 1 && label !== own ? [{ id, label }, { id, label: own }] : [{ id, label: i === path.length - 1 ? info.title : label }];
      })
    : [];

  return (
    <div className="s-app" data-drawer={drawer ? 'open' : undefined}>
      <aside className="s-side">
        <div className="s-host">
          <span className="s-host-icon" data-online={online ? 'true' : undefined}>
            <Power />
          </span>
          <div>
            <b>{shell.app.title}</b>
            <small>
              {host ?? 'Mac'}
              {hasSystem ? ` · ${online ? 'онлайн' : 'офлайн'}` : null}
            </small>
          </div>
          <IconButton className="u-icon-btn s-close" icon={X} label="Закрити меню" onClick={() => setDrawer(false)} />
        </div>
        <nav>
          {sections.map((section) => (
            <div key={section.key} className="s-group">
              {section.key === 'system' ? <span className="s-group-title">Система</span> : null}
              {section.nodes.map((n) => (
                <NavNode key={n.page.id} node={n} current={page?.id} path={path} open={open} disabledOf={disabledOf} labelOf={labelOf} onToggle={toggle} onNavigate={navigate} />
              ))}
            </div>
          ))}
        </nav>
        {sideNote ? (
          <div className="s-side-note">{sideNote}</div>
        ) : null}
      </aside>
      <div className="s-scrim" onClick={() => setDrawer(false)} />
      <main className="s-main" ref={mainRef}>
        {/* Шапка, крихти й вкладки — одна липка смуга з одним розмиттям: вкладки не їдуть під шапку (owner, 2026-12-07). */}
        <div className="s-head" ref={headRef}>
        <header className="s-top">
          <IconButton className="u-icon-btn s-burger" icon={Menu} label="Меню" onClick={() => setDrawer(true)} />
          {detail ? (
            <nav className="s-crumbs s-crumbs-title" aria-label="Шлях">
              {detailCrumbs.map((c, i) =>
                i < detailCrumbs.length - 1 ? (
                  <span key={`${c.id}-${i}`} className="s-crumb">
                    <button type="button" onClick={() => navigate(c.id)}>
                      {c.label}
                    </button>
                    <ChevronRight />
                  </span>
                ) : (
                  <h1 key={`${c.id}-${i}`} className="s-crumb u-reveal" aria-current="page">
                    {c.label}
                  </h1>
                ),
              )}
            </nav>
          ) : (
            <h1 className="u-reveal" key={top?.page.id}>{top ? labelOf(top.page) : null}</h1>
          )}
          {trailing ? <div className="s-trailing">{trailing}</div> : null}
        </header>
        {crumbs.length ? (
          <nav className="s-crumbs" aria-label="Шлях">
            {crumbs.map((c, i) =>
              i < crumbs.length - 1 ? (
                <span key={c.page.id} className="s-crumb">
                  <button type="button" onClick={() => navigate(c.page.id)}>
                    {labelOf(c.page)}
                  </button>
                  <ChevronRight />
                </span>
              ) : (
                <span key={c.page.id} className="s-crumb" aria-current="location">
                  {labelOf(c.page)}
                </span>
              ),
            )}
          </nav>
        ) : null}
        {tabs.length ? (
          <div className="s-tabs" role="tablist">
            {tabs.map((t) => (
              <button key={t.key} type="button" role="tab" aria-selected={t.selected} onClick={() => navigate(t.key)}>
                {t.selected ? <span className="u-tab-bar" /> : null}
                {t.title}
              </button>
            ))}
          </div>
        ) : null}
        </div>
        {banner}
        <div className="s-content u-vt-page" data-stagger key={current}>
          <ClientPageContent pageId={page?.id} />
          {layout === undefined && !isClientPage(page?.id) ? <Skeleton label="Завантаження сторінки" /> : <PageNodes nodes={nodes} />}
          {page?.scope && SCOPE_NOTE[page.scope] ? <SectionHint>{SCOPE_NOTE[page.scope]}</SectionHint> : null}
        </div>
      </main>
      <Toasts />
      <DialogHost />
    </div>
  );
}

interface NavProps {
  node: SidebarNode;
  current?: string;
  path: SidebarNode[];
  open: Set<string>;
  disabledOf: (page: UiPageInfo) => string | undefined;
  labelOf: (page: UiPageInfo) => string;
  onToggle: (id: string) => void;
  onNavigate: (id: string) => void;
}

/** Пункт верхнього рівня меню (модуль або системна сторінка). */
function NavNode({ node, ...props }: NavProps) {
  const { current, path, open, disabledOf, labelOf, onToggle, onNavigate } = props;
  const active = node.page.id === current;
  const inside = !active && path.some((n) => n.page.id === node.page.id);
  const disabled = disabledOf(node.page);
  const expanded = open.has(node.page.id) && !disabled;
  return (
    <Fragment>
      <div className="s-item" data-active={active ? 'true' : undefined} data-inside={inside ? 'true' : undefined} data-disabled={disabled ? 'true' : undefined} title={disabled}>
        {active ? <span className="u-pill" /> : null}
        <button type="button" className="s-item-main" disabled={Boolean(disabled)} onClick={() => onNavigate(node.page.id)}>
          <SymbolIcon symbol={node.page.icon.symbol} className="s-item-icon" />
          <span>{labelOf(node.page)}</span>
        </button>
        {node.children.length && !disabled ? (
          <button type="button" className="s-chevron" aria-label={expanded ? 'Згорнути' : 'Розгорнути'} aria-expanded={expanded} onClick={() => onToggle(node.page.id)}>
            <ChevronRight />
          </button>
        ) : null}
      </div>
      {expanded ? node.children.map((child) => <SubNode key={child.page.id} node={child} depth={1} {...props} />) : null}
    </Fragment>
  );
}

/** Вкладений пункт меню; якщо в нього свої діти (Групи під Telegram), розгортається глибше з відступом. */
function SubNode({ node, depth, ...props }: NavProps & { depth: number }) {
  const { current, path, open, labelOf, onToggle, onNavigate } = props;
  const active = node.page.id === current;
  const inside = !active && path.some((n) => n.page.id === node.page.id);
  const expanded = open.has(node.page.id);
  return (
    <Fragment>
      <div className="s-sub-row" style={{ ['--depth' as string]: depth }}>
        <button type="button" className="s-sub" data-active={active || inside ? 'true' : undefined} onClick={() => onNavigate(node.page.id)}>
          {labelOf(node.page)}
        </button>
        {node.children.length ? (
          <button type="button" className="s-chevron" aria-label={expanded ? 'Згорнути' : 'Розгорнути'} aria-expanded={expanded} onClick={() => onToggle(node.page.id)}>
            <ChevronRight />
          </button>
        ) : null}
      </div>
      {expanded ? node.children.map((child) => <SubNode key={child.page.id} node={child} depth={depth + 1} {...props} />) : null}
    </Fragment>
  );
}

/** Банер над сторінкою: що не так зі свіжістю даних і чому. */
export function Banner({ title, details, action }: { title: string; details?: string[]; action?: ReactNode }) {
  return (
    <div className="s-banner" role="status">
      <DatabaseZap />
      <div>
        <b>{title}</b>
        {details?.map((line) => (
          <small key={line}>{line}</small>
        ))}
      </div>
      {action}
    </div>
  );
}

const LOG_ICON: Record<LogType, LucideIcon> = { info: Info, success: CircleCheck, warning: TriangleAlert, error: CircleAlert };

function Toasts() {
  const { toasts } = useRuntime();
  return (
    <div className="u-toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="u-toast" data-type={t.type} role={t.type === 'error' ? 'alert' : undefined}>
          {t.busy ? (
            <Spinner label={t.title} />
          ) : (
            (() => {
              const Icon = LOG_ICON[t.type];
              return <Icon />;
            })()
          )}
          <div>
            <b>{t.title}</b>
            <small>{t.detail}</small>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Назва пункту меню, крихти й заголовка. Сторінка, з якої починається модуль (верхній рівень або вкладений модуль на
 * кшталт Груп під Telegram), зветься назвою модуля з `shell.modules`, а не своїм `title`: так пункт меню не
 * перейменовується, коли сервер міняє заголовок сторінки (Awake → «Сесія», «Огляд»). Системні сторінки й підсторінки
 * модуля лишаються зі своїм `title`.
 */
function moduleLabels(shell: UiShell, sections: { nodes: SidebarNode[] }[]): (page: UiPageInfo) => string {
  const parentModule = new Map<string, string | undefined>();
  const walk = (nodes: SidebarNode[], parent?: UiPageInfo) =>
    nodes.forEach((n) => {
      parentModule.set(n.page.id, parent?.module);
      walk(n.children, n.page);
    });
  sections.forEach((s) => walk(s.nodes));
  const titles = new Map(shell.modules.map((m) => [m.id, m.title]));
  return (page) => {
    const startsModule = page.group === 'modules' && parentModule.get(page.id) !== page.module;
    return (startsModule ? titles.get(page.module) : undefined) ?? page.title;
  };
}
