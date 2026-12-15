import { TELEGRAM_SETTINGS_PAGE } from './telegram-pages';
import type { SettingDefinition } from '@macontrol/contracts';

export const TELEGRAM_MENU_BUTTON_KEY = 'bot.menuButton';
export type TelegramMenuButton = 'web' | 'commands';

/** Власні налаштування Telegram. Перемикачі команд — з реєстру `@Bot`, сповіщень — з TelegramNotificationsService. */
export const TELEGRAM_SETTINGS: SettingDefinition[] = [
  {
    type: 'switch',
    key: 'bot',
    label: 'Бот у MaControl',
    hint: 'Команди й кнопки в Telegram',
    page: TELEGRAM_SETTINGS_PAGE,
    default: true,
  },
  {
    type: 'select',
    key: TELEGRAM_MENU_BUTTON_KEY,
    label: 'Кнопка меню',
    page: TELEGRAM_SETTINGS_PAGE,
    default: 'web',
    options: [
      { value: 'web', label: 'Web UI' },
      { value: 'commands', label: 'Команди' },
    ],
  },
];
