import assert from 'node:assert/strict';
import test from 'node:test';
import type { ModuleRef } from '@nestjs/core';
import type { BotNamespace, BotRouterService } from '../src/bot';
import { MODULE_MANIFESTS, type ModuleContext, type ModuleManifest } from '../src/modules/types/module-manifest';
import { telegramCommandSettingKey } from '../src/telegram/helpers/telegram-command-setting-key';
import { telegramCommandSettings } from '../src/telegram/helpers/telegram-command-settings';
import { buildTelegramCommandsPage } from '../src/telegram/pages/telegram-commands-page';
import { BotCommandsService } from '../src/telegram/services/bot-commands';

const ns = (namespace: string, command?: string, description?: string): BotNamespace => ({ bot: 'MaControl', namespace, command, description });

// Registered in router order that differs from DEFAULT_MODULE_ORDER (awake, telegram, system).
const namespaces = [ns('system', 'system', 'Raw system'), ns('unknown'), ns('telegram'), ns('awake', 'awake', 'Raw awake')];
const manifests = [
  { id: 'awake', title: 'Awake', messaging: { commands: [{ name: 'awake', label: 'Не засинати' }, { name: 'stop', label: 'Зупинити' }] } },
  { id: 'telegram', title: 'Telegram' },
] as unknown as ModuleManifest[];

const router = { namespaces: () => namespaces } as unknown as BotRouterService;
const ref = { get: (token: symbol) => (assert.equal(token, MODULE_MANIFESTS), manifests) } as unknown as ModuleRef;

test('menu, switches and page rows come from one list in module order', () => {
  const entries = new BotCommandsService(router, ref).list();
  assert.deepEqual(entries.map((e) => [e.moduleId, e.name, e.label]), [
    ['awake', 'awake', 'Не засинати'],
    ['awake', 'stop', 'Зупинити'],
    ['telegram', undefined, 'Telegram'],
    ['system', 'system', 'Raw system'],
    ['unknown', undefined, 'unknown'],
  ]);
  assert.equal(entries[0].namespace.command, 'awake');
  assert.equal(entries[1].namespace.description, 'Зупинити');

  const settings = telegramCommandSettings(entries);
  assert.deepEqual(settings.map((s) => s.key), ['awake', 'telegram', 'system', 'unknown'].map(telegramCommandSettingKey));
  assert.deepEqual(settings.map((s) => [s.label, s.hint]), [
    ['/awake', 'Не засинати'],
    ['Telegram', 'Лише кнопками з /start'],
    ['/system', 'Raw system'],
    ['unknown', 'Лише кнопками з /start'],
  ]);

  const ctx = { settingNode: (key: string) => ({ id: key }) } as unknown as ModuleContext;
  const page = buildTelegramCommandsPage(ctx, entries);
  const section = page.children?.[0] as unknown as { children: { id: string }[] };
  assert.deepEqual(section.children.map((c) => c.id), settings.map((s) => s.key));
});
