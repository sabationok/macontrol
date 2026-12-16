'use client';
// TODO(cleanup): move to umbra-ui — JsonBlock gets a `views` list (tree | index | raw) and an `end` slot; then this
// shim is deleted and JsonNode passes them to the lib's JsonBlock.
import { BlockLayout, JsonViewer, SearchInput, jsonAtPath, type JsonBlockLabels } from '@sabationok/umbra-ui';
import { Copy } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Segmented } from './Segmented.ts';

export interface JsonViewOption {
  id: string;
  label: string;
}

const MIN_SCALE = 80;
const MAX_SCALE = 160;
const STEP = 10;
/** Той самий внутрішній відступ, що в `.u-block` (BlockLayout): рядок `top` стає у відступ, як пошук. */
const TOP_INSET = {
  padding: 'calc(var(--ui-block-py) * var(--ui-k)) calc(var(--ui-block-px) * var(--ui-k)) 0',
} as const;

/**
 * Блок JSON, як `JsonBlock` з бібліотеки, але з довільним списком видів («Дерево | Індекс | Текст») і окремим
 * перемикачем рівня (`top`, рядок над шапкою). Вид `text` — сирий JSON значення `values.tree`, решта — дерево свого значення.
 * Вибраний вид і пошук — стан переглядача (`view` вирішує викликач).
 */
export function JsonViewsBlock({
  values,
  views,
  view,
  onViewChange,
  end,
  top,
  note,
  textScale,
  onTextScaleChange,
  labels,
}: {
  /** Значення за видом; `text` бере `tree`. */
  values: { tree: unknown; index: unknown };
  views: JsonViewOption[];
  view: string;
  onViewChange: (view: string) => void;
  end?: ReactNode;
  /** Рядок над шапкою блока: зміна секції, на всю ширину. */
  top?: ReactNode;
  /** Рядок над переглядачем (прогрес довантаження). */
  note?: ReactNode;
  textScale: number;
  onTextScaleChange: (percent: number) => void;
  labels: Partial<JsonBlockLabels> & Pick<JsonBlockLabels, 'path' | 'search' | 'clear' | 'settings' | 'view' | 'textSize' | 'smaller' | 'bigger' | 'copy' | 'fullScreen' | 'collapse' | 'empty'>;
}) {
  const [draft, setDraft] = useState('');
  const [path, setPath] = useState('');
  // Ключі індексу — id з крапками (`debug.pages`), їх не знайти шляхом `a.b`: тут пошук — частина id.
  const value = useMemo(() => {
    if (view !== 'index') return values.tree;
    const needle = path.trim().toLowerCase();
    const rows = values.index;
    if (!needle || !rows || typeof rows !== 'object') return rows;
    return Object.fromEntries(Object.entries(rows).filter(([id]) => id.toLowerCase().includes(needle)));
  }, [view, values.tree, values.index, path]);
  const viewer = (
    <JsonViewer
      value={value}
      path={view === 'index' ? '' : path}
      mode={view === 'text' ? 'raw' : 'tree'}
      textScale={textScale}
      openDepth={1}
      labels={{ empty: labels.empty, noPath: labels.noPath, copyValue: labels.copyValue, copyPath: labels.copyPath, loading: labels.loading, loadFailed: labels.loadFailed, retry: labels.retry }}
    />
  );
  const topRow = top ? <div style={TOP_INSET}>{top}</div> : null;
  if (value == null)
    return (
      <>
        {topRow}
        {viewer}
      </>
    );
  return (
    <>
      {topRow}
      <BlockLayout
      start={<SearchInput value={draft} onChange={setDraft} onSearch={setPath} onClear={() => setPath('')} placeholder={labels.path} labels={{ search: labels.search, clear: labels.clear }} />}
      end={end}
      menu={[
        { id: 'json.view', kind: 'segmented', group: 'fields', label: labels.view, value: view, options: views.map((item) => ({ value: item.id, label: item.label })), onChange: onViewChange },
        {
          id: 'json.text',
          kind: 'stepper',
          group: 'fields',
          label: labels.textSize,
          value: `${textScale}%`,
          decreaseText: 'A−',
          increaseText: 'A+',
          decreaseLabel: labels.smaller,
          increaseLabel: labels.bigger,
          canDecrease: textScale > MIN_SCALE,
          canIncrease: textScale < MAX_SCALE,
          onDecrease: () => onTextScaleChange(textScale - STEP),
          onIncrease: () => onTextScaleChange(textScale + STEP),
        },
        {
          id: 'json.copy',
          group: 'actions',
          label: labels.copy,
          icon: Copy,
          onSelect: () => {
            const picked = jsonAtPath(value, view === 'index' ? '' : path.trim());
            if (picked !== undefined) navigator.clipboard?.writeText(JSON.stringify(picked, null, 2)).catch(() => undefined);
          },
        },
      ]}
      menuLabel={labels.settings}
      labels={{ fullScreen: labels.fullScreen, collapse: labels.collapse }}
    >
        {note}
        {viewer}
      </BlockLayout>
    </>
  );
}

/** Перемикач рівня показу: окремий рядок над шапкою, на всю ширину. */
export function JsonLevelSwitch({ items, level, onChange }: { items: JsonViewOption[]; level: string; onChange: (level: string) => void }) {
  return <Segmented value={level} options={items.map((item) => ({ value: item.id, label: item.label }))} width="fill" onChange={onChange} />;
}
