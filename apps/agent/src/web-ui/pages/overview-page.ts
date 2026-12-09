import { defineProps } from '@macontrol/contracts';
import type { LiveValue, ServerWebInfo, UiItem, UiNode, UiPage, UiRow } from '@macontrol/contracts';
import { WEB_UI_ICON, WEB_UI_MODULE } from '../constants/web-ui';
import { formatWhen } from '../helpers/format-when';
import type { WebUiAddress } from '../types/web-ui-snapshot.types';

const SOURCE_LABEL = { published: 'Опублікована окремо', bundle: 'З аппки' } as const;

/** Адреси за каналом, як фільтр на «Пристроях»: Local, Private Networks, Proxy. */
const ADDRESS_SECTIONS = [
  {
    id: 'local',
    title: 'Local',
    ids: ['mac', 'lan'],
    footer: 'У локальній мережі сервер відповідає лише в довіреній Wi-Fi. Список мереж — на сторінці «Мережі».',
  },
  // Назву каналу й опис уже несе картка Tailscale: заголовок і футер секції їх не повторюють.
  { id: 'priv', title: 'Private Networks', ids: ['tailnet'] },
  { id: 'proxy', title: 'Proxy · Vercel', ids: ['vercel'], footer: 'Перегляд стану з будь-якої мережі; керування — через канали вище.' },
];

/**
 * `live.webui.addresses.<id>` (статус, адреса для копіювання, примітка) і `live.webui.build` (звідки збірка і коли
 * зібрана) для головної сторінки.
 */
export function overviewLive(addresses: WebUiAddress[], web: ServerWebInfo): Record<string, LiveValue> {
  return {
    addresses: Object.fromEntries(
      addresses.map((address) => [
        address.id,
        {
          // Адреса — лише для читання: URL іде в copy (кнопка «Копіювати»), на статусі — Працює / Недоступно.
          status: address.url ? { label: 'Працює', tone: 'green' } : { label: 'Недоступно', tone: 'gray' },
          copy: address.url ? { value: address.url } : null,
          comment: address.note,
        },
      ]),
    ),
    build: {
      value: web.source ? SOURCE_LABEL[web.source] : 'Збірки немає',
      hint: web.builtAt ? `Зібрано ${formatWhen(web.builtAt)}` : null,
    },
  };
}

/**
 * Головна сторінка модуля: за якими адресами відкривається Web UI і яку його збірку віддає сервер. Набір адрес
 * (`addresses`) і їхні назви сталі; стан, URL і збірка — з `live.webui.*` (`overviewLive`).
 * `heartbeat` — перемикач «Пульс для Vercel» (налаштування модуля): стоїть у секції Vercel, бо пульс лише для неї.
 */
export function buildOverviewPage(addresses: WebUiAddress[], heartbeat: UiNode): UiPage {
  const nodes: UiItem[] = addresses.map((address) => {
    const path = (key: string): `live.webui.${string}` => `live.${WEB_UI_MODULE}.addresses.${address.id}.${key}`;
    return {
      id: `webui-address-${address.id}`,
      type: 'item',
      title: address.label,
      icon: { symbol: address.symbol, tone: 'accent' },
      status: { label: 'Недоступно', tone: 'gray' },
      bind: defineProps<UiItem>({ status: path('status'), copy: path('copy'), comment: path('comment') }),
    };
  });
  return {
    id: WEB_UI_MODULE,
    module: WEB_UI_MODULE,
    title: 'Web UI',
    icon: WEB_UI_ICON,
    group: 'modules',
    // Адреси, сесії й пристрої — справа адміна: через Vercel не віддаємо.
    scope: 'local',
    children: [
      ...ADDRESS_SECTIONS.map((section): UiNode => ({
        id: `webui-addresses-${section.id}`,
        type: 'section',
        title: section.title,
        footer: section.footer,
        children: [
          ...nodes.filter((node) => section.ids.some((id) => node.id === `webui-address-${id}`)),
          ...(section.id === 'proxy' ? [heartbeat] : []),
        ],
      })).filter((node) => node.type === 'section' && node.children.length > 0),
      {
        id: 'webui-build',
        type: 'section',
        title: 'Збірка',
        footer: 'Нову збірку публікує scripts/publish-web-local.sh: сервер віддає її одразу. Без публікації — збірка з аппки.',
        children: [
          {
            id: 'webui-build-source',
            type: 'row',
            label: 'Звідки',
            value: 'Збірки немає',
            icon: { symbol: 'shippingbox.fill', tone: 'indigo' },
            bind: defineProps<UiRow>({ value: `live.${WEB_UI_MODULE}.build.value`, hint: `live.${WEB_UI_MODULE}.build.hint` }),
          },
        ],
      },
    ],
  };
}
