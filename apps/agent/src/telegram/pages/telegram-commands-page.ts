import type { UiPage } from '@macontrol/contracts';
import { TELEGRAM_COMMANDS_PAGE } from '../constants/telegram-pages';
import type { BotCommandEntry } from '../services/bot-commands';
import type { ModuleContext } from '../../modules/types/module-manifest';
import { telegramCommandSettingKey } from '../helpers/telegram-command-setting-key';
import { uniqueCommandNamespaces } from '../helpers/unique-command-namespaces';

/** Telegram → Команди: які модулі нашого бота Telegram як транспорт приймає. */
export function buildTelegramCommandsPage(ctx: ModuleContext, entries: BotCommandEntry[]): UiPage {
  return {
    id: TELEGRAM_COMMANDS_PAGE,
    module: 'telegram',
    title: 'Команди',
    icon: { symbol: 'command', tone: 'accent' },
    group: 'modules',
    children: [
      {
        id: 'commands',
        type: 'section',
        footer:
          'Вимкнений модуль зникає з меню команд і /start, а бот не виконує ні його команду, ні кнопки зі старих повідомлень. Mac, веб і Webhooxy це не обмежує. /start і /help доступні завжди.',
        children: uniqueCommandNamespaces(entries).map(({ namespace }) => ctx.settingNode(telegramCommandSettingKey(namespace.namespace))),
      },
    ],
  };
}
