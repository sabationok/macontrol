import assert from 'node:assert/strict';
import { test } from 'node:test';
import { memoryTopLive } from '../src/memory/helpers/memory-top';
import { memoryAppBadge } from '../src/memory/helpers/memory-view';
import type { MemoryView } from '../src/memory/types/memory-view.types';
import type { MemoryApp } from '../src/memory/types/memory-sample.types';

const MB = 1024 ** 2;
const GB = 1024 ** 3;
const app = (key: string, bytes: number, path: string | null, cpu: number | null = null): MemoryApp => ({ key, title: key, bytes, processes: 1, bundlePath: null, path, self: false, cpu, groups: [] });
const close = { waitSeconds: 5, force: false };

test('lists: memory top honours the minimum, apps list too, CPU top sorts by CPU; path is subtitle; system row', () => {
  const top = [app('big', 2 * GB, '/Applications/Big.app', 5), app('small', 100 * MB, '/opt/a', 90), app('tiny', 50 * MB, null)];
  const live = memoryTopLive(top, () => ({}), close, { count: null, minBytes: GB }, { wiredBytes: 2 * GB, compressedBytes: GB });
  for (const [scope, prefix] of [['web', 'memory-top'], ['mac', 'memory-app']] as const) {
    const memory = live.byMemory[scope];
    assert.deepEqual(memory.map((item) => item.id), [`${prefix}-big`]);
    assert.equal(memory[0].subtitle, '/Applications/Big.app');
    assert.deepEqual(live.all[scope].map((item) => item.id), [`${prefix}-big`]);
    assert.deepEqual(live.byCpu[scope].map((item) => item.id), [`${prefix}-small`, `${prefix}-big`, `${prefix}-tiny`]);
    assert.equal(live.byCpu[scope][0].tags?.at(-1)?.label, '90%');
    assert.equal(live.byCpu[scope][2].tags?.at(-1)?.label, '—');
    const [system] = live.system[scope];
    assert.equal(system.id, `${prefix}-system`);
    assert.equal(system.open, 'memory.system');
    assert.equal(system.status?.label, formatted(3 * GB));
    assert.equal(live.allRow[scope][0].open, 'memory.apps');
    assert.equal(live.allRow[scope][0].subtitle, '3 програми');
  }
  assert.deepEqual(live.byMemory.web[0].data, { bytes: 2 * GB, cpu: 5, processes: 1, uptime: 0 });
});

test('trend is a tag, comment is the process count only', () => {
  const view = { trends: { a: 'up', b: 'flat' } } as unknown as MemoryView;
  const many = { ...app('a', GB, null), processes: 38 };
  assert.deepEqual(memoryAppBadge(view, many).tags, [{ label: 'росте', tone: 'orange' }]);
  assert.equal(memoryAppBadge(view, many).comment, '38 процесів');
  assert.deepEqual(memoryAppBadge(view, app('b', GB, null)).tags, [{ label: 'стабільно', tone: 'gray' }]);
  assert.equal(memoryAppBadge(view, app('b', GB, null)).comment, undefined);
});

test('no system row when wired or compressed is unknown; count cuts the top lists', () => {
  const live = memoryTopLive([app('a', GB, null), app('b', GB / 2, null)], () => ({}), close, { count: 1, minBytes: 0 }, { wiredBytes: GB });
  assert.deepEqual(live.byMemory.web.map((item) => item.id), ['memory-top-a']);
  assert.deepEqual(live.all.web.length, 2);
  assert.deepEqual(live.system.web, []);
});

function formatted(bytes: number): string {
  return `${(Math.round((bytes / GB) * 10) / 10).toLocaleString('uk-UA', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ГБ`;
}
