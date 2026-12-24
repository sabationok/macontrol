import { defineProps, showUnless, showWhen, WEB_UI_PAIR_PAGE } from '@macontrol/contracts';
import type { StatePath, UiItem, UiItems, UiNode, UiPage, UiQr, UiRow, UiTabs } from '@macontrol/contracts';
import { WEB_UI_DEVICES_PAGE, WEB_UI_MODULE } from '../constants/web-ui';
import { PAIRING_CHANNELS, type PairingChannel } from '../constants/pairing-channels';
import { webUiAction } from '../helpers/web-ui-action';

/** Шлях у `webui.view.devices.<канал>` (`devicesView`). */
const devicesPath = (channel: PairingChannel, key: string): StatePath => `${WEB_UI_MODULE}.view.devices.${channel.mode}.${key}`;
/** Шлях у `webui.view.pairing.<канал>`: посилання з кодом, лише Mac. */
const pairingPath = (channel: PairingChannel, key: string): StatePath => `${WEB_UI_MODULE}.view.pairing.${channel.mode}.${key}`;

/**
 * «Пристрої»: фільтр каналу (Local | Private Networks | Proxy) вгорі прилипає і керує всім нижче — QR для нового пристрою,
 * сполучені пристрої і запити цього каналу. QR, код і відповідь на запит — лише на Mac (scope mac): одноразовий код
 * з Mac не виходить, а сполучений пристрій не керує іншими. Лише структура: стан каналу, код, пристрої й запити — з
 * `webui.view.devices` / `webui.view.pairing` (`devicesView`).
 */
export function buildDevicesPage(): UiPage {
  return {
    id: WEB_UI_DEVICES_PAGE,
    module: WEB_UI_MODULE,
    title: 'Пристрої',
    icon: { symbol: 'laptopcomputer.and.iphone', tone: 'gray' },
    group: 'modules',
    scope: 'local',
    children: [
      {
        id: 'channel',
        type: 'tabs',
        sticky: true,
        value: 'local',
        bind: defineProps<UiTabs>({ value: `${WEB_UI_MODULE}.view.channel` }),
        tabs: PAIRING_CHANNELS.map((channel) => ({ id: channel.mode, label: channel.tab, children: channelNodes(channel) })),
      },
    ],
  };
}

function channelNodes(channel: PairingChannel): UiNode[] {
  return [
    {
      id: `${channel.mode}.provider`,
      type: 'section',
      children: [
        {
          id: `${channel.mode}.provider.bar`,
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
      id: `${channel.mode}.paired`,
      type: 'section',
      title: 'Сполучені пристрої',
      children: [itemsNode(`${channel.mode}.paired.list`, devicesPath(channel, 'paired'), 'У цьому каналі пристроїв немає.')],
    },
    {
      id: `${channel.mode}.requests`,
      type: 'section',
      title: 'Запити на сполучення',
      footer: 'Пристрій відкрив посилання з QR або попросив код і чекає. Для коду звір його з екраном пристрою. Токен пристрій отримає лише після «Дозволити».',
      children: [itemsNode(`${channel.mode}.requests.list`, devicesPath(channel, 'requests'), 'Запитів немає.')],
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
  const id = `${channel.mode}.pair`;
  const url = pairingPath(channel, 'url');
  const linked = showUnless(url, 'null');
  const children: UiNode[] = [
    { id: `${id}.qr`, type: 'qr', value: '', show: linked, bind: defineProps<UiQr>({ value: url, expiresAt: pairingPath(channel, 'expiresAt') }) },
    {
      id: `${id}.code`,
      type: 'row',
      label: 'Код діє',
      show: linked,
      hint: 'Код одноразовий. Токен пристрій отримає лише після «Дозволити».',
      bind: defineProps<UiRow>({ countdownTo: pairingPath(channel, 'expiresAt') }),
      control: {
        type: 'button',
        button: { id: `${id}.code.new`, label: 'Новий код', variant: 'plain', action: webUiAction('newPairingCode', {}) },
      },
    },
    { id: `${id}.link`, type: 'item', title: 'Посилання', show: linked, bind: defineProps<UiItem>({ copy: pairingPath(channel, 'copy') }) },
    // Немає каналу — немає й QR: на його місці видна картка з причиною, а не сірий рядок.
    {
      id: `${id}.none`,
      type: 'item',
      title: 'QR для сполучення',
      icon: { symbol: 'qrcode', tone: 'gray' },
      show: showWhen(url, 'null'),
      bind: defineProps<UiItem>({ status: pairingPath(channel, 'status'), comment: pairingPath(channel, 'comment') }),
    },
  ];
  // Web UI: вузли QR лише на Mac; браузер відкриває свою сторінку з QR і посиланням для точки, з якої його відкрито.
  const web: UiNode = {
    id: `${id}.open`,
    type: 'item',
    title: 'QR і посилання',
    icon: { symbol: 'qrcode', tone: 'gray' },
    comment: 'Для нового пристрою, з тієї ж мережі, що й цей браузер.',
    open: WEB_UI_PAIR_PAGE,
    scope: 'web',
  };
  return {
    id,
    type: 'section',
    title: 'Сполучити новий',
    children: [...children.map((node) => ({ ...node, scope: 'mac' as const })), web],
  };
}
