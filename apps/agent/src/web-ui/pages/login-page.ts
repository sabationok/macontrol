import { ENTRY_POINTS, ENTRY_POINT_DICT, defineProps } from '@macontrol/contracts';
import type { UiItem, UiItemEntry, UiItems, UiNode, UiPage, UiSection } from '@macontrol/contracts';
import { menuItem } from '../../modules/helpers/menu-item';
import { WEB_UI_LOGIN_PAGE, WEB_UI_MODULE, MAC_ONLY_HINT } from '../constants/web-ui';
import { formatWhen } from '../helpers/format-when';
import { webUiAction } from '../helpers/web-ui-action';
import type { WebUiSessionRow } from '../types/web-ui-snapshot.types';

/** Підпис з'єднання `web` («тип · провайдер»): його дає `ConnectionsRegistry.label`. */
export type ConnectionLabelOf = (key: string | null) => string | null;

const ENTRY_LABELS: Record<string, string> = Object.fromEntries(ENTRY_POINTS.map((entry) => [entry, ENTRY_POINT_DICT[entry].label]));

/**
 * «Вхід»: пароль і ключ JWT одним рядком кожен (стан, «Задати» / «Змінити» з інлайн-формою, лише на Mac — стан
 * тягнеться з `webui.view.password` / `webui.view.jwtKey`, тож рядок оновлюється без перезбирання сторінки), і
 * активні вебсесії, розкладені за каналом входу. Завершити чужу сесію можна лише з Mac.
 */
export function buildLoginPage(): UiPage {
  return {
    id: WEB_UI_LOGIN_PAGE,
    module: WEB_UI_MODULE,
    title: 'Вхід',
    icon: { symbol: 'key.fill', tone: 'orange' },
    group: 'modules',
    scope: 'local',
    children: [
      secretsSection(),
      sessionsSection(),
    ],
  };
}

/** Секція «Пароль і ключі»: кожен рядок — свій секрет, без спільного підвалу (підказки — у своєму рядку). */
function secretsSection(): UiNode {
  return {
    id: 'password',
    type: 'section',
    title: 'Пароль і ключі',
    children: [
      {
        id: 'password.state',
        type: 'item',
        title: 'Пароль Web UI',
        icon: { symbol: 'key.fill', tone: 'orange' },
        status: { label: '—', tone: 'gray' },
        tags: [],
        actions: [],
        bind: defineProps<UiItem>({ status: 'webui.view.password.status', tags: 'webui.view.password.tags', comment: 'webui.view.password.comment', actions: 'webui.view.password.actions' }),
      },
      {
        id: 'password.jwt',
        type: 'item',
        title: 'Ключ JWT',
        icon: { symbol: 'signature', tone: 'indigo' },
        status: { label: '—', tone: 'gray' },
        tags: [],
        actions: [],
        bind: defineProps<UiItem>({ status: 'webui.view.jwtKey.status', tags: 'webui.view.jwtKey.tags', comment: 'webui.view.jwtKey.comment', actions: 'webui.view.jwtKey.actions' }),
      },
    ],
  };
}

/** «Сесії · N»: один список від сервера; вигляд «Вкладки» (канал › шлях) чи «Список» обирає й памʼятає клієнт. */
function sessionsSection(): UiNode {
  return {
    id: 'sessions',
    type: 'section',
    title: 'Сесії',
    bind: defineProps<UiSection>({ title: 'webui.view.sessions.title' }),
    children: [
      {
        id: 'sessions.list',
        type: 'items',
        items: [],
        empty: 'Зараз ніхто не увійшов.',
        sorting: {
          fields: [
            { label: 'Останній запит', by: 'data.lastActiveAt', order: 'desc' },
            { label: 'Пристрій', by: 'title', order: 'asc' },
            { label: 'Скоро згасне', by: 'data.expiresAt', order: 'asc' },
          ],
        },
        groupBy: {
          by: 'data.entry',
          labels: ENTRY_LABELS,
          values: [...ENTRY_POINTS],
          counts: true,
          views: { tabs: 'Вкладки', list: 'Список', tag: 'data.place' },
        },
        bind: defineProps<UiItems>({ items: 'webui.view.sessions.items' }),
      },
    ],
  };
}

/** `webui.view.sessions`: заголовок з кількістю і записи за останнім запитом (інші порядки обирає клієнт з `sorting` вузла); вхід і вихід — патчі за `id`. */
export function sessionsView(sessions: WebUiSessionRow[], connectionLabel: ConnectionLabelOf): { title: string; items: UiItemEntry[] } {
  const items = [...sessions].sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt)).map((session): UiItemEntry => {
    const connection = connectionLabel(session.connection);
    return {
      id: `webui-session-${session.id}`,
      title: session.deviceName,
      icon: { symbol: 'person.badge.key.fill', tone: 'accent' },
      status: { label: 'Активна', tone: 'green' },
      comment: session.expiresAt ? `Запит ${formatWhen(session.lastActiveAt)} · згасне ${formatWhen(session.expiresAt)}, якщо не буде запитів` : `Запит ${formatWhen(session.lastActiveAt)}`,
      data: { entry: session.entry, lastActiveAt: session.lastActiveAt, expiresAt: session.expiresAt, connection: session.connection, place: connection ? `${ENTRY_LABELS[session.entry]} › ${connection}` : ENTRY_LABELS[session.entry] },
      actions: [
        menuItem(`webui-session-end-${session.id}`, 'Завершити', webUiAction('endSession', { id: session.id }), {
          variant: 'danger',
          scope: 'mac',
          hint: MAC_ONLY_HINT,
          confirm: { title: 'Завершити сесію?', text: 'Пристрою доведеться ввести пароль знову.', ok: 'Завершити' },
        }),
      ],
    };
  });
  return { title: `Сесії · ${items.length}`, items };
}
