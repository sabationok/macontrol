import type { DevicePairing, DevicesSnapshot, UiItemEntry, UiStatusBadge } from '@macontrol/contracts';
import { menuItem } from '../../modules/helpers/menu-item';
import { MAC_ONLY_HINT } from '../constants/web-ui';
import { PAIRING_CHANNELS, PAIRING_UNAVAILABLE, PAIRING_UNAVAILABLE_FALLBACK, type PairingChannel } from '../constants/pairing-channels';
import { formatWhen } from './format-when';
import { webUiAction } from './web-ui-action';

/** Канал на «Пристроях»: стан провайдера, сполучені пристрої і запити (`live.webui.devices.<канал>`). */
interface ChannelLive {
  status: UiStatusBadge;
  comment: string;
  paired: UiItemEntry[];
  requests: UiItemEntry[];
}

/** Посилання з кодом каналу (`live.webui.pairing.<канал>`, лише Mac): QR, відлік і причина, коли його немає. */
interface PairingLive {
  url: string | null;
  expiresAt: string | null;
  copy: { value: string } | null;
  status: UiStatusBadge;
  comment: string;
}

/**
 * Посилання сполучення несе код, тому картинки QR з сервісу тут немає: клієнти малюють QR самі.
 * `live.webui.devices` і `live.webui.pairing` для сторінки «Пристрої»: що змінюється, поки сервер працює (пристрої,
 * запити, код і його посилання, чи канал доступний). Сторінка лише підписана на ці шляхи.
 */
export function devicesLive(snapshot: DevicesSnapshot): { channel: string; devices: Record<string, ChannelLive>; pairing: Record<string, PairingLive> } {
  const devices: Record<string, ChannelLive> = {};
  const pairing: Record<string, PairingLive> = {};
  for (const channel of PAIRING_CHANNELS) {
    const link = snapshot.pairing[channel.mode];
    const unavailable = unavailableOf(link);
    devices[channel.mode] = {
      status: unavailable ? { label: unavailable.status, tone: 'gray' } : { label: 'Працює', tone: 'green' },
      comment: unavailable?.text ?? channel.hint,
      paired: pairedEntries(channel, snapshot),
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

function pairedEntries(channel: PairingChannel, snapshot: DevicesSnapshot): UiItemEntry[] {
  return snapshot.devices
    .filter((device) => device.via === channel.mode)
    .map((device) => ({
      id: `webui-device-${device.id}`,
      title: device.name,
      icon: { symbol: 'laptopcomputer.and.iphone', tone: 'gray' },
      status: { label: 'Сполучено', tone: 'green' },
      comment: `Сполучено ${formatWhen(device.createdAt)} · ${device.lastSeenAt ? `заходив ${formatWhen(device.lastSeenAt)}` : 'ще не заходив'}`,
      actions: [
        menuItem(`webui-device-revoke-${device.id}`, 'Відкликати', webUiAction('revokeDevice', { id: device.id }), {
          variant: 'danger',
          scope: 'mac',
          hint: MAC_ONLY_HINT,
          confirm: {
            title: 'Відкликати пристрій?',
            text: 'Пристрій одразу втратить доступ до Web UI. Щоб повернути, його доведеться сполучити знову.',
            ok: 'Відкликати',
          },
        }),
      ],
    }));
}

function requestEntries(channel: PairingChannel, snapshot: DevicesSnapshot): UiItemEntry[] {
  return snapshot.requests
    .filter((request) => request.via === channel.mode)
    .map((request) => ({
      id: `webui-pairing-request-${request.id}`,
      title: request.name,
      icon: { symbol: 'questionmark.circle', tone: 'orange' },
      status: { label: 'Чекає', tone: 'orange', pulse: true },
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
