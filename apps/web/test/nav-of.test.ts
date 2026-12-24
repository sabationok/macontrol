import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { UiModuleInfo, UiPageInfo } from '@macontrol/contracts';
import { labelOf, navOf, titleModeOf } from '../src/shell/nav/nav-of.ts';

const icon = { symbol: 'circle' };
const page = (id: string, module: string, extra: Partial<UiPageInfo> = {}): UiPageInfo => ({ id, module, title: `t:${id}`, icon, group: 'modules', ...extra }) as UiPageInfo;
const mod = (id: string, extra: Partial<UiModuleInfo> = {}): UiModuleInfo => ({ id, title: `m:${id}`, icon, permissions: [], ...extra }) as UiModuleInfo;

const modules = [mod('awake'), mod('telegram'), mod('bot', { parent: 'telegram' }), mod('groups', { parent: 'telegram' }), mod('system')];
const pages: UiPageInfo[] = [
  page('awake.session', 'awake'),
  page('awake.settings', 'awake'),
  page('telegram', 'telegram'),
  page('telegram.bot.overview', 'bot', { parent: 'telegram' }),
  page('telegram.bot.chats', 'bot', { parent: 'telegram.bot.overview' }),
  page('telegram.bot.commands', 'bot', { parent: 'telegram.bot.overview' }),
  page('telegram.groups', 'groups', { parent: 'telegram' }),
  page('telegram.groups.list', 'groups', { parent: 'telegram.groups' }),
  page('telegram.groups.app', 'groups', { parent: 'telegram.groups.list', detail: true }),
  page('settings', 'system', { group: 'system' }),
  page('settings.look', 'system', { group: 'system', parent: 'settings' }),
  page('about', 'system', { group: 'system' }),
];
const ids = (list: UiPageInfo[]) => list.map((p) => p.id);

describe('navOf', () => {
  it('Telegram root: crumb Telegram, tabs Бот and Менеджер, none selected', () => {
    const nav = navOf(pages, modules, 'telegram');
    assert.deepEqual(ids(nav.crumbs), ['telegram']);
    assert.deepEqual(ids(nav.tabs), ['telegram.bot.overview', 'telegram.groups']);
    assert.equal(nav.selectedTab, undefined);
  });

  it('Telegram > Бот: tabs are the Bot children, none selected, Bot is not its own tab', () => {
    const nav = navOf(pages, modules, 'telegram.bot.overview');
    assert.deepEqual(ids(nav.crumbs), ['telegram', 'telegram.bot.overview']);
    assert.deepEqual(ids(nav.tabs), ['telegram.bot.chats', 'telegram.bot.commands']);
    assert.equal(nav.selectedTab, undefined);
  });

  it('Telegram > Бот > Команди: Команди selected, crumbs Telegram > Бот', () => {
    const nav = navOf(pages, modules, 'telegram.bot.commands');
    assert.deepEqual(ids(nav.crumbs), ['telegram', 'telegram.bot.overview']);
    assert.deepEqual(ids(nav.tabs), ['telegram.bot.chats', 'telegram.bot.commands']);
    assert.equal(nav.selectedTab, 'telegram.bot.commands');
  });

  it('Менеджер > Групи', () => {
    const nav = navOf(pages, modules, 'telegram.groups.list');
    assert.deepEqual(ids(nav.crumbs), ['telegram', 'telegram.groups']);
    assert.deepEqual(ids(nav.tabs), ['telegram.groups.list']);
    assert.equal(nav.selectedTab, 'telegram.groups.list');
  });

  it('a module page without parent is a child of the first page of its module', () => {
    const nav = navOf(pages, modules, 'awake.settings');
    assert.deepEqual(ids(nav.crumbs), ['awake.session']);
    assert.deepEqual(ids(nav.tabs), ['awake.settings']);
    assert.equal(nav.selectedTab, 'awake.settings');
  });

  it('a system page with a child: crumb and tab are the child, not the page', () => {
    const own = navOf(pages, modules, 'settings');
    assert.deepEqual(ids(own.crumbs), ['settings']);
    assert.deepEqual(ids(own.tabs), ['settings.look']);
    assert.equal(own.selectedTab, undefined);
    const child = navOf(pages, modules, 'settings.look');
    assert.deepEqual(ids(child.crumbs), ['settings']);
    assert.equal(child.selectedTab, 'settings.look');
  });

  it('a top item without children has one crumb and no tabs', () => {
    const nav = navOf(pages, modules, 'about');
    assert.deepEqual(ids(nav.crumbs), ['about']);
    assert.deepEqual(nav.tabs, []);
  });

  it('a detail page: crumbs through parents including itself, no tabs, not in the menu', () => {
    const nav = navOf(pages, modules, 'telegram.groups.app');
    assert.deepEqual(ids(nav.crumbs), ['telegram', 'telegram.groups', 'telegram.groups.list', 'telegram.groups.app']);
    assert.deepEqual(nav.tabs, []);
    assert.equal(nav.selectedTab, undefined);
    assert.ok(!JSON.stringify(nav.sidebar).includes('telegram.groups.app'));
  });

  it('a cycle in parent does not hang', () => {
    const loop = [page('a', 'x', { parent: 'b', group: 'system' }), page('b', 'x', { parent: 'a', group: 'system' })];
    const nav = navOf(loop, [], 'a');
    assert.ok(nav.crumbs.length <= 2);
  });

  it('an unknown page gives no crumbs and no tabs', () => {
    const nav = navOf(pages, modules, 'nope');
    assert.deepEqual([nav.crumbs, nav.tabs], [[], []]);
  });

  it('no page is ever a tab beside its own children, on any page', () => {
    for (const p of pages) {
      const nav = navOf(pages, modules, p.id);
      const owner = nav.crumbs.at(-1);
      if (nav.tabs.length) assert.ok(!nav.tabs.some((t) => t.id === owner?.id), p.id);
    }
  });
});

describe('titleModeOf', () => {
  it('big title only on a top item own page; nested owner, tab and detail get crumbs', () => {
    const mode = (id: string) => titleModeOf(navOf(pages, modules, id), pages.find((p) => p.id === id)?.detail);
    assert.equal(mode('telegram'), true);
    assert.equal(mode('telegram.bot.overview'), false);
    assert.equal(mode('telegram.bot.commands'), false);
    assert.equal(mode('telegram.groups.app'), false);
  });
});

describe('sidebar', () => {
  it('top items and one level of children, nothing deeper', () => {
    const [modulesSection, system] = navOf(pages, modules, 'telegram').sidebar;
    assert.deepEqual(modulesSection.nodes.map((n) => n.page.id), ['awake.session', 'telegram']);
    const telegram = modulesSection.nodes[1];
    assert.deepEqual(ids(telegram.children), ['telegram.bot.overview', 'telegram.groups']);
    assert.deepEqual(system.nodes.map((n) => [n.page.id, ids(n.children)]), [['settings', []], ['about', []]]);
  });

  it('children only under the top item that holds the open page; the others are one line', () => {
    const inSettings = navOf(pages, modules, 'settings.look').sidebar[1];
    assert.deepEqual(inSettings.nodes.map((n) => [n.page.id, ids(n.children)]), [['settings', ['settings.look']], ['about', []]]);
    const inBot = navOf(pages, modules, 'telegram.bot.chats').sidebar[0];
    assert.deepEqual(inBot.nodes.map((n) => [n.page.id, ids(n.children).length]), [['awake.session', 0], ['telegram', 2]]);
    const onHome = navOf(pages, modules, undefined).sidebar[0];
    assert.ok(onHome.nodes.every((n) => n.children.length === 0));
  });
});

describe('labelOf', () => {
  it('first page of a module takes the module title, others their own', () => {
    const label = labelOf(pages, modules);
    const by = (id: string) => pages.find((p) => p.id === id)!;
    assert.equal(label(by('awake.session')), 'm:awake');
    assert.equal(label(by('awake.settings')), 't:awake.settings');
    assert.equal(label(by('telegram.bot.overview')), 'm:bot');
    assert.equal(label(by('telegram.bot.commands')), 't:telegram.bot.commands');
    assert.equal(label(by('settings')), 't:settings');
  });
});
