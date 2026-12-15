import type { DeviceKey } from '@macontrol/channel';

const SERVER_KEY = 'macontrol:serverKey';
const DEVICE_KEY = 'macontrol:deviceKey';

/** Ключ пристрою з id, який дав Mac після «Дозволити». */
export interface StoredDeviceKey extends DeviceKey {
  deviceId: number;
}

function read<T>(storage: Storage, key: string): T | null {
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(storage: Storage, key: string, value: unknown): void {
  try {
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(value));
  } catch {
    /* приватний режим: житиме до перезавантаження сторінки */
  }
}

/**
 * Що браузер тримає для захисту запитів (`docs/lan-channel-spec.md`):
 * - ключ сервера (з QR `#k=`) — localStorage;
 * - ключ пристрою Ed25519 і його id на Mac — localStorage.
 * Сесію веде кука `mc_session` від сервера, у JS її немає.
 */
export const deviceKeys = {
  serverKey: () => read<string>(localStorage, SERVER_KEY),
  setServerKey: (key: string | null) => write(localStorage, SERVER_KEY, key),
  device: () => read<StoredDeviceKey>(localStorage, DEVICE_KEY),
  /** Після «Дозволити»: ключ, з яким просились, і id від Mac. Старий ключ, якщо був, більше не діє. */
  saveDevice: (key: StoredDeviceKey) => write(localStorage, DEVICE_KEY, key),
  forgetDevice: () => write(localStorage, DEVICE_KEY, null),
};
