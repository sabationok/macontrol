import { defineProps, showUnless, showWhen } from '@macontrol/contracts';
import type { StatePath, UiItem, UiItems, UiNode, UiPage, UiQr, UiRow, UiTabs } from '@macontrol/contracts';
import { WEB_UI_MODULE } from '../constants/web-ui';
import { PAIRING_CHANNELS, type PairingChannel } from '../constants/pairing-channels';
import { webUiAction } from '../helpers/web-ui-action';

/** Шлях у `live.webui.devices.<канал>` (`devicesLive`). */
const devicesPath = (channel: PairingChannel, key: string): StatePath => `live.${WEB_UI_MODULE}.devices.${channel.mode}.${key}`;
/** Шлях у `live.webui.pairing.<канал>`: посилання з кодом, лише Mac. */
const pairingPath = (channel: PairingChannel, key: string): StatePath => `live.${WEB_UI_MODULE}.pairing.${channel.mode}.${key}`;

/**
 * «Пристрої»: фільтр каналу (Local | Private Networks | Proxy) вгорі прилипає і керує всім нижче — QR для нового пристрою,
 * сполучені пристрої і запити цього каналу. QR, код і відповідь на запит — лише на Mac (scope mac): одноразовий код
 * з Mac не виходить, а сполучений пристрій не керує іншими. Лише структура: стан каналу, код, пристрої й запити — з
 * `live.webui.devices` / `live.webui.pairing` (`devicesLive`).
 */
export function buildDevicesPage(): UiPage {
  return {
    id: 'webui-devices',
    module: WEB_UI_MODULE,
    title: 'Пристрої',
    icon: { symbol: 'laptopcomputer.and.iphone', tone: 'gray' },
    group: 'modules',
    scope: 'local',
    children: [
      {
        id: 'webui-devices-channel',
        type: 'tabs',
        sticky: true,
        value: 'local',
        bind: defineProps<UiTabs>({ value: `live.${WEB_UI_MODULE}.channel` }),
        tabs: PAIRING_CHANNELS.map((channel) => ({ id: channel.mode, label: channel.tab, children: channelNodes(channel) })),
      },
    ],
  };
}

function channelNodes(channel: PairingChannel): UiNode[] {
  return [
    {
      id: `webui-devices-${channel.mode}-provider`,
      type: 'section',
      children: [
        {
          id: `webui-devices-${channel.mode}-provider-bar`,
          type: 'item',
          title: channel.provider,
          icon: channel.icon,
          comment: channel.hint,
          bind: defineProps<UiItem>({ status: devicesPath(channel, 'status'), comment: devicesPath(channel, 'comment') }),
        },
      ],
    },
    pairingSection(channel),
    {
      id: `webui-devices-${channel.mode}-paired`,
      type: 'section',
      title: 'Сполучені пристрої',
      children: [itemsNode(`webui-devices-${channel.mode}-paired-list`, devicesPath(channel, 'paired'), 'У цьому каналі пристроїв немає.')],
    },
    {
      id: `webui-devices-${channel.mode}-requests`,
      type: 'section',
      title: 'Запити на сполучення',
      footer: 'Пристрій відкрив посилання з QR і чекає. Токен він отримає лише після «Дозволити».',
      children: [itemsNode(`webui-devices-${channel.mode}-requests-list`, devicesPath(channel, 'requests'), 'Запитів немає.')],
    },
  ];
}

function itemsNode(id: string, path: StatePath, empty: string): UiItems {
  return { id, type: 'items', items: [], empty, bind: defineProps<UiItems>({ items: path }) };
}

/**
 * «Сполучити новий»: QR, відлік коду з «Новий код» і посилання, поки канал дає посилання; без нього — картка з
 * причиною на місці QR. Що видно, перемикає `show` за `url` у стейті. Лише на Mac.
 */
function pairingSection(channel: PairingChannel): UiNode {
  const id = `webui-devices-${channel.mode}-pair`;
  const url = pairingPath(channel, 'url');
  const linked = showUnless(url, 'null');
  const children: UiNode[] = [
    { id: `${id}-qr`, type: 'qr', value: '', show: linked, bind: defineProps<UiQr>({ value: url, expiresAt: pairingPath(channel, 'expiresAt') }) },
    {
      id: `${id}-code`,
      type: 'row',
      label: 'Код діє',
      show: linked,
      bind: defineProps<UiRow>({ countdownTo: pairingPath(channel, 'expiresAt') }),
      control: {
        type: 'button',
        button: { id: `${id}-new-code`, label: 'Новий код', variant: 'plain', action: webUiAction('newPairingCode', {}) },
      },
    },
    { id: `${id}-link`, type: 'item', title: 'Посилання', show: linked, bind: defineProps<UiItem>({ copy: pairingPath(channel, 'copy') }) },
    // Немає каналу — немає й QR: на його місці видна картка з причиною, а не сірий рядок.
    {
      id: `${id}-none`,
      type: 'item',
      title: 'QR для сполучення',
      icon: { symbol: 'qrcode', tone: 'gray' },
      show: showWhen(url, 'null'),
      bind: defineProps<UiItem>({ status: pairingPath(channel, 'status'), comment: pairingPath(channel, 'comment') }),
    },
  ];
  return {
    id,
    type: 'section',
    title: 'Сполучити новий',
    scope: 'mac',
    footer: 'Код одноразовий. Токен пристрій отримає лише після «Дозволити».',
    children,
  };
}
