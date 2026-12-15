import { pageId } from '@macontrol/contracts';
import type { UiList, UiPage } from '@macontrol/contracts';
import type { BotEventRecord } from '../../../bot-journal';
import type { AgentProxy } from '../../../transports';
import { BOT_DATA, botDataSource } from '../constants/bot-data';
import { botEventListItem } from '../helpers/bot-event-list-item';

/** Джерело `bot.journal`: останні виклики бота рядками списку. */
export function botJournalLive(events: BotEventRecord[], proxies: AgentProxy[]): UiList['items'] {
  const proxyTitle = (id: string) => proxies.find((proxy) => proxy.id === id)?.title ?? id;
  return events.map((event) => botEventListItem(event, proxyTitle));
}

/** «Журнал»: останні виклики бота з будь-якого джерела. Рядки — з джерела `bot.journal`. */
export function buildBotJournalPage(): UiPage {
  return {
    id: pageId('bot', 'journal'),
    module: 'bot',
    title: 'Журнал',
    icon: { symbol: 'list.bullet.rectangle.fill', tone: 'accent' },
    group: 'modules',
    children: [
      {
        id: 'events',
        type: 'section',
        title: 'Останні виклики',
        footer: 'Зберігаються останні 500. Відхилені Telegram-ом команди сюди не потрапляють — вони в статистиці Telegram.',
        children: [{ id: 'list', type: 'list', items: [], empty: 'Бота ще ніхто не викликав', data: { source: botDataSource(BOT_DATA.journal) } }],
      },
    ],
  };
}
