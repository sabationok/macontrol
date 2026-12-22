import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { UiNode, UiPage } from '@macontrol/contracts';
import { buildKeepersLayout } from '../src/modules/keepers/pages';
import { buildMacLayout } from '../src/modules/mac/pages';
import { buildMemoryLayout } from '../src/memory/pages';
import { buildProximityLayout } from '../src/proximity/pages';
import { buildTailscaleLayout } from '../src/tailscale/pages';
import type { ModulePagesContext } from '../src/modules/types/module-manifest';

const text: UiNode = { id: 'setting', type: 'text', text: 'Setting' };
const ctx = {
  settingNode: (id: string) => ({ ...text, id }),
  settingDefinition: (key: string) => ({ key, type: 'switch', label: key }),
  liveChart: (spec: { id: string }) => ({ id: spec.id, type: 'chart' }),
  liveSummary: (id: string) => `test.view.summary.${id}`,
} as unknown as ModulePagesContext;

/** Ids of the `tabs` nodes that sit under another `tabs` node (a tab row inside a tab). */
function nestedTabs(nodes: UiNode[], insideTabs: boolean, found: string[] = []): string[] {
  for (const node of nodes) {
    if (node.type === 'tabs') {
      if (insideTabs) found.push(node.id);
      for (const tab of node.tabs) nestedTabs(tab.children, true, found);
    } else if (node.type === 'section') {
      nestedTabs(node.children, insideTabs, found);
    } else if (node.type === 'drillList') {
      for (const item of node.items) nestedTabs(item.children, insideTabs, found);
    }
  }
  return found;
}

const layouts: Record<string, (ctx: ModulePagesContext) => UiPage[]> = {
  memory: buildMemoryLayout,
  proximity: buildProximityLayout,
  tailscale: buildTailscaleLayout,
  keepers: buildKeepersLayout,
  mac: buildMacLayout,
};

for (const [name, build] of Object.entries(layouts)) {
  test(`${name}: no tabs inside tabs on any page`, () => {
    for (const page of build(ctx)) {
      assert.deepEqual(nestedTabs(page.children, false), [], `page "${page.id}" has tabs inside a tab`);
    }
  });
}
