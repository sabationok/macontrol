import type { SecretSource, UiNode, UiPage } from '@macontrol/contracts';
import { menuItem } from '../../modules/helpers/menu-item';
import { MAC_ONLY_HINT, WEB_UI_MODULE, WEB_UI_NETWORKS_PAGE } from '../constants/web-ui';
import { webUiAction } from '../helpers/web-ui-action';
import { formatClock } from '../../mac-sessions/helpers/format-clock';
import type { WebStoreState } from '../../web-store';
import { WEB_STORE_MIN_PASSWORD } from '../../web-store/constants/web-store';
import type { WebUiRemoteStore, WebUiSnapshot } from '../types/web-ui-snapshot.types';

/**
 * «Мережі»: сховища, через які стан бачить Web UI на Vercel (власне сховище і Upstash). «Довірених мереж» більше немає
 * (owner, 2026-12-10); мережі з видом і вартістю — на сторінці «Трафік → Мережі».
 */
export function buildNetworksPage(snapshot: WebUiSnapshot): UiPage {
  return {
    id: WEB_UI_NETWORKS_PAGE,
    module: WEB_UI_MODULE,
    title: 'Мережі',
    icon: { symbol: 'wifi', tone: 'accent' },
    group: 'modules',
    scope: 'local',
    children: [
      webStoreSection(snapshot.webStore),
      remoteStoreSection(snapshot.remoteStore),
    ],
  };
}

const SOURCE_LABEL: Record<Exclude<SecretSource, null>, string> = {
  env: 'з process.env',
  envify: 'з Envify',
  file: 'збережено на цьому Mac',
};

/**
 * Remote KV Store: куди сервер кладе живий стан для Web UI на Vercel. Бекенд поки один — Upstash REST (URL + токен),
 * тому вибору бекенда немає. Ключі задаються формою і пишуться сервером; значення в дерево не йдуть.
 */
function remoteStoreSection(store: WebUiRemoteStore): UiNode {
  const fromEnv = store.source === 'env' || store.source === 'envify';
  return {
    id: 'remote-store',
    type: 'section',
    title: 'Remote KV Store',
    footer: 'Сюди сервер кладе живий стан для Web UI на Vercel. Історія і журнал лишаються на Mac.',
    children: [
      {
        id: 'remote-store.upstash',
        type: 'item',
        title: 'Upstash',
        icon: { symbol: 'externaldrive.connected.to.line.below.fill', tone: 'indigo' },
        status: store.configured ? { label: 'Підключено', tone: 'green' } : { label: 'Не підключено', tone: 'gray' },
        ...(store.source ? { tags: [{ label: SOURCE_LABEL[store.source], tone: 'gray' as const }] } : {}),
        comment: fromEnv ? 'Ключі прийшли з конфігу; форма їх не перебиває.' : 'REST URL і токен з консолі Upstash.',
        actions: [
          menuItem('webui-remote-store-edit', store.configured ? 'Змінити' : 'Підключити', webUiAction('setRemoteStore', {}), {
            variant: store.configured ? 'default' : 'accent',
            scope: 'mac',
            hint: MAC_ONLY_HINT,
            disabled: fromEnv,
            form: {
              title: 'Upstash',
              submit: 'Зберегти',
              fields: [
                { name: 'url', label: 'REST URL', kind: 'url', placeholder: 'https://….upstash.io', required: true },
                { name: 'token', label: 'REST токен', kind: 'password', placeholder: store.configured ? 'задано, лишити' : 'токен з консолі Upstash' },
              ],
            },
          }),
        ],
      },
    ],
  };
}

const WEB_STORE_STATUS: Record<WebStoreState['status'], { label: string; tone: 'green' | 'gray' | 'orange' | 'red' }> = {
  off: { label: 'Немає для цього stage', tone: 'gray' },
  connecting: { label: 'Підключення…', tone: 'orange' },
  connected: { label: 'Підключено', tone: 'green' },
  retrying: { label: 'Повтор підключення', tone: 'orange' },
};

/** Збій підключення — `off` з причиною (`error`): червоним «Не підключено», а не «Немає для цього stage». */
const WEB_STORE_FAILED = { label: 'Не підключено', tone: 'red' } as const;

/**
 * Сховище Web UI на Vercel: сервер підключає себе сам (свій префікс, згенерований пароль, токен). Тут лише стан і
 * зміна пароля префікса — у діалозі, лише на Mac. Значення пароля в дерево не йде.
 */
/** «Повтор 2 з 5 о 19:58: <причина>» поки йде автоповтор; інакше null. */
function retryComment(store: WebStoreState): string | null {
  if (store.status !== 'retrying' || !store.retry) return null;
  const at = new Date(store.retry.at);
  const when = Number.isNaN(at.getTime()) ? '' : ` о ${formatClock(at)}`;
  return `Повтор ${store.retry.attempt} з ${store.retry.of}${when}${store.error ? `: ${store.error}` : ''}`;
}

function webStoreSection(store: WebStoreState): UiNode {
  const site = store.site?.replace(/^https:\/\//, '') ?? null;
  const actions = [
    menuItem('webui-web-store-password', 'Змінити пароль', webUiAction('setStorePassword', {}), {
      variant: store.needsOwner ? 'accent' : 'default',
      scope: 'mac',
      hint: MAC_ONLY_HINT,
      disabled: store.status === 'off',
      form: {
        title: 'Пароль префікса',
        submit: 'Зберегти',
        fields: [
          { name: 'password', label: 'Новий пароль', kind: 'password', required: true, minLength: WEB_STORE_MIN_PASSWORD },
          { name: 'repeat', label: 'Ще раз', kind: 'password', required: true },
        ],
      },
    }),
  ];
  if ((store.status === 'off' && store.error) || store.status === 'retrying') {
    actions.push(menuItem('webui-web-store-reconnect', 'Підключити знову', webUiAction('reconnectStore', {})));
  }
  return {
    id: 'web-store',
    type: 'section',
    title: 'Сховище Web UI',
    footer: 'Сервер сам створює свій префікс на сайті й генерує пароль; він зберігається на цьому Mac.',
    children: [
      {
        id: 'web-store.prefix',
        type: 'item',
        title: store.prefix,
        icon: { symbol: 'tray.full.fill', tone: 'indigo' },
        status: store.status === 'off' && store.error ? WEB_STORE_FAILED : WEB_STORE_STATUS[store.status],
        ...(site ? { tags: [{ label: site, tone: 'gray' as const }] } : {}),
        comment: retryComment(store) ?? store.error ?? (store.status === 'connected' ? 'Токен отримано.' : site ? 'Префікс на сайті.' : 'Для цього stage сайту немає.'),
        actions,
      },
    ],
  };
}
