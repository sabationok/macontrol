// TEMP umbra shim — target: Umbra ViewSwitch, upstream in the next lib batch
import { Children, createElement, type ReactNode } from 'react';
import { Segmented } from './Segmented.ts';

interface ViewSwitchProps {
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  /** Пункт із крапкою-міткою. */
  marked?: string;
  /** `panel`: перемикач на всю ширину — перший рядок картки (без тла навколо перемикача, лише підсвітка вибраного пункту), вміст активного пункту — в тій самій картці під ним. `page`: перемикач по підписах, по центру. */
  layout: 'panel' | 'page';
  sticky?: boolean;
  /** Підпис зліва від перемикача (лише `page`): рядок фільтра. */
  label?: string;
  /** Вміст пункту. Панель малює всі пункти в одній клітинці сітки (висота — найбільша), видно активний. */
  children: (id: string) => ReactNode;
}

/**
 * @ui ViewSwitch
 * @spec Перемикач режимів сторінки і вміст активного пункту під ним, без тла навколо перемикача (лише підсвітка вибраного пункту). У `panel` перемикач — перший рядок картки секції (лінія під ним), не окремий блок.
 * До п’яти пунктів — сегменти, більше — Select. Розкладки: `panel` (на всю ширину, клітинки після лінії) і `page` (по підписах, по центру).
 * @keywords tabs, view switch, segmented, select, перемикач
 */
export function ViewSwitch({ options, value, onChange, marked, layout, sticky, label, children }: ViewSwitchProps) {
  const page = layout === 'page';
  const control = createElement(Segmented, { value, options, marked, width: page ? undefined : 'fill', onChange });
  if (page) {
    const sticks = sticky ? 'true' : undefined;
    const head = label
      ? createElement('div', { className: 'u-page-tabs u-filter-row', 'data-sticky': sticks }, createElement('span', { className: 'u-filter-label' }, label), control)
      : createElement('div', { className: 'u-page-tabs', 'data-sticky': sticks }, control);
    // Ключ на пункті: вміст заходить анімацією ліби (`data-stagger`); `contents` лишає сітку сторінки.
    return createElement(
      'div',
      { style: { display: 'contents' } },
      head,
      createElement('div', { key: value, 'data-stagger': '', style: { display: 'contents' } }, children(value)),
    );
  }
  // `panel`: перемикач — перший рядок картки (з лінією під ним), під ним вміст активного пункту.
  // Усі пункти лежать в одній клітинці сітки (висота — найбільша), видно активний.
  return createElement(
    'div',
    { className: 'u-tabs-node' },
    createElement(
      'div',
      { className: 'u-panel u-tabs-node-card' },
      createElement('div', { className: 'u-tabs-node-head', style: { position: sticky ? 'sticky' : undefined } }, control),
      createElement(
        'div',
        { className: 'u-tabs-node-body' },
        options.map((option) => {
          const active = option.value === value;
          return createElement(
            'div',
            { key: option.value, className: 'u-tabs-node-panel', 'data-active': active ? 'true' : undefined, inert: !active, 'aria-hidden': !active },
            Children.toArray(children(option.value)).map((child, index) => createElement('div', { key: index, className: 'u-tabs-node-cell' }, child)),
          );
        }),
      ),
    ),
  );
}
