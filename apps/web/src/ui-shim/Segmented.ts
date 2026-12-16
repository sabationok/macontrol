import { ButtonGroup, Select } from '@sabationok/umbra-ui';
import { createElement } from 'react';
import { contentOverflows, useFitSwitch } from './use-fit-switch.ts';

interface SegmentedProps {
  value: string;
  options: { value: string; label: string }[];
  marked?: string;
  width?: 'fill';
  onChange: (value: string) => void;
}

/** Скільки пунктів вміщає перемикач кнопками; більше — список. */
export const SWITCH_MAX = 5;

/** Кнопки чи список: список, коли пунктів забагато або кнопки не вміщаються (`asSelect`). */
export function switchElement({ value, options, onChange, marked, width }: SegmentedProps, asSelect = false) {
  if (asSelect || options.length > SWITCH_MAX) {
    const current = options.find((option) => option.value === value) ?? options[0]!;
    return createElement(Select, { label: current.label, value: current.value, options, onChange });
  }
  return createElement(ButtonGroup, { value, options, onChange, marked, width });
}

/** @ui Segmented
 * @spec До п’яти значень — кнопки. Довший список, чи кнопки, що не вміщаються у ширину, показує поточний вибір у Select.
 * @keywords segmented, tabs, select, перемикач
 */
export function Segmented(props: SegmentedProps) {
  const key = props.options.map((option) => option.label).join('|');
  const { ref, asSelect } = useFitSwitch<HTMLDivElement>(contentOverflows, key);
  return createElement('div', { className: 'u-switch-fit', ref }, switchElement(props, asSelect));
}

/** Заголовок перемикача лишається на тому самому місці і для довгого списку. */
export function TabsHeader({ page, sticky, label, ...props }: SegmentedProps & { page?: boolean; sticky?: boolean; label?: string }) {
  const control = createElement(Segmented, { ...props, width: page ? undefined : 'fill' });
  // З підписом плашка сторінки — рядок фільтра: підпис зліва, вкладки справа.
  if (page && label) {
    return createElement(
      'div',
      { className: 'u-page-tabs u-filter-row', 'data-sticky': sticky ? 'true' : undefined },
      createElement('span', { className: 'u-filter-label' }, label),
      control,
    );
  }
  return page
    ? createElement('div', { className: 'u-page-tabs', 'data-sticky': sticky ? 'true' : undefined }, control)
    : createElement('div', { className: 'u-tabs-node-head', style: { position: sticky ? 'sticky' : undefined } }, control);
}
