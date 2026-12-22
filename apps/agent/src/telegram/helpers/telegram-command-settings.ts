import { TELEGRAM_COMMANDS_PAGE } from '../constants/telegram-pages';
import type { SettingDefinition } from '@macontrol/contracts';
import type { BotCommandEntry } from '../services/bot-commands';
import { telegramCommandSettingKey } from './telegram-command-setting-key';
import { uniqueCommandNamespaces } from './unique-command-namespaces';

/** Перемикач на кожен namespace бота: вимкнений зникає з меню команд Telegram, /start і не приймає ні команд, ні кнопок. */
export function telegramCommandSettings(entries: BotCommandEntry[]): SettingDefinition[] {
  return uniqueCommandNamespaces(entries).map((entry) => ({
    type: 'switch',
    key: telegramCommandSettingKey(entry.namespace.namespace),
    label: entry.name ? `/${entry.name}` : entry.label,
    hint: entry.name ? entry.label : 'Лише кнопками з /start',
    page: TELEGRAM_COMMANDS_PAGE,
    default: true,
  }));
}
