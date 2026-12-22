'use client';
import type { UiPageInfo, UiShell } from '@macontrol/contracts';
import { DatabaseZap, Menu, Power, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { labelOf as labelOfPages, navOf, titleModeOf, sidebarOf, sidebarPages, type SidebarNode } from './nav/nav-of';
import { PageNodes } from '@/sdui/node-view';
import { DataFilter } from '@/sdui/node-data-context';
import type { DataQuery } from '@/sdui/node-data';
import type { PageStore } from '@/sdui/page-layout';
import { useAppStateStore, useStateSelector } from '@/sdui/app-state-store';
import { instantiateInfo, instantiatePage, pageRoute, parseRoute, resolveNodeProps } from '@macontrol/contracts';
import { usePageNodes } from '@/sdui/use-page-nodes';
import { DebugSourcesProvider } from '@/sdui/debug-sources';
import { useRuntime } from '@/sdui/runtime';
import { NavHeader } from '@/ui-shim/NavHeader';
import { Notice } from '@/ui-shim/Notice';
import { SlidingIndicator } from '@/ui-shim/SlidingIndicator';
import { ClientPageContent, isClientPage } from './client-pages';
import { useRoute } from './route';
import { WEB_BUILD_LABEL } from './web-build';
import { IconButton, Skeleton, SymbolIcon, withViewTransition } from '@sabationok/umbra-ui';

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

/** Каркас Web UI: бічне меню з індексу роутів, шапка (крихти й вкладки з `navOf`) і вузли сторінки. Потрібен рантайм вище. */
export function Shell({ shell, pages, banner, sideNote, trailing }: ShellProps) {
  const home = useMemo(() => sidebarPages(sidebarOf(shell.pages, shell.modules))[0], [shell]);
  const pageIds = useMemo(() => new Set(shell.pages.map((p) => p.id)), [shell.pages]);
  const [hash, go] = useRoute(pageIds);
  const [drawer, setDrawer] = useState(false);
  const debugSources = useMemo(() => ({ shell, pages }), [shell, pages]);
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
  // Адреса — роут: id сторінки і, для сторінки-шаблону (`UiPage.params`), значення параметрів (`memory-app/<key>`).
  const route = useMemo(() => parseRoute(hash, (id) => shell.pages.find((p) => p.id === id)?.params), [hash, shell.pages]);
  // Детальна сторінка (картка «Памʼяті» → програма) не в меню, але є в індексі; сторінка вікна — ні.
  const page = shell.pages.find((p) => p.id === route.pageId && !p.window) ?? home;
  const params = page?.id === route.pageId ? route.params : NO_PARAMS;
  /** Адреса сторінки з параметрами поточного роуту: предок-шаблон у крихтах бере свої з них (група → програма). */
  const routeOf = (p: UiPageInfo) => (p.params?.length ? pageRoute(p.id, p.params, params) : p.id);
  const current = page ? routeOf(page) : '';
  const nav = useMemo(() => navOf(shell.pages, shell.modules, page?.id), [shell.pages, shell.modules, page?.id]);
  const sections = nav.sidebar;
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
      nav.crumbs.filter((p) => p.bind).map((p) => [p.id, (resolveNodeProps(instantiateInfo(p, params) as never, state) as { title?: string }).title ?? p.title]),
    ),
  );
  const titleOf = useMemo(() => new Map(JSON.parse(boundTitles) as [string, string][]), [boundTitles]);
  const titled = (p: UiPageInfo): UiPageInfo => (titleOf.has(p.id) ? { ...p, title: titleOf.get(p.id)! } : p);
  const labelOf = useMemo(() => labelOfPages(shell.pages, shell.modules), [shell]);
  const pageId = page?.id;
  const template = pageId ? pages.get(pageId) : undefined;
  // Шаблон приходить і кешується один на всі записи; значення роуту підставляємо тут, у клієнті.
  const layout = useMemo(() => (template ? instantiatePage(template, params) : undefined), [template, params]);
  // Каркас читає зі стейту лише хост і «онлайн» (примітиви): патч інших значень його не перемальовує. Прев'ю без Mac дає стейт лише зі своїми
  // гілками (налаштування моків), без `system`.
  const hasMac = useStateSelector((state) => state?.mac !== undefined);
  const online = useStateSelector((state) => state?.mac?.online === true);
  const host = useStateSelector((state) => state?.mac?.host);
  const nodes = usePageNodes(layout);
  const banners = useStateSelector((state) => state?.server?.banners);
  useServerToasts();

  // Сторінка на екрані: клієнт тягне лише її і тримає свіжою; інших сторінок не просить.
  useEffect(() => {
    if (pageId) pages.open(pageId);
  }, [pageId, pages]);

  const navigate = (id: string) => {
    if (id === current) return setDrawer(false);
    withViewTransition(() => {
      go(id);
      setDrawer(false);
    });
  };
  // Назва крихти: шаблон бере назву зі стейту, перша сторінка модуля — назву модуля. Предок-шаблон без своїх параметрів у роуті (група → програма) пропускається.
  const crumbs = nav.crumbs
    .filter((p) => p.id === page?.id || !p.params?.some((name) => !Object.hasOwn(params, name)))
    .map((p) => ({ id: routeOf(p), label: p.detail ? titled(p).title : labelOf(titled(p)) }));
  const tabs = nav.tabs.map((t) => ({ key: t.id, title: t.title, selected: t.id === nav.selectedTab }));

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
              {hasMac ? ` · ${online ? 'онлайн' : 'офлайн'}` : null}
            </small>
          </div>
          <IconButton className="u-icon-btn s-close" icon={X} label="Закрити меню" onClick={() => setDrawer(false)} />
        </div>
        <SlidingIndicator as="nav" activeKey={page?.id}>
          {sections.map((section) => (
            <div key={section.key} className="s-group">
              {section.key === 'system' ? <span className="s-group-title">Система</span> : null}
              {section.nodes.map((n) => (
                <NavNode key={n.page.id} node={n} current={page?.id} inside={nav.crumbs[0]?.id} disabledOf={disabledOf} labelOf={labelOf} onNavigate={navigate} />
              ))}
            </div>
          ))}
        </SlidingIndicator>
        {sideNote ? (
          <div className="s-side-note">{sideNote}</div>
        ) : null}
        <small className="s-side-build">{WEB_BUILD_LABEL}</small>
      </aside>
      <div className="s-scrim" onClick={() => setDrawer(false)} />
      <main className="s-main" ref={mainRef}>
        {/* Заголовок із крихтами та вкладки утворюють одну липку смугу зі спільним розмиттям. */}
        <div className="s-head" ref={headRef}>
          <NavHeader
            crumbs={crumbs}
            tabs={tabs}
            asTitle={titleModeOf(nav, page?.detail)}
            lastOpens={nav.selectedTab !== undefined}
            onNavigate={navigate}
            leading={<IconButton className="u-icon-btn s-burger" icon={Menu} label="Меню" onClick={() => setDrawer(true)} />}
            trailing={trailing}
          />
        </div>
        {banner}
        <div className="s-content u-vt-page" data-stagger key={current}>
          <ClientPageContent pageId={page?.id} />
          <DebugSourcesProvider value={debugSources}>
            {layout === undefined && !isClientPage(page?.id) ? <Skeleton label="Завантаження сторінки" /> : <DataFilter filter={(layout?.nodes[layout.root]?.node as { filter?: DataQuery } | undefined)?.filter}><PageNodes nodes={nodes} module={page?.module} pageId={page?.id} /></DataFilter>}
          </DebugSourcesProvider>
          {(layout || isClientPage(pageId)) && banners?.filter((item) => item.page === pageId).map((item) => (
            <Notice key={item.id} tone={item.tone} icon={item.icon} text={item.text} />
          ))}
        </div>
      </main>
    </div>
  );
}

interface NavProps {
  node: SidebarNode;
  current?: string;
  /** Верхній пункт, у якому лежить відкрита сторінка. */
  inside?: string;
  disabledOf: (page: UiPageInfo) => string | undefined;
  labelOf: (page: UiPageInfo) => string;
  onNavigate: (id: string) => void;
}

/** Пункт меню (модуль або системна сторінка) і один рівень його дітей; глибше меню не йде. */
function NavNode({ node, current, inside: topId, disabledOf, labelOf, onNavigate }: NavProps) {
  const active = node.page.id === current;
  const inside = !active && node.page.id === topId;
  const disabled = disabledOf(node.page);
  return (
    <>
      <div className="s-item" data-active={active ? 'true' : undefined} data-sliding-target={active ? '' : undefined} data-inside={inside ? 'true' : undefined} data-disabled={disabled ? 'true' : undefined} title={disabled}>
        <button type="button" className="s-item-main" disabled={Boolean(disabled)} onClick={() => onNavigate(node.page.id)}>
          <SymbolIcon symbol={node.page.icon.symbol} className="s-item-icon" />
          <span>{labelOf(node.page)}</span>
        </button>
      </div>
      {disabled
        ? null
        : node.children.map((child) => (
            <button key={child.id} type="button" className="s-sub" data-active={child.id === current ? 'true' : undefined} onClick={() => onNavigate(child.id)}>
              {labelOf(child)}
            </button>
          ))}
    </>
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
