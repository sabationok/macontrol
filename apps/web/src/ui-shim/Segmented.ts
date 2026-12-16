import type { UiTabs } from '@macontrol/contracts';
import { ButtonGroup, NavTabs, Select } from '@sabationok/umbra-ui';
import { createElement } from 'react';
import { contentOverflows, useFitSwitch } from './use-fit-switch.ts';

interface SegmentedProps {
  value: string;
  options: { value: string; label: string }[];
  look?: UiTabs['look'];
  marked?: string;
  width?: 'fill';
  onChange: (value: string) => void;
}

/** Скільки пунктів вміщає перемикач кнопками; більше — список. */
export const SWITCH_MAX = 5;

/** Кнопки чи список: список, коли пунктів забагато або кнопки не вміщаються (`asSelect`). */
export function switchElement({ value, options, onChange, marked, width, look }: SegmentedProps, asSelect = false) {
  if (asSelect || options.length > SWITCH_MAX) {
    const current = options.find((option) => option.value === value) ?? options[0]!;
    return createElement(Select, { label: current.label, value: current.value, options, onChange });
  }
  if (look === 'tabs') {
    const tabs = options.map(({ value: key, label: title }) => ({ key, title }));
    return createElement(NavTabs, { value, tabs, onChange });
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
export function TabsHeader({ page, sticky, ...props }: SegmentedProps & { page?: boolean; sticky?: boolean }) {
  const control = createElement(Segmented, { ...props, width: page ? undefined : 'fill' });
  return page
    ? createElement('div', { className: 'u-page-tabs', 'data-sticky': sticky ? 'true' : undefined }, control)
    : createElement('div', { className: props.look === 'tabs' ? 'u-tabs-node-head u-tabs-node-head--tabs' : 'u-tabs-node-head', style: { position: sticky ? 'sticky' : undefined } }, control);
}
