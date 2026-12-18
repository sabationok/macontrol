import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { UiButton, UiProgress } from '../src/ui.ts';

test('UiOpenButton і UiProgress.expand: форма контракту', () => {
  const open: UiButton = { id: 'details', label: 'Деталі', variant: 'plain', open: 'memory.resource.cpu' };
  assert.equal('open' in open && open.open, 'memory.resource.cpu');
  const row: UiProgress = {
    id: 'cpu',
    type: 'progress',
    label: 'Процесор',
    value: 0,
    max: 100,
    expand: { children: [{ id: 'cpu.details', type: 'buttons', buttons: [open] }] },
  };
  assert.equal(row.expand?.children.length, 1);
});
