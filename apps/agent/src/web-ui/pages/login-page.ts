import { ENTRY_POINTS, ENTRY_POINT_DICT, defineProps } from '@macontrol/contracts';
import type { UiItem, UiItemEntry, UiItems, UiNode, UiPage } from '@macontrol/contracts';
import { menuItem } from '../../modules/helpers/menu-item';
import { WEB_UI_MODULE, MAC_ONLY_HINT } from '../constants/web-ui';
import { formatWhen } from '../helpers/format-when';
import { jwtRowState, passwordRowState } from '../helpers/secret-row';
import { webUiAction } from '../helpers/web-ui-action';
import { WEB_UI_SESSIONS_SORT_KEY, type WebUiSessionsSort } from '../constants/web-ui-settings';
import type { WebUiSessionRow, WebUiSnapshot } from '../types/web-ui-snapshot.types';

/** Підпис з'єднання `web` («тип · провайдер»): його дає `ConnectionsRegistry.label`. */
export type ConnectionLabelOf = (key: string | null) => string | null;

const ENTRY_LABELS: Record<string, string> = Object.fromEntries(ENTRY_POINTS.map((entry) => [entry, ENTRY_POINT_DICT[entry].label]));

/**
 * «Вхід»: пароль і ключ JWT одним рядком кожен (стан, «Задати» / «Змінити» з інлайн-формою, лише на Mac — стан
 * тягнеться з `live.webui.password` / `live.webui.jwtKey`, тож рядок оновлюється без перезбирання сторінки), і
 * активні вебсесії, розкладені за каналом входу. Завершити чужу сесію можна лише з Mac.
 */
export function buildLoginPage(snapshot: WebUiSnapshot, sortNode: UiNode): UiPage {
  return {
    id: 'webui-login',
    module: WEB_UI_MODULE,
    title: 'Вхід',
    icon: { symbol: 'key.fill', tone: 'orange' },
    group: 'modules',
    scope: 'local',
    children: [
      secretsSection(snapshot),
      sessionsSection(sortNode),
    ],
  };
}

/** Секція «Пароль і ключі»: кожен рядок — свій секрет, без спільного підвалу (підказки — у своєму рядку). */
function secretsSection(snapshot: WebUiSnapshot): UiNode {
  const password = passwordRowState({ configured: snapshot.passwordSet, source: snapshot.passwordSource, times: snapshot.passwordTimes });
  const jwt = jwtRowState({ configured: snapshot.jwtKey.configured, source: snapshot.jwtKey.source, times: snapshot.jwtKeyTimes });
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
        status: password.status,
        tags: password.tags,
        comment: password.comment,
        actions: password.actions,
        bind: defineProps<UiItem>({ status: 'live.webui.password.status', tags: 'live.webui.password.tags', comment: 'live.webui.password.comment', actions: 'live.webui.password.actions' }),
      },
      {
        id: 'password.jwt',
        type: 'item',
        title: 'Ключ JWT',
        icon: { symbol: 'signature', tone: 'indigo' },
        status: jwt.status,
        tags: jwt.tags,
        comment: jwt.comment,
        actions: jwt.actions,
        bind: defineProps<UiItem>({ status: 'live.webui.jwtKey.status', tags: 'live.webui.jwtKey.tags', comment: 'live.webui.jwtKey.comment', actions: 'live.webui.jwtKey.actions' }),
      },
    ],
  };
}

/** «Сесії · N»: один список від сервера; вигляд «Вкладки» (канал › шлях) чи «Список» обирає й памʼятає клієнт. */
function sessionsSection(sortNode: UiNode): UiNode {
  return {
    id: 'sessions',
    type: 'section',
    title: 'Сесії',
    bind: { props: { title: 'live.webui.sessions.title' } },
    children: [
      sortNode,
      {
        id: 'sessions.list',
        type: 'items',
        items: [],
        empty: 'Зараз ніхто не увійшов.',
        groupBy: {
          by: 'data.entry',
          labels: ENTRY_LABELS,
          values: [...ENTRY_POINTS],
          counts: true,
          views: { tabs: 'Вкладки', list: 'Список', tag: 'data.place' },
        },
        bind: defineProps<UiItems>({ items: 'live.webui.sessions.items' }),
      },
    ],
  };
}

const SORTS: Record<WebUiSessionsSort, (a: WebUiSessionRow, b: WebUiSessionRow) => number> = {
  active: (a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt),
  device: (a, b) => a.deviceName.localeCompare(b.deviceName, 'uk'),
  expires: (a, b) => (a.expiresAt ?? '9').localeCompare(b.expiresAt ?? '9'),
};

/** `live.webui.sessions`: заголовок з кількістю і записи в порядку з налаштування; вхід і вихід — патчі за `id`. */
export function sessionsLive(sessions: WebUiSessionRow[], sort: WebUiSessionsSort, connectionLabel: ConnectionLabelOf): { title: string; items: UiItemEntry[] } {
  const items = [...sessions].sort(SORTS[sort] ?? SORTS.active).map((session): UiItemEntry => {
    const connection = connectionLabel(session.connection);
    return {
      id: `webui-session-${session.id}`,
      title: session.deviceName,
      icon: { symbol: 'person.badge.key.fill', tone: 'accent' },
      status: { label: 'Активна', tone: 'green' },
      comment: session.expiresAt ? `Запит ${formatWhen(session.lastActiveAt)} · згасне ${formatWhen(session.expiresAt)}, якщо не буде запитів` : `Запит ${formatWhen(session.lastActiveAt)}`,
      data: { entry: session.entry, connection: session.connection, place: connection ? `${ENTRY_LABELS[session.entry]} › ${connection}` : ENTRY_LABELS[session.entry] },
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
