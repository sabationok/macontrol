import { defineProps } from '@macontrol/contracts';
import type { LiveValue, UiItemEntry, UiItems, UiMenuItem, UiPage, UiStatusBadge, UiTabs } from '@macontrol/contracts';
import { menuItem } from '../../modules/helpers/menu-item';
import { GROUPS_LIST_PAGE, GROUPS_MODULE } from '../constants/groups-module';
import type { GroupChatEntity } from '../entities/group-chat.entity';
import type { GroupsPageView } from '../types/groups-page-view.types';
import { groupsPath } from './groups-page';

const action = (name: string, params?: Record<string, string>) => ({ module: GROUPS_MODULE, name, ...(params ? { params } : {}) });

/** Вкладка списку: як зветься, підпис під списком і що казати, коли порожньо. */
interface ListTab {
  id: 'active' | 'inactive' | 'requests';
  title: string;
  caption: string;
  empty: string;
}

const LIST_TABS: ListTab[] = [
  { id: 'active', title: 'Активні', caption: 'Сюди бот публікує сповіщення. Зараз активною може бути одна група.', empty: 'Активних груп немає' },
  {
    id: 'inactive',
    title: 'Неактивні',
    caption: 'Бот у групі є, але нічого в ній не робить. «Активувати» перемикає публікацію сюди; попередня активна стає неактивною.',
    empty: 'Неактивних груп немає',
  },
  {
    id: 'requests',
    title: 'Запити',
    caption: 'Бота додали в групу, а ви ще не вирішили. До вашого рішення він нічого в ній не робить.',
    empty: 'Запитів немає',
  },
];

/** `live.groups.list.<вкладка>`: назва вкладки з лічильником і картки груп. */
export function groupsListLive(view: GroupsPageView): Record<string, LiveValue> {
  const active = view.group && view.group.leftAt === null ? [view.group] : [];
  const releaseActions = (): UiMenuItem[] => [
    menuItem('groups-list-release', 'Деактивувати', action('release')),
    menuItem('groups-list-unbind', 'Вийти з групи', action('unbind'), {
      variant: 'danger',
      confirm: {
        title: 'Вийти з групи?',
        text: 'Сповіщення підуть у приватний чат, повернути групу можна лише новим додаванням бота.',
        ok: 'Вийти',
      },
    }),
  ];
  return {
    active: tabLive(LIST_TABS[0], active, { label: 'Активна', tone: 'green' }, releaseActions),
    inactive: tabLive(LIST_TABS[1], view.inactive, { label: 'Неактивна', tone: 'gray' }, (item) => waitingActions(item, 'Активувати')),
    requests: tabLive(LIST_TABS[2], view.pending, { label: 'Запит', tone: 'orange' }, (item) => waitingActions(item, 'Підтвердити')),
  };
}

/**
 * Групи → Список груп: усі групи, де бот є, за станом. Активні — публікація дозволена (зараз така одна), неактивні —
 * дозвіл знято, запити — бота додали, а власник ще не вирішив. Вкладки з лічильниками; видно один список за раз.
 * Лічильники і картки — з `live.groups.list` (`groupsListLive`).
 */
export function buildGroupsListPage(): UiPage {
  return {
    id: GROUPS_LIST_PAGE,
    module: GROUPS_MODULE,
    title: 'Список груп',
    icon: { symbol: 'list.bullet', tone: 'accent' },
    group: 'modules',
    // Дозвіл на публікацію — справа адміна: через Vercel не віддаємо.
    scope: 'local',
    children: [
      {
        id: 'groups-list',
        type: 'section',
        children: [{ id: 'groups-list-tabs', type: 'tabs', sticky: true, tabs: LIST_TABS.map(tab) }],
      },
    ],
  };
}

function waitingActions(item: GroupChatEntity, allow: string): UiMenuItem[] {
  const params = { id: String(item.id) };
  return [
    menuItem(`groups-list-bind-${item.id}`, allow, action('bind', params), { variant: 'accent' }),
    menuItem(`groups-list-leave-${item.id}`, 'Вийти з групи', action('leave', params), { variant: 'danger' }),
  ];
}

/** Вкладка: назва з лічильником, картка на групу. */
function tabLive(tab: ListTab, items: GroupChatEntity[], status: UiStatusBadge, actions: (item: GroupChatEntity) => UiMenuItem[]): Record<string, LiveValue> {
  return {
    label: `${tab.title} · ${items.length}`,
    items: items.map(
      (item): UiItemEntry => ({
        id: `groups-list-${tab.id}-${item.id}`,
        title: item.title,
        status,
        comment: `Додав ${item.addedBy}`,
        actions: actions(item),
      }),
    ),
  };
}

/** Вкладка: назва з лічильником зі стейту, картки (порожня вкладка пояснює, чому порожньо), підпис під списком. */
function tab(item: ListTab): UiTabs['tabs'][number] {
  const path = (key: string) => groupsPath(`list.${item.id}.${key}`);
  return {
    id: item.id,
    label: item.title,
    bind: { props: { label: path('label') } },
    children: [
      { id: `groups-list-${item.id}-items`, type: 'items', items: [], empty: item.empty, bind: defineProps<UiItems>({ items: path('items') }) },
      { id: `groups-list-${item.id}-caption`, type: 'text', text: item.caption },
    ],
  };
}
