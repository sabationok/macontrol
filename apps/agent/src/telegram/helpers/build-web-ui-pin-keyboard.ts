import type { InlineKeyboardMarkup } from 'telegraf/types';
import type { WebUiAddressesChangedEvent } from '../../common/events/webui-addresses-changed.event';
import { isTelegramButtonUrl } from '../../common/helpers/is-telegram-button-url';
import { webAppUrl } from './web-app-url';

export function buildWebUiPinKeyboard(event: WebUiAddressesChangedEvent): InlineKeyboardMarkup {
  const rows: InlineKeyboardMarkup['inline_keyboard'] = [];
  const url = webAppUrl(event.webUrl);
  if (url) rows.push([{ text: 'Відкрити', web_app: { url } }]);
  const buttons = event.links
    .filter(({ url }) => isTelegramButtonUrl(url))
    .map(({ label, url }) => ({ text: label, url }));
  for (let index = 0; index < buttons.length; index += 2) {
    rows.push(buttons.slice(index, index + 2));
  }
  return { inline_keyboard: rows };
}
