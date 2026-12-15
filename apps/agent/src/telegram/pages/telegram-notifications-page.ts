import { defineProps, type UiSwitch, type UiNode, type UiPage } from '@macontrol/contracts';
import { drillListNode } from '../../modules/helpers/drill-list-node';
import type { ModulePagesContext } from '../../modules/types/mac-module';
import type { MessagingPlace } from '../../modules/types/module-messaging';
import { TELEGRAM_NOTIFICATIONS_PAGE, TELEGRAM_TOPIC_NOTIFICATIONS_PAGE } from '../constants/telegram-pages';
import type { TelegramNotificationSource } from '../notifications';
import { notificationPlaces } from '../notifications/helpers/enabled-notification-places';
import { notificationPlaceSettingKey, telegramNotificationSettingKey } from '../notifications/helpers/telegram-notification-setting-key';

/**
 * Telegram → Сповіщення: налаштування, які джерело віддає іншому (`tabOf`), показуємо в тому джерелі.
 * Джерела без власних рядків пропускаємо.
 */
export function buildTelegramNotificationsPage(ctx: ModulePagesContext, sources: TelegramNotificationSource[], place: MessagingPlace): UiPage {
  const rows = new Map<string, UiNode[]>(sources.map((source) => [source.id, []]));
  for (const source of sources) {
    const events = source.events.filter((event) => notificationPlaces(source, event).includes(place));
    const keys = new Map(events.map((event) => [
      telegramNotificationSettingKey(source.id, event.type),
      notificationPlaceSettingKey(source.id, event.type, place),
    ]));
    if (place === 'chat') {
      for (const setting of source.settings ?? []) keys.set(setting.key, setting.key);
    }
    for (const key of ordered([...keys.keys()])) {
      const tab = source.tabOf?.[key] ?? source.id;
      const settingKey = keys.get(key)!;
      const node = ctx.settingNode(settingKey, 'telegram');
      const bind = settingKey !== key
        ? defineProps<UiSwitch>({ hint: `telegram.view.notificationHints.${settingKey.replaceAll('.', '_')}` })
        : undefined;
      (rows.get(tab) ?? rows.get(source.id))!.push(bind ? { ...node, bind } : node);
    }
  }
  const items = sources
    .filter((source) => (rows.get(source.id)?.length ?? 0) > 0)
    .map((source) => ({ id: source.id, title: source.label, children: rows.get(source.id)! }));
  return {
    id: place === 'chat' ? TELEGRAM_NOTIFICATIONS_PAGE : TELEGRAM_TOPIC_NOTIFICATIONS_PAGE,
    module: 'telegram',
    title: 'Сповіщення',
    icon: { symbol: 'bell.fill', tone: 'accent' },
    group: 'modules',
    children: [{
      id: 'events',
      type: 'section',
      children: [
        drillListNode('events.sources', items, { scope: 'web' }),
        {
          id: 'events.tabs',
          type: 'tabs',
          scope: 'mac',
          sticky: true,
          tabs: items.map(({ title, ...item }) => ({ ...item, label: title })),
        },
      ],
    }],
  };
}

/** Ключ налаштування події, а одразу за ним його уточнення (`events.ending.awake` → `events.ending.awake.lead`). */
function ordered(keys: string[]): string[] {
  const roots = keys.filter((key) => !keys.some((other) => other !== key && key.startsWith(`${other}.`)));
  return roots.flatMap((root) => [root, ...keys.filter((key) => key.startsWith(`${root}.`))]);
}
