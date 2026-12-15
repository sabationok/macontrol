import { escapeHtml } from '../../common/escape-html';
import { isTelegramButtonUrl } from '../../common/helpers/is-telegram-button-url';
import type { WebUiAddress } from '../types/web-ui-snapshot.types';

/**
 * Текст з адресами Web UI і версіями вебу. Адреси без кнопок залишаються посиланнями в тексті.
 */
export function webUiPinText(addresses: WebUiAddress[]): string {
  const lines = ['🌐 <b>Web UI</b>', ''];
  for (const address of addresses) {
    const label = `<b>${escapeHtml(address.label)}</b>`;
    if (!address.url) {
      lines.push(`• ${label} — <i>${escapeHtml(address.note)}</i>`);
      continue;
    }
    const version = address.version ? ` · <code>${escapeHtml(address.version)}</code>` : '';
    if (isTelegramButtonUrl(address.url)) {
      lines.push(`• ${label}${version}`);
    } else {
      const host = address.url.replace(/^https?:\/\//, '');
      lines.push(`• ${label} — <a href="${escapeHtml(address.url)}">${escapeHtml(host)}</a>${version}`);
    }
  }
  lines.push('', '<i>Оновлюється само, коли адреса змінюється. /web — надіслати заново.</i>');
  return lines.join('\n');
}
