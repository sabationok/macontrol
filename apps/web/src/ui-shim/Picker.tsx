// TODO(cleanup): move to umbra-ui (Picker) with the next lib batch, then import it from '@sabationok/umbra-ui' and delete this file.
'use client';
import { Settings } from 'lucide-react';
import type { UiMenuItem, UiPickerGroup, UiPickerOption } from '@macontrol/contracts';
import { Badge, IconButton, Select } from '@sabationok/umbra-ui';
import { useState, type ReactNode } from 'react';
import { Segmented } from './Segmented';

/**
 * Two-level picker: groups as a short segmented control, the options of the chosen group as a select, then the chosen
 * option's detail (status pill, one info line, the gear from `actions`) and a hint. Both switches are view state
 * only: nothing is sent, `selected` is where it starts. One group hides the segmented control, one option hides the
 * select. With no groups only the hint shows.
 */
export function Picker({ label, selected, groups, hint, actions, onAction, busy }: {
  label?: string;
  selected: { group: string; option: string };
  groups: UiPickerGroup[];
  hint?: string;
  /** Gears by `<group>.<option>`; an option without an entry has none. */
  actions?: Record<string, UiMenuItem>;
  /** Runs an option's own action (the gear). */
  onAction: (action: UiMenuItem) => void;
  busy?: boolean;
}) {
  const [group, setGroup] = useState(selected.group);
  const [option, setOption] = useState(selected.option);
  const current = groups.find((item) => item.value === group) ?? groups[0];
  const chosen: UiPickerOption | undefined = current?.options.find((item) => item.value === option) ?? current?.options[0];
  const pickGroup = (next: string) => {
    setGroup(next);
    setOption(groups.find((item) => item.value === next)?.options[0]?.value ?? '');
  };
  const gear = current && chosen ? actions?.[`${current.value}.${chosen.value}`] : undefined;
  let detail: ReactNode = null;
  if (chosen) {
    detail = (
      <div className="u-picker-detail">
        {chosen.status ? <Badge label={chosen.status.label} tone={chosen.status.tone} /> : null}
        {chosen.info ? <span className="u-picker-info">{chosen.info}</span> : null}
        {gear ? <IconButton icon={Settings} label={gear.label} disabled={busy} onClick={() => onAction(gear)} /> : null}
      </div>
    );
  }
  return (
    <div className="u-picker">
      {groups.length ? (
        <>
          {label ? <span className="u-picker-label">{label}</span> : null}
          {groups.length > 1 ? <Segmented width="fill" value={current?.value ?? ''} options={groups.map(({ value, label: text }) => ({ value, label: text }))} onChange={pickGroup} /> : null}
          {current && current.options.length > 1 ? <Select label={current.label} value={chosen?.value ?? ''} options={current.options.map(({ value, label: text }) => ({ value, label: text }))} onChange={setOption} /> : null}
          {detail}
        </>
      ) : null}
      {hint ? <p className="u-picker-hint">{hint}</p> : null}
    </div>
  );
}
