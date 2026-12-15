import { defineProps } from '@macontrol/contracts';
import type { UiItem, UiPage } from '@macontrol/contracts';
import { KEEPERS_MODULE } from '../constants/keepers';
import { KEEPERS_DATA, keepersDataSource } from '../constants/keepers-data';

/**
 * «Keepers»: хто зараз тримає Mac без сну. Наші сесії (Awake, Sleeper) і сторонні процеси, які macOS показує як
 * утримувачів. Сторонні лише відстежуються: таймера їм не поставити. Лише структура: статуси, коментар, заголовок
 * і список — з `keepers.view.*` (`keepersLive`).
 */
export function buildKeepersPage(): UiPage {
  return {
    id: KEEPERS_MODULE,
    module: KEEPERS_MODULE,
    title: 'Keepers',
    icon: { symbol: 'hand.raised.fill', tone: 'orange' },
    group: 'modules',
    children: [
      {
        id: 'state',
        type: 'section',
        children: [
          {
            id: 'status',
            type: 'item',
            title: 'Сон Mac',
            icon: { symbol: 'moon.zzz', tone: 'indigo' },
            bind: defineProps<UiItem>({ status: 'keepers.view.status', comment: 'keepers.view.comment' }),
          },
        ],
      },
      {
        id: 'sessions',
        type: 'section',
        title: 'Сесії MaControl',
        children: [
          {
            id: 'awake',
            type: 'item',
            title: 'Awake',
            comment: 'Тримає Mac без сну',
            bind: defineProps<UiItem>({ status: 'keepers.view.awake' }),
          },
          {
            id: 'sleeper',
            type: 'item',
            title: 'Sleeper',
            comment: 'Не тримає, а присипляє: спрацює попри всіх у цьому списку',
            bind: defineProps<UiItem>({ status: 'keepers.view.sleeper' }),
          },
        ],
      },
      {
        id: 'others',
        type: 'section',
        title: 'Інші процеси',
        data: { source: keepersDataSource(KEEPERS_DATA.others), query: { part: 'title' } },
        footer:
          'Програми, які самі попросили macOS не засинати: Claude під час роботи, браузер з відео, плеєр. Вони лише показуються, таймера їм поставити не можна. Sleeper присипляє Mac попри них.',
        children: [
          {
            id: 'list',
            type: 'list',
            empty: 'Ніхто не тримає',
            items: [],
            data: { source: keepersDataSource(KEEPERS_DATA.others), query: { part: 'items' } },
          },
        ],
      },
    ],
  };
}
