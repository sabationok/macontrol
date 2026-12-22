import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { UiChart, UiNode } from '@macontrol/contracts';
import { LiveChartsService } from '../src/modules/live-charts.service';
import type { ModuleContext } from '../src/modules/types/module-manifest';
import { buildTrafficPage } from '../src/traffic/pages/traffic-page';
import type { TrafficService } from '../src/traffic/services/traffic.service';

function findChart(nodes: UiNode[]): UiChart | undefined {
  for (const node of nodes) {
    if (node.type === 'chart') return node;
    if (node.type === 'section') {
      const inner = findChart(node.children);
      if (inner) return inner;
    }
  }
  return undefined;
}

test('traffic overview chart is mirrored: «Віддано» goes below, and the live chart node keeps the field', () => {
  const live = new LiveChartsService();
  const ctx = {
    settingNode: (id: string) => ({ id, type: 'text', text: id }),
    liveChart: (spec: Parameters<LiveChartsService['register']>[1]) => live.register('traffic', spec),
  } as unknown as ModuleContext;
  const page = buildTrafficPage(ctx, {} as TrafficService);
  const chart = findChart(page.children);
  assert.ok(chart, 'overview page has a chart');
  assert.deepEqual(chart.mirror, { below: ['Віддано'] });
  assert.equal(chart.average, undefined);
});
