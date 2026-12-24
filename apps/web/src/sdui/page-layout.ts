import { isNoticeDismissed, isShown, resolveNodeProps } from '@macontrol/contracts';
import type { UiControl, UiMenuItem, UiNode, UiNodeProps, UiNodeRow, UiPageLayout, UiShow } from '@macontrol/contracts';

/**
 * Таблиця рядків сторінки → вузли для рендерера, лише для сторінки на екрані. `id` вузла — id рядка з сервера, тож
 * ключі React, локальний стан контролок і сховані сповіщення прив'язані до рядка, а не до позиції. Рядок, якого
 * немає в таблиці, пропускається. `state` — копія AppState клієнта: рядок зі `show`, що не виконується, не
 * малюється, секція з усіма дітьми, схованими `show`, теж; `bind` кладе значення стейту в пропи. Без стейту — як є.
 */
export function layoutNodes(layout: UiPageLayout, state?: unknown): UiNode[] {
  const rowsOf = (row: UiNodeRow | undefined): UiNodeRow[] =>
    (row?.children ?? []).map((id) => layout.nodes[id]).filter((child): child is UiNodeRow => Boolean(child));
  // Закрите одноразове сповіщення (`once`, `notices.dismissed.<once>`) не малюється, як вузол з невиконаним `show`.
  const shown = (row: UiNodeRow) =>
    isShown(state, (row.node as { show?: UiShow }).show) && !(row.node.type === 'notice' && isNoticeDismissed(state, row.node.once));

  const build = (row: UiNodeRow): UiNode | null => {
    if (!shown(row)) return null;
    const resolved = resolveNodeProps(row.node, state);
    // Лише перегляд (Vercel): записи й дії зі стейту приходять уже після `toReadOnlyLayout`, тож вимикаємо їх тут.
    const node = READ_ONLY.has(layout) ? readOnly(resolved) : resolved;
    switch (node.type) {
      case 'page':
      case 'tab':
      case 'drillItem':
        return null;
      case 'section': {
        const rows = rowsOf(row);
        if (rows.length > 0 && !rows.some(shown)) return null;
        return { ...node, id: row.id, children: inflate(row) };
      }
      case 'drillList':
        return {
          ...node,
          id: row.id,
          items: rowsOf(row).flatMap((item) => {
            if (item.node.type !== 'drillItem') return [];
            const { type: _type, value: id, ...props } = item.node;
            return [{ ...props, id, children: inflate(item) }];
          }),
        };
      case 'tabs': {
        return {
          ...node,
          id: row.id,
          tabs: rowsOf(row).flatMap((tab) => {
            if (tab.node.type !== 'tab') return [];
            const props = resolveNodeProps(tab.node, state);
            return [{ id: props.value, label: props.label, children: inflate(tab) }];
          }),
        };
      }
      case 'progress':
        return { ...node, id: row.id, ...(node.expand ? { expand: { ...node.expand, children: inflate(row) } } : {}) } as UiNode;
      default:
        return { ...node, id: row.id } as UiNode;
    }
  };

  const inflate = (row: UiNodeRow): UiNode[] => rowsOf(row).flatMap((child) => build(child) ?? []);

  return inflate(layout.nodes[layout.root] as UiNodeRow);
}

/**
 * Сторінки, які клієнт уже має: `get` — сторінка, `null` — сервер її не знає, `undefined` — ще не прийшла. `open` —
 * сторінка на екрані: клієнт її підтягує (звіряючи `rev`) і далі тримає свіжою.
 */
export interface PageStore {
  get(pageId: string): UiPageLayout | null | undefined;
  open(pageId: string): void;
  /** Усі сторінки, що клієнт тримає зараз (Debug «Сторінки»); немає — джерело не кешує сторінок. */
  loaded?(): ReadonlyMap<string, UiPageLayout | null>;
  /**
   * Сторінка зі сервера тим самим шляхом, що й перехід (ETag), але без кешу і без «сторінки на екрані»: для Debug
   * «Усе з сервера». `null` — сервер такої не знає.
   */
  fetch?(pageId: string): Promise<UiPageLayout | null>;
}

/** Сторінка лише для перегляду (Vercel): вимкнені перемикачі, списки, кнопки, керування й дії в кожному рядку. */
export function toReadOnlyLayout(layout: UiPageLayout): UiPageLayout {
  const nodes = Object.fromEntries(Object.entries(layout.nodes).map(([id, row]) => [id, { ...row, node: readOnly(row.node) }]));
  const result = { ...layout, nodes };
  READ_ONLY.add(result);
  return result;
}

/** Сторінки лише для перегляду: `layoutNodes` вимикає в них і те, що прийшло зі стейту. */
const READ_ONLY = new WeakSet<UiPageLayout>();

function readOnly(node: UiNodeProps): UiNodeProps {
  switch (node.type) {
    case 'section':
      return { ...node, actions: disableActions(node.actions) };
    case 'row':
      return node.control ? { ...node, control: disableControl(node.control) } : node;
    case 'item':
      return { ...node, control: node.control ? disableControl(node.control) : undefined, actions: disableActions(node.actions) };
    case 'items':
      return {
        ...node,
        items: (Array.isArray(node.items) ? node.items : []).map((entry) => ({
          ...entry,
          control: entry.control ? disableControl(entry.control) : undefined,
          actions: disableActions(entry.actions),
        })),
      };
    case 'notice':
      return { ...node, dismiss: undefined };
    case 'switch':
    case 'select':
    case 'input':
      return { ...node, disabled: true };
    case 'buttons':
      // Кнопка переходу (`open`) лише відкриває сторінку застосунку, тож лишається увімкненою.
      return { ...node, buttons: node.buttons.map((button) => (button.open === undefined ? { ...button, disabled: true } : button)) };
    default:
      return node;
  }
}

function disableControl(control: UiControl): UiControl {
  if (control.type === 'button') {
    // Кнопка переходу (`open`) лише відкриває сторінку застосунку, тож лишається увімкненою.
    if (control.button.open !== undefined) return control;
    return { ...control, button: { ...control.button, disabled: true } };
  }
  return { ...control, disabled: true };
}

function disableActions(actions: UiMenuItem[] | undefined): UiMenuItem[] | undefined {
  return actions?.map((action) => ({ ...action, disabled: true }));
}
