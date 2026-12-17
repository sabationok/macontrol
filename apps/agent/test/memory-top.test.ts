import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { UiItemEntry } from '@macontrol/contracts';
import { memoryTopLive } from '../src/memory/helpers/memory-top';
import { memoryAppBadge } from '../src/memory/helpers/memory-view';
import type { MemoryView } from '../src/memory/types/memory-view.types';
import type { MemoryApp } from '../src/memory/types/memory-sample.types';

const MB = 1024 ** 2;
const GB = 1024 ** 3;
const app = (key: string, bytes: number, path: string | null): MemoryApp => ({ key, title: key, bytes, processes: 1, bundlePath: null, path, self: false, groups: [] });
const close = { waitSeconds: 5, force: false };

test('closing rows: rest = sum of the apps the filter hid, system = wired + compressed; path is subtitle', () => {
  const top = [app('big', 2 * GB, '/Applications/Big.app'), app('small', 100 * MB, '/opt/a'), app('tiny', 50 * MB, null)];
  const live = memoryTopLive(top, () => ({}), close, { count: null, minBytes: GB }, { wiredBytes: 2 * GB, compressedBytes: GB });
  const totals = live.totals as Record<'web' | 'mac', UiItemEntry[]>;
  for (const [scope, prefix] of [['web', 'memory-top'], ['mac', 'memory-app']] as const) {
    const list = live[scope] as UiItemEntry[];
    assert.deepEqual(list.map((item) => item.id), [`${prefix}-big`]);
    assert.equal(list[0].subtitle, '/Applications/Big.app');
    const [rest, system] = totals[scope];
    assert.deepEqual([rest.id, system.id], [`${prefix}-rest`, `${prefix}-system`]);
    assert.equal(rest.title, 'Решта · 2 програми');
    assert.equal(rest.status?.label, formatted(150 * MB));
    assert.equal(rest.open, 'memory.rest');
    assert.equal(system.open, 'memory.system');
    assert.deepEqual((live.rest as Record<'web' | 'mac', UiItemEntry[]>)[scope].map((item) => item.id), [`${prefix}-small`, `${prefix}-tiny`]);
    assert.equal(system.status?.label, formatted(3 * GB));
  }
  assert.equal('more' in live, false);
});

test('trend is a tag, comment is the process count only', () => {
  const view = { trends: { a: 'up', b: 'flat' } } as unknown as MemoryView;
  const many = { ...app('a', GB, null), processes: 38 };
  assert.deepEqual(memoryAppBadge(view, many).tags, [{ label: 'росте', tone: 'orange' }]);
  assert.equal(memoryAppBadge(view, many).comment, '38 процесів');
  assert.deepEqual(memoryAppBadge(view, app('b', GB, null)).tags, [{ label: 'стабільно', tone: 'gray' }]);
  assert.equal(memoryAppBadge(view, app('b', GB, null)).comment, undefined);
});

test('no rest row when nothing is hidden; no system row when wired or compressed is unknown', () => {
  const live = memoryTopLive([app('a', GB, null)], () => ({}), close, { count: null, minBytes: 0 }, { wiredBytes: GB });
  assert.deepEqual((live.web as UiItemEntry[]).map((item) => item.id), ['memory-top-a']);
  assert.deepEqual((live.totals as Record<'web', UiItemEntry[]>).web, []);
});

function formatted(bytes: number): string {
  return `${(Math.round((bytes / GB) * 10) / 10).toLocaleString('uk-UA', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ГБ`;
}
