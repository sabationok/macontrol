import { defineProps } from '@macontrol/contracts';
import type { UiItem, UiList, UiPage, UiSection } from '@macontrol/contracts';
import { KEEPERS_MODULE } from '../constants/keepers';

/**
 * «Keepers»: хто зараз тримає Mac без сну. Наші сесії (Awake, Sleeper) і сторонні процеси, які macOS показує як
 * утримувачів. Сторонні лише відстежуються: таймера їм не поставити. Лише структура: статуси, коментар, заголовок
 * і список — з `live.keepers.*` (`keepersLive`).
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
        id: 'keepers-state',
        type: 'section',
        children: [
          {
            id: 'keepers-status',
            type: 'item',
            title: 'Сон Mac',
            icon: { symbol: 'moon.zzz', tone: 'indigo' },
            bind: defineProps<UiItem>({ status: 'live.keepers.status', comment: 'live.keepers.comment' }),
          },
        ],
      },
      {
        id: 'keepers-sessions',
        type: 'section',
        title: 'Сесії MaControl',
        children: [
          {
            id: 'keepers-awake',
            type: 'item',
            title: 'Awake',
            comment: 'Тримає Mac без сну',
            bind: defineProps<UiItem>({ status: 'live.keepers.awake' }),
          },
          {
            id: 'keepers-sleeper',
            type: 'item',
            title: 'Sleeper',
            comment: 'Не тримає, а присипляє: спрацює попри всіх у цьому списку',
            bind: defineProps<UiItem>({ status: 'live.keepers.sleeper' }),
          },
        ],
      },
      {
        id: 'keepers-others',
        type: 'section',
        title: 'Інші процеси',
        bind: defineProps<UiSection>({ title: 'live.keepers.othersTitle' }),
        footer:
          'Програми, які самі попросили macOS не засинати: Claude під час роботи, браузер з відео, плеєр. Вони лише показуються, таймера їм поставити не можна. Sleeper присипляє Mac попри них.',
        children: [
          {
            id: 'keepers-list',
            type: 'list',
            empty: 'Ніхто не тримає',
            items: [],
            bind: defineProps<UiList>({ items: 'live.keepers.items' }),
          },
        ],
      },
    ],
  };
}
