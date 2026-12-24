// TODO(cleanup): move to umbra-ui — JsonBlock builds its menu with this factory; then delete the shim.
import { jsonAtPath, type JsonBlockLabels, type MenuEntry } from '@sabationok/umbra-ui';
import { Copy } from 'lucide-react';

export interface JsonBlockViewOption {
  id: string;
  label: string;
}

export type JsonBlockDefaultLabels = { columns?: string } & Pick<JsonBlockLabels, 'view' | 'textSize' | 'smaller' | 'bigger' | 'copy' | 'settings' | 'fullScreen' | 'collapse'>;

const MIN_SCALE = 80;
const MAX_SCALE = 160;
const STEP = 10;

/**
 * @ui getJsonBlockDefaults — the default gear menu and full screen of every JSON block.
 * @spec Returns props to spread onto `BlockLayout`: menu in fixed order `json.view`, `json.text`, `extra…`, `json.copy`;
 *       `expandable` always true. A block adds only its own `extra` entries. Does not hold state: view and scale are controlled.
 * @keywords json, block, menu, defaults, copy, text size, full screen, factory
 */
export function getJsonBlockDefaults({
  value,
  path,
  views,
  view,
  onViewChange,
  textScale,
  onTextScaleChange,
  labels,
  extra = [],
}: {
  value: unknown;
  path: string;
  views: JsonBlockViewOption[];
  view: string;
  onViewChange: (view: string) => void;
  textScale: number;
  onTextScaleChange: (percent: number) => void;
  labels: JsonBlockDefaultLabels;
  extra?: MenuEntry[];
}): { menu: MenuEntry[]; expandable: true; menuLabel: string; labels: { fullScreen: string; collapse: string } } {
  return {
    menu: [
      { id: 'json.view', kind: 'segmented', group: 'fields', label: labels.view, value: view, options: [...views, ...(views.some((item) => item.id === 'columns') ? [] : [{ id: 'columns', label: labels.columns ?? 'Колонки' }])].map((item) => ({ value: item.id, label: item.label })), onChange: onViewChange },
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
      ...extra,
      {
        id: 'json.copy',
        group: 'actions',
        label: labels.copy,
        icon: Copy,
        onSelect: () => {
          const picked = jsonAtPath(value, path);
          if (picked !== undefined) navigator.clipboard?.writeText(JSON.stringify(picked, null, 2)).catch(() => undefined);
        },
      },
    ],
    expandable: true,
    menuLabel: labels.settings,
    labels: { fullScreen: labels.fullScreen, collapse: labels.collapse },
  };
}
