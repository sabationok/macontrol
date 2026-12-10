import { defineProps } from '@macontrol/contracts';
import type { SecretSource, UiItemEntry, UiItems, UiNode, UiPage } from '@macontrol/contracts';
import { menuItem } from '../../modules/helpers/menu-item';
import { MIN_PASSWORD_LENGTH } from '../../web-auth/constants/web-auth';
import { MAC_ONLY_HINT, WEB_UI_MODULE } from '../constants/web-ui';
import { formatWhen } from '../helpers/format-when';
import { webUiAction } from '../helpers/web-ui-action';
import { WEB_UI_SESSIONS_SORT_KEY, type WebUiSessionsSort } from '../constants/web-ui-settings';
import type { WebUiSessionRow, WebUiSnapshot } from '../types/web-ui-snapshot.types';

/**
 * Де сесія: канал (перший ряд вкладок) і шлях у ньому (другий ряд, лише коли шляхів більше одного). Сесія належить
 * каналу, через який сполучено її пристрій. Порожні канали лишаються сірими вкладками.
 */
const PLACES: Record<string, { channel: string; path: string; pathTitle: string }> = {
  local: { channel: 'local', path: 'local', pathTitle: 'Local' },
  tailnet: { channel: 'private', path: 'tailscale', pathTitle: 'Tailscale' },
  remote: { channel: 'proxy', path: 'vercel', pathTitle: 'Vercel' },
};
const CHANNEL_TITLES: Record<string, string> = { local: 'Local', private: 'Private networks', proxy: 'Proxy' };

const SOURCE_LABEL: Record<Exclude<SecretSource, null>, string> = {
  env: 'з process.env',
  envify: 'з Envify',
  file: 'збережено на цьому Mac',
};

/**
 * «Вхід»: пароль одним рядком (стан праворуч, «Задати» / «Змінити» з інлайн-формою, лише на Mac) і активні
 * вебсесії, розкладені за каналом входу. Завершити чужу сесію можна лише з Mac.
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
      passwordSection(snapshot),
      sessionsSection(sortNode),
    ],
  };
}

function passwordSection(snapshot: WebUiSnapshot): UiNode {
  const source = snapshot.passwordSource;
  const fromEnv = source === 'env' || source === 'envify';
  return {
    id: 'webui-password',
    type: 'section',
    title: 'Пароль і ключі',
    footer: 'Пароль питають при вході через Tailscale. Значення зберігаються лише на Mac і ніколи не показуються.',
    children: [
      {
        id: 'webui-password-state',
        type: 'item',
        title: 'Пароль Web UI',
        icon: { symbol: 'key.fill', tone: 'orange' },
        status: snapshot.passwordSet ? { label: 'Задано', tone: 'green' } : { label: 'Не задано', tone: 'red' },
        ...(source ? { tags: [{ label: SOURCE_LABEL[source], tone: 'gray' as const }] } : {}),
        comment: fromEnv ? 'Пароль прийшов з конфігу; форма його не перебиває.' : `Щонайменше ${MIN_PASSWORD_LENGTH} символів. Зміна — через Touch ID.`,
        actions: [
          menuItem('webui-password-edit', snapshot.passwordSet ? 'Змінити' : 'Задати', webUiAction('setPassword', {}), {
            variant: snapshot.passwordSet ? 'default' : 'accent',
            scope: 'mac',
            hint: MAC_ONLY_HINT,
            disabled: fromEnv,
            form: {
              title: 'Пароль Web UI',
              submit: 'Зберегти',
              fields: [
                {
                  name: 'password',
                  label: 'Новий пароль',
                  kind: 'password',
                  placeholder: `щонайменше ${MIN_PASSWORD_LENGTH} символів`,
                  required: true,
                  minLength: MIN_PASSWORD_LENGTH,
                },
                {
                  name: 'repeat',
                  label: 'Повторіть пароль',
                  kind: 'password',
                  required: true,
                  sameAs: 'password',
                  hint: 'Після «Зберегти» Mac попросить Touch ID.',
                },
              ],
            },
          }),
        ],
      },
      jwtKeyNode(snapshot),
    ],
  };
}

/** Ключ JWT: підписує квитки входу у Web UI (через relay). Одне поле — форма в рядку, зміна через Touch ID. */
function jwtKeyNode(snapshot: WebUiSnapshot): UiNode {
  const { configured, source } = snapshot.jwtKey;
  const fromEnv = source === 'env' || source === 'envify';
  return {
    id: 'webui-jwt-key',
    type: 'item',
    title: 'Ключ JWT',
    icon: { symbol: 'signature', tone: 'indigo' },
    status: configured ? { label: 'Задано', tone: 'green' } : { label: 'Не задано', tone: 'gray' },
    ...(source ? { tags: [{ label: SOURCE_LABEL[source], tone: 'gray' as const }] } : {}),
    comment: fromEnv ? 'Ключ прийшов з конфігу; форма його не перебиває.' : 'Підписує квитки входу у Web UI через relay. Зміна — через Touch ID.',
    actions: [
      menuItem('webui-jwt-key-edit', configured ? 'Змінити' : 'Задати', webUiAction('setJwtKey', {}), {
        variant: configured ? 'default' : 'accent',
        scope: 'mac',
        hint: MAC_ONLY_HINT,
        disabled: fromEnv,
        form: { title: 'Ключ JWT', submit: 'Зберегти', fields: [{ name: 'key', label: 'Новий ключ', kind: 'password', placeholder: 'ключ HS256', required: true }] },
      }),
    ],
  };
}

/** «Сесії · N»: один список від сервера; вигляд «Вкладки» (канал › шлях) чи «Список» обирає й памʼятає клієнт. */
function sessionsSection(sortNode: UiNode): UiNode {
  return {
    id: 'webui-sessions',
    type: 'section',
    title: 'Сесії',
    bind: { props: { title: 'live.webui.sessions.title' } },
    children: [
      sortNode,
      {
        id: 'webui-sessions-list',
        type: 'items',
        items: [],
        empty: 'Зараз ніхто не увійшов.',
        groupBy: {
          by: 'data.channel',
          labels: CHANNEL_TITLES,
          values: Object.keys(CHANNEL_TITLES),
          counts: true,
          then: { by: 'data.path', labels: Object.fromEntries(Object.values(PLACES).map((place) => [place.path, place.pathTitle])) },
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
  expires: (a, b) => a.expiresAt.localeCompare(b.expiresAt),
};

/** `live.webui.sessions`: заголовок з кількістю і записи в порядку з налаштування; вхід і вихід — патчі за `id`. */
export function sessionsLive(sessions: WebUiSessionRow[], sort: WebUiSessionsSort): { title: string; items: UiItemEntry[] } {
  const items = [...sessions].sort(SORTS[sort] ?? SORTS.active).map((session): UiItemEntry => {
    const place = PLACES[session.via] ?? PLACES.local!;
    const channel = CHANNEL_TITLES[place.channel] ?? place.channel;
    return {
      id: `webui-session-${session.id}`,
      title: session.deviceName,
      icon: { symbol: 'person.badge.key.fill', tone: 'accent' },
      status: { label: 'Активна', tone: 'green' },
      comment: `Запит ${formatWhen(session.lastActiveAt)} · згасне ${formatWhen(session.expiresAt)}, якщо не буде запитів`,
      data: { channel: place.channel, path: place.path, place: channel === place.pathTitle ? channel : `${channel} › ${place.pathTitle}` },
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
