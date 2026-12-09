import { defineProps } from '@macontrol/contracts';
import type { LiveValue, UiItem, UiPage } from '@macontrol/contracts';
import { formatSessionStart } from '../../modules/helpers/format-session-start';
import type { ModuleContext } from '../../modules/types/mac-module';
import type { TelegramRunState } from '../types/telegram-run-state.types';

/** `live.telegram.polling`: чи бот слухає Telegram і відколи. */
export function telegramPollingLive(run: TelegramRunState): Record<string, LiveValue> {
  return {
    status: run.running ? { label: 'Працює', tone: 'green', pulse: true } : { label: 'Зупинено', tone: 'gray' },
    comment: run.since ? `з ${formatSessionStart(run.since)}` : 'Бот вимкнено або немає telegram.env',
  };
}

/**
 * Головна вкладка Telegram: перемикач бота і стан polling-у (`live.telegram.polling`). Команди, сповіщення і
 * статистика — дочірні вкладки.
 */
export function buildTelegramPage(ctx: ModuleContext): UiPage {
  return {
    id: 'telegram',
    module: 'telegram',
    title: 'Telegram',
    icon: { symbol: 'paperplane.fill', tone: 'accent' },
    group: 'modules',
    children: [
      {
        id: 'bot',
        type: 'section',
        title: 'Бот',
        footer:
          'Кожен модуль має одну команду, далі все кнопками вглиб: /awake — сесія, /sleep → час або історія таймерів, /media → гучність і яскравість. /status — спільний стан Mac і модулів, /start — усі модулі.',
        children: [
          ctx.settingNode('bot'),
          {
            id: 'run',
            type: 'item',
            title: 'Polling',
            status: { label: 'Зупинено', tone: 'gray' },
            bind: defineProps<UiItem>({ status: 'live.telegram.polling.status', comment: 'live.telegram.polling.comment' }),
          },
        ],
      },
    ],
  };
}
