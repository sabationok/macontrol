import type { DevicePairingMode } from '@macontrol/contracts';
import { describeUserAgent } from '../../devices';

const VIA_LABELS: Record<DevicePairingMode, string> = {
  local: 'LAN',
  tailnet: 'Tailscale',
  remote: 'віддалено',
};

/** Коротка назва пристрою для кнопки: своя назва, а без неї — за User-Agent. */
export function deviceName(device: { label: string | null; userAgent: string | null }): string {
  return device.label ?? describeUserAgent(device.userAgent);
}

/** Шлях, яким пристрій сполучили: LAN, Tailscale або віддалено. */
export function describeDeviceVia(via: DevicePairingMode): string {
  return VIA_LABELS[via];
}
