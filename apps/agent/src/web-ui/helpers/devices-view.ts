import { pageRoute, type DeviceInfo, type DevicePairing, type DevicesSnapshot, type UiControl, type UiItemEntry, type UiMenuItem, type UiStatusBadge } from '@macontrol/contracts';
import { menuItem } from '../../modules/helpers/menu-item';
import { describeUserAgent } from '../../devices/helpers/describe-user-agent';
import type { PairingAdapter } from '../../devices/types/pairing-adapter.types';
import { MAC_ONLY_HINT } from '../constants/web-ui';
import { DEVICE_PAGE, DEVICE_PARAMS } from '../constants/device-page';
import { PAIRING_CHANNELS, PAIRING_UNAVAILABLE, PAIRING_UNAVAILABLE_FALLBACK, type PairingChannel } from '../constants/pairing-channels';
import { formatWhen } from './format-when';
import { webUiAction } from './web-ui-action';

/** Канал на «Пристроях»: стан провайдера, сполучені пристрої і запити (`webui.view.devices.<канал>`). */
interface ChannelLive {
  status: UiStatusBadge;
  comment: string;
  paired: UiItemEntry[];
  requests: UiItemEntry[];
}

/** Посилання з кодом каналу (`webui.view.pairing.<канал>`, лише Mac): QR, відлік і причина, коли його немає. */
interface PairingLive {
  url: string | null;
  expiresAt: string | null;
  copy: { value: string } | null;
  status: UiStatusBadge;
  comment: string;
}

/** Ім'я профілю мессенджера для підпису пристрою («@username» або ім'я); null — профілю немає. */
export type ProfileName = (adapter: PairingAdapter, externalId: number) => string | null;

/**
 * Посилання сполучення несе код, тому картинки QR з сервісу тут немає: клієнти малюють QR самі.
 * `webui.view.devices` і `webui.view.pairing` для сторінки «Пристрої»: що змінюється, поки сервер працює (пристрої,
 * запити, код і його посилання, чи канал доступний). Сторінка лише підписана на ці шляхи.
 */
export function devicesView(
  snapshot: DevicesSnapshot,
  profileName: ProfileName,
): { channel: string; devices: Record<string, ChannelLive>; pairing: Record<string, PairingLive> } {
  const devices: Record<string, ChannelLive> = {};
  const pairing: Record<string, PairingLive> = {};
  for (const channel of PAIRING_CHANNELS) {
    const link = snapshot.pairing[channel.mode];
    const unavailable = unavailableOf(link);
    devices[channel.mode] = {
      status: unavailable ? { label: unavailable.status, tone: 'gray' } : { label: 'Працює', tone: 'green' },
      comment: unavailable?.text ?? channel.hint,
      paired: pairedEntries(channel, snapshot, profileName),
      requests: requestEntries(channel, snapshot),
    };
    pairing[channel.mode] = {
      url: link.url,
      expiresAt: 'expiresAt' in link ? link.expiresAt : null,
      copy: link.url ? { value: link.url } : null,
      status: { label: unavailable?.status ?? PAIRING_UNAVAILABLE_FALLBACK.status, tone: 'orange' },
      comment: unavailable?.text ?? PAIRING_UNAVAILABLE_FALLBACK.text,
    };
  }
  // Фільтр відкривається на першому каналі, що зараз дає посилання.
  const channel = PAIRING_CHANNELS.find((item) => snapshot.pairing[item.mode].url)?.mode ?? 'local';
  return { channel, devices, pairing };
}

function unavailableOf(link: DevicePairing): { status: string; text: string } | null {
  if (!('reason' in link) || !link.reason) return null;
  return PAIRING_UNAVAILABLE[link.reason] ?? PAIRING_UNAVAILABLE_FALLBACK;
}

/**
 * Рядок пристрою: назва (власна або з User-Agent) і значок «Керування» / «Перегляд» у заголовку. Перемикач «Керування»
 * один на всіх клієнтах, зі scope mac: у вебі він вимкнений з підказкою. Підпис: якщо назву дав власник — браузер, далі
 * «через @username» з профілю мессенджера, що сполучив пристрій.
 */
function pairedEntries(channel: PairingChannel, snapshot: DevicesSnapshot, profileName: ProfileName): UiItemEntry[] {
  return snapshot.devices
    .filter((device) => device.via === channel.mode)
    .map((device) => {
      const browser = describeUserAgent(device.userAgent);
      const profile = device.pairedBy && device.pairedBy !== 'mac' && device.pairedBy !== 'local' && device.externalId != null
        ? profileName(device.pairedBy, device.externalId)
        : null;
      const subtitle = [device.label ? browser : null, profile ? `через ${profile}` : null].filter(Boolean).join(' · ');
      return {
        id: `webui-device-${device.id}`,
        title: device.name,
        subtitle: subtitle || undefined,
        icon: { symbol: 'laptopcomputer.and.iphone', tone: 'gray' },
        status: deviceAccessBadge(device),
        control: deviceControl(device),
        comment: `Сполучено ${formatWhen(device.createdAt)} · ${device.lastSeenAt ? `заходив ${formatWhen(device.lastSeenAt)}` : 'ще не заходив'}`,
        open: pageRoute(DEVICE_PAGE, DEVICE_PARAMS, { id: device.id }),
        actions: [deviceRevokeAction(device)],
      };
    });
}

/** Значок «Керування» / «Перегляд» у заголовку рядка і на сторінці пристрою. */
export function deviceAccessBadge(device: DeviceInfo): UiStatusBadge {
  return device.controlAllowedAt != null ? { label: 'Керування', tone: 'green' } : { label: 'Перегляд', tone: 'gray' };
}

/**
 * Перемикач «Керування» пристрою: один на всіх клієнтах, зі scope mac. У вебі він вимкнений з підказкою; сервер
 * однаково відмовляє. Спільний для списку «Пристроїв» і сторінки пристрою.
 */
export function deviceControl(device: DeviceInfo): UiControl {
  return {
    type: 'switch',
    value: device.controlAllowedAt != null,
    scope: 'mac',
    hint: MAC_ONLY_HINT,
    on: webUiAction('setDeviceControl', { id: device.id, allowed: true }),
    off: webUiAction('setDeviceControl', { id: device.id, allowed: false }),
  };
}

/** «Відкликати» пристрою з підтвердженням; спільна для списку і сторінки пристрою. */
export function deviceRevokeAction(device: DeviceInfo): UiMenuItem {
  return menuItem(`webui-device-revoke-${device.id}`, 'Відкликати', webUiAction('revokeDevice', { id: device.id }), {
    variant: 'danger',
    scope: 'mac',
    hint: MAC_ONLY_HINT,
    confirm: {
      title: 'Відкликати пристрій?',
      text: 'Пристрій одразу втратить доступ до Web UI. Щоб повернути, його доведеться сполучити знову.',
      ok: 'Відкликати',
    },
  });
}

function requestEntries(channel: PairingChannel, snapshot: DevicesSnapshot): UiItemEntry[] {
  return snapshot.requests
    .filter((request) => request.via === channel.mode)
    .map((request) => ({
      id: `webui-pairing-request-${request.id}`,
      title: request.name,
      icon: { symbol: 'questionmark.circle', tone: 'orange' },
      status: { label: 'Чекає', tone: 'orange', pulse: true },
      subtitle: request.claimedBy
        ? `Просить ${request.claimedBy.username ? `@${request.claimedBy.username}` : request.claimedBy.name}`
        : undefined,
      comment: `${request.code ? `Код ${request.code}: звір з екраном пристрою. ` : ''}Запит ${formatWhen(request.createdAt)} · згасне ${formatWhen(request.expiresAt)}`,
      actions: [
        menuItem(`webui-pairing-allow-${request.id}`, 'Дозволити', webUiAction('approvePairing', { id: request.id }), {
          variant: 'accent',
          scope: 'mac',
          auth: 'touchId',
          hint: MAC_ONLY_HINT,
        }),
        menuItem(`webui-pairing-deny-${request.id}`, 'Відхилити', webUiAction('denyPairing', { id: request.id }), {
          variant: 'danger',
          scope: 'mac',
          hint: MAC_ONLY_HINT,
        }),
      ],
    }));
}
