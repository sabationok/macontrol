import type { SecretSource, UiNode, UiPage } from '@macontrol/contracts';
import { menuItem } from '../../modules/helpers/menu-item';
import { MAC_ONLY_HINT, WEB_UI_MODULE } from '../constants/web-ui';
import { webUiAction } from '../helpers/web-ui-action';
import type { WebStoreState } from '../../web-store';
import type { WebUiRemoteStore, WebUiSnapshot } from '../types/web-ui-snapshot.types';

/**
 * «Мережі»: довірені мережі (у них сервер відповідає не лише цьому Mac) і Upstash, через який стан бачить Vercel.
 * Довіра — за MAC роутера з реєстру мереж, не за назвою Wi-Fi; деталі мережі — на її сторінці в «Трафік → Мережі».
 */
export function buildNetworksPage(snapshot: WebUiSnapshot): UiPage {
  const { current, currentSsid, trusted } = snapshot.networks;
  const networks: UiNode[] = [];
  if (current && !current.trusted) {
    networks.push({
      id: 'webui-network-current',
      type: 'item',
      title: current.title,
      icon: { symbol: 'wifi', tone: 'accent' },
      status: { label: 'Не довірена', tone: 'gray' },
      comment: 'Зараз тут',
      actions: [
        menuItem('webui-network-add', 'Додати', webUiAction('addNetwork', { id: current.id }), {
          variant: 'accent',
          scope: 'mac',
          hint: MAC_ONLY_HINT,
        }),
      ],
    });
  } else if (!current && currentSsid) {
    networks.push({
      id: 'webui-network-current',
      type: 'item',
      title: currentSsid,
      icon: { symbol: 'wifi', tone: 'gray' },
      status: { label: 'Не довірена', tone: 'gray' },
      comment: 'Зараз тут · роутера ще не видно, довірити поки не можна',
      actions: [menuItem('webui-network-add', 'Додати', webUiAction('addNetwork', {}), { variant: 'accent', scope: 'mac', hint: MAC_ONLY_HINT, disabled: true })],
    });
  }
  trusted.forEach((network) => {
    networks.push({
      id: `webui-network-${network.id}`,
      type: 'item',
      title: network.title,
      icon: { symbol: 'checkmark.shield.fill', tone: 'green' },
      status: { label: 'Довірена', tone: 'green' },
      ...(network.id === current?.id ? { comment: 'Зараз тут' } : {}),
      actions: [
        menuItem(`webui-network-remove-${network.id}`, 'Прибрати', webUiAction('removeNetwork', { id: network.id }), {
          variant: 'danger',
          scope: 'mac',
          hint: MAC_ONLY_HINT,
          confirm: {
            title: 'Прибрати мережу?',
            text: 'Поза довіреними мережами сервер відповідатиме лише цьому Mac.',
            ok: 'Прибрати',
          },
        }),
      ],
    });
  });
  if (!networks.length) networks.push({ id: 'webui-networks-empty', type: 'text', text: 'Довірених мереж немає.', tone: 'gray' });
  return {
    id: 'webui-networks',
    module: WEB_UI_MODULE,
    title: 'Мережі',
    icon: { symbol: 'wifi', tone: 'accent' },
    group: 'modules',
    scope: 'local',
    children: [
      {
        id: 'webui-trusted',
        type: 'section',
        title: 'Довірені мережі',
        footer: `Поза довіреними мережами сервер відповідає тільки цьому Mac. Мережу впізнаю за роутером, не за назвою Wi-Fi. ${MAC_ONLY_HINT}`,
        children: networks,
      },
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
    id: 'webui-remote-store',
    type: 'section',
    title: 'Remote KV Store',
    footer: 'Сюди сервер кладе живий стан для Web UI на Vercel. Історія і журнал лишаються на Mac.',
    children: [
      {
        id: 'webui-remote-store-upstash',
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
  error: { label: 'Не підключено', tone: 'red' },
};

/**
 * Сховище Web UI на Vercel: сервер підключає себе сам (свій префікс, згенерований пароль, токен). Тут лише стан і
 * зміна пароля префікса — у діалозі, лише на Mac. Значення пароля в дерево не йде.
 */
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
          { name: 'password', label: 'Новий пароль', kind: 'password', placeholder: 'щонайменше 12 символів', required: true },
          { name: 'repeat', label: 'Ще раз', kind: 'password', required: true },
        ],
      },
    }),
  ];
  if (store.status === 'error') {
    actions.push(menuItem('webui-web-store-reconnect', 'Підключити знову', webUiAction('reconnectStore', {}), { scope: 'mac', hint: MAC_ONLY_HINT }));
  }
  return {
    id: 'webui-web-store',
    type: 'section',
    title: 'Сховище Web UI',
    footer: 'Сервер сам створює свій префікс на сайті й генерує пароль; він зберігається на цьому Mac. Новий пароль сайт приймає одразу за токеном сервера.',
    children: [
      {
        id: 'webui-web-store-prefix',
        type: 'item',
        title: store.prefix,
        icon: { symbol: 'tray.full.fill', tone: 'indigo' },
        status: WEB_STORE_STATUS[store.status],
        ...(site ? { tags: [{ label: site, tone: 'gray' as const }] } : {}),
        comment: store.error ?? (store.status === 'connected' ? 'Токен отримано.' : site ? 'Префікс на сайті.' : 'Для цього stage сайту немає.'),
        actions,
      },
    ],
  };
}
