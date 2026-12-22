import type { UiPage } from '@macontrol/contracts';
import { TELEGRAM_COMMANDS_PAGE } from '../constants/telegram-pages';
import type { BotNamespace } from '../../bot';
import type { ModuleContext } from '../../modules/types/module-manifest';
import { telegramCommandSettingKey } from '../helpers/telegram-command-setting-key';

/** Telegram → Команди: які модулі нашого бота Telegram як транспорт приймає. */
export function buildTelegramCommandsPage(ctx: ModuleContext, namespaces: BotNamespace[]): UiPage {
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
        children: namespaces.map((ns) => ctx.settingNode(telegramCommandSettingKey(ns.namespace))),
      },
    ],
  };
}
