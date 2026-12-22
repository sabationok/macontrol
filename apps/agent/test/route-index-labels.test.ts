import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NEVER } from 'rxjs';
import type { ModuleRef } from '@nestjs/core';
import type { StatePatch, StatTimeline, UiPageInfo, UiScope, UiShell } from '@macontrol/contracts';
import { diffState } from '../src/app-state/helpers/diff-state';
import { AppStateService } from '../src/app-state/services/app-state.service';
import { DOCK_PAGE_ID } from '../src/modules/constants/dock-page';
import { GroupsSettingsService } from '../src/groups/groups-settings.service';
import { GroupsMacModule } from '../src/groups/groups.mac-module';
import { PermissionsView } from '../src/mac-permissions/permissions.view';
import { GuardView } from '../src/guard/guard.view';
import { MediaView } from '../src/modules/media/media.view';
import { MacView } from '../src/modules/mac/mac.view';
import { ProximityView } from '../src/proximity/proximity.view';
import { ProximityService } from '../src/proximity/services/proximity';
import { SecurityView } from '../src/security/security.view';
import { TailscaleView } from '../src/tailscale/tailscale.view';
import { TailscaleService } from '../src/tailscale/services/tailscale';
import { sortByManifestsOrder } from '../src/modules/constants/module-order';
import { AwakeService } from '../src/modules/awake/awake.service';
import { AwakeView } from '../src/modules/awake/awake.view';
import { HAND_LISTED_MODULES } from '../src/modules/hand-listed-modules';
import { declaredModules } from './support/declared-fixtures';
import { SleepView } from '../src/modules/sleep/sleep.view';
import { RelayView } from '../src/relay/relay.view';
import { TrafficView } from '../src/traffic/traffic.view';
import { TrafficService } from '../src/traffic/services/traffic.service';
import { KeepersView } from '../src/modules/keepers/keepers.view';
import { KeepersService } from '../src/modules/keepers/keepers.service';
import { MemoryView } from '../src/memory/memory.view';
import { MemoryService } from '../src/memory/services/memory';
import { BotMacModule } from '../src/modules/bot/bot.mac-module';
import { LiveChartsService } from '../src/modules/live-charts.service';
import { ModulesService } from '../src/modules/modules.service';
import { MODULE_MANIFESTS, type ModuleManifest } from '../src/modules/types/module-manifest';
import type { StatsService } from '../src/stats';
import { TELEGRAM_GROUPS_MANIFEST } from '../src/telegram/groups/constants/telegram-groups-manifest';
import { TelegramMacModule } from '../src/telegram/telegram.mac-module';
import { DEVICE_PAGE } from '../src/web-ui/constants/device-page';
import { WebUiMacModule } from '../src/web-ui/web-ui.mac-module';

type StubArguments<Args extends unknown[]> = { [K in keyof Args]?: Partial<Args[K]> };

function stub<T extends abstract new (...args: never[]) => unknown>(
  Provider: T,
  ...args: StubArguments<ConstructorParameters<T>>
): InstanceType<T> {
  const Constructor = Provider as unknown as new (...values: typeof args) => InstanceType<T>;
  return new Constructor(...args);
}

function routeRegistry() {
  const emptyList = () => [];
  const config = { standalone: true, webhooxy: true };
  const connections = { types: emptyList };
  const webStore = { state: { status: 'off' as const, site: '', prefix: '', error: null, needsOwner: false } };
  const router = { namespaces: emptyList };
  const botCharts = { total: emptyList, errors: emptyList, bySource: emptyList, byProxy: emptyList, legacy: emptyList, topModules: emptyList };
  const stats: Pick<StatsService, 'timeline'> = {
    timeline: ({ namespace, granularity, from, to }): StatTimeline => ({
      namespace,
      granularity,
      from: from.toISOString(),
      to: to.toISOString(),
      values: [],
      statuses: [],
      totals: {},
      truncated: false,
      points: [],
    }),
  };
  let registry: ModulesService;
  const moduleRef = {
    get: ((token: unknown) => token === MODULE_MANIFESTS ? registry.list() : registry) as ModuleRef['get'],
  };

  const proximity = Object.assign(stub(ProximityService), { deviceOptions: emptyList });
  const tailscale = stub(TailscaleService, config);

  // Run the real page builders with empty stores. No application lifecycle hooks or external services.
  const fixtures = new Map<Function, ModuleManifest>([
    [BotMacModule, stub(BotMacModule, config, router, undefined, botCharts, { list: emptyList, proxies: emptyList })],
    [GroupsMacModule, stub(
      GroupsMacModule,
      { boundGroup: () => null, manifests: () => [TELEGRAM_GROUPS_MANIFEST], supports: () => true },
      undefined,
      stub(GroupsSettingsService, undefined, moduleRef),
      stats,
      { sources: emptyList },
    )],
    [TelegramMacModule, stub(TelegramMacModule, { get: () => ({ list: emptyList }) }, botCharts, undefined, { settings: emptyList, sources: emptyList }, stats, { list: emptyList }, { configuredOwnerId: null })],
    [WebUiMacModule, stub(
      WebUiMacModule,
      config,
      { isSet: false },
      { active: emptyList },
      { devices: emptyList, pendingRequests: emptyList },
      { keys: [], timesOf: () => ({ setAt: null, changedAt: null }), get: () => null },
      undefined,
      webStore,
      { list: emptyList },
      undefined,
      undefined,
      connections,
      undefined,
      { passwordMinLength: () => 4 },
    )],
  ]);
  const declared = declaredModules(
    stub(AwakeView, { chartPoints: emptyList }, undefined),
    stub(AwakeService, { changed$: NEVER, findMany: emptyList }, { changed$: NEVER, findMany: emptyList }, undefined),
    new GuardView(),
    new MediaView(),
    new MacView(),
    stub(SecurityView, { resolve: () => ({ value: 'allow', from: 'root' }), ownCount: () => 0, own: () => null }, { level: () => ({ value: 'low' }), defaultLevel: () => ({ label: 'Низький' }) }, connections),
    stub(ProximityView, proximity),
    proximity,
    stub(TailscaleView, tailscale),
    tailscale,
    stub(PermissionsView, config, undefined, moduleRef),
    stub(SleepView, { findMany: emptyList }),
    stub(RelayView, config, undefined, botCharts, { findActive: () => null }, { eventPoints: emptyList }),
    stub(TrafficView, { points: emptyList, changed$: NEVER }, { list: emptyList, changed$: NEVER }, { list: emptyList, currentChanged$: NEVER }, { get: () => undefined }),
    stub(TrafficService),
    stub(KeepersView, { changed$: NEVER }),
    stub(KeepersService),
    stub(MemoryView, { changed$: { asObservable: () => NEVER } }),
    stub(MemoryService),
  );
  const modules = sortByManifestsOrder([...declared, ...HAND_LISTED_MODULES.map((Provider) => fixtures.get(Provider) ?? new (Provider as new () => ModuleManifest)())]);
  registry = stub(ModulesService, modules, config, undefined, undefined, { get: () => undefined }, undefined, undefined, new LiveChartsService(), undefined, {
    ensure: () => {},
    sort: (items) => items,
  });
  return registry;
}

function stems(label: string): string[] {
  return (label.toLowerCase().match(/\p{L}{4,}/gu) ?? []).map((word) => Array.from(word).slice(0, 4).join(''));
}

function tabParents(shell: UiShell): Map<string, UiPageInfo> {
  const parents = new Map<string, UiPageInfo>();
  for (const module of shell.modules) {
    for (const group of ['modules', 'debug']) {
      const [first, ...tabs] = shell.pages.filter((page) => page.module === module.id && page.group === group && !page.detail && !page.window);
      for (const tab of tabs) parents.set(tab.id, first);
      if (group === 'modules' && first && module.parent) {
        const parent = shell.pages.find((page) => page.module === module.parent && page.group === group && !page.detail && !page.window);
        if (parent) parents.set(first.id, parent);
      }
    }
  }
  for (const page of shell.pages) {
    if (!page.parent || page.detail || page.window) continue;
    const parent = shell.pages.find((candidate) => candidate.id === page.parent);
    if (parent) parents.set(page.id, parent);
  }
  return parents;
}

test('route index labels do not repeat their parent or level title', async () => {
  const registry = routeRegistry();
  const scopes: UiScope[] = ['all', 'local', 'mac', 'web'];
  const violations = await Promise.all(scopes.map(async (scope) => labelViolations(await registry.buildShell(scope))));
  const problems = [...new Set(violations.flat())];
  assert.ok(problems.length === 0, problems.join('\n'));
});

function labelViolations(shell: UiShell): string[] {
  const parents = tabParents(shell);
  const pages = new Map(shell.pages.map((page) => [page.id, page]));
  const problems: string[] = [];
  for (const page of shell.pages) {
    const parent = page.parent ? pages.get(page.parent) : parents.get(page.id);
    if (parent) {
      const parentStems = stems(parent.title);
      // The detail breadcrumb names the record type until its device name is available.
      const label = page.title;
      if (!(page.id === DEVICE_PAGE && label === 'Пристрій' && parent.title === 'Пристрої') && stems(label).some((stem) => parentStems.includes(stem))) {
        problems.push(`${page.id}: title «${label}» repeats ${parent.id} «${parent.title}»`);
      }
    }
  }
  return problems;
}

test('Telegram route index groups the Bot and Manager tabs', async () => {
  const shell = await routeRegistry().buildShell('web');
  assert.deepEqual(shell.modules.filter((module) => module.parent === 'telegram').map(({ title }) => title), ['Бот', 'Менеджер']);
  assert.ok(!shell.modules.some((module) => module.id === 'groups'));
  for (const [section, ids] of [
    ['bot', ['overview', 'chats', 'commands', 'notifications', 'stats', 'settings']],
    ['manager', ['overview', 'groups', 'topics', 'notifications', 'stats']],
  ] as const) {
    const module = `telegram.${section}`;
    assert.deepEqual(shell.pages.filter((page) => page.module === module).map(({ id }) => id), ids.map((id) => `${module}.${id}`));
  }
});


test('scoped page layouts do not inject scope notices', async () => {
  const registry = routeRegistry();
  for (const audience of ['local', 'mac'] as const) {
    const { shell, pages } = await registry.buildAll(audience);
    const scoped = new Set(shell.pages.filter(({ scope }) => scope === 'local' || scope === 'mac').map(({ id }) => id));
    assert.ok(scoped.size > 0);
    for (const layout of pages.filter(({ id }) => scoped.has(id))) {
      assert.ok(!Object.hasOwn(layout.nodes, `${layout.id}.scope-note`), layout.id);
    }
  }
});

test('server banners follow page visibility in full state and patches', async () => {
  const registry = routeRegistry();
  const state = stub(
    AppStateService,
    { state: null },
    { pageBanners: () => registry.pageBanners(), moduleBranches: () => ({}) },
    undefined,
    {
      grants: () => ({
        system: {
          location: { state: 'notDetermined', via: 'privacy' },
          bluetooth: { state: 'notDetermined', via: 'privacy' },
          sleepControl: { state: 'missing', via: 'sudoers' },
          thermalRead: { state: 'missing', via: 'sudoers' },
        },
        modules: {},
      }),
    },
    { state: () => ({ pid: 1, node: '', stage: 'dev', startedAt: '', usage: { cpu: 0, rss: 0, heapUsed: 0, load: 0 }, ports: { http: 1, https: 2, tailnet: 3 } }) },
    undefined,
    { state: () => ({ dismissed: {} }) },
  );
  const before = state.full('local').state.server.banners;
  assert.deepEqual(before, []);
  const mac = await registry.buildShell('mac');
  const source = registry.pageBanners();
  assert.ok(source.some(({ scope }) => scope === 'local'));
  assert.ok(source.some(({ scope }) => scope === 'mac'));
  assert.ok(!source.some(({ page }) => page === DOCK_PAGE_ID));
  assert.deepEqual(source.map(({ page }) => page), mac.pages.filter(({ scope }) => scope === 'local' || scope === 'mac').map(({ id }) => id));
  const patches: StatePatch[] = [];
  state.patches$.subscribe((next) => patches.push(next));
  state.refresh();
  assert.equal(patches.length, 1);
  const [patch] = patches;
  for (const scope of ['all', 'local', 'mac', 'web'] as const) {
    const shell = await registry.buildShell(scope);
    const eligible = scope === 'mac' ? [] : shell.pages.filter(({ scope }) => scope === 'local' || scope === 'mac');
    const banners = state.full(scope).state.server.banners;
    assert.deepEqual(banners.map(({ page }) => page), eligible.map(({ id }) => id));
    assert.ok(banners.every((item) => !Object.hasOwn(item, 'scope')));
    assert.deepEqual(state.patchFor(patch, scope).ops, [{ path: 'server.banners', value: banners }]);
  }
  assert.deepEqual(diffState(source, source.slice(1), 'server.banners'), [{ path: 'server.banners', value: source.slice(1) }]);
});

test('Awake and Sleeper session pages carry the «Додати» row and a time plan field', async () => {
  const { pages } = await routeRegistry().buildAll('web');
  for (const module of ['awake', 'sleep']) {
    const page = pages.find(({ id }) => id === (module === 'sleep' ? 'sleep.timer' : module));
    assert.ok(page, `${module}: page`);
    const row = (id: string) => page.nodes[`${page.id}.${id}`];
    assert.equal(Object.hasOwn(page.nodes, `${page.id}.add.chips`), false, `${module}: no sibling chips node`);
    assert.equal(row('until'), undefined);
    const add = row('add').node;
    assert.equal(add.type === 'row' && add.control?.type, 'choice', `${module}: «Додати» is a choice control`);
    const planTime = page.nodes[`${page.id}.plan.draft.until`];
    assert.equal(planTime?.parentId, `${page.id}.plan.until`, `${module}: plan time field sits in the «Час» tab`);
    const input = planTime.node;
    assert.ok(input.type === 'input');
    assert.deepEqual([input.kind, input.module, input.key, input.confirmLabel], ['time', module, 'draft.until', 'Зберегти']);
  }
});
