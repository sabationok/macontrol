import type { InlineKeyboardButton, InlineKeyboardMarkup } from 'telegraf/types';
import type { BotNamespace } from '../../../../bot';
import { webAppUrl } from '../../../helpers/web-app-url';
import { encodeNav } from './callback-data';

export function buildHomeKeyboard(namespaces: BotNamespace[], webUrl?: string | null): InlineKeyboardMarkup {
  const rows: InlineKeyboardButton[][] = [];
  for (const { namespace, command, description } of namespaces) {
    if (!command) continue;
    const button = { text: description ?? command, callback_data: encodeNav(namespace, '') };
    const lastRow = rows.at(-1);
    if (lastRow?.length === 1) lastRow.push(button);
    else rows.push([button]);
  }
  const url = webAppUrl(webUrl);
  if (url) rows.push([{ text: 'Web UI', web_app: { url } }]);
  return { inline_keyboard: rows };
}
