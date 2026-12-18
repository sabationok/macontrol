import assert from 'node:assert/strict';
import test from 'node:test';
import type { UiNode } from '@macontrol/contracts';
import { MEMORY_RESOURCE_KINDS, memoryResourceRoute } from '../src/memory/constants/memory';
import { buildMemoryResourcePage } from '../src/memory/pages/memory-resource-page';
import { buildMemoryPage } from '../src/memory/pages/memory-page';

const ctx = { settingNode: (key: string) => ({ id: key, type: 'row', label: key }) } as never;

function find(nodes: UiNode[], id: string): UiNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node;
    const nested = 'children' in node && Array.isArray(node.children) ? find(node.children as UiNode[], id) : undefined;
    if (nested) return nested;
  }
  return undefined;
}

test('overview: three accordion rows, no view tabs, no «Стиснуто»; each opens its resource page', () => {
  const page = buildMemoryPage(ctx);
  assert.equal(find(page.children, 'now.view'), undefined);
  assert.equal(find(page.children, 'compressed'), undefined);
  for (const kind of MEMORY_RESOURCE_KINDS) {
    const row = find(page.children, kind === 'memory' ? 'used' : kind);
    assert.equal(row?.type, 'progress');
    const expand = (row as { expand?: { children: UiNode[] } }).expand;
    const hasHint = kind === 'swap';
    assert.equal(expand?.children[hasHint ? 1 : 0].type, 'chart');
    const buttons = expand?.children[hasHint ? 2 : 1] as { buttons: Array<{ open?: string }> };
    assert.equal(buttons.buttons[0].open, memoryResourceRoute(kind));
  }
});

test('resource page: same row without accordion, a chart, memory adds «Стиснуто», cpu adds the top list', () => {
  for (const kind of MEMORY_RESOURCE_KINDS) {
    const page = buildMemoryResourcePage(kind, ctx);
    assert.equal(page.detail, true);
    assert.equal(find(page.children, `${kind}.stats`)?.type, 'chart');
    assert.equal((find(page.children, kind === 'memory' ? 'used' : kind) as { expand?: unknown }).expand, undefined);
    assert.equal(find(page.children, 'compressed') !== undefined, kind === 'memory');
    assert.equal(find(page.children, 'top.items') !== undefined, kind === 'cpu');
  }
});
