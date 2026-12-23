'use client';
import { ViewSwitch } from '../ui-shim/ViewSwitch';
import qrcode from 'qrcode-generator';
import { isLinkHref, isShown, mergeItem, readStatePath, resolveNodeProps } from '@macontrol/contracts';
import type {
  UiButton,
  UiButtons,
  UiChart,
  UiChartPeriod,
  UiControl,
  UiDonut,
  UiDrillList,
  UiInput,
  UiItem,
  UiItems,
  UiItemsSort,
  UiSorting,
  UiItemEntry,
  UiList,
  UiMenuItem,
  UiNode,
  UiNotice,
  UiPicker,
  UiProgress,
  UiQr,
  UiRow,
  UiSection,
  UiSettingChange,
  UiSettingTarget,
  UiStatus,
  UiTabs,
  UiTimer,
  UiJson,
  UiMasterDetail,
  UiMasterDetailItem,
  AppState,
} from '@macontrol/contracts';
import { ChevronRight, CloudOff, ExternalLink, Inbox, Settings, X } from 'lucide-react';
import { AccordionRow } from '@/ui-shim/AccordionRow';
import { CopyValue } from '@/ui-shim/CopyValue';
import { DrillList } from '@/ui-shim/DrillList';
import { Donut } from '@/ui-shim/Donut';
import { MirrorChartBlock } from '@/ui-shim/MirrorChart';
import { MiddleTruncate } from '@/ui-shim/MiddleTruncate';
import { TimeField, DurationWheelModal } from '@/ui-shim/TimeField';
import { EmptyState } from '@/ui-shim/EmptyState';
import { IconLink } from '@/ui-shim/IconLink';
import { ItemBadges } from '@/ui-shim/ItemBadges';
import { Metrics } from '@/ui-shim/Metrics';
import { ChartBlock, type ChartMeasure } from '@/ui-shim/ChartBlock';
import { Fragment, createContext, memo, useContext, useEffect, useState, useMemo, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Notice } from '@/ui-shim/Notice';
import { findSymbolIcon } from '@/lib/icons';
import { Accordion, Badge, Button, Chip, Dot, DotMenu, FlipText, IconButton, LinkButton, ListLayout, RollingText, Select, Slider, Lockable, SectionHint, Spinner, Switch, SymbolIcon, toneStyle, toneVar, type ChartView, type ListFilter, type MenuEntry, type SortField, type SortKey } from '@sabationok/umbra-ui';
import { Modal } from '@/ui-shim/Modal';
import { ClampText } from '@/ui-shim/ClampText';
import { MasterDetail } from '@/ui-shim/MasterDetail';
import { Picker } from '@/ui-shim/Picker';
import { reportDebug } from '@/live/debug-reporter';
import { PageModuleContext, useNodeView } from './use-node-view';
import { useDebugSources } from './debug-sources';
import { JSON_LABELS, useJsonTextScale } from './json-prefs';
import { appIndex, appTree, type AppPages } from './app-content';
import { useFullPages } from './use-full-pages';
import { JsonLevelSwitch, JsonViewsBlock } from '@/ui-shim/JsonViewsBlock';
import { NodeBoundary } from './node-boundary';
import { EventScope, PendingProvider, useBusySend, useEventScope, useRowPending } from './event-scope';
import { isSessionTarget, resetSessionDraft, setSessionDraft, snapshotSessionDraft, useSessionDraft, useSessionDraftChanged } from './session-draft';
import { useTimerModel, type TimerModel } from './timer-model';
import { errorText, useRuntime } from './runtime';
import { DataFilter, useDataAvailable, useDataNode } from './node-data-context';
import type { DataQuery, DataSpec } from './node-data';
import { useFreshIndex, useStateSelector } from './app-state-store';
import { useTimerPrefs } from '@/shell/timer-prefs';
import { navigate } from '@/shell/route';
import { armTimerAudio, playTimerSound, unlockTimerAudio } from '@/shell/timer-sound';
import { fieldError } from './field-error';
import { dialogs } from './dialogs';
import { FormDialog, buttonVariant, fromButton, fromMenuItem, useRunAction, type RunnableAction } from './use-run-action';
import { durationLabel } from './duration-label';

/* ---------- time ---------- */

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

function remaining(until: string | null | undefined, now: number): string | null {
  if (!until) return null;
  const s = Math.floor((new Date(until).getTime() - now) / 1000);
  if (s <= 0) return null;
  return clockSpan(s);
}

/** «H:MM:SS» для кількості секунд. */
function clockSpan(s: number): string {
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/* ---------- dispatcher ---------- */

/** Вузли, які малюються як блок панелі (з роздільником), а не як окремий рядок поза нею. */
/**
 * Вузол за типом. `memo`: дерево сторінки після патча стейту лишає обʼєкти незмінених рядків тими самими
 * (`usePageNodes`), тож перемальовуються лише рядки, чиє значення змінилось.
 */
const NodeSwitch = memo(function NodeSwitch({ node }: { node: UiNode }) {
  switch (node.type) {
    case 'section': return <SectionNode node={node} />;
    case 'row': return <RowNode node={node} />;
    case 'status': return <StatusNode node={node} />;
    case 'switch': return <SettingSwitchNode node={node} />;
    case 'select': return <SettingSelectNode node={node} />;
    case 'buttons': return <ButtonsNode node={node} />;
    case 'list': return <ListNode node={node} />;
    case 'text': return <p className="u-section-foot" style={{ padding: '12px 14px', color: node.tone ? toneVar(node.tone) : undefined }}>{node.text}</p>;
    case 'drillList': return <DrillListNode node={node} />;
    case 'tabs': return <TabsNode node={node} />;
    case 'timer': return <TimerNode node={node} />;
    case 'chart': return <ChartNode node={node} />;
    case 'item': return <ItemNode node={node} />;
    case 'items': return <ItemsNode node={node} />;
    case 'notice': return <NoticeNode node={node} />;
    case 'separator': return <div className="u-sep" data-word={node.word ? 'true' : undefined} style={{ padding: '10px 14px' }}>{node.word}</div>;
    case 'qr': return <QrNode node={node} />;
    case 'input': return <InputNode node={node} />;
    case 'progress': return <ProgressNode node={node} />;
    case 'donut': return <DonutNode node={node} />;
    case 'picker': return <PickerNode node={node} />;
    case 'json': return <JsonNode node={node} />;
    case 'masterDetail': return <MasterDetailNode node={node} />;
    default: return <UnknownNode node={node} />;
  }
});

/**
 * Вузол зі своїм джерелом даних (`node.data`): значення поверх пропів, `null` — не малюється; поки значення немає —
 * вузол як прийшов. У хостованому вебі даних немає: заглушка. `filter` секції чи сторінки йде в запит вузлів усередині.
 */
export const NodeView = memo(function NodeView({ node, pageTabs, panel }: { node: UiNode; pageTabs?: { pageId?: string }; panel?: boolean }) {
  const { visible, disabled } = useNodeView(node);
  if (!visible) return null;
  const filter = (node as { filter?: DataQuery }).filter;
  const body = pageTabs && node.type === 'tabs' ? (
    <PageTabsNode key={pageTabs.pageId} node={node} page periodPageId={node.id === 'period' && !node.setting ? pageTabs.pageId : undefined} />
  ) : node.data ? <DataNode node={node as UiNode & { data: DataSpec }} /> : <NodeSwitch node={node} />;
  const content = filter ? <DataFilter filter={filter}>{body}</DataFilter> : body;
  const view = disabled ? <Lockable locked>{content}</Lockable> : content;
  // Панель малюється тут, щоб прихований вузол не лишав порожньої рамки.
  return panel ? <div className="u-panel">{view}</div> : view;
});

function DataNode({ node }: { node: UiNode & { data: DataSpec } }) {
  const available = useDataAvailable();
  if (!available) return <p className="u-section-foot" style={{ padding: '12px 14px' }}>Дані — лише на Mac</p>;
  return <FetchedNode node={node} />;
}

function FetchedNode({ node }: { node: UiNode & { data: DataSpec } }) {
  const merged = useDataNode(node);
  return merged ? <NodeSwitch node={merged} /> : null;
}

/* ---------- debug: json, masterDetail, unknown ---------- */

/** Вузол, якого цей клієнт не знає (сервер новіший): нічого не малюємо, але доповідаємо в Debug. */
function UnknownNode({ node }: { node: { id?: string; type?: string } }) {
  useEffect(() => reportDebug({ kind: 'node.unknown', name: `${node.type ?? '?'}#${node.id ?? '?'}` }), [node.id, node.type]);
  return null;
}

/** Стейт без гілки самого Debug: її записи міняються щосекунди і тільки заважали б читати решту. */
function withoutDebugBranch(state: AppState | undefined): Omit<AppState, 'debug'> | undefined {
  if (!state) return undefined;
  const { debug: _debug, ...rest } = state;
  return rest;
}

function JsonNode({ node }: { node: UiJson }) {
  return node.source === 'app' ? <AppContentNode node={node} /> : <SourceJsonNode node={node} />;
}

function SourceJsonNode({ node }: { node: UiJson }) {
  const sources = useDebugSources();
  const state = useStateSelector((current) => (node.source === 'state' ? current : undefined));
  const value = useMemo(() => {
    if (node.source === 'state') return withoutDebugBranch(state);
    if (node.source === 'index') return sources.shell;
    if (node.source === 'pages') {
      const pages = sources.pages?.loaded?.();
      // Список сторінок, вузли списком: id сторінок і вузлів — крапкові шляхи, ключами в JSON не бувають.
      return pages && pages.size ? [...pages.values()].flatMap((page) => (page ? [{ ...page, nodes: Object.values(page.nodes) }] : [])) : undefined;
    }
    return node.value;
  }, [node.source, node.value, state, sources]);
  const [textScale, setTextScale] = useJsonTextScale();
  const [view, setView] = useState('tree');
  return (
    <JsonViewsBlock
      values={{ tree: value, index: undefined }}
      views={SOURCE_JSON_VIEWS}
      view={view}
      onViewChange={setView}
      textScale={textScale}
      onTextScaleChange={setTextScale}
      labels={{ ...JSON_LABELS, empty: node.empty ?? 'Порожньо' } as never}
    />
  );
}

const SOURCE_JSON_VIEWS = [{ id: 'tree', label: JSON_LABELS.tree ?? 'Tree' }, { id: 'text', label: JSON_LABELS.text ?? 'Text' }];

/**
 * Debug «Сторінки»: увесь зміст (навігація і сторінки з усіма вузлами). Вид (`views`: дерево, індекс, текст) і рівень
 * (`levels`: завантажене, усе з сервера) — два окремі перемикачі клієнта; хеш `#index` відкриває вид «Індекс».
 */
function AppContentNode({ node }: { node: UiJson }) {
  const sources = useDebugSources();
  const views = node.views?.items ?? [{ id: 'tree', label: JSON_LABELS.tree ?? 'Tree' }, { id: 'text', label: JSON_LABELS.text ?? 'Text' }];
  const levels = node.levels;
  const [view, setView] = useState<string>(node.views?.start ?? views[0]?.id ?? 'tree');
  useEffect(() => {
    const wanted = tabFromHash();
    if (wanted && views.some((item) => item.id === wanted)) setView(wanted);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the hash is read once, on open
  }, []);
  const [level, setLevel] = useState<string>(levels?.start ?? 'loaded');
  const full = useFullPages(sources.shell, sources.pages, level === 'full');
  const loaded = sources.pages?.loaded?.();
  const pages: AppPages = useMemo(() => {
    const held = loaded ?? new Map<string, never>();
    return level === 'full' ? new Map([...held, ...full.pages]) : held;
  }, [level, loaded, full.pages]);
  const values = useMemo(() => ({ tree: appTree(sources.shell, pages), index: appIndex(sources.shell, pages) }), [sources.shell, pages]);
  const [textScale, setTextScale] = useJsonTextScale();
  const loading = level === 'full' && !full.complete;
  const note = loading && levels ? (
    <p className="u-json-empty" role="status">{levels.progress.replace('{done}', String(full.done)).replace('{total}', String(full.total))}</p>
  ) : null;
  return (
    <JsonViewsBlock
      values={values}
      views={views}
      view={view}
      onViewChange={setView}
      top={levels ? <JsonLevelSwitch items={levels.items} level={level} onChange={setLevel} /> : undefined}
      note={note}
      textScale={textScale}
      onTextScaleChange={setTextScale}
      labels={{ ...JSON_LABELS, empty: node.empty ?? 'Порожньо' } as never}
    />
  );
}

function MasterDetailNode({ node }: { node: UiMasterDetail }) {
  const [textScale, setTextScale] = useJsonTextScale();
  const [detailView, setDetailView] = useState('tree');
  const items = Array.isArray(node.items) ? node.items : [];
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [paused, setPaused] = useState<UiMasterDetailItem[] | null>(null);
  const [cleared, setCleared] = useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const shown = useMemo(
    () =>
      (paused ?? items).filter(
        (item) => !cleared.has(item.id) && Object.entries(filters).every(([key, value]) => !value || item.data?.[key] === value),
      ),
    [paused, items, cleared, filters],
  );
  const current = shown.find((item) => item.id === selected) ?? null;
  const listFilters: ListFilter[] = (node.filters ?? []).map((filter) => ({
    id: `md-${node.id}-${filter.key}`,
    label: filter.label,
    value: filters[filter.key] ?? '',
    options: filter.options,
    onChange: (value) => setFilters((prev) => ({ ...prev, [filter.key]: String(value) })),
  }));
  const actions = (
    <>
      <Button size="sm" onClick={() => setPaused(paused ? null : items)}>
        {paused ? node.labels.resume : node.labels.pause}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setCleared(new Set([...cleared, ...items.map((item) => item.id)]))}>
        {node.labels.clear}
      </Button>
    </>
  );
  return (
    <ListLayout filters={listFilters} actions={actions} labels={LIST_LABELS}>
      <MasterDetail
        rows={shown.map((item) => ({ id: item.id, label: item.label, hint: item.hint, value: item.value, chip: item.chip, danger: item.tone === 'red' }))}
        selected={current?.id ?? null}
        onSelect={setSelected}
        detail={<JsonViewsBlock values={{ tree: current?.detail, index: undefined }} views={SOURCE_JSON_VIEWS} view={detailView} onViewChange={setDetailView} openDepth={2} textScale={textScale} onTextScaleChange={setTextScale} labels={{ ...JSON_LABELS, empty: node.detailEmpty ?? 'Порожньо' } as never} />}
        empty={node.empty ?? ''}
        detailEmpty={node.detailEmpty ?? ''}
      />
    </ListLayout>
  );
}

/** Вкладки верхнього рівня теж пропускаються, коли їхній вузол не змінився. */
const PageTabsNode = memo(TabsNode);

/** Вузли верхнього рівня сторінки: секції — як є, решта — у власній панелі. */
export function PageNodes({ nodes, pageId, module }: { nodes: UiNode[]; pageId?: string; module?: string }) {
  const content = (
    <>
      {nodes.map((node) => (
        // Блок, що впав, не кладе сторінку: плашка на його місці і звіт у Debug.
        <NodeBoundary key={node.id} id={node.id} type={node.type}>
          {node.type === 'section' || node.type === 'notice' ? (
            <NodeView node={node} />
          ) : node.type === 'tabs' ? (
            // Вкладки верхнього рівня (період статистики): кожна секція вкладки — окремий блок із проміжком, не одна панель.
            <NodeView node={node} pageTabs={{ pageId }} />
          ) : (
            <NodeView node={node} panel />
          )}
        </NodeBoundary>
      ))}
    </>
  );
  return module ? <PageModuleContext.Provider value={module}>{content}</PageModuleContext.Provider> : content;
}

/* ---------- section ---------- */

function SectionActions({ actions }: { actions: UiMenuItem[] }) {
  const [run, dialog, busy] = useRunAction();
  if (actions.length === 0) return null;
  const [first] = actions;
  return (
    <>
      {actions.length === 1 && first ? (
        <Button size="sm" variant={first.variant} busy={busy} disabled={first.disabled || first.scope === 'mac'} title={first.hint} onClick={() => run(fromMenuItem(first))}>
          {first.label}
        </Button>
      ) : (
        <MenuOf items={actions} busy={busy} run={(item) => run(fromMenuItem(item))} />
      )}
      {dialog}
    </>
  );
}

function MenuOf({ items, run, busy }: { items: UiMenuItem[]; run: (item: UiMenuItem) => void; busy?: boolean }) {
  return (
    <DotMenu
      busy={busy}
      entries={items.map((item) => ({
        id: item.id,
        label: item.label,
        icon: item.icon ? findSymbolIcon(item.icon.symbol) : undefined,
        variant: item.variant,
        disabled: item.disabled || item.scope === 'mac',
        hint: item.scope === 'mac' ? (item.hint ?? 'Лише в аппці на Mac') : item.hint,
        onSelect: () => run(item),
      }))}
    />
  );
}

/** Секція — зона помилок: відхилена дія її контролів з'являється червоним під секцією. */
function SectionNode({ node }: { node: UiSection }) {
  const scope = useEventScope();
  return (
    <EventScope value={scope.run}>
      <SectionBody node={node} error={scope.error} />
    </EventScope>
  );
}

/**
 * Секція заблокована за стейтом (`locked.when`, як `show`). Гілка null (сесії немає) — `isShown` дає ключ `'null'`,
 * не блокує: без сесії налаштування пишуться в чернетку наступної. Шляху немає зовсім (клієнт без стейту) — теж не
 * блокує, хоч `show` за такого стейту вузол показав би.
 */
function useSectionLocked(node: UiSection): boolean {
  const when = node.locked?.when;
  return useStateSelector((state) => (when ? readStatePath(state, when.path) !== undefined && isShown(state, when) : false));
}

/** Вузли-списки (`items`, `list`, `masterDetail`) — власний блок (ListLayout), без панелі секції. */
const LIST_NODE_TYPES: ReadonlySet<string> = new Set(['items', 'list', 'masterDetail']);

/** Діти секції вже лежать у картці секції: вкладені рядки (модальна секція) малюються без власної панелі. */
const InSectionCard = createContext(false);

/**
 * Секція — одна картка (`.u-panel`): усі діти, зокрема перемикач `tabs`, — її рядки з лініями між ними.
 * Лише вузол-список (`items`, `list`, `masterDetail`) — власний блок поруч із карткою (ListLayout).
 */
function SectionBlocks({ nodes }: { nodes: UiNode[] }) {
  const card = (block: UiNode[]) => (
    <InSectionCard.Provider value>
      <div className="u-panel">
        <SectionChildren nodes={block} />
      </div>
    </InSectionCard.Provider>
  );
  if (!nodes.some((child) => LIST_NODE_TYPES.has(child.type))) return card(nodes);
  const blocks: UiNode[][] = [];
  for (const child of nodes) {
    const last = blocks[blocks.length - 1];
    if (last && !LIST_NODE_TYPES.has(child.type) && !LIST_NODE_TYPES.has(last[0]!.type)) last.push(child);
    else blocks.push([child]);
  }
  return (
    <div className="u-section-blocks">
      {blocks.map((block) =>
        LIST_NODE_TYPES.has(block[0]!.type) ? <NodeView key={block[0]!.id} node={block[0]!} /> : <Fragment key={block[0]!.id}>{card(block)}</Fragment>,
      )}
    </div>
  );
}

function DrillListNode({ node }: { node: UiDrillList }) {
  return (
    <DrillList
      open={node.open}
      items={node.items.map((item) => ({
        id: item.id,
        title: item.title,
        subtitle: item.subtitle,
        end: item.end ? <Badge {...item.end} /> : undefined,
        children: <SectionChildren nodes={item.children} />,
      }))}
    />
  );
}

function SectionChildren({ nodes }: { nodes: UiNode[] }) {
  return nodes.map((child) =>
    child.type === 'section' && !child.modal ? (
      <div key={child.id} style={{ padding: 12 }}>
        <NodeView node={child} />
      </div>
    ) : child.type === 'notice' ? (
      <div key={child.id} style={{ padding: 10 }}>
        <NodeView node={child} />
      </div>
    ) : (
      <NodeView key={child.id} node={child} />
    ),
  );
}

/** Вміст модальної секції: мітка шапки — зі стейту (`bind` секції), тож модалка читає вузол сама, а не знімок. */
function SectionModal({ node, inner, snapshot, onCancel, onDone }: {
  node: UiSection;
  inner: UiSection;
  snapshot: ReadonlyMap<string, UiSettingChange>;
  onCancel: () => void;
  onDone: () => void;
}) {
  const dirty = useSessionDraftChanged(snapshot);
  const badge = useStateSelector((state) => JSON.stringify((resolveNodeProps(node as never, state) as UiSection).badge ?? null));
  const status = JSON.parse(badge) as UiSection['badge'] | null;
  return (
    <Modal
      title={node.title ?? ''}
      badge={status ? <Badge {...status} /> : null}
      onClose={onCancel}
      confirmDiscard
      dirty={dirty}
      // «Скасувати» — той самий шлях закриття, що Escape, хрестик і клік по фону: з незбереженим спершу питає.
      cancel="Скасувати"
      actions={<Button variant="accent" onClick={onDone}>Готово</Button>}
    >
      <SectionNode node={inner} />
    </Modal>
  );
}

function SectionBody({ node, error }: { node: UiSection; error: string | null }) {
  const inCard = useContext(InSectionCard);
  const children = node.children;
  const locked = useSectionLocked(node);
  const hint = locked ? node.locked?.hint : undefined;
  const trailing = (
    <>
      {node.status ? <Badge {...node.status} /> : null}
      {node.actions?.length ? <SectionActions actions={node.actions} /> : null}
    </>
  );
  const foot = (
    <>
      {node.footer ? (
        <p className="u-section-foot">
          <ClampText>{node.footer}</ClampText>
        </p>
      ) : null}
      {error ? (
        <p className="u-section-foot" data-error="true" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
  if (node.modal) {
    const inner: UiSection = { ...node, modal: undefined, collapsible: undefined, title: undefined, actions: undefined, status: undefined, badge: undefined, bind: undefined };
    // Зони модалки (owner, 2026-12-10): шапка з назвою й міткою сервера, вміст, «Скасувати» | «Готово». Вибори в ній —
    // чернетка сесії: «Скасувати» і Escape повертають її до стану на момент відкриття, «Готово» лишає.
    const open = () => {
      const snapshot = snapshotSessionDraft();
      dialogs.open((close) => {
        const cancel = () => {
          resetSessionDraft(snapshot);
          close();
        };
        return <SectionModal node={node} inner={inner} snapshot={snapshot} onCancel={cancel} onDone={close} />;
      });
    };
    // Один звичайний рядок, як решта на сторінці: назва, підказка (замок, інакше підпис) під нею, праворуч мітка, дії й «Відкрити».
    // У картці секції — просто рядок картки (без власної секції й панелі); сама по собі — рядок у власній панелі.
    const sub = hint ?? node.footer;
    const row = (
      <div className="u-row">
        <div className="u-row-text">
          <span className="u-row-label">{node.title}</span>
          {sub ? <RowHint>{sub}</RowHint> : null}
        </div>
        <div className="u-row-control">
          {trailing}
          <Button size="sm" onClick={open}>
            {node.modal.open}
          </Button>
        </div>
      </div>
    );
    const errorFoot = error ? (
      <p className="u-section-foot" data-error="true" role="alert">
        {error}
      </p>
    ) : null;
    if (inCard) {
      return (
        <>
          {row}
          {errorFoot}
        </>
      );
    }
    return (
      <section className="u-section">
        <div className="u-panel">{row}</div>
        {errorFoot}
      </section>
    );
  }
  if (node.collapsible) {
    return (
      <div className="u-section">
        <Accordion title={node.title ?? ''} trailing={trailing} hint={hint} defaultExpanded={node.collapsible.expanded ?? false}>
          <Lockable locked={locked}>
            <SectionChildren nodes={children} />
          </Lockable>
        </Accordion>
        {foot}
      </div>
    );
  }
  const hasHead = node.title || node.status || node.actions?.length;
  return (
    <section className="u-section">
      {hasHead ? (
        <div className="u-section-head">
          <h3>{node.title}</h3>
          {trailing}
        </div>
      ) : null}
      {hint ? <SectionHint>{hint}</SectionHint> : null}
      {node.kind === 'summary' && children.every((child) => child.type === 'row') ? (
        <div className="u-tiles">
          {children.map((child) => (child.type === 'row' ? <SummaryTile key={child.id} node={child} /> : null))}
        </div>
      ) : children.length ? (
        <Lockable locked={locked}>
          <SectionBlocks nodes={children} />
        </Lockable>
      ) : null}
      {foot}
    </section>
  );
}

/**
 * Плитка підсумку проходить той самий шлях, що й будь-який вузол (`NodeView`): `show` і своє джерело `data`. Раніше
 * секція малювала плитку напряму, і плитки з `data` лишались із прочерками.
 */
function SummaryTile({ node }: { node: UiRow }) {
  const { visible } = useNodeView(node);
  if (!visible) return null;
  return node.data ? <DataTile node={node as UiRow & { data: DataSpec }} /> : <TileNode node={node} />;
}

function DataTile({ node }: { node: UiRow & { data: DataSpec } }) {
  const merged = useDataNode(node) as UiRow | null;
  return merged ? <TileNode node={merged} /> : null;
}

/**
 * Плитка підсумку: зверху назва з одиницею дрібно праворуч, посередині необовʼязкове порівняння з минулим періодом,
 * внизу саме число без одиниці (owner, 2026-12-09).
 */
function TileNode({ node }: { node: UiRow }) {
  const compare = node.compare;
  const delta = compare?.deltaPct;
  const tone =
    delta == null || delta === 0 || !compare?.goodWhen ? 'flat' : (delta > 0) === (compare.goodWhen === 'up') ? 'good' : 'bad';
  return (
    <div className="u-tile">
      <span className="u-tile-head">
        <span className="u-tile-label" title={node.label}>{node.label}</span>
        {node.unit ? <small className="u-tile-unit">{node.unit}</small> : null}
      </span>
      {compare ? (
        <span className="u-tile-compare tnum" data-tone={tone}>
          {delta == null ? 'нове' : `${delta > 0 ? '↑' : delta < 0 ? '↓' : ''}${Math.abs(Math.round(delta))}%`}
          <small>минулий: {compare.previous}</small>
        </span>
      ) : null}
      <b className="u-tile-value tnum">
        <RollingText value={node.value == null ? '—' : String(node.value)} />
      </b>
    </div>
  );
}

/* ---------- rows & controls ---------- */

/**
 * Контрол праворуч у рядку. Значення — зі сторінки сервера (у demo — локальна зміна поверх фікстури); поки подія
 * летить, контрол заблокований, а кнопка стає лоадером. Нове значення приходить разом із перечитаною сторінкою.
 */
function ControlView({ id, control, label }: { id: string; control: UiControl; label: string }) {
  switch (control.type) {
    case 'switch': return <SwitchControl id={id} control={control} label={label} />;
    case 'select': return <SelectControl id={id} control={control} label={label} />;
    case 'choice': return <ChoiceControl control={control} />;
    case 'slider': return <SliderControl control={control} label={label} />;
    case 'button': return <NodeButton button={control.button} size="sm" />;
  }
}

function SwitchControl({ id, control, label }: { id: string; control: Extract<UiControl, { type: 'switch' }>; label: string }) {
  const runtime = useRuntime();
  const { send, busy } = useBusySend();
  const server = control.setting ? runtime.setting(control.setting.module, control.setting.key, control.value ?? false) : runtime.local(id, control.value ?? false);
  const value = useSessionDraft(control.setting, server);
  return (
    <Switch
      label={label}
      checked={value}
      busy={busy}
      disabled={control.disabled}
      onChange={(next) => {
        // Рядок сесії: вибір лишається в клієнті до «Старт», без запиту й лоадера.
        if (isSessionTarget(control.setting)) return setSessionDraft(control.setting, next);
        if (control.setting) return void send({ type: 'setting', change: { ...control.setting, value: next } }, label);
        runtime.setLocal(id, next);
        const action = next ? control.on : control.off;
        if (!action) return;
        void send({ type: 'action', action }, `${label}: ${next ? 'увімк.' : 'вимк.'}`);
      }}
    />
  );
}

function SelectControl({ id, control, label }: { id: string; control: Extract<UiControl, { type: 'select' }>; label: string }) {
  const runtime = useRuntime();
  const { send, busy } = useBusySend();
  const server = control.setting ? runtime.setting(control.setting.module, control.setting.key, control.value ?? '') : runtime.local(id, control.value ?? '');
  const value = useSessionDraft(control.setting, server);
  const [editing, setEditing] = useState(false);
  const { custom } = control;
  const current = String(value);
  const options = [...control.options];
  const customKey = '__custom__';
  const variant = custom?.variant;
  if (custom) {
    if (current && !options.some((option) => option.value === current)) {
      const own = custom.variant.kind === 'duration' ? durationLabel(Number(current)) : current + custom.variant.unit;
      options.push({ value: current, label: own });
    }
    options.push({ value: customKey, label: custom.label });
  }

  const change = (next: string) => {
    if (isSessionTarget(control.setting)) return setSessionDraft(control.setting, next);
    if (control.setting) return void send({ type: 'setting', change: { ...control.setting, value: next } }, label);
    runtime.setLocal(id, next);
    if (!control.action) return;
    void send({ type: 'action', action: { ...control.action, params: { ...control.action.params, value: next } } }, label);
  };

  return (
    <>
      <Select
        id={`ctl-${id}`}
        label={label}
        value={current}
        options={options}
        disabled={control.disabled || busy}
        onChange={(next) => custom && next === customKey ? setEditing(true) : change(next)}
      />
      {editing && custom && variant?.kind === 'duration' ? createPortal(
        <DurationWheelModal
          title={custom.title}
          value={Number(current) || variant.min}
          min={variant.min}
          max={variant.max}
          step={variant.step}
          format={durationLabel}
          onClose={() => setEditing(false)}
          onConfirm={(minutes) => {
            setEditing(false);
            change(String(minutes));
          }}
        />,
        document.body,
      ) : null}
      {editing && custom && variant?.kind === 'number' ? createPortal(
        <FormDialog
          form={{
            title: custom.title,
            fields: [{
              name: 'value', kind: 'number', label: custom.field, value: current, required: true,
              min: variant.min, max: variant.max, step: 1, unit: variant.unit,
            }],
          }}
          busy={busy}
          error={null}
          onClose={() => setEditing(false)}
          onSubmit={({ value }) => {
            setEditing(false);
            change(String(Number(value)));
          }}
        />,
        document.body,
      ) : null}
    </>
  );
}

/** Чипи в рядку (`+15 хв`…): клік шле дію варіанта; поки дія летить, усі вимкнені. */
function ChoiceControl({ control }: { control: Extract<UiControl, { type: 'choice' }> }) {
  const { send, busy } = useBusySend();
  return (
    <span className="u-choice" title={control.disabled ? control.hint : undefined}>
      {control.options.map((option) => (
        <Button key={option.id} size="sm" variant="default" disabled={control.disabled || busy} onClick={() => void send({ type: 'action', action: option.action }, option.label)}>
          {option.label}
        </Button>
      ))}
    </span>
  );
}

/** Повзунок: поки його тягнуть, показує своє значення; після відпускання — знову значення сервера. */
function SliderControl({ control, label }: { control: Extract<UiControl, { type: 'slider' }>; label: string }) {
  const { send, busy } = useBusySend();
  const [drag, setDrag] = useState<number | null>(null);
  const value = drag ?? control.value;
  return (
    <>
      <Slider
        label={label}
        value={value}
        min={control.min}
        max={control.max}
        step={control.step}
        disabled={control.disabled || busy}
        onChange={setDrag}
        onCommit={(v) => {
          void send({ type: 'action', action: { ...control.action, params: { ...control.action.params, value: v } } }, label).finally(() => setDrag(null));
        }}
      />
      <span className="u-row-value" style={{ width: 34 }}>{value}</span>
    </>
  );
}

/** Кнопка сервера: з `href` — посилання (лише http(s), іншого не відкриваємо), інакше — дія. Кнопка вікна — лише Mac. */
function NodeButton({ button, size }: { button: UiButton; size?: 'sm' }) {
  if (button.window !== undefined) return null;
  if (button.open !== undefined) {
    const route = button.open;
    return <Button size={size} variant={buttonVariant(button)} disabled={button.disabled} onClick={() => openPage(route)}>{button.label}</Button>;
  }
  if (button.href !== undefined) {
    return (
      <LinkButton href={button.href} variant={buttonVariant(button)} size={size} disabled={button.disabled || !isLinkHref(button.href)}>
        {button.label}
      </LinkButton>
    );
  }
  return <ActionButton item={fromButton(button)} disabled={button.disabled} size={size} />;
}

/** Кнопка дії зі своїм лоадером і діалогом підтвердження / форми. */
function ActionButton({ item, disabled, size }: { item: RunnableAction; disabled?: boolean; size?: 'sm' }) {
  const [run, dialog, busy] = useRunAction();
  return (
    <>
      <Button size={size} variant={item.variant} busy={busy} disabled={disabled} onClick={() => run(item)}>
        {item.label}
      </Button>
      {dialog}
    </>
  );
}

/**
 * Підказка під назвою рядка: єдине місце, що її малює. Довга обрізається до двох рядків з «… Більше» (ClampText); кнопка
 * зупиняє клік, тож рядок-власник (відкрити сторінку, перемикач) його не отримує. `lead` — крапка чи спінер перед текстом.
 */
function RowHint({ children, lead }: { children: string; lead?: ReactNode }) {
  return (
    <span className="u-row-hint">
      {lead}
      <ClampText className="tnum">{children}</ClampText>
    </span>
  );
}

function RowNode({ node }: { node: UiRow }) {
  const now = useNow(Boolean(node.countdownTo));
  const left = remaining(node.countdownTo, now);
  const hint = [node.hint, left].filter(Boolean).join(' · ');
  const pending = useRowPending(node.pending, node.label);
  const rowBusy = pending.busy && node.pending === 'row';
  // A setting row keeps one height with or without the default's caption under its label (owner, 2026-12-10).
  const setting = Boolean(node.control && 'setting' in node.control && node.control.setting);
  const row = (
    <div className="u-row" data-prominent={node.prominent ? 'true' : undefined} data-setting={setting || undefined} aria-busy={rowBusy || undefined}>
      {node.icon ? <SymbolIcon symbol={node.icon.symbol} tone={node.icon.tone} /> : null}
      <div className="u-row-text">
        <span className="u-row-label">{node.label}</span>
        {hint || node.dot || rowBusy ? (
          <RowHint lead={rowBusy ? <Spinner label={node.label} /> : node.dot ? <Dot tone={node.dot.tone} pulse={node.dot.pulse} /> : null}>
            {hint}
          </RowHint>
        ) : null}
      </div>
      {node.control ? (
        <div className="u-row-control">
          <ControlView id={node.id} control={node.control} label={node.label} />
        </div>
      ) : node.value ? (
        <span className="u-row-value">{node.unit ? `${node.value} ${node.unit}` : node.value}</span>
      ) : null}
    </div>
  );
  if (!pending.scope) return row;
  // Рядок-лоадер: увесь рядок сірий і вимкнений, поки дія летить; тост-лоадер — лише провайдер.
  return (
    <PendingProvider value={pending.scope}>
      {node.pending === 'row' ? <Lockable locked={pending.busy}>{row}</Lockable> : row}
    </PendingProvider>
  );
}

function StatusNode({ node }: { node: UiStatus }) {
  const now = useNow(Boolean(node.countdownTo));
  const left = remaining(node.countdownTo, now);
  return (
    <div className="u-row" data-prominent="true" style={toneStyle(node.tone)}>
      {node.icon ? <SymbolIcon symbol={node.icon.symbol} tone={node.icon.tone} /> : <Dot tone={node.tone} pulse={node.pulse} />}
      <div className="u-row-text">
        <span className="u-row-label">{node.label}</span>
        {node.hint ? <RowHint>{node.hint}</RowHint> : null}
      </div>
      {left || node.value ? (
        <span className="u-row-value tnum" style={{ fontSize: 'var(--fs-xl)', color: 'var(--tone)', fontWeight: 500 }}>
          {left ?? node.value}
        </span>
      ) : null}
    </div>
  );
}

/** Що пише вузол налаштування; `target: 'session'` — перевизначення сесії, іде в `UiSettingChange.target`. */
function settingTarget(node: { module: string; key: string; target?: 'session' }): UiSettingTarget {
  return node.target ? { module: node.module, key: node.key, target: node.target } : { module: node.module, key: node.key };
}

function SettingSwitchNode({ node }: { node: Extract<UiNode, { type: 'switch' }> }) {
  return (
    <RowNode
      node={{
        id: node.id,
        type: 'row',
        label: node.label,
        hint: node.hint,
        icon: node.icon,
        control: { type: 'switch', value: node.value, disabled: node.disabled, setting: settingTarget(node) },
      }}
    />
  );
}

function SettingSelectNode({ node }: { node: Extract<UiNode, { type: 'select' }> }) {
  return (
    <RowNode
      node={{
        id: node.id,
        type: 'row',
        label: node.label,
        hint: node.hint,
        icon: node.icon,
        control: { type: 'select', value: node.value, options: node.options, custom: node.custom, disabled: node.disabled, setting: settingTarget(node) },
      }}
    />
  );
}

/**
 * Поле налаштування в рядку: чернетка живе в полі, запис — після Enter або виходу з поля, лише коли значення
 * змінилося і пройшло перевірку. Esc повертає значення сервера.
 */
function InputNode({ node }: { node: UiInput }) {
  const runtime = useRuntime();
  const { send, busy } = useBusySend();
  const saved = String(runtime.setting(node.module, node.key, node.value ?? ''));
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? saved;
  const error = draft === null ? null : fieldError(node.kind, text, node.min, node.max);
  const id = `input-${node.id}`;
  const commit = () => {
    if (draft === null || error) return;
    if (draft === saved) return setDraft(null);
    const value = node.kind === 'number' ? Number(draft) : draft;
    void send({ type: 'setting', change: { module: node.module, key: node.key, value } }, node.label).then((failed) => {
      if (!failed) setDraft(null);
    });
  };
  return (
    <div className="u-row" data-error={error ? 'true' : undefined}>
      {node.icon ? <SymbolIcon symbol={node.icon.symbol} tone={node.icon.tone} /> : null}
      <div className="u-row-text">
        <label className="u-row-label" htmlFor={id}>{node.label}</label>
        {error ? <span className="u-row-hint" data-error="true">{error}</span> : node.hint ? <RowHint>{node.hint}</RowHint> : null}
      </div>
      <div className="u-row-control u-input-control">
        {node.kind === 'time' ? (
          <TimeField value={saved || undefined} disabled={node.disabled || busy} title={node.label} confirmLabel={node.confirmLabel} onConfirm={(next) => void send({ type: 'setting', change: { module: node.module, key: node.key, value: next } }, node.label)} />
        ) : (
        <input
          id={id}
          className="u-input"
          type={node.kind === 'number' ? 'number' : 'text'}
          inputMode={node.kind === 'number' ? 'decimal' : undefined}
          min={node.min}
          max={node.max}
          step={node.step}
          placeholder={node.placeholder}
          value={text}
          disabled={node.disabled || busy}
          aria-invalid={error ? true : undefined}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit();
            if (event.key === 'Escape') setDraft(null);
          }}
        />
        )}
        {node.unit ? <span className="u-input-unit">{node.unit}</span> : null}
      </div>
    </div>
  );
}

/** Смуга «використано з ліміту»: колір з `tone`, а за порогами `warnAt` / `alertAt` — жовтий / червоний. */
function ProgressNode({ node, fallbackLabel }: {
  node: Omit<UiProgress, 'id' | 'type' | 'label'> & { label?: string };
  fallbackLabel?: string;
}) {
  const share = node.max > 0 ? Math.min(Math.max(node.value / node.max, 0), 1) : 0;
  const tone = node.alertAt !== undefined && share >= node.alertAt ? 'red' : node.warnAt !== undefined && share >= node.warnAt ? 'yellow' : (node.tone ?? 'accent');
  const row = (
    <div className="u-row u-meter-row" style={toneStyle(tone)}>
      {node.icon ? <SymbolIcon symbol={node.icon.symbol} tone={node.icon.tone} /> : null}
      <div className="u-row-text">
        {node.label !== undefined || node.valueLabel ? (
          <span className="u-meter-head">
            <span className="u-row-label">{node.label}</span>
            {node.valueLabel ? <span className="u-row-value tnum">{node.valueLabel}</span> : null}
          </span>
        ) : null}
        <span className="u-meter" role="progressbar" aria-label={node.label ?? fallbackLabel} aria-valuemin={0} aria-valuemax={node.max} aria-valuenow={node.value}>
          <span style={{ width: `${share * 100}%` }} />
        </span>
        {node.hint ? <RowHint>{node.hint}</RowHint> : null}
      </div>
    </div>
  );
  if (!node.expand) return row;
  return (
    <AccordionRow head={row} expanded={node.expand.expanded}>
      {node.expand.children.map((child) => <NodeView key={child.id} node={child} />)}
    </AccordionRow>
  );
}

function ButtonsNode({ node }: { node: UiButtons }) {
  // Лише кнопки переходу (`open`): один ряд, праворуч, малі.
  if (node.buttons.length > 0 && node.buttons.every((b) => b.open !== undefined)) {
    return (
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '8px 14px' }}>
        {node.buttons.map((button) => (
          <NodeButton key={button.id} button={button} size="sm" />
        ))}
      </div>
    );
  }
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(120px, 1fr))`, gap: 8, padding: 12 }}>
      {node.buttons.map((button) => (
        <NodeButton key={button.id} button={button} />
      ))}
    </div>
  );
}

function ListNode({ node }: { node: UiList }) {
  const [levels, setLevels] = useItemsSort(node.id, node.sorting);
  if (node.items.length === 0) return <EmptyState icon={Inbox} text={node.empty ?? 'Поки порожньо'} />;
  const items = levels.length ? (sortItems(node.items as unknown as UiItemEntry[], levels) as unknown as UiList['items']) : node.items;
  const list = (
    <div className="u-list">
      {items.map((item, index) => (
        <div
          key={item.id}
          className="u-list-row"
          data-share={item.share !== undefined ? '' : undefined}
          data-open={item.open ? 'true' : undefined}
          onClick={item.open ? () => openPage(item.open as string) : undefined}
          style={{
            ...(index ? { borderTop: '1px solid var(--line)' } : {}),
            ...(item.share !== undefined ? { '--share': `${Math.min(100, Math.max(1, item.share * 100))}%`, ...toneStyle(item.tone ?? 'gray') } : {}),
          }}
        >
          {item.tone ? <Dot tone={item.tone} /> : null}
          <div className="u-row-text">
            <span className="u-row-label" style={{ fontWeight: 400 }}>
              {item.label}
              {item.chip ? <span className="u-list-chip">{item.chip}</span> : null}
            </span>
            {item.hint ? <RowHint>{item.hint}</RowHint> : null}
          </div>
          {item.value ? <span className="u-row-value">{item.value}</span> : null}
          {item.open ? <ChevronRight className="u-item-chevron" aria-hidden /> : null}
        </div>
      ))}
    </div>
  );
  // Порядок — лише вигляд: сервер дав рядки (уже відфільтровані), клієнт їх переставляє.
  return (
    <ListLayout sort={sortProp(node.sorting, levels, setLevels)} labels={LIST_LABELS}>
      {list}
    </ListLayout>
  );
}

/**
 * Hash сторінки належить одному перемикачу вкладок: тому з прапорцем `hash: true`, а без нього — першому на сторінці
 * (docs/web-routes-spec.md, «Hash = вкладки в сторінці»). Вузли заявляють право в ефекті: діти й сусіди йдуть по порядку
 * дерева, тож перший заявник — перший вузол, а явний прапорець забирає право в нього.
 */
const hashOwner: { id: string | null; explicit: boolean; notify: Set<() => void> } = { id: null, explicit: false, notify: new Set() };

function useHashOwner(nodeId: string, explicit: boolean): boolean {
  const [owns, setOwns] = useState(false);
  useEffect(() => {
    const sync = () => setOwns(hashOwner.id === nodeId);
    hashOwner.notify.add(sync);
    if (hashOwner.id === null || (explicit && !hashOwner.explicit)) {
      hashOwner.id = nodeId;
      hashOwner.explicit = explicit;
      hashOwner.notify.forEach((fn) => fn());
    }
    sync();
    return () => {
      hashOwner.notify.delete(sync);
      if (hashOwner.id === nodeId) {
        hashOwner.id = null;
        hashOwner.explicit = false;
      }
    };
  }, [nodeId, explicit]);
  return owns;
}

/** Вкладка з hash (`#index`); hash із `=` (`tgWebAppData=…`, `p=…`) — не вкладка, його не читаємо і не пишемо. */
function tabFromHash(): string | null {
  const raw = window.location.hash.slice(1);
  return raw && !raw.includes('=') ? decodeURIComponent(raw) : null;
}

function writeTabHash(tab: string): void {
  const raw = window.location.hash.slice(1);
  if (raw.includes('=')) return;
  history.replaceState(history.state, '', `${window.location.pathname}${window.location.search}#${encodeURIComponent(tab)}`);
}

/**
 * Вкладки в сторінці — навігація: перемикаються одразу, без лоадера. Вкладка з налаштуванням ще й пише його на
 * сервер у фоні; до відповіді показуємо вибрану, далі — те, що повернув сервер. Без налаштування вибір живе тут.
 */
function TabsNode({ node, page, periodPageId }: { node: UiTabs; page?: boolean; periodPageId?: string }) {
  const runtime = useRuntime();
  const [chosenByHash, setChosenByHash] = useState<string | null>(null);
  const ownsHash = useHashOwner(node.id, node.hash === true);
  useEffect(() => {
    if (!ownsHash) return;
    const wanted = tabFromHash();
    if (wanted && node.tabs.some((tab) => tab.id === wanted)) setChosenByHash(wanted);
  }, [ownsHash, node.tabs]);
  const send = useBusySend().send;
  const [chosen, setChosen] = useState<string | null>(null);
  const fallback = node.value ?? node.tabs[0]?.id ?? '';
  const storageKey = periodPageId ? `macontrol:stats.period:${periodPageId}` : undefined;
  useEffect(() => {
    if (!storageKey) return;
    try {
      setChosen(localStorage.getItem(storageKey));
    } catch {
      // The period still works for the open page if storage is unavailable.
    }
  }, [storageKey]);
  const value = (node.tabs.some((tab) => tab.id === chosen) ? chosen : null) ?? (node.tabs.some((tab) => tab.id === chosenByHash) ? chosenByHash : null) ?? (node.setting ? runtime.setting(node.setting.module, node.setting.key, fallback) : fallback);
  const active = node.tabs.find((tab) => tab.id === value) ?? node.tabs[0];
  const onChange = (next: string) => {
    setChosen(next);
    if (ownsHash) writeTabHash(next);
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, next);
      } catch {
        // Keep the selection in memory.
      }
    }
    if (!node.setting || runtime.mode === 'readonly') return;
    void send({ type: 'setting', change: { ...node.setting, value: next } }).then(() => setChosen(null));
  };
  return (
    <ViewSwitch
      layout={page ? 'page' : 'panel'}
      sticky={node.sticky}
      label={node.label}
      value={active?.id ?? ''}
      options={node.tabs.map((tab) => ({ value: tab.id, label: tab.label }))}
      marked={node.marked}
      onChange={onChange}
    >
      {(id) => {
        const children = node.tabs.find((tab) => tab.id === id)?.children ?? [];
        return page ? <PageNodes nodes={children} /> : children.map((child) => <NodeView key={child.id} node={child} />);
      }}
    </ViewSwitch>
  );
}

/**
 * Таймер: контейнер (`useTimerModel` — джерело, числа, фокус) і звук-забавка; малює `TimerView`.
 */
function TimerNode({ node }: { node: UiTimer }) {
  const model = useTimerModel(node);
  const prefs = useTimerPrefs();
  // Звук-забавка: навів або клікнув — таймер тікає prefs.seconds секунд, повторний клік вимикає.
  const [listenUntil, setListenUntil] = useState(0);
  const listening = prefs.sound !== 'off' && model.ticking && listenUntil > Date.now();
  useEffect(() => {
    if (prefs.sound !== 'off') armTimerAudio();
  }, [prefs.sound]);
  useEffect(() => {
    if (model.ticking && Date.now() < listenUntil) playTimerSound(prefs.sound, prefs.volume);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- удар лише на зміну секунди
  }, [model.text]);
  // Вікно чи вкладка втратили фокус — замовкає одразу, не чекаючи кінця prefs.seconds.
  useEffect(() => {
    if (!model.motion) setListenUntil(0);
  }, [model.motion]);
  const listen = () => {
    if (prefs.sound === 'off' || !model.ticking) return;
    unlockTimerAudio();
    setListenUntil(Date.now() + prefs.seconds * 1000);
  };
  return (
    <TimerView
      model={model}
      style={prefs.style}
      reserve={Boolean(node.sources?.length)}
      listening={listening}
      onListen={listen}
      onToggle={() => (listening ? setListenUntil(0) : listen())}
    />
  );
}

/** Лише малює готову модель таймера. Колір — від зеленого до червоного за часткою часу, без відліку — тон. */
function TimerView({ model, style, reserve, listening, onListen, onToggle }: {
  model: TimerModel;
  style: ReturnType<typeof useTimerPrefs>['style'];
  /** A timer with sources keeps one height in every source: the bar and caption lines stay, empty and hidden. */
  reserve?: boolean;
  listening: boolean;
  onListen: () => void;
  onToggle: () => void;
}) {
  const color = model.fraction === null ? toneVar(model.tone) : `color-mix(in oklab, var(--ok) ${Math.round(model.fraction * 100)}%, var(--danger))`;
  return (
    <div
      className="u-big"
      data-listening={listening ? 'true' : undefined}
      style={{ ['--tone' as string]: color }}
      onMouseEnter={onListen}
      onClick={onToggle}
    >
      {/* Без фокусу — той самий вигляд без руху: новий ключ щоразу дає перший показ, а він у FlipText / RollingText без анімації. */}
      {style === 'flip' ? (
        <FlipText key={model.motion ? 'live' : model.text} value={model.text} />
      ) : style === 'roll' ? (
        <RollingText key={model.motion ? 'live' : model.text} className="u-big-value" value={model.text} />
      ) : (
        <span className="u-big-value">{model.text}</span>
      )}
      {model.fraction !== null || reserve ? (
        <span className="u-progress" style={model.fraction === null ? { visibility: 'hidden' } : undefined}>
          <i style={{ width: `${(model.fraction ?? 0) * 100}%` }} />
        </span>
      ) : null}
      {model.caption || reserve ? <span className="u-big-caption">{model.caption || '\u00a0'}</span> : null}
      {model.note ? <span className="u-big-note">{model.note}</span> : null}
    </div>
  );
}

/* ---------- chart ---------- */

function formatValue(value: number, format: UiChart['format']): string {
  switch (format) {
    case 'duration': {
      const h = Math.floor(value / 3600);
      const m = Math.round((value % 3600) / 60);
      return h ? `${h} год ${m} хв` : `${m} хв`;
    }
    case 'bytes': return value > 1e6 ? `${(value / 1e6).toFixed(1)} МБ` : `${Math.round(value / 1e3)} КБ`;
    case 'percent': return `${Math.round(value)}%`;
    case 'number': return value.toFixed(1);
    default: return String(Math.round(value));
  }
}

function formatBucket(iso: string, unit: UiChart['unit']): string {
  const d = new Date(iso);
  if (unit === 'minute' || unit === 'hour') return d.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
  if (unit === 'month') return d.toLocaleDateString('uk-UA', { month: 'short' });
  return d.toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' });
}

const SERIES_FALLBACK = ['accent', 'indigo', 'green', 'yellow', 'red'] as const;

/**
 * Графік: стовпчики за часом. З `periods` над ним сегмент; вибраний період — стан графіка в `ChartBlock`, дані всіх
 * періодів уже в вузлі. Метрики й інсайти — графіка, за його період, під ним; плитки сторінки — окремо.
 */
function ChartNode({ node }: { node: UiChart }) {
  const toViews = (periods: UiChartPeriod[]): ChartView[] =>
    periods.map((p) => ({
      id: p.id,
      label: p.label,
      points: p.points,
      average: p.average,
      metrics: p.metrics,
      insights: p.insights?.map((i) => ({ id: i.id, title: i.title, text: i.text, color: toneVar(i.tone ?? 'red') })),
      empty: p.empty ? <EmptyState icon={Inbox} text={p.empty} /> : undefined,
    }));
  const periods = node.periods ?? [];
  const views: ChartView[] = periods.length
    ? toViews(periods)
    : [{
        id: 'all',
        points: node.points,
        average: node.average,
        metrics: node.metrics,
        insights: node.insights?.map((i) => ({ id: i.id, title: i.title, text: i.text, color: toneVar(i.tone ?? 'red') })),
      }];
  const allPeriods = node.measures?.length ? node.measures.flatMap((m) => m.periods) : periods;
  const units = new Map<string, UiChart['unit']>(allPeriods.map((p) => [p.id, p.unit]));
  const series = [...new Set([...views, ...toViews(allPeriods)].flatMap((v) => v.points.map((p) => p.series ?? '')))].filter(Boolean);
  const colors = Object.fromEntries(series.map((s, i) => [s, toneVar(node.tones?.[s] ?? SERIES_FALLBACK[i % SERIES_FALLBACK.length])]));
  const formatBucketOf = (start: string, view: ChartView) => formatBucket(start, units.get(view.id) ?? node.unit);
  if (node.mirror) {
    return (
      <MirrorChartBlock
        title={node.title}
        views={views}
        view={node.period}
        below={node.mirror.below}
        color={toneVar(node.tone ?? 'accent')}
        colors={colors}
        limit={node.limit}
        formatValue={(value) => formatValue(value, node.format)}
        formatBucket={formatBucketOf}
      />
    );
  }
  // Показники (памʼять, процесор) — дані одного графіка, не окремі графіки: блок лишається змонтованим.
  const measures: ChartMeasure[] = node.measures?.length
    ? node.measures.map((m) => ({
        id: m.id,
        label: m.label,
        views: toViews(m.periods),
        color: toneVar(m.tone ?? node.tone ?? 'accent'),
        formatValue: (value: number) => formatValue(value, m.format ?? node.format),
      }))
    : [{ id: 'value', label: node.title, views, color: toneVar(node.tone ?? 'accent'), formatValue: (value: number) => formatValue(value, node.format) }];
  return (
    <ChartBlock
      title={node.title}
      measures={measures}
      measure={node.measure}
      view={node.period}
      colors={colors}
      limit={node.limit}
      formatBucket={formatBucketOf}
    />
  );
}

/* ---------- item ---------- */

/** Перехід на сторінку індексу (`open` картки чи шматка кола): та сама адреса, що й у меню. */
function openPage(id: string) {
  navigate(id);
}

function DonutNode({ node }: { node: UiDonut }) {
  const slices = node.slices.map((slice) => ({ ...slice, onOpen: slice.open ? () => openPage(slice.open as string) : undefined }));
  return <Donut slices={slices} total={node.total} center={node.center} caption={node.caption} restLabel={node.restLabel} restValueLabel={node.restValueLabel} />;
}

/**
 * Список карток: записи зі стейту, злиті зі свіжими полями з патчів (`{ ...запис, ...індекс[id] }`). Пошук, групи й
 * порядок рахуються від злитих записів, тож патч одразу ставить запис на нове місце (owner, 2026-12-09). Що вибрано
 * в групах, вигляді, порядку й пошуку — стан цього списку на клієнті, нічого не вирішує; вигляд він памʼятає.
 */
function ItemsNode({ node }: { node: UiItems }) {
  const path = node.bind && 'props' in node.bind ? (node.bind.props as Record<string, string>).items : undefined;
  const fresh = useFreshIndex(path);
  const loaded = useStateSelector((state) => !path || readStatePath(state, path) != null);
  const [group, setGroup] = useState<string>('');
  const [subgroup, setSubgroup] = useState<string>('');
  const [query, setQuery] = useState('');
  const [levels, setLevels] = useItemsSort(node.id, node.sorting);
  const [view, setView] = useItemsView(node);
  const merged = useMemo(() => {
    const items = Array.isArray(node.items) ? node.items : [];
    return fresh.size === 0 ? items : items.map((item) => mergeItem(item, fresh.get(item.id)));
  }, [node.items, fresh]);
  const groupBy = view === 'list' ? undefined : node.groupBy;
  const groups = useMemo(() => (groupBy ? itemGroups(merged, groupBy) : []), [merged, groupBy]);
  const current = pickGroup(groups, group, groupBy);
  const inGroup = useMemo(
    () => (groupBy && current ? merged.filter((item) => String(readItemPath(item, groupBy.by) ?? '') === current) : merged),
    [merged, groupBy, current],
  );
  const subgroups = useMemo(() => (groupBy?.then ? itemGroups(inGroup, groupBy.then) : []), [inGroup, groupBy]);
  const currentSub = subgroups.filter((g) => !g.disabled).length > 1 ? pickGroup(subgroups, subgroup, groupBy?.then) : '';
  const shown = useMemo(() => {
    let list = inGroup;
    if (groupBy?.then && currentSub) list = list.filter((item) => String(readItemPath(item, groupBy.then!.by) ?? '') === currentSub);
    const needle = query.trim().toLocaleLowerCase('uk');
    if (node.search && needle) list = list.filter((item) => node.search!.by.some((by) => String(readItemPath(item, by) ?? '').toLocaleLowerCase('uk').includes(needle)));
    if (levels.length) list = sortItems(list, levels);
    // Обрізка після порядку: топ береться за вибраним полем, а не за тим, яким сервер наповнив список.
    if (node.limit) list = list.slice(0, node.limit);
    return list;
  }, [inGroup, groupBy, currentSub, node.search, levels, query, node.limit]);
  const views = node.groupBy?.views;
  const filters: ListFilter[] = [];
  if (groups.length > 1) {
    filters.push({ id: 'group', label: groupBy?.all ?? 'Група', value: current, options: groups, onChange: (v) => { setGroup(v); setSubgroup(''); } });
    if (currentSub) filters.push({ id: 'subgroup', label: groupBy?.then?.all ?? 'Підгрупа', value: currentSub, options: subgroups, onChange: setSubgroup });
  }
  const menu: MenuEntry[] | undefined = views
    ? [{ id: 'view', kind: 'segmented', label: 'Вигляд', value: view, options: [{ value: 'tabs', label: views.tabs }, { value: 'list', label: views.list }], onChange: (v) => setView(v as ItemsView) }]
    : undefined;
  if (!loaded && node.missing) {
    const reload = node.missing.reload;
    return <EmptyState icon={CloudOff} text={node.missing.text} action={reload ? <ActionButton item={fromButton(reload)} size="sm" /> : undefined} />;
  }
  if (merged.length === 0 && !node.groupBy?.values) return node.empty ? <EmptyState icon={Inbox} text={node.empty} /> : null;
  return (
    <ListLayout
      search={node.search ? { value: query, onChange: setQuery, placeholder: node.search.placeholder ?? 'Пошук' } : undefined}
      sort={sortProp(node.sorting, levels, setLevels)}
      filters={filters.length ? filters : undefined}
      menu={menu}
      labels={LIST_LABELS}
    >
      {shown.length === 0 ? (
        <EmptyState icon={Inbox} text={query ? 'Нічого не знайдено' : (node.empty ?? 'Нічого не знайдено')} />
      ) : (
        shown.map((entry) => <ItemEntryNode key={entry.id} entry={view === 'list' && views?.tag ? withViewTag(entry, views.tag) : entry} />)
      )}
    </ListLayout>
  );
}

type ItemsView = 'tabs' | 'list';

/** Вигляд списку (вкладки чи весь список): вибір клієнта, памʼятає його за id вузла. */
function useItemsView(node: UiItems): [ItemsView, (view: ItemsView) => void] {
  const key = `macontrol:items-view:${node.id}`;
  const [view, setView] = useState<ItemsView>('tabs');
  useEffect(() => {
    if (!node.groupBy?.views) return;
    const saved = localStorage.getItem(key);
    if (saved === 'tabs' || saved === 'list') setView(saved);
  }, [key, node.groupBy?.views]);
  return [
    node.groupBy?.views ? view : 'tabs',
    (next) => {
      setView(next);
      localStorage.setItem(key, next);
    },
  ];
}

type ItemGroup = { value: string; label: string; disabled?: boolean };

/** Вибрана група: та, що вибрав користувач, якщо вона ще є й не порожня; інакше перша непорожня. */
function pickGroup(groups: ItemGroup[], chosen: string, groupBy: UiItems['groupBy'] | undefined): string {
  if (!groupBy) return '';
  if (groupBy.all && chosen === '') return '';
  if (groups.some((g) => g.value === chosen && !g.disabled)) return chosen;
  return groupBy.all ? '' : (groups.find((g) => !g.disabled)?.value ?? groups[0]?.value ?? '');
}

/** Рядок списку: той самий запис — той самий обʼєкт після патча, тож перемальовується лише змінений. */
/** У вигляді «Список» запис отримує тег з `views.tag` (у вкладках це казала вкладка). */
function withViewTag(entry: UiItemEntry, path: string): UiItemEntry {
  const label = readItemPath(entry, path);
  return label == null || label === '' ? entry : { ...entry, tags: [...(entry.tags ?? []), { label: String(label), tone: 'gray' }] };
}

const ItemEntryNode = memo(function ItemEntryNode({ entry }: { entry: UiItemEntry }) {
  return <ItemNode node={{ ...entry, type: 'item' } as UiItem} />;
});

function readItemPath(item: object, path: string): unknown {
  return readStatePath(item, path);
}

/** Групи записів: у порядку `values` (і порожні — сірі), далі ті, яких там нема; з кількістю, якщо `counts`. */
function itemGroups(items: readonly UiItemEntry[], groupBy: NonNullable<UiItems['groupBy']>): ItemGroup[] {
  const counts = new Map<string, number>((groupBy.values ?? []).map((value) => [value, 0]));
  for (const item of items) {
    const value = String(readItemPath(item, groupBy.by) ?? '');
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const label = (value: string, count: number) => {
    const name = groupBy.labels?.[value] ?? (value || '—');
    return groupBy.counts ? `${name} · ${count}` : name;
  };
  const groups = [...counts].map(([value, count]) => ({ value, label: label(value, count), disabled: count === 0 }));
  return groupBy.all ? [{ value: '', label: groupBy.counts ? `${groupBy.all} · ${items.length}` : groupBy.all }, ...groups] : groups;
}

/** Слова керування списком у ListLayout (owner, 2026-12-11). */
const LIST_LABELS = { sort: 'Порядок', search: 'Пошук', menu: 'Налаштування списку', asc: 'за зростанням', desc: 'за спаданням' };

type SortLevels = Required<UiItemsSort>[];

/** Рівні сортування, що годяться до поточних полів: непорожні, без повторів, без зайвих рівнів, коли не `multi`. */
function validLevels(value: unknown, sorting: UiSorting): SortLevels | null {
  if (!Array.isArray(value) || value.length === 0 || (!sorting.multi && value.length > 1)) return null;
  const seen = new Set<string>();
  for (const level of value) {
    if (!level || typeof level !== 'object') return null;
    const { by, order } = level as UiItemsSort;
    if (!sorting.fields.some((field) => field.by === by) || seen.has(by) || (order !== 'asc' && order !== 'desc')) return null;
    seen.add(by);
  }
  return value as SortLevels;
}

function initialLevels(sorting: UiSorting): SortLevels {
  const first = sorting.fields[0];
  const fromServer = sorting.initial?.map((level) => ({ by: level.by, order: level.order ?? 'asc' }));
  return validLevels(fromServer, sorting) ?? (first ? [{ by: first.by, order: first.order ?? 'asc' }] : []);
}

/** Порядок списку — вибір клієнта: памʼятає його за id вузла, чужий чи старий запис у сховищі ігнорує. */
function useItemsSort(nodeId: string, sorting: UiSorting | undefined): [SortLevels, (levels: SortLevels) => void] {
  const key = `macontrol:items-sort:${nodeId}`;
  const [levels, setLevels] = useState<SortLevels | null>(null);
  useEffect(() => {
    if (!sorting) return;
    try {
      const saved = localStorage.getItem(key);
      setLevels(saved ? validLevels(JSON.parse(saved), sorting) : null);
    } catch {
      setLevels(null);
    }
  }, [key, sorting]);
  if (!sorting) return [[], () => undefined];
  return [
    validLevels(levels, sorting) ?? initialLevels(sorting),
    (next) => {
      setLevels(next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // The order still works for the open page if storage is unavailable.
      }
    },
  ];
}

/** `sort` для ListLayout із вузла: поля сервера, вибрані рівні клієнта. */
function sortProp(sorting: UiSorting | undefined, levels: SortLevels, onChange: (levels: SortLevels) => void) {
  if (!sorting) return undefined;
  const fields: SortField[] = sorting.fields.map((field) => ({ value: field.by, label: field.label, order: field.order }));
  return { fields, value: levels as SortKey[], onChange: onChange as (value: SortKey[]) => void, multi: sorting.multi };
}

/** Порівняння по рівнях: перший, що розрізнив, вирішує; порожнє (немає чи null) — наприкінці за будь-якого напрямку. */
function sortItems<T extends object>(items: readonly T[], levels: readonly UiItemsSort[]): T[] {
  return [...items].sort((a, b) => {
    for (const level of levels) {
      const sign = level.order === 'desc' ? -1 : 1;
      const x = readItemPath(a, level.by);
      const y = readItemPath(b, level.by);
      if (x === y) continue;
      if (x === undefined || x === null) return 1;
      if (y === undefined || y === null) return -1;
      const diff = (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'uk')) * sign;
      if (diff !== 0) return diff;
    }
    return 0;
  });
}

/** Картка з `pending: 'row' | 'toast'`: її дії й контрол повідомляють картці, і вона показує очікування цілою. */
function ItemNode({ node }: { node: UiItem }) {
  const pending = useRowPending(node.pending, node.title);
  if (!pending.scope) return <ItemCard node={node} />;
  return (
    <PendingProvider value={pending.scope}>
      {node.pending === 'row' ? (
        <Lockable locked={pending.busy}>
          <ItemCard node={node} busy={pending.busy} />
        </Lockable>
      ) : (
        <ItemCard node={node} />
      )}
    </PendingProvider>
  );
}

function ItemCard({ node, busy: cardBusy }: { node: UiItem; busy?: boolean }) {
  const [run, dialog, busy] = useRunAction();
  const actions = node.actions ?? [];
  const linkTools = node.tools?.filter((tool) => isLinkHref(tool.href)) ?? [];
  const [single] = actions;
  const open = node.open;
  // Уся картка веде на сторінку; кнопки й меню всередині лишаються своїми.
  const onClick = open ? (event: MouseEvent) => !(event.target as HTMLElement).closest('button, a, [role=menu]') && openPage(open) : undefined;
  return (
    <div className="u-item" data-open={open ? 'true' : undefined} onClick={onClick}>
      <div className="u-item-head">
        <div className="u-item-main">
          {node.icon ? <SymbolIcon symbol={node.icon.symbol} tone={node.icon.tone} /> : null}
          <span className="u-item-title">{node.title}</span>
          {cardBusy ? <Spinner label={node.title} /> : null}
          {node.status ? <Badge {...node.status} /> : null}
          {node.badges?.length && !node.metrics?.length ? <ItemBadges badges={node.badges} /> : null}
        </div>
        {node.control ? <ControlView id={node.id} control={node.control} label={node.title} /> : null}
        {linkTools.length || node.gear || actions.length ? (
          <div className="u-item-actions">
            {linkTools.map((tool) => (
              <IconLink key={tool.id} icon={ExternalLink} href={tool.href} label={tool.label} />
            ))}
            {node.gear ? <IconButton icon={Settings} label={node.gear.label} disabled={busy} onClick={() => node.gear && run(fromMenuItem(node.gear))} /> : null}
            {actions.length === 1 && single ? (
              <Button size="sm" variant={single.variant} busy={busy} disabled={single.disabled || single.scope === 'mac'} title={single.scope === 'mac' ? (single.hint ?? 'Лише в аппці на Mac') : single.hint} onClick={() => run(fromMenuItem(single))}>
                {single.label}
              </Button>
            ) : actions.length > 1 ? (
              <MenuOf items={actions} busy={busy} run={(item) => run(fromMenuItem(item))} />
            ) : null}
          </div>
        ) : null}
        {open ? <ChevronRight className="u-item-chevron" aria-hidden /> : null}
      </div>
      {node.subtitle ? <MiddleTruncate text={node.subtitle} className="u-item-subtitle" /> : null}
      {node.metrics?.length ? <Metrics items={node.metrics} className="u-item-metrics" /> : null}
      {node.tags?.length ? (
        <div className="u-item-tags">
          {node.tags.map((tag) => (
            <Chip key={tag.label} label={tag.label} tone={tag.tone} />
          ))}
        </div>
      ) : null}
      {node.copy ? <CopyValue value={node.copy.value} label={node.copy.label} /> : null}
      {node.comment ? <p className="u-item-comment">{node.comment}</p> : null}
      {node.meter ? <ProgressNode node={node.meter} fallbackLabel={node.title} /> : null}
      {dialog}
    </div>
  );
}

/* ---------- picker ---------- */

function PickerNode({ node }: { node: UiPicker }) {
  const [run, dialog, busy] = useRunAction();
  // Вибір у групах і варіантах — лише вигляд; `key` скидає його, коли сервер змінив набір.
  const key = node.groups.map((group) => `${group.value}:${group.options.map((option) => option.value).join(',')}`).join('|');
  return (
    <>
      <Picker key={key} label={node.label} selected={node.selected} groups={node.groups} hint={node.hint} actions={node.actions} busy={busy} onAction={(action) => run(fromMenuItem(action))} />
      {dialog}
    </>
  );
}

/* ---------- notice / qr ---------- */

/**
 * Сповіщення сторінки. Видно чи ні — вирішує стейт (`show`, `once`; `layoutNodes`). Хрестик є лише з `dismiss`: клік
 * ховає сповіщення одразу (pending) і шле дію; далі — стейт (одноразове закрите сервер кладе в `notices.dismissed`).
 * Дія не вдалась — сповіщення вертається.
 */
function NoticeNode({ node }: { node: UiNotice }) {
  const runtime = useRuntime();
  const [pending, setPending] = useState(false);
  if (pending || runtime.dismissed(node.id)) return null;
  const dismiss = node.dismiss;
  return (
    <Notice tone={node.variant} icon={node.icon} title={node.title} text={node.text} sticky={node.sticky}>
      {dismiss ? (
        <IconButton
          icon={X}
          label="Закрити"
          onClick={() => {
            setPending(true);
            runtime.dismiss(node.id);
            runtime.send({ type: 'action', action: dismiss }, 'Сповіщення закрито').catch((error: unknown) => {
              setPending(false);
              if (!runtime.notice(error)) runtime.toast('error', 'Не вдалося закрити', errorText(error));
            });
          }}
        />
      ) : null}
    </Notice>
  );
}

/**
 * QR-код: картинка з сервісу QR за адресою від сервера (`imageUrl`). Без неї або коли картинка не вантажиться —
 * запасне малювання на місці в стилі MaControl (`QrCodeImage.swift`): заокруглені кути-маркери і крапки-модулі на
 * білому, матриця справжня (рівень корекції M). TODO(cleanup): прибрати запасне малювання і `qrcode-generator`, коли
 * сервіс QR покаже себе надійним.
 */
function QrNode({ node }: { node: UiQr }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const image = node.imageUrl && node.imageUrl !== failedUrl ? node.imageUrl : null;
  const svg = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(node.value, 'Byte');
    qr.make();
    const n = qr.getModuleCount();
    const quiet = 3;
    const total = n + quiet * 2;
    const finder = (r: number, c: number) => (r < 7 && (c < 7 || c >= n - 7)) || (r >= n - 7 && c < 7);
    let dots = '';
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        if (qr.isDark(r, c) && !finder(r, c)) dots += `M${c + quiet + 0.06} ${r + quiet + 0.5}a.44 .44 0 1 0 .88 0a.44 .44 0 1 0 -.88 0`;
    const eyes = [[0, 0], [0, n - 7], [n - 7, 0]].map(([r, c]) => ({ x: (c ?? 0) + quiet, y: (r ?? 0) + quiet }));
    return { total, dots, eyes };
  }, [node.value]);
  const [zoomed, setZoomed] = useState(false);
  const runtime = useRuntime();
  const code = image ? (
    <img src={image} alt="QR-код" width={480} height={480} onError={() => setFailedUrl(image)} />
  ) : (
    <svg viewBox={`0 0 ${svg.total} ${svg.total}`} role="img" aria-label="QR-код">
      <rect width={svg.total} height={svg.total} fill="#fff" />
      {svg.eyes.map(({ x, y }) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y} width={7} height={7} rx={2.2} fill="#000" />
          <rect x={x + 1} y={y + 1} width={5} height={5} rx={1.2} fill="#fff" />
          <rect x={x + 2} y={y + 2} width={3} height={3} rx={0.8} fill="#000" />
        </g>
      ))}
      <path d={svg.dots} fill="#000" />
    </svg>
  );
  return (
    <div className="u-qr">
      <button type="button" className="u-qr-thumb" aria-label="Збільшити QR-код" onClick={() => setZoomed(true)}>
        {code}
      </button>
      <small>{runtime.mode === 'demo' ? 'Натисни, щоб збільшити · демо-код, справжній показує лише Mac.' : 'Натисни, щоб збільшити'}</small>
      {zoomed ? createPortal(
        <Modal title="QR-код" onClose={() => setZoomed(false)} actions={<Button onClick={() => setZoomed(false)}>Закрити</Button>}>
          <div className="u-qr-zoom">{code}</div>
        </Modal>,
        document.body,
      ) : null}
    </div>
  );
}
