import type { BluetoothState, NearbyDevice } from '@macontrol/contracts';

export type ProximityWhen = 'session' | 'always';

export interface ProximityConfig {
  enabled: boolean;
  /** Id CoreBluetooth вибраного пристрою; '' — не вибрано. */
  /** Вибраний пристрій; `null` — не вибрано. */
  device: string | null;
  /** Поріг сигналу, dBm. */
  range: number;
  delayMs: number;
  when: ProximityWhen;
}

/** Що бачить агент зараз: для сторінки «Поруч» і рішення блокувати. */
export interface ProximityState {
  config: ProximityConfig;
  /** null — воркер ще не надіслав звіт або давно мовчить. */
  bluetooth: BluetoothState | null;
  devices: NearbyDevice[];
  /** Вибраний пристрій у звіті; null — не видно. */
  target: NearbyDevice | null;
  /** Остання відома назва вибраного пристрою. */
  targetName: string | null;
  /** Стежимо зараз (увімкнено, вибрано пристрій, сесія за потреби, свіжий звіт). */
  watching: boolean;
  /** ISO, з якого моменту пристрій «далеко»; null — поруч. */
  farSince: string | null;
  lastLockAt: string | null;
  stats: ProximityStats;
}

/** Скільки разів «Поруч» заблокував Mac: рахується з таблиці при побудові сторінки, не наживо. */
export interface ProximityStats {
  /** З локальної півночі. */
  today: number;
  week: number;
  month: number;
}
