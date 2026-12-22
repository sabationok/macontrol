import { defineProps, type UiItem, type UiPage } from '@macontrol/contracts';
import { formatSessionStart } from '../../modules/helpers/format-session-start';
import type { ModuleContext } from '../../modules/types/module-manifest';
import { TELEGRAM_OVERVIEW_PAGE, TELEGRAM_SETTINGS_PAGE } from '../constants/telegram-pages';
import { TELEGRAM_MENU_BUTTON_KEY } from '../constants/telegram-settings';
import type { TelegramRunState } from '../types/telegram-run-state.types';

export function telegramPollingLive(run: TelegramRunState): Record<string, unknown> {
  return {
    status: run.running ? { label: 'Працює', tone: 'green', pulse: true } : { label: 'Зупинено', tone: 'gray' },
    comment: run.since ? `з ${formatSessionStart(run.since)}` : 'Бот вимкнено або немає telegram.env',
  };
}

export function buildTelegramPage(): UiPage {
  return {
    id: TELEGRAM_OVERVIEW_PAGE,
    module: 'telegram',
    title: 'Бот',
    icon: { symbol: 'paperplane.fill', tone: 'accent' },
    group: 'modules',
    children: [
      {
        id: 'info',
        type: 'section',
        title: 'Інфо',
        children: [
          { id: 'run', type: 'item', title: 'Polling', bind: defineProps<UiItem>({ status: 'telegram.view.polling.status', comment: 'telegram.view.polling.comment' }) },
          { id: 'name', type: 'item', title: 'Ім’я', bind: defineProps<UiItem>({ comment: 'telegram.view.botName' }) },
        ],
      },
      {
        id: 'owner',
        type: 'section',
        scope: 'local',
        title: 'Власник',
        children: [ownerChatRow()],
      },
    ],
  };
}

export function buildTelegramSettingsPage(ctx: ModuleContext): UiPage {
  return {
    id: TELEGRAM_SETTINGS_PAGE,
    module: 'telegram',
    title: 'Налаштування',
    icon: { symbol: 'gearshape', tone: 'accent' },
    group: 'modules',
    children: [
      {
        id: 'connection',
        type: 'section',
        title: 'Підключення',
        children: [
          ctx.settingNode('bot'),
          { id: 'key', type: 'item', title: 'Ключ API', scope: 'local', bind: defineProps<UiItem>({ comment: 'telegram.view.keyStatus' }) },
          ownerChatRow(),
        ],
      },
      { id: 'home', type: 'section', title: 'Головна', children: [ctx.settingNode(TELEGRAM_MENU_BUTTON_KEY)] },
    ],
  };
}

function ownerChatRow(): UiItem {
  return {
    id: 'owner.chat',
    type: 'item',
    title: 'Чат',
    scope: 'local',
    bind: defineProps<UiItem>({ comment: 'telegram.view.ownerChat', status: 'telegram.view.ownerStatus' }),
  };
}
