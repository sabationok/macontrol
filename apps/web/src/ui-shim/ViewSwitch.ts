// TEMP umbra shim — target: Umbra ViewSwitch, upstream in the next lib batch
import { Fragment, createElement, type ReactNode } from 'react';
import { Segmented } from './Segmented.ts';

interface ViewSwitchProps {
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  /** Пункт із крапкою-міткою. */
  marked?: string;
  /** `panel`: перемикач на всю ширину — перший рядок картки секції (доріжка сегментів із підсвіткою вибраного), вміст активного пункту — рядками тієї самої картки. `page`: перемикач по підписах, по центру. */
  layout: 'panel' | 'page';
  /** Лише `page`. */
  sticky?: boolean;
  /** Підпис зліва від перемикача (лише `page`): рядок фільтра. */
  label?: string;
  /** Вміст пункту: у `panel` — рядки картки секції. */
  children: (id: string) => ReactNode;
}

/**
 * @ui ViewSwitch
 * @spec Перемикач режимів сторінки і вміст активного пункту під ним, із доріжкою сегментів. У `panel` вкладки — рядки картки секції: перший рядок — перемикач, далі рядки активного пункту; власної картки і тла в перемикача немає.
 * До п’яти пунктів — сегменти, більше — Select. Розкладки: `panel` (на всю ширину, рядки картки секції) і `page` (по підписах, по центру).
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
  // `panel`: без власної картки. Перемикач — перший рядок картки секції (відступи рядка; лінію під ним дає `.u-panel > * + *`),
  // далі діти активного пункту як звичайні рядки тієї ж картки. Фрагмент: рядки лишаються прямими дітьми `.u-panel`.
  return createElement(
    Fragment,
    null,
    createElement('div', { key: 'head', className: 'u-tabs-node-head' }, control),
    createElement(Fragment, { key: value }, children(value)),
  );
}
