'use client';
import qrcode from 'qrcode-generator';
import { isLinkHref, isShown, mergeItem, readStatePath, sessionPlanEnd } from '@macontrol/contracts';
import type {
  SessionPlan,
  UiButton,
  UiButtons,
  UiChart,
  UiControl,
  UiDonut,
  UiInput,
  UiItem,
  UiItems,
  UiItemEntry,
  UiList,
  UiMenuItem,
  UiNode,
  UiNotice,
  UiProgress,
  UiQr,
  UiRow,
  UiSection,
  UiSettingTarget,
  UiStatus,
  UiTabs,
  UiTimer,
} from '@macontrol/contracts';
import { Check, ChevronRight, CloudOff, Copy, Inbox, Info, TriangleAlert, X, CircleX } from 'lucide-react';
import { Donut } from '@/ui-shim/Donut';
import { Toolbar } from '@/ui-shim/Toolbar';
import { EmptyState } from '@/ui-shim/EmptyState';
import { memo, useEffect, useState, useMemo, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { findSymbolIcon } from '@/lib/icons';
import { Accordion, Badge, Button, Chip, Dialog, Dot, DotMenu, FlipText, IconButton, LinkButton, RollingText, Segmented, Select, Slider, Lockable, SectionHint, Spinner, Switch, SymbolIcon, TextInput, toneStyle, toneVar } from '@sabationok/umbra-ui';
import { EventScope, PendingProvider, useBusySend, useEventScope, useRowPending } from './event-scope';
import { useRuntime } from './runtime';
import { useFreshIndex, useStateSelector } from './app-state-store';
import { useTimerPrefs } from '@/shell/timer-prefs';
import { armTimerAudio, playTimerSound, unlockTimerAudio } from '@/shell/timer-sound';
import { fieldError } from './field-error';
import { dialogs } from './dialogs';
import { buttonVariant, fromButton, fromMenuItem, useRunAction, type RunnableAction } from './use-run-action';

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
export const NodeView = memo(function NodeView({ node }: { node: UiNode }) {
  switch (node.type) {
    case 'section': return <SectionNode node={node} />;
    case 'row': return <RowNode node={node} />;
    case 'status': return <StatusNode node={node} />;
    case 'switch': return <SettingSwitchNode node={node} />;
    case 'select': return <SettingSelectNode node={node} />;
    case 'buttons': return <ButtonsNode node={node} />;
    case 'list': return <ListNode node={node} />;
    case 'text': return <p className="u-section-foot" style={{ padding: '12px 14px', color: node.tone ? toneVar(node.tone) : undefined }}>{node.text}</p>;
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
  }
});

/** Вкладки верхнього рівня теж пропускаються, коли їхній вузол не змінився. */
const PageTabsNode = memo(TabsNode);

/** Вузли верхнього рівня сторінки: секції — як є, решта — у власній панелі. */
export function PageNodes({ nodes }: { nodes: UiNode[] }) {
  return (
    <>
      {nodes.map((node) =>
        node.type === 'section' || node.type === 'notice' ? (
          <NodeView key={node.id} node={node} />
        ) : node.type === 'tabs' ? (
          // Вкладки верхнього рівня (період статистики): кожна секція вкладки — окремий блок із проміжком, не одна панель.
          <PageTabsNode key={node.id} node={node} page />
        ) : (
          <div key={node.id} className="u-panel">
            <NodeView node={node} />
          </div>
        ),
      )}
    </>
  );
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

function SectionChildren({ nodes }: { nodes: UiNode[] }) {
  return nodes.map((child) =>
    child.type === 'section' ? (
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

function SectionBody({ node, error }: { node: UiSection; error: string | null }) {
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
      {node.footer ? <p className="u-section-foot">{node.footer}</p> : null}
      {error ? (
        <p className="u-section-foot" data-error="true" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
  if (node.modal) {
    const inner: UiSection = { ...node, modal: undefined, collapsible: undefined, title: undefined, actions: undefined, status: undefined };
    const open = () =>
      dialogs.open((close) => (
        <Dialog title={node.title ?? ''} onClose={close} actions={<Button variant="accent" onClick={close}>Готово</Button>}>
          <SectionNode node={inner} />
        </Dialog>
      ));
    return (
      <section className="u-section">
        <div className="u-section-head">
          <h3>{node.title}</h3>
          {trailing}
          <Button size="sm" onClick={open}>
            {node.modal.open}
          </Button>
        </div>
        {hint ? <SectionHint>{hint}</SectionHint> : null}
        {foot}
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
          {children.map((child) => (child.type === 'row' ? <TileNode key={child.id} node={child} /> : null))}
        </div>
      ) : children.length ? (
        <Lockable locked={locked}>
          <div className="u-panel">
            <SectionChildren nodes={children} />
          </div>
        </Lockable>
      ) : null}
      {foot}
    </section>
  );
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
      <b className="u-tile-value tnum">{node.value ?? '—'}</b>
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
    case 'slider': return <SliderControl control={control} label={label} />;
    case 'button': return <NodeButton button={control.button} size="sm" />;
  }
}

function SwitchControl({ id, control, label }: { id: string; control: Extract<UiControl, { type: 'switch' }>; label: string }) {
  const runtime = useRuntime();
  const { send, busy } = useBusySend();
  const value = control.setting ? runtime.setting(control.setting.module, control.setting.key, control.value ?? false) : runtime.local(id, control.value ?? false);
  return (
    <Switch
      label={label}
      checked={value}
      busy={busy}
      disabled={control.disabled}
      onChange={(next) => {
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
  const value = control.setting ? runtime.setting(control.setting.module, control.setting.key, control.value ?? '') : runtime.local(id, control.value ?? '');
  return (
    <Select
      id={`ctl-${id}`}
      label={label}
      value={value}
      options={control.options}
      disabled={control.disabled || busy}
      onChange={(next) => {
        if (control.setting) return void send({ type: 'setting', change: { ...control.setting, value: next } }, label);
        runtime.setLocal(id, next);
        if (!control.action) return;
        void send({ type: 'action', action: { ...control.action, params: { ...control.action.params, value: next } } }, label);
      }}
    />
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

function RowNode({ node }: { node: UiRow }) {
  const now = useNow(Boolean(node.countdownTo));
  const left = remaining(node.countdownTo, now);
  const hint = [node.hint, left].filter(Boolean).join(' · ');
  const pending = useRowPending(node.pending, node.label);
  const rowBusy = pending.busy && node.pending === 'row';
  const row = (
    <div className="u-row" data-prominent={node.prominent ? 'true' : undefined} aria-busy={rowBusy || undefined}>
      {node.icon ? <SymbolIcon symbol={node.icon.symbol} tone={node.icon.tone} /> : null}
      <div className="u-row-text">
        <span className="u-row-label">{node.label}</span>
        {hint || node.dot || rowBusy ? (
          <span className="u-row-hint">
            {rowBusy ? <Spinner label={node.label} /> : node.dot ? <Dot tone={node.dot.tone} pulse={node.dot.pulse} /> : null}
            <span className="tnum">{hint}</span>
          </span>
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
        {node.hint ? <span className="u-row-hint">{node.hint}</span> : null}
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
        control: { type: 'select', value: node.value, options: node.options, disabled: node.disabled, setting: settingTarget(node) },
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
        {error || node.hint ? <span className="u-row-hint" data-error={error ? 'true' : undefined}>{error ?? node.hint}</span> : null}
      </div>
      <div className="u-row-control u-input-control">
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
        {node.unit ? <span className="u-input-unit">{node.unit}</span> : null}
      </div>
    </div>
  );
}

/** Смуга «використано з ліміту»: колір з `tone`, а за порогами `warnAt` / `alertAt` — жовтий / червоний. */
function ProgressNode({ node }: { node: UiProgress }) {
  const share = node.max > 0 ? Math.min(Math.max(node.value / node.max, 0), 1) : 0;
  const tone = node.alertAt !== undefined && share >= node.alertAt ? 'red' : node.warnAt !== undefined && share >= node.warnAt ? 'yellow' : (node.tone ?? 'accent');
  return (
    <div className="u-row u-meter-row" style={toneStyle(tone)}>
      {node.icon ? <SymbolIcon symbol={node.icon.symbol} tone={node.icon.tone} /> : null}
      <div className="u-row-text">
        <span className="u-meter-head">
          <span className="u-row-label">{node.label}</span>
          {node.valueLabel ? <span className="u-row-value tnum">{node.valueLabel}</span> : null}
        </span>
        <span className="u-meter" role="progressbar" aria-label={node.label} aria-valuemin={0} aria-valuemax={node.max} aria-valuenow={node.value}>
          <span style={{ width: `${share * 100}%` }} />
        </span>
        {node.hint ? <span className="u-row-hint">{node.hint}</span> : null}
      </div>
    </div>
  );
}

function ButtonsNode({ node }: { node: UiButtons }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(120px, 1fr))`, gap: 8, padding: 12 }}>
      {node.buttons.map((button) => (
        <NodeButton key={button.id} button={button} />
      ))}
    </div>
  );
}

function ListNode({ node }: { node: UiList }) {
  const sorts = node.sorts ?? [];
  const [sortId, setSortId] = useState(sorts[0]?.id ?? '');
  if (node.items.length === 0) return <EmptyState icon={Inbox} text={node.empty ?? 'Поки порожньо'} />;
  const sort = sorts.find((option) => option.id === sortId) ?? sorts[0];
  const items = sort ? (sortItems(node.items as unknown as UiItemEntry[], sort) as unknown as UiList['items']) : node.items;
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
            {item.hint ? <span className="u-row-hint">{item.hint}</span> : null}
          </div>
          {item.value ? <span className="u-row-value">{item.value}</span> : null}
          {item.open ? <ChevronRight className="u-item-chevron" aria-hidden /> : null}
        </div>
      ))}
    </div>
  );
  if (sorts.length < 2) return list;
  // Порядок — лише вигляд: сервер дав рядки (уже відфільтровані), клієнт їх переставляє.
  return (
    <>
      <Toolbar>
        <Segmented value={sort?.id ?? ''} options={sorts.map((o) => ({ value: o.id, label: o.label }))} onChange={setSortId} />
      </Toolbar>
      {list}
    </>
  );
}

/**
 * Вкладки в сторінці — навігація: перемикаються одразу, без лоадера. Вкладка з налаштуванням ще й пише його на
 * сервер у фоні; до відповіді показуємо вибрану, далі — те, що повернув сервер. Без налаштування вибір живе тут.
 */
function TabsNode({ node, page }: { node: UiTabs; page?: boolean }) {
  const runtime = useRuntime();
  const send = useBusySend().send;
  const [chosen, setChosen] = useState<string | null>(null);
  const fallback = node.value ?? node.tabs[0]?.id ?? '';
  const value = chosen ?? (node.setting ? runtime.setting(node.setting.module, node.setting.key, fallback) : fallback);
  const active = node.tabs.find((tab) => tab.id === value) ?? node.tabs[0];
  const onChange = (next: string) => {
    setChosen(next);
    if (!node.setting || runtime.mode === 'readonly') return;
    void send({ type: 'setting', change: { ...node.setting, value: next } }).then(() => setChosen(null));
  };
  if (page) {
    return (
      <>
        <div className="u-page-tabs" data-sticky={node.sticky ? 'true' : undefined}>
          <Segmented value={active?.id ?? ''} options={node.tabs.map((tab) => ({ value: tab.id, label: tab.label }))} onChange={onChange} />
        </div>
        {/* Ключ на табі: при перемиканні вміст заходить анімацією ліби (`data-stagger`); `contents` лишає сітку сторінки. */}
        <div key={active?.id} data-stagger="" style={{ display: 'contents' }}>
          <PageNodes nodes={active?.children ?? []} />
        </div>
      </>
    );
  }
  return (
    <div className="u-tabs-node">
      <div className="u-tabs-node-head" style={{ position: node.sticky ? 'sticky' : undefined }}>
        <Segmented value={active?.id ?? ''} options={node.tabs.map((tab) => ({ value: tab.id, label: tab.label }))} onChange={onChange} />
      </div>
      {/* Усі панелі в одній клітинці сітки, видно лише активну: висота — найбільша з панелей, тож перемикач режиму
          не зсуває нічого нижче, і вміст не заходить анімацією (вона розмиває текст). */}
      <div className="u-tabs-node-body">
        {node.tabs.map((tab) => (
          <div key={tab.id} className="u-tabs-node-panel" data-active={tab.id === active?.id ? 'true' : undefined} inert={tab.id !== active?.id} aria-hidden={tab.id !== active?.id}>
            {tab.children.map((child) => (
              <div key={child.id} className="u-tabs-node-cell">
                <NodeView node={child} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function TimerNode({ node }: { node: UiTimer }) {
  const now = useNow(Boolean(node.until) || Boolean(node.plan));
  const left = remaining(node.until, now);
  let fraction: number | null = null;
  if (left && node.from && node.until) {
    const from = new Date(node.from).getTime();
    const until = new Date(node.until).getTime();
    fraction = Math.min(1, Math.max(0, (until - now) / (until - from || 1)));
  }
  // Від зеленого до червоного за часткою часу, що лишилась; без відліку — тон вузла.
  // Кінець зі стейту: підпис з часом кінця рахує рендерер, layout той самий.
  // План «Старту» зі стейту: тривалість і час кінця рахуються тут, за годинником клієнта.
  const planned = !node.until && node.remainingSeconds == null && node.plan ? planText(node.plan, node.planCaption, now) : null;
  const caption = node.untilCaption && node.until ? `${node.untilCaption} ${clockOf(node.until)}` : planned?.caption ?? node.caption;
  const color = fraction === null ? toneVar(node.tone) : `color-mix(in oklab, var(--ok) ${Math.round(fraction * 100)}%, var(--danger))`;
  const prefs = useTimerPrefs();
  // Пауза: залишок стоїть, не тікає.
  const text = left ?? (node.remainingSeconds != null ? clockSpan(Math.max(0, Math.floor(node.remainingSeconds))) : planned?.value ?? node.value);
  // Звук-забавка: навів або клікнув — таймер тікає prefs.seconds секунд, повторний клік вимикає.
  const [listenUntil, setListenUntil] = useState(0);
  const listening = prefs.sound !== 'off' && listenUntil > now;
  useEffect(() => {
    if (prefs.sound !== 'off') armTimerAudio();
  }, [prefs.sound]);
  useEffect(() => {
    if (left && Date.now() < listenUntil) playTimerSound(prefs.sound, prefs.volume);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- удар лише на зміну секунди
  }, [left]);
  // Вікно чи вкладка втратили фокус — замовкає одразу, не чекаючи кінця prefs.seconds.
  useEffect(() => {
    const stop = () => setListenUntil(0);
    const onVisibility = () => document.hidden && stop();
    window.addEventListener('blur', stop);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', stop);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
  const listen = () => {
    if (prefs.sound === 'off' || !left) return;
    unlockTimerAudio();
    setListenUntil(Date.now() + prefs.seconds * 1000);
  };
  return (
    <div
      className="u-big"
      data-listening={listening ? 'true' : undefined}
      style={{ ['--tone' as string]: color }}
      onMouseEnter={listen}
      onClick={() => (listening ? setListenUntil(0) : listen())}
    >
      {prefs.style === 'flip' ? (
        <FlipText value={text} />
      ) : prefs.style === 'roll' ? (
        <RollingText className="u-big-value" value={text} />
      ) : (
        <span className="u-big-value">{text}</span>
      )}
      {fraction !== null ? (
        <span className="u-progress">
          <i style={{ width: `${fraction * 100}%` }} />
        </span>
      ) : null}
      {caption ? <span className="u-big-caption">{caption}</span> : null}
    </div>
  );
}

/** «HH:MM» кінця за годинником цього пристрою. */
/** План без запуску: «H:MM:00» до кінця і «<planCaption> HH:MM». */
function planText(plan: SessionPlan, planCaption: string | undefined, now: number): { value: string; caption: string | undefined } {
  const end = sessionPlanEnd(plan, now);
  const seconds = Math.max(60, Math.round((end - now) / 60_000) * 60);
  const clock = new Date(end).toISOString();
  return { value: clockSpan(seconds), caption: planCaption ? `${planCaption} ${clockOf(clock)}` : undefined };
}

function clockOf(iso: string): string {
  return new Date(iso).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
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
 * Графік: стовпчики за часом. З `periods` над ним сегмент; вибраний період — стан графіка на клієнті, дані всіх
 * періодів уже в вузлі. Метрики й інсайти — графіка, за його період, під ним; плитки сторінки — окремо.
 */
function ChartNode({ node }: { node: UiChart }) {
  const periods = node.periods ?? [];
  const [periodId, setPeriodId] = useState(node.period ?? periods[0]?.id ?? '');
  const period = periods.find((p) => p.id === periodId) ?? periods[0];
  const view = period ?? node;
  const points = view.points;
  const starts = [...new Set(points.map((p) => p.start))].sort();
  const series = [...new Set(points.map((p) => p.series ?? ''))];
  const colorOf = (s: string, i: number) => toneVar(node.tones?.[s] ?? (s ? SERIES_FALLBACK[i % SERIES_FALLBACK.length] : (node.tone ?? 'accent')));
  const totals = starts.map((start) => points.filter((p) => p.start === start).reduce((sum, p) => sum + p.value, 0));
  const marked = starts.map((start) => points.some((p) => p.start === start && p.mark));
  const average = view.average;
  const max = Math.max(1, node.limit ?? 0, average?.value ?? 0, ...totals);
  const total = totals.reduce((a, b) => a + b, 0);
  const W = 100;
  const H = 100;
  const yOf = (value: number) => H - (value / max) * (H - 8);
  const slot = W / Math.max(1, starts.length);
  const bar = Math.max(0.6, slot * 0.62);
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? starts.length - 1;

  return (
    <div className="u-chart">
      <div className="u-chart-head">
        <b>{node.title}</b>
        {periods.length > 1 ? (
          <Segmented value={period?.id ?? ''} options={periods.map((p) => ({ value: p.id, label: p.label }))} onChange={(id) => { setPeriodId(id); setHover(null); }} />
        ) : (
          <RollingText value={starts[shown] ? `${formatBucket(starts[shown], view.unit)} · ${formatValue(totals[shown] ?? 0, node.format)}` : formatValue(total, node.format)} />
        )}
      </div>
      {periods.length > 1 && starts[shown] ? (
        <small className="u-chart-pick tnum">{`${formatBucket(starts[shown], view.unit)} · ${formatValue(totals[shown] ?? 0, node.format)}`}</small>
      ) : null}
      {starts.length === 0 && period?.empty ? (
        <EmptyState icon={Inbox} text={period.empty} />
      ) : (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={node.title} onPointerLeave={() => setHover(null)}>
            {[0.25, 0.5, 0.75].map((f) => (
              <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="var(--line)" strokeWidth="0.4" vectorEffect="non-scaling-stroke" />
            ))}
            {starts.map((start, i) => {
              let y = H;
              return (
                <g key={start} className="u-chart-col" onPointerEnter={() => setHover(i)} data-dim={hover !== null && hover !== i ? 'true' : undefined} style={{ ['--i' as string]: i }}>
                  <rect x={i * slot} y="0" width={slot} height={H} fill="transparent" />
                  {series.map((s, si) => {
                    const value = points.find((p) => p.start === start && (p.series ?? '') === s)?.value ?? 0;
                    const h = (value / max) * (H - 8);
                    y -= h;
                    const fill = marked[i] && series.length === 1 ? 'var(--danger)' : colorOf(s, si);
                    // Висота й y ще й стилем: так їх зміну підхоплює CSS-перехід (umbra-ui), атрибути лишаються запасом.
                    return h > 0 ? <rect key={s} className="u-chart-bar" x={i * slot + (slot - bar) / 2} y={y} width={bar} height={h} rx="0.6" fill={fill} style={{ y, height: h }} /> : null;
                  })}
                </g>
              );
            })}
            {average ? (
              <line x1="0" x2={W} y1={yOf(average.value)} y2={yOf(average.value)} stroke="var(--fg-3)" strokeWidth="1" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
            ) : null}
            {node.limit ? (
              <line x1="0" x2={W} y1={yOf(node.limit)} y2={yOf(node.limit)} stroke="var(--danger)" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
            ) : null}
          </svg>
          <div className="u-chart-axis">
            <span>{starts[0] ? formatBucket(starts[0], view.unit) : ''}</span>
            {average ? <span className="u-chart-avg">┄ {average.label}</span> : null}
            <span>{starts.at(-1) ? formatBucket(starts.at(-1) as string, view.unit) : ''}</span>
          </div>
        </>
      )}
      {series.length > 1 ? (
        <div className="u-legend">
          {series.map((s, i) => (
            <span key={s}>
              <span className="u-dot" style={{ background: colorOf(s, i) }} />
              {s}
            </span>
          ))}
        </div>
      ) : null}
      {view.metrics?.length ? (
        <div className="u-chart-metrics">
          {view.metrics.map((m) => (
            <div key={m.label}>
              <small>{m.label}</small>
              <b className="tnum">{m.value}</b>
            </div>
          ))}
        </div>
      ) : null}
      {view.insights?.length ? (
        <div className="u-chart-insights">
          {view.insights.map((insight) => (
            <div key={insight.id} style={toneStyle(insight.tone ?? 'red')}>
              <span className="u-dot" />
              <b>{insight.title}</b>
              {insight.text ? <span>{insight.text}</span> : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* ---------- item ---------- */

function CopyValue({ value, label }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="u-copy">
      {label ? <small>{label}</small> : null}
      <code>{value}</code>
      <IconButton
        icon={done ? Check : Copy}
        label="Копіювати"
        onClick={() => {
          navigator.clipboard?.writeText(value).then(
            () => setDone(true),
            () => setDone(false),
          );
          setTimeout(() => setDone(false), 1500);
        }}
      />
    </div>
  );
}

/** Перехід на сторінку індексу (`open` картки чи шматка кола): та сама адреса `#id`, що й у меню. */
function openPage(id: string) {
  window.location.hash = id;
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
  const [sortId, setSortId] = useState(node.sorts?.[0]?.id ?? '');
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
  const sort = node.sorts?.find((option) => option.id === sortId) ?? node.sorts?.[0] ?? node.sort;
  const shown = useMemo(() => {
    let list = inGroup;
    if (groupBy?.then && currentSub) list = list.filter((item) => String(readItemPath(item, groupBy.then!.by) ?? '') === currentSub);
    const needle = query.trim().toLocaleLowerCase('uk');
    if (node.search && needle) list = list.filter((item) => node.search!.by.some((by) => String(readItemPath(item, by) ?? '').toLocaleLowerCase('uk').includes(needle)));
    if (sort) list = sortItems(list, sort);
    return list;
  }, [inGroup, groupBy, currentSub, node.search, sort, query]);
  const groupPicker = (options: ItemGroup[], value: string, onChange: (v: string) => void, label: string) =>
    options.length <= 5 ? <Segmented value={value} options={options} onChange={onChange} /> : <Select id={`items-${node.id}-${label}`} label={label} value={value} options={options} onChange={onChange} />;
  const views = node.groupBy?.views;
  const sorts = node.sorts ?? [];
  const tools =
    views || sorts.length > 1 || node.search ? (
      <Toolbar>
        {views ? (
          <Segmented value={view} options={[{ value: 'tabs', label: views.tabs }, { value: 'list', label: views.list }]} onChange={(v) => setView(v as ItemsView)} />
        ) : null}
        {sorts.length > 1 ? (
          sorts.length <= 5 ? (
            <Segmented value={node.sorts?.some((o) => o.id === sortId) ? sortId : (sorts[0]?.id ?? '')} options={sorts.map((o) => ({ value: o.id, label: o.label }))} onChange={setSortId} />
          ) : (
            <Select id={`items-${node.id}-sort`} label="Порядок" value={sortId} options={sorts.map((o) => ({ value: o.id, label: o.label }))} onChange={setSortId} />
          )
        ) : null}
        {node.search ? <TextInput type="search" value={query} placeholder={node.search.placeholder ?? 'Пошук'} aria-label={node.search.placeholder ?? 'Пошук'} onChange={(e) => setQuery(e.target.value)} /> : null}
      </Toolbar>
    ) : null;
  const tabs =
    groups.length > 1 ? (
      <div className="u-items-tabs">
        {groupPicker(groups, current, (v) => { setGroup(v); setSubgroup(''); }, groupBy?.all ?? 'Група')}
        {currentSub ? groupPicker(subgroups, currentSub, setSubgroup, groupBy?.then?.all ?? 'Підгрупа') : null}
      </div>
    ) : null;
  if (!loaded && node.missing) {
    const reload = node.missing.reload;
    return <EmptyState icon={CloudOff} text={node.missing.text} action={reload ? <ActionButton item={fromButton(reload)} size="sm" /> : undefined} />;
  }
  if (merged.length === 0 && !node.groupBy?.values) return node.empty ? <EmptyState icon={Inbox} text={node.empty} /> : null;
  return (
    <>
      {tools}
      {tabs}
      {shown.length === 0 ? (
        <EmptyState icon={Inbox} text={query ? 'Нічого не знайдено' : (node.empty ?? 'Нічого не знайдено')} />
      ) : (
        shown.map((entry) => <ItemEntryNode key={entry.id} entry={view === 'list' && views?.tag ? withViewTag(entry, views.tag) : entry} />)
      )}
    </>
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

function sortItems(items: readonly UiItemEntry[], sort: NonNullable<UiItems['sort']>): UiItemEntry[] {
  const sign = sort.order === 'desc' ? -1 : 1;
  return [...items].sort((a, b) => {
    const x = readItemPath(a, sort.by);
    const y = readItemPath(b, sort.by);
    if (x === y) return 0;
    if (x === undefined || x === null) return 1;
    if (y === undefined || y === null) return -1;
    return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'uk')) * sign;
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
  const [single] = actions;
  const open = node.open;
  // Уся картка веде на сторінку; кнопки й меню всередині лишаються своїми.
  const onClick = open ? (event: MouseEvent) => !(event.target as HTMLElement).closest('button, a, [role=menu]') && openPage(open) : undefined;
  return (
    <div className="u-item" data-open={open ? 'true' : undefined} onClick={onClick}>
      <div className="u-item-head">
        {node.icon ? <SymbolIcon symbol={node.icon.symbol} tone={node.icon.tone} /> : null}
        <span className="u-item-title">{node.title}</span>
        {cardBusy ? <Spinner label={node.title} /> : null}
        {node.status ? <Badge {...node.status} /> : null}
        {node.control ? <ControlView id={node.id} control={node.control} label={node.title} /> : null}
        {actions.length === 1 && single ? (
          <Button size="sm" variant={single.variant} busy={busy} disabled={single.disabled || single.scope === 'mac'} title={single.scope === 'mac' ? (single.hint ?? 'Лише в аппці на Mac') : single.hint} onClick={() => run(fromMenuItem(single))}>
            {single.label}
          </Button>
        ) : actions.length > 1 ? (
          <MenuOf items={actions} busy={busy} run={(item) => run(fromMenuItem(item))} />
        ) : null}
        {open ? <ChevronRight className="u-item-chevron" aria-hidden /> : null}
      </div>
      {node.tags?.length ? (
        <div className="u-item-tags">
          {node.tags.map((tag) => (
            <Chip key={tag.label} label={tag.label} tone={tag.tone} />
          ))}
        </div>
      ) : null}
      {node.copy ? <CopyValue value={node.copy.value} label={node.copy.label} /> : null}
      {node.comment ? <p className="u-item-comment">{node.comment}</p> : null}
      {dialog}
    </div>
  );
}

/* ---------- notice / qr ---------- */

/** Сповіщення сторінки; хрестик шле `dismiss` серверу, і воно зникає з перечитаною сторінкою (у demo — одразу). */
function NoticeNode({ node }: { node: UiNotice }) {
  const runtime = useRuntime();
  const { send, busy } = useBusySend();
  if (runtime.dismissed(node.id)) return null;
  const tone = node.variant === 'error' ? 'red' : node.variant === 'warn' ? 'yellow' : 'accent';
  const Icon = node.icon ? (findSymbolIcon(node.icon.symbol) ?? Info) : node.variant === 'error' ? CircleX : node.variant === 'warn' ? TriangleAlert : Info;
  return (
    <div className="u-notice" data-sticky={node.sticky} style={toneStyle(tone)}>
      <Icon />
      <div className="u-notice-body">
        {node.title ? <b>{node.title}</b> : null}
        <span>{node.text}</span>
      </div>
      {node.dismiss ? (
        busy ? (
          <span className="u-icon-btn" aria-busy="true">
            <Spinner label="Закриваю" />
          </span>
        ) : (
          <IconButton
            icon={X}
            label="Закрити"
            onClick={() => {
              runtime.dismiss(node.id);
              if (node.dismiss) void send({ type: 'action', action: node.dismiss }, 'Сповіщення закрито');
            }}
          />
        )
      ) : null}
    </div>
  );
}

/** Декоративний QR-подібний візерунок: справжній код одноразовий і з Mac не виходить. */
/**
 * QR-код у стилі MaControl, як `QrCodeImage.swift` у Mac-аппці: заокруглені кути-маркери і крапки-модулі на білому.
 * Матриця справжня (рівень корекції M), тож код сканується; значення — зі сторінки сервера (у demo — з фікстур).
 */
function QrNode({ node }: { node: UiQr }) {
  const svg = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(node.value, 'Byte');
    qr.make();
    const n = qr.getModuleCount();
    const quiet = 4;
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
  const code = (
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
        <Dialog title="QR-код" onClose={() => setZoomed(false)} actions={<Button onClick={() => setZoomed(false)}>Закрити</Button>}>
          <div className="u-qr-zoom">{code}</div>
        </Dialog>,
        document.body,
      ) : null}
    </div>
  );
}
