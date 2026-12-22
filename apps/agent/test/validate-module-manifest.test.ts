import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkData } from '../src/modules/helpers/manifest-checks/check-data';
import { checkSettings } from '../src/modules/helpers/manifest-checks/check-settings';
import { validateModuleManifest, validateModuleManifests } from '../src/modules/helpers/validate-module-manifest';
import type { ModuleManifest } from '../src/modules/types/module-manifest';

const manifest = (patch: Record<string, unknown> = {}): ModuleManifest =>
  ({ id: 'demo', title: 'Demo', settings: [], ...patch }) as unknown as ModuleManifest;

const validate = (module: ModuleManifest) => {
  validateModuleManifest(module);
  const fail = (reason: string): never => { throw new Error(`Маніфест модуля "${module.id}": ${reason}`); };
  checkSettings(module, fail);
  checkData(module, fail);
};

const rejects = (patch: Record<string, unknown>, reason: RegExp) =>
  assert.throws(() => validate(manifest(patch)), reason);

const sw = (key: string, extra: Record<string, unknown> = {}) => ({ type: 'switch', key, default: true, ...extra });
const select = (patch: Record<string, unknown> = {}) => ({
  type: 'select', key: 'mode', default: 'a', options: [{ value: 'a' }, { value: 'b' }], ...patch,
});
const proxy = (protocol: string, provider: string) => ({ protocol, provider });

test('a minimal manifest and a full valid one pass', () => {
  validate(manifest());
  validate(manifest({
    settings: [sw('on'), select()],
    messaging: {
      events: [{ id: 'ended', label: 'x', places: ['chat', 'topic'], defaults: { chat: true } }],
      commands: [{ name: 'start_it', label: 'x', places: ['chat'] }],
    },
    data: [{ name: 'history', scope: 'all' }],
    proxies: [proxy('http', 'webhooxy'), proxy('ws', 'webhooxy')],
  }));
});

test('settings rules', () => {
  rejects({ settings: [sw('on'), sw('on')] }, /Маніфест модуля "demo": ключ налаштування "on" задекларовано двічі/);
  rejects({ settings: [sw('')] }, /непорожнім/);
  rejects({ settings: [sw('demo.on')] }, /без префікса модуля/);
  rejects({ settings: [sw('on', { default: 'yes' })] }, /хибне значення за замовчуванням/);
  rejects({ settings: [select({ options: [{ value: 'a' }, { value: 'a' }] })] }, /повторюються/);
  rejects({ settings: [select({ dict: 'other.options.x' })] }, /довідник "other.options.x"/);
  validate(manifest({ settings: [select({ dict: 'demo.options.x' })] }));
});

test('messaging event rules', () => {
  const event = (patch: Record<string, unknown> = {}) => ({ id: 'e', label: 'x', places: ['chat'], ...patch });
  rejects({ messaging: { events: [event(), event()] } }, /id події повідомлень "e" задекларовано двічі/);
  rejects({ messaging: { events: [event({ places: [] })] } }, /не має жодного місця/);
  rejects({ messaging: { events: [event({ defaults: { topic: true } })] } }, /місця "topic"/);
});

test('messaging command rules', () => {
  const command = (name: string, places: string[] = ['chat']) => ({ name, label: 'x', places });
  rejects({ messaging: { commands: [command('go'), command('go')] } }, /команду "go" задекларовано двічі/);
  for (const bad of ['Go', '/go', 'a-b', '', 'x'.repeat(33)]) rejects({ messaging: { commands: [command(bad)] } }, /правилу Telegram/);
  rejects({ messaging: { commands: [command('go', [])] } }, /не має жодного місця/);
});

test('data rules', () => {
  rejects({ data: [{ name: 'a' }, { name: 'a' }] }, /джерело даних "a" задекларовано двічі/);
  rejects({ data: [{ name: '' }] }, /без крапок/);
  rejects({ data: [{ name: 'a.b' }] }, /без крапок/);
});

test('proxy rules', () => {
  rejects({ proxies: [proxy('http', 'x'), proxy('http', 'x')] }, /проксі "http:x" задекларовано двічі/);
});

test('existing rules still hold: notification type twice, foreign Guard key', () => {
  rejects({ notifications: { events: [{ type: 't' }, { type: 't' }] } }, /тип події сповіщень/);
  rejects({ guardChanges: [{ key: 'other.x', up: [], down: [] }] }, /неприпустимий ключ Guard/);
});

test('cross-module rules name both modules', () => {
  const commands = (name: string) => ({ messaging: { commands: [{ name, label: 'x', places: ['chat'] }] } });
  validateModuleManifests([manifest({ id: 'a', ...commands('one') }), manifest({ id: 'b', ...commands('two') })]);
  assert.throws(() => validateModuleManifests([manifest({ id: 'a' }), manifest({ id: 'a' })]), /id модуля "a".*"a" і "a"/);
  assert.throws(() => validateModuleManifests([manifest({ id: 'a', ...commands('go') }), manifest({ id: 'b', ...commands('go') })]), /команду "go".*"a" і "b"/);
  const proxies = { proxies: [proxy('ws', 'webhooxy')] };
  assert.throws(() => validateModuleManifests([manifest({ id: 'a', ...proxies }), manifest({ id: 'b', ...proxies })]), /проксі "ws:webhooxy".*"a" і "b"/);
});
