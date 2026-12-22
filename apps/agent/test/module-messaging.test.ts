import assert from 'node:assert/strict';
import test from 'node:test';
import type { ModuleRef } from '@nestjs/core';
import type { ModuleNotifyEvent } from '../src/common/events/module-notify.event';
import { TelegramNotificationsListener } from '../src/telegram/services/telegram-bot/telegram-notifications.listener';
import { AWAKE_MESSAGING } from '../src/modules/awake/constants/awake-messaging';
import { MODULE_MANIFESTS, type ModuleManifest } from '../src/modules/types/module-manifest';
import { enabledNotificationPlaces } from '../src/telegram/notifications/helpers/enabled-notification-places';
import { moduleNotificationSources } from '../src/telegram/notifications/helpers/module-notification-sources';
import type { SettingsService } from '../src/settings/settings.service';
import { TelegramNotificationsService } from '../src/telegram/notifications';
import { BotCommandsService } from '../src/telegram/services/bot-commands';
import type { BotRouterService } from '../src/bot';

function registry(...manifests: ModuleManifest[]): ModuleRef {
  return {
    get(token: symbol) {
      assert.equal(token, MODULE_MANIFESTS);
      return manifests;
    },
  } as unknown as ModuleRef;
}

const awake: ModuleManifest = {
  id: 'awake',
  title: 'Awake',
  icon: { symbol: 'cup.and.saucer.fill', tone: 'orange' },
  permissions: [],
  settings: [],
  messaging: AWAKE_MESSAGING,
};

test('maps Awake to the existing event ids and topic with both places enabled by default', () => {
  const ref = registry(awake);
  const [source] = moduleNotificationSources(ref);
  assert.equal(source.id, 'awake');
  assert.equal(source.topicTitle, 'Awake');
  assert.deepEqual(source.events.map((event) => event.type), ['start', 'restart', 'stop']);
  for (const event of source.events) {
    assert.deepEqual(enabledNotificationPlaces(source, event.type, undefined), ['chat', 'topic']);
  }
  const router = { namespaces: () => [{ bot: 'MaControl', namespace: 'awake', command: 'awake' }] } as unknown as BotRouterService;
  const [entry] = new BotCommandsService(router, ref).list();
  assert.equal(entry.namespace.command, 'awake');
  assert.deepEqual(entry.places, ['chat', 'topic']);
});

test('saved on cannot enable an undeclared destination and defaults are independent', () => {
  const [source] = moduleNotificationSources(registry({
    ...awake,
    messaging: {
      events: [
        { id: 'private', label: 'Private', places: ['chat'] },
        { id: 'group', label: 'Group', places: ['topic'] },
        { id: 'both', label: 'Both', places: ['chat', 'topic'], defaults: { chat: false } },
      ],
    },
  }));
  assert.equal(source.topicTitle, null);
  assert.equal(source.events[0].privateOnly, true);
  assert.deepEqual(enabledNotificationPlaces(source, 'private', true), ['chat']);
  assert.deepEqual(enabledNotificationPlaces(source, 'group', true), ['topic']);
  assert.deepEqual(enabledNotificationPlaces(source, 'both', undefined), ['topic']);
  assert.deepEqual(enabledNotificationPlaces(source, 'both', false), []);
});

test('delivery blocks private fallback for a topic-only event, even with its switch on', async () => {
  const [source] = moduleNotificationSources(registry({
    ...awake,
    messaging: { events: [{ id: 'group', label: 'Group', places: ['topic'] }] },
  }));
  let privateSends = 0;
  let groupSends = 0;
  let awaitingTopic = true;
  const listener = Object.assign(Object.create(TelegramNotificationsListener.prototype), {
    _awaitingTopic: [],
    _notifications: {
      deliveryPreferences: () => ({ places: enabledNotificationPlaces(source, 'group', true), privateOnly: false }),
    },
    _state: { state: { running: true } },
    _bridge: { state$: { value: null } },
    _groupsSettings: { delivery: () => 'both', fallbackPrivate: () => true },
    _groups: {
      awaitingTopic: () => awaitingTopic,
      resolveTargets: () => [{ provider: 'telegram', chatId: '-1001' }],
    },
    _bot: { notify: async () => { privateSends += 1; } },
    _groupDelivery: { deliver: async () => { groupSends += 1; return 'failed'; } },
    _events: { notify: () => undefined },
  }) as { _send(event: ModuleNotifyEvent): Promise<void> };
  const event: ModuleNotifyEvent = { source: 'awake', type: 'group', text: 'Group', fields: {} };

  await listener._send(event);
  assert.equal(privateSends, 0);
  assert.equal(groupSends, 0);

  awaitingTopic = false;
  await listener._send(event);
  assert.equal(groupSends, 1);
  assert.equal(privateSends, 0);
});

test('notification switches override each destination independently and retain legacy values', () => {
  const values = new Map<string, boolean>([['events.awake.start', false]]);
  const settings = { get: (_module: string, key: string) => values.get(key) } as SettingsService;
  const notifications = new TelegramNotificationsService(registry(awake), settings);
  const own = notifications.settings().filter(({ key }) => key.startsWith('events.awake.start.'));
  assert.deepEqual(own.map(({ key, page, default: value }) => [key, page, value]), [
    ['events.awake.start.chat', 'telegram.bot.notifications', false],
    ['events.awake.start.topic', 'telegram.manager.notifications', false],
  ]);
  assert.deepEqual(notifications.deliveryPreferences('awake', 'start').places, []);
  values.set('events.awake.start.topic', true);
  assert.deepEqual(notifications.deliveryPreferences('awake', 'start').places, ['topic']);
  values.set('events.awake.start.chat', true);
  values.set('events.awake.start.topic', false);
  assert.deepEqual(notifications.deliveryPreferences('awake', 'start').places, ['chat']);
});
